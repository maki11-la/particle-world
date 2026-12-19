// Dependency-free ordered connected-component kernel. ABI: 8*n u32 scratch words.
use std::slice;
const NONE: u32 = u32::MAX;
const MAX_N: usize = 1 << 20;
static mut BUFFER: Vec<u32> = Vec::new();

#[no_mangle]
pub unsafe extern "C" fn reserve(n: usize) -> *mut u32 {
    if n == 0 || n > MAX_N { return std::ptr::null_mut(); }
    // This WASM instance is single-threaded; the caller never retains a view
    // across reserve() and does not re-enter the kernel.
    let buffer = &mut *std::ptr::addr_of_mut!(BUFFER);
    if buffer.len() < n * 8 { buffer.resize(n * 8, 0); }
    buffer.as_mut_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn components(n: usize) -> u32 {
    if n == 0 || n > MAX_N { return 0; }
    let buffer = &mut *std::ptr::addr_of_mut!(BUFFER);
    if buffer.len() < n * 8 { return 0; }
    let data = slice::from_raw_parts_mut(buffer.as_mut_ptr(), n * 8);
    let (adj, rest) = data.split_at_mut(n * 4);
    let (seeds, rest) = rest.split_at_mut(n);
    let (queue, rest) = rest.split_at_mut(n);
    let (ends, seen) = rest.split_at_mut(n);
    seen.fill(0);
    let mut tail = 0;
    let mut count = 0;
    for &seed in seeds.iter() {
        let seed = seed as usize;
        if seed >= n { return 0; }
        if seen[seed] != 0 { continue; }
        let mut head = tail;
        queue[tail] = seed as u32;
        tail += 1;
        seen[seed] = 1;
        while head < tail {
            let at = queue[head] as usize;
            head += 1;
            for &next in &adj[at * 4..at * 4 + 4] {
                if next == NONE { continue; }
                let next = next as usize;
                if next >= n { return 0; }
                if seen[next] == 0 {
                    seen[next] = 1;
                    queue[tail] = next as u32;
                    tail += 1;
                }
            }
        }
        ends[count] = tail as u32;
        count += 1;
    }
    if tail != n { return 0; }
    count as u32
}

// Integer radius scans used by the actual blast / local fracture paths.
// Keep a separate scratch allocation: fracture connectivity may run next.
static mut RADIUS_BUFFER: Vec<i32> = Vec::new();
#[no_mangle]
pub unsafe extern "C" fn reserve_radius(n: usize) -> *mut i32 {
    if n == 0 || n > MAX_N { return std::ptr::null_mut(); }
    let b = &mut *std::ptr::addr_of_mut!(RADIUS_BUFFER);
    if b.len() < n * 2 + 1 { b.resize(n * 2 + 1, 0); }
    b.as_mut_ptr()
}
#[no_mangle]
pub unsafe extern "C" fn scan_radius(n: usize, w: i32, x: i32, y: i32, radius2: i32) -> i32 {
    if n == 0 || n > MAX_N || w <= 0 || radius2 <= 0 { return -1; }
    let b = &mut *std::ptr::addr_of_mut!(RADIUS_BUFFER);
    if b.len() < n * 2 + 1 { return -1; }
    let (input, output) = b[..n * 2 + 1].split_at_mut(n);
    let mut count = 0;
    let mut nearest = -1;
    let mut best = radius2 as i64;
    for &i in input.iter() {
        if i < 0 { return -1; }
        let dx = (i % w) as i64 - x as i64;
        let dy = (i / w) as i64 - y as i64;
        let d2 = dx * dx + dy * dy;
        if d2 < radius2 as i64 {
            output[count] = i;
            count += 1;
            if d2 < best { best = d2; nearest = i; }
        }
    }
    output[n] = nearest;
    count as i32
}

// Dense-world rebuild traversal. The JS caller owns component IDs, material
// writes and fragment objects; this kernel only returns the original BFS order.
// Layout: n i32 owners, n i32 queue, n i32 rotated-ref keys; then n bytes
// materials, n bytes broken direction masks, n bytes visited; word padding;
// then rotation triples (owner, world index, packed ref) and broken scar pairs.
use std::collections::{HashMap, HashSet};
use std::hash::{BuildHasherDefault, Hasher};

#[derive(Default)]
struct IntHasher(u64);
impl Hasher for IntHasher {
    fn finish(&self) -> u64 { self.0 }
    fn write(&mut self, bytes: &[u8]) {
        let mut v=0u64;
        for (i,&b) in bytes.iter().take(8).enumerate() { v |= (b as u64) << (i*8); }
        self.write_u64(v);
    }
    fn write_u64(&mut self, v: u64) {
        let mut z=v.wrapping_add(0x9e3779b97f4a7c15);
        z=(z^(z>>30)).wrapping_mul(0xbf58476d1ce4e5b9);
        z=(z^(z>>27)).wrapping_mul(0x94d049bb133111eb);
        self.0=z^(z>>31);
    }
}
type FastBuild = BuildHasherDefault<IntHasher>;
type RefMap = HashMap<u64,i32,FastBuild>;
type ScarSet = HashSet<u64,FastBuild>;
struct RebuildMaps { n:usize, w:usize, refs:RefMap, scars:ScarSet }
static mut REBUILD_BUF: Vec<i32> = Vec::new();
static mut REBUILD_MAPS: Option<RebuildMaps> = None;
const NO_REF:i32=i32::MIN;
fn packed(a:i32,b:i32)->u64 { ((a as u32 as u64)<<32) | b as u32 as u64 }
fn scar(a:i32,b:i32)->u64 { if a<=b {packed(a,b)} else {packed(b,a)} }
fn rebuild_words(n:usize,r:usize,s:usize)->Option<usize>{
    if n==0||n>MAX_N||r>MAX_N||s>MAX_N/2{return None;}
    Some(3*n+(3*n+3)/4+3*r+2*s)
}
#[no_mangle]
pub unsafe extern "C" fn reserve_rebuild(n:usize,rotations:usize,scars:usize)->*mut i32{
    let Some(words)=rebuild_words(n,rotations,scars) else{return std::ptr::null_mut()};
    let b=&mut *std::ptr::addr_of_mut!(REBUILD_BUF);
    if b.len()<words{b.resize(words,0);}
    b.as_mut_ptr()
}
#[no_mangle]
pub unsafe extern "C" fn prepare_rebuild(n:usize,w:usize,rotations:usize,scars:usize)->i32{
    let Some(words)=rebuild_words(n,rotations,scars) else{return 0};
    if w==0||n%w!=0{return 0;}
    let b=&mut *std::ptr::addr_of_mut!(REBUILD_BUF);
    if b.len()<words{return 0;}
    let (owners,rest)=b[..words].split_at_mut(n);
    let (_,rest)=rest.split_at_mut(n);
    let (rot_refs,rest)=rest.split_at_mut(n);
    let (bytewords,rest)=rest.split_at_mut((3*n+3)/4);
    let bytes=slice::from_raw_parts_mut(bytewords.as_mut_ptr().cast::<u8>(),3*n);
    bytes[2*n..].fill(0);
    rot_refs.fill(NO_REF);
    let maps=(&mut *std::ptr::addr_of_mut!(REBUILD_MAPS)).get_or_insert_with(||RebuildMaps{
        n:0,w:0,refs:RefMap::default(),scars:ScarSet::default()});
    maps.n=0;maps.refs.clear();maps.scars.clear();
    maps.refs.reserve(rotations);maps.scars.reserve(scars);
    let (triples,pairs)=rest.split_at(3*rotations);
    for triple in triples.chunks_exact(3){
        let (id,i,key)=(triple[0],triple[1],triple[2]);
        if id<=0||i<0||i as usize>=n||key==NO_REF{return 0;}
        // Last writer wins, matching the original JS Maps, including aliases.
        maps.refs.insert(packed(id,key),i);
        if owners[i as usize]==id{rot_refs[i as usize]=key;}
    }
    for pair in pairs.chunks_exact(2){
        let (u,v)=(pair[0],pair[1]);
        if u<0||v<0||u as usize>=n||v as usize>=n{return 0;}
        maps.scars.insert(scar(u,v));
    }
    maps.n=n;maps.w=w;1
}
#[no_mangle]
pub unsafe extern "C" fn flood_rebuild(n:usize,w:usize,seed:usize)->i32{
    let Some(maps)=(&*std::ptr::addr_of!(REBUILD_MAPS)).as_ref() else{return 0};
    if n==0||n!=maps.n||w!=maps.w||seed>=n{return 0;}
    let b=&mut *std::ptr::addr_of_mut!(REBUILD_BUF);
    let (owners,rest)=b.split_at_mut(n);
    let (queue,rest)=rest.split_at_mut(n);
    let (rot_refs,rest)=rest.split_at_mut(n);
    let bytes=slice::from_raw_parts_mut(rest.as_mut_ptr().cast::<u8>(),3*n);
    let (materials,rest)=bytes.split_at_mut(n);
    let (broken,seen)=rest.split_at_mut(n);
    let old=owners[seed];
    if old<0||materials[seed]==0||seen[seed]!=0{return 0;}
    queue[0]=seed as i32;seen[seed]=1;
    let(mut head,mut tail,mut anchored)=(0usize,1usize,false);
    let stride=w as i32+2;
    let rot_steps=[1,-1,stride,-stride]; // right, left, down, up
    while head<tail{
        let j=queue[head] as usize;head+=1;
        if old==0&&j>=n-w{anchored=true;}
        let key=rot_refs[j];
        if key!=NO_REF{
            for step in rot_steps{
                let Some(ref_key)=key.checked_add(step) else{continue};
                let Some(&v)=maps.refs.get(&packed(old,ref_key)) else{continue};
                let k=v as usize;
                if seen[k]!=0||materials[k]==0||owners[k]!=old||maps.scars.contains(&scar(j as i32,v)){continue;}
                seen[k]=1;queue[tail]=v;tail+=1;
            }
        }else{
            let x=j%w;
            // left, right, up, down; no wrap between rows.
            let neighbors=[if x>0{j-1}else{n},if x+1<w{j+1}else{n},
                if j>=w{j-w}else{n},if j+w<n{j+w}else{n}];
            let mask=broken[j];
            for (d,k) in neighbors.into_iter().enumerate(){
                if k>=n||mask&(1<<d)!=0||seen[k]!=0||materials[k]==0||owners[k]!=old{continue;}
                seen[k]=1;queue[tail]=k as i32;tail+=1;
            }
        }
    }
    if anchored{-(tail as i32)}else{tail as i32}
}

// For global rebuilds, skip empty/visited cells in the same raster order,
// rather than calling material/owner JS accessors for every world cell.
#[no_mangle]
pub unsafe extern "C" fn next_rebuild_seed(n:usize,start:usize)->usize{
    let Some(maps)=(&*std::ptr::addr_of!(REBUILD_MAPS)).as_ref() else{return n.saturating_add(1)};
    if maps.n!=n{return n.saturating_add(1);}
    if start>=n{return n;}
    let b=&*std::ptr::addr_of!(REBUILD_BUF);
    let owners=&b[..n];
    let bytes=slice::from_raw_parts(b[3*n..].as_ptr().cast::<u8>(),3*n);
    let materials=&bytes[..n];let seen=&bytes[2*n..];
    for i in start..n{if seen[i]==0&&materials[i]!=0&&owners[i]>=0{return i;}}
    n
}
