'use strict';
/* =========================================================
   Weltgenerator v2
   Ideen aus: Plattentektonik (Red Blob Games „planet generation“),
   Erosion & Abfluss (Martin O'Leary „Generating fantasy maps“),
   Regenschatten/Verdunstung (Red Blob Games mapgen4),
   Höhen-Bausteine
   ========================================================= */
function showBusy(t,p){$('#busy').classList.add('on');$('#busyT').textContent=t;$('#busyB').style.width=Math.round((p||0)*100)+'%';}
function hideBusy(){$('#busy').classList.remove('on');}
const ss=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

class Heap{
  constructor(c){this.cap=c||1<<16;this.k=new Int32Array(this.cap);this.v=new Float32Array(this.cap);this.n=0;}
  push(k,v){if(this.n>=this.cap){this.cap*=2;const a=new Int32Array(this.cap);a.set(this.k);this.k=a;const b=new Float32Array(this.cap);b.set(this.v);this.v=b;}
    let p=this.n++;const K=this.k,V=this.v;while(p>0){const q=(p-1)>>1;if(V[q]<=v)break;K[p]=K[q];V[p]=V[q];p=q;}K[p]=k;V[p]=v;}
  pop(){const K=this.k,V=this.v;const k=K[0];this.top=V[0];const lk=K[--this.n],lv=V[this.n];let p=0;const n=this.n;
    for(;;){let a=2*p+1;if(a>=n)break;if(a+1<n&&V[a+1]<V[a])a++;if(V[a]>=lv)break;K[p]=K[a];V[p]=V[a];p=a;}K[p]=lk;V[p]=lv;return k;}
}
function makeGrid(gw,gh){const g={w:gw,h:gh,n:gw*gh,cl:new Float64Array(gh),sl:new Float64Array(gh),co:new Float64Array(gw),so:new Float64Array(gw)};
  for(let j=0;j<gh;j++){const l=PI/2-(j+0.5)/gh*PI;g.cl[j]=Math.cos(l);g.sl[j]=Math.sin(l);}
  for(let i=0;i<gw;i++){const l=(i+0.5)/gw*TAU-PI;g.co[i]=Math.cos(l);g.so[i]=Math.sin(l);}return g;}
function upsample(src,sw,sh,cb){
  for(let j=0;j<H;j++){const v=(j+0.5)*sh/H-0.5;let y0=Math.floor(v);const fy=v-y0;const ya=clamp(y0,0,sh-1),yb=clamp(y0+1,0,sh-1);
    for(let i=0;i<W;i++){const u=(i+0.5)*sw/W-0.5;let x0=Math.floor(u);const fx=u-x0;const xa=(x0+sw)%sw,xb=(x0+1)%sw;
      const a=src[ya*sw+xa]*(1-fx)+src[ya*sw+xb]*fx, b=src[yb*sw+xa]*(1-fx)+src[yb*sw+xb]*fx;cb(j*W+i,a*(1-fy)+b*fy);}}
}
function boxBlur(f,gw,gh,r,passes){const t=new Float32Array(f.length);
  for(let p=0;p<passes;p++){
    for(let j=0;j<gh;j++){let s=0;const o=j*gw;for(let i=-r;i<=r;i++)s+=f[o+((i+gw)%gw)];for(let i=0;i<gw;i++){t[o+i]=s/(2*r+1);s+=f[o+((i+r+1)%gw)]-f[o+((i-r+gw)%gw)];}}
    for(let i=0;i<gw;i++){for(let j=0;j<gh;j++){let s=0,c=0;for(let d=-r;d<=r;d++){const jj=j+d;if(jj<0||jj>=gh)continue;s+=t[jj*gw+i];c++;}f[j*gw+i]=s/c;}}
  }}

/* ---------- Tektonik (grobes Raster 360×180) ----------
   Platten = Zufallsfüllung; Bewegung = Drift (Richtung + Geschwindigkeit am Plattenzentrum,
   umgerechnet in eine Rotation um einen Euler-Pol) + Eigendrehung.
   An jeder Grenze: Relativbewegung → Normalanteil (Druck: konvergent/divergent) und
   Tangentialanteil (Scherung: Transformstörung). Daraus Gebirge, Gräben, Inselbögen, Rücken, Rifts,
   die per Distanzfeld ins Platteninnere auslaufen. */
