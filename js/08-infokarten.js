'use strict';
/* =========================================================
   Info-Karten, Notizen & Lexikon
   ========================================================= */
let infoT=null,infoEdit=false;
const PROP_SUGG={capital:['Einwohner','Herrscher','Bekannt für','Gegründet'],town:['Einwohner','Bürgermeister','Bekannt für','Handel'],village:['Einwohner','Ältester','Handwerk'],
  castle:['Burgherr','Garnison','Erbaut'],port:['Einwohner','Handelsgüter','Flotte'],temple:['Gottheit','Orden','Pilger'],dungeon:['Gefahr','Bewohner','Schatz'],poi:['Besonderheit'],note:['Quelle','Datum'],
  state:['Herrscher','Hauptstadt','Regierungsform','Religion','Sprache','Wappen','Verbündete','Feinde'],lake:['Tiefe','Fischreichtum','Legende','Zuflüsse'],land:['Bewohner','Entdeckt von','Bodenschätze','Klima','Legende'],label:['Art','Klima'],line:['Quelle','Mündung','Schiffbar']};
const PLANET_R=6371;
const typeName=t=>(MARKER_TYPES.find(x=>x[0]===t)||[0,'Ort'])[1];
function cellOf(lon,lat){return heightAtLL({lon:lon*D2R,lat:lat*D2R});}
function stateAtCell(k){return world.height[k]>world.sea?world.states.find(s=>s.id===world.state[k]):null;}
function fmtCoord(lon,lat){lon=((lon+180)%360+360)%360-180;return `${Math.abs(lat).toFixed(1)}°${lat>=0?'N':'S'} ${Math.abs(lon).toFixed(1)}°${lon>=0?'O':'W'}`;}
function fmtNum(n){return Math.round(n).toLocaleString('de-DE');}
function cellArea(j){return (TAU/W)*(PI/H)*cosLat[j]*PLANET_R*PLANET_R;}
function climateAt(k){const j=(k/W)|0,h=world.height[k],e=Math.max(0,(h-world.sea)/(1-world.sea));const T=rowT[j]-e*0.55;const m=world.moist[k]/255+rowM[j];
  const temp=Math.round(-28+T*58);const rain=m<0.2?'sehr trocken':m<0.38?'trocken':m<0.6?'gemäßigt':m<0.8?'feucht':'sehr feucht';return {temp,rain};}
function stateStats(id){let a=0,t=0;for(let j=0;j<H;j++){const c=cellArea(j);for(let i=0;i<W;i++){const k=j*W+i;if(world.height[k]>world.sea){t+=c;if(world.state[k]===id)a+=c;}}}return {a,t};}
function lineLen(L){let d=0;const p=L.pts;for(let i=2;i<p.length;i+=2){const a1=p[i-1]*D2R,a2=p[i+1]*D2R,dl=(p[i]-p[i-2])*D2R;d+=Math.acos(clamp(Math.sin(a1)*Math.sin(a2)+Math.cos(a1)*Math.cos(a2)*Math.cos(dl),-1,1));}return d*PLANET_R;}
function objPos(t){const o=t.obj;if(t.kind==='marker'||t.kind==='label'||t.kind==='lake'||t.kind==='land')return [o.lon,o.lat];
  if(t.kind==='line'){const n=o.pts.length/2,m=Math.floor(n/2);return [o.pts[2*m],o.pts[2*m+1]];}
  if(t.kind==='state'){const cap=world.markers.find(m=>m.type==='capital'&&world.state[cellOf(m.lon,m.lat)]===o.id);if(cap)return [cap.lon,cap.lat];const l=world.labels.find(l=>l.stateId===o.id);if(l)return [l.lon,l.lat];
    let sx=0,sy=0,sz=0;for(let j=0;j<H;j+=2)for(let i=0;i<W;i+=2){if(world.state[j*W+i]!==o.id)continue;sx+=cosLat[j]*sinLon[i];sy+=sinLat[j];sz+=cosLat[j]*cosLon[i];}
    const L=Math.hypot(sx,sy,sz);return L?[Math.atan2(sx,sz)*R2D,Math.asin(sy/L)*R2D]:null;}
  if(t.kind==='loc')return [t.ll.lon*R2D,t.ll.lat*R2D];return null;}
