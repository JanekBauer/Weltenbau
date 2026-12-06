'use strict';
/* =========================================================
   Tektonik-Editor: Platten generieren, malen, Drift & Tempo ziehen, anwenden
   ========================================================= */
let tectSel=0,tectVer=0,tectB=null,tectBVer=-1,tectRun=1;
const tectOpt={mode:'replace',mount:1.1,post:true,count:14,fromLand:true,arcs:true,isl:0.5};
const tectCanvas=document.createElement('canvas');tectCanvas.width=TG_W;tectCanvas.height=TG_H;const tectCtx=tectCanvas.getContext('2d');const tectImg=tectCtx.createImageData(TG_W,TG_H);
const tectOn=()=>!!DLG.tect;
const COMPASS=['N','NO','O','SO','S','SW','W','NW'];
const cmYr=s=>(s*4).toFixed(1).replace('.',',')+' cm/Jahr';
function tectChanged(){tectVer++;ovDirty=true;req();}
function tectBound(){if(tectBVer!==tectVer||!tectB){tectB=tectBoundaries(world.tect);tectBVer=tectVer;drawTectCanvas();}return tectB;}
function drawTectCanvas(){
  const T=world.tect,B=tectB,d=tectImg.data,cols={};for(const P of T.plates)cols[P.id]=hex2rgb(P.color);
  const BC={1:[226,64,52],2:[60,140,235],3:[240,200,60]};
  for(let k=0;k<TG_N;k++){const p=T.grid[k],o=k*4,c=cols[p];if(!c){d[o+3]=0;continue;}
    const t=B.btype[k];if(t&&t!==4){const b=BC[t];d[o]=b[0];d[o+1]=b[1];d[o+2]=b[2];d[o+3]=235;}
    else{d[o]=c[0];d[o+1]=c[1];d[o+2]=c[2];d[o+3]=p===tectSel?120:t===4?150:70;}}
  tectCtx.putImageData(tectImg,0,0);
}
function ensureTect(){if(!world.tect){world.tect=createPlates({plates:tectOpt.count,fromLand:true,land:landFraction()},mulberry32(Date.now()));tectChanged();}}
function tectEditor(){
  if(editMode)stopEdit();ensureTect();if(!world.tect.plates.some(p=>p.id===tectSel))tectSel=world.tect.plates[0].id;
  setTool('tectMove');tectChanged();
  openDlg('tect','Tektonik',renderTectDlg,{w:360,onClose:()=>{if(tool==='tectMove'||tool==='tectPaint')setTool('view');ovDirty=true;req();}});
}
function selPlate(){return world.tect&&world.tect.plates.find(p=>p.id===tectSel);}
let tEditing=false;
function tSl(label,min,max,step,val,fmt,set){return slider(label,min,max,step,val,fmt,(v,fin)=>{if(!tEditing){beginEdit();saveVec();tEditing=true;}set(v);tectChanged();if(fin){commitEdit();tEditing=false;}});}
function renderTectDlg(b){
  const T=world.tect;if(!T){b.innerHTML='';return;}const P=selPlate();b.innerHTML='';
  const s0=document.createElement('div');s0.className='sec';s0.innerHTML='<h4>Werkzeug</h4>';
  const c0=document.createElement('div');c0.innerHTML=chipsHTML([['tectMove','✋ Bewegung ziehen'],['tectPaint','🖌 Platte malen']],tool,'tt');wireChips(c0,'tt',v=>{setTool(v);DLG.tect.render(DLG.tect.body);});s0.appendChild(c0);
  s0.insertAdjacentHTML('beforeend',`<p class="hint" style="margin:8px 0 0">${tool==='tectPaint'?'Male mit Pencil/Maus Fläche zur gewählten Platte. So zeichnest du Plattengrenzen selbst.':'Tippe eine Platte an, um sie zu wählen. <b>Ziehe</b> auf ihr in die Richtung, in die sie driften soll – je länger der Strich, desto schneller.'}</p>`);
  if(tool==='tectPaint')s0.appendChild(slider('Pinselgröße',0.5,30,0.1,settings.size,v=>v.toFixed(1)+'°',v=>{settings.size=v;req();}));
  b.appendChild(s0);
  if(P){const s1=document.createElement('div');s1.className='sec';
    s1.innerHTML=`<h4><i class="sw2" style="background:${P.color}"></i> ${esc(P.name)}</h4>`;
    const nm=document.createElement('input');nm.type='text';nm.className='cq';nm.value=P.name;nm.onchange=()=>{beginEdit();saveVec();P.name=nm.value.trim()||P.name;commitEdit();};s1.appendChild(nm);
    const ty=document.createElement('div');ty.style.margin='8px 0';ty.innerHTML=chipsHTML([['1','⛰ Kontinental'],['0','🌊 Ozeanisch']],P.cont?'1':'0','pt');wireChips(ty,'pt',v=>{beginEdit();saveVec();P.cont=v==='1';commitEdit();tectChanged();});s1.appendChild(ty);
    s1.appendChild(tSl('Driftrichtung',0,359,1,P.heading,v=>Math.round(v)+'° '+COMPASS[Math.round(v/45)%8],v=>P.heading=v));
    s1.appendChild(tSl('Geschwindigkeit',0,2.5,0.05,P.speed,cmYr,v=>P.speed=v));
    s1.appendChild(tSl('Eigendrehung',-1,1,0.05,P.spin,v=>v===0?'keine':(v>0?'↺ links ':'↻ rechts ')+Math.abs(v).toFixed(2),v=>P.spin=v));
    const g=document.createElement('div');g.className='grid2';g.appendChild(btn('+ Neue Platte','',newPlate));g.appendChild(btn('🗑 Entfernen','dan',()=>removePlate(P)));s1.appendChild(g);b.appendChild(s1);}
  const B=tectBound();const cnt={};for(let k=0;k<TG_N;k++){const p=T.grid[k];cnt[p]=(cnt[p]||0)+tg.cl[(k/TG_W)|0];}
  const s2=document.createElement('div');s2.className='sec';s2.innerHTML=`<h4>Platten · ${T.plates.length}</h4><table class="tbl">${T.plates.map(p=>`<tr class="${p.id===tectSel?'sel':''}" data-pl="${p.id}" style="cursor:pointer"><td><i class="sw2" style="background:${p.color}"></i></td><td>${esc(p.name)}</td><td>${p.cont?'⛰':'🌊'}</td><td><span style="display:inline-block;transform:rotate(${p.heading}deg)">↑</span> ${cmYr(p.speed)}</td></tr>`).join('')}</table>
    <div class="hint" style="margin-top:8px;line-height:1.7"><span class="lg" style="background:#e24034"></span> Kollision (an Land Gebirge, im Meer Gräben & Vulkaninseln) &nbsp;<span class="lg" style="background:#3c8ceb"></span> Auseinanderdriften (Rücken, Rifts) &nbsp;<span class="lg" style="background:#f0c83c"></span> Seitliches Vorbeigleiten</div>`;
  s2.querySelectorAll('[data-pl]').forEach(r=>r.onclick=()=>{tectSel=+r.dataset.pl;tectChanged();DLG.tect.render(DLG.tect.body);const c=B.cen[tectSel];if(c)focusOn(Math.atan2(c[0],c[2])*R2D,Math.asin(c[1])*R2D);});
  b.appendChild(s2);
  const s3=document.createElement('div');s3.className='sec';s3.innerHTML='<h4>Neu generieren</h4>';
  s3.appendChild(slider('Anzahl Platten',4,60,1,tectOpt.count,v=>v,v=>tectOpt.count=v));
  s3.appendChild(toggle('Kontinente aus aktuellem Land ableiten',tectOpt.fromLand,v=>tectOpt.fromLand=v));
  s3.appendChild(btn('⟳ Platten neu generieren','',()=>{beginEdit();saveVec();const nt=createPlates({plates:tectOpt.count,fromLand:tectOpt.fromLand,land:landFraction(),layout:'random'},mulberry32(Date.now()));world.tect.plates=nt.plates;world.tect.grid.set(nt.grid);tectSel=0;commitEdit();tectChanged();DLG.tect.render(DLG.tect.body);}));
  b.appendChild(s3);
  if(typeof driftSection==='function')b.appendChild(driftSection());
  const s4=document.createElement('div');s4.className='sec';s4.innerHTML='<h4>Auf die Welt anwenden</h4>';
  const md=document.createElement('div');md.innerHTML=chipsHTML([['replace','Gelände neu formen'],['add','Nur Gebirge & Gräben aufsetzen']],tectOpt.mode,'tm');wireChips(md,'tm',v=>{tectOpt.mode=v;DLG.tect.render(DLG.tect.body);});s4.appendChild(md);
  s4.insertAdjacentHTML('beforeend',`<p class="hint" style="margin:6px 0">${tectOpt.mode==='replace'?'Land entsteht nur auf Kontinentalplatten, Gebirge nur an Land. Im Ozean entstehen Rücken & Gräben unter Wasser; wo zwei Ozeanplatten kollidieren, wächst eine Kette von Vulkaninseln. Reiche, Orte & Notizen bleiben erhalten.':'Dein bestehendes Land bleibt; an den Grenzen wachsen Gebirge, Gräben, Inselbögen und Rifts dazu.'}</p>`);
  s4.appendChild(slider('Stärke der Gebirgsbildung',0.2,2.5,0.05,tectOpt.mount,v=>v.toFixed(2)+'×',v=>tectOpt.mount=v));
  s4.appendChild(toggle('Vulkanische Inseln an Ozean-Kollisionen',tectOpt.arcs,v=>tectOpt.arcs=v));
  s4.appendChild(slider('Inselhäufigkeit (Empfindlichkeit)',0,1,0.05,tectOpt.isl,v=>v<=0?'keine':Math.round(v*100)+' %',v=>tectOpt.isl=v));
  s4.appendChild(toggle('Danach Erosion, Klima, Seen & Flüsse',tectOpt.post,v=>tectOpt.post=v));
  s4.appendChild(btn('⚡ Tektonik anwenden','pri',applyTect));
  b.appendChild(s4);
}
function newPlate(){const T=world.tect;let id=0;while(T.plates.some(p=>p.id===id))id++;if(id>=255){toast('Maximal 255 Platten');return;}
  beginEdit();saveVec();T.plates.push({id,name:makeName()+'-Platte',color:plateColor(id),cont:false,heading:Math.round(Math.random()*360),speed:0.8,spin:0});commitEdit();
  tectSel=id;setTool('tectPaint');tectChanged();DLG.tect.render(DLG.tect.body);toast('Male jetzt die Fläche der neuen Platte');}
