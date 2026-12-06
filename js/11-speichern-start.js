'use strict';
/* =========================================================
   Statuszeile
   ========================================================= */
function updStatus(p){
  const ll=p?screenToLL(p.x,p.y):null;const el=$('#status');
  if(!ll){const tn=tool==='view'?(mode==='relief'?'Ziehen verschiebt · Rad zoomt · Rechtsklick-Ziehen oder Alt+Rad dreht · Shift+Rad kippt · Doppelklick fliegt hin':'Ziehen verschiebt · Klick auf Elemente öffnet den Editor · Tab = Menü'):(ADD_TOOLS[tool]||(HM_TOOLS.find(t=>t[0]===tool)||[0,tool==='biome'?'Biom zuweisen':'Malen'])[1]);el.textContent=tn+' · '+(mode==='2d'?'2D-Karte':mode==='globe'?'Globus':'2,5D-Relief');return;}
  let lo=ll.lon*R2D;lo=((lo+180)%360+360)%360-180;const la=ll.lat*R2D;const k=heightAtLL(ll),j=(k/W)|0,h=world.height[k];
  let s=`${Math.abs(la).toFixed(1)}°${la>=0?'N':'S'} ${Math.abs(lo).toFixed(1)}°${lo>=0?'O':'W'}`;
  if(h>world.sea){const b=world.biome[k]||autoBiome(h,world.moist[k],j);s+=` · ${Math.round((h-world.sea)/(1-world.sea)*6000)} m · ${BIOMES[b].n}`;const st=world.states.find(x=>x.id===world.state[k]);if(st)s+=' · '+st.name;}
  else s+=` · Ozean ${Math.round((world.sea-h)*6000)} m tief`;
  if(tectOn()){const P=plateAt(ll);if(P){const B=tectBound(),t=B.btype[tgCell(lo,la)];s=`${P.cont?'⛰':'🌊'} ${P.name} · ${P.heading}° ${COMPASS[Math.round(P.heading/45)%8]} · ${cmYr(P.speed)}`+(t===1?' · Kollisionszone':t===2?' · Spreizungszone':t===3?' · Transformstörung':'')+' · '+s;}}
  el.textContent=s;
}

/* =========================================================
   Speichern, Laden, Export
   ========================================================= */
