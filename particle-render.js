// WebGL2 world layers. Canvas2D retains the HUD, detailed line art and the
// fallback. No readPixels or ImageData round trip from the visible canvas.
(()=>{
 'use strict';
 const option=new URLSearchParams(location.search).get('renderer');
 const stats={draws:0,vertices:0,uploaded:0,uploads:0};
 let renderer,failed=option==='canvas';
 function create(){
  const canvas=document.createElement('canvas');
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:false,
   premultipliedAlpha:true,failIfMajorPerformanceCaveat:option!=='webgl'});
  if(!gl||!gl.getContextAttributes()?.antialias)return null;
  // Some browsers still expose software WebGL despite the caveat hint.
  if(option!=='webgl'){
   const info=gl.getExtension('WEBGL_debug_renderer_info');
   if(info&&/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))return null;
  }
  gl.disable(gl.DITHER);
  canvas.addEventListener('webglcontextlost',()=>{failed=true;renderer=null});
  const program=gl.createProgram();
  function shader(kind,source){
   const s=gl.createShader(kind);
   gl.shaderSource(s,source);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   gl.attachShader(program,s);gl.deleteShader(s);
  }
  shader(gl.VERTEX_SHADER,`#version 300 es
   layout(location=0) in vec2 xy;
   layout(location=1) in vec4 rgba;
   uniform vec2 extent;
   uniform bool textured;
   out vec4 color;
   out vec2 uv;
   void main(){
    uv=textured ? vec2((gl_VertexID<<1)&2,gl_VertexID&2) : xy/extent;
    gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
    color=rgba;
   }`);
  shader(gl.FRAGMENT_SHADER,`#version 300 es
   precision highp float;
   uniform bool textured;
   uniform sampler2D pixels;
   in vec4 color;
   in vec2 uv;
   out vec4 outColor;
   void main(){
    vec4 c=textured ? texture(pixels,uv) : color;
    outColor=vec4(c.rgb*c.a,c.a);
   }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const extent=gl.getUniformLocation(program,'extent'),textured=gl.getUniformLocation(program,'textured');
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.vertexAttribPointer(0,2,gl.FLOAT,false,12,0);
  gl.vertexAttribPointer(1,4,gl.UNSIGNED_BYTE,true,12,8);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const layers=new Map(),hex=new Map();
  let width,height,top,sx,sy,cos,sin,tint;
  let vertices=new Float32Array(3*6*1024),bytes=new Uint8ClampedArray(vertices.buffer),used=0;
  function resize(w,h,scale){
   if(canvas.width===w*scale&&canvas.height===h*scale)return;
   canvas.width=w*scale;canvas.height=h*scale;
   gl.viewport(0,0,canvas.width,canvas.height);
  }
  function reserve(n){
   if(used+n<=vertices.length)return;
   const next=new Float32Array(vertices.length*2);
   next.set(vertices);vertices=next;bytes=new Uint8ClampedArray(next.buffer);
  }
  function vertex(x,y){
   vertices[used++]=sx+x*cos-y*sin;
   vertices[used++]=sy+x*sin+y*cos;
   const k=4*used++;
   bytes[k]=tint[0];bytes[k+1]=tint[1];bytes[k+2]=tint[2];bytes[k+3]=255*batch.globalAlpha;
  }
  const batch={
   stats,canvas,globalAlpha:1,
   begin(w,h,y,scale=1){
    width=w;height=h;top=y;used=0;
    resize(w,h,scale);
    gl.uniform2f(extent,w,h);gl.clear(gl.COLOR_BUFFER_BIT);
    this.pose(0,0,0,1);
    return this;
   },
   pose(x,y,angle,scale){
    sx=x;sy=y-top;cos=Math.cos(angle)*scale;sin=Math.sin(angle)*scale;this.globalAlpha=1;
   },
   set fillStyle(value){
    if(typeof value!=='string'){tint=value;return}
    tint=hex.get(value);
    if(!tint){
     const k=parseInt(value.slice(1),16);
     tint=[k>>>16,(k>>>8)&255,k&255];hex.set(value,tint);
    }
   },
   fillRect(x,y,w,h){
    reserve(18);
    vertex(x,y);vertex(x+w,y);vertex(x,y+h);
    vertex(x+w,y);vertex(x+w,y+h);vertex(x,y+h);
   },
   polygon(poly){
    reserve(18);
    for(let k=2;k<poly.length;k++){
     vertex(poly[0][0],poly[0][1]);vertex(poly[k-1][0],poly[k-1][1]);vertex(poly[k][0],poly[k][1]);
    }
   },
   // Retain one RGBA texture per layer. Coalesce changed row spans into
   // rectangles. Source offsets and row strides avoid packing subimages.
   pixels(key,rgba,firstRow){
    let layer=layers.get(key);
    if(!layer){
     layer={texture:gl.createTexture()};layers.set(key,layer);
     gl.bindTexture(gl.TEXTURE_2D,layer.texture);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    }else gl.bindTexture(gl.TEXTURE_2D,layer.texture);
    const fresh=layer.width!==width||layer.height!==height;
    if(fresh){
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
     layer.previous=new Uint32Array(width*height);layer.width=width;layer.height=height;
    }
    const start=firstRow*width,previous=layer.previous;
    const src=new Uint32Array(rgba.buffer,rgba.byteOffset+4*start,width*height);
    const data=new Uint8Array(rgba.buffer,rgba.byteOffset,rgba.byteLength);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH,width);
    for(let y=0;y<height;){
     const end=fresh?height:Math.min(y+16,height);
     let left=width,right=-1;
     for(let row=y;row<end;row++){
      const k=row*width;
      for(let x=0;x<width;x++)if(src[k+x]!==previous[k+x]){
       previous[k+x]=src[k+x];left=Math.min(x,left);right=Math.max(x,right);
      }
     }
     if(right>=left){
      const w=right-left+1;
      gl.texSubImage2D(gl.TEXTURE_2D,0,left,y,w,end-y,gl.RGBA,gl.UNSIGNED_BYTE,data,4*(start+y*width+left));
      stats.uploaded+=4*w*(end-y);stats.uploads++;
     }
     y=end;
    }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH,0);
    gl.uniform1i(textured,1);
    gl.disableVertexAttribArray(0);gl.disableVertexAttribArray(1);
    gl.drawArrays(gl.TRIANGLES,0,3);stats.draws++;
   },
   flush(){
    if(used){
     gl.uniform1i(textured,0);
     gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);
     gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STREAM_DRAW,0,used);
     gl.drawArrays(gl.TRIANGLES,0,used/3);
     stats.vertices+=used/3;stats.draws++;used=0;
    }
   },
   blit(target){
    this.flush();
    target.drawImage(canvas,0,top,width,height);
   }
  };
  return batch;
 }
 window.ParticleRender={stats,get(){
  if(failed)return null;
  if(renderer===undefined){
   try{renderer=create()}catch(e){console.warn('WebGL initialization failed',e);failed=true;return null}
  }
  return renderer;
 }};
})();