function removePlate(P){const T=world.tect;if(T.plates.length<=2){toast('Mindestens zwei Platten');return;}
  beginEdit();saveVec();const g=T.grid,nb=[0,0,0,0],q=[];
  for(let k=0;k<TG_N;k++){if(g[k]===P.id)continue;tgNb4(k,nb);for(const m of nb)if(m>=0&&g[m]===P.id){q.push(k);break;}}
  for(let x=0;x<q.length;x++){const c=q[x];tgNb4(c,nb);for(const m of nb)if(m>=0&&g[m]===P.id){g[m]=g[c];q.push(m);}}
  for(let k=0;k<TG_N;k++)if(g[k]===P.id)g[k]=T.plates.find(p=>p!==P).id;
  T.plates=T.plates.filter(p=>p!==P);tectSel=T.plates[0].id;commitEdit();tectChanged();DLG.tect.render(DLG.tect.body);}
function paintTect(ll,r){const T=world.tect;if(!T)return;const id=tectSel,sl0=Math.sin(ll.lat),cl0=Math.cos(ll.lat),cosr=Math.cos(r);
  const j0=Math.max(0,Math.floor((PI/2-(ll.lat+r))/PI*TG_H)),j1=Math.min(TG_H-1,Math.floor((PI/2-(ll.lat-r))/PI*TG_H));
  for(let j=j0;j<=j1;j++)for(let i=0;i<TG_W;i++){const dot=sl0*tg.sl[j]+cl0*tg.cl[j]*Math.cos((i+0.5)/TG_W*TAU-PI-ll.lon);if(dot>cosr)T.grid[j*TG_W+i]=id;}tectChanged();}