function packWorld(){
  const meta={format:'weltenbauer',v:2,driftAge:world.driftAge||0,climate:world.climate,lakes:world.lakes,lands:world.lands||[],tect:world.tect?{plates:world.tect.plates,grid:b64(world.tect.grid)}:null,W,H,name:world.name,seed:world.seed,states:world.states,lines:world.lines,markers:world.markers,labels:world.labels,sea:world.sea,temp:world.temp,wet:world.wet,nextId:world.nextId,cloudId:world.cloudId,cloudAsset:world.cloudAsset,settings:{style:settings.style,relief:settings.relief}};
  const js=new TextEncoder().encode(JSON.stringify(meta));const out=new Uint8Array(8+js.length+N*7);const dv=new DataView(out.buffer);
  out.set([87,66,48,49],0);dv.setUint32(4,js.length,true);out.set(js,8);let o=8+js.length;
  const h16=new Int16Array(N);for(let k=0;k<N;k++)h16[k]=Math.round(clamp(world.height[k],-1,1)*32767);
  out.set(new Uint8Array(h16.buffer),o);o+=N*2;out.set(world.moist,o);o+=N;out.set(new Uint8Array(world.detail.buffer),o);o+=N;out.set(world.biome,o);o+=N;out.set(world.state,o);o+=N;out.set(world.lake,o);
  return out;
}
function unpackWorld(buf){
  if(buf[0]!==87||buf[1]!==66)throw new Error('Keine Weltenbauer-Datei');const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);
  const jl=dv.getUint32(4,true);const meta=JSON.parse(new TextDecoder().decode(buf.subarray(8,8+jl)));if(meta.W!==W||meta.H!==H)throw new Error('Unpassende Auflösung');
  let o=8+jl;const w=emptyWorld(meta.name,meta.seed);const h16=new Int16Array(buf.slice(o,o+N*2).buffer);for(let k=0;k<N;k++)w.height[k]=h16[k]/32767;o+=N*2;
  w.moist.set(buf.subarray(o,o+N));o+=N;new Uint8Array(w.detail.buffer).set(buf.subarray(o,o+N));o+=N;w.biome.set(buf.subarray(o,o+N));o+=N;w.state.set(buf.subarray(o,o+N));o+=N;
  if(meta.v>=2&&buf.length>=o+N)w.lake.set(buf.subarray(o,o+N));
  if(meta.tect&&meta.tect.grid){try{const g=unb64(meta.tect.grid);if(g.length===TG_N)w.tect={plates:meta.tect.plates,grid:g};}catch(e){}}w.climate=meta.climate||'noise';
  for(const k of ['driftAge','states','lines','markers','labels','lakes','lands','sea','temp','wet','nextId','cloudId','cloudAsset'])if(meta[k]!==undefined)w[k]=meta[k];
  if(meta.settings){settings.style=meta.settings.style||settings.style;settings.relief=meta.settings.relief??settings.relief;}
  return w;
}
async function gz(u8){if(typeof CompressionStream==='undefined')return null;const s=new Blob([u8]).stream().pipeThrough(new CompressionStream('gzip'));return new Uint8Array(await new Response(s).arrayBuffer());}
async function gunzip(u8){const s=new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));return new Uint8Array(await new Response(s).arrayBuffer());}
function b64(u8){let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s);}
function unb64(s){const b=atob(s);const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}
async function worldToText(){const raw=packWorld();const z=await gz(raw);return JSON.stringify({format:'weltenbauer-datei',v:1,name:world.name,gz:!!z,data:b64(z||raw)});}
async function textToWorld(t){const j=JSON.parse(t);if(j.format!=='weltenbauer-datei')throw new Error('Unbekanntes Format');let u=unb64(j.data);if(j.gz)u=await gunzip(u);return unpackWorld(u);}
function setWorld(w){if(!w.lands)w.lands=[];if(editMode)stopEdit();closeInfo();if(DLG.tect)closeDlg('tect');if(DLG.grid)closeDlg('grid');grid.built='';grid._lf=null;world=w;tectVer++;undoStack=[];redoStack=[];updUndo();fullRefresh();resetView();}

// IndexedDB – lokale Zwischenspeicherung in diesem Browser
function idb(){return new Promise((res,rej)=>{try{const r=indexedDB.open('weltenbauer',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}catch(e){rej(e);}});}
async function idbSet(k,v){try{const d=await idb();await new Promise((res,rej)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=res;t.onerror=()=>rej(t.error);});return true;}catch(e){return false;}}
async function idbGet(k){try{const d=await idb();return await new Promise((res,rej)=>{const t=d.transaction('kv','readonly');const q=t.objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});}catch(e){return null;}}
let saveTimer=null,dirtySince=false;
function changed(){dirtySince=true;setSaveState('dirty');refreshDlgs();clearTimeout(saveTimer);saveTimer=setTimeout(autosave,2500);}
async function autosave(){if(stroke){saveTimer=setTimeout(autosave,1500);return;}setSaveState('saving');try{const raw=packWorld();const z=await gz(raw);const ok=await idbSet('autosave',{gz:!!z,data:z||raw});dirtySince=false;setSaveState(ok?'saved':'dirty');if(!ok)$('#saved').title='Browser-Speicher nicht verfügbar – sichere über Menü → Datei';}catch(e){setSaveState('dirty');}}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dirtySince)autosave();});

