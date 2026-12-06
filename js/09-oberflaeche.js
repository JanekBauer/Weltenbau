'use strict';
/* =========================================================
   Bedienoberfläche:
   Menü (Tab) mit Reitern Ebenen · Stil · Optionen · Werkzeuge · Über,
   Klick auf Elemente öffnet ihren Editor, Editoren als verschiebbare Fenster
   ========================================================= */
const ICONS={
  raise:'<path d="M2 20l6-9 4 5 3-4 7 8z"/><path d="M17 8V2M14.5 4.5L17 2l2.5 2.5"/>',
  lower:'<path d="M2 8l6 9 4-5 3 4 7-8"/><path d="M12 2v6M9.5 5.5L12 8l2.5-2.5"/>',
  smooth:'<path d="M3 13c3-4 6-4 9 0s6 4 9 0"/><path d="M3 18c3-2 6-2 9 0s6 2 9 0" opacity=".5"/>',
  flatten:'<path d="M3 16h18"/><path d="M3 20h18" opacity=".5"/><path d="M7 11l5-5 5 5"/>',
  land:'<path d="M3 17c1.5-5 4.5-9 9-9 4 0 7 4 9 9z"/><path d="M2 21h20"/>',
  coast:'<path d="M3 20c2-1 2-4 4-4s2 3 4 2 1-5 3-6 3 2 5 0 1-4 2-6"/><path d="M2 22h20" opacity=".5"/>',
  ocean:'<path d="M2 8c2.5 2 5 2 7.5 0s5-2 7.5 0 3.5 1.5 5 0M2 14c2.5 2 5 2 7.5 0s5-2 7.5 0 3.5 1.5 5 0M2 20c2.5 2 5 2 7.5 0s5-2 7.5 0 3.5 1.5 5 0"/>'};
const HM_TOOLS=[['raise','Erhöhen'],['lower','Absenken'],['smooth','Glätten'],['flatten','Angleichen'],['land','Land'],['ocean','Meer'],['coast','Küste']];
const ADD_TOOLS={marker:'Ort hinzufügen',note:'Notiz anheften',text:'Beschriftung hinzufügen',river:'Fluss zeichnen',road:'Straße zeichnen'};
let addMulti=false,shiftDown=false;
function slider(label,min,max,step,val,fmt,on){
  const d=document.createElement('div');d.className='sl';d.innerHTML=`<div class="lab"><span>${label}</span><b>${fmt(val)}</b></div><input type="range" min="${min}" max="${max}" step="${step}" value="${val}">`;
  const i=d.querySelector('input'),o=d.querySelector('b');i.oninput=()=>{o.textContent=fmt(+i.value);on(+i.value,false);};i.onchange=()=>on(+i.value,true);return d;}
function toggle(label,val,on,key){const l=document.createElement('label');l.className='tog';l.innerHTML=`<span>${label}${key?` <kbd>${key}</kbd>`:''}</span><input type="checkbox" ${val?'checked':''}><span class="sw"></span>`;l.querySelector('input').onchange=e=>on(e.target.checked);return l;}
function sec(title){const s=document.createElement('div');s.className='sec';s.innerHTML=`<h4>${esc(title)}</h4>`;return s;}
function btn(label,cls,fn){const b=document.createElement('button');b.className='btn full '+(cls||'');b.innerHTML=label;b.onclick=fn;return b;}
function tbtn(label,key,fn){const b=document.createElement('button');b.className='tb';b.innerHTML=`${label}${key?`<kbd>${key}</kbd>`:''}`;b.onclick=fn;return b;}

/* ---------- verschiebbare Fenster ---------- */
let zTop=40;const DLG={};
function makeDraggable(el,handleSel){
  el.addEventListener('pointerdown',e=>{const h=e.target.closest(handleSel);if(!h||e.target.closest('button,input,select,textarea,a')||innerWidth<=640)return;
    e.preventDefault();el.style.zIndex=++zTop;const r=el.getBoundingClientRect(),st=stage.getBoundingClientRect();const ox=e.clientX-r.left,oy=e.clientY-r.top;
    const mv=ev=>{el.style.left=clamp(ev.clientX-ox-st.left,-r.width+80,st.width-60)+'px';el.style.top=clamp(ev.clientY-oy-st.top,0,st.height-40)+'px';el.style.right='auto';el.style.bottom='auto';el.style.transform='none';};
    const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);};addEventListener('pointermove',mv);addEventListener('pointerup',up);});
  el.addEventListener('pointerdown',()=>{el.style.zIndex=++zTop;},true);
}
function openDlg(id,title,render,opts){
  opts=opts||{};let d=DLG[id];
  if(!d)for(const o of Object.keys(DLG))closeDlg(o);
  if(!d&&$('#pane').classList.contains('on'))togglePane(false);
  if(!d){const el=document.createElement('div');el.className='dlg';el.innerHTML=`<div class="dh"><span class="dt"></span><button class="dx" title="Schließen (Esc)">×</button></div><div class="db"></div>`;
    stage.appendChild(el);const n=Object.keys(DLG).length;const px=$('#pane').classList.contains('on')?446:88;el.style.left=(opts.x??(px+n*26))+'px';el.style.top=(opts.y??(58+n*22))+'px';if(opts.w)el.style.width=opts.w+'px';
    d=DLG[id]={el,body:el.querySelector('.db'),render,onClose:opts.onClose};el.querySelector('.dx').onclick=()=>closeDlg(id);makeDraggable(el,'.dh');}
  d.render=render;d.el.querySelector('.dt').textContent=title;d.el.style.zIndex=++zTop;render(d.body);return d;
}
function closeDlg(id){const d=DLG[id];if(!d)return;delete DLG[id];d.el.remove();if(d.onClose)d.onClose();}
let dlgT=null;function refreshDlgs(){clearTimeout(dlgT);dlgT=setTimeout(()=>{for(const id in DLG){const d=DLG[id];if(d.live!==false){const sc=d.body.scrollTop;d.render(d.body);d.body.scrollTop=sc;}}},250);}