function objName(t){const o=t.obj;if(t.kind==='land')return landName(o);if(t.kind==='lake')return o.name||'Unbenannter See';if(t.kind==='marker')return o.name||typeName(o.type);if(t.kind==='label')return o.text;if(t.kind==='state')return o.name;if(t.kind==='line')return o.name||(o.type==='river'?'Unbenannter Fluss':'Unbenannte Straße');return 'Ort';}
function allEntities(){const a=[];
  for(const s of world.states)a.push({kind:'state',obj:s});
  for(const m of world.markers)a.push({kind:'marker',obj:m});
  for(const l of world.labels)a.push({kind:'label',obj:l});
  for(const L of world.lines)if(L.name||L.desc)a.push({kind:'line',obj:L});
  for(const L of world.lakes||[])a.push({kind:'lake',obj:L});
  for(const L of world.lands||[])a.push({kind:'land',obj:L});return a;}
function findByName(n){n=n.trim().toLowerCase();for(const e of allEntities()){const o=e.obj;const names=[objName(e),o.base].filter(Boolean).map(x=>x.toLowerCase());if(names.includes(n))return e;}return null;}
function renderRich(txt){let h=esc(txt);
  h=h.replace(/\[\[([^\]]+)\]\]/g,(m,n)=>`<a href="#" class="wl" data-wl="${n}">${n}</a>`).replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/\*([^*]+)\*/g,'<i>$1</i>');
  return h.split(/\n{2,}/).map(p=>'<p>'+p.split('\n').map(l=>l.startsWith('- ')?'• '+l.slice(2):l).join('<br>')+'</p>').join('');}
function exists(t){if(t.kind==='loc'||t.kind==='codex')return true;if(t.kind==='lake')return t.obj.transient||world.lakes.includes(t.obj);if(t.kind==='land')return t.obj.transient||(world.lands||[]).includes(t.obj);const arr=t.kind==='state'?world.states:t.kind==='marker'?world.markers:t.kind==='label'?world.labels:world.lines;return arr.includes(t.obj);}
function showInfo(t){infoT=t;infoEdit=!!t.edit;selObj=t.obj||null;renderInfo();req();}
function closeInfo(){infoT=null;infoEdit=false;$('#info').classList.remove('on');selObj=null;req();}
function focusOn(lon,lat){
  if(mode==='2d'){cam.x=(lon+180)/360*W;cam.y=(90-lat)/180*H;cam.s=Math.max(cam.s,minS()*2.4);clampCam();}
  else if(mode==='relief'){animRel({tx:(lon+180)/360*W,ty:(90-lat)/180*H,dist:Math.min(rel.dist,180)},550);}
  else{globe.yaw=-lon*D2R;globe.pitch=clamp(lat*D2R,-1.5,1.5);globe.zoom=Math.max(globe.zoom,1.5);}req();}
function iconHTML(t){const o=t.obj;
  if(t.kind==='land')return `<span class="iic" style="background:#6f8f4e;display:flex;align-items:center;justify-content:center;font-size:18px">🏝</span>`;
  if(t.kind==='lake')return `<span class="iic" style="background:#5c96be;display:flex;align-items:center;justify-content:center;color:#e8f3fa;font-size:18px">≋</span>`;
  if(t.kind==='state')return `<span class="iic" style="background:${o.color}"></span>`;
  if(t.kind==='marker'){const c=document.createElement('canvas');c.width=c.height=44;const x=c.getContext('2d');drawMarkerIcon(x,22,22,o.type,11);return `<img class="iic" src="${c.toDataURL()}">`;}
  if(t.kind==='line')return `<span class="iic" style="background:${o.type==='river'?riverColor():'#6d4a2c'}"></span>`;
  if(t.kind==='label')return `<span class="iic" style="background:${o.color||'#3a2c1e'};font:700 15px Cinzel;color:#f5efe0;display:flex;align-items:center;justify-content:center">A</span>`;
  return `<span class="iic" style="background:#3a4250">⌖</span>`;}
function factsFor(t){const f=[];const o=t.obj;
  if(t.kind==='lake')return {f:lakeFacts(o)};
  if(t.kind==='land')return {f:landFacts(o)};
  if(t.kind==='state'){const st=stateStats(o.id);f.push(['Fläche',fmtNum(st.a)+' km²'],['Anteil Landmasse',(st.t?(st.a/st.t*100).toFixed(1):'0')+' %']);
    const places=world.markers.filter(m=>world.state[cellOf(m.lon,m.lat)]===o.id);const cap=places.find(m=>m.type==='capital');if(cap)f.push(['Hauptstadt',`<a href="#" class="wl" data-mid="${cap.id}">${esc(cap.name)}</a>`]);f.push(['Orte',String(places.length)]);return {f,places};}
  const p=objPos(t);if(!p)return {f};const k=cellOf(p[0],p[1]),h=world.height[k],land=h>world.sea;
  if(t.kind==='marker')f.push(['Art',typeName(o.type)]);
  if(t.kind==='line')f.push(['Art',o.type==='river'?'Fluss':'Straße'],['Länge','≈ '+fmtNum(lineLen(o))+' km']);
  if(t.kind!=='line'){
    const st=stateAtCell(k);f.push(['Reich',st?`<a href="#" class="wl" data-sid="${st.id}">${esc(st.name)}</a>`:(land?'herrenlos':'—')]);
    if(land&&isLk(world.lake[k]))f.push(['Gewässer','See']);
    else if(land){const b=world.biome[k]||autoBiome(h,world.moist[k],(k/W)|0);if(t.kind==='loc'){const lm=landAt(k);if(lm)f.push(['Landmasse',`<a href="#" class="wl" data-land="${k}">${esc(landName(lm))}</a>`]);}f.push(['Landschaft',BIOMES[b].n],['Höhe',fmtNum((h-world.sea)/(1-world.sea)*6000)+' m']);const c=climateAt(k);f.push(['Klima',`${c.temp>0?'+':''}${c.temp} °C · ${c.rain}`]);}
    else f.push(['Wassertiefe',fmtNum((world.sea-h)*6000)+' m']);
    f.push(['Koordinaten',fmtCoord(p[0],p[1])]);}
  return {f};}