// Plattform-Funktionen (Cloud-Speicher & Downloads)
let CAP={db:null,assets:null,user:null,dl:null,uid:null};
async function initCaps(){
  if(!window.claude||typeof window.claude.use!=='function')return;
  const g=n=>window.claude.use(n).catch(()=>null);
  const [db,assets,user,dl,smp]=await Promise.all([g('db'),g('assets'),g('user'),g('downloads'),g('sample')]);SAMPLE=smp;if(infoT)renderInfo();
  CAP.db=db;CAP.assets=assets;CAP.user=user;CAP.dl=dl;
  if(user){try{CAP.uid=await user.id();}catch(e){}}
  const cloud=!!(db&&assets&&CAP.uid);$('#mCloudSave').disabled=!cloud;$('#mCloudOpen').disabled=!(db&&CAP.uid);
}
function thumb(){const c=document.createElement('canvas');c.width=240;c.height=120;const x=c.getContext('2d');x.drawImage(mapCanvas,0,0,240,120);return c.toDataURL('image/jpeg',0.72);}
async function cloudSave(){
  if(!(CAP.db&&CAP.assets&&CAP.uid)){toast('Cloud-Speicher ist in dieser Ansicht nicht verfügbar – nutze „Welt als Datei sichern“.');return;}
  showBusy('Speichere in der Cloud …',0.3);
  try{
    const txt=await worldToText();showBusy('Lade hoch …',0.6);
    const up=await CAP.assets.upload(new Blob([txt],{type:'application/json'}),{type:'application/json'});
    const col=CAP.db.collection('data/users/'+CAP.uid);const id=world.cloudId||('w'+Date.now().toString(36));
    const old=world.cloudAsset;
    await col.doc(id).set({name:world.name,asset:up.id,updated:Date.now(),thumb:thumb(),size:up.sizeBytes});
    world.cloudId=id;world.cloudAsset=up.id;
    if(old&&old!==up.id){try{await CAP.assets.delete(old);}catch(e){}}
    hideBusy();toast('„'+world.name+'“ in der Cloud gespeichert ☁');changed();
  }catch(e){hideBusy();toast('Speichern fehlgeschlagen: '+(e&&(e.code||e.message)||e));}
}
async function cloudOpen(){
  if(!(CAP.db&&CAP.uid)){toast('Cloud-Speicher ist hier nicht verfügbar.');return;}
  const dlg=openDialog('Meine Welten',b=>{b.innerHTML='<p class="hint">Lade Liste …</p>';},[{label:'Schließen'}]);
  let snap;const timer=setTimeout(()=>{dlg.body.innerHTML='<p class="hint">Der Speicher antwortet gerade nicht. Versuch es gleich nochmal.</p>';},10000);
  try{snap=await CAP.db.collection('data/users/'+CAP.uid).orderBy('updated','desc').limit(100).get();}catch(e){clearTimeout(timer);dlg.body.innerHTML='<p class="hint">Konnte nicht laden: '+esc(e.code||e.message)+'</p>';return;}
  clearTimeout(timer);
  if(snap.empty){dlg.body.innerHTML='<p class="hint">Noch keine Welten in der Cloud. Speichere die aktuelle über das Menü → „In der Cloud speichern“.</p>';return;}
  const list=document.createElement('div');list.className='wlist';dlg.body.innerHTML='';dlg.body.appendChild(list);
  for(const d of snap.docs){const v=d.data();const it=document.createElement('div');it.className='witem';
    it.innerHTML=`<img alt="" src="${esc(typeof v.thumb==='string'&&v.thumb.startsWith('data:image/')?v.thumb:'')}"><div class="info"><b>${esc(v.name||'Unbenannt')}</b><small>${new Date(v.updated||0).toLocaleString('de-DE')}</small></div><button class="btn pri">Öffnen</button><button class="btn dan" title="Löschen">🗑</button>`;
    const [bo,bdel]=it.querySelectorAll('button');
    bo.onclick=async()=>{dlg.close();showBusy('Lade Welt …',0.4);try{const r=await fetch('/_blob/'+v.asset);if(!r.ok)throw new Error('Datei fehlt ('+r.status+')');const w=await textToWorld(await r.text());w.cloudId=d.id;w.cloudAsset=v.asset;hideBusy();setWorld(w);changed();toast('„'+w.name+'“ geladen');}catch(e){hideBusy();toast('Laden fehlgeschlagen: '+(e.message||e));}};
    bdel.onclick=()=>confirmDialog('Welt löschen?','„'+(v.name||'Unbenannt')+'“ wird endgültig aus der Cloud gelöscht.','Löschen',async()=>{try{await CAP.db.collection('data/users/'+CAP.uid).doc(d.id).delete();if(CAP.assets&&v.asset){try{await CAP.assets.delete(v.asset);}catch(e){}}it.remove();if(world.cloudId===d.id){world.cloudId=null;world.cloudAsset=null;}}catch(e){toast('Löschen fehlgeschlagen');}});
    list.appendChild(it);}
}
async function offerDownload(filename,data){
  if(!CAP.dl){toast('Downloads sind in dieser Ansicht nicht verfügbar.');return;}
  try{await CAP.dl.save({filename,data});}catch(e){if(e&&e.code==='declined')return;toast('Download nicht möglich: '+(e&&(e.code||e.message)||e));}
}
const safeName=()=>(world.name||'welt').replace(/[^\wäöüÄÖÜß\- ]+/g,'').trim().replace(/\s+/g,'_')||'welt';
async function exportFile(){showBusy('Packe Welt …',0.5);const t=await worldToText();hideBusy();offerDownload(safeName()+'.weltenbauer.json',new Blob([t],{type:'application/json'}));}
async function exportPng(){
  showBusy('Rendere Karte …',0.5);await tick();
  const sc=2,c=document.createElement('canvas');c.width=W*sc;c.height=H*sc;const x=c.getContext('2d');
  const proj=(lo,la)=>{let mx=(lo+180)/360*W;mx=((mx%W)+W)%W;return [[mx*sc,(90-la)/180*H*sc,1]];};
  draw2D(x,W*sc,H*sc,{x:W/2,y:H/2,s:sc},{proj});
  const blob=await new Promise(r=>c.toBlob(r,'image/png'));hideBusy();offerDownload(safeName()+'_karte.png',blob);
}
async function exportView(){
  const c=document.createElement('canvas');c.width=c2d.width;c.height=c2d.height;const x=c.getContext('2d');
  if(mode==='globe'&&gl){drawGlobe();x.drawImage(glc,0,0);}
  if(mode==='relief'&&rgl){drawRelief();x.drawImage(rlc,0,0);}
  const h=hover;hover=null;frame();hover=h;x.drawImage(c2d,0,0);
  const blob=await new Promise(r=>c.toBlob(r,'image/png'));offerDownload(safeName()+(mode==='globe'?'_globus':'_ansicht')+'.png',blob);
}