/* ---------- Menü-Fenster (Tab) ---------- */
let paneTab='werkzeuge';
function togglePane(force){const p=$('#pane');const on=force!==undefined?force:!p.classList.contains('on');p.classList.toggle('on',on);if(on){p.style.zIndex=++zTop;renderSide();}}
const PRESETS_L={
  politisch:{n:'Politisch',style:'politisch',l:{relief:true,states:true,rivers:true,roads:true,markers:true,labels:true,grid:false}},
  physisch:{n:'Physisch',style:'natur',l:{relief:true,states:false,rivers:true,roads:false,markers:false,labels:true,grid:false}},
  natur:{n:'Natur & Reiche',style:'natur',l:{relief:true,states:true,rivers:true,roads:true,markers:true,labels:true,grid:false}},
  hoehen:{n:'Höhenkarte',style:'hoehen',l:{relief:true,states:false,rivers:true,roads:false,markers:false,labels:false,grid:true}},
  antik:{n:'Antike Karte',style:'pergament',l:{relief:true,states:true,rivers:true,roads:true,markers:true,labels:true,grid:false}},
  minimal:{n:'Minimal',style:'natur',l:{relief:false,states:false,rivers:true,roads:false,markers:false,labels:false,grid:false}}};
function applyPreset(k){const p=PRESETS_L[k];settings.style=p.style;Object.assign(layers,p.l);markDirty(0,H-1);ovDirty=true;renderSide();req();}
function setLayer(k,v){layers[k]=v;if(k==='relief'||k==='states')markDirty(0,H-1);ovDirty=true;renderSide();req();}
function renderSide(){
  const p=$('#pane');if(!p.classList.contains('on'))return;
  p.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===paneTab));
  const el=$('#paneBody');const sc=el.scrollTop;el.innerHTML='';
  if(paneTab==='ebenen'){
    const s=sec('Voreinstellung');const sel=document.createElement('select');sel.className='sel';sel.innerHTML='<option value="">— eigene —</option>'+Object.entries(PRESETS_L).map(([k,v])=>`<option value="${k}">${v.n}</option>`).join('');
    const cur=Object.entries(PRESETS_L).find(([k,v])=>v.style===settings.style&&Object.entries(v.l).every(([a,b])=>layers[a]===b));sel.value=cur?cur[0]:'';sel.onchange=()=>{if(sel.value)applyPreset(sel.value);};s.appendChild(sel);el.appendChild(s);
    const s2=sec('Ebenen');el.appendChild(s2);
    for(const [k,n,key] of [['relief','Relief-Schattierung','F'],['states','Reiche & Grenzen','S'],['rivers','Flüsse','V'],['roads','Straßen','U'],['markers','Orte & Symbole','I'],['labels','Beschriftungen','L'],['grid','Gradnetz','G'],['light','Beleuchtung (Globus/2,5D)','J']])
      s2.appendChild(toggle(n,layers[k],v=>setLayer(k,v),key));
  }else if(paneTab==='stil'){
    const s3=sec('Kartenstil');el.appendChild(s3);
    const c3=document.createElement('div');c3.innerHTML=chipsHTML([['natur','Natur'],['hoehen','Höhen'],['pergament','Pergament'],['politisch','Politisch']],settings.style,'sty');
    wireChips(c3,'sty',v=>{settings.style=v;markDirty(0,H-1);ovDirty=true;});s3.appendChild(c3);
    s3.appendChild(slider('Relief-Schattierung',0,2.5,0.05,settings.relief,v=>Math.round(v*100)+' %',v=>{settings.relief=v;markDirty(0,H-1);}));
    const s4=sec('2,5D-Relief');el.appendChild(s4);
    s4.appendChild(slider('Höhen-Überhöhung',0.3,8,0.1,rel.exag,v=>v.toFixed(1)+'×',v=>{rel.exag=v;req();}));
    s4.appendChild(slider('Kamera-Neigung',13,87,1,Math.round(rel.pitch*R2D),v=>v+'°',v=>{rel.pitch=v*D2R;req();}));
  }else if(paneTab==='optionen'){
    const s1=sec('Eingabe');el.appendChild(s1);
    s1.appendChild(toggle('Mit dem Finger malen',settings.fingerDraw,v=>{settings.fingerDraw=v;}));
    s1.appendChild(toggle('Stiftdruck → Stärke',settings.pStr,v=>settings.pStr=v));
    s1.appendChild(toggle('Stiftdruck → Pinselgröße',settings.pSize,v=>settings.pSize=v));
    s1.insertAdjacentHTML('beforeend','<p class="hint">Sobald der Apple Pencil erkannt wird, malt nur noch der Stift – Finger verschieben, zoomen und tippen Elemente an.</p>');
    const s5=sec('Klima & Gewässer');el.appendChild(s5);
    let editing=false;
    const climSl=(label,key,min,max,fmt)=>slider(label,min,max,0.01,world[key],fmt,(v,fin)=>{if(!editing){beginEdit();saveVec();editing=true;}world[key]=v;updateClimateRows();markDirty(0,H-1);if(fin){commitEdit();editing=false;}});
    s5.appendChild(climSl('Meeresspiegel','sea',-0.4,0.4,v=>(v>0?'+':'')+Math.round(v*6000)+' m'));
    s5.appendChild(climSl('Temperatur','temp',-0.35,0.35,v=>(v>0?'wärmer +':v<0?'kälter ':'')+Math.round(v*100)));
    s5.appendChild(climSl('Feuchtigkeit','wet',-0.4,0.4,v=>(v>0?'feuchter +':v<0?'trockener ':'')+Math.round(v*100)));
    s5.appendChild(slider('Flussdichte',0.2,4,0.1,settings.riverDensity,v=>v.toFixed(1)+'×',v=>settings.riverDensity=v));
    s5.appendChild(slider('Erosionsstärke',0.2,2,0.1,settings.erosionStr,v=>v.toFixed(1),v=>settings.erosionStr=v));
  }else if(paneTab==='werkzeuge'){
    const grid=(title,items)=>{const s=sec(title);const g=document.createElement('div');g.className='tgrid';items.forEach(([l,k,f])=>g.appendChild(tbtn(l,k,f)));s.appendChild(g);el.appendChild(s);};
    grid('Bearbeiten',[['⛰ Höhenkarte','⇧H',hmEditor],['🌋 Tektonik','⇧K',tectEditor],['▦ Raster & Zellen','⇧R',gridEditor],['🌲 Biome','⇧B',biomeEditor],['⚑ Reiche','⇧S',statesEditor],['≋ Seen','',lakesOverview],['🏝 Kontinente & Inseln','⇧M',landsOverview],['📖 Notizen','⇧O',()=>showInfo({kind:'codex'})]]);
    grid('Übersicht',[['🏰 Orte','⇧T',burgsOverview],['〰 Flüsse','⇧V',()=>linesOverview('river')],['🛤 Straßen','⇧U',()=>linesOverview('road')],['🅰 Beschriftungen','⇧L',labelsOverview]]);
    grid('Neu generieren',[['⚑ Reiche & Städte','',regenStates],['🌧 Klima, Seen & Flüsse','',regenHydro],['⛰ Erosion anwenden','',regenErosion],['✦ Neue Karte','F2',newWorldDialog]]);
    grid('Hinzufügen',[['🏠 Ort','⇧1',()=>startAdd('marker')],['🅰 Beschriftung','⇧2',()=>startAdd('text')],['〰 Fluss','⇧3',()=>startAdd('river')],['🛤 Straße','⇧4',()=>startAdd('road')],['📜 Notiz','⇧5',()=>startAdd('note')]]);
  }else{
    el.innerHTML=`<div class="sec"><h4>Weltenbauer</h4><p class="hint">Zeichne und erkunde deine Welt als 2D-Karte, Globus oder 2,5D-Relief.</p></div>
    <div class="sec"><h4>Maus & Stift</h4><ul class="help"><li><b>Ziehen</b> verschiebt die Karte, <b>Mausrad/Pinch</b> zoomt, <b>Doppelklick</b> zoomt hinein.</li><li><b>Klick auf ein Element</b> (Ort, Fluss, Straße, Beschriftung, See, Reich) öffnet seinen Editor.</li><li><b>Rechtsklick</b> oder <b>langes Drücken</b> (Finger/Stift) öffnet ein Kontextmenü: Ortsinfo, Ort/Notiz/Beschriftung hier setzen, Höhenkarte hier bearbeiten.</li><li><b>Schnellleiste links</b>: Editoren mit einem Tipp. <kbd>/</kbd> oder 🔍 sucht nach Namen.</li><li>Gemalt wird nur in Editoren (z. B. Höhenkarte, Biome, Reiche-Grenzen) und Hinzufügen-Modi.</li><li>Malen: Rechtsklick/Mittelklick oder <kbd>Leertaste</kbd>+Ziehen verschiebt weiterhin.</li><li>2,5D: Ziehen hält die Karte fest, Mausrad zoomt zum Cursor, Rechts-/Mittelklick- oder Alt-Ziehen dreht & kippt, Shift+Rad kippt, Doppelklick fliegt hin. Touch: 1 Finger verschieben, 2 Finger drehen & zoomen, 2 Finger parallel hoch/runter kippen. Kompass: Norden (Doppeltipp: Draufsicht). <kbd>Q</kbd>/<kbd>E</kbd> drehen, <kbd>Bild↑/↓</kbd> kippen.</li></ul></div>
    <div class="sec"><h4>Tastenkürzel</h4><ul class="help">
    <li><kbd>Tab</kbd> Menü · <kbd>Esc</kbd> alle Fenster schließen · <kbd>Entf</kbd> gewähltes Element löschen · <kbd>F2</kbd> neue Karte</li>
    <li><kbd>⌘Z</kbd>/<kbd>⌘Y</kbd> Rückgängig/Wiederholen · <kbd>+</kbd>/<kbd>−</kbd> Zoom bzw. Pinselgröße · <kbd>0</kbd> Zoom zurücksetzen · Pfeiltasten verschieben</li>
    <li>Ebenen: <kbd>F</kbd> Relief · <kbd>S</kbd> Reiche · <kbd>V</kbd> Flüsse · <kbd>U</kbd> Straßen · <kbd>I</kbd> Orte · <kbd>L</kbd> Beschriftungen · <kbd>G</kbd> Gradnetz · <kbd>J</kbd> Licht · <kbd>H</kbd> Höhenstil · <kbd>P</kbd> Politischer Stil</li>
    <li>Editoren: <kbd>⇧H</kbd> Höhenkarte · <kbd>⇧K</kbd> Tektonik · <kbd>⇧R</kbd> Raster · <kbd>⇧B</kbd> Biome · <kbd>⇧S</kbd> Reiche · <kbd>⇧T</kbd> Orte · <kbd>⇧V</kbd> Flüsse · <kbd>⇧U</kbd> Straßen · <kbd>⇧L</kbd> Beschriftungen · <kbd>⇧M</kbd> Kontinente & Inseln · <kbd>⇧O</kbd> Notizen</li>
    <li>Hinzufügen: <kbd>⇧1</kbd> Ort · <kbd>⇧2</kbd> Beschriftung · <kbd>⇧3</kbd> Fluss · <kbd>⇧4</kbd> Straße · <kbd>⇧5</kbd> Notiz · <kbd>⇧</kbd> halten = mehrere</li></ul></div>`;
  }
  el.scrollTop=sc;
}