const TG_W=360,TG_H=180,TG_N=TG_W*TG_H;
const tg=makeGrid(TG_W,TG_H);
const tgPos=k=>{const j=(k/TG_W)|0,i=k-j*TG_W;return [tg.cl[j]*tg.so[i],tg.sl[j],tg.cl[j]*tg.co[i]];};
const tgNb4=(k,out)=>{const j=(k/TG_W)|0,i=k-j*TG_W;out[0]=j*TG_W+(i+1)%TG_W;out[1]=j*TG_W+(i+TG_W-1)%TG_W;out[2]=j>0?k-TG_W:-1;out[3]=j<TG_H-1?k+TG_W:-1;return out;};
const tgCell=(lonD,latD)=>clamp(Math.floor((90-latD)/180*TG_H),0,TG_H-1)*TG_W+((Math.floor((lonD+180)/360*TG_W)%TG_W)+TG_W)%TG_W;
function plateColor(n){return hsl2hex((n*137.508+20)%360,62,58);}
function createPlates(o,rand){
  const P=clamp(o.plates|0,2,120),grid=new Uint8Array(TG_N).fill(255),nb=[0,0,0,0];
  const rc=()=>{const z=rand()*2-1,la=Math.asin(z),lo=rand()*TAU-PI;return clamp(Math.floor((PI/2-la)/PI*TG_H),0,TG_H-1)*TG_W+clamp(Math.floor((lo+PI)/TAU*TG_W),0,TG_W-1);};
  let fr=[];for(let p=0;p<P;p++){let k;do k=rc();while(grid[k]!==255);grid[k]=p;fr.push(k);}
  while(fr.length){const idx=Math.floor(rand()*fr.length);const c=fr[idx];fr[idx]=fr[fr.length-1];fr.pop();tgNb4(c,nb);for(const m of nb)if(m>=0&&grid[m]===255){grid[m]=grid[c];fr.push(m);}}
  const area=new Float64Array(P),adj=Array.from({length:P},()=>new Set());
  for(let k=0;k<TG_N;k++){const j=(k/TG_W)|0;area[grid[k]]+=tg.cl[j];tgNb4(k,nb);for(const m of nb)if(m>=0&&grid[m]!==grid[k])adj[grid[k]].add(grid[m]);}
  const total=area.reduce((a,b)=>a+b,0),cont=new Uint8Array(P);
  if(o.fromLand){const lc=new Float64Array(P);for(let k=0;k<TG_N;k++){const j=(k/TG_W)|0,i=k-j*TG_W;const fk=Math.min(H-1,Math.floor((j+0.5)*H/TG_H))*W+Math.floor((i+0.5)*W/TG_W);if(world.height[fk]>world.sea)lc[grid[k]]+=tg.cl[j];}for(let p=0;p<P;p++)cont[p]=lc[p]>area[p]*0.4?1:0;}
  else{const target=o.land*total*1.08;let acc=0;const order=[...Array(P).keys()].sort(()=>rand()-0.5);
    if(o.layout==='pangaea'||o.layout==='zwei'){
      const starts=[order[0]];if(o.layout==='zwei'){const cen=new Float64Array(P*3);for(let k=0;k<TG_N;k++){const v=tgPos(k),p=grid[k];cen[p*3]+=v[0];cen[p*3+1]+=v[1];cen[p*3+2]+=v[2];}
        const s0=order[0];let far=order[1],best=2;for(const p of order){const d=cen[p*3]*cen[s0*3]+cen[p*3+1]*cen[s0*3+1]+cen[p*3+2]*cen[s0*3+2];const L=Math.hypot(cen[p*3],cen[p*3+1],cen[p*3+2])*Math.hypot(cen[s0*3],cen[s0*3+1],cen[s0*3+2]);const c=L?d/L:1;if(c<best){best=c;far=p;}}starts.push(far);}
      const fronts=starts.map(s=>[s]);starts.forEach(s=>{cont[s]=1;acc+=area[s];});let t=0;
      while(acc<target&&fronts.some(f=>f.length)){const f=fronts[t++%fronts.length];if(!f.length)continue;const p=f[Math.floor(rand()*f.length)];
        const cand=[...adj[p]].filter(q=>!cont[q]);if(!cand.length){f.splice(f.indexOf(p),1);continue;}const q=cand[Math.floor(rand()*cand.length)];cont[q]=1;acc+=area[q];f.push(q);}
    }else{for(const p of order){if(acc>=target)break;if(acc+area[p]>target*1.5&&acc>target*0.6)continue;cont[p]=1;acc+=area[p];}}}
  const plates=[];for(let p=0;p<P;p++)plates.push({id:p,name:makeName(rand)+'-Platte',color:plateColor(p),cont:!!cont[p],heading:Math.round(rand()*360),speed:+(0.5+rand()*0.9).toFixed(2),spin:+((rand()-0.5)*0.5).toFixed(2)});
  return {grid,plates,v:1};
}
function plateCenters(T){const s=new Float64Array(256*3);for(let k=0;k<TG_N;k++){const p=T.grid[k];if(p===255)continue;const v=tgPos(k);s[p*3]+=v[0];s[p*3+1]+=v[1];s[p*3+2]+=v[2];}
  const c={};for(const P of T.plates){const x=s[P.id*3],y=s[P.id*3+1],z=s[P.id*3+2],L=Math.hypot(x,y,z);c[P.id]=L?[x/L,y/L,z/L]:null;}return c;}
function plateMotion(P,c){ // → Funktion Geschwindigkeit(p)
  if(!c)return ()=>[0,0,0];const lon=Math.atan2(c[0],c[2]),lat=Math.asin(clamp(c[1],-1,1));
  const E=[Math.cos(lon),0,-Math.sin(lon)],Nn=[-Math.sin(lat)*Math.sin(lon),Math.cos(lat),-Math.sin(lat)*Math.cos(lon)];const th=P.heading*D2R;
  const d=[Math.cos(th)*Nn[0]+Math.sin(th)*E[0],Math.cos(th)*Nn[1]+Math.sin(th)*E[1],Math.cos(th)*Nn[2]+Math.sin(th)*E[2]];
  const a=[c[1]*d[2]-c[2]*d[1],c[2]*d[0]-c[0]*d[2],c[0]*d[1]-c[1]*d[0]];const s=P.speed,w=P.spin;
  return p=>[s*(a[1]*p[2]-a[2]*p[1])+w*(c[1]*p[2]-c[2]*p[1]),s*(a[2]*p[0]-a[0]*p[2])+w*(c[2]*p[0]-c[0]*p[2]),s*(a[0]*p[1]-a[1]*p[0])+w*(c[0]*p[1]-c[1]*p[0])];}
