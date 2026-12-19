/* Experimental Rust/WASM rigid connectivity accelerator, no dependencies. */
(function(root){
  'use strict';
  const NONE=0xffffffff, MIN=128, MAX=1<<20;
  function make(wasm){
    const cache=new WeakMap();
    function tryComponents(s,graph,mass){
      const n=s.ref.length;
      if(n<MIN||n>MAX||s.current.length!==n||s._adjRef!==s.ref||!s._adj)return undefined;
      let packed=cache.get(s);
      if(!packed||packed.ref!==s.ref||packed.adj!==s._adj||packed.n!==n||s._adj.size<n){
        const edges=new Uint32Array(n*4);edges.fill(NONE);
        for(let i=0;i<n;i++){
          const es=graph.edges(i);if(es.length>4)return undefined;
          for(let j=0;j<es.length;j++){const to=es[j].to;if(!Number.isInteger(to)||to<0||to>=n)return undefined;edges[i*4+j]=to;}
        }
        packed={ref:s.ref,adj:s._adj,n,edges};cache.set(s,packed);
      }
      const ptr=wasm.reserve(n);
      if(!ptr)return undefined;
      const data=new Uint32Array(wasm.memory.buffer,ptr,n*8);
      data.set(packed.edges);
      // Edge order is exactly the original graph's directional order.
      // Only severed bonds are omitted; partial scars remain in JS state.
      for(const [key,value] of s.links){
        if(typeof value!=='number')return undefined;
        if(!(value>=1))continue;
        if(!Number.isSafeInteger(key)||key<0||key>=n*n)continue;
        const u=Math.floor(key/n),v=key%n;
        for(let j=0;j<4;j++){
          if(data[u*4+j]===v)data[u*4+j]=NONE;
          if(data[v*4+j]===u)data[v*4+j]=NONE;
        }
      }
      const marker=data.subarray(n*7,n*8);marker.fill(0);
      for(let i=0;i<n;i++){
        const c=s.current[i],bid=c.bid;
        if(!Number.isInteger(bid)||bid<0||bid>=n||marker[bid]||graph.node(bid)!==c)return undefined;
        marker[bid]=1;data[n*4+i]=bid;
      }
      const count=wasm.components(n);
      if(count===0)return undefined;
      if(count===1)return null;
      const out=[];
      for(let start=0,k=0;k<count;k++){
        const end=data[n*6+k],part=[];
        let w=0,x=0,y=0;
        for(let j=start;j<end;j++){
          const c=graph.node(data[n*5+j]),v=mass[c.m],ref=s.ref[c.bid];
          part.push(c);w+=v;x+=ref.rx*v;y+=ref.ry*v;
        }
        x/=w;y/=w;
        const dx=x*Math.cos(s.angle)-y*Math.sin(s.angle),dy=x*Math.sin(s.angle)+y*Math.cos(s.angle);
        out.push({cells:part,vx:s.vx-s.omega*dy,vy:s.vy+s.omega*dx,omega:s.omega});
        start=end;
      }
      return out;
    }
    function scanRadius(cells,w,x,y,radius2){
      const n=cells.length;
      if(!(cells instanceof Int32Array)||n<128||n>MAX||![w,x,y,radius2].every(Number.isInteger)||w<1||w>1048576||x<0||x>1048576||y<0||y>1048576||radius2<1||radius2>2147483647)return undefined;
      const ptr=wasm.reserve_radius(n);if(!ptr)return undefined;
      const data=new Int32Array(wasm.memory.buffer,ptr,n*2+1);data.set(cells);
      const count=wasm.scan_radius(n,w,x,y,radius2);if(count<0)return undefined;
      const i=data[n*2],dx=i%w-x,dy=(i/w|0)-y;
      return {source:Array.from(data.subarray(n,n+count)),near:i<0?null:{i,dx,dy,d2:dx*dx+dy*dy}};
    }

    // Prepare the dense world once per rebuild. Views are reacquired after
    // calling WASM (map allocation can grow its linear memory).
    function prepareRebuild(materials,owners,broken,w,rotated,scars){
      const n=materials.length;
      if(!(materials instanceof Uint8Array)||!(owners instanceof Int32Array)||!(broken instanceof Uint8Array)||owners.length!==n||broken.length!==n||n<1||n>MAX||!Number.isInteger(w)||w<1||n%w)return undefined;
      let nr=0,ns=0;
      for(const b of rotated)nr+=b.rigid.current.length;
      if(nr>MAX)return undefined;
      if(nr)for(const [key,v] of scars)if(v>=1&&Number.isSafeInteger(key)&&key>=0&&key<n*n&&Math.floor(key/n)<=key%n)ns++;
      if(ns>MAX/2)return undefined;
      const ptr=wasm.reserve_rebuild(n,nr,ns);if(!ptr)return undefined;
      const buf=wasm.memory.buffer;
      new Int32Array(buf,ptr,n).set(owners);
      const raw=new Uint8Array(buf,ptr+12*n,3*n);
      raw.set(materials);raw.set(broken,n);
      const extra=new Int32Array(buf,ptr+4*(3*n+Math.ceil(3*n/4)),3*nr+2*ns);
      let pos=0;
      for(const b of rotated){
        const id=b.id;if(!Number.isInteger(id)||id<=0||id>2147483647)return undefined;
        const state=b.rigid;
        for(const c of state.current){
          const r=state.ref[c.bid];if(!r)return undefined;
          const k=r.x+r.y*(w+2),i=c.x+c.y*w;
          if(!Number.isInteger(k)||k<=-2147483648+w+2||k>=2147483647-w-2||!Number.isInteger(i)||i<0||i>=n)return undefined;
          extra[pos++]=id;extra[pos++]=i;extra[pos++]=k;
        }
      }
      if(nr)for(const [key,v] of scars)if(v>=1&&Number.isSafeInteger(key)&&key>=0&&key<n*n&&Math.floor(key/n)<=key%n){
        extra[pos++]=Math.floor(key/n);extra[pos++]=key%n;
      }
      if(pos!==extra.length||wasm.prepare_rebuild(n,w,nr,ns)!==1)return undefined;
      return {
        nextSeed(start){return wasm.next_rebuild_seed(n,start);},
        flood(seed,q,mark,serial){
          const count=wasm.flood_rebuild(n,w,seed);
          const tail=Math.abs(count);
          if(tail<1||tail>n||tail>q.length)return undefined;
          const result=new Int32Array(wasm.memory.buffer,ptr+4*n,tail);
          q.set(result);
          for(let k=0;k<tail;k++)mark[result[k]]=serial;
          return {tail,anchored:count<0};
        }
      };
    }
    return {tryComponents,scanRadius,prepareRebuild};
  }
  const embedded='__WASM_BASE64__';
  function bytes(){return typeof Buffer==='function'?Uint8Array.from(Buffer.from(embedded,'base64')):Uint8Array.from(atob(embedded),x=>x.charCodeAt(0));}
  if(typeof module==='object'&&module.exports)module.exports={make,bytes};
  else {
    root.RustPhysics={status:'loading'};
    const mode=new URLSearchParams(location.search).get('physics');
    if(!['wasm','rebuild'].includes(mode)||typeof WebAssembly==='undefined'){root.RustPhysics.status='disabled';return;}
    Promise.resolve().then(()=>WebAssembly.instantiate(bytes())).then(({instance})=>{const impl=make(instance.exports);root.RustPhysics={status:'ready',...impl,rebuildEnabled:mode==='rebuild'};if(mode==='rebuild'){root.RustPhysics.tryComponents=()=>undefined;root.RustPhysics.scanRadius=()=>undefined;}})
      .catch(()=>{root.RustPhysics.status='fallback'});
  }
})(typeof window==='object'?window:globalThis);