/* ---------- Werkzeug-/Modus-Zustand ---------- */
function setTool(t){tool=t;renderTools();req();}
function renderTools(){renderEditBar();c2d.style.cursor=tool==='view'?'grab':'crosshair';}
function startAdd(kind){if(editMode)stopEdit();if(tool===kind){setTool('view');return;}setTool(kind);toast(ADD_TOOLS[kind]+' – '+(kind==='river'||kind==='road'?'zeichne auf der Karte':'tippe auf die Karte'));}
function afterAdd(){if(!addMulti&&!shiftDown)setTool('view');}
const _renderEditBarOrig=renderEditBar;
renderEditBar=function(){
  if(editMode){_renderEditBarOrig();return;}
  const el=$('#editbar');if(!ADD_TOOLS[tool]){el.classList.remove('on');return;}
  el.innerHTML=`<div class="eb-t"><b>${ADD_TOOLS[tool]}</b> · ${tool==='river'||tool==='road'?'Zeichne den Verlauf auf der Karte':'Tippe auf die Karte'}</div>
    ${tool==='marker'?`<div style="margin-bottom:8px">${chipsHTML(MARKER_TYPES.filter(t=>t[0]!=='note'),settings.markerType,'amt')}</div>`:''}
    ${tool==='river'||tool==='road'?`<label class="eb-sl" style="margin-bottom:8px">Breite <input type="range" min="0.3" max="5" step="0.1" value="${tool==='river'?settings.lineW:settings.roadW}" id="ebw"></label>`:''}
    <div class="eb-r"><label class="tog" style="padding:0;gap:8px"><span>Mehrere hinzufügen</span><input type="checkbox" id="ebmulti" ${addMulti?'checked':''}><span class="sw"></span></label><button class="btn pri" id="ebdone">Fertig</button></div>`;
  el.classList.add('on');wireChips(el,'amt',v=>settings.markerType=v);
  const w=el.querySelector('#ebw');if(w)w.oninput=()=>{settings[tool==='river'?'lineW':'roadW']=+w.value;};
  el.querySelector('#ebmulti').onchange=e=>addMulti=e.target.checked;el.querySelector('#ebdone').onclick=()=>setTool('view');
};