function plateAt(ll){const T=world.tect;if(!T)return null;const p=T.grid[tgCell(ll.lon*R2D,ll.lat*R2D)];return T.plates.find(x=>x.id===p)||null;}
function bearing(a,b){const y=Math.sin(b.lon-a.lon)*Math.cos(b.lat),x=Math.cos(a.lat)*Math.sin(b.lat)-Math.sin(a.lat)*Math.cos(b.lat)*Math.cos(b.lon-a.lon);return (Math.atan2(y,x)*R2D+360)%360;}
// Pfeile & Namen der Platten (bildschirmseitig, funktioniert in allen Ansichten)
let tectHits=[];
function tectArrowAt(p){let best=null,bd=(matchMedia('(pointer:coarse)').matches?28:16);for(const h of tectHits){const q=h.pts;for(let i=0;i<q.length;i++){let d;if(i===0&&q.length===1)d=Math.hypot(p.x-q[0][0],p.y-q[0][1]);else if(i<q.length-1){const ax=q[i][0],ay=q[i][1],bx=q[i+1][0],by=q[i+1][1],dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy||1,t=clamp(((p.x-ax)*dx+(p.y-ay)*dy)/l2,0,1);d=Math.hypot(p.x-(ax+t*dx),p.y-(ay+t*dy));}else continue;if(d<bd){bd=d;best=h;}}}return best;}
function drawTectArrows(){
  tectHits=[];if(!tectOn()||!world.tect)return;const B=tectBound();ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  for(const P of world.tect.plates){const c=B.cen[P.id];if(!c)continue;
    const lon=Math.atan2(c[0],c[2]),lat=Math.asin(clamp(c[1],-1,1));const E=[Math.cos(lon),0,-Math.sin(lon)],Nn=[-Math.sin(lat)*Math.sin(lon),Math.cos(lat),-Math.sin(lat)*Math.cos(lon)];const th=P.heading*D2R;
    const d=[0,1,2].map(q=>Math.cos(th)*Nn[q]+Math.sin(th)*E[q]);const len=(3+P.speed*7)*D2R;const pts=[];
    for(let s=0;s<=10;s++){const a=len*s/10,v=[0,1,2].map(q=>c[q]*Math.cos(a)+d[q]*Math.sin(a));const pr=projAll(Math.atan2(v[0],v[2])*R2D,Math.asin(clamp(v[1],-1,1))*R2D);pts.push(pr.length?pr.reduce((m,p)=>!m||Math.abs(p[0]-vw/2)<Math.abs(m[0]-vw/2)?p:m,null):null);}
    const sel=P.id===tectSel;const st=pts[0];if(!st)continue;tectHits.push({id:P.id,pts:pts.filter(Boolean),c:[lon,lat],st:st});
    ctx.strokeStyle='rgba(15,18,24,.85)';ctx.lineWidth=sel?7:5;ctx.beginPath();let pen=false;for(const p of pts){if(!p){pen=false;continue;}pen?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]);pen=true;}ctx.stroke();
    ctx.strokeStyle=sel?'#ffd27a':'#fff';ctx.lineWidth=sel?3.5:2.2;ctx.stroke();
    const e=pts[10],e2=pts[8];if(e&&e2){const ang=Math.atan2(e[1]-e2[1],e[0]-e2[0]),h=sel?14:10;ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.moveTo(e[0]+Math.cos(ang)*4,e[1]+Math.sin(ang)*4);ctx.lineTo(e[0]-Math.cos(ang-0.5)*h,e[1]-Math.sin(ang-0.5)*h);ctx.lineTo(e[0]-Math.cos(ang+0.5)*h,e[1]-Math.sin(ang+0.5)*h);ctx.closePath();ctx.fill();}
    ctx.fillStyle=P.color;ctx.strokeStyle='#111';ctx.lineWidth=2;ctx.beginPath();ctx.arc(st[0],st[1],sel?7:5,0,TAU);ctx.fill();ctx.stroke();
    if(sel||pxPerMapPx()>0.9){ctx.font=`${sel?600:500} 12px Inter, sans-serif`;ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='rgba(10,12,16,.85)';const t=(P.cont?'⛰ ':'🌊 ')+P.name+(Math.abs(P.spin)>0.08?(P.spin>0?' ↺':' ↻'):'');ctx.strokeText(t,st[0],st[1]-12);ctx.fillStyle='#fff';ctx.fillText(t,st[0],st[1]-12);}}
  ctx.restore();
}
async function applyTect(){
  const T=world.tect;if(!T)return;const B=(t,p)=>{showBusy(t,p);return tick();};await B('Platten kollidieren …',0.05);
  beginEdit();saveVec();saveAllRows();const seed=world.seed+':'+(tectRun++);
  if(tectOpt.mode==='replace'){const raw=new Float32Array(N);await composeTect(T,{seed,mount:tectOpt.mount,coast:7,arcs:tectOpt.arcs,isl:tectOpt.isl},raw,B);normalizeHeights(raw,landFraction(),seed,true);cleanCoast(2);fillInlandSeas(4000);}
  else{const tc=tectFields(T),C=tectUp(tc.C),RR=tectUp(tc.R),AA=tectUp(tc.A),DD=tectUp(tc.D);const rs=mulberry32(hashStr(seed)),nE=makeNoise(rs),nV=makeNoise(rs);const sea=world.sea,mt=tectOpt.mount;
    for(let j=0;j<H;j++){const cl=cosLat[j],sl=sinLat[j];for(let i=0;i<W;i++){const k=j*W+i,h=world.height[k];const x=cl*sinLon[i],y=sl,z=cl*cosLon[i];
      if(h>sea){const m=C[k]*mt;if(Math.abs(m)<1e-4)continue;let r=1-Math.abs(nE(x*11,y*11,z*11));r*=r;world.height[k]=clamp(h+(m>0?m*(0.5+0.7*r)*0.8:m*0.8),-1,1);}
      else{ // Meer: keine Festland-Gebirge, nur ozeanische Formen relativ zum Meeresboden
        const sp=(AA[k]>0.02&&tectOpt.isl>0.001)?Math.pow(clamp(nV(x*18,y*18,z*18)*2.2+(-1+1.15*tectOpt.isl),0,1),1.5):0;const rel=h-sea;
        let nh=oceanFeature(rel,RR[k],AA[k],DD[k],sp,mt*0.8,tectOpt.arcs);const cm=C[k]*mt;if(cm>0)nh=Math.min(nh+cm*0.15,Math.max(nh,-0.02));else nh+=cm*0.4;
        world.height[k]=clamp(sea+nh,-1,1);}}
      if(j%60===0)await B('Gebirge falten sich auf …',0.1+0.4*j/H);}
    cleanCoast(1);}
  if(tectOpt.post){await B('Regen formt Täler …',0.6);simulateClimate();await erode(2,settings.erosionStr,p=>showBusy('Regen formt Täler …',0.6+0.2*p));cleanCoast(1);await B('Klima, Seen & Flüsse …',0.85);simulateClimate();computeHydrology(settings.riverDensity);}
  commitEdit();afterVecChange();hideBusy();toast('Tektonik angewendet ✓ – mit ⌘Z rückgängig');
}

