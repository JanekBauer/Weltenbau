/* =========================================================
   Kontinentaldrift 2.0 – Superkontinent erzeugen & Platten wandern lassen
   Modelle (öffentlich beschrieben):
   • Kinematik: starre Platten drehen sich um feste Euler-Pole (v = ω × r) – wie Tectonics.js/pyTectonics, GPlates.
   • Überlappung/Lücke: Rückwärtsabbildung jeder Zelle; Lücken = Spreizung → neue ozeanische Kruste (Alter 0).
   • Subduktion nach Dichte: Kontinent schwimmt immer oben; bei Ozean gegen Ozean taucht die ältere,
     dichtere Kruste ab (Tectonics.js: Alter → Dichte).
   • Subduktions-Hebung nach Cortial et al. 2019 „Procedural Tectonic Planets“: ũ = u0·f(d)·g(v)·h(z)
     (f: Abstand zur Subduktionsfront bis r_s = 1800 km, g: Konvergenzgeschwindigkeit v/v0, h: Höhe²)
     → Vulkanbögen (Anden), Inselbögen und Tiefseegräben.
   • Kontinent-Kollision nach Cortial et al.: Δz = Δc·A·(1−(d/r)²)², r = r_c·√(v/v0 · A/A0), r_c = 4200 km
     → breite Faltengebirge mit Hochplateau (Himalaya/Tibet); wie PlaTec „Folding“ der Kollisionsmasse.
   • Slab-Pull nach Cortial et al.: ω ← ω + ε·Σ (c × q)/|c × q| – Platten werden zu ihren Subduktionszonen gezogen.
   • Plate-Rifting (Cortial et al.): große Platten zerbrechen zufällig (Poisson-Prozess) entlang einer Bruchlinie.
   • Ozeanboden-Alterung: Tiefe nach Stein & Stein 1992 (GDH1): 2600 m + 365·√t (t < 20 Mio. J.),
     sonst 5651 − 2473·e^(−0.0278·t) → junge Rücken flach, alte Becken tief.
   • Hotspots (Mantel-Plumes, ortsfest): Platten wandern darüber → Inselketten wie Hawaii, die danach absinken.
   • Abtragung: Kontinent-Erosion & Diffusion, Ozean-Dämpfung.
   Zeitschritt: fest 10 Mio. Jahre.
   ========================================================= */
const driftOpt={myr:100,mountains:true,subduct:true,slab:true,rift:true,hot:true,age:true,moveObjs:true,post:true,states:true};
let driftRun=null;
const DRIFT_DT=10;                  // Mio. Jahre je Schritt
const RAD_PER_MYR=4*10/PLANET_R;    // 1 Geschwindigkeitseinheit = 4 cm/Jahr = 40 km je Mio. Jahre
const DV0=2.5;                      // v0 = 100 mm/Jahr (Cortial et al.) in Geschwindigkeitseinheiten
const D_RS=1800, D_RC=4200, D_A0=3e6; // km, km, km²
const gdhDepth=a=>a<20?2600+365*Math.sqrt(Math.max(0,a)):5651-2473*Math.exp(-0.0278*a); // Meter
const gdhAge=d=>d<=2600?0:d<=4232?((d-2600)/365)**2:d>=5640?250:-Math.log((5651-d)/2473)/0.0278;
const dss=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
function plateOmega(P,c){ // Winkelgeschwindigkeits-Vektor (rad je Mio. Jahre)
  if(!c)return [0,0,0];const lon=Math.atan2(c[0],c[2]),lat=Math.asin(clamp(c[1],-1,1));
  const E=[Math.cos(lon),0,-Math.sin(lon)],Nn=[-Math.sin(lat)*Math.sin(lon),Math.cos(lat),-Math.sin(lat)*Math.cos(lon)],th=P.heading*D2R;
  const d=[0,1,2].map(q=>Math.cos(th)*Nn[q]+Math.sin(th)*E[q]);const a=[c[1]*d[2]-c[2]*d[1],c[2]*d[0]-c[0]*d[2],c[0]*d[1]-c[1]*d[0]];
  return [0,1,2].map(q=>(P.speed*a[q]+P.spin*c[q])*RAD_PER_MYR);}
// Umkehrung: ω → Richtung, Tempo, Eigendrehung (für die Plattenliste)
function omegaToPlate(P,c,w){
  if(!c)return;const wr=w.map(x=>x/RAD_PER_MYR),spin=wr[0]*c[0]+wr[1]*c[1]+wr[2]*c[2],av=wr.map((x,q)=>x-spin*c[q]),sp=Math.hypot(...av);
  const lon=Math.atan2(c[0],c[2]),lat=Math.asin(clamp(c[1],-1,1)),E=[Math.cos(lon),0,-Math.sin(lon)],Nn=[-Math.sin(lat)*Math.sin(lon),Math.cos(lat),-Math.sin(lat)*Math.cos(lon)];
  if(sp>1e-6){const d=[av[1]*c[2]-av[2]*c[1],av[2]*c[0]-av[0]*c[2],av[0]*c[1]-av[1]*c[0]];P.heading=Math.round((Math.atan2(d[0]*E[0]+d[1]*E[1]+d[2]*E[2],d[0]*Nn[0]+d[1]*Nn[1]+d[2]*Nn[2])*R2D+360)%360);}
  P.speed=+sp.toFixed(2);P.spin=+spin.toFixed(2);}