/* ---------- Höhenkarten-Editor ---------- */
let hmStart=0,hmTool='raise';
function hmEditor(){
  if(editMode)stopEdit();hmStart=undoStack.length;setTool(hmTool);
  openDlg('hm','Höhenkarte bearbeiten',b=>{
    b.innerHTML='';const g=document.createElement('div');g.className='hmgrid';
    for(const [k,n] of HM_TOOLS){const x=document.createElement('button');x.className='hmb'+(tool===k?' on':'');x.innerHTML=`<svg viewBox="0 0 24 24">${ICONS[k]}</svg><span>${n}</span>`;x.onclick=()=>{hmTool=k;setTool(k);DLG.hm&&DLG.hm.render(DLG.hm.body);};g.appendChild(x);}
    b.appendChild(g);
    b.appendChild(slider('Pinselgröße',0.3,30,0.1,settings.size,v=>v.toFixed(1)+'°',v=>{settings.size=v;req();}));
    if(tool==='coast'){b.appendChild(slider('Ausprägung (Buchtgröße)',2,30,0.5,coastOpt.R,v=>'≈ '+fmtNum(v*PI/H*PLANET_R)+' km',v=>coastOpt.R=v));
      b.appendChild(slider('Zerklüftung',0.3,0.75,0.01,coastOpt.rough,v=>Math.round((v-0.3)/0.45*100)+' %',v=>coastOpt.rough=v));
      b.insertAdjacentHTML('beforeend','<p class="hint" style="margin:4px 0 0">Male über eine gerade Küstenlinie – beim Loslassen wird sie zu einer natürlichen Küste. Ganze Insel/Kontinent: anklicken → „Küste natürlich“.</p>');}
    else{b.appendChild(slider('Stärke',1,100,1,settings.strength,v=>v+' %',v=>settings.strength=v));
    b.appendChild(slider('Rauheit',0,1,0.05,settings.rough,v=>Math.round(v*100)+' %',v=>settings.rough=v));}
    b.appendChild(toggle('Stiftdruck → Stärke',settings.pStr,v=>settings.pStr=v));
    const r=document.createElement('div');r.className='grid2';r.style.marginTop='8px';
    r.appendChild(btn('↶ Rückgängig','',undo));r.appendChild(btn('↷ Wiederholen','',redo));b.appendChild(r);
    b.appendChild(btn('⛰ Erosion anwenden','',regenErosion));
    b.appendChild(btn('▦ Raster-Auswahl (Zellen) …','',gridEditor));
    b.appendChild(btn('✓ Fertig','pri',()=>closeDlg('hm')));
    b.insertAdjacentHTML('beforeend','<p class="hint" style="margin-top:8px">Pencil/Maus malt. Finger, Rechtsklick oder Leertaste+Ziehen verschieben die Karte.</p>');
  },{onClose:()=>{setTool('view');if(undoStack.length>hmStart)openDialog('Gelände geändert',b=>{b.innerHTML='<p class="hint" style="font-size:14px">Sollen Klima, Seen und Flüsse an das neue Relief angepasst werden? (Manuell bearbeitete Flüsse bleiben erhalten.)</p>';},[{label:'Nein, so lassen'},{label:'Ja, neu berechnen',cls:'pri',run:()=>{regenHydro();}}]);},w:300});
}
/* ---------- Biom-Editor ---------- */
function biomeEditor(){
  if(editMode)stopEdit();
  openDlg('bio','Biome',b=>{
    const cnt=new Float64Array(120);let tot=0;const hg=world.height,sea=world.sea;
    for(let j=0;j<H;j+=2){const a=cellArea(j);for(let i=0;i<W;i+=2){const k=j*W+i;if(hg[k]<=sea)continue;tot+=a;if(isLk(world.lake[k])){cnt[LAKE_ID]+=a;continue;}cnt[world.biome[k]||autoBiome(hg[k],world.moist[k],j)]+=a;}}
    const rows=BIOMES.map((x,i)=>x?[i,x.n,x.c]:null).filter(Boolean).concat([[LAKE_ID,'See','#5c96be'],[0,'Auto (Klima)','#888']]);
    b.innerHTML=`<table class="tbl"><tr><th></th><th>Biom</th><th>Fläche</th><th></th></tr>${rows.map(([i,n,c])=>`<tr class="${tool==='biome'&&settings.biome===i?'sel':''}"><td><i class="sw2" style="background:${i?c:'linear-gradient(135deg,#e3cf91,#6da35c,#eef4f6)'}"></i></td><td>${esc(n)}</td><td>${i?(tot?(cnt[i]/tot*100).toFixed(1)+' %':'–'):''}</td><td><button class="ib" data-bp="${i}" title="Zuweisen (malen)">🖌</button></td></tr>`).join('')}</table>
      <div style="margin-top:8px"></div>`;
    const ft=b.lastElementChild;
    ft.appendChild(slider('Pinselgröße',0.3,30,0.1,settings.size,v=>v.toFixed(1)+'°',v=>{settings.size=v;req();}));
    if(tool==='biome')ft.appendChild(btn('■ Zuweisen beenden','',()=>{setTool('view');DLG.bio.render(DLG.bio.body);}));
    ft.insertAdjacentHTML('beforeend','<p class="hint">🖌 wählt ein Biom zum Malen („manuell zuweisen“). „Auto“ gibt die Fläche wieder ans Klima zurück.</p>');
    b.querySelectorAll('[data-bp]').forEach(x=>x.onclick=()=>{settings.biome=+x.dataset.bp;setTool('biome');DLG.bio.render(DLG.bio.body);});
  },{onClose:()=>{if(tool==='biome')setTool('view');},w:330});
}
/* ---------- Reiche-Editor ---------- */
function statesEditor(){
  if(editMode)stopEdit();
  openDlg('st','Reiche',b=>{
    const area=new Float64Array(256);let tot=0;for(let j=0;j<H;j+=2){const a=cellArea(j);for(let i=0;i<W;i+=2){const k=j*W+i;if(world.height[k]<=world.sea)continue;tot+=a;area[world.state[k]]+=a;}}
    const pc=new Map();for(const m of world.markers){const s=world.state[cellOf(m.lon,m.lat)];pc.set(s,(pc.get(s)||0)+1);}
    b.innerHTML=`<table class="tbl"><tr><th></th><th>Reich</th><th>Fläche</th><th>Orte</th><th></th></tr>${world.states.map(s=>`<tr><td><i class="sw2" style="background:${s.color}"></i></td><td><a href="#" class="wl" data-so="${s.id}">${esc(s.name)}</a></td><td>${tot?(area[s.id]/tot*100).toFixed(1)+' %':'–'}</td><td>${pc.get(s.id)||0}</td>
      <td class="acts"><button class="ib" data-sz="${s.id}" title="Zeigen">⌖</button><button class="ib" data-sp="${s.id}" title="Grenzen malen">🖌</button><button class="ib" data-sd="${s.id}" title="Löschen">🗑</button></td></tr>`).join('')}
      <tr><td><i class="sw2" style="background:repeating-linear-gradient(45deg,#555 0 3px,#333 3px 6px)"></i></td><td class="hint">Herrenlos</td><td>${tot?(area[0]/tot*100).toFixed(1)+' %':''}</td><td>${pc.get(0)||0}</td><td></td></tr></table><div class="dfoot"></div>`;
    const f=b.querySelector('.dfoot');
    f.appendChild(btn('+ Neues Reich','',()=>stateDialog(null)));
    let nS=Math.max(2,world.states.length||12);f.appendChild(slider('Anzahl beim Neu-Verteilen',2,40,1,nS,v=>v,v=>nS=v));
    const g=document.createElement('div');g.className='grid2';g.appendChild(btn('⚑ Neu verteilen','',()=>regenStates(nS)));
    g.appendChild(btn('Alle leeren','dan',()=>confirmDialog('Reiche leeren?','Alle Reiche, ihre Grenzen und automatisch erzeugten Namen werden entfernt (rückgängig machbar).','Leeren',()=>{beginEdit();saveVec();saveAllRows();world.state.fill(0);world.states=[];world.labels=world.labels.filter(l=>!l.stateId);commitEdit();afterVecChange();})));f.appendChild(g);
    const S=id=>world.states.find(x=>x.id===+id);
    b.querySelectorAll('[data-so]').forEach(a=>a.onclick=e=>{e.preventDefault();const t={kind:'state',obj:S(a.dataset.so)};const p=objPos(t);if(p)focusOn(p[0],p[1]);showInfo(t);});
    b.querySelectorAll('[data-sz]').forEach(a=>a.onclick=()=>{const p=objPos({kind:'state',obj:S(a.dataset.sz)});if(p)focusOn(p[0],p[1]);});
    b.querySelectorAll('[data-sp]').forEach(a=>a.onclick=()=>{const s=S(a.dataset.sp);startEdit('state',s,'add');});
    b.querySelectorAll('[data-sd]').forEach(a=>a.onclick=()=>deleteEntity({kind:'state',obj:S(a.dataset.sd)}));
  },{w:400});
}
/* ---------- Übersichten ---------- */
function listDlg(id,title,items,cols,opts){
  openDlg(id,title,b=>{
    const q=(DLG[id]&&DLG[id].q)||'';const its=items().filter(e=>!q||objName(e).toLowerCase().includes(q.toLowerCase()));
    b.innerHTML=`<input type="text" class="cq" placeholder="Filtern …" value="${esc(q)}"><div class="hint" style="margin:4px 0 6px">${its.length} Einträge</div>
      <table class="tbl">${its.slice(0,400).map((e,n)=>`<tr><td>${cols(e)}</td><td class="acts"><button class="ib" data-z="${n}" title="Zeigen">⌖</button><button class="ib" data-e="${n}" title="Bearbeiten">✎</button>${e.kind==='line'?`<button class="ib" data-g="${n}" title="Verlauf bearbeiten">〰</button>`:''}<button class="ib" data-d="${n}" title="Löschen">🗑</button></td></tr>`).join('')}</table><div class="dfoot"></div>`;
    const inp=b.querySelector('.cq');inp.oninput=()=>{DLG[id].q=inp.value;const p=inp.selectionStart;DLG[id].render(b);const n=b.querySelector('.cq');n.focus();n.setSelectionRange(p,p);};
    const go=(e,open)=>{const p=objPos(e);if(p)focusOn(p[0],p[1]);if(open)showInfo(e);};
    b.querySelectorAll('[data-z]').forEach(x=>x.onclick=()=>go(its[+x.dataset.z],false));
    b.querySelectorAll('[data-e]').forEach(x=>x.onclick=()=>go(its[+x.dataset.e],true));
    b.querySelectorAll('[data-g]').forEach(x=>x.onclick=()=>{const e=its[+x.dataset.g];go(e,false);geoEdit(e);});
    b.querySelectorAll('[data-d]').forEach(x=>x.onclick=()=>deleteEntity(its[+x.dataset.d]));
    if(opts&&opts.foot)opts.foot(b.querySelector('.dfoot'));
  },{w:380});
}
function burgsOverview(){listDlg('burgs','Orte',()=>world.markers.map(m=>({kind:'marker',obj:m})).sort((a,b)=>objName(a).localeCompare(objName(b),'de')),
  e=>{const s=stateAtCell(cellOf(e.obj.lon,e.obj.lat));return `<b>${esc(objName(e))}</b> <span class="hint">${typeName(e.obj.type)}${s?' · '+esc(s.name):''}</span>${e.obj.desc?' 📜':''}`;},
  {foot:f=>f.appendChild(btn('+ Ort hinzufügen <kbd>⇧1</kbd>','',()=>startAdd('marker')))});}
