'use strict';
/* =========================================================
   Dialoge
   ========================================================= */
function openDialog(title,build,actions){
  const bd=document.createElement('div');bd.className='modal-bd';const m=document.createElement('div');m.className='modal';
  m.innerHTML=`<h3>${esc(title)}</h3><div class="mbody"></div><div class="mact"></div>`;bd.appendChild(m);document.body.appendChild(bd);
  const body=m.querySelector('.mbody');build(body);const close=()=>{bd.remove();selObj=null;req();};
  for(const a of actions){const b=document.createElement('button');b.textContent=a.label;b.className='btn '+(a.cls||'');b.onclick=async()=>{const r=a.run?await a.run(body):true;if(r!==false)close();};m.querySelector('.mact').appendChild(b);}
  bd.addEventListener('pointerdown',e=>{if(e.target===bd)close();});
  const first=body.querySelector('input[type=text]');if(first&&!matchMedia('(pointer:coarse)').matches)setTimeout(()=>first.focus(),30);
  return {close,body};
}
function confirmDialog(title,text,okLabel,fn){openDialog(title,b=>{b.innerHTML=`<p class="hint" style="font-size:14px">${esc(text)}</p>`;},[{label:'Abbrechen'},{label:okLabel,cls:'dan',run:fn}]);}
function chipsHTML(list,sel,attr){return `<div class="chips">${list.map(([v,l])=>`<button class="chip ${v===sel?'on':''}" data-${attr}="${v}">${esc(l)}</button>`).join('')}</div>`;}
function wireChips(root,attr,cb){root.querySelectorAll(`[data-${attr}]`).forEach(b=>b.onclick=()=>{root.querySelectorAll(`[data-${attr}]`).forEach(x=>x.classList.remove('on'));b.classList.add('on');cb(b.dataset[attr]);});}

function markerDialog(m,ll){
  const isNew=!m;let type=m?m.type:settings.markerType;
  openDialog(isNew?'Neuer Ort':'Ort bearbeiten',b=>{
    b.innerHTML=`<div class="field"><label>Name</label><div class="row" style="margin:0"><input type="text" id="mn" value="${esc(m?m.name:makeName())}"><button class="btn" id="mr" title="Zufälliger Name">🎲</button></div></div>
    <div class="field"><label>Art</label>${chipsHTML(MARKER_TYPES,type,'mt')}</div>`;
    b.querySelector('#mr').onclick=()=>{b.querySelector('#mn').value=makeName();};wireChips(b,'mt',v=>type=v);
  },[...(isNew?[]:[{label:'Löschen',cls:'dan',run:()=>{beginEdit();saveVec();world.markers=world.markers.filter(x=>x!==m);commitEdit();req();}}]),
    {label:'Abbrechen'},
    {label:isNew?'Setzen':'Speichern',cls:'pri',run:b=>{beginEdit();saveVec();const name=b.querySelector('#mn').value.trim();
      if(isNew){world.markers.push({id:nid(),type,name,lon:ll.lon*R2D,lat:ll.lat*R2D});settings.markerType=type;}else{m.name=name;m.type=type;m.auto=false;}commitEdit();req();if(infoT)renderInfo();}}]);
}
function labelDialog(L,ll){
  const isNew=!L;let size=L?L.size:settings.labelSize,color=L?L.color:settings.labelColor;
  const cols=[['#3a2c1e','Tinte'],['#7d2a1e','Rot'],['#1f4f73','Blau'],['#2f5a2a','Grün'],['#f5efe0','Hell']];
  openDialog(isNew?'Neue Beschriftung':'Beschriftung bearbeiten',b=>{
    b.innerHTML=`<div class="field"><label>Text</label><input type="text" id="lt" value="${esc(L?L.text:'')}" placeholder="z. B. Nebelmeer"></div>
    <div class="field"><label>Größe: <b id="lsv">${Math.round(size)}</b></label><input type="range" id="ls" min="3" max="60" step="1" value="${size}"></div>
    <div class="field"><label>Farbe</label><div class="chips">${cols.map(([c,n])=>`<button class="chip ${c===color?'on':''}" data-lc="${c}"><i style="background:${c}"></i>${n}</button>`).join('')}</div></div>`;
    const s=b.querySelector('#ls');s.oninput=()=>{size=+s.value;b.querySelector('#lsv').textContent=size;};wireChips(b,'lc',v=>color=v);
  },[...(isNew?[]:[{label:'Löschen',cls:'dan',run:()=>{beginEdit();saveVec();world.labels=world.labels.filter(x=>x!==L);commitEdit();req();}}]),
    {label:'Abbrechen'},
    {label:isNew?'Platzieren':'Speichern',cls:'pri',run:b=>{const t=b.querySelector('#lt').value.trim();if(!t){toast('Bitte einen Text eingeben');return false;}beginEdit();saveVec();
      if(isNew){world.labels.push({id:nid(),text:t,lon:ll.lon*R2D,lat:ll.lat*R2D,size,color});settings.labelSize=size;settings.labelColor=color;}else{L.text=t;L.size=size;L.color=color;L.auto=false;}commitEdit();req();if(infoT)renderInfo();}}]);
}
function lineDialog(L){
  let w=L.w,type=L.type;
  openDialog(type==='river'?'Fluss bearbeiten':'Straße bearbeiten',b=>{
    b.innerHTML=`<div class="field"><label>Name</label><input type="text" id="lnm" value="${esc(L.name||'')}" placeholder="${type==='river'?'z. B. Silberlauf':'z. B. Königsweg'}"></div><div class="field"><label>Art</label>${chipsHTML([['river','Fluss'],['road','Straße']],type,'lt')}</div>
    <div class="field"><label>Breite: <b id="lwv">${w.toFixed(1)}</b></label><input type="range" id="lw" min="0.3" max="5" step="0.1" value="${w}"></div>`;
    wireChips(b,'lt',v=>type=v);const s=b.querySelector('#lw');s.oninput=()=>{w=+s.value;b.querySelector('#lwv').textContent=w.toFixed(1);};
  },[{label:'Löschen',cls:'dan',run:()=>{beginEdit();saveVec();world.lines=world.lines.filter(x=>x!==L);commitEdit();ovDirty=true;req();}},{label:'Abbrechen'},
    {label:'Speichern',cls:'pri',run:b=>{beginEdit();saveVec();L.name=b.querySelector('#lnm').value.trim();if(L.ws){const f=w/(L.w||1);L.ws=L.ws.map(x=>x*f);}L.w=w;L.type=type;L.auto=false;commitEdit();ovDirty=true;req();if(infoT)renderInfo();}}]);
}
function stateDialog(st){
  const isNew=!st;let color=st?st.color:hsl2hex(Math.random()*360,55,62);
  openDialog(isNew?'Neues Reich':'Reich bearbeiten',b=>{
    b.innerHTML=`<div class="field"><label>Name</label><div class="row" style="margin:0"><input type="text" id="sn" value="${esc(st?st.name:'Königreich '+makeName())}"><button class="btn" id="sr">🎲</button></div></div>
    <div class="field"><label>Farbe</label><input type="color" id="sc" value="${color}"></div>
    ${st?`<p class="hint">Fläche: ${stateArea(st.id)}</p>`:''}`;
    b.querySelector('#sr').onclick=()=>{b.querySelector('#sn').value=FORMS[Math.floor(Math.random()*FORMS.length)]+' '+makeName();};
  },[...(isNew?[]:[{label:'Löschen',cls:'dan',run:()=>{beginEdit();saveVec();saveAllRows();for(let k=0;k<N;k++)if(world.state[k]===st.id)world.state[k]=0;world.states=world.states.filter(x=>x!==st);world.labels=world.labels.filter(l=>l.stateId!==st.id);if(settings.stateSel===st.id)settings.stateSel=0;commitEdit();afterVecChange();}}]),
    {label:'Abbrechen'},
    {label:isNew?'Anlegen':'Speichern',cls:'pri',run:b=>{beginEdit();saveVec();const name=b.querySelector('#sn').value.trim()||'Unbenannt',c=b.querySelector('#sc').value;
      if(isNew){if(world.states.length>=250){toast('Maximal 250 Reiche');return;}let id=1;while(world.states.some(x=>x.id===id))id++;world.states.push({id,name,base:name.split(' ').pop(),color:c});settings.stateSel=id;}
      else{st.name=name;st.color=c;}commitEdit();afterVecChange();if(infoT)renderInfo();}}]);
}
function stateArea(id){let a=0,t=0;for(let j=0;j<H;j++){const c=cosLat[j];for(let i=0;i<W;i++){const k=j*W+i;if(world.height[k]>world.sea)t+=c;if(world.state[k]===id)a+=c;}}return t?((a/t*100).toFixed(1)+' % der Landfläche'):'–';}

