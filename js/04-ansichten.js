'use strict';
/* =========================================================
   Ansicht & Projektion
   ========================================================= */
const stage=$('#stage'),c2d=$('#c2d'),glc=$('#glc');const ctx=c2d.getContext('2d');
let vw=800,vh=600,dpr=1;
const cam={x:W/2,y:H/2,s:1};
const globe={yaw:0,pitch:0.35,zoom:1};
function minS(){return Math.min(vw/W,vh/H)*0.96;}
function clampCam(){cam.s=clamp(cam.s,minS()*0.8,48);cam.x=((cam.x%W)+W)%W;const hh=H*cam.s;if(hh<=vh)cam.y=H/2;else{const m=vh/2/cam.s;cam.y=clamp(cam.y,m,H-m);}}
function resetView(){cam.s=minS();cam.x=W/2;cam.y=H/2;globe.zoom=1;clampCam();req();}
function resize(){
  const r=stage.getBoundingClientRect();vw=Math.max(50,r.width);vh=Math.max(50,r.height);dpr=Math.min(window.devicePixelRatio||1,2);
  for(const c of [c2d,glc,rlc]){c.width=Math.round(vw*dpr);c.height=Math.round(vh*dpr);}
  clampCam();req();
}
function globeR(){return Math.min(vw,vh)*0.43*globe.zoom;}
function globeM(){const cy=Math.cos(globe.yaw),sy=Math.sin(globe.yaw),cp=Math.cos(globe.pitch),sp=Math.sin(globe.pitch);return [[cy,0,sy],[sp*sy,cp,-sp*cy],[-cp*sy,sp,cp*cy]];}
// Bildschirm -> {lat,lon} (Radiant)
function screenToLL(sx,sy){
  if(mode==='relief')return rgl?relScreenToLL(sx,sy):null;
  if(mode==='2d'){const mx=(sx-vw/2)/cam.s+cam.x,my=(sy-vh/2)/cam.s+cam.y;if(my<0||my>=H)return null;return {lat:PI/2-my/H*PI,lon:mx/W*TAU-PI};}
  const R=globeR(),x=(sx-vw/2)/R,y=(vh/2-sy)/R,r2=x*x+y*y;if(r2>1)return null;const z=Math.sqrt(1-r2);const M=globeM();
  const wx=M[0][0]*x+M[1][0]*y+M[2][0]*z,wy=M[0][1]*x+M[1][1]*y+M[2][1]*z,wz=M[0][2]*x+M[1][2]*y+M[2][2]*z;
  return {lat:Math.asin(clamp(wy,-1,1)),lon:Math.atan2(wx,wz)};
}
// Gradangaben -> Liste von Bildschirmpunkten [x,y,alpha]
function projAll(lonD,latD){
  if(mode==='relief'){if(!rgl)return [];const p=relProject((lonD+180)/360*W,(90-latD)/180*H);return p?[p]:[];}
  if(mode==='2d'){const s=cam.s,mx=(lonD+180)/360*W,my=(90-latD)/180*H,ox=vw/2-cam.x*s,y=vh/2+(my-cam.y)*s;const out=[];
    const k0=Math.floor((-ox-mx*s)/(W*s))-1,k1=Math.ceil((vw-ox-mx*s)/(W*s))+1;
    for(let k=k0;k<=k1;k++){const x=ox+(mx+k*W)*s;if(x>-200&&x<vw+200)out.push([x,y,1]);}return out;}
  const la=latD*D2R,lo=lonD*D2R,cl=Math.cos(la);const wx=cl*Math.sin(lo),wy=Math.sin(la),wz=cl*Math.cos(lo);const M=globeM(),R=globeR();
  const vx=M[0][0]*wx+M[0][1]*wy+M[0][2]*wz,vy=M[1][0]*wx+M[1][1]*wy+M[1][2]*wz,vz=M[2][0]*wx+M[2][1]*wy+M[2][2]*wz;
  if(vz<0.02)return [];return [[vw/2+vx*R,vh/2-vy*R,clamp(vz*6,0,1)]];
}
function pxPerMapPx(){return mode==='2d'?cam.s:mode==='relief'?(vh/2)/Math.tan(REL_FOV/2)/rel.dist:globeR()*TAU/W;}

/* =========================================================
   WebGL-Globus
   ========================================================= */