function renderInfo(){
  const el=$('#info');if(infoT&&infoT.kind==='land'&&infoT.obj&&!infoT.obj.transient&&!exists(infoT)){const e=(world.lands||[]).find(x=>x.id===infoT.obj.id);if(e){infoT.obj=e;selObj=e;}}
  if(!infoT||!exists(infoT)){closeInfo();return;}
  el.classList.add('on');const t=infoT,o=t.obj;
  if(t.kind==='codex'){renderCodex(el);return;}
  const {f,places}=factsFor(t);const sub=t.kind==='land'?landType(o,landCompOf(o))+(o.region?' · '+o.region:''):t.kind==='lake'?'See':t.kind==='state'?'Reich':t.kind==='marker'?typeName(o.type):t.kind==='label'?'Beschriftung · Region':t.kind==='line'?(o.type==='river'?'Fluss':'Straße'):'Ort auf der Karte';
  const facts=`<div class="ifacts">${f.map(([k,v])=>`<div><span>${esc(k)}</span><b>${v}</b></div>`).join('')}</div>`;
  let html=`<div class="ihead">${iconHTML(t)}<div class="it"><div class="ititle">${esc(objName(t))}</div><div class="isub">${esc(sub)}</div></div><button class="ix" title="Schließen">×</button></div>`;
  if(t.kind==='loc'){
    html+=facts+`<div class="iact"><button class="btn" data-a="note">📜 Notiz anheften</button><button class="btn" data-a="place">📍 Ort gründen</button></div><p class="hint" style="margin-top:10px">Tippe Orte, Reiche, Texte oder Flüsse an, um ihre Geschichte zu lesen oder aufzuschreiben.</p>`;
  }else if(!infoEdit){
    html+=facts;
    html+=`<div class="isec"><h5>Beschreibung</h5>${o.desc?`<div class="idesc">${renderRich(o.desc)}</div>`:'<p class="hint">Noch nichts aufgeschrieben. Tippe auf „Schreiben“, um Geschichte, Bewohner oder Geheimnisse festzuhalten.</p>'+(SAMPLE?'<button class="btn" data-a="aiwrite" style="margin-top:4px">✨ Mit KI schreiben lassen</button>':'')}</div>`;
    if(o.props&&o.props.length)html+=`<div class="isec"><h5>Eigenschaften</h5><div class="ifacts">${o.props.map(([k,v])=>`<div><span>${esc(k)}</span><b>${renderRich(v).replace(/^<p>|<\/p>$/g,'')}</b></div>`).join('')}</div></div>`;
    if(places&&places.length)html+=`<div class="isec"><h5>Orte im Reich</h5><div class="chips">${places.slice(0,40).map(m=>`<button class="chip" data-mid="${m.id}">${esc(m.name||typeName(m.type))}</button>`).join('')}</div></div>`;
    html+=`<div class="iact"><button class="btn pri" data-a="edit">✎ Schreiben</button>${geoEditButton(t)}${t.kind==='land'?'<button class="btn" data-a="coast">🌊 Küste natürlich</button><button class="btn" data-a="assign">⚑ Reich zuordnen</button><button class="btn" data-a="region">🗺 Gebiet</button>':''}<button class="btn" data-a="focus">⌖ Zeigen</button>${t.kind==='lake'||t.kind==='land'?'':'<button class="btn" data-a="more">⚙ Name & Art</button>'}<button class="btn dan" data-a="del" title="Löschen (Entf)">🗑</button></div>`;
    if(editMode&&editMode.obj===o)html+=`<p class="hint" style="margin-top:8px">✏️ Bearbeitung läuft – nutze die Leiste oben auf der Karte, dann „Fertig“.</p>`;
  }else{
    const sug=(PROP_SUGG[t.kind==='marker'?o.type:t.kind]||[]).filter(k=>!(o.props||[]).some(p=>p[0]===k));
    html+=`<div class="field"><label>Name</label><input type="text" id="iname" value="${esc(t.kind==='label'?o.text:(o.name||''))}" placeholder="${t.kind==='land'?esc(landName(Object.assign({},o,{name:''}))):''}"></div>${t.kind==='land'?`<div class="grid2"><div class="field"><label>Art</label><select class="sel" id="ltype"><option value="">automatisch (${esc(landAutoType((landCompOf(o)||{area:0}).area))})</option>${LAND_TYPES.map(x=>`<option ${o.type===x?'selected':''}>${x}</option>`).join('')}</select></div><div class="field"><label>Gebiet</label><input type="text" id="lreg" list="lreglist" value="${esc(o.region||'')}" placeholder="z. B. Nordlande"><datalist id="lreglist">${landRegions().map(r=>`<option value="${esc(r)}">`).join('')}</datalist></div></div>`:''}
      <div class="field"><label>Beschreibung <span class="hint">· **fett**, *kursiv*, [[Name]] verlinkt</span></label><textarea id="idesc" rows="9" placeholder="Geschichte, Bewohner, Legenden, Geheimnisse …">${esc(o.desc||'')}</textarea>${aiBoxHTML()}</div>
      <div class="field"><label>Eigenschaften</label><div id="iprops">${(o.props||[]).map(([k,v])=>propRow(k,v)).join('')}</div>
      <div class="chips" style="margin-top:6px">${sug.map(k=>`<button class="chip" data-sug="${esc(k)}">+ ${esc(k)}</button>`).join('')}<button class="chip" data-sug="">+ Eigene</button></div></div>
      <div class="iact"><button class="btn" data-a="cancel">Abbrechen</button><button class="btn pri" data-a="save">Speichern</button></div>`;
  }
  el.innerHTML=html;
  el.querySelector('.ix').onclick=closeInfo;
  el.querySelectorAll('[data-wl]').forEach(a=>a.onclick=e=>{e.preventDefault();const r=findByName(a.dataset.wl);if(r){const p=objPos(r);if(p)focusOn(p[0],p[1]);showInfo(r);}else toast('„'+a.dataset.wl+'“ gibt es noch nicht auf der Karte.');});
  el.querySelectorAll('[data-sid]').forEach(a=>a.onclick=e=>{e.preventDefault();const s=world.states.find(x=>x.id===+a.dataset.sid);if(s)showInfo({kind:'state',obj:s});});
  el.querySelectorAll('[data-rg]').forEach(a=>a.onclick=e=>{e.preventDefault();regionShow(a.dataset.rg);});
  el.querySelectorAll('[data-land]').forEach(a=>a.onclick=e=>{e.preventDefault();const lm=landAt(+a.dataset.land);if(lm)showInfo({kind:'land',obj:lm});});
  el.querySelectorAll('[data-mid]').forEach(a=>a.onclick=e=>{e.preventDefault();const m=world.markers.find(x=>x.id===+a.dataset.mid);if(m){focusOn(m.lon,m.lat);showInfo({kind:'marker',obj:m});}});
  el.querySelectorAll('[data-sug]').forEach(b=>b.onclick=()=>{el.querySelector('#iprops').insertAdjacentHTML('beforeend',propRow(b.dataset.sug,''));if(b.dataset.sug)b.remove();wireProps();const ins=el.querySelectorAll('#iprops .prow');const last=ins[ins.length-1];(b.dataset.sug?last.querySelector('.pv'):last.querySelector('.pk')).focus();});
  wireProps();wireAI(el);
  el.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>infoAction(b.dataset.a));
}
function propRow(k,v){return `<div class="prow"><input class="pk" type="text" value="${esc(k)}" placeholder="Eigenschaft"><input class="pv" type="text" value="${esc(v)}" placeholder="Wert"><button class="pdel" title="Entfernen">×</button></div>`;}
function wireProps(){document.querySelectorAll('#iprops .pdel').forEach(b=>b.onclick=()=>b.parentElement.remove());}
function infoAction(a){
  const t=infoT,o=t.obj;
  if(a==='edit'){infoEdit=true;renderInfo();const d=$('#idesc');if(d&&!matchMedia('(pointer:coarse)').matches)d.focus();}
  else if(a==='aiwrite'){infoEdit=true;renderInfo();aiRun('write');}
  else if(a==='cancel'){if(aiCtl)aiCtl.abort();infoEdit=false;renderInfo();}
  else if(a==='save'){beginEdit();saveVec();const nm=$('#iname').value.trim();
    if(t.kind==='label'){if(nm)o.text=nm;}else if(t.kind==='state'){if(nm){o.name=nm;o.base=nm.split(' ').pop();}}else o.name=nm;
    if(t.kind==='lake'&&o.transient){delete o.transient;o.id=nid();world.lakes.push(o);}
    if(t.kind==='land'){landEnsure(o);const ty=$('#ltype').value,rg=$('#lreg').value.trim();if(ty)o.type=ty;else delete o.type;if(rg)o.region=rg;else delete o.region;if(!nm)delete o.name;}
    o.desc=$('#idesc').value.replace(/\s+$/,'');o.props=[...document.querySelectorAll('#iprops .prow')].map(r=>[r.querySelector('.pk').value.trim(),r.querySelector('.pv').value.trim()]).filter(([k,v])=>k||v);
    if(!o.props.length)delete o.props;if(!o.desc)delete o.desc;o.auto=false;
    commitEdit();infoEdit=false;renderInfo();ovDirty=true;if(t.kind==='state')renderSide();req();toast('Gespeichert');}
  else if(a==='geo'){geoEdit(t);renderInfo();}
  else if(a==='coast'){coastDialog(o);}
  else if(a==='assign'){landAssignState(o);}
  else if(a==='region'){infoEdit=true;renderInfo();const r=$('#lreg');if(r)r.focus();}
  else if(a==='del'){deleteEntity(t);}
  else if(a==='focus'){const p=objPos(t);if(p)focusOn(p[0],p[1]);}
  else if(a==='more'){if(t.kind==='marker')markerDialog(o);else if(t.kind==='label')labelDialog(o);else if(t.kind==='line')lineDialog(o);else stateDialog(o);}
  else if(a==='note'||a==='place'){beginEdit();saveVec();const m={id:nid(),type:a==='note'?'note':settings.markerType,name:a==='note'?'Notiz':makeName(),lon:t.ll.lon*R2D,lat:t.ll.lat*R2D};world.markers.push(m);commitEdit();showInfo({kind:'marker',obj:m,edit:true});}
}
function renderCodex(el){
  const q=(infoT.q||'').toLowerCase();
  const groups=[['land','Kontinente & Inseln'],['state','Reiche'],['marker','Orte & Notizen'],['label','Regionen & Beschriftungen'],['line','Flüsse & Straßen'],['lake','Seen']];
  const arrOf=k=>k==='land'?(world.lands||[]):k==='state'?world.states:k==='marker'?world.markers:k==='label'?world.labels:k==='lake'?world.lakes:world.lines;
  const ents=allEntities().filter(e=>!q||(objName(e)+' '+(e.obj.desc||'')+' '+(e.obj.props||[]).flat().join(' ')).toLowerCase().includes(q));
  let html=`<div class="ihead"><span class="iic" style="background:var(--acc);color:#1a1408;display:flex;align-items:center;justify-content:center">📖</span><div class="it"><div class="ititle">Lexikon</div><div class="isub">${allEntities().length} Einträge · ${allEntities().filter(e=>e.obj.desc).length} mit Beschreibung</div></div><button class="ix">×</button></div>
  <input type="text" id="cq" class="cq" placeholder="Suchen in Namen & Texten …" value="${esc(infoT.q||'')}">`;
  for(const [k,n] of groups){const g=ents.filter(e=>e.kind===k);if(!g.length)continue;
    g.sort((a,b)=>(b.obj.desc?1:0)-(a.obj.desc?1:0)||objName(a).localeCompare(objName(b),'de'));
    html+=`<div class="isec"><h5>${n} · ${g.length}</h5><div class="clist">${g.slice(0,300).map((e,i)=>`<button class="citem" data-ck="${k}" data-ci="${arrOf(k).indexOf(e.obj)}">${k==='state'?`<i style="background:${e.obj.color}"></i>`:''}<span>${esc(objName(e))}</span>${e.obj.desc?'<em>📜</em>':''}<small>${k==='marker'?typeName(e.obj.type):''}</small></button>`).join('')}</div></div>`;}
  if(!ents.length)html+='<p class="hint">Nichts gefunden.</p>';
  el.innerHTML=html;el.querySelector('.ix').onclick=closeInfo;
  const cq=el.querySelector('#cq');cq.oninput=()=>{infoT.q=cq.value;const pos=cq.selectionStart;renderCodex(el);const n=el.querySelector('#cq');n.focus();n.setSelectionRange(pos,pos);};
  el.querySelectorAll('.citem').forEach(b=>b.onclick=()=>{const k=b.dataset.ck,arr=arrOf(k);const o=arr[+b.dataset.ci];if(!o)return;const t={kind:k,obj:o};const p=objPos(t);if(p)focusOn(p[0],p[1]);showInfo(t);});
}
function tapInfo(x,y,allowLoc){
  if(landPick&&!editMode){const ll=screenToLL(x,y);if(ll){const k=heightAtLL(ll);if(world.height[k]>world.sea){const lm=landAt(k);if(lm){showInfo({kind:'land',obj:lm});return true;}}}}
  const h=hitTest(x,y);if(h){showInfo({kind:h.kind,obj:h.obj});return true;}
  if(allowLoc){const ll=screenToLL(x,y);if(ll){const k=heightAtLL(ll);const st=stateAtCell(k);if(tool==='view'){if(st&&layers.states){showInfo({kind:'state',obj:st});return true;}if(world.height[k]>world.sea){const lm=landAt(k);if(lm){showInfo({kind:'land',obj:lm});return true;}}if(infoT)closeInfo();return false;}showInfo(st&&tool!=='info'?{kind:'state',obj:st}:{kind:'loc',ll});return true;}}
  if(infoT)closeInfo();return false;}