function newWorldDialog(){
  let o={name:'Neue Welt',seed:Math.floor(Math.random()*1e6),preset:'kontinente',land:PRESETS.kontinente.land,plates:16,mount:1,coast:7,erosion:1,empty:false,states:true,rivers:true,stateCount:14};
  openDialog('Neue Welt erschaffen',b=>{
    b.innerHTML=`<div class="field"><label>Start</label>${chipsHTML([['rand','Generieren'],['empty','Leerer Ozean (selbst malen)']],'rand','nw')}</div>
    <div class="field"><label>Name</label><input type="text" id="nn" value="${esc(o.name)}"></div>
    <div id="ropts">
    <div class="field"><label>Weltentyp</label>${chipsHTML(Object.entries(PRESETS).map(([k,v])=>[k,v.n]),o.preset,'pr')}<p class="hint" id="prd" style="margin:6px 0 0">${PRESETS[o.preset].d}</p></div>
    <div class="field"><label>Seed</label><div class="row" style="margin:0"><input type="number" id="ns" value="${o.seed}"><button class="btn" id="nr">🎲</button></div></div>
    <div class="field"><label>Landanteil: <b id="nlv">${Math.round(o.land*100)} %</b></label><input type="range" id="nl" min="0.05" max="0.7" step="0.01" value="${o.land}"></div>
    <div class="field" id="fpl"><label>Tektonische Platten: <b id="npv">${o.plates}</b></label><input type="range" id="np" min="6" max="50" step="1" value="${o.plates}"></div>
    <div class="field"><label>Gebirge: <b id="nmv">${o.mount}</b></label><input type="range" id="nm" min="0" max="2.5" step="0.1" value="${o.mount}"></div>
    <div class="field" id="fco"><label>Zerklüftete Küsten: <b id="ncov">${o.coast}</b></label><input type="range" id="nco" min="1" max="14" step="0.5" value="${o.coast}"></div>
    <div class="field"><label>Erosion durch Regen: <b id="nev">${o.erosion}</b></label><input type="range" id="ne" min="0" max="2" step="0.1" value="${o.erosion}"></div>
    <label class="tog">Flüsse & Seen erzeugen<input type="checkbox" id="nfr" checked><span class="sw"></span></label>
    <label class="tog">Reiche, Städte & Namen erzeugen<input type="checkbox" id="nst" checked><span class="sw"></span></label>
    <div class="field"><label>Anzahl Reiche: <b id="ncv">${o.stateCount}</b></label><input type="range" id="nc" min="2" max="40" step="1" value="${o.stateCount}"></div>
    </div><p class="hint">Die aktuelle Welt wird ersetzt. Sichere sie vorher, wenn du sie behalten willst.</p>`;
    const g=s=>b.querySelector(s);
    wireChips(b,'nw',v=>{o.empty=v==='empty';g('#ropts').style.display=o.empty?'none':'';});
    const syncP=()=>{const p=PRESETS[o.preset];g('#prd').textContent=p.d;const tec=p.layout!=='noise';g('#fpl').style.display=tec?'':'none';g('#fco').style.display=tec?'':'none';};
    wireChips(b,'pr',v=>{o.preset=v;const p=PRESETS[v];g('#nl').value=p.land;g('#nlv').textContent=Math.round(p.land*100)+' %';if(p.plates){g('#np').value=p.plates;g('#npv').textContent=p.plates;}syncP();});syncP();
    g('#nr').onclick=()=>{g('#ns').value=Math.floor(Math.random()*1e6);};
    const lab=(i,o2,f)=>{g(i).oninput=e=>{g(o2).textContent=f?f(e.target.value):e.target.value;};};
    lab('#nl','#nlv',v=>Math.round(v*100)+' %');lab('#np','#npv');lab('#nm','#nmv');lab('#nco','#ncov');lab('#ne','#nev');lab('#nc','#ncv');
  },[{label:'Abbrechen'},{label:'Erschaffen',cls:'pri',run:b=>{const g=s=>b.querySelector(s);const p=PRESETS[o.preset];
    o.name=g('#nn').value.trim()||'Neue Welt';o.seed=g('#ns').value||1;o.land=+g('#nl').value;o.plates=+g('#np').value;o.mount=+g('#nm').value;o.coast=+g('#nco').value;o.erosion=+g('#ne').value;
    o.layout=p.layout;o.rivers=g('#nfr').checked;o.states=g('#nst').checked;o.stateCount=+g('#nc').value;
    setTimeout(()=>generateWorld(o),30);}}]);
}

/* =========================================================
   Seen als Objekte
   ========================================================= */
