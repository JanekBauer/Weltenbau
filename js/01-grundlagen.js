'use strict';
/* =========================================================
   Grundlagen
   ========================================================= */
const W=1440, H=720, N=W*H;
const PI=Math.PI, TAU=2*PI, D2R=PI/180, R2D=180/PI;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tick=()=>new Promise(r=>setTimeout(r,0));

const latC=new Float64Array(H), sinLat=new Float64Array(H), cosLat=new Float64Array(H);
for(let j=0;j<H;j++){const l=PI/2-(j+0.5)/H*PI;latC[j]=l;sinLat[j]=Math.sin(l);cosLat[j]=Math.cos(l);}
const sinLon=new Float64Array(W), cosLon=new Float64Array(W);
for(let i=0;i<W;i++){const l=(i+0.5)/W*TAU-PI;sinLon[i]=Math.sin(l);cosLon[i]=Math.cos(l);}

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function hashStr(s){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0}

function makeNoise(rand){
  const p=new Uint8Array(256);for(let i=0;i<256;i++)p[i]=i;
  for(let i=255;i>0;i--){const r=Math.floor(rand()*(i+1));const t=p[i];p[i]=p[r];p[r]=t;}
  const perm=new Uint8Array(512),pm=new Uint8Array(512);
  for(let i=0;i<512;i++){perm[i]=p[i&255];pm[i]=perm[i]%12;}
  const g=new Float32Array([1,1,0,-1,1,0,1,-1,0,-1,-1,0,1,0,1,-1,0,1,1,0,-1,-1,0,-1,0,1,1,0,-1,1,0,1,-1,0,-1,-1]);
  const F3=1/3,G3=1/6;
  return function(x,y,z){
    let n0,n1,n2,n3;const s=(x+y+z)*F3;const i=Math.floor(x+s),j=Math.floor(y+s),k=Math.floor(z+s);
    const t=(i+j+k)*G3;const x0=x-(i-t),y0=y-(j-t),z0=z-(k-t);
    let i1,j1,k1,i2,j2,k2;
    if(x0>=y0){if(y0>=z0){i1=1;j1=0;k1=0;i2=1;j2=1;k2=0}else if(x0>=z0){i1=1;j1=0;k1=0;i2=1;j2=0;k2=1}else{i1=0;j1=0;k1=1;i2=1;j2=0;k2=1}}
    else{if(y0<z0){i1=0;j1=0;k1=1;i2=0;j2=1;k2=1}else if(x0<z0){i1=0;j1=1;k1=0;i2=0;j2=1;k2=1}else{i1=0;j1=1;k1=0;i2=1;j2=1;k2=0}}
    const x1=x0-i1+G3,y1=y0-j1+G3,z1=z0-k1+G3,x2=x0-i2+2*G3,y2=y0-j2+2*G3,z2=z0-k2+2*G3,x3=x0-1+3*G3,y3=y0-1+3*G3,z3=z0-1+3*G3;
    const ii=i&255,jj=j&255,kk=k&255;
    let t0=0.6-x0*x0-y0*y0-z0*z0;if(t0<0)n0=0;else{const gi=pm[ii+perm[jj+perm[kk]]]*3;t0*=t0;n0=t0*t0*(g[gi]*x0+g[gi+1]*y0+g[gi+2]*z0)}
    let t1=0.6-x1*x1-y1*y1-z1*z1;if(t1<0)n1=0;else{const gi=pm[ii+i1+perm[jj+j1+perm[kk+k1]]]*3;t1*=t1;n1=t1*t1*(g[gi]*x1+g[gi+1]*y1+g[gi+2]*z1)}
    let t2=0.6-x2*x2-y2*y2-z2*z2;if(t2<0)n2=0;else{const gi=pm[ii+i2+perm[jj+j2+perm[kk+k2]]]*3;t2*=t2;n2=t2*t2*(g[gi]*x2+g[gi+1]*y2+g[gi+2]*z2)}
    let t3=0.6-x3*x3-y3*y3-z3*z3;if(t3<0)n3=0;else{const gi=pm[ii+1+perm[jj+1+perm[kk+1]]]*3;t3*=t3;n3=t3*t3*(g[gi]*x3+g[gi+1]*y3+g[gi+2]*z3)}
    return 32*(n0+n1+n2+n3);
  };
}
function fbm(n,x,y,z,oct,gain){let a=1,f=1,s=0,t=0;for(let o=0;o<oct;o++){s+=a*n(x*f,y*f,z*f);t+=a;a*=gain;f*=2.03;}return s/t;}

