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