const isLk=v=>v===1||v===2;
let lkStamp=null,lkStampN=0;
function lakeComponent(k0){
  const lk=world.lake;if(!isLk(lk[k0]))return null;
  if(!lkStamp)lkStamp=new Int32Array(N);lkStampN++;if(lkStampN>2e9){lkStamp.fill(0);lkStampN=1;}
  const st=[k0],cells=[];lkStamp[k0]=lkStampN;
  while(st.length){const c=st.pop();cells.push(c);if(cells.length>400000)break;const j=(c/W)|0,i=c-j*W;
    for(let q=0;q<8;q++){const jj=j+NB8DJ[q];if(jj<0||jj>=H)continue;const m=jj*W+(i+NB8DI[q]+W)%W;if(lkStamp[m]!==lkStampN&&isLk(lk[m])){lkStamp[m]=lkStampN;st.push(m);}}}
  return {cells,stamp:lkStampN};
}
function lakeAt(k){
  const comp=lakeComponent(k);if(!comp)return null;
  const e=world.lakes.find(L=>{const c=cellOf(L.lon,L.lat);return lkStamp[c]===comp.stamp;});
  if(e)return e;
  let sx=0,sy=0,sz=0;for(const c of comp.cells){const j=(c/W)|0,i=c-j*W;sx+=cosLat[j]*sinLon[i];sy+=sinLat[j];sz+=cosLat[j]*cosLon[i];}
  let best=k,bd=-2;const L=Math.hypot(sx,sy,sz)||1;for(let n=0;n<comp.cells.length;n+=3){const c=comp.cells[n],j=(c/W)|0,i=c-j*W;const d=(cosLat[j]*sinLon[i]*sx+sinLat[j]*sy+cosLat[j]*cosLon[i]*sz)/L;if(d>bd){bd=d;best=c;}}
  const j=(best/W)|0,i=best-j*W;return {id:0,transient:true,lon:(i+0.5)/W*360-180,lat:90-(j+0.5)/H*180};
}
function lakeFacts(o){const f=[];const k=cellOf(o.lon,o.lat);const comp=lakeComponent(k);
  if(!comp){f.push(['Zustand','ausgetrocknet – male den See neu']);return f;}
  let a=0;for(const c of comp.cells)a+=cellArea((c/W)|0);f.push(['Fläche','≈ '+fmtNum(a)+' km²']);
  f.push(['Wasserspiegel',fmtNum((world.height[k]-world.sea)/(1-world.sea)*6000)+' m ü. M.']);
  const cnt=new Map();for(let n=0;n<comp.cells.length;n+=4){const s=world.state[comp.cells[n]];if(s)cnt.set(s,(cnt.get(s)||0)+1);}
  const st=[...cnt.entries()].sort((a,b)=>b[1]-a[1]).map(([id])=>world.states.find(s=>s.id===id)).filter(Boolean);
  f.push(['Reich',st.length?st.slice(0,3).map(s=>`<a href="#" class="wl" data-sid="${s.id}">${esc(s.name)}</a>`).join(', '):'herrenlos']);
  const c=climateAt(k);f.push(['Klima',`${c.temp>0?'+':''}${c.temp} °C`],['Koordinaten',fmtCoord(o.lon,o.lat)]);return f;}


/* =========================================================
   Landmassen: Kontinente & Inseln – Name, Art, Gebiet, Reich, natürliche Küsten
   ========================================================= */
const LAND_TYPES=['Kontinent','Subkontinent','Insel','Halbinsel','Inselgruppe','Atoll','Eiland'];
const LAND_GEN={Kontinent:'r',Subkontinent:'r',Eiland:'s',Atoll:'s'};
function landAutoType(area){return area>=3e6?'Kontinent':area>=1.5e4?'Insel':'Eiland';}
let lmCache=null;
function landLabels(){
  const key=hVer+':'+world.sea;if(lmCache&&lmCache.key===key&&lmCache.w===world)return lmCache;
  const hg=world.height,sea=world.sea,lbl=new Int32Array(N).fill(-1),comps=[],st=[];
  for(let k0=0;k0<N;k0++){if(lbl[k0]>=0||!(hg[k0]>sea))continue;const id=comps.length;let n=0,a=0,top=k0,hmax=-9;lbl[k0]=id;st.push(k0);
    while(st.length){const c=st.pop();n++;const j=(c/W)|0,i=c-j*W;a+=cellArea(j);if(hg[c]>hmax){hmax=hg[c];top=c;}
      for(let q=0;q<8;q++){const jj=j+NB8DJ[q];if(jj<0||jj>=H)continue;const m=jj*W+(i+NB8DI[q]+W)%W;if(lbl[m]<0&&hg[m]>sea){lbl[m]=id;st.push(m);}}}
    comps.push({id,n,area:a,k0,top,hmax});}
  lmCache={key,w:world,lbl,comps};return lmCache;
}
function landCompOf(o){const L=landLabels();const id=L.lbl[cellOf(o.lon,o.lat)];return id>=0?L.comps[id]:null;}
function landType(o,c){return o.type||landAutoType(c?c.area:0);}
function landName(o){if(o.name)return o.name;const t=landType(o,landCompOf(o));const g=LAND_GEN[t];return (g==='r'?'Unbenannter ':g==='s'?'Unbenanntes ':'Unbenannte ')+t;}
// innerster Punkt einer Landmasse (am weitesten von der Küste) – robuster Anker für Name & Notizen
function landAnchor(id,L){const lbl=L.lbl,seen=new Uint8Array(N);let q=[];
  for(let k=0;k<N;k++){if(lbl[k]!==id)continue;const j=(k/W)|0,i=k-j*W;
    if(j===0||j===H-1||lbl[k-W]!==id||lbl[k+W]!==id||lbl[j*W+(i+1)%W]!==id||lbl[j*W+(i+W-1)%W]!==id){seen[k]=1;q.push(k);}}
  let last=q.length?q[q.length-1]:L.comps[id].k0;
  while(q.length){const nq=[];for(const c of q){last=c;const j=(c/W)|0,i=c-j*W;for(const m of [j>0?c-W:-1,j<H-1?c+W:-1,j*W+(i+1)%W,j*W+(i+W-1)%W])if(m>=0&&!seen[m]&&lbl[m]===id){seen[m]=1;nq.push(m);}}q=nq;}
  const j=(last/W)|0,i=last-j*W;return {lon:(i+0.5)/W*360-180,lat:90-(j+0.5)/H*180};}
function landEntryOf(id,L){for(const e of world.lands||[])if(L.lbl[cellOf(e.lon,e.lat)]===id)return e;return null;}
function landAt(k){const L=landLabels();const id=L.lbl[k];if(id<0)return null;return landEntryOf(id,L)||Object.assign({id:0,transient:true},landAnchor(id,L));}
function landEnsure(o){if(o.transient){delete o.transient;o.id=nid();(world.lands||(world.lands=[])).push(o);}return o;}
function landFacts(o){const f=[];const L=landLabels();const id=L.lbl[cellOf(o.lon,o.lat)];
  if(id<0){f.push(['Zustand','versunken – hier ist kein Land mehr']);return f;}
  const c=L.comps[id],lbl=L.lbl;f.push(['Art',esc(landType(o,c))+(o.type?'':' <span class="hint">(automatisch)</span>')]);
  f.push(['Gebiet',o.region?`<a href="#" class="wl" data-rg="${esc(o.region)}">${esc(o.region)}</a>`:'<span class="hint">keinem zugeordnet</span>']);
  f.push(['Fläche','≈ '+fmtNum(c.area)+' km²']);
  let coast=0;const cnt=new Map();
  for(let k=0;k<N;k++){if(lbl[k]!==id)continue;const j=(k/W)|0,i=k-j*W;
    if(j>0&&j<H-1&&(lbl[k-W]<0||lbl[k+W]<0||lbl[j*W+(i+1)%W]<0||lbl[j*W+(i+W-1)%W]<0))coast+=Math.sqrt(cellArea(j));
    const s=world.state[k];if(s)cnt.set(s,(cnt.get(s)||0)+1);}
  f.push(['Küstenlänge','≈ '+fmtNum(coast*1.3)+' km'],['Höchster Punkt',fmtNum((c.hmax-world.sea)/(1-world.sea)*6000)+' m']);
  const st=[...cnt.entries()].sort((a,b)=>b[1]-a[1]).map(([sid])=>world.states.find(s=>s.id===sid)).filter(Boolean);
  f.push(['Reiche',st.length?st.slice(0,4).map(s=>`<a href="#" class="wl" data-sid="${s.id}">${esc(s.name)}</a>`).join(', ')+(st.length>4?` +${st.length-4}`:''):'herrenlos']);
  const places=world.markers.filter(m=>m.type!=='note'&&lbl[cellOf(m.lon,m.lat)]===id);f.push(['Orte',String(places.length)]);
  f.push(['Koordinaten',fmtCoord(o.lon,o.lat)]);return f;}