let gl=null,glProg=null,texMap=null,texOv=null,U={};
const OW=2880,OH=1440;const ovCanvas=document.createElement('canvas');ovCanvas.width=OW;ovCanvas.height=OH;const ovCtx=ovCanvas.getContext('2d');
let ovDirty=true,texFull=true,ovVer=0,gOvVer=-1;
function ensureOv(){if(ovDirty){drawOv();ovDirty=false;ovVer++;}}
function initGL(){
  try{gl=glc.getContext('webgl',{preserveDrawingBuffer:true,antialias:true,alpha:false})||glc.getContext('experimental-webgl');}catch(e){gl=null;}
  if(!gl)return;
  const vs=`attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
  const fs=`precision highp float;uniform sampler2D uT,uO;uniform vec2 uC;uniform float uR,uLight;uniform vec3 uM0,uM1,uM2;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  void main(){vec2 p=(gl_FragCoord.xy-uC)/uR;float r2=dot(p,p);
    if(r2>1.){float d=sqrt(r2)-1.;vec3 bg=mix(vec3(.045,.055,.075),vec3(.02,.025,.035),clamp(length(gl_FragCoord.xy-uC)/(uR*4.),0.,1.));
      float st=step(.9975,hash(floor(gl_FragCoord.xy/2.)));bg+=vec3(st*.55*hash(floor(gl_FragCoord.xy/2.)+3.));
      bg+=vec3(.32,.55,.95)*exp(-d*uR/18.)*.55;gl_FragColor=vec4(bg,1.);return;}
    vec3 v=vec3(p,sqrt(1.-r2));vec3 w=vec3(dot(uM0,v),dot(uM1,v),dot(uM2,v));
    float lat=asin(clamp(w.y,-1.,1.));float lon=atan(w.x,w.z);vec2 uv=vec2(lon/6.2831853+.5,.5-lat/3.14159265);
    vec4 c=texture2D(uT,uv);vec4 o=texture2D(uO,uv);vec3 col=mix(c.rgb,o.rgb,o.a);
    vec3 L=normalize(vec3(-.45,.5,.75));float dif=max(dot(v,L),0.);float li=mix(1.,.28+.85*dif,uLight);
    col*=li;float rim=pow(1.-v.z,2.5);col=mix(col,vec3(.55,.75,1.),rim*.5);
    gl_FragColor=vec4(col,1.);}`;
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o;};
  try{glProg=gl.createProgram();gl.attachShader(glProg,sh(gl.VERTEX_SHADER,vs));gl.attachShader(glProg,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(glProg);gl.useProgram(glProg);}catch(e){console.error(e);gl=null;return;}
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(glProg,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  for(const n of ['uT','uO','uC','uR','uLight','uM0','uM1','uM2'])U[n]=gl.getUniformLocation(glProg,n);
  const mk=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;};
  texMap=mk();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,pixU8);
  texOv=mk();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,ovCanvas);
  gl.uniform1i(U.uT,0);gl.uniform1i(U.uO,1);
}
function drawOv(){
  ovCtx.clearRect(0,0,OW,OH);
  if(tectOn()&&world.tect){tectBound();ovCtx.imageSmoothingEnabled=true;ovCtx.drawImage(tectCanvas,0,0,OW,OH);}
  if(gridOn()&&grid.ids){drawGridCanvas();ovCtx.drawImage(gridCanvas,0,0,OW,OH);}
  const sc=OW/W;
  if(layers.grid)drawGraticule(ovCtx,(lo,la)=>[(lo+180)/360*OW,(90-la)/180*OH],1.2);
  for(const k of [-1,0,1])strokeLines(ovCtx,(lo,la)=>[(lo+180)/360*OW+k*OW,(90-la)/180*OH],sc);
}
function drawGlobe(){
  gl.viewport(0,0,glc.width,glc.height);
  if(texFull){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texMap);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixU8);texFull=false;}
  ensureOv();if(gOvVer!==ovVer){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,texOv);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,ovCanvas);gOvVer=ovVer;}
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texMap);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,texOv);
  const M=globeM(),R=globeR()*dpr;
  gl.uniform2f(U.uC,glc.width/2,glc.height/2);gl.uniform1f(U.uR,R);gl.uniform1f(U.uLight,layers.light?1:0);
  gl.uniform3f(U.uM0,M[0][0],M[1][0],M[2][0]);gl.uniform3f(U.uM1,M[0][1],M[1][1],M[2][1]);gl.uniform3f(U.uM2,M[0][2],M[1][2],M[2][2]);
  gl.drawArrays(gl.TRIANGLES,0,3);
}

/* =========================================================
   2,5D-Reliefansicht (WebGL-Höhenfeld mit Kamera)
   ========================================================= */
const rlc=$('#rlc');
let rgl=null,rProg=null,rU={},rA={},rTexMap=null,rTexOv=null,rTexFull=true,rOvVer=-1,RN=321,rIdxType=0,rIdxCount=0,rBuf={};
const rel={tx:W/2,ty:H/2,dist:260,yaw:0,pitch:0.9,exag:2.5};
const REL_BASE=9,REL_FOV=0.75;
const mesh={cx:null,cy:null,st:0,dirty:true};
let relPos,relNrm,relUV;
function initRelief(){
  try{rgl=rlc.getContext('webgl2',{preserveDrawingBuffer:true,antialias:true,alpha:false});}catch(e){rgl=null;}
  let gl2=!!rgl;
  if(!rgl){try{rgl=rlc.getContext('webgl',{preserveDrawingBuffer:true,antialias:true,alpha:false});}catch(e){rgl=null;}if(!rgl)return;RN=rgl.getExtension('OES_element_index_uint')?321:256;}
  const g=rgl;
  const vs=`attribute vec3 aP;attribute vec3 aN;attribute vec2 aUV;uniform mat4 uMVP;uniform float uE;varying vec3 vN;varying vec2 vUV;varying float vD;
    void main(){gl_Position=uMVP*vec4(aP.x,aP.y*uE,aP.z,1.);vN=vec3(aN.x*uE,1.,aN.z*uE);vUV=aUV;vD=length(aP.xz);}`;
  const fs=`precision highp float;uniform sampler2D uT,uO;uniform vec3 uL,uBg;uniform float uR,uLight;varying vec3 vN;varying vec2 vUV;varying float vD;
    void main(){vec4 c=texture2D(uT,vUV);vec4 o=texture2D(uO,vUV);vec3 col=mix(c.rgb,o.rgb,o.a);vec3 n=normalize(vN);
      float d=max(dot(n,uL),0.);col*=mix(1.,.5+.68*d,uLight);float f=smoothstep(uR*.72,uR*.98,vD);gl_FragColor=vec4(mix(col,uBg,f),1.);}`;
  const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw new Error(g.getShaderInfoLog(o));return o;};
  try{rProg=g.createProgram();g.attachShader(rProg,sh(g.VERTEX_SHADER,vs));g.attachShader(rProg,sh(g.FRAGMENT_SHADER,fs));g.linkProgram(rProg);g.useProgram(rProg);}catch(e){console.error(e);rgl=null;return;}
  for(const n of ['uMVP','uE','uT','uO','uL','uBg','uR','uLight'])rU[n]=g.getUniformLocation(rProg,n);
  for(const n of ['aP','aN','aUV'])rA[n]=g.getAttribLocation(rProg,n);
  const nv=RN*RN;relPos=new Float32Array(nv*3);relNrm=new Float32Array(nv*3);relUV=new Float32Array(nv*2);
  const big=nv>65535;const idx=big?new Uint32Array((RN-1)*(RN-1)*6):new Uint16Array((RN-1)*(RN-1)*6);let q=0;
  for(let b=0;b<RN-1;b++)for(let a=0;a<RN-1;a++){const v=b*RN+a;idx[q++]=v;idx[q++]=v+RN;idx[q++]=v+1;idx[q++]=v+1;idx[q++]=v+RN;idx[q++]=v+RN+1;}
  rIdxCount=q;rIdxType=big?g.UNSIGNED_INT:g.UNSIGNED_SHORT;
  rBuf.idx=g.createBuffer();g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,rBuf.idx);g.bufferData(g.ELEMENT_ARRAY_BUFFER,idx,g.STATIC_DRAW);
  for(const n of ['pos','nrm','uv'])rBuf[n]=g.createBuffer();
  const wrap=gl2?g.REPEAT:g.CLAMP_TO_EDGE;
  const mk=()=>{const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,wrap);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);return t;};
  rTexMap=mk();g.texImage2D(g.TEXTURE_2D,0,g.RGBA,W,H,0,g.RGBA,g.UNSIGNED_BYTE,pixU8);
  rTexOv=mk();g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,ovCanvas);
  g.uniform1i(rU.uT,0);g.uniform1i(rU.uO,1);g.enable(g.DEPTH_TEST);
}
const relY=k=>{const h=world.height[k];return h>world.sea?(h-world.sea)*REL_BASE:0;};
function relStep(){return clamp(Math.ceil(rel.dist*3/(RN-1)),1,Math.floor(W/(RN-1)));}
function wrapDX(dx){dx=((dx%W)+W)%W;return dx>W/2?dx-W:dx;}
function buildMesh(){
  const st=relStep(),cx=Math.round(rel.tx/st)*st,cy=Math.round(rel.ty/st)*st,half=(RN-1)/2*st;
  const yAt=(gi,gj)=>{if(gj<0||gj>=H)return -3;return relY(gj*W+((gi%W)+W)%W);};
  for(let b=0;b<RN;b++){const gj=cy-half+b*st;for(let a=0;a<RN;a++){const gi=cx-half+a*st,v=b*RN+a;
    const y=yAt(gi,gj);relPos[v*3]=gi-cx;relPos[v*3+1]=y;relPos[v*3+2]=gj-cy;
    relNrm[v*3]=-(yAt(gi+st,gj)-yAt(gi-st,gj))/(2*st);relNrm[v*3+1]=1;relNrm[v*3+2]=-(yAt(gi,gj+st)-yAt(gi,gj-st))/(2*st);
    relUV[v*2]=(gi+0.5)/W;relUV[v*2+1]=(clamp(gj,0,H-1)+0.5)/H;}}
  const g=rgl;for(const [n,d] of [['pos',relPos],['nrm',relNrm],['uv',relUV]]){g.bindBuffer(g.ARRAY_BUFFER,rBuf[n]);g.bufferData(g.ARRAY_BUFFER,d,g.DYNAMIC_DRAW);}
  mesh.cx=cx;mesh.cy=cy;mesh.st=st;mesh.dirty=false;
}
function ensureMesh(){if(!rgl)return;const st=relStep();if(mesh.cx===null||mesh.dirty||st!==mesh.st||Math.abs(wrapDX(rel.tx-mesh.cx))>(RN-1)*st/7||Math.abs(rel.ty-mesh.cy)>(RN-1)*st/7)buildMesh();}
// kleine Matrix-Helfer (spaltenweise)
function m4persp(f,a,n,fa){const t=1/Math.tan(f/2);return [t/a,0,0,0,0,t,0,0,0,0,(fa+n)/(n-fa),-1,0,0,2*fa*n/(n-fa),0];}
function m4mul(a,b){const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s;}return o;}
// Geländehöhe rund um den Kamera-Zielpunkt (geglättet) – Dreh- und Haltepunkt liegen auf dem sichtbaren Boden
let _rth={k:'',h:0};
function relTargetH(){const key=Math.round(rel.tx*2)+','+Math.round(rel.ty*2)+','+Math.round(rel.dist)+','+rel.exag+','+hVer;if(_rth.k===key)return _rth.h;
  const r=Math.max(2,rel.dist*0.08);let s=0,n=0;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const my=clamp(rel.ty+b*r,0,H-1),mx=rel.tx+a*r;s+=relY(Math.floor(my)*W+((Math.floor(mx)%W)+W)%W);n++;}
  _rth={k:key,h:s/n*rel.exag*0.85};return _rth.h;}
function relCam(){
  if(mesh.cx===null&&rgl)buildMesh();
  const tx=wrapDX(rel.tx-(mesh.cx||0)),tz=rel.ty-(mesh.cy||0);const cp=Math.cos(rel.pitch),sp=Math.sin(rel.pitch),cy=Math.cos(rel.yaw),sy=Math.sin(rel.yaw);
  const th=relTargetH();const T=[tx,th,tz],C=[tx+rel.dist*sy*cp,th+rel.dist*sp,tz+rel.dist*cy*cp];
  {const my=(mesh.cy||0)+C[2],mx=(mesh.cx||0)+C[0];if(my>=0&&my<H){const gy=relY(clamp(Math.floor(my),0,H-1)*W+((Math.floor(mx)%W)+W)%W)*rel.exag;if(C[1]<gy+3)C[1]=gy+3;}}
  let z=[C[0]-T[0],C[1]-T[1],C[2]-T[2]];let L=Math.hypot(...z);z=z.map(v=>v/L);
  let x=[z[2],0,-z[0]];L=Math.hypot(...x)||1;x=x.map(v=>v/L);
  const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];
  const V=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-(x[0]*C[0]+x[1]*C[1]+x[2]*C[2]),-(y[0]*C[0]+y[1]*C[1]+y[2]*C[2]),-(z[0]*C[0]+z[1]*C[1]+z[2]*C[2]),1];
  const P=m4persp(REL_FOV,vw/vh,Math.max(0.5,rel.dist*0.02),rel.dist*8);
  return {C,T,x,y,z,mvp:m4mul(P,V)};
}
function drawRelief(){
  const g=rgl;ensureMesh();ensureOv();
  g.viewport(0,0,rlc.width,rlc.height);g.clearColor(0.05,0.06,0.08,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.useProgram(rProg);
  if(rTexFull){g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,rTexMap);g.texSubImage2D(g.TEXTURE_2D,0,0,0,W,H,g.RGBA,g.UNSIGNED_BYTE,pixU8);rTexFull=false;}
  if(rOvVer!==ovVer){g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,rTexOv);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,ovCanvas);rOvVer=ovVer;}
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,rTexMap);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,rTexOv);
  const cam=relCam();g.uniformMatrix4fv(rU.uMVP,false,new Float32Array(cam.mvp));g.uniform1f(rU.uE,rel.exag);
  g.uniform3f(rU.uL,-0.46,0.76,-0.46);
  g.uniform3f(rU.uBg,0.05,0.06,0.08);g.uniform1f(rU.uR,(RN-1)/2*mesh.st);g.uniform1f(rU.uLight,layers.light?1:0.35);
  for(const [n,a,sz] of [['pos','aP',3],['nrm','aN',3],['uv','aUV',2]]){g.bindBuffer(g.ARRAY_BUFFER,rBuf[n]);g.enableVertexAttribArray(rA[a]);g.vertexAttribPointer(rA[a],sz,g.FLOAT,false,0,0);}
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,rBuf.idx);g.drawElements(g.TRIANGLES,rIdxCount,rIdxType,0);
}
function relProject(mx,my){
  const cam=relCam();const x=wrapDX(mx-mesh.cx),z=my-mesh.cy;const k=clamp(Math.floor(my),0,H-1)*W+((Math.floor(mx)%W)+W)%W;const y=relY(k)*rel.exag;
  const m=cam.mvp;const cx=m[0]*x+m[4]*y+m[8]*z+m[12],cyy=m[1]*x+m[5]*y+m[9]*z+m[13],cw=m[3]*x+m[7]*y+m[11]*z+m[15];if(cw<=0.01)return null;
  const R=(RN-1)/2*mesh.st,d=Math.hypot(x,z);const a=1-ss(R*0.65,R*0.9,d);if(a<=0.02)return null;
  return [(cx/cw*0.5+0.5)*vw,(0.5-cyy/cw*0.5)*vh,a];
}
function relScreenToLL(sx,sy){
  const cam=relCam();const t=Math.tan(REL_FOV/2),nx=(sx/vw*2-1)*t*vw/vh,ny=(1-sy/vh*2)*t;
  let d=[-cam.z[0]+cam.x[0]*nx+cam.y[0]*ny,-cam.z[1]+cam.x[1]*nx+cam.y[1]*ny,-cam.z[2]+cam.x[2]*nx+cam.y[2]*ny];const L=Math.hypot(...d);d=d.map(v=>v/L);
  const yAt=(x,z)=>{const my=mesh.cy+z,mx=mesh.cx+x;if(my<0||my>=H)return -1e9;return relY(clamp(Math.floor(my),0,H-1)*W+((Math.floor(mx)%W)+W)%W)*rel.exag;};
  let tp=0,t0=0;const tmax=rel.dist*6;
  for(let tt=0;tt<tmax;){const step=Math.max(0.35*mesh.st,tt*0.003);const nt=tt+step;const p=[cam.C[0]+d[0]*nt,cam.C[1]+d[1]*nt,cam.C[2]+d[2]*nt];
    if(p[1]<=yAt(p[0],p[2])){let a=tt,b=nt;for(let i=0;i<8;i++){const m=(a+b)/2,q=[cam.C[0]+d[0]*m,cam.C[1]+d[1]*m,cam.C[2]+d[2]*m];if(q[1]<=yAt(q[0],q[2]))b=m;else a=m;}
      const x=cam.C[0]+d[0]*b,z=cam.C[2]+d[2]*b;const mx=mesh.cx+x,my=mesh.cy+z;if(my<0||my>=H)return null;return {lat:PI/2-my/H*PI,lon:mx/W*TAU-PI};}
    if(p[1]<-5)break;tt=nt;}
  return null;
}
function relPan(dx,dy){const s=2*rel.dist*Math.tan(REL_FOV/2)/vh,cy=Math.cos(rel.yaw),sy=Math.sin(rel.yaw),k=1/Math.max(0.35,Math.sin(rel.pitch));
  rel.tx+=-cy*dx*s+(-sy)*dy*s*k;rel.ty+=sy*dx*s+(-cy)*dy*s*k;rel.tx=((rel.tx%W)+W)%W;rel.ty=clamp(rel.ty,0,H);}
function relOrbit(dx,dy){relAnimStop();rel.yaw-=dx*0.006;rel.pitch=clamp(rel.pitch+dy*0.005,0.22,1.55);}
// Bodenpunkt (Meeresspiegel-Ebene) unter einem Bildschirmpunkt – Grundlage für „Karte am Finger festhalten“
function relGround(sx,sy){const cam=relCam();const t=Math.tan(REL_FOV/2),nx=(sx/vw*2-1)*t*vw/vh,ny=(1-sy/vh*2)*t;
  const d=[-cam.z[0]+cam.x[0]*nx+cam.y[0]*ny,-cam.z[1]+cam.x[1]*nx+cam.y[1]*ny,-cam.z[2]+cam.x[2]*nx+cam.y[2]*ny];if(d[1]>-1e-3)return null;
  const tt=(cam.T[1]-cam.C[1])/d[1];if(tt>rel.dist*10)return null;return {x:cam.C[0]+d[0]*tt,z:cam.C[2]+d[2]*tt,cx:cam.T[0],cz:cam.T[2]};}
function relSetTarget(x,z){rel.tx=(((mesh.cx||0)+x)%W+W)%W;rel.ty=clamp((mesh.cy||0)+z,0,H);}
function relGrab(px,py,nx,ny){relAnimStop();const g=relGround(px,py),q=relGround(nx,ny);
  if(g&&q){const dx=g.x-q.x,dz=g.z-q.z;const lim=rel.dist*0.5;relSetTarget(g.cx+clamp(dx,-lim,lim),g.cz+clamp(dz,-lim,lim));}else relPan(nx-px,ny-py);}
function relZoom(x,y,f){relAnimStop();const nd=clamp(rel.dist/f,16,700),k=1-nd/rel.dist,g=relGround(x,y);
  if(g)relSetTarget(g.cx+(g.x-g.cx)*k,g.cz+(g.z-g.cz)*k);rel.dist=nd;}
// weiche Kamerafahrten
let relAnim=null;
function relAnimStop(){relAnim=null;}
function animRel(to,ms){const from={yaw:rel.yaw,pitch:rel.pitch,dist:rel.dist,tx:rel.tx,ty:rel.ty};
  if(to.yaw!==undefined){let d=to.yaw-from.yaw;d-=TAU*Math.round(d/TAU);to.yaw=from.yaw+d;}
  if(to.tx!==undefined){let d=to.tx-from.tx;d-=W*Math.round(d/W);to.tx=from.tx+d;}
  const t0=performance.now(),me={};relAnim=me;
  const step=()=>{if(relAnim!==me)return;const u=Math.min(1,(performance.now()-t0)/(ms||450)),e=u<0.5?2*u*u:1-Math.pow(-2*u+2,2)/2;
    for(const k in to)rel[k]=from[k]+(to[k]-from[k])*e;rel.tx=((rel.tx%W)+W)%W;req();if(u<1)requestAnimationFrame(step);else relAnim=null;};requestAnimationFrame(step);}