/* =========================================================
   Daten
   ========================================================= */
const BIOMES=[null,
  {n:'Wüste',c:'#e3cf91'},{n:'Savanne',c:'#c9c27a'},{n:'Trockenwald',c:'#a3c463'},{n:'Regenwald',c:'#3e8f47'},
  {n:'Grasland',c:'#b4cd82'},{n:'Laubwald',c:'#6da35c'},{n:'Taiga',c:'#587e5b'},{n:'Tundra',c:'#a9a487'},
  {n:'Gletscher',c:'#eef4f6'},{n:'Sumpf',c:'#6b8f6e'},{n:'Gebirge',c:'#9c8f80'},{n:'Steppe',c:'#cdbd8b'},{n:'Ödland',c:'#7a6a60'}];
const hex2rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const BR=new Uint8Array(16),BG=new Uint8Array(16),BB=new Uint8Array(16);
BIOMES.forEach((b,i)=>{if(b){const c=hex2rgb(b.c);BR[i]=c[0];BG[i]=c[1];BB[i]=c[2];}});

const LAKE_ID=99;
const MARKER_TYPES=[['capital','Hauptstadt'],['town','Stadt'],['village','Dorf'],['castle','Burg'],['port','Hafen'],['temple','Tempel'],['dungeon','Dungeon'],['poi','Ort'],['note','Notiz']];
const MT_BASE={capital:5.2,town:3.8,village:2.4,castle:4.6,port:4,temple:4.2,dungeon:4.2,poi:3.6,note:4.4};
const MT_SHOW={capital:0.35,town:0.8,village:1.6,castle:1,port:1,temple:1.1,dungeon:1.1,poi:1.1,note:1.2};

function emptyWorld(name,seed){
  return {name:name||'Neue Welt',seed:seed||1,height:new Float32Array(N).fill(-0.45),moist:new Uint8Array(N).fill(128),detail:new Int8Array(N),
    biome:new Uint8Array(N),state:new Uint8Array(N),lake:new Uint8Array(N),climate:'sim',lakes:[],lands:[],states:[],lines:[],markers:[],labels:[],sea:0,temp:0,wet:0,nextId:1,cloudId:null,cloudAsset:null};
}
let world=emptyWorld();
const nid=()=>world.nextId++;

const settings={size:5,strength:55,rough:0.6,pStr:true,pSize:false,fingerDraw:true,biome:6,stateSel:0,lineW:1.4,roadW:1,markerType:'town',labelSize:14,labelColor:'#3a2c1e',style:'natur',relief:1,riverDensity:1,erosionStr:1};
const layers={relief:true,states:true,rivers:true,roads:true,markers:true,labels:true,grid:false,light:true};
let tool='view';
let mode='2d';

/* =========================================================
   Namen
   ========================================================= */
const SY1=['Al','Bel','Cor','Dra','El','Fen','Gar','Hal','Ir','Kar','Lor','Mor','Nor','Os','Pel','Quel','Ras','Sil','Tor','Ul','Val','Wen','Yr','Zan','Ar','Bra','Cael','Dun','Eld','Grim','Ith','Kel','Myr','Thal','Vor','Ost','Sturm','Eis','Nebel','Rab','Fal','Hel','Mar','Ser','Tir','Gol'];
const SY2=['a','e','i','o','u','ae','ia','ar','en','or','an','el','ir','un','',''];
const SY3=['dor','heim','mar','gard','thal','wyn','mund','burg','stein','fall','mere','dun','grad','ria','ien','land','furt','au','hold','wick','mark','ros','vale','esh','oth'];
const FORMS=['Königreich','Reich','Fürstentum','Herzogtum','Republik','Großreich','Bund','Grafschaft','Kaiserreich','Freistaat','Kalifat','Stammesland'];
function makeName(r){r=r||Math.random;const pk=a=>a[Math.floor(r()*a.length)];let n=pk(SY1)+(r()<0.55?pk(SY2):'')+pk(SY3);n=n.toLowerCase();return n[0].toUpperCase()+n.slice(1);}
function hsl2hex(h,s,l){s/=100;l/=100;const k=n=>(n+h/30)%12,a=s*Math.min(l,1-l),f=n=>l-a*Math.max(-1,Math.min(k(n)-3,Math.min(9-k(n),1)));return '#'+[f(0),f(8),f(4)].map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('');}