function landRegions(){return [...new Set((world.lands||[]).map(e=>e.region).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'de'));}

/* ---------- Auswahl-Hervorhebung (2D) ---------- */
const lmCanvas=document.createElement('canvas');lmCanvas.width=W;lmCanvas.height=H;const lmCtx=lmCanvas.getContext('2d');let lmHiKey='',lmHiHas=false,coastAt=-1;
function lmHiTarget(){if(infoT&&infoT.kind==='land'&&infoT.obj)return cellOf(infoT.obj.lon,infoT.obj.lat);if(DLG.coast&&coastAt>=0)return coastAt;return -1;}
function lmHiOn(){const k=lmHiTarget();if(k<0)return false;const key=hVer+':'+k+':'+world.sea;if(key!==lmHiKey&&!stroke){lmHiKey=key;drawLmHi(k);}return lmHiHas;}
function drawLmHi(k){const L=landLabels(),lbl=L.lbl,id=lbl[k];lmHiHas=id>=0;if(!lmHiHas)return;const im=lmCtx.createImageData(W,H),d=im.data;
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){const c=j*W+i;if(lbl[c]!==id)continue;const o=c*4;
    const edge=j===0||j===H-1||lbl[c-W]!==id||lbl[c+W]!==id||lbl[j*W+(i+1)%W]!==id||lbl[j*W+(i+W-1)%W]!==id;
    if(edge){d[o]=255;d[o+1]=196;d[o+2]=84;d[o+3]=255;}else{d[o]=255;d[o+1]=214;d[o+2]=130;d[o+3]=34;}}
  lmCtx.putImageData(im,0,0);}

/* ---------- Küsten natürlich machen ----------
   Signierte Distanz zur Küste (+ innen, − außen) + fraktales, verzerrtes Rauschen = neue Küstenlinie.
   Dazu ein flacher Strandanstieg an Land und ein Schelf im Meer, damit es nicht wie ausgeschnitten aussieht. */
const coastOpt={R:8,rough:0.55};
function coastNoiseFn(seed,R,rough){const r=mulberry32(hashStr('kueste'+seed)),n1=makeNoise(r),n2=makeNoise(r),n3=makeNoise(r);
  const f=720/(PI*Math.max(1.5,R)*2.4),wf=f*0.55,wa=0.7/f;
  return {
    n:(i,j)=>{const x=cosLat[j]*sinLon[i],y=sinLat[j],z=cosLat[j]*cosLon[i];
      const wx=x+wa*n2(x*wf+3.1,y*wf,z*wf),wy=y+wa*n2(x*wf,y*wf+7.7,z*wf),wz=z+wa*n2(x*wf,y*wf,z*wf+1.9);
      let s=0,a=1,t=0,ff=f;for(let o=0;o<6;o++){s+=a*n1(wx*ff,wy*ff,wz*ff);t+=a;a*=rough;ff*=2.03;}return clamp(s/t*1.8,-1.6,1.6);},
    t:(i,j)=>{const x=cosLat[j]*sinLon[i],y=sinLat[j],z=cosLat[j]*cosLon[i],g=f*4;return n3(x*g,y*g,z*g);}};}
function naturalizeCoast(o){ // o:{comp:id|null,L,wgt:Float32Array|null,R,rough,seed} → Anzahl geänderter Felder
  const hg=world.height,sea=world.sea,lk=world.lake,R=o.R,lim=R*3.5+3,cid=o.comp,lbl=o.L?o.L.lbl:null,wg=o.wgt;
  const inS=k=>hg[k]>sea&&(cid!=null?lbl[k]===cid:wg[k]>0);
  const outS=k=>!(hg[k]>sea)&&(cid!=null||wg[k]>0);
  const dist=new Float32Array(N).fill(1e9),side=new Int8Array(N),hp=new Heap(1<<15),vis=[];
  const cand=[];if(cid!=null){for(let k=0;k<N;k++)if(lbl[k]===cid)cand.push(k);}else{for(let k=0;k<N;k++)if(wg[k]>0)cand.push(k);}
  for(const k of cand){const j=(k/W)|0,i=k-j*W;const a=inS(k);if(!a&&!outS(k))continue;
    for(let q=0;q<8;q++){const jj=j+NB8DJ[q];if(jj<0||jj>=H)continue;const m=jj*W+(i+NB8DI[q]+W)%W;
      if(a&&!(hg[m]>sea)&&(cid!=null||wg[m]>0)){if(dist[k]>0.5){dist[k]=0.5;side[k]=1;hp.push(k,0.5);}
        if(dist[m]>0.5){dist[m]=0.5;side[m]=-1;hp.push(m,0.5);}}}}
  while(hp.n){const c=hp.pop(),dc=hp.top;if(dc>dist[c])continue;vis.push(c);if(dc>lim)continue;const j=(c/W)|0,i=c-j*W,sd=side[c];
    for(let q=0;q<8;q++){const jj=j+NB8DJ[q];if(jj<0||jj>=H)continue;const m=jj*W+(i+NB8DI[q]+W)%W;if(sd>0?!inS(m):!outS(m))continue;
      const nd=dc+stepLen(j,q);if(nd<dist[m]&&nd<=lim+1.5){dist[m]=nd;side[m]=sd;hp.push(m,nd);}}}
  if(!vis.length)return 0;
  let j0=H,j1=-1;for(const c of vis){const j=(c/W)|0;if(j<j0)j0=j;if(j>j1)j1=j;}for(let j=j0;j<=j1;j++)saveRow(j);
  const NZ=coastNoiseFn(o.seed,R,o.rough),fresh=[],gone=[];let changed=0;
  for(const c of vis){const j=(c/W)|0,i=c-j*W,w=wg?Math.min(1,wg[c]*1.6):1;if(w<=0)continue;
    const s=side[c]*dist[c],v=s+NZ.n(i,j)*R*w,was=side[c]>0,now=v>0,h0=hg[c];let nh;
    if(now){const ref=was?h0:sea+0.022+0.012*NZ.t(i,j);nh=sea+0.0015+Math.max(0,ref-sea-0.0015)*(0.15+0.85*ss(0,R*0.8,v));if(!was)nh=Math.max(nh,sea+0.002);}
    else{const tg=sea-0.005-0.11*ss(0,R*1.6,-v);nh=was?tg:h0+(tg-h0)*(1-ss(R*0.3,R*1.8,-v));nh=Math.min(nh,sea-0.002);}
    hg[c]=h0+(nh-h0)*w;const nl=hg[c]>sea;if(nl!==was){changed++;lk[c]=0;(nl?fresh:gone).push(c);}}
  // einzelne Pixel aufräumen
  for(const c of vis){const j=(c/W)|0,i=c-j*W;if(j<1||j>H-2)continue;let n=0;for(let q=0;q<8;q++)if(hg[(j+NB8DJ[q])*W+(i+NB8DI[q]+W)%W]>sea)n++;
    if(hg[c]>sea&&n<=1){hg[c]=sea-0.004;lk[c]=0;}else if(!(hg[c]>sea)&&n>=7){hg[c]=sea+0.002;fresh.push(c);}}
  // neues Land übernimmt Reich & Biom vom Nachbarland
  const st=world.state,bi=world.biome,fr=new Uint8Array(N);let todo=fresh.filter(c=>hg[c]>sea);for(const c of todo)fr[c]=1;
  for(let pass=0;pass<lim+6&&todo.length;pass++){const rest=[],got=[];
    for(const c of todo){const j=(c/W)|0,i=c-j*W;let m0=-1;
      for(let q=0;q<8;q++){const jj=j+NB8DJ[q];if(jj<0||jj>=H)continue;const m=jj*W+(i+NB8DI[q]+W)%W;if(hg[m]>sea&&!fr[m]){m0=m;break;}}
      if(m0>=0)got.push(c,m0);else rest.push(c);}
    if(!got.length)break;for(let x=0;x<got.length;x+=2){const c=got[x],m=got[x+1];st[c]=st[m];bi[c]=bi[m];fr[c]=0;}todo=rest;}
  markDirty(j0-1,j1+1);return changed;
}
// Anker von Name/Notizen nach Küstenänderungen wieder auf Land setzen
function landReanchor(){const hg=world.height,sea=world.sea;for(const e of world.lands||[]){const k=cellOf(e.lon,e.lat);if(hg[k]>sea)continue;
  const j0=(k/W)|0,i0=k-j0*W;let best=-1,bd=1e9;for(let dj=-16;dj<=16;dj++){const j=j0+dj;if(j<0||j>=H)continue;for(let di=-16;di<=16;di++){const m=j*W+(i0+di+W)%W;if(hg[m]>sea){const d=dj*dj+di*di;if(d<bd){bd=d;best=m;}}}}
  if(best>=0){const j=(best/W)|0,i=best-j*W;e.lon=(i+0.5)/W*360-180;e.lat=90-(j+0.5)/H*180;}}}