function linesOverview(type){listDlg(type==='river'?'rivers':'routes',type==='river'?'Flüsse':'Straßen',()=>world.lines.filter(l=>l.type===type).map(l=>({kind:'line',obj:l})).sort((a,b)=>lineLen(b.obj)-lineLen(a.obj)),
  e=>`<b>${esc(objName(e))}</b> <span class="hint">≈ ${fmtNum(lineLen(e.obj))} km${e.obj.auto?'':' · bearbeitet'}</span>${e.obj.desc?' 📜':''}`,
  {foot:f=>{f.appendChild(btn(type==='river'?'+ Fluss zeichnen <kbd>⇧3</kbd>':'+ Straße zeichnen <kbd>⇧4</kbd>','',()=>startAdd(type)));if(type==='river')f.appendChild(btn('🌧 Aus Regenabfluss neu berechnen','',regenHydro));}});}
function labelsOverview(){listDlg('labels','Beschriftungen',()=>world.labels.map(l=>({kind:'label',obj:l})),e=>`<b>${esc(objName(e))}</b>${e.obj.auto?' <span class="hint">· Reichsname</span>':''}${e.obj.desc?' 📜':''}`,
  {foot:f=>f.appendChild(btn('+ Beschriftung hinzufügen <kbd>⇧2</kbd>','',()=>startAdd('text')))});}