// Grenzen klassifizieren (für Anzeige & Höhenfelder)
function tectBoundaries(T){
  const cen=plateCenters(T),vel={};for(const P of T.plates)vel[P.id]=plateMotion(P,cen[P.id]);
  const byId={};for(const P of T.plates)byId[P.id]=P;
  const btype=new Uint8Array(TG_N),bconv=new Float32Array(TG_N),bnb=new Uint8Array(TG_N).fill(255),nb=[0,0,0,0];
  for(let k=0;k<TG_N;k++){const p=T.grid[k];if(p===255||!byId[p])continue;tgNb4(k,nb);const pc=tgPos(k);let best=0,bt=0,bq=255;
    for(const m of nb){if(m<0)continue;const q=T.grid[m];if(q===p||q===255||!byId[q])continue;
      const pm=tgPos(m);let d=[pm[0]-pc[0],pm[1]-pc[1],pm[2]-pc[2]];const L=Math.hypot(...d)||1;d=d.map(x=>x/L);
      const va=vel[p](pc),vb=vel[q](pc),rv=[va[0]-vb[0],va[1]-vb[1],va[2]-vb[2]];
      const conv=rv[0]*d[0]+rv[1]*d[1]+rv[2]*d[2];const shear=Math.sqrt(Math.max(0,rv[0]*rv[0]+rv[1]*rv[1]+rv[2]*rv[2]-conv*conv));
      const type=conv>0.22?1:conv<-0.22?2:shear>0.3?3:4;const mag=type===3?shear:Math.abs(conv);
      if(mag>=best){best=mag;bt=type;bq=q;bconv[k]=conv;}}
    btype[k]=bt;bnb[k]=bq;}
  return {btype,bconv,bnb,cen,byId};
}
function tectFields(T){
  const B=tectBoundaries(T),{btype,bconv,bnb,byId}=B,nb=[0,0,0,0];
  // Quellen getrennt nach Wirkung: C = Kontinent (Gebirge +, Rifts −), R = ozeanische Rücken, A = Inselbögen, D = Tiefseegräben
  const S={C:[new Float32Array(TG_N),new Float32Array(TG_N)],Cn:[new Float32Array(TG_N),new Float32Array(TG_N)],R:[new Float32Array(TG_N),new Float32Array(TG_N)],A:[new Float32Array(TG_N),new Float32Array(TG_N)],D:[new Float32Array(TG_N),new Float32Array(TG_N)]};
  const put=(f,k,val,w)=>{const [sv,sw]=S[f];if(Math.abs(val)>Math.abs(sv[k])){sv[k]=val;sw[k]=w;}};
  for(let k=0;k<TG_N;k++){const t=btype[k];if(!t||t===4)continue;const A=byId[T.grid[k]],Bq=byId[bnb[k]];if(!A||!Bq)continue;const ca=A.cont,cb=Bq.cont,conv=bconv[k];const st=Math.min(Math.abs(conv),2)/2;
    if(t===1){ // Kollision
      if(ca&&cb)put('C',k,0.5+0.6*st,3.5+3*st);            // Kontinent–Kontinent: Hochgebirge
      else if(ca&&!cb)put('C',k,0.38+0.42*st,2.4+1.4*st);  // Küstengebirge auf der Kontinentseite
      else if(!ca&&cb)put('D',k,-0.3-0.25*st,1.5);          // Tiefseegraben vor dem Kontinent
      else if(A.id<Bq.id)put('A',k,0.25+0.3*st,2+0.8*st);   // Ozean–Ozean: Inselbogen mit Vulkaninseln
      else put('D',k,-0.25-0.15*st,1.2);}
    else if(t===2){ // Auseinanderdriften
      if(!ca&&!cb)put('R',k,0.18+0.1*st,4);                 // mittelozeanischer Rücken (bleibt unter Wasser)
      else if(ca&&cb)put('Cn',k,-0.18-0.2*st,2+st);         // Grabenbruch im Kontinent
      else if(ca)put('Cn',k,-0.06,1.8);}
    else if(t===3&&ca&&cb)put('C',k,0.08,1.2);              // Transform nur an Land leicht hügelig
  }
  const field=(sv,sw)=>{const dist=new Float32Array(TG_N).fill(1e9),src=new Int32Array(TG_N).fill(-1),h=new Heap(1<<14);
    for(let k=0;k<TG_N;k++)if(sv[k]){dist[k]=0;src[k]=k;h.push(k,0);}
    while(h.n){const c=h.pop(),dc=h.top;if(dc>dist[c])continue;const j=(c/TG_W)|0,s=src[c];if(dc>sw[s]*2.6)continue;tgNb4(c,nb);
      for(let q=0;q<4;q++){const m=nb[q];if(m<0)continue;const nd=dc+(q<2?Math.max(0.05,tg.cl[j]):1);if(nd<dist[m]){dist[m]=nd;src[m]=s;h.push(m,nd);}}}
    const out=new Float32Array(TG_N);for(let k=0;k<TG_N;k++){const s=src[k];if(s<0)continue;const x=dist[k]/sw[s];out[k]=sv[s]*Math.exp(-x*x);}boxBlur(out,TG_W,TG_H,1,2);return out;};
  const C=field(...S.C),Cn=field(...S.Cn);for(let k=0;k<TG_N;k++)C[k]+=Cn[k];
  const R=field(...S.R),Ar=field(...S.A),D=field(...S.D);
  const isC=k=>{const P=byId[T.grid[k]];return P?P.cont:false;};
  const dist=new Float32Array(TG_N).fill(1e9),h2=new Heap(1<<14);
  for(let k=0;k<TG_N;k++){tgNb4(k,nb);for(const m of nb)if(m>=0&&isC(m)!==isC(k)){dist[k]=0;h2.push(k,0);break;}}
  while(h2.n){const c=h2.pop(),dc=h2.top;if(dc>dist[c])continue;const j=(c/TG_W)|0;tgNb4(c,nb);for(let q=0;q<4;q++){const m=nb[q];if(m<0)continue;const nd=dc+(q<2?Math.max(0.05,tg.cl[j]):1);if(nd<dist[m]){dist[m]=nd;h2.push(m,nd);}}}
  const sd=new Float32Array(TG_N);for(let k=0;k<TG_N;k++)sd[k]=isC(k)?dist[k]+0.5:-(dist[k]+0.5);
  return {sd,C,R,A:Ar,D,gw:TG_W,gh:TG_H};
}
const tectUp=f=>{const o=new Float32Array(N);upsample(f,TG_W,TG_H,(k,v)=>o[k]=v);return o;};
// Ozean-Formen: Rücken bleiben unter Wasser; an Ozean–Ozean-Kollisionen hebt sich eine Bogen-Schwelle
// bis knapp unter den Meeresspiegel (unabhängig von der Tiefe des Meeresbodens), auf der eine Kette
// von Vulkaninseln durch die Oberfläche bricht. Der Tiefseegraben zieht den Bogen nicht mehr mit nach unten.
function oceanFeature(base,r,a,d,spot,mt,arcs){
  const af=a>0?clamp(a/0.28,0,1):0;                               // Bogen-Einfluss 0…1
  let h=base+d*mt*(1-af);
  if(r>0)h=Math.min(h+r*mt*0.7,Math.max(h,-0.12));               // Rücken: angehoben, aber Deckel bei ≈ −1000 m
  if(af>0){const s=ss(0,1,af),plat=-0.03-0.06*(1-af);
    if(h<plat)h+=(plat-h)*s;                                      // Bogen-Schwelle: flacher Sockel knapp unter Wasser
    if(arcs&&spot>0)h+=spot*s*(0.07+0.07*mt);}                    // Vulkan-Kette durchstößt die Oberfläche
  return h;
}
// Höhen aus Tektonik zusammensetzen (Basis + Hügel + Gebirge)
async function composeTect(T,o,raw,B){
  const r=mulberry32(hashStr('t'+o.seed)),nA=makeNoise(r),nB=makeNoise(r),nC=makeNoise(r),nE=makeNoise(r),nV=makeNoise(r);
  const tc=tectFields(T),SD=tectUp(tc.sd),C=tectUp(tc.C),RR=tectUp(tc.R),AA=tectUp(tc.A),DD=tectUp(tc.D);const mt=o.mount,arcs=o.arcs!==false;
  for(let j=0;j<H;j++){const cl=cosLat[j],sl=sinLat[j];
    for(let i=0;i<W;i++){const k=j*W+i,x=cl*sinLon[i],y=sl,z=cl*cosLon[i];
      const wx=x+0.1*nA(x*2+11,y*2,z*2),wy=y+0.1*nA(x*2,y*2+23,z*2),wz=z+0.1*nA(x*2,y*2,z*2+37);
      const cn=fbm(nB,wx*3.2,wy*3.2,wz*3.2,5,0.55);const sd=SD[k]+cn*o.coast;
      const base=sd>0?0.03+0.2*ss(0,14,sd):-0.04-0.6*ss(0,9,-sd);const hills=fbm(nC,wx*7,wy*7,wz*7,4,0.5);
      if(sd>0){let rr=1-Math.abs(nE(wx*11,wy*11,wz*11));rr*=rr;const m=C[k]*mt;raw[k]=base+hills*0.1+(m>0?m*(0.55+0.65*rr):m);}
      else{const islv=o.isl==null?0.5:o.isl;const sp=(AA[k]>0.02&&islv>0.001)?Math.pow(clamp(nV(wx*18,wy*18,wz*18)*2.2+(-1+1.15*islv),0,1),1.5):0;
        // Küstengebirge, die über die Küste hinausstrahlen, laufen im Meer flach aus statt Berge zu bilden
        const cm=C[k]*mt;const shelf=cm>0?Math.min(cm*0.25,Math.max(0,-0.03-(base+hills*0.05))):cm*0.5;
        raw[k]=oceanFeature(base+hills*0.05+shelf,RR[k],AA[k],DD[k],sp,mt,arcs);}}
    if(B&&j%45===0)await B('Kontinente & Gebirge formen sich …',0.1+0.3*j/H);}
  return C;
}
function normalizeHeights(raw,land,seed,natural){
  const rr=mulberry32(hashStr('q'+seed)),sam=new Float32Array(80000);
  for(let s=0;s<sam.length;s++){const zz=rr()*2-1,la=Math.asin(zz),lo=rr()*TAU-PI;const j=clamp(Math.floor((PI/2-la)/PI*H),0,H-1),i=clamp(Math.floor((lo+PI)/TAU*W),0,W-1);sam[s]=raw[j*W+i];}
  sam.sort();let t=sam[Math.floor((1-land)*(sam.length-1))];if(natural)t=clamp(t,-0.03,0.04);const hiL=sam[Math.floor(sam.length*0.998)],loO=sam[Math.floor(sam.length*0.004)];
  for(let k=0;k<N;k++){const v=raw[k]-t;world.height[k]=world.sea+(v>0?Math.min(1-world.sea,0.006+0.95*Math.pow(v/(hiL-t),1.2)):-Math.min(1+world.sea,0.01+Math.pow(-v/(t-loO+1e-6),0.8)));}
}
function landFraction(){let a=0,t=0;for(let j=0;j<H;j+=2){const c=cosLat[j];for(let i=0;i<W;i+=2){t+=c;if(world.height[j*W+i]>world.sea)a+=c;}}return t?a/t:0.3;}
function contFraction(T){const byId={};for(const P of T.plates)byId[P.id]=P;let a=0,t=0;for(let k=0;k<TG_N;k++){const j=(k/TG_W)|0;t+=tg.cl[j];const P=byId[T.grid[k]];if(P&&P.cont)a+=tg.cl[j];}return t?a/t:0.3;}