let coastRun=null; // {entry, lon, lat} – letzter Lauf aus dem Küsten-Fenster (für „andere Variante“)
function coastApplyLand(lon,lat,replace){
  if(replace&&coastRun&&undoStack[undoStack.length-1]===coastRun.entry){undo();redoStack.pop();updUndo();}
  const L=landLabels();const id=L.lbl[cellOf(lon,lat)];if(id<0){toast('Hier ist kein Land.');return;}
  beginEdit();saveVec();const n=naturalizeCoast({comp:id,L,R:coastOpt.R,rough:coastOpt.rough,seed:Date.now()+':'+Math.random()});landReanchor();commitEdit();
  coastRun={entry:undoStack[undoStack.length-1],lon,lat};
  const L2=landLabels();const k=cellOf(lon,lat);coastAt=k;
  if(infoT&&infoT.kind==='land'){const e=landAt(k)||(()=>{let b=null,ba=0;for(const c of L2.comps)if(c.area>ba&&L2.lbl[cellOf(lon,lat)]===c.id){b=c;ba=c.area;}return b?landAt(b.k0):null;})();if(e){infoT.obj=e;selObj=e;}}
  afterVecChange();req();toast(n?'Küste neu geformt ✓ – ⌘Z macht es rückgängig':'An dieser Küste gab es nichts zu ändern');}
function coastDialog(o){
  const lon=o.lon,lat=o.lat;coastAt=cellOf(lon,lat);coastRun=null;
  openDlg('coast','Küste natürlich machen',b=>{
    b.innerHTML=`<p class="hint" style="margin:0 0 8px">Macht aus geraden, gezeichneten Küstenlinien von <b>${esc(landName(o))}</b> eine natürliche Küste – mit Buchten, Landzungen, Strandanstieg, Schelf und kleinen vorgelagerten Inseln.</p>`;
    b.appendChild(slider('Ausprägung (Buchtgröße)',2,30,0.5,coastOpt.R,v=>'≈ '+fmtNum(v*PI/H*PLANET_R)+' km',(v,fin)=>{coastOpt.R=v;if(fin&&coastRun)coastApplyLand(lon,lat,true);}));
    b.appendChild(slider('Zerklüftung',0.3,0.75,0.01,coastOpt.rough,v=>Math.round((v-0.3)/0.45*100)+' %',(v,fin)=>{coastOpt.rough=v;if(fin&&coastRun)coastApplyLand(lon,lat,true);}));
    const r=document.createElement('div');r.className='grid2';r.style.marginTop='8px';
    if(!coastRun)r.appendChild(btn('🌊 Anwenden','pri',()=>{coastApplyLand(lon,lat,false);DLG.coast&&DLG.coast.render(DLG.coast.body);}));
    else{r.appendChild(btn('🎲 Andere Variante','',()=>coastApplyLand(lon,lat,true)));r.appendChild(btn('➕ Noch wilder','',()=>{coastApplyLand(lon,lat,false);}));
      r.appendChild(btn('↶ Rückgängig','',()=>{if(undoStack[undoStack.length-1]===coastRun.entry)undo();coastRun=null;DLG.coast&&DLG.coast.render(DLG.coast.body);}));}
    r.appendChild(btn('✓ Fertig',coastRun?'pri':'',()=>closeDlg('coast')));b.appendChild(r);
    b.insertAdjacentHTML('beforeend','<p class="hint" style="margin-top:8px">Regler verändern das letzte Ergebnis direkt. Nur einen Küstenabschnitt ändern? Höhenkarte → Pinsel <b>„Küste“</b> und über die Küste malen.</p>');
  },{w:320,onClose:()=>{coastAt=-1;coastRun=null;req();}});
}

/* ---------- Einem Reich zuordnen ---------- */
function landAssignState(o){const L=landLabels();const id=L.lbl[cellOf(o.lon,o.lat)];if(id<0)return;
  openDialog('Einem Reich zuordnen',b=>{b.innerHTML=`<p class="hint" style="font-size:14px">Das ganze Land von „${esc(landName(o))}“ gehört danach zu diesem Reich.</p>
    <select class="sel" id="lst"><option value="0">— herrenlos —</option>${world.states.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}<option value="new">+ Neues Reich gründen</option></select>`;},
  [{label:'Abbrechen'},{label:'Zuordnen',cls:'pri',run:b=>{const v=b.querySelector('#lst').value;beginEdit();saveVec();let sid=+v;
    if(v==='new'){if(world.states.length>=250){toast('Maximal 250 Reiche');return false;}sid=1;while(world.states.some(x=>x.id===sid))sid++;const base=makeName();world.states.push({id:sid,name:FORMS[Math.floor(Math.random()*FORMS.length)]+' '+base,base,color:hsl2hex(Math.random()*360,55,64)});}
    const lbl=landLabels().lbl;for(let k=0;k<N;k++)if(lbl[k]===id){saveRow((k/W)|0);world.state[k]=sid;}
    commitEdit();afterVecChange();markDirty(0,H-1);const s=world.states.find(x=>x.id===sid);toast(s?landName(o)+' gehört jetzt zu '+s.name:landName(o)+' ist jetzt herrenlos');}}]);}