/* =========================================================
   KI-Schreibhilfe für Info-Karten (Claude über die sample-Fähigkeit)
   ========================================================= */
let SAMPLE=null,aiCtl=null,aiLen='mittel';
const AI_LEN={kurz:['Kurz','etwa 60–90 Wörter, 1 Absatz'],mittel:['Mittel','etwa 150–220 Wörter, 2 Absätze'],lang:['Ausführlich','etwa 350–450 Wörter, 3–4 Absätze']};
const strip=h=>String(h).replace(/<[^>]+>/g,'');
function plainFacts(t){const {f,places}=factsFor(t);let s=f.map(([k,v])=>'- '+k+': '+strip(v)).join('\n');
  if(places&&places.length)s+='\n- Orte im Reich: '+places.slice(0,25).map(m=>(m.name||'?')+' ('+typeName(m.type)+')').join(', ');return s;}
function geoDist(a,b){const la1=a[1]*D2R,la2=b[1]*D2R,dl=(a[0]-b[0])*D2R;return Math.acos(clamp(Math.sin(la1)*Math.sin(la2)+Math.cos(la1)*Math.cos(la2)*Math.cos(dl),-1,1))*PLANET_R;}
function neighbourStates(st){const ids=new Map();for(let j=1;j<H-1;j+=2)for(let i=0;i<W;i+=2){const k=j*W+i;if(world.state[k]!==st.id)continue;for(const m of [k+2,k-2,k+2*W,k-2*W]){if(m<0||m>=N)continue;const o=world.state[m];if(o&&o!==st.id)ids.set(o,(ids.get(o)||0)+1);}}
  return [...ids.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([id])=>world.states.find(s=>s.id===id)).filter(Boolean);}