/* ---------- Abfluss: Priority-Flood (Senken füllen, Fließrichtung, Reihenfolge) ---------- */
const NB8DI=[1,-1,0,0,1,-1,1,-1],NB8DJ=[0,0,-1,1,-1,-1,1,1];
function stepLen(j,q){const c=Math.max(0.05,cosLat[j]);return q<2?c:q<4?1:Math.sqrt(1+c*c);}
function priorityFlood(){
  const hg=world.height,sea=world.sea,filled=new Float32Array(hg),recv=new Int32Array(N).fill(-1),closed=new Uint8Array(N),order=new Int32Array(N);let cnt=0;
  const heap=new Heap(1<<18);
  for(let k=0;k<N;k++)if(hg[k]<=sea)closed[k]=1;
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){const k=j*W+i;if(closed[k])continue;
    for(let q=0;q<4;q++){const jj=j+NB8DJ[q];if(jj<0||jj>=H)continue;const m=jj*W+(i+NB8DI[q]+W)%W;if(hg[m]<=sea){closed[k]=1;recv[k]=m;heap.push(k,hg[k]);break;}}}
  if(!heap.n){let lo=0;for(let k=1;k<N;k++)if(hg[k]<hg[lo])lo=k;closed[lo]=1;heap.push(lo,hg[lo]);}
  while(heap.n){const c=heap.pop();order[cnt++]=c;const fc=filled[c],j=(c/W)|0,i=c-j*W;
    for(let q=0;q<8;q++){const jj=j+NB8DJ[q];if(jj<0||jj>=H)continue;const m=jj*W+(i+NB8DI[q]+W)%W;if(closed[m])continue;closed[m]=1;
      const f=hg[m]>fc+1e-6?hg[m]:fc+1e-6;filled[m]=f;recv[m]=c;heap.push(m,f);}}
  return {filled,recv,order,cnt};
}
function flux(pf,useRain){const hg=world.height,sea=world.sea,F=new Float32Array(N),mo=world.moist;
  for(let k=0;k<N;k++)if(hg[k]>sea)F[k]=useRain?0.08+mo[k]/255:1;
  for(let x=pf.cnt-1;x>=0;x--){const c=pf.order[x],r=pf.recv[c];if(r>=0&&hg[r]>sea)F[r]+=F[c];}return F;}