/* ---------- Übersicht: Kontinente & Inseln, nach Gebieten ---------- */
let landPick=false;
function landsOverview(){
  landPick=true;
  openDlg('lands','Kontinente & Inseln',b=>{
    const L=landLabels(),map=new Map();for(const e of world.lands||[]){const id=L.lbl[cellOf(e.lon,e.lat)];if(id>=0&&!map.has(id))map.set(id,e);}
    const q=((DLG.lands&&DLG.lands.q)||'').toLowerCase();const sel=(DLG.lands&&DLG.lands.sel)||(DLG.lands?DLG.lands.sel=new Set():new Set());
    let rows=L.comps.filter(c=>c.n>=3||map.has(c.id)).map(c=>{const e=map.get(c.id)||null;const o=e||{lon:0,lat:0};const ty=landType(o,c);
      return {c,e,ty,name:e?landName(e):((LAND_GEN[ty]==='r'?'Unbenannter ':LAND_GEN[ty]==='s'?'Unbenanntes ':'Unbenannte ')+ty),rg:e&&e.region||''};});
    const tiny=L.comps.length-rows.length;
    if(q)rows=rows.filter(r=>(r.name+' '+r.rg+' '+r.ty).toLowerCase().includes(q));
    rows.sort((a,b)=>b.c.area-a.c.area);
    const groups=new Map();for(const r of rows.slice(0,400)){if(!groups.has(r.rg))groups.set(r.rg,[]);groups.get(r.rg).push(r);}
    const gk=[...groups.keys()].sort((a,b)=>(a?0:1)-(b?0:1)||a.localeCompare(b,'de'));
    const regs=landRegions();
    let html=`<p class="hint" style="margin:0 0 6px">🖱 Solange dieses Fenster offen ist, wählt ein Klick auf die Karte die ganze Landmasse aus.</p>
      <input type="text" class="cq" placeholder="Filtern nach Name, Art oder Gebiet …" value="${esc(q)}">
      <div class="hint" style="margin:4px 0 6px">${rows.length} Landmassen${tiny?` · ${tiny} Kleinstinseln ausgeblendet`:''}</div>`;
    for(const g of gk){const list=groups.get(g);const ga=list.reduce((s,r)=>s+r.c.area,0);
      html+=`<div class="lgh"><b>${g?'🗺 '+esc(g):'Ohne Gebiet'}</b><span class="hint">${list.length} · ${fmtNum(ga)} km²</span>${g?`<button class="ib" data-rn="${esc(g)}" title="Gebiet umbenennen">✎</button>`:''}</div>
        <table class="tbl">${list.map(r=>{const n=rows.indexOf(r);return `<tr><td><label class="lrow"><input type="checkbox" data-ck="${r.c.id}" ${sel.has(r.c.id)?'checked':''}><span><b>${esc(r.name)}</b> <span class="hint">${esc(r.ty)} · ${fmtNum(r.c.area)} km²</span>${r.e&&r.e.desc?' 📜':''}</span></label></td>
          <td class="acts"><button class="ib" data-z="${n}" title="Zeigen">⌖</button><button class="ib" data-e="${n}" title="Öffnen & bearbeiten">✎</button><button class="ib" data-c="${n}" title="Küste natürlich machen">🌊</button></td></tr>`;}).join('')}</table>`;}
    html+=`<div class="sec" style="margin-top:10px"><h4>Gebiet zuweisen</h4><p class="hint" style="margin:0 0 6px">${sel.size?sel.size+' markiert':'Hake Landmassen an'} – z. B. „Nordlande“, „Südsee-Archipel“, „Alte Welt“.</p>
      <div class="lasg"><input type="text" id="rgin" list="rglist" placeholder="Gebietsname" class="cq" style="margin:0"><button class="btn pri" id="rgok" ${sel.size?'':'disabled'}>Zuweisen</button></div>
      <datalist id="rglist">${regs.map(r=>`<option value="${esc(r)}">`).join('')}</datalist>
      <div class="grid2" style="margin-top:6px"><button class="btn" id="rgall">Alle sichtbaren markieren</button><button class="btn" id="rgnone" ${sel.size?'':'disabled'}>Gebiet entfernen</button></div></div>`;
    b.innerHTML=html;
    const inp=b.querySelector('.cq');inp.oninput=()=>{DLG.lands.q=inp.value;const p=inp.selectionStart;DLG.lands.render(b);const nn=b.querySelector('.cq');nn.focus();nn.setSelectionRange(p,p);};
    const ent=r=>({kind:'land',obj:r.e||Object.assign({id:0,transient:true},landAnchor(r.c.id,L))});
    const go=(r,open)=>{const t=ent(r);focusOn(t.obj.lon,t.obj.lat);if(open)showInfo(t);};
    b.querySelectorAll('[data-z]').forEach(x=>x.onclick=()=>go(rows[+x.dataset.z],false));
    b.querySelectorAll('[data-e]').forEach(x=>x.onclick=()=>go(rows[+x.dataset.e],true));
    b.querySelectorAll('[data-c]').forEach(x=>x.onclick=()=>{const t=ent(rows[+x.dataset.c]);focusOn(t.obj.lon,t.obj.lat);coastDialog(t.obj);});
    b.querySelectorAll('[data-ck]').forEach(x=>x.onchange=()=>{const id=+x.dataset.ck;x.checked?sel.add(id):sel.delete(id);DLG.lands.render(b);});
    b.querySelectorAll('[data-rn]').forEach(x=>x.onclick=()=>regionRename(x.dataset.rn));
    const assign=val=>{const L2=landLabels();beginEdit();saveVec();for(const id of sel){const c=L2.comps[id];if(!c)continue;const e=landEntryOf(id,L2)||landEnsure(Object.assign({transient:true},landAnchor(id,L2)));if(val)e.region=val;else delete e.region;}
      commitEdit();sel.clear();afterVecChange();refreshDlgs();toast(val?'Gebiet „'+val+'“ zugewiesen':'Gebiet entfernt');};
    b.querySelector('#rgok').onclick=()=>{const v=b.querySelector('#rgin').value.trim();if(!v){toast('Bitte einen Gebietsnamen eingeben');return;}assign(v);};
    b.querySelector('#rgin').onkeydown=e=>{if(e.key==='Enter')b.querySelector('#rgok').click();};
    b.querySelector('#rgnone').onclick=()=>assign('');
    b.querySelector('#rgall').onclick=()=>{for(const r of rows.slice(0,400))sel.add(r.c.id);DLG.lands.render(b);};
  },{w:410,onClose:()=>{landPick=false;}});
}
function regionRename(old){openDialog('Gebiet umbenennen',b=>{b.innerHTML=`<div class="field"><label>Neuer Name für „${esc(old)}“</label><input type="text" id="rgnn" value="${esc(old)}"></div>`;},
  [{label:'Abbrechen'},{label:'Umbenennen',cls:'pri',run:b=>{const v=b.querySelector('#rgnn').value.trim();beginEdit();saveVec();for(const e of world.lands||[])if(e.region===old){if(v)e.region=v;else delete e.region;}commitEdit();afterVecChange();refreshDlgs();}}]);}