function lakesOverview(){listDlg('lakes','Seen',()=>world.lakes.map(l=>({kind:'lake',obj:l})),e=>`<b>${esc(objName(e))}</b>${e.obj.desc?' 📜':''}`,
  {foot:f=>f.insertAdjacentHTML('beforeend','<p class="hint">Klicke einen See auf der Karte an, um ihn zu benennen oder seine Größe zu ändern. Neue Seen malst du im Biom-Editor („See“).</p>')});}
/* ---------- Neu generieren ---------- */
function regenStates(n){n=typeof n==='number'?n:Math.max(2,world.states.length||12);beginEdit();saveVec();saveAllRows();const c=genStates(n,mulberry32(Date.now()));commitEdit();afterVecChange();toast(c?c+' Reiche gegründet':'Kein passendes Land gefunden');}
async function regenHydro(){showBusy('Winde, Regen & Flüsse …',0.4);await tick();await tick();beginEdit();saveVec();saveAllRows();simulateClimate();const n=computeHydrology(settings.riverDensity);commitEdit();afterVecChange();hideBusy();toast(n+' Flüsse aus dem Regenabfluss berechnet');}
async function regenErosion(){showBusy('Regen formt Täler …',0.1);await tick();beginEdit();saveVec();saveAllRows();simulateClimate();await erode(2,settings.erosionStr,p=>showBusy('Regen formt Täler …',0.1+0.7*p));cleanCoast(1);simulateClimate();computeHydrology(settings.riverDensity);commitEdit();afterVecChange();hideBusy();}
/* ---------- Löschen ---------- */
function deleteEntity(t){
  if(!t||!t.obj)return;const o=t.obj,nm=objName(t);
  if(t.kind==='land'&&o.transient){toast('Diese Landmasse hat noch keinen Eintrag.');return;}
  confirmDialog('Löschen?',t.kind==='land'?'Name, Gebiet und Notizen von „'+nm+'“ werden entfernt – das Land selbst bleibt (rückgängig machbar).':'„'+nm+'“ wird entfernt (rückgängig machbar).','Löschen',()=>{
    beginEdit();saveVec();
    if(t.kind==='marker')world.markers=world.markers.filter(x=>x!==o);
    else if(t.kind==='label')world.labels=world.labels.filter(x=>x!==o);
    else if(t.kind==='line'){world.lines=world.lines.filter(x=>x!==o);ovDirty=true;}
    else if(t.kind==='lake')world.lakes=world.lakes.filter(x=>x!==o);
    else if(t.kind==='land')world.lands=world.lands.filter(x=>x!==o);
    else if(t.kind==='state'){saveAllRows();for(let k=0;k<N;k++)if(world.state[k]===o.id)world.state[k]=0;world.states=world.states.filter(x=>x!==o);world.labels=world.labels.filter(l=>l.stateId!==o.id);}
    commitEdit();if(infoT&&infoT.obj===o)closeInfo();if(editMode&&editMode.obj===o)stopEdit();afterVecChange();});
}

/* ---------- Tooltip (Hinweiszeile) ---------- */
let ttLast=0,ttHit=null;
function hoverTip(p){
  const now=performance.now();if(now-ttLast<70)return;ttLast=now;
  const h=tool==='view'&&!editMode?hitTest(p.x,p.y,true):null;ttHit=h;
  c2d.style.cursor=h?'pointer':tool==='view'&&!editMode?'grab':'crosshair';
  const el=$('#status');if(!h){updStatus(p);return;}
  const o=h.obj;let s='';
  if(h.kind==='marker')s=`${typeName(o.type)} „${o.name||'?'}“`;else if(h.kind==='label')s=`Beschriftung „${o.text}“`;else if(h.kind==='line')s=`${o.type==='river'?'Fluss':'Straße'} „${objName(h)}“`;else if(h.kind==='lake')s='See';
  el.textContent=s+' · Klicken zum Bearbeiten';
}

/* =========================================================
   Komfort: Schnellleiste, Hover-Hervorhebung, Kontextmenü,
   Suche, Speicheranzeige, Modus-Anzeige beim Malen
   ========================================================= */
const QI={
  view:'<path d="M8 12V6a1.5 1.5 0 013 0v5M11 11V4.5a1.5 1.5 0 013 0V11M14 11V6a1.5 1.5 0 013 0v6.5M17 9.5a1.5 1.5 0 013 0V15a6 6 0 01-6 6h-1.5a6 6 0 01-4.9-2.6L4.3 14a1.5 1.5 0 012.4-1.8L8 14"/>',
  hm:'<path d="M2 20l6-9 4 5 3-4 7 8z"/><path d="M17 8V2M14.5 4.5L17 2l2.5 2.5"/>',
  grid:'<path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18"/>',
  tect:'<circle cx="12" cy="12" r="9"/><path d="M4 9l5 2 2 5 1 5M11 16l8-3M9 11l5-7"/>',
  bio:'<path d="M12 2l6 9h-3.5l4.5 7H5l4.5-7H6z"/><path d="M12 18v4"/>',
  st:'<path d="M5 22V3"/><path d="M5 4h13l-2.5 4.5L18 13H5"/>',
  burgs:'<path d="M12 22s-7-6.2-7-12a7 7 0 0114 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  rivers:'<path d="M7 2c5 4-4 7 1 11s-3 6 3 9"/><path d="M15 2c3 3-2 5 1 8" opacity=".5"/>',
  routes:'<path d="M8 2L4 22M16 2l4 20"/><path d="M12 3v3M12 10v4M12 18v3"/>',
  add:'<path d="M12 5v14M5 12h14"/>',
  notes:'<path d="M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5v14zM4 19.5A2.5 2.5 0 006.5 22H20v-5"/>',
  lands:'<path d="M3 15c2-4 5-6 9-5 3 .8 4 3 7 2"/><path d="M4 16c3 2 7 3 11 1 2-1 4-1 5 0"/><circle cx="18" cy="6" r="2"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'};