/* =========================================================
   UI-Verdrahtung
   ========================================================= */
let toastT=null;function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),3200);}
function viewCenterLL(){
  if(mode==='2d')return {lon:(cam.x/W)*TAU-PI,lat:(0.5-cam.y/H)*PI};
  if(mode==='relief')return {lon:(rel.tx/W)*TAU-PI,lat:(0.5-rel.ty/H)*PI};
  const M=globeM();return {lat:Math.asin(clamp(M[2][1],-1,1)),lon:Math.atan2(M[2][0],M[2][2])};}
function viewSpanCells(){return mode==='2d'?vh/cam.s:mode==='relief'?rel.dist*1.15:H*0.75/globe.zoom;}
function setMode(m){
  if(m===mode)return;
  const c=viewCenterLL(),span=viewSpanCells();
  if(m==='globe'){globe.yaw=-c.lon;globe.pitch=clamp(c.lat,-1.5,1.5);globe.zoom=clamp(H*0.75/span,0.5,14);texFull=true;}
  else if(m==='relief'){rel.tx=(c.lon+PI)/TAU*W;rel.ty=(PI/2-c.lat)/PI*H;rel.dist=clamp(span/1.15,12,700);rTexFull=true;mesh.dirty=true;}
  else{cam.x=(c.lon+PI)/TAU*W;cam.y=(PI/2-c.lat)/PI*H;cam.s=vh/span;clampCam();}
  mode=m;glc.style.display=m==='globe'?'block':'none';rlc.style.display=m==='relief'?'block':'none';
  $('#relctl').classList.toggle('on',m==='relief');if(m==='relief'&&!window._relHint){window._relHint=1;toast('2,5D: Ziehen verschiebt · 2 Finger drehen & zoomen · 2 Finger hoch/runter kippen · Rechtsklick-Ziehen dreht & kippt');}
  document.querySelectorAll('#viewseg button').forEach(b=>b.classList.toggle('on',b.dataset.v===m));
  selObj=null;updStatus(null);req();
}
document.querySelectorAll('#viewseg button').forEach(b=>b.onclick=()=>setMode(b.dataset.v));
$('#bCodex').onclick=()=>{if(infoT&&infoT.kind==='codex')closeInfo();else showInfo({kind:'codex'});};
$('#bUndo').onclick=undo;$('#bRedo').onclick=redo;$('#bNew').onclick=newWorldDialog;
$('#bPane').onclick=()=>togglePane();
$('#search input').oninput=e=>renderSearch(e.target.value);
buildQbar();$('#bHelp').onclick=helpDialog;$('#paneX').onclick=()=>togglePane(false);
document.querySelectorAll('#pane [data-tab]').forEach(b=>b.onclick=()=>{paneTab=b.dataset.tab;renderSide();});
makeDraggable($('#pane'),'.dh');makeDraggable($('#info'),'.ihead');
const closeMenu=()=>$('#menu').classList.remove('open');
$('#bMenu').onclick=e=>{e.stopPropagation();const m=$('#menu');m.classList.toggle('open');const r=e.target.getBoundingClientRect();m.style.left=r.left+'px';m.style.top='auto';m.style.bottom=(innerHeight-r.top+6)+'px';m.style.zIndex=++zTop;};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#menu')&&!e.target.closest('#bMenu'))closeMenu();});
const mb=(id,fn)=>{$(id).onclick=()=>{closeMenu();fn();};};
mb('#mNew',newWorldDialog);mb('#mCloudSave',cloudSave);mb('#mCloudOpen',cloudOpen);mb('#mExport',exportFile);mb('#mImport',()=>$('#fileIn').click());mb('#mPng',exportPng);mb('#mPngView',exportView);mb('#mHelp',helpDialog);
$('#fileIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;showBusy('Öffne Datei …',0.5);try{const w=await textToWorld(await f.text());w.cloudId=null;w.cloudAsset=null;hideBusy();setWorld(w);changed();toast('„'+w.name+'“ geöffnet');}catch(err){hideBusy();toast('Datei konnte nicht gelesen werden: '+err.message);}};
$('#wname').oninput=e=>{world.name=e.target.value;changed();};
// 2,5D-Knöpfe: gedrückt halten = weiter drehen/kippen
document.querySelectorAll('#relctl [data-r]').forEach(b=>{let iv=null;const act=()=>{relAnimStop();const r=b.dataset.r;if(r==='rl')rel.yaw-=0.045;if(r==='rr')rel.yaw+=0.045;if(r==='tu')rel.pitch=clamp(rel.pitch-0.03,0.22,1.55);if(r==='td')rel.pitch=clamp(rel.pitch+0.03,0.22,1.55);req();};
  b.addEventListener('pointerdown',e=>{e.preventDefault();act();clearInterval(iv);iv=setInterval(act,30);});['pointerup','pointerleave','pointercancel'].forEach(t=>b.addEventListener(t,()=>clearInterval(iv)));});
{let lastTap=0;$('#rcomp').onclick=()=>{const n=performance.now();if(n-lastTap<350)animRel({yaw:0,pitch:1.5},500);else animRel({yaw:0},450);lastTap=n;};}
const resetZoom=()=>{if(mode==='globe'){globe.zoom=1;req();}else if(mode==='relief'){animRel({dist:260,pitch:0.9,yaw:0},500);}else resetView();};
$('#zin').onclick=()=>zoomAt(vw/2,vh/2,1.35);$('#zout').onclick=()=>zoomAt(vw/2,vh/2,1/1.35);$('#zfit').onclick=resetZoom;
function escAll(){if(editMode){stopEdit();return true;}let any=false;if(tool!=='view'){setTool('view');any=true;}for(const id of Object.keys(DLG)){closeDlg(id);any=true;}if(infoT){closeInfo();any=true;}const m=document.querySelector('.modal-bd');if(m){m.remove();any=true;}return any;}
window.addEventListener('keydown',e=>{
  if(e.key==='Shift')shiftDown=true;
  if(e.target.closest('#search')){if(e.key==='Escape'){closeSearch();return;}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();srIdx=clamp(srIdx+(e.key==='ArrowDown'?1:-1),0,Math.max(0,srRes.length-1));document.querySelectorAll('#srlist .sr').forEach((b,i)=>{b.classList.toggle('on',i===srIdx);if(i===srIdx)b.scrollIntoView({block:'nearest'});});}if(e.key==='Enter'){e.preventDefault();pickSearch(srIdx);}return;}
  if(e.target.closest('input,textarea,select'))return;
  if(document.querySelector('.modal-bd')){if(e.key==='Escape')document.querySelector('.modal-bd').remove();return;}
  const mod=e.metaKey||e.ctrlKey,k=e.key.toLowerCase(),painting=isBrush(tool)||editBrush();
  if(e.key==='Escape'){hideCtx();closeSearch();escAll();return;}
  if(e.key==='/'||((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k')){e.preventDefault();openSearch();return;}
  if(e.key==='Tab'){e.preventDefault();togglePane();return;}
  if(mod&&k==='z'){e.preventDefault();e.shiftKey?redo():undo();return;}
  if(mod&&k==='y'){e.preventDefault();redo();return;}
  if(mod)return;
  if(e.key==='F2'){e.preventDefault();newWorldDialog();return;}
  if(e.code==='Space'){spaceDown=true;e.preventDefault();return;}
  if((e.key==='Delete'||e.key==='Backspace')&&infoT&&infoT.obj&&infoT.kind!=='loc'){e.preventDefault();deleteEntity(infoT);return;}
  if(e.key==='+'||e.key==='='){if(painting){settings.size=Math.min(30,settings.size*1.2);refreshDlgs();renderEditBar();}else zoomAt(vw/2,vh/2,1.3);req();return;}
  if(e.key==='-'||e.key==='_'){if(painting){settings.size=Math.max(0.3,settings.size/1.2);refreshDlgs();renderEditBar();}else zoomAt(vw/2,vh/2,1/1.3);req();return;}
  if(e.key==='0'){resetZoom();return;}
  if(mode==='relief'){if(k==='q'){animRel({yaw:rel.yaw-PI/12},250);return;}if(k==='e'){animRel({yaw:rel.yaw+PI/12},250);return;}if(e.key==='PageUp'){animRel({pitch:clamp(rel.pitch-0.15,0.22,1.55)},250);return;}if(e.key==='PageDown'){animRel({pitch:clamp(rel.pitch+0.15,0.22,1.55)},250);return;}}
  const arrows={ArrowLeft:[80,0],ArrowRight:[-80,0],ArrowUp:[0,80],ArrowDown:[0,-80]};if(arrows[e.key]){e.preventDefault();panBy(...arrows[e.key]);return;}
  if(e.shiftKey){
    const ed={r:gridEditor,k:tectEditor,h:hmEditor,b:biomeEditor,s:statesEditor,t:burgsOverview,v:()=>linesOverview('river'),u:()=>linesOverview('road'),l:labelsOverview,m:landsOverview,o:()=>showInfo({kind:'codex'})};
    const ad={'!':'marker','1':'marker','"':'text','2':'text','§':'river','3':'river','$':'road','4':'road','%':'note','5':'note'};
    if(ed[k]){e.preventDefault();ed[k]();return;}const ak=ad[e.key]||ad[e.code.replace('Digit','')];if(ak){e.preventDefault();startAdd(ak);return;}return;}
  const lay={f:'relief',s:'states',v:'rivers',u:'roads',i:'markers',l:'labels',g:'grid',j:'light'};
  if(lay[k]){setLayer(lay[k],!layers[lay[k]]);toast((layers[lay[k]]?'Ebene an: ':'Ebene aus: ')+{relief:'Relief',states:'Reiche',rivers:'Flüsse',roads:'Straßen',markers:'Orte',labels:'Beschriftungen',grid:'Gradnetz',light:'Beleuchtung'}[lay[k]]);return;}
  if(k==='h'){settings.style=settings.style==='hoehen'?'natur':'hoehen';markDirty(0,H-1);ovDirty=true;renderSide();return;}
  if(k==='p'){settings.style=settings.style==='politisch'?'natur':'politisch';markDirty(0,H-1);ovDirty=true;renderSide();return;}
});
window.addEventListener('keyup',e=>{if(e.code==='Space')spaceDown=false;if(e.key==='Shift')shiftDown=false;});
function helpDialog(){
  openDialog('Kurzanleitung',b=>{b.innerHTML=`<ul class="help">
  <li><b>☰ Menü</b> (oder <kbd>Tab</kbd>): Reiter <i>Ebenen · Stil · Optionen · Werkzeuge · Über</i>.</li>
  <li><b>Ziehen</b> verschiebt, <b>Mausrad/zwei Finger</b> zoomen, <b>Doppelklick</b> zoomt hinein.</li>
  <li><b>Schnellleiste links</b>: Höhenkarte, Biome, Reiche, Orte, Flüsse, Straßen, Hinzufügen, Notizen, Suche (<kbd>/</kbd>).</li>
  <li><b>Rechtsklick / langes Drücken</b> auf die Karte: Kontextmenü mit Ortsinfo und „hier hinzufügen“.</li>
  <li><b>Klick auf ein Element</b> (Ort, Fluss, Straße, Beschriftung, See, Reich) öffnet seinen Editor: lesen, schreiben (✨ KI), Lage/Verlauf/Grenzen ändern, löschen.</li>
  <li><b>Werkzeuge</b>: Höhenkarte (<kbd>⇧H</kbd>), Biome (<kbd>⇧B</kbd>), Reiche (<kbd>⇧S</kbd>), Übersichten für Orte, Flüsse, Straßen, Beschriftungen, Seen, sowie Hinzufügen (<kbd>⇧1</kbd>–<kbd>⇧5</kbd>).</li>
  <li><b>Apple Pencil</b> malt in Editoren mit Druckstärke; Finger bewegen dann nur die Ansicht.</li>
  <li><kbd>Esc</kbd> schließt alles · <kbd>Entf</kbd> löscht das gewählte Element · <kbd>⌘Z</kbd> rückgängig · alle Kürzel unter Menü → Über.</li>
  <li>Die Welt wird automatisch im Browser zwischengespeichert; dauerhaft sicherst du sie über Menü → <b>Datei</b>.</li></ul>`;},[{label:'Los geht’s',cls:'pri'}]);
}

/* =========================================================
   Start
   ========================================================= */
renderTools();initGL();initRelief();
if(innerWidth>900)togglePane(true);
new ResizeObserver(resize).observe(stage);resize();
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>req());
initCaps();
(async()=>{
  const saved=await idbGet('autosave');
  if(saved&&saved.data){try{let u=saved.data instanceof Uint8Array?saved.data:new Uint8Array(saved.data);if(saved.gz)u=await gunzip(u);setWorld(unpackWorld(u));updStatus(null);return;}catch(e){console.warn(e);}}
  await generateWorld({name:'Aeloria',seed:Math.floor(Math.random()*1e6),land:0.32,plates:16,layout:'random',mount:1,coast:7,erosion:1,states:true,rivers:true,stateCount:14});
  updStatus(null);
  try{if(!localStorage.getItem('wb_help')){localStorage.setItem('wb_help','1');helpDialog();}}catch(e){helpDialog();}
})();