function regionShow(rg){landsOverview();if(DLG.lands){DLG.lands.q=rg;DLG.lands.render(DLG.lands.body);}}

/* =========================================================
   Bearbeitungsmodus: Geometrie direkt aus der Info-Karte ändern
   ========================================================= */
let editMode=null; // {kind,obj,sub:'add'|'del'|'move'|'line'}
function startEdit(kind,obj,sub){
  editMode={kind,obj,sub};selObj=obj;
  if(kind==='state')settings.size=Math.min(settings.size,8);
  renderEditBar();req();
}
function stopEdit(){editMode=null;$('#editbar').classList.remove('on');req();if(infoT&&!infoEdit)renderInfo();}
function renderEditBar(){
  const el=$('#editbar');if(!editMode){el.classList.remove('on');return;}
  const m=editMode,o=m.obj;let html='';
  const nm=esc(m.kind==='state'?o.name:m.kind==='lake'?(o.name||'See'):m.kind==='line'?(o.name||(o.type==='river'?'Fluss':'Straße')):m.kind==='label'?o.text:(o.name||'Ort'));
  if(m.kind==='state'||m.kind==='lake'){
    const what=m.kind==='state'?['Gebiet hinzufügen','Gebiet entfernen']:['Vergrößern','Verkleinern'];
    html=`<div class="eb-t"><b>${nm}</b> · ${m.kind==='state'?'Grenzen malen':'Seegröße ändern'}</div>
      <div class="eb-r"><div class="seg sm"><button data-eb="add" class="${m.sub==='add'?'on':''}">＋ ${what[0]}</button><button data-eb="del" class="${m.sub==='del'?'on':''}">－ ${what[1]}</button></div>
      <label class="eb-sl">Pinsel <input type="range" min="0.3" max="15" step="0.1" value="${settings.size}" id="ebsz"></label><button class="btn pri" data-eb="done">Fertig</button></div>`;
  }else if(m.kind==='line'){
    html=`<div class="eb-t"><b>${nm}</b> · Verlauf bearbeiten</div>
      <div class="eb-h">Punkte ziehen · über den Lauf zeichnen ersetzt den Abschnitt · am Ende weiterzeichnen verlängert</div>
      <div class="eb-r"><button class="btn" data-eb="rev" title="Richtung umkehren (Quelle ↔ Mündung)">⇄ Richtung</button><button class="btn" data-eb="smooth">〰 Glätten</button><button class="btn pri" data-eb="done">Fertig</button></div>`;
  }else{
    html=`<div class="eb-t"><b>${nm}</b> · Tippe oder ziehe auf die neue Position</div><div class="eb-r"><button class="btn pri" data-eb="done">Fertig</button></div>`;
  }
  el.innerHTML=html;el.classList.add('on');
  el.querySelectorAll('[data-eb]').forEach(b=>b.onclick=()=>{const a=b.dataset.eb;
    if(a==='done')stopEdit();else if(a==='add'||a==='del'){editMode.sub=a;renderEditBar();}
    else if(a==='rev'){beginEdit();saveVec();const L=editMode.obj,pts=[],ws=L.ws?[]:null;for(let i=L.pts.length-2;i>=0;i-=2)pts.push(L.pts[i],L.pts[i+1]);if(ws)for(let i=L.ws.length-1;i>=0;i--)ws.push(L.ws[i]);L.pts=pts;if(ws)L.ws=ws;L.auto=false;commitEdit();ovDirty=true;req();}
    else if(a==='smooth'){beginEdit();saveVec();const L=editMode.obj;const r=lineSmooth(L);L.pts=r.pts;if(L.ws)L.ws=r.ws;L.auto=false;commitEdit();ovDirty=true;req();}});
  const sz=el.querySelector('#ebsz');if(sz)sz.oninput=()=>{settings.size=+sz.value;req();};
}
function lineSmooth(L){const n=L.pts.length/2,p=L.pts.slice(),w=L.ws?L.ws.slice():null;
  for(let it=0;it<2;it++)for(let i=1;i<n-1;i++){p[2*i]=(p[2*i-2]+2*p[2*i]+p[2*i+2])/4;p[2*i+1]=(p[2*i-1]+2*p[2*i+1]+p[2*i+3])/4;}return {pts:p,ws:w};}
// Bildschirmpunkte einer Linie (eine zusammenhängende Kopie)
function lineScreen(L){const p=L.pts,n=p.length/2,out=new Array(n);
  if(mode==='2d'){const s=cam.s,ox=vw/2-cam.x*s,oy=vh/2-cam.y*s;const mid=(p[2*Math.floor(n/2)]+180)/360*W;const k=Math.round((cam.x-mid)/W);
    for(let i=0;i<n;i++)out[i]=[ox+((p[2*i]+180)/360*W+k*W)*s,oy+(90-p[2*i+1])/180*H*s];}
  else for(let i=0;i<n;i++){const q=projAll(p[2*i],p[2*i+1])[0];out[i]=q?[q[0],q[1]]:null;}
  return out;}
function lineHandles(L,sp){const n=L.pts.length/2,h=[0];let acc=0,prev=sp[0];
  for(let i=1;i<n-1;i++){const q=sp[i];if(q&&prev)acc+=Math.hypot(q[0]-prev[0],q[1]-prev[1]);prev=q;if(acc>=42&&q){h.push(i);acc=0;}}if(n>1)h.push(n-1);return h;}