const QBAR=[['view','Ansehen & auswählen (Esc)',()=>escAll()],['hm','Höhenkarte bearbeiten (⇧H)',()=>DLG.hm?closeDlg('hm'):hmEditor()],['tect','Tektonik: Platten & Drift (⇧K)',()=>DLG.tect?closeDlg('tect'):tectEditor()],['grid','Raster & Zellauswahl (⇧R)',()=>DLG.grid?closeDlg('grid'):gridEditor()],['bio','Biome (⇧B)',()=>DLG.bio?closeDlg('bio'):biomeEditor()],
  ['st','Reiche (⇧S)',()=>DLG.st?closeDlg('st'):statesEditor()],['burgs','Orte (⇧T)',()=>DLG.burgs?closeDlg('burgs'):burgsOverview()],['rivers','Flüsse (⇧V)',()=>DLG.rivers?closeDlg('rivers'):linesOverview('river')],
  ['routes','Straßen (⇧U)',()=>DLG.routes?closeDlg('routes'):linesOverview('road')],['lands','Kontinente & Inseln (⇧M)',()=>DLG.lands?closeDlg('lands'):landsOverview()],'-',['add','Hinzufügen …',e=>addPopover(e)],['notes','Notizen & Lexikon (⇧O)',()=>{if(infoT&&infoT.kind==='codex')closeInfo();else showInfo({kind:'codex'});}],['search','Suchen (/)',()=>openSearch()]];
const QLAB={"view": "Ansehen", "hm": "Höhen", "tect": "Tektonik", "grid": "Raster", "bio": "Biome", "st": "Reiche", "burgs": "Orte", "rivers": "Flüsse", "routes": "Straßen", "lands": "Inseln", "add": "Neu", "notes": "Notizen", "search": "Suchen"};
function buildQbar(){const el=$('#qbar');el.innerHTML='';
  for(const q of QBAR){if(q==='-'){el.insertAdjacentHTML('beforeend','<div class="qsep"></div>');continue;}
    const b=document.createElement('button');b.className='qb';b.dataset.q=q[0];b.title=q[1];b.innerHTML=`<svg viewBox="0 0 24 24">${QI[q[0]]}</svg><span>${QLAB[q[0]]||''}</span>`;b.setAttribute('aria-label',q[1]);b.onclick=e=>{e.stopPropagation();q[2](e);updQbar();};el.appendChild(b);}
  updQbar();}
function updQbar(){const on={view:tool==='view'&&!editMode&&!Object.keys(DLG).some(k=>['hm','bio'].includes(k)),hm:!!DLG.hm,tect:!!DLG.tect,grid:!!DLG.grid,bio:!!DLG.bio,st:!!DLG.st||(editMode&&editMode.kind==='state'),burgs:!!DLG.burgs,rivers:!!DLG.rivers,routes:!!DLG.routes,lands:!!DLG.lands,add:!!ADD_TOOLS[tool],notes:!!(infoT&&infoT.kind==='codex'),search:$('#search').classList.contains('on')};
  document.querySelectorAll('#qbar .qb').forEach(b=>b.classList.toggle('on',!!on[b.dataset.q]));}
function popover(anchorXY,items,head){
  const el=$('#ctx');el.innerHTML=(head?`<div class="cxh">${head}</div>`:'')+items.map((it,i)=>it==='-'?'<div class="cxs"></div>':`<button data-i="${i}" ${it.dis?'disabled':''}>${it.l}</button>`).join('');
  el.classList.add('on');el.style.zIndex=++zTop;const st=stage.getBoundingClientRect();
  const w=el.offsetWidth,h=el.offsetHeight;el.style.left=clamp(anchorXY[0],6,st.width-w-6)+'px';el.style.top=clamp(anchorXY[1],6,st.height-h-6)+'px';
  el.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{hideCtx();items[+b.dataset.i].f();});}
function hideCtx(){$('#ctx').classList.remove('on');}
function addPopover(e){const r=e.currentTarget.getBoundingClientRect(),st=stage.getBoundingClientRect();
  popover([r.right-st.left+8,r.top-st.top],[{l:'🏠 Ort <kbd>⇧1</kbd>',f:()=>startAdd('marker')},{l:'🅰 Beschriftung <kbd>⇧2</kbd>',f:()=>startAdd('text')},{l:'〰 Fluss zeichnen <kbd>⇧3</kbd>',f:()=>startAdd('river')},{l:'🛤 Straße zeichnen <kbd>⇧4</kbd>',f:()=>startAdd('road')},{l:'📜 Notiz <kbd>⇧5</kbd>',f:()=>startAdd('note')}],'Hinzufügen');}