function aiContext(t){
  const p=objPos(t);const lines=[];const rel=new Set([t.obj]);
  if(p){const near=world.markers.filter(m=>m!==t.obj).map(m=>[m,geoDist(p,[m.lon,m.lat])]).sort((a,b)=>a[1]-b[1]).slice(0,7);
    if(near.length)lines.push('Orte in der Nähe: '+near.map(([m,d])=>`${m.name||'?'} (${typeName(m.type)}, ${fmtNum(d)} km)`).join(', '));
    near.forEach(([m])=>rel.add(m));
    const st=t.kind==='state'?t.obj:stateAtCell(cellOf(p[0],p[1]));if(st){rel.add(st);if(t.kind!=='state')lines.push('Liegt im Reich: '+st.name);}}
  if(t.kind==='state'){const nb=neighbourStates(t.obj);if(nb.length){lines.push('Nachbarreiche: '+nb.map(s=>s.name).join(', '));nb.forEach(s=>rel.add(s));}}
  if(t.kind==='line'){const pass=new Set();for(let i=0;i<t.obj.pts.length;i+=8){const s=stateAtCell(cellOf(t.obj.pts[i],t.obj.pts[i+1]));if(s)pass.add(s);}if(pass.size)lines.push('Fließt/verläuft durch: '+[...pass].map(s=>s.name).join(', '));}
  // vorhandenes Weltwissen: verwandte Einträge zuerst
  const lore=allEntities().filter(e=>e.obj!==t.obj&&e.obj.desc);lore.sort((a,b)=>(rel.has(b.obj)?1:0)-(rel.has(a.obj)?1:0));
  const loreTxt=lore.slice(0,14).map(e=>`[${objName(e)}] (${e.kind==='state'?'Reich':e.kind==='lake'?'See':e.kind==='land'?'Landmasse':e.kind==='marker'?typeName(e.obj.type):e.kind==='label'?'Region':'Fluss/Straße'}): ${e.obj.desc.replace(/\s+/g,' ').slice(0,rel.has(e.obj)?500:220)}`).join('\n');
  const names=allEntities().filter(e=>e.obj!==t.obj).map(objName).filter(Boolean).slice(0,120);
  return {near:lines.join('\n'),lore:loreTxt,names};
}
function aiBasePrompt(t,cur){
  const o=t.obj,kind=t.kind==='land'?'eine Landmasse ('+landType(o,landCompOf(o))+')':t.kind==='lake'?'einen See':t.kind==='state'?'ein Reich':t.kind==='marker'?`einen Ort der Art „${typeName(o.type)}“`:t.kind==='label'?'eine Region bzw. ein geografisches Gebiet':(o.type==='river'?'einen Fluss':'eine Straße / einen Handelsweg');
  const ctx=aiContext(t);
  return {kind,ctx,head:`Du schreibst Lexikoneinträge für die Fantasywelt „${world.name}“. Es geht um ${kind} namens „${cur.name||objName(t)}“.

FAKTEN AUS DER KARTE (verbindlich, nicht widersprechen):
${plainFacts(t)}
${ctx.near}

EIGENSCHAFTEN:
${cur.props.length?cur.props.map(([k,v])=>`- ${k}: ${v||'(leer)'}`).join('\n'):'(keine)'}

BEKANNTES WELTWISSEN (dazu passend und widerspruchsfrei bleiben):
${ctx.lore||'(noch nichts aufgeschrieben)'}

EXISTIERENDE EINTRÄGE, auf die du mit [[Name]] verweisen darfst: ${ctx.names.join(', ')||'(keine)'}`};
}
function readEditForm(){return {name:($('#iname')||{}).value||'',desc:($('#idesc')||{}).value||'',props:[...document.querySelectorAll('#iprops .prow')].map(r=>[r.querySelector('.pk').value.trim(),r.querySelector('.pv').value.trim()]).filter(([k])=>k)};}
function aiStatus(t,busy){const s=$('#aistat');if(s)s.innerHTML=t;document.querySelectorAll('[data-ai]').forEach(b=>{if(b.dataset.ai==='stop')b.style.display=busy?'':'none';else b.disabled=!!busy;});}
async function aiRun(mode){
  if(!SAMPLE||!infoT)return;const t=infoT,cur=readEditForm(),wish=($('#aiwish')||{}).value||'';const ta=$('#idesc');
  const {head}=aiBasePrompt(t,cur);const len=AI_LEN[aiLen][1];
  const rules=`REGELN: Schreibe auf Deutsch, lebendig und konkret, im Ton eines Weltenbau-Lexikons. Erfinde passend zu Landschaft, Klima und Lage: Geschichte, Bewohner, Kultur, Wirtschaft, Konflikte, Legenden oder Geheimnisse. Erwähne existierende Einträge nur als [[Name]] mit exakt dem Namen aus der Liste. Formatierung nur **fett** und *kursiv*, Absätze durch Leerzeilen. Keine Überschrift, keine Einleitung wie „Hier ist“, gib nur den Text aus.`;
  aiCtl=new AbortController();const sig=aiCtl.signal;
  try{
    if(mode==='props'){
      aiStatus('✨ Denke nach …',true);
      const res=await SAMPLE.json(`${head}\n\n${cur.desc?'BESCHREIBUNG:\n'+cur.desc+'\n\n':''}${wish?'WÜNSCHE DES AUTORS: '+wish+'\n\n':''}AUFGABE: Schlage 4–7 passende Eigenschaften (Schlüssel/Wert) für diesen Eintrag vor, z. B. Herrscher, Einwohnerzahl, Religion, Handelsgüter, Wappen, Gefahr – was zur Art passt. Vorhandene Schlüssel mit leerem Wert bitte füllen, vorhandene Werte nicht ändern. Werte kurz (max. 8 Wörter), auf Deutsch.\nAntworte nur mit JSON: {"props":[["Schlüssel","Wert"],...]}`,{signal:sig,cache:false,modelTier:'quick'});
      const list=Array.isArray(res&&res.props)?res.props:[];const box=$('#iprops');let added=0;
      for(const pr of list){if(!Array.isArray(pr)||pr.length<2)continue;const k=String(pr[0]).slice(0,60),v=String(pr[1]).slice(0,200);
        const row=[...box.querySelectorAll('.prow')].find(r=>r.querySelector('.pk').value.trim().toLowerCase()===k.toLowerCase());
        if(row){const pv=row.querySelector('.pv');if(!pv.value.trim()){pv.value=v;added++;}}else{box.insertAdjacentHTML('beforeend',propRow(k,v));added++;}}
      wireProps();aiStatus(added?`✨ ${added} Eigenschaften ergänzt – prüfen & speichern.`:'Keine neuen Vorschläge.',false);return;}
    const base=cur.desc.trim();
    let task;
    if(mode==='write')task=`AUFGABE: Schreibe die Beschreibung (${len}).${base?' Die bisherige Beschreibung darf als Grundlage dienen, ersetze sie durch eine bessere, vollständige Fassung.':''}`;
    else if(mode==='continue')task=`BISHERIGER TEXT:\n${base}\n\nAUFGABE: Setze den Text nahtlos fort (${len}), ohne ihn zu wiederholen. Gib nur die Fortsetzung aus.`;
    else task=`BISHERIGER TEXT:\n${base}\n\nAUFGABE: Überarbeite den Text stilistisch und inhaltlich (gleiche Fakten und Ideen behalten, ausdrucksstärker, stimmiger, ${len}). Gib nur den überarbeiteten Text aus.`;
    if((mode==='continue'||mode==='improve')&&!base){toast('Erst etwas schreiben – oder „Beschreibung schreiben“ nutzen.');return;}
    aiStatus('✨ Denke nach … (das kann einige Sekunden dauern)',true);
    const prefix=mode==='continue'?base+'\n\n':'';const before=ta.value;
    const {truncated}=await SAMPLE(`${head}\n\n${wish?'WÜNSCHE DES AUTORS: '+wish+'\n\n':''}${task}\n\n${rules}`,{signal:sig,cache:false,
      onText:({text})=>{ta.value=prefix+text.trim();ta.scrollTop=ta.scrollHeight;aiStatus('✨ Schreibe …',true);}});
    ta.dataset.prev=before;aiStatus(`✨ Fertig${truncated?' (gekürzt)':''}. Prüfen, anpassen und speichern. <a href="#" id="aiundo" class="wl">Rückgängig</a>`,false);
    const u=$('#aiundo');if(u)u.onclick=e=>{e.preventDefault();ta.value=ta.dataset.prev||'';aiStatus('Zurückgesetzt.',false);};
  }catch(e){
    const c=e&&e.code;
    if(c==='cancelled'){aiStatus('Abgebrochen.',false);return;}
    if(['not_granted','sampling_disabled','not_declared','capability_disabled','capability_removed'].includes(c)){SAMPLE=null;aiStatus('Die KI-Schreibhilfe ist hier nicht freigegeben.',false);return;}
    if(c==='refused'){ta.value=ta.dataset.prev??ta.value;aiStatus('Dazu wollte die KI nichts schreiben – formuliere den Wunsch anders.',false);return;}
    aiStatus(c==='rate_limited'?'Gerade zu viele Anfragen – bitte gleich nochmal versuchen.':c==='invalid_json'?'Antwort nicht lesbar – bitte nochmal versuchen.':'Das hat nicht geklappt ('+(c||'Fehler')+'). Bitte erneut versuchen.',false);
  }finally{aiCtl=null;}
}
function aiBoxHTML(){if(!SAMPLE)return '';
  return `<div class="aibox"><div class="aihead">✨ KI-Schreibhilfe</div>
  <input type="text" id="aiwish" placeholder="Wünsche, z. B. „Piratenhafen, Fehde mit dem Nachbarreich“">
  <div class="chips" style="margin:8px 0">${Object.entries(AI_LEN).map(([k,v])=>`<button class="chip ${k===aiLen?'on':''}" data-ail="${k}">${v[0]}</button>`).join('')}</div>
  <div class="aibtns"><button class="btn pri" data-ai="write">Beschreibung schreiben</button><button class="btn" data-ai="continue">Weiterschreiben</button><button class="btn" data-ai="improve">Überarbeiten</button><button class="btn" data-ai="props">Eigenschaften vorschlagen</button><button class="btn dan" data-ai="stop" style="display:none">■ Stopp</button></div>
  <div id="aistat" class="hint" style="margin-top:6px">Nutzt Karte, Nachbarorte und dein bisheriges Weltwissen als Kontext.</div></div>`;}
function wireAI(el){
  el.querySelectorAll('[data-ail]').forEach(b=>b.onclick=()=>{aiLen=b.dataset.ail;el.querySelectorAll('[data-ail]').forEach(x=>x.classList.toggle('on',x===b));});
  el.querySelectorAll('[data-ai]').forEach(b=>b.onclick=()=>{if(b.dataset.ai==='stop'){if(aiCtl)aiCtl.abort();}else aiRun(b.dataset.ai);});
}