/* ---------- Hydraulische Erosion (O'Leary: E = min(cap, c1·S·√F + c2·S²)) ---------- */
async function erode(iters,strength,prog){
  const hg=world.height,sea=world.sea;
  for(let it=0;it<iters;it++){
    if(prog){prog(it/iters);await tick();}
    const pf=priorityFlood(),F=flux(pf,true);
    const c1=0.0045*strength,c2=0.25*strength,cap=0.045;
    for(let x=0;x<pf.cnt;x++){const c=pf.order[x],r=pf.recv[c];if(r<0)continue;const j=(c/W)|0;const dj=((r/W)|0)-j;let di=(r-((r/W)|0)*W)-(c-j*W);if(di>1)di-=W;if(di<-1)di+=W;
      const q=dj===0?0:di===0?2:4;const S=(hg[c]-hg[r])/stepLen(j,q);if(S<=0)continue;
      const E=Math.min(cap,c1*S*Math.sqrt(F[c])+c2*S*S);const floor=(hg[r]>sea?hg[r]:sea)+2e-5;let nh=hg[c]-E;if(nh<floor)nh=Math.min(hg[c],floor);hg[c]=nh;}
    // leichte Hangdiffusion (gegen Pixel-Schluchten)
    const t=new Float32Array(hg);for(let j=1;j<H-1;j++)for(let i=0;i<W;i++){const k=j*W+i;if(hg[k]<=sea)continue;const av=(t[j*W+(i+1)%W]+t[j*W+(i+W-1)%W]+t[k-W]+t[k+W])*0.25;const nv=hg[k]+(av-hg[k])*0.18;hg[k]=nv>sea?nv:sea+1e-4;}
  }
}
/* ---------- Küsten aufräumen (Mehrheitsregel) ---------- */
function cleanCoast(passes){const hg=world.height,sea=world.sea;
  for(let p=0;p<passes;p++){const land=new Uint8Array(N);for(let k=0;k<N;k++)land[k]=hg[k]>sea?1:0;
    for(let j=1;j<H-1;j++)for(let i=0;i<W;i++){const k=j*W+i;let c=0;for(let q=0;q<8;q++)c+=land[(j+NB8DJ[q])*W+(i+NB8DI[q]+W)%W];
      if(land[k]&&c<=1)hg[k]=sea-0.01;else if(!land[k]&&c>=7)hg[k]=sea+0.006;}}}

/* ---------- Binnenmeere: kleine abgeschlossene Wasserflächen werden zu Becken (später ggf. Seen) ---------- */
function fillInlandSeas(maxCells){const hg=world.height,sea=world.sea,seen=new Uint8Array(N),st=[];
  for(let k0=0;k0<N;k0++){if(hg[k0]>sea||seen[k0])continue;const comp=[];st.push(k0);seen[k0]=1;
    while(st.length){const c=st.pop();comp.push(c);if(comp.length>maxCells+1){}const j=(c/W)|0,i=c-j*W;for(let q=0;q<8;q++){const jj=j+NB8DJ[q];if(jj<0||jj>=H)continue;const m=jj*W+(i+NB8DI[q]+W)%W;if(hg[m]<=sea&&!seen[m]){seen[m]=1;st.push(m);}}}
    if(comp.length<=maxCells)for(const c of comp)hg[c]=sea+0.002;}}