/* =========================================================
   Raster & Zellauswahl: Landmassen Zelle für Zelle bauen
   ========================================================= */
const GR_W=720,GR_H=360,GR_N=GR_W*GR_H;
const grid={type:'hex',size:4,ids:null,n:0,cen:null,adj:null,sel:null,ver:0,built:''};
const gridOpt={tool:'gridBrush',mode:'add',amount:0.35,soft:2,rough:0.6,clearAfter:true};
let gridDirty=true,gridHover=-1;
const gridCanvas=document.createElement('canvas');gridCanvas.width=GR_W;gridCanvas.height=GR_H;const gridCtx=gridCanvas.getContext('2d');const gridImg=gridCtx.createImageData(GR_W,GR_H);
const gridOn=()=>!!DLG.grid;
function buildGrid(){
  const key=grid.type+':'+grid.size;if(grid.built===key&&grid.ids)return;
  const ids=new Int32Array(GR_N),s=grid.size;let n=0;
  if(grid.type==='square'){const nx=Math.max(1,Math.round(360/s)),ny=Math.max(1,Math.round(180/s));
    for(let j=0;j<GR_H;j++){const cy=Math.min(ny-1,Math.floor((j+0.5)/GR_H*ny));for(let i=0;i<GR_W;i++)ids[j*GR_W+i]=cy*nx+Math.min(nx-1,Math.floor((i+0.5)/GR_W*nx));}n=nx*ny;}
  else if(grid.type==='hex'){ // spitze Hexagone im Kartenraum (Grad), axial gerundet
    const R=s/Math.sqrt(3),map=new Map();
    for(let j=0;j<GR_H;j++){const y=(j+0.5)/GR_H*180;for(let i=0;i<GR_W;i++){const x=(i+0.5)/GR_W*360;
      let q=(Math.sqrt(3)/3*x-y/3)/R,r=(2/3*y)/R;let rx=Math.round(q),rz=Math.round(r),ry=Math.round(-q-r);const dx=Math.abs(rx-q),dz=Math.abs(rz-r),dy=Math.abs(ry+q+r);
      if(dx>dy&&dx>dz)rx=-ry-rz;else if(dy<=dz)rz=-rx-ry;
      const cols=Math.round(360/(Math.sqrt(3)*R));const col=((rx+Math.floor(rz/2))%cols+cols)%cols;const key=rz*100000+col;let id=map.get(key);if(id===undefined){id=map.size;map.set(key,id);}ids[j*GR_W+i]=id;}}n=map.size;}
  else{ // Voronoi-Zellen auf der Kugel (Fibonacci-Punkte mit Zittern) (Zellen)
    const cnt=clamp(Math.round(41253/(s*s)),12,30000),rnd=mulberry32(hashStr('vor'+world.seed)),pts=new Float64Array(cnt*3);const ga=PI*(3-Math.sqrt(5));
    for(let p=0;p<cnt;p++){let z=1-2*(p+0.5)/cnt,th=ga*p;z=clamp(z+(rnd()-0.5)*1.6/cnt,-1,1);th+=(rnd()-0.5)*1.2;const r=Math.sqrt(1-z*z);pts[p*3]=r*Math.cos(th);pts[p*3+1]=z;pts[p*3+2]=r*Math.sin(th);}
    // geodätische Mehrquellen-Ausbreitung (schnell, ergibt Voronoi-Zellen auf der Kugel)
    const dist=new Float32Array(GR_N).fill(1e9),hp=new Heap(1<<15),gcl=new Float32Array(GR_H);for(let j=0;j<GR_H;j++)gcl[j]=Math.max(0.03,Math.cos(PI/2-(j+0.5)/GR_H*PI));
    ids.fill(-1);
    for(let p=0;p<cnt;p++){const la=Math.asin(pts[p*3+1]),lo=Math.atan2(pts[p*3],pts[p*3+2]);const k=clamp(Math.floor((PI/2-la)/PI*GR_H),0,GR_H-1)*GR_W+clamp(Math.floor((lo+PI)/TAU*GR_W),0,GR_W-1);if(ids[k]>=0)continue;ids[k]=p;dist[k]=0;hp.push(k,0);}
    while(hp.n){const c=hp.pop(),dc=hp.top;if(dc>dist[c])continue;const j=(c/GR_W)|0,i=c-j*GR_W;
      for(let q=0;q<8;q++){const jj=j+NB8DJ[q];if(jj<0||jj>=GR_H)continue;const m=jj*GR_W+(i+NB8DI[q]+GR_W)%GR_W;const cx=gcl[j];const st=q<2?cx:q<4?1:Math.sqrt(1+cx*cx);const nd=dc+st;if(nd<dist[m]){dist[m]=nd;ids[m]=ids[c];hp.push(m,nd);}}}
    for(let k=0;k<GR_N;k++)if(ids[k]<0)ids[k]=0;
    // Lücken-IDs vermeiden: neu durchnummerieren
    const remap=new Int32Array(cnt).fill(-1);let nn=0;for(let k=0;k<GR_N;k++){const v=ids[k];if(remap[v]<0)remap[v]=nn++;ids[k]=remap[v];}n=nn;}
  // Zentren & Nachbarschaft
  const cs=new Float64Array(n*3),adj=Array.from({length:n},()=>new Set());
  for(let j=0;j<GR_H;j++){const la=PI/2-(j+0.5)/GR_H*PI,cl=Math.cos(la),sl=Math.sin(la);for(let i=0;i<GR_W;i++){const k=j*GR_W+i,id=ids[k],lo=(i+0.5)/GR_W*TAU-PI;
    cs[id*3]+=cl*Math.sin(lo);cs[id*3+1]+=sl;cs[id*3+2]+=cl*Math.cos(lo);const r=ids[j*GR_W+(i+1)%GR_W];if(r!==id){adj[id].add(r);adj[r].add(id);}if(j<GR_H-1){const d=ids[k+GR_W];if(d!==id){adj[id].add(d);adj[d].add(id);}}}}
  const cen=new Float32Array(n*2);for(let id=0;id<n;id++){const x=cs[id*3],y=cs[id*3+1],z=cs[id*3+2],L=Math.hypot(x,y,z)||1;cen[id*2]=Math.atan2(x,z)*R2D;cen[id*2+1]=Math.asin(y/L)*R2D;}
  Object.assign(grid,{ids,n,cen,adj,sel:new Uint8Array(n),built:key});gridChanged();
}
function gridChanged(){gridDirty=true;ovDirty=true;req();}
const gridIdAt=ll=>{if(!ll||!grid.ids)return -1;const j=clamp(Math.floor((PI/2-ll.lat)/PI*GR_H),0,GR_H-1),i=((Math.floor((ll.lon+PI)/TAU*GR_W)%GR_W)+GR_W)%GR_W;return grid.ids[j*GR_W+i];};
function drawGridCanvas(){
  if(!gridDirty)return;gridDirty=false;const d=gridImg.data,ids=grid.ids,sel=grid.sel;
  for(let j=0;j<GR_H;j++)for(let i=0;i<GR_W;i++){const k=j*GR_W+i,o=k*4,id=ids[k];const edge=ids[j*GR_W+(i+1)%GR_W]!==id||(j<GR_H-1&&ids[k+GR_W]!==id);
    if(sel[id]){d[o]=224;d[o+1]=169;d[o+2]=74;d[o+3]=edge?235:105;}else if(id===gridHover){d[o]=255;d[o+1]=255;d[o+2]=255;d[o+3]=edge?200:45;}
    else if(edge){d[o]=20;d[o+1]=24;d[o+2]=30;d[o+3]=95;}else d[o+3]=0;}
  gridCtx.putImageData(gridImg,0,0);
}
function cellLandFrac(id){return grid._lf?grid._lf[id]:0;}
function computeLandFrac(){const lf=new Float32Array(grid.n),c=new Float32Array(grid.n);
  for(let j=0;j<GR_H;j++)for(let i=0;i<GR_W;i++){const id=grid.ids[j*GR_W+i];c[id]++;if(world.height[(j*2)*W+i*2]>world.sea)lf[id]++;}for(let id=0;id<grid.n;id++)lf[id]=c[id]?lf[id]/c[id]:0;grid._lf=lf;}