function drawEditOverlay(){
  if(!editMode)return;const m=editMode;
  if(m.kind==='line'){const L=m.obj;const sp=lineScreen(L);ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    ctx.strokeStyle='rgba(224,169,74,.55)';ctx.lineWidth=6;ctx.beginPath();let pen=false;for(const q of sp){if(!q){pen=false;continue;}pen?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);pen=true;}ctx.stroke();
    const hs=lineHandles(L,sp);for(const i of hs){const q=sp[i];if(!q)continue;const end=i===0||i===sp.length-1;ctx.fillStyle=end?getCss('--acc'):'#fff';ctx.strokeStyle='#1a1408';ctx.lineWidth=2;ctx.beginPath();ctx.arc(q[0],q[1],end?8:6,0,TAU);ctx.fill();ctx.stroke();}
    if(sp[0]){ctx.fillStyle='#1a1408';ctx.font='600 10px Inter';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(L.type==='river'?'Q':'A',sp[0][0],sp[0][1]);}
    ctx.restore();}
  else if(m.kind==='marker'||m.kind==='label'){const q=projAll(m.obj.lon,m.obj.lat)[0];if(q){ctx.save();ctx.strokeStyle=getCss('--acc');ctx.setLineDash([5,4]);ctx.lineWidth=2;ctx.beginPath();ctx.arc(q[0],q[1],18,0,TAU);ctx.stroke();ctx.restore();}}
}
const editBrush=()=>editMode&&(editMode.kind==='state'||editMode.kind==='lake');
function startEditStroke(e,p){
  const m=editMode,ll=screenToLL(p.x,p.y),pr=pressureOf(e);
  if(editBrush()){
    stroke={id:e.pointerId,ptype:e.pointerType,last:null,sx:p.x,sy:p.y,moved:0,edit:true};
    if(m.kind==='state'){stroke.tool='state';stroke.stateVal=m.sub==='add'?m.obj.id:0;stroke.onlyFrom=m.sub==='del'?m.obj.id:null;}
    else stroke.tool=m.sub==='add'?'lakeAdd':'lakeDel';
    beginEdit();if(ll){dab(ll,pr);stroke.last=ll;}req();return;}
  if(m.kind==='marker'||m.kind==='label'){stroke={id:e.pointerId,ptype:e.pointerType,tool:'move',sx:p.x,sy:p.y,moved:0,edit:true};beginEdit();saveVec();if(ll){m.obj.lon=ll.lon*R2D;m.obj.lat=ll.lat*R2D;}req();return;}
  if(m.kind==='line'){const L=m.obj,sp=lineScreen(L),hs=lineHandles(L,sp);let hi=-1,bd=22;
    for(const i of hs){const q=sp[i];if(!q)continue;const d=Math.hypot(q[0]-p.x,q[1]-p.y);if(d<bd){bd=d;hi=i;}}
    beginEdit();saveVec();
    if(hi>=0){const pos=hs.indexOf(hi);stroke={id:e.pointerId,ptype:e.pointerType,tool:'handle',hi,lo:pos>0?hs[pos-1]:0,up:pos<hs.length-1?hs[pos+1]:hs[hs.length-1],orig:L.pts.slice(),ox:L.pts[2*hi],oy:L.pts[2*hi+1],sx:p.x,sy:p.y,moved:0,edit:true};}
    else{if(!ll){cur=null;return;}stroke={id:e.pointerId,ptype:e.pointerType,tool:'redraw',pts:[ll.lon*R2D,ll.lat*R2D],lastXY:p,lineType:L.type,w:L.w,sx:p.x,sy:p.y,moved:0,edit:true};}
    req();}
}
function moveEditStroke(e,p){
  const s=stroke,ll=screenToLL(p.x,p.y);
  if(s.tool==='move'){if(ll){editMode.obj.lon=ll.lon*R2D;editMode.obj.lat=ll.lat*R2D;}return true;}
  if(s.tool==='handle'){if(!ll)return true;const L=editMode.obj;let dx=ll.lon*R2D-s.ox;dx-=360*Math.round(dx/360);const dy=ll.lat*R2D-s.oy;
    for(let i=s.lo;i<=s.up;i++){let w;if(i===s.hi)w=1;else if(i<s.hi)w=(i-s.lo)/Math.max(1,s.hi-s.lo);else w=(s.up-i)/Math.max(1,s.up-s.hi);
      if((i===s.lo&&s.lo!==s.hi&&s.lo!==0)||(i===s.up&&s.up!==s.hi&&s.up!==L.pts.length/2-1))w=0;
      w=w*w*(3-2*w);L.pts[2*i]=s.orig[2*i]+dx*w;L.pts[2*i+1]=clamp(s.orig[2*i+1]+dy*w,-89.9,89.9);}
    ovDirty=true;return true;}
  return false;
}
function endEditStroke(s){
  if(s.tool==='move'){commitEdit();if(infoT)renderInfo();return;}
  if(s.tool==='handle'){commitEdit();ovDirty=true;return;}
  if(s.tool==='redraw'){const L=editMode.obj;if(s.pts.length<4){cur=null;return;}applyRedraw(L,s.pts,s);return;}
  commitEdit();if(infoT&&!infoEdit)renderInfo();
}
function applyRedraw(L,strokePts,s){
  const sp=lineScreen(L),n=sp.length;const st=chaikin(strokePts);const m=st.length/2;
  const sxy=[s.sx,s.sy],exy=[s.lastXY.x,s.lastXY.y];
  const near=q=>{let bi=-1,bd=30;for(let i=0;i<n;i++){const a=sp[i];if(!a)continue;const d=Math.hypot(a[0]-q[0],a[1]-q[1]);if(d<bd){bd=d;bi=i;}}return bi;};
  const ia=near(sxy),ib=near(exy);
  const P=[];for(let i=0;i<n;i++)P.push({lon:L.pts[2*i],lat:L.pts[2*i+1],w:L.ws?L.ws[i]:null});
  let S=[];for(let i=0;i<m;i++)S.push({lon:st[2*i],lat:st[2*i+1],w:null});
  const fit=(arr,ref,last)=>{const q0=last?arr[arr.length-1]:arr[0];const sh=360*Math.round((q0.lon-ref.lon)/360);for(const q of arr)q.lon-=sh;return arr;};
  const fillW=(arr,a,b)=>{arr.forEach((q,i)=>{q.w=a==null?null:a+(b-a)*(i+1)/(arr.length+1);});return arr;};
  let R=null;
  if(ia>=0&&ib>=0&&ia!==ib){let a=ia,b=ib;if(a>b){S.reverse();[a,b]=[b,a];}fit(S,P[a],false);fillW(S,P[a].w,P[b].w);R=P.slice(0,a+1).concat(S,P.slice(b));}
  else if(ia>=0){if(ia>=n/2){fit(S,P[ia],false);fillW(S,P[ia].w,P[ia].w);R=P.slice(0,ia+1).concat(S);}else{S.reverse();fit(S,P[ia],true);fillW(S,P[ia].w,P[ia].w);R=S.concat(P.slice(ia));}}
  else if(ib>=0){if(ib<n/2){fit(S,P[ib],true);fillW(S,P[ib].w,P[ib].w);R=S.concat(P.slice(ib));}else{S.reverse();fit(S,P[ib],false);fillW(S,P[ib].w,P[ib].w);R=P.slice(0,ib+1).concat(S);}}
  if(!R){cur=null;toast('Zeichne über oder an den Lauf, um ihn zu ändern.');return;}
  L.pts=[];for(const q of R)L.pts.push(q.lon,q.lat);if(L.ws)L.ws=R.map(q=>q.w==null?L.w:q.w);L.auto=false;
  commitEdit();ovDirty=true;req();
}
function geoEditButton(t){
  if(t.kind==='state')return '<button class="btn" data-a="geo">🖌 Grenzen malen</button>';
  if(t.kind==='lake')return '<button class="btn" data-a="geo">🖌 Größe ändern</button>';
  if(t.kind==='line')return '<button class="btn" data-a="geo">〰 Verlauf bearbeiten</button>';
  if(t.kind==='marker'||t.kind==='label')return '<button class="btn" data-a="geo">✥ Verschieben</button>';
  return '';}
function geoEdit(t){
  if(t.kind==='lake'&&t.obj.transient){delete t.obj.transient;t.obj.id=nid();world.lakes.push(t.obj);}
  startEdit(t.kind,t.obj,t.kind==='state'||t.kind==='lake'?'add':t.kind==='line'?'line':'move');
  if(innerWidth<640)togglePane(false);
}