/* ---------- Klima: Winde, Verdunstung, Steigungsregen & Regenschatten (mapgen4-Prinzip) ---------- */
function simulateClimate(){
  const hg=world.height,sea=world.sea,lk=world.lake,det=world.detail,out=new Float32Array(N);
  for(let j=0;j<H;j++){
    const al=Math.abs(latC[j])*R2D,T=clamp(1-al/90+world.temp,0,1),sat=0.2+0.8*T,s=Math.max(0.04,cosLat[j]);
    // Passat & polare Ostwinde (<30°, >60°) vs. Westwinde (30–60°), weich überblendet
    const wW=ss(24,36,al)*(1-ss(54,66,al));
    for(const dir of [-1,1]){const wgt=dir>0?wW:1-wW;if(wgt<0.001)continue;
    let hum=sat*0.5;
    for(let pass=0;pass<2;pass++)for(let n=0;n<W;n++){const i=dir>0?n:W-1-n,k=j*W+i,h=hg[k];let m;
      if(h<=sea||isLk(lk[k])){hum+=(sat-hum)*0.045*s;m=hum/sat;}
      else{const e=(h-sea)/(1-sea);const rain=hum*0.0035*s;hum-=rain;let oro=0;const capv=sat*Math.max(0.05,1-e*1.35);if(hum>capv){oro=(hum-capv)*0.4;hum-=oro;}
        m=hum/sat*0.9+oro/s*6;}
      if(pass)out[k]+=m*wgt;}}
  }
  boxBlur(out,W,H,6,2);
  for(let j=0;j<H;j++){const al=Math.abs(latC[j])*R2D;const z=0.16*Math.exp(-((al/9)**2))-0.18*Math.exp(-(((al-26)/8)**2));
    for(let i=0;i<W;i++){const k=j*W+i;world.moist[k]=clamp((out[k]*0.85+z+det[k]/127*0.06)*255,0,255);}}
  world.climate='sim';updateClimateRows();
}
/* ---------- Seen & Flüsse aus dem Abfluss ---------- */
function computeHydrology(density){
  const hg=world.height,sea=world.sea,lk=world.lake;
  const userLk=new Uint8Array(N);for(let k=0;k<N;k++)if(lk[k]>=2)userLk[k]=lk[k];
  const pf=priorityFlood();
  // flache Senken auffüllen, nur tiefe & große Becken werden Seen
  let thr=0.03;{const ds=[];let nl=0;for(let k=0;k<N;k+=2)if(hg[k]>sea){nl++;const d=pf.filled[k]-hg[k];if(d>thr)ds.push(d);}
    const maxL=Math.floor(nl*0.015);if(ds.length>maxL){ds.sort((a,b)=>b-a);thr=ds[maxL];}}
  lk.fill(0);for(let k=0;k<N;k++){if(hg[k]<=sea)continue;const d=pf.filled[k]-hg[k];if(d>thr)lk[k]=1;}
  {const seen=new Uint8Array(N),st=[];for(let k0=0;k0<N;k0++){if(!lk[k0]||seen[k0])continue;const comp=[];st.push(k0);seen[k0]=1;let mnD=1e9;
    while(st.length){const c=st.pop();comp.push(c);const j=(c/W)|0,i=c-j*W;for(let q=0;q<8;q++){const jj=j+NB8DJ[q];if(jj<0||jj>=H)continue;const m=jj*W+(i+NB8DI[q]+W)%W;if(hg[m]>sea&&!seen[m]&&pf.filled[m]-hg[m]>0){seen[m]=1;st.push(m);if(!lk[m])lk[m]=2;}}}
    const keep=comp.filter(c=>lk[c]===1).length>=120;for(const c of comp){if(keep)lk[c]=1;else{lk[c]=0;hg[c]=pf.filled[c];}}}}
  for(let k=0;k<N;k++){if(hg[k]>sea&&!lk[k]&&pf.filled[k]>hg[k])hg[k]=pf.filled[k];}
  for(let k=0;k<N;k++)if(userLk[k]&&hg[k]>sea)lk[k]=userLk[k];
  markDirty(0,H-1);
  const F=flux(pf,true);
  // Schwelle so wählen, dass ein Anteil der Landfläche Fluss ist
  const vals=[];for(let k=0;k<N;k+=3)if(hg[k]>sea&&!isLk(lk[k]))vals.push(F[k]);
  if(vals.length<50){world.lines=world.lines.filter(l=>!(l.auto&&l.type==='river'));return 0;}
  const fa=Float32Array.from(vals).sort();const T=Math.max(20,fa[Math.floor(fa.length*(1-Math.min(0.2,0.013*density)))]);
  const isR=k=>hg[k]>sea&&!isLk(lk[k])&&F[k]>=T;const hasDonor=new Uint8Array(N);
  for(let k=0;k<N;k++)if(isR(k)){const r=pf.recv[k];if(r>=0)hasDonor[r]=1;}
  world.lines=world.lines.filter(l=>!(l.auto&&l.type==='river'));
  const vis=new Uint8Array(N);let made=0;
  for(let k0=0;k0<N;k0++){if(!isR(k0)||hasDonor[k0])continue;
    const path=[k0];vis[k0]=1;let k=k0;
    for(let s=0;s<6000;s++){const r=pf.recv[k];if(r<0)break;path.push(r);if(hg[r]<=sea||isLk(lk[r])||vis[r])break;vis[r]=1;k=r;}
    if(path.length<7)continue;
    const pts=[],ws=[];let pl=null;
    for(let q=0;q<path.length;q++){if(q%2&&q!==path.length-1)continue;const p=path[q],j=(p/W)|0,i=p-j*W;let lon=(i+0.5)/W*360-180;if(pl!==null){while(lon-pl>180)lon-=360;while(pl-lon>180)lon+=360;}pl=lon;
      pts.push(lon,90-(j+0.5)/H*180);ws.push(clamp(0.5*Math.sqrt(F[Math.min(p===path[path.length-1]?path[path.length-2]:p,N-1)]/T),0.55,3.6));}
    const sm=chaikinW(chaikinW({pts,ws}));
    world.lines.push({id:nid(),type:'river',pts:sm.pts,ws:sm.ws,w:sm.ws[sm.ws.length-1],auto:true});made++;}
  ovDirty=true;return made;
}
function chaikin(p){const n=p.length/2;if(n<3)return p;const o=[p[0],p[1]];for(let i=0;i<n-1;i++){const ax=p[2*i],ay=p[2*i+1],bx=p[2*i+2],by=p[2*i+3];o.push(ax*0.75+bx*0.25,ay*0.75+by*0.25,ax*0.25+bx*0.75,ay*0.25+by*0.75);}o.push(p[2*n-2],p[2*n-1]);return o;}
function chaikinW({pts,ws}){const n=ws.length;if(n<3)return {pts,ws};const p=[pts[0],pts[1]],w=[ws[0]];
  for(let i=0;i<n-1;i++){const ax=pts[2*i],ay=pts[2*i+1],bx=pts[2*i+2],by=pts[2*i+3];p.push(ax*0.75+bx*0.25,ay*0.75+by*0.25,ax*0.25+bx*0.75,ay*0.25+by*0.75);w.push(ws[i]*0.75+ws[i+1]*0.25,ws[i]*0.25+ws[i+1]*0.75);}
  p.push(pts[2*n-2],pts[2*n-1]);w.push(ws[n-1]);return {pts:p,ws:w};}