function selCount(){let n=0,a=0;const s=grid.sel;for(let i=0;i<grid.n;i++)if(s[i])n++;
  for(let j=0;j<GR_H;j+=2){const ca=cellArea(j*2)*16;for(let i=0;i<GR_W;i+=2)if(s[grid.ids[j*GR_W+i]])a+=ca;}return [n,a];}
function selSet(fn){for(let id=0;id<grid.n;id++)grid.sel[id]=fn(id)?1:0;gridChanged();refreshGridDlg();}
function selGrow(dir){const s=grid.sel,o=s.slice();for(let id=0;id<grid.n;id++){if(dir>0){if(!o[id]&&[...grid.adj[id]].some(x=>o[x]))s[id]=1;}else if(o[id]&&[...grid.adj[id]].some(x=>!o[x]))s[id]=0;}gridChanged();refreshGridDlg();}
function wandSelect(id){computeLandFrac();const land=cellLandFrac(id)>0.5,v=gridOpt.mode==='add'?1:0,seen=new Uint8Array(grid.n),st=[id];seen[id]=1;
  while(st.length){const c=st.pop();grid.sel[c]=v;for(const x of grid.adj[c])if(!seen[x]&&(cellLandFrac(x)>0.5)===land){seen[x]=1;st.push(x);}}gridChanged();refreshGridDlg();}