function rotMat(ax,ang){const L=Math.hypot(...ax);if(L<1e-12||Math.abs(ang)<1e-12)return [1,0,0,0,1,0,0,0,1];const [x,y,z]=ax.map(v=>v/L),c=Math.cos(ang),s=Math.sin(ang),t=1-c;
  return [t*x*x+c,t*x*y-s*z,t*x*z+s*y, t*x*y+s*z,t*y*y+c,t*y*z-s*x, t*x*z-s*y,t*y*z+s*x,t*z*z+c];}
const mv=(M,v)=>[M[0]*v[0]+M[1]*v[1]+M[2]*v[2],M[3]*v[0]+M[4]*v[1]+M[5]*v[2],M[6]*v[0]+M[7]*v[1]+M[8]*v[2]];
const v2tg=v=>{const la=Math.asin(clamp(v[1],-1,1)),lo=Math.atan2(v[0],v[2]);return clamp(Math.floor((PI/2-la)/PI*TG_H),0,TG_H-1)*TG_W+((Math.floor((lo+PI)/TAU*TG_W)%TG_W)+TG_W)%TG_W;};
const tgFine=t=>{const j=(t/TG_W)|0,i=t-j*TG_W;return Math.min(H-1,Math.floor((j+0.5)*H/TG_H))*W+Math.floor((i+0.5)*W/TG_W);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// Ausbreitung von Quellzellen mit geodätischem Abstand zur Quelle (km)
function tgSpread(seeds,allow,maxKm){
  const src=new Int32Array(TG_N).fill(-1),d=new Float32Array(TG_N).fill(1e9),q=[],nb=[0,0,0,0];
  for(const s of seeds){if(src[s]>=0)continue;src[s]=s;d[s]=0;q.push(s);}
  for(let x=0;x<q.length;x++){const c=q[x],sv=tgPos(src[c]);tgNb4(c,nb);
    for(const m of nb){if(m<0||src[m]>=0||!allow(m,src[c]))continue;const v=tgPos(m);const dd=Math.acos(clamp(v[0]*sv[0]+v[1]*sv[1]+v[2]*sv[2],-1,1))*PLANET_R;if(dd>maxKm)continue;src[m]=src[c];d[m]=dd;q.push(m);}}
  return {src,d};}
// Superkontinent: zusammenhängende Kontinentalplatten, alle Platten driften vom Zentrum weg
async function makePangaea(){
  const B=(t,p)=>{showBusy(t,p);return tick();};await B('Superkontinent entsteht …',0.05);
  beginEdit();saveVec();saveAllRows();
  const seed=world.seed+':pg'+Date.now(),rand=mulberry32(hashStr(seed));
  const T=createPlates({plates:tectOpt.count,layout:'pangaea',land:0.3},rand);world.tect=T;
  outwardMotion(rand);tectChanged();
  const raw=new Float32Array(N);await composeTect(T,{seed,mount:tectOpt.mount,coast:7,arcs:tectOpt.arcs},raw,B);
  normalizeHeights(raw,0.3,seed,true);cleanCoast(2);fillInlandSeas(4000);snapLandToContinents();outwardMotion(rand);
  world.lines=world.lines.filter(l=>!l.auto);
  await B('Klima, Seen & Flüsse …',0.8);simulateClimate();await erode(1,settings.erosionStr);cleanCoast(1);simulateClimate();computeHydrology(settings.riverDensity);
  if(driftOpt.states){await B('Reiche werden gegründet …',0.92);genStates(Math.max(4,world.states.length||10),mulberry32(hashStr(seed+'s')));}
  world.driftAge=0;commitEdit();afterVecChange();hideBusy();if(DLG.tect)DLG.tect.render(DLG.tect.body);
  toast('Superkontinent erschaffen – jetzt „▶ Driften lassen“');
}
function outwardMotion(rand){
  rand=rand||Math.random;const T=world.tect,cen=plateCenters(T);let sx=0,sy=0,sz=0;
  for(let k=0;k<TG_N;k++){const j=(k/TG_W)|0;if(world.height[tgFine(k)]>world.sea){const v=tgPos(k),c=tg.cl[j];sx+=v[0]*c;sy+=v[1]*c;sz+=v[2]*c;}}
  const L=Math.hypot(sx,sy,sz);const c0=L?{lat:Math.asin(sy/L),lon:Math.atan2(sx,sz)}:{lat:0,lon:0};
  for(const P of T.plates){const c=cen[P.id];if(!c)continue;const ci={lat:Math.asin(clamp(c[1],-1,1)),lon:Math.atan2(c[0],c[2])};
    const away=(bearing(ci,c0)+180+(rand()-0.5)*50)%360;P.heading=Math.round(away);P.speed=+(P.cont?0.7+rand()*0.8:0.4+rand()*0.6).toFixed(2);P.spin=+((rand()-0.5)*0.15).toFixed(2);}
}
// Land gehört zur Kontinentalplatte: Landzellen auf Ozeanplatten werden der nächsten Kontinentalplatte zugeschlagen
function snapLandToContinents(){
  const T=world.tect;const by={};T.plates.forEach(P=>by[P.id]=P);const g=T.grid,land=new Uint8Array(TG_N),nb=[0,0,0,0];
  for(let j=0;j<TG_H;j++)for(let i=0;i<TG_W;i++){let c=0;for(let a=0;a<2;a++)for(let b=0;b<2;b++){const fk=Math.min(H-1,Math.floor((j+0.25+a*0.5)*H/TG_H))*W+Math.floor((i+0.25+b*0.5)*W/TG_W);if(world.height[fk]>world.sea)c++;}land[j*TG_W+i]=c>=2?1:0;}
  const q=[],own=new Int16Array(TG_N).fill(-1);
  for(let k=0;k<TG_N;k++)if(land[k]&&by[g[k]]&&by[g[k]].cont){own[k]=g[k];q.push(k);}
  if(!q.length)return 0;
  for(let x=0;x<q.length;x++){const c=q[x];tgNb4(c,nb);for(const m of nb)if(m>=0&&land[m]&&own[m]<0){own[m]=own[c];q.push(m);}}
  let moved=0;for(let k=0;k<TG_N;k++){if(own[k]>=0&&g[k]!==own[k]){g[k]=own[k];moved++;}}
  for(let k=0;k<TG_N;k++)if(land[k]&&own[k]<0&&by[g[k]])by[g[k]].cont=true;
  if(moved)tectChanged();return moved;
}
// Krustenalter (Mio. J.) aus heutiger Meerestiefe zurückrechnen (GDH1 invertiert)
function initCrustAge(){const a=new Float32Array(TG_N),hg=world.height,sea=world.sea;
  for(let t=0;t<TG_N;t++){const h=hg[tgFine(t)];a[t]=h>sea-0.1?0:gdhAge((sea-h)*6000);}return a;}
// Hotspots: ortsfeste Mantel-Plumes (aus dem Welt-Seed)
function driftHotspots(){const r=mulberry32(hashStr('hot'+world.seed)),n=3+Math.floor(r()*3),out=[];
  for(let q=0;q<n;q++){const z=r()*1.6-0.8,lo=r()*TAU-PI,cl=Math.sqrt(1-z*z);out.push([cl*Math.sin(lo),z,cl*Math.cos(lo)]);}return out;}
// Ein Zeitschritt (10 Mio. Jahre)
function driftStep(ctx){
  const T=world.tect,P=T.plates,oldG=T.grid.slice(),hg=world.height,sea=world.sea,dt=DRIFT_DT,det=world.detail,by={};P.forEach(p=>by[p.id]=p);
  const cen=plateCenters(T),R={},Ri={},Om=ctx.om;
  for(const p of P){if(!Om[p.id])Om[p.id]=plateOmega(p,cen[p.id]);const w=Om[p.id],a=Math.hypot(...w)*dt;R[p.id]=rotMat(w,a);Ri[p.id]=rotMat(w,-a);}
  // Krustenart je Grobzelle (Kontinent inkl. Schelf)
  const crust=new Uint8Array(TG_N);for(let t=0;t<TG_N;t++)crust[t]=hg[tgFine(t)]>sea-0.1?1:0;
  const age=ctx.age,nAge=new Float32Array(TG_N),nCrust=new Uint8Array(TG_N);
  const newG=new Uint8Array(TG_N).fill(255),gap=new Uint8Array(TG_N);
  const collV=new Float32Array(TG_N),collW=new Int16Array(TG_N).fill(-1),collO=new Int16Array(TG_N).fill(-1),subV=new Float32Array(TG_N),subOver=new Int16Array(TG_N).fill(-1),subUnder=new Int16Array(TG_N).fill(-1);
  // mittleres Ozeankrustenalter je Platte → Dichte: ältere Platte taucht ab (plattenweit, damit Grenzen sauber bleiben)
  const pa={},pn={};for(let t=0;t<TG_N;t++){if(crust[t])continue;const g=oldG[t];pa[g]=(pa[g]||0)+age[t];pn[g]=(pn[g]||0)+1;}for(const g in pa)pa[g]/=pn[g];
  const cid=[],cs=[];
  for(let t=0;t<TG_N;t++){const v=tgPos(t);cid.length=0;cs.length=0;
    for(const p of P){const s=v2tg(mv(Ri[p.id],v));if(oldG[s]===p.id){cid.push(p.id);cs.push(s);}}
    if(!cid.length){gap[t]=1;continue;}
    // Sieger: Kontinent schwimmt oben, sonst die jüngere (leichtere) Ozeankruste
    let bi=0,bsc=-1e9;for(let q=0;q<cid.length;q++){const s=cs[q],sc=crust[s]?1e6:-(pa[cid[q]]||0)-cid[q]*1e-3;if(sc>bsc){bsc=sc;bi=q;}}
    const w=cid[bi],ws=cs[bi];newG[t]=w;nCrust[t]=crust[ws];nAge[t]=crust[ws]?0:age[ws]+dt;
    if(cid.length>1){for(let q=0;q<cid.length;q++){if(q===bi)continue;const o=cid[q],dw=Om[w].map((x,z)=>x-Om[o][z]),rv=cross(dw,v),vr=Math.hypot(...rv)*PLANET_R/40;
      if(crust[ws]&&crust[cs[q]]){if(vr+0.05>collV[t]){collV[t]=vr+0.05;collW[t]=w;collO[t]=o;}}
      else if(!crust[cs[q]]&&vr>subV[t]){subV[t]=vr+0.05;subOver[t]=w;subUnder[t]=o;}}}}
  // Lücken (Spreizung) den angrenzenden Platten zuordnen → neue Kruste, Alter 0
  {const q=[],nb=[0,0,0,0];for(let t=0;t<TG_N;t++)if(newG[t]!==255){tgNb4(t,nb);for(const m of nb)if(m>=0&&newG[m]===255){q.push(t);break;}}
  for(let x=0;x<q.length;x++){const c=q[x];tgNb4(c,nb);for(const m of nb)if(m>=0&&newG[m]===255){newG[m]=newG[c];q.push(m);}}
  for(let t=0;t<TG_N;t++)if(newG[t]===255)newG[t]=P[0].id;}
  // Feinraster rückwärts abbilden
  const H0=new Float32Array(hg),B0=world.biome.slice(),S0=world.state.slice(),L0=world.lake.slice(),M0=world.moist.slice();
  for(let j=0;j<H;j++){const cl=cosLat[j],sl=sinLat[j],tj=Math.min(TG_H-1,(j*TG_H/H)|0);
    for(let i=0;i<W;i++){const k=j*W+i,t=tj*TG_W+((i*TG_W/W)|0),p=newG[t];
      if(!gap[t]){const s=mv(Ri[p],[cl*sinLon[i],sl,cl*cosLon[i]]);const la=Math.asin(clamp(s[1],-1,1)),lo=Math.atan2(s[0],s[2]);
        const fx=(lo+PI)/TAU*W-0.5,fy=(PI/2-la)/PI*H-0.5;let x0=Math.floor(fx),y0=Math.floor(fy);const ax=fx-x0,ay=fy-y0;
        const xa=((x0%W)+W)%W,xb=(xa+1)%W,ya=clamp(y0,0,H-1),yb=clamp(y0+1,0,H-1);
        if(oldG[v2tg(s)]===p||H0[ya*W+xa]>sea){
          const nk=(ay<0.5?ya:yb)*W+(ax<0.5?xa:xb);let bh=(H0[ya*W+xa]*(1-ax)+H0[ya*W+xb]*ax)*(1-ay)+(H0[yb*W+xa]*(1-ax)+H0[yb*W+xb]*ax)*ay;
          if(H0[nk]>sea&&bh<=sea)bh=Math.max(H0[nk],sea+0.004);else if(H0[nk]<=sea&&bh>sea)bh=Math.min(H0[nk],sea-0.004);hg[k]=bh;world.biome[k]=B0[nk];world.state[k]=S0[nk];world.lake[k]=L0[nk];world.moist[k]=M0[nk];continue;}}
      // neuer Ozeanboden am mittelozeanischen Rücken (GDH1: ~2600 m Tiefe)
      hg[k]=driftOpt.age?sea-gdhDepth(0)/6000-Math.abs(det[k]/127)*0.04:sea-0.13-Math.abs(det[k]/127)*0.05;world.biome[k]=0;world.state[k]=0;world.lake[k]=0;}}
  // ---- Hebungsfelder (Grobraster) ----
  const mt=tectOpt.mount,upS=new Float32Array(TG_N),upC=new Float32Array(TG_N),tr=new Float32Array(TG_N);
  if(driftOpt.subduct){const seeds=[];for(let t=0;t<TG_N;t++)if(subV[t]>0){seeds.push(t);tr[t]=Math.min(1,0.35+subV[t]/DV0);}
    if(seeds.length){const {src,d}=tgSpread(seeds,(m,s)=>newG[m]===subOver[s],D_RS);
      for(let t=0;t<TG_N;t++){const s=src[t];if(s<0)continue;const x=d[t]/D_RS,f=x<0.18?0.3+0.7*dss(x/0.18):Math.pow(1-dss((x-0.18)/0.82),1.6),g=Math.min(1.4,subV[s]/DV0);upS[t]=0.06*f*g;}}
    boxBlur(tr,TG_W,TG_H,1,1);}
  if(driftOpt.mountains){const lab=new Int32Array(TG_N).fill(-1),cl=[],nb=[0,0,0,0];
    for(let t=0;t<TG_N;t++){if(collV[t]<=0||lab[t]>=0)continue;const id=cl.length,q=[t];lab[t]=id;let A=0,vs=0;
      for(let x=0;x<q.length;x++){const c=q[x],j=(c/TG_W)|0;A+=111.2*111.2*tg.cl[j];vs+=collV[c];tgNb4(c,nb);for(const m of nb)if(m>=0&&collV[m]>0&&lab[m]<0){lab[m]=id;q.push(m);}}
      const v=vs/q.length,r=clamp(D_RC*Math.sqrt(Math.min(1.2,v/DV0)*A/D_A0),250,2200),amp=0.16*Math.min(1,Math.sqrt(A/8e5))*Math.min(1.2,0.35+v/DV0);cl.push({r,amp});}
    if(cl.length){const seeds=[];for(let t=0;t<TG_N;t++)if(lab[t]>=0)seeds.push(t);const {src,d}=tgSpread(seeds,m=>nCrust[m]===1,2200);
      for(let t=0;t<TG_N;t++){const s=src[t];if(s<0)continue;const C=cl[lab[s]],x=d[t]/C.r;if(x>=1)continue;upC[t]=C.amp*(1-x*x)**2;}}}
  // Kontinent-Nähe (für Schelf/Ozean-Übergang)
  const cb=new Float32Array(TG_N);for(let t=0;t<TG_N;t++)cb[t]=nCrust[t]||hg[tgFine(t)]>sea-0.1?1:0;const cw=cb.slice();boxBlur(cb,TG_W,TG_H,2,1);boxBlur(cw,TG_W,TG_H,5,1);
  const ag=nAge.slice();boxBlur(ag,TG_W,TG_H,2,1);
  const US=tectUp(upS),UC=tectUp(upC),TR=tectUp(tr),CB=tectUp(cb),CW=tectUp(cw),AG=driftOpt.age?tectUp(ag):null,nE=ctx.nE;
  for(let j=0;j<H;j++){const cl=cosLat[j],sl=sinLat[j];for(let i=0;i<W;i++){const k=j*W+i;let h=hg[k];const us=US[k],uc=UC[k];
    if(us>0.003||uc>0.003){let r=1-Math.abs(nE(cl*sinLon[i]*11,sl*11,cl*cosLon[i]*11));r*=r;
      if(uc>0.003&&h>sea-0.05)h+=uc*mt*(0.45+0.8*r);
      if(us>0.003){if(h>sea-0.02){const z=(h+1)/2;h+=us*mt*(0.25+0.75*z*z)*(0.5+0.7*r);} // Vulkanbogen (Anden-Typ)
        else if(r>0.5)h+=us*mt*1.6*(r-0.5)/0.5;}}                                           // Inselbogen (Japan-Typ)
    if(h<sea-0.1){const trk=TR[k];
      if(trk>0.03&&driftOpt.subduct)h=Math.max(-0.99,h-trk*0.16);                             // Tiefseegraben
      else if(AG){const w=(1-CB[k])**2,tg0=Math.max(-0.99,sea-gdhDepth(AG[k])/6000-Math.abs(det[k]/127)*0.025);h+=(tg0-h)*0.3*w;}
      else h=Math.max(-0.95,h-0.008);}
    else if(h>sea){h-=(h-sea)*0.012;if(CW[k]<0.1)h-=0.012;}                                  // Erosion; Vulkaninseln sinken ab
    hg[k]=Math.min(1,h);}}
  // Hotspots: Plume unter der Platte → Vulkan; die Platte trägt ihn weiter → Inselkette
  if(driftOpt.hot)for(const hv of ctx.hot){const la0=Math.asin(hv[1]),lo0=Math.atan2(hv[0],hv[2]),rr=1.3*D2R;
    const j0=clamp(Math.floor((PI/2-la0-rr)/PI*H),0,H-1),j1=clamp(Math.ceil((PI/2-la0+rr)/PI*H),0,H-1),di=Math.ceil(rr/Math.max(0.15,Math.cos(la0))/TAU*W),ic=Math.floor((lo0+PI)/TAU*W);
    for(let j=j0;j<=j1;j++)for(let ii=ic-di;ii<=ic+di;ii++){const i=((ii%W)+W)%W,k=j*W+i,p=[cosLat[j]*sinLon[i],sinLat[j],cosLat[j]*cosLon[i]],dd=Math.acos(clamp(p[0]*hv[0]+p[1]*hv[1]+p[2]*hv[2],-1,1))/rr;if(dd>=1)continue;
      const b=(1-dd*dd)**2;if(hg[k]<sea)hg[k]=Math.max(hg[k],sea-0.3+0.38*b);else hg[k]=Math.min(1,hg[k]+0.025*b);}}
  // Ozean glätten (Raster-Kanten) und Land diffundieren
  for(let it=0;it<2;it++){const t2=new Float32Array(hg);for(let j=1;j<H-1;j++)for(let i=0;i<W;i++){const k=j*W+i;if(t2[k]>=sea-0.06)continue;const av=(t2[j*W+(i+1)%W]+t2[j*W+(i+W-1)%W]+t2[k-W]+t2[k+W])*0.25;hg[k]=Math.min(sea-0.06,t2[k]+(av-t2[k])*0.5);}}
  {const t2=new Float32Array(hg);for(let j=1;j<H-1;j++)for(let i=0;i<W;i++){const k=j*W+i;if(t2[k]<=sea+0.15)continue;const av=(t2[j*W+(i+1)%W]+t2[j*W+(i+W-1)%W]+t2[k-W]+t2[k+W])*0.25;hg[k]+=(av-t2[k])*0.12;}}
  cleanCoast(1);
  // Orte, Beschriftungen, Seen und eigene Linien mitbewegen
  if(driftOpt.moveObjs){const fw=(o,lonK,latK)=>{const la=o[latK]*D2R,lo=o[lonK]*D2R,v=[Math.cos(la)*Math.sin(lo),Math.sin(la),Math.cos(la)*Math.cos(lo)];const p=oldG[v2tg(v)];if(!R[p])return;const w=mv(R[p],v);o[latK]=Math.asin(clamp(w[1],-1,1))*R2D;o[lonK]=Math.atan2(w[0],w[2])*R2D;};
    for(const m of world.markers)fw(m,'lon','lat');for(const l of world.labels)fw(l,'lon','lat');for(const l of world.lakes||[])fw(l,'lon','lat');
    for(const L of world.lines){if(L.auto)continue;const p0=L.pts;const la=p0[1]*D2R,lo=p0[0]*D2R;const p=oldG[v2tg([Math.cos(la)*Math.sin(lo),Math.sin(la),Math.cos(la)*Math.cos(lo)])];if(!R[p])continue;let prev=null;
      for(let i=0;i<p0.length;i+=2){const a=p0[i+1]*D2R,b=p0[i]*D2R,w=mv(R[p],[Math.cos(a)*Math.sin(b),Math.sin(a),Math.cos(a)*Math.cos(b)]);let lon=Math.atan2(w[0],w[2])*R2D;if(prev!==null){while(lon-prev>180)lon-=360;while(prev-lon>180)lon+=360;}prev=lon;p0[i]=lon;p0[i+1]=Math.asin(clamp(w[1],-1,1))*R2D;}}}
  T.grid.set(newG);ctx.age=nAge;
  // Terrane-Akkretion (Cortial et al.): kollidierende Kontinentalkruste wird an die Siegerplatte „angeschweißt“
  {const nb=[0,0,0,0],q=[],seen=new Uint8Array(TG_N);
    for(let t=0;t<TG_N;t++){if(collO[t]<0)continue;const o=collO[t],w=collW[t];tgNb4(t,nb);
      for(const m of nb){if(m<0||seen[m]||T.grid[m]!==o||!nCrust[m])continue;seen[m]=1;q.length=0;q.push(m);
        for(let x=0;x<q.length;x++){const c=q[x];T.grid[c]=w;const n2=[0,0,0,0];tgNb4(c,n2);for(const z of n2)if(z>=0&&!seen[z]&&T.grid[z]===o&&nCrust[z]){seen[z]=1;q.push(z);}}
        ctx.sutures=(ctx.sutures||0)+1;}}}
  {const cnt={};for(let t=0;t<TG_N;t++)cnt[T.grid[t]]=1;for(let x=P.length-1;x>=0;x--)if(!cnt[P[x].id]&&P.length>2)P.splice(x,1);}world.driftAge=(world.driftAge||0)+dt;
  const cen2=plateCenters(T);
  // Slab-Pull: Platten werden zu den Gräben gezogen, an denen sie abtauchen
  if(driftOpt.slab){const acc={};for(let t=0;t<TG_N;t++){const u=subUnder[t];if(u<0||!cen2[u])continue;const c=cen2[u],q=tgPos(t),x=cross(c,q),L=Math.hypot(...x);if(L<1e-6)continue;const a=acc[u]||(acc[u]=[0,0,0,0]);a[0]+=x[0]/L;a[1]+=x[1]/L;a[2]+=x[2]/L;a[3]++;}
    for(const id in acc){const a=acc[id],L=Math.hypot(a[0],a[1],a[2]);if(L<1e-6||a[3]<3)continue;const k=0.012*RAD_PER_MYR*dt*Math.min(1,a[3]/40),w=Om[id];for(let z=0;z<3;z++)w[z]+=a[z]/L*k;
      const c=cen2[id],sp=Math.hypot(...cross(w,c))/RAD_PER_MYR;if(sp>1.8){const f=1.8/sp;for(let z=0;z<3;z++)w[z]*=f;}}}
  // Rifting: große Platten zerbrechen (Poisson-Prozess)
  ctx.riftNow=0;if(driftOpt.rift&&P.length<60){const area={};let tot=0;for(let t=0;t<TG_N;t++){const c=tg.cl[(t/TG_W)|0];area[newG[t]]=(area[newG[t]]||0)+c;tot+=c;}
    for(const p of P.slice()){const fr=(area[p.id]||0)/tot;if(fr<0.1||!cen2[p.id]||ctx.riftNow)continue;if(ctx.rand()>1-Math.exp(-0.004*dt*fr/0.1))continue;ctx.riftNow=1;
      const c=cen2[p.id];let n=cross(c,[ctx.rand()-0.5,ctx.rand()-0.5,ctx.rand()-0.5]);const L=Math.hypot(...n);if(L<1e-6)continue;n=n.map(x=>x/L);
      const nid=Math.max(...P.map(q=>q.id))+1;if(nid>=250)break;let cnt=0;
      for(let t=0;t<TG_N;t++){if(newG[t]!==p.id)continue;const v=tgPos(t);if(v[0]*n[0]+v[1]*n[1]+v[2]*n[2]+0.12*nE(v[0]*3.1,v[1]*3.1,v[2]*3.1)>0){T.grid[t]=nid;cnt++;}}
      if(cnt<30){for(let t=0;t<TG_N;t++)if(T.grid[t]===nid)T.grid[t]=p.id;continue;}
      const np={id:nid,name:makeName(ctx.rand)+'-Platte',color:plateColor(nid),cont:p.cont,heading:p.heading,speed:p.speed,spin:p.spin};P.push(np);
      const kk=0.4*RAD_PER_MYR,push=cross(c,n).map(x=>x*kk);Om[nid]=Om[p.id].map((x,z)=>x+push[z]);Om[p.id]=Om[p.id].map((x,z)=>x-push[z]);
      ctx.events.push(`${fmtNum(world.driftAge)} Mio. J.: ${p.name} zerbricht → ${np.name}`);}}
  const cen3=plateCenters(T);for(const p of P)if(Om[p.id])omegaToPlate(p,cen3[p.id],Om[p.id]);
}
async function runDrift(myr){
  if(driftRun){driftRun.stop=true;return;}if(!world.tect){toast('Erst Platten erzeugen');return;}
  myr=Math.max(DRIFT_DT,Math.round((myr||driftOpt.myr)/DRIFT_DT)*DRIFT_DT);
  snapLandToContinents();
  const T=world.tect,cen=plateCenters(T),om={};for(const P of T.plates)om[P.id]=plateOmega(P,cen[P.id]);
  const ctx={om,nE:makeNoise(mulberry32(hashStr('drift'+world.seed))),rand:mulberry32(hashStr('rift'+world.seed+':'+(world.driftAge||0))),hot:driftHotspots(),age:initCrustAge(),events:[]};
  if(editMode)stopEdit();beginEdit();saveVec();saveAllRows();const keepCur=cur;
  world.lines=world.lines.filter(l=>!(l.auto&&l.type==='river'));ovDirty=true;
  driftRun={stop:false};const steps=myr/DRIFT_DT;if(DLG.tect)DLG.tect.render(DLG.tect.body);
  for(let s=0;s<steps&&!driftRun.stop;s++){
    driftStep(ctx);tectChanged();markDirty(0,H-1);mesh.dirty=true;
    const el=$('#driftProg');if(el)el.textContent=`⏳ ${(s+1)*DRIFT_DT} / ${myr} Mio. Jahre · Weltalter ${fmtNum(world.driftAge)} Mio. J. · ${T.plates.length} Platten`;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}
  cur=keepCur;
  if(driftOpt.post){showBusy('Klima, Seen & Flüsse …',0.6);await tick();simulateClimate();await erode(1,settings.erosionStr);cleanCoast(1);simulateClimate();computeHydrology(settings.riverDensity);hideBusy();}
  commitEdit();afterVecChange();const stopped=driftRun.stop;driftRun=null;if(DLG.tect)DLG.tect.render(DLG.tect.body);
  const ev=ctx.events.length?' · '+ctx.events.length+'× Rifting':'';
  toast((stopped?'Drift angehalten':'Drift abgeschlossen')+' · Weltalter '+fmtNum(world.driftAge||0)+' Mio. J.'+ev+' · ⌘Z macht alles rückgängig');
}
function driftSection(){
  const s=sec('⏳ Kontinentaldrift');
  s.insertAdjacentHTML('beforeend','<p class="hint" style="margin:0 0 8px">Erzeuge einen Superkontinent oder nutze dein Land – dann wandern die Platten in Schritten von 10 Mio. Jahren: Rifts reißen neue Ozeane auf, an Gräben tauchen Platten ab, Kollisionen türmen Gebirge auf.</p>');
  const g=document.createElement('div');g.className='grid2';
  g.appendChild(btn('🌍 Pangäa erzeugen','',()=>confirmDialog('Superkontinent erzeugen?','Das Gelände wird durch einen einzigen Superkontinent ersetzt (mit ⌘Z rückgängig).','Erzeugen',()=>{makePangaea();})));
  g.appendChild(btn('↗ Alle auseinander','',()=>{beginEdit();saveVec();outwardMotion();commitEdit();tectChanged();DLG.tect.render(DLG.tect.body);toast('Alle Platten driften jetzt vom Kontinentzentrum weg');}));
  s.appendChild(g);
  s.appendChild(toggle('Reiche auf neuem Superkontinent gründen',driftOpt.states,v=>driftOpt.states=v));
  const fm=v=>v+' Mio. Jahre · '+(v/DRIFT_DT)+(v===DRIFT_DT?' Schritt':' Schritte');
  s.appendChild(slider('Driftdauer (in 10-Mio.-Schritten)',10,1000,10,driftOpt.myr,fm,v=>driftOpt.myr=v));
  const q=document.createElement('div');q.className='grid2';q.style.margin='4px 0 8px';
  for(const v of [50,100,250,500]){const b=btn(v+' Mio.','',()=>{driftOpt.myr=v;DLG.tect.render(DLG.tect.body);});if(driftOpt.myr===v)b.classList.add('on');q.appendChild(b);}
  s.appendChild(q);
  const r=document.createElement('div');r.className='grid2';
  r.appendChild(btn(driftRun?'⏸ Anhalten':'▶ '+driftOpt.myr+' Mio. Jahre driften','pri',()=>runDrift(driftOpt.myr)));
  r.appendChild(btn('+10 Mio. J.','',()=>runDrift(10)));
  s.appendChild(r);
  s.insertAdjacentHTML('beforeend',`<div class="hint" id="driftProg" style="margin-top:6px">${world.driftAge?'Weltalter seit Simulationsbeginn: '+fmtNum(world.driftAge)+' Mio. Jahre':'Tipp: Richtung & Tempo der Platten oben einstellen – oder „Alle auseinander“.'}</div>`);
  const d=document.createElement('details');d.style.marginTop='8px';d.innerHTML='<summary class="hint" style="cursor:pointer">Geologische Prozesse</summary>';
  d.appendChild(toggle('Kollision → Faltengebirge & Plateau',driftOpt.mountains,v=>driftOpt.mountains=v));
  d.appendChild(toggle('Subduktion → Vulkanbögen & Tiefseegräben',driftOpt.subduct,v=>driftOpt.subduct=v));
  d.appendChild(toggle('Slab-Pull (Gräben ziehen Platten an)',driftOpt.slab,v=>driftOpt.slab=v));
  d.appendChild(toggle('Rifting (große Platten zerbrechen)',driftOpt.rift,v=>driftOpt.rift=v));
  d.appendChild(toggle('Hotspots → Inselketten',driftOpt.hot,v=>driftOpt.hot=v));
  d.appendChild(toggle('Ozeanboden altert & sinkt ab',driftOpt.age,v=>driftOpt.age=v));
  d.appendChild(toggle('Orte, Texte & Seen mitbewegen',driftOpt.moveObjs,v=>driftOpt.moveObjs=v));
  d.appendChild(toggle('Danach Klima, Seen & Flüsse',driftOpt.post,v=>driftOpt.post=v));
  d.insertAdjacentHTML('beforeend','<p class="hint" style="font-size:11.5px;margin:6px 0 0">Modelle: Euler-Pol-Rotation (Tectonics.js, GPlates) · Subduktion, Kollision, Slab-Pull & Rifting nach Cortial et al. 2019 „Procedural Tectonic Planets“ · Krustenalter → Dichte (Tectonics.js) · Meerestiefe nach Alter (Stein & Stein, GDH1) · Faltung wie PlaTec.</p>');
  s.appendChild(d);
  return s;
}