/* ---------- Hauptablauf ---------- */
const PRESETS={
  kontinente:{n:'Kontinente',d:'Mehrere Kontinente, verteilt wie auf der Erde',plates:16,land:0.32,layout:'random'},
  pangaea:{n:'Superkontinent',d:'Eine riesige zusammenhängende Landmasse',plates:14,land:0.32,layout:'pangaea'},
  zwei:{n:'Zwei Welten',d:'Zwei große Kontinente, getrennt durch Ozeane',plates:16,land:0.34,layout:'zwei'},
  archipel:{n:'Archipel',d:'Viele Inseln, Inselbögen und kleine Landmassen',plates:34,land:0.17,layout:'random'},
  wasser:{n:'Wasserwelt',d:'Wenige Inseln in einem endlosen Ozean',plates:22,land:0.07,layout:'random'},
  klassisch:{n:'Klassisch',d:'Reines Rauschen ohne Tektonik (wie v1)',plates:0,land:0.36,layout:'noise'}
};
async function generateWorld(o){
  if(editMode)stopEdit();closeInfo();
  const B=(t,p)=>{showBusy(t,p);return tick();};
  await B('Welt wird erschaffen …',0);await tick();
  const w=emptyWorld(o.name,o.seed);w.climate='sim';
  const rand=mulberry32(hashStr(String(o.seed)));
  const nA=makeNoise(rand),nB=makeNoise(rand),nC=makeNoise(rand),nD=makeNoise(rand),nE=makeNoise(rand);
  const DW=720,DH=360,de=new Float32Array(DW*DH);
  for(let j=0;j<DH;j++){const la=PI/2-(j+0.5)/DH*PI,cl=Math.cos(la),sl=Math.sin(la);for(let i=0;i<DW;i++){const lo=(i+0.5)/DW*TAU-PI;de[j*DW+i]=fbm(nD,cl*Math.sin(lo)*16,sl*16,cl*Math.cos(lo)*16,3,0.55);}}
  upsample(de,DW,DH,(k,v)=>{w.detail[k]=clamp(v*190,-127,127);});
  world=w;tectVer++;grid.built='';grid._lf=null;if(DLG.grid)closeDlg('grid');
  if(o.empty){for(let k=0;k<N;k++)w.height[k]=-0.42+w.detail[k]/127*0.06;}
  else{
    const raw=new Float32Array(N);const mt=o.mount;
    if(o.layout!=='noise'){
      await B('Tektonische Platten driften …',0.06);
      const T=createPlates(o,rand);w.tect=T;await composeTect(T,o,raw,B);
    }else{
      w.tect=null;const sc=o.scale||1.6;
      for(let j=0;j<H;j++){const cl=cosLat[j],sl=sinLat[j];
        for(let i=0;i<W;i++){const x=cl*sinLon[i],y=sl,z=cl*cosLon[i];
          const wx=x+0.22*nA(x*1.3+11,y*1.3,z*1.3),wy=y+0.22*nA(x*1.3,y*1.3+23,z*1.3),wz=z+0.22*nA(x*1.3,y*1.3,z*1.3+37);
          let h=fbm(nB,wx*sc,wy*sc,wz*sc,6,0.52);let r=1-Math.abs(nA(wx*sc*2.4+7,wy*sc*2.4,wz*sc*2.4));r=r*r*r;
          const smv=clamp((h+0.05)/0.35,0,1);raw[j*W+i]=h+r*mt*0.32*smv*smv;}
        if(j%45===0)await B('Kontinente entstehen …',0.1+0.3*j/H);}
    }
    normalizeHeights(raw,o.land,o.seed,o.layout!=='noise');
    cleanCoast(2);fillInlandSeas(4000);
    if(o.erosion>0){await B('Regen formt Täler (Erosion) …',0.45);
      simulateClimate();await erode(Math.round(2+o.erosion*2),o.erosion,p=>showBusy('Regen formt Täler (Erosion) …',0.45+0.3*p));cleanCoast(1);}
  }
  await B('Winde & Niederschlag berechnen …',0.78);
  updateClimateRows();simulateClimate();
  if(!o.empty){
    await B('Seen & Flüsse entstehen …',0.84);simulateClimate();computeHydrology(o.rivers?1:0.0001);
    if(!o.rivers)world.lines=world.lines.filter(l=>!l.auto);
    if(o.states){await B('Reiche werden gegründet …',0.92);genStates(o.stateCount||12,mulberry32(hashStr('s'+o.seed)));}
  }
  rebuildStateColors();undoStack=[];redoStack=[];updUndo();
  await B('Fast fertig …',1);
  fullRefresh();resetView();hideBusy();changed();
}