let gridT=null;function refreshGridDlg(){clearTimeout(gridT);gridT=setTimeout(()=>{if(DLG.grid){const b=DLG.grid.body,sc=b.scrollTop;DLG.grid.render(b);b.scrollTop=sc;}},120);}
function gridEditor(){
  if(editMode)stopEdit();buildGrid();setTool(gridOpt.tool);
  openDlg('grid','Raster & Zellauswahl',b=>{
    const [n,a]=selCount();b.innerHTML='';
    const s1=sec('Raster');const c1=document.createElement('div');c1.innerHTML=chipsHTML([['square','▦ Quadrate'],['hex','⬢ Hexagone'],['voronoi','◆ Zellen (Voronoi)']],grid.type,'gt');
    wireChips(c1,'gt',v=>{grid.type=v;showBusy('Raster wird erstellt …',0.5);setTimeout(()=>{buildGrid();hideBusy();refreshGridDlg();},20);});s1.appendChild(c1);
    s1.appendChild(slider('Zellgröße',1,20,0.5,grid.size,v=>v.toFixed(1)+'°',(v,fin)=>{if(fin){grid.size=v;showBusy('Raster wird erstellt …',0.5);setTimeout(()=>{buildGrid();hideBusy();refreshGridDlg();},20);}}));
    s1.insertAdjacentHTML('beforeend',`<p class="hint">${grid.n} Zellen · ${grid.type==='voronoi'?'gleich große Zellen auf der Kugel':'Raster im Kartenraum'}</p>`);b.appendChild(s1);
    const s2=sec('Auswählen');const c2=document.createElement('div');c2.innerHTML=chipsHTML([['gridBrush','🖌 Pinsel'],['gridRect','▭ Rechteck'],['gridLasso','➰ Lasso'],['gridWand','🪄 Zauberstab']],tool.startsWith('grid')?tool:gridOpt.tool,'gs');
    wireChips(c2,'gs',v=>{gridOpt.tool=v;setTool(v);refreshGridDlg();});s2.appendChild(c2);
    const c3=document.createElement('div');c3.style.marginTop='8px';c3.innerHTML=chipsHTML([['add','＋ Hinzufügen'],['remove','－ Entfernen']],gridOpt.mode,'gm');wireChips(c3,'gm',v=>gridOpt.mode=v);s2.appendChild(c3);
    const hint={gridBrush:'Über Zellen streichen oder einzelne antippen.',gridRect:'Rechteck aufziehen.',gridLasso:'Umrandung zeichnen – alle Zellen darin werden gewählt.',gridWand:'Zelle antippen: wählt alle verbundenen Land- bzw. Meerzellen.'}[gridOpt.tool];
    s2.insertAdjacentHTML('beforeend',`<p class="hint" style="margin:8px 0">${hint}</p><div class="selinfo"><b>${n}</b> Zellen gewählt · ≈ ${fmtNum(a)} km²</div>`);
    const g=document.createElement('div');g.className='qgrid';
    for(const [l,f] of [['Alle',()=>selSet(()=>1)],['Keine',()=>selSet(()=>0)],['Umkehren',()=>{const o=grid.sel.slice();selSet(id=>!o[id]);}],['Land',()=>{computeLandFrac();selSet(id=>cellLandFrac(id)>0.5);}],['Meer',()=>{computeLandFrac();selSet(id=>cellLandFrac(id)<=0.5);}],['＋ Wachsen',()=>selGrow(1)],['－ Schrumpfen',()=>selGrow(-1)]]){const x=document.createElement('button');x.className='btn';x.textContent=l;x.onclick=f;g.appendChild(x);}
    s2.appendChild(g);b.appendChild(s2);
    const s3=sec('Auf Auswahl anwenden');
    const g2=document.createElement('div');g2.className='qgrid';
    for(const [l,op] of [['🏝 Land','land'],['🌊 Meer','sea'],['⛰ Gebirge','raise'],['⬇ Absenken','lower'],['〰 Glätten','smooth']]){const x=document.createElement('button');x.className='btn'+(op==='land'?' pri':'');x.textContent=l;x.disabled=!n;x.onclick=()=>applyGrid(op);g2.appendChild(x);}
    s3.appendChild(g2);
    s3.appendChild(slider('Höhe / Stärke',0.05,1,0.01,gridOpt.amount,v=>'≈ '+fmtNum(v*6000)+' m',v=>gridOpt.amount=v));
    s3.appendChild(slider('Weiche Kanten',0,8,1,gridOpt.soft,v=>v?v+' Stufen':'hart (Zellform)',v=>gridOpt.soft=v));
    s3.appendChild(slider('Natürliche Küste',0,1,0.05,gridOpt.rough,v=>Math.round(v*100)+' %',v=>gridOpt.rough=v));
    s3.appendChild(toggle('Auswahl danach leeren',gridOpt.clearAfter,v=>gridOpt.clearAfter=v));
    s3.appendChild(btn('🌧 Klima, Seen & Flüsse neu berechnen','',regenHydro));b.appendChild(s3);
  },{w:360,onClose:()=>{if(tool.startsWith('grid'))setTool('view');ovDirty=true;req();}});
}
async function applyGrid(op){
  const [n]=selCount();if(!n)return;showBusy('Zellen werden geformt …',0.3);await tick();
  beginEdit();saveAllRows();
  const M=new Float32Array(GR_N);for(let k=0;k<GR_N;k++)M[k]=grid.sel[grid.ids[k]]?1:0;
  if(gridOpt.soft>0)boxBlur(M,GR_W,GR_H,gridOpt.soft,2);
  const hg=world.height,sea=world.sea,det=world.detail,lk=world.lake,amt=gridOpt.amount,ro=gridOpt.rough;const nE=makeNoise(mulberry32(hashStr('g'+Date.now())));
  const A=new Float32Array(N);upsample(M,GR_W,GR_H,(k,v)=>A[k]=v);
  const orig=op==='smooth'?new Float32Array(hg):null;
  for(let j=0;j<H;j++){const cl=cosLat[j],sl=sinLat[j];for(let i=0;i<W;i++){const k=j*W+i;let a=A[k];if(a<=0.001)continue;
    const nz=det[k]/127;let a2=gridOpt.soft>0||ro>0?clamp((a-0.5)*(gridOpt.soft>0?1.6:1)+0.5+nz*0.45*ro,0,1):a;const w=ss(0.3,0.7,a2);if(w<=0)continue;
    if(op==='land'){const t=sea+0.008+amt*0.55*(0.35+0.65*ss(0.5,1,a))+Math.max(0,nz)*0.05*ro;if(hg[k]<t)hg[k]=hg[k]*(1-w)+t*w;if(w>0.5)lk[k]=0;}
    else if(op==='sea'){const t=sea-0.02-amt*0.8*(0.3+0.7*ss(0.5,1,a));if(hg[k]>t)hg[k]=hg[k]*(1-w)+t*w;if(w>0.5)lk[k]=0;}
    else if(op==='raise'){const x=cl*sinLon[i],y=sl,z=cl*cosLon[i];let r=1-Math.abs(nE(x*12,y*12,z*12));r*=r;hg[k]=Math.min(1,hg[k]+amt*0.7*w*(0.45+0.75*r));}
    else if(op==='lower')hg[k]=Math.max(-1,hg[k]-amt*0.7*w);
    else if(op==='smooth'){const l=i>0?k-1:k+W-1,r=i<W-1?k+1:k-W+1,u=j>0?k-W:k,d=j<H-1?k+W:k;}}}
  if(op==='smooth'){for(let it=0;it<6;it++){const t=new Float32Array(hg);for(let j=1;j<H-1;j++)for(let i=0;i<W;i++){const k=j*W+i;const w=A[k];if(w<=0.01)continue;const av=(t[j*W+(i+1)%W]+t[j*W+(i+W-1)%W]+t[k-W]+t[k+W])*0.25;hg[k]+=(av-hg[k])*Math.min(1,w*amt*2);}}}
  commitEdit();markDirty(0,H-1);mesh.dirty=true;if(gridOpt.clearAfter)grid.sel.fill(0);gridChanged();grid._lf=null;hideBusy();refreshGridDlg();
  toast({land:'Land',sea:'Meer',raise:'Gebirge',lower:'Absenkung',smooth:'Glättung'}[op]+' auf '+n+' Zellen angewendet – ⌘Z macht es rückgängig');
}
// Zeiger-Logik für die Auswahl-Werkzeuge
function gridStroke(phase,p,s){
  const ll=screenToLL(p.x,p.y),t=s.tool,v=gridOpt.mode==='add'?1:0;
  if(t==='gridBrush'){const id=gridIdAt(ll);if(id>=0){if(phase==='down'&&gridOpt.mode==='add'&&grid.sel[id]&&!s.started){s.toggleOff=true;}const val=s.toggleOff?0:v;if(grid.sel[id]!==val){grid.sel[id]=val;gridChanged();}}s.started=true;if(phase==='up')refreshGridDlg();return;}
  if(t==='gridWand'){if(phase==='up'&&s.moved<10){const id=gridIdAt(ll);if(id>=0)wandSelect(id);}return;}
  if(t==='gridRect'){if(phase==='down')s.ll0=ll;s.ll1=ll||s.ll1;s.p1=p;
    if(phase==='up'&&s.ll0&&s.ll1){const a=s.ll0,b=s.ll1;let lo0=a.lon*R2D,lo1=b.lon*R2D;let d=lo1-lo0;d-=360*Math.round(d/360);const la0=Math.min(a.lat,b.lat)*R2D,la1=Math.max(a.lat,b.lat)*R2D;const lmin=Math.min(lo0,lo0+d),lmax=Math.max(lo0,lo0+d);
      for(let id=0;id<grid.n;id++){const cl=grid.cen[id*2],ca=grid.cen[id*2+1];if(ca<la0||ca>la1)continue;let x=cl;while(x<lmin)x+=360;while(x>lmin+360)x-=360;if(x<=lmax)grid.sel[id]=v;}gridChanged();refreshGridDlg();}
    req();return;}
  if(t==='gridLasso'){if(phase==='down')s.poly=[];s.poly.push([p.x,p.y]);
    if(phase==='up'&&s.poly.length>2){const P=s.poly;const inside=(x,y)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const [xi,yi]=P[i],[xj,yj]=P[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c;}return c;};
      for(let id=0;id<grid.n;id++){for(const q of projAll(grid.cen[id*2],grid.cen[id*2+1])){if(inside(q[0],q[1])){grid.sel[id]=v;break;}}}gridChanged();refreshGridDlg();}
    req();return;}
}
function drawGridPreview(){
  if(!stroke||!stroke.tool||!stroke.tool.startsWith('grid'))return;const s=stroke;ctx.save();ctx.strokeStyle='#ffd27a';ctx.fillStyle='rgba(224,169,74,.12)';ctx.lineWidth=2;ctx.setLineDash([6,4]);
  if(s.tool==='gridRect'&&s.p1){ctx.beginPath();ctx.rect(Math.min(s.sx,s.p1.x),Math.min(s.sy,s.p1.y),Math.abs(s.p1.x-s.sx),Math.abs(s.p1.y-s.sy));ctx.fill();ctx.stroke();}
  if(s.tool==='gridLasso'&&s.poly&&s.poly.length>1){ctx.beginPath();s.poly.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();ctx.stroke();}
  ctx.restore();}
function gridHoverAt(p){if(!gridOn()||!tool.startsWith('grid'))return;const id=gridIdAt(screenToLL(p.x,p.y));if(id!==gridHover){gridHover=id;gridChanged();}}