function addMarkerAt(ll,type){beginEdit();saveVec();const m={id:nid(),type,name:type==='note'?'Notiz':makeName(),lon:ll.lon*R2D,lat:ll.lat*R2D};world.markers.push(m);commitEdit();showInfo({kind:'marker',obj:m,edit:type==='note'});}
function showCtx(x,y){
  const ll=screenToLL(x,y);const h=hitTest(x,y);const items=[];let head='';
  if(h){const nm=objName(h);head=esc(nm);items.push({l:'✎ Öffnen & bearbeiten',f:()=>showInfo(h)});const g=geoEditButton(h);if(g)items.push({l:g.replace(/<[^>]+>/g,''),f:()=>{showInfo(h);geoEdit(h);renderInfo();}});items.push({l:'🗑 Löschen',f:()=>deleteEntity(h)},'-');}
  if(ll){const k=heightAtLL(ll),hh=world.height[k],land=hh>world.sea;const st=stateAtCell(k);
    if(!head)head=fmtCoord(ll.lon*R2D,ll.lat*R2D)+' · '+(land?(isLk(world.lake[k])?'See':BIOMES[world.biome[k]||autoBiome(hh,world.moist[k],(k/W)|0)].n):'Ozean');
    items.push({l:'ℹ Ortsinfo: Klima & Gelände',f:()=>showInfo({kind:'loc',ll})});
    if(st)items.push({l:'⚑ '+esc(st.name)+' öffnen',f:()=>showInfo({kind:'state',obj:st})});
    if(land){const lm=landAt(k);if(lm){items.push({l:'🏝 '+esc(landName(lm))+' öffnen',f:()=>showInfo({kind:'land',obj:lm})},{l:'🌊 Küste natürlich machen …',f:()=>{showInfo({kind:'land',obj:lm});coastDialog(lm);}});}}
    items.push('-',{l:'🏠 Ort hier gründen',f:()=>addMarkerAt(ll,settings.markerType)},{l:'📜 Notiz hier anheften',f:()=>addMarkerAt(ll,'note')},{l:'🅰 Beschriftung hier',f:()=>labelDialog(null,ll)},'-',
      {l:'⛰ Höhenkarte hier bearbeiten',f:()=>{const p=[ll.lon*R2D,ll.lat*R2D];focusOn(p[0],p[1]);hmEditor();}},{l:'⌖ Hierhin zoomen',f:()=>focusOn(ll.lon*R2D,ll.lat*R2D)});}
  if(!items.length)return;popover([x+4,y+4],items,head);
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#ctx')&&!e.target.closest('#qbar [data-q=add]'))hideCtx();if(!e.target.closest('#search')&&!e.target.closest('#qbar [data-q=search]'))closeSearch();},true);

/* ---------- Suche ---------- */
let srIdx=0,srRes=[];
function openSearch(){const el=$('#search');if(el.classList.contains('on')){closeSearch();return;}el.classList.add('on');el.style.zIndex=++zTop;const i=el.querySelector('input');i.value='';renderSearch('');i.focus();updQbar();}
function closeSearch(){const el=$('#search');if(!el.classList.contains('on'))return;el.classList.remove('on');updQbar();}
function renderSearch(q){q=q.trim().toLowerCase();const el=$('#srlist');
  const all=allEntities().map(e=>({e,n:objName(e)}));
  srRes=q?all.filter(x=>x.n.toLowerCase().includes(q)||(x.e.obj.desc||'').toLowerCase().includes(q)).sort((a,b)=>(b.n.toLowerCase().startsWith(q)?1:0)-(a.n.toLowerCase().startsWith(q)?1:0)||a.n.localeCompare(b.n,'de')).slice(0,14):all.filter(x=>x.e.obj.desc).slice(0,8);
  srIdx=0;const lab=e=>e.kind==='state'?'Reich':e.kind==='marker'?typeName(e.obj.type):e.kind==='label'?'Beschriftung':e.kind==='lake'?'See':e.kind==='land'?landType(e.obj,landCompOf(e.obj)):(e.obj.type==='river'?'Fluss':'Straße');
  el.innerHTML=srRes.length?srRes.map((x,i)=>`<button class="sr ${i===0?'on':''}" data-i="${i}"><span>${esc(x.n)}</span><small>${lab(x.e)}${x.e.obj.desc?' · 📜':''}</small></button>`).join(''):`<div class="hint" style="padding:8px">${q?'Nichts gefunden.':'Tippe einen Namen – Orte, Reiche, Flüsse, Seen, Texte.'}</div>`;
  el.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>pickSearch(+b.dataset.i));}
function pickSearch(i){const x=srRes[i];if(!x)return;closeSearch();const p=objPos(x.e);if(p)focusOn(p[0],p[1]);showInfo(x.e);}

/* ---------- Hover-Hervorhebung ---------- */
function drawHover(){
  const h=ttHit;if(!h||!h.obj||tool!=='view'||editMode||stroke)return;ctx.save();ctx.strokeStyle='rgba(224,169,74,.9)';ctx.lineWidth=2.5;
  if(h.kind==='marker'){for(const [x,y] of projAll(h.obj.lon,h.obj.lat)){ctx.beginPath();ctx.arc(x,y,MT_BASE[h.obj.type]*clamp(Math.sqrt(pxPerMapPx())*1.1,0.7,2.6)+5,0,TAU);ctx.stroke();}}
  else if(h.kind==='line'){const sp=lineScreen(h.obj);ctx.globalAlpha=0.55;ctx.lineWidth=7;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();let pen=false;for(const q of sp){if(!q){pen=false;continue;}pen?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);pen=true;}ctx.stroke();}
  else if(h.kind==='label'){const fs=Math.min(140,h.obj.size*pxPerMapPx());ctx.font=`600 ${fs}px Cinzel, Georgia, serif`;const w=ctx.measureText(h.obj.text.toUpperCase()).width*1.15;for(const [x,y] of projAll(h.obj.lon,h.obj.lat)){ctx.setLineDash([5,4]);ctx.strokeRect(x-w/2-6,y-fs/2-5,w+12,fs+10);}}
  ctx.restore();}

/* ---------- Speicheranzeige ---------- */
function setSaveState(s){const el=$('#saved');if(!el)return;el.dataset.s=s;el.textContent=s==='saved'?'✓ gesichert':s==='saving'?'… sichert':'● ungesichert';
  el.title=s==='saved'?'Automatisch in diesem Browser gesichert. Dauerhaft: Menü → Datei':'Änderungen werden gleich automatisch gesichert';}

/* ---------- Modus-Anzeige beim Malen ---------- */
const _rEB2=renderEditBar;
renderEditBar=function(){
  _rEB2();if(editMode||ADD_TOOLS[tool])return;const el=$('#editbar');
  if(!isBrush(tool)){el.classList.remove('on');updQbar&&updQbar();return;}
  const nm=tool==='tectPaint'?'Platte malen: '+((selPlate()||{}).name||''):tool==='biome'?'Biom zuweisen: '+(settings.biome===LAKE_ID?'See':settings.biome?BIOMES[settings.biome].n:'Auto (Klima)'):(HM_TOOLS.find(t=>t[0]===tool)||[0,'Malen'])[1];
  el.innerHTML=`<div class="eb-r"><span class="eb-t" style="margin:0">🖌 <b>${esc(nm)}</b></span><label class="eb-sl">Pinsel <input type="range" min="0.3" max="30" step="0.1" value="${settings.size}" id="ebsz2"></label><button class="btn" id="ebend">Beenden</button></div>`;
  el.classList.add('on');el.querySelector('#ebsz2').oninput=e=>{settings.size=+e.target.value;req();};
  el.querySelector('#ebend').onclick=()=>{if(DLG.hm)closeDlg('hm');else if(DLG.bio){setTool('view');DLG.bio.render(DLG.bio.body);}else setTool('view');};
  updQbar&&updQbar();
};