/* ---------- Reiche ---------- */
function genStates(count,rand){
  const hg=world.height,sea=world.sea;
  world.states=[];world.state.fill(0);
  world.markers=world.markers.filter(m=>!m.auto);world.labels=world.labels.filter(l=>!l.auto);
  const seeds=[];let tries=0,minD=30*D2R;
  while(seeds.length<count&&tries<count*600){
    tries++;if(tries%(count*60)===0)minD*=0.8;
    const zz=rand()*2-1,la=Math.asin(zz),lo=rand()*TAU-PI;
    const j=clamp(Math.floor((PI/2-la)/PI*H),0,H-1),i=clamp(Math.floor((lo+PI)/TAU*W),0,W-1),k=j*W+i;
    if(hg[k]<=sea+0.01||hg[k]>sea+0.45||rowT[j]<0.2)continue;
    let ok=true;for(const s of seeds){const d=Math.acos(clamp(Math.sin(la)*Math.sin(s.la)+Math.cos(la)*Math.cos(s.la)*Math.cos(lo-s.lo),-1,1));if(d<minD){ok=false;break;}}
    if(!ok)continue;seeds.push({k,j,i,la,lo});
  }
  if(!seeds.length)return 0;
  const hue0=rand()*360;
  seeds.forEach((s,n)=>{s.id=n+1;s.pow=0.7+rand()*0.8;const base=makeName(rand);
    world.states.push({id:s.id,name:FORMS[Math.floor(rand()*FORMS.length)]+' '+base,base,color:hsl2hex((hue0+n*137.508)%360,48+rand()*18,60+rand()*10)});});
  const cost=new Float32Array(N).fill(Infinity),own=new Uint8Array(N);
  let cap=1<<18,hk=new Int32Array(cap),hc=new Float32Array(cap),hn=0;
  const push=(k,c)=>{if(hn>=cap){cap*=2;const a=new Int32Array(cap);a.set(hk);hk=a;const b=new Float32Array(cap);b.set(hc);hc=b;}let p=hn++;while(p>0){const q=(p-1)>>1;if(hc[q]<=c)break;hk[p]=hk[q];hc[p]=hc[q];p=q;}hk[p]=k;hc[p]=c;};
  const pop=()=>{const k=hk[0];const lk=hk[--hn],lc=hc[hn];let p=0;for(;;){let a=2*p+1;if(a>=hn)break;if(a+1<hn&&hc[a+1]<hc[a])a++;if(hc[a]>=lc)break;hk[p]=hk[a];hc[p]=hc[a];p=a;}hk[p]=lk;hc[p]=lc;return k;};
  const pw=new Float32Array(256);for(const s of seeds){cost[s.k]=0;own[s.k]=s.id;pw[s.id]=s.pow;push(s.k,0);}
  while(hn>0){const c0=hc[0];const k=pop();if(c0>cost[k])continue;const j=(k/W)|0,i=k-j*W,o=own[k];
    const nb=[i>0?k-1:k+W-1,i<W-1?k+1:k-W+1,j>0?k-W:-1,j<H-1?k+W:-1];
    for(let q=0;q<4;q++){const n=nb[q];if(n<0)continue;const h=hg[n];if(h<=sea)continue;
      const step=q<2?Math.max(0.06,cosLat[j]):1;const nc=c0+step*(1+Math.max(0,h-sea)*7)*pw[o];
      if(nc<cost[n]){cost[n]=nc;own[n]=o;push(n,nc);}}}
  world.state.set(own);
  // Hauptstädte, Städte, Beschriftungen
  const sx=new Float64Array(256),sy=new Float64Array(256),sz=new Float64Array(256),sa=new Float64Array(256);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){const s=own[j*W+i];if(!s)continue;const c=cosLat[j];sx[s]+=c*cosLat[j]*sinLon[i];sy[s]+=c*sinLat[j];sz[s]+=c*cosLat[j]*cosLon[i];sa[s]+=c;}
  for(const s of seeds){
    const st=world.states[s.id-1];
    world.markers.push({id:nid(),type:'capital',name:makeName(rand),lon:s.lo*R2D,lat:s.la*R2D,auto:true});
    let placed=0,t=0;const pts=[[s.la,s.lo]];
    while(placed<3&&t<400){t++;const zz=rand()*2-1,la=Math.asin(zz),lo=rand()*TAU-PI;const j=clamp(Math.floor((PI/2-la)/PI*H),0,H-1),i=clamp(Math.floor((lo+PI)/TAU*W),0,W-1),k=j*W+i;
      if(own[k]!==s.id||hg[k]>sea+0.4)continue;let ok=true;for(const p of pts){const d=Math.acos(clamp(Math.sin(la)*Math.sin(p[0])+Math.cos(la)*Math.cos(p[0])*Math.cos(lo-p[1]),-1,1));if(d<4*D2R){ok=false;break;}}
      if(!ok)continue;pts.push([la,lo]);placed++;
      const coast=hg[i>0?k-1:k]<=sea||hg[i<W-1?k+1:k]<=sea||hg[j>0?k-W:k]<=sea||hg[j<H-1?k+W:k]<=sea;
      world.markers.push({id:nid(),type:coast?'port':(rand()<0.3?'village':'town'),name:makeName(rand),lon:lo*R2D,lat:la*R2D,auto:true});}
    const L=Math.hypot(sx[s.id],sy[s.id],sz[s.id]);if(L>0&&sa[s.id]>40){
      world.labels.push({id:nid(),text:st.base,lon:Math.atan2(sx[s.id],sz[s.id])*R2D,lat:Math.asin(sy[s.id]/L)*R2D,size:clamp(Math.sqrt(sa[s.id])*0.075,7,30),color:'#3a2c1e',auto:true,stateId:s.id});}
  }
  rebuildStateColors();
  settings.stateSel=world.states.length?world.states[0].id:0;
  return seeds.length;
}
