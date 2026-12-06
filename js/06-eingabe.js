'use strict';
/* =========================================================
   Pinsel
   ========================================================= */
const BRUSH_TOOLS=['raise','lower','smooth','flatten','land','ocean','coast','biome','state','lakeAdd','lakeDel','tectPaint'];
const isBrush=t=>BRUSH_TOOLS.includes(t);
function brushCells(lat0,lon0,r,fn){
  const sl0=Math.sin(lat0),cl0=Math.cos(lat0),cosr=Math.cos(r),cL=Math.cos(lon0),sL=Math.sin(lon0);
  const j0=Math.max(0,Math.floor((PI/2-(lat0+r))/PI*H)),j1=Math.min(H-1,Math.floor((PI/2-(lat0-r))/PI*H));
  const full=Math.abs(lat0)+r>=PI/2-1e-3;const half=full?PI:Math.asin(Math.min(1,Math.sin(r)/cl0));
  const ni=full?W:Math.min(W,Math.ceil(half/TAU*W)*2+4);const is=full?0:Math.floor((lon0-half+PI)/TAU*W)-2;
  for(let j=j0;j<=j1;j++){
    saveRow(j);const a=sl0*sinLat[j],b=cl0*cosLat[j],base=j*W;
    for(let n=0;n<ni;n++){const i=((is+n)%W+W)%W;const dot=a+b*(cosLon[i]*cL+sinLon[i]*sL);if(dot<=cosr)continue;
      const d=Math.acos(Math.min(1,dot))/r;const f=(1-d*d);fn(base+i,f*f,j,i);}
  }
  markDirty(j0-1,j1+1);
}
function dab(ll,pr){
  const hg=world.height,sea=world.sea,det=world.detail,lk=world.lake;const r=Math.max(0.25,brushRadiusDeg(pr))*D2R;
  const st=settings.strength/100*(settings.pStr&&pr!=null?clamp(pr*1.3,0.08,1):1);const ro=settings.rough;
  const T=(stroke&&stroke.tool)||tool;
  switch(T){
    case 'raise':brushCells(ll.lat,ll.lon,r,(k,f)=>{const m=Math.max(-0.4,1+ro*det[k]/127*1.8);hg[k]=Math.min(1,hg[k]+st*0.032*f*m);if(f>0.3)lk[k]=0;});break;
    case 'lower':brushCells(ll.lat,ll.lon,r,(k,f)=>{const m=Math.max(-0.4,1+ro*det[k]/127*1.8);hg[k]=Math.max(-1,hg[k]-st*0.032*f*m);});break;
    case 'smooth':brushCells(ll.lat,ll.lon,r,(k,f,j,i)=>{const l=i>0?k-1:k+W-1,rr=i<W-1?k+1:k-W+1,u=j>0?k-W:k,d=j<H-1?k+W:k;const av=(hg[l]+hg[rr]+hg[u]+hg[d])*0.25;hg[k]+=(av-hg[k])*Math.min(1,f*st*0.9);});break;
    case 'flatten':{const t=stroke.target;brushCells(ll.lat,ll.lon,r,(k,f)=>{hg[k]+=(t-hg[k])*Math.min(1,f*st*0.5);});break;}
    case 'land':brushCells(ll.lat,ll.lon,r,(k,f)=>{const t=sea+0.035+Math.max(0,ro*det[k]/127)*0.06;if(hg[k]<t)hg[k]+=(t-hg[k])*Math.min(1,f*st*1.6);if(f>0.3)lk[k]=0;});break;
    case 'ocean':brushCells(ll.lat,ll.lon,r,(k,f)=>{const t=sea-0.14-Math.abs(det[k]/127)*0.05*ro;if(hg[k]>t)hg[k]+=(t-hg[k])*Math.min(1,f*st*1.6);if(f>0.3)lk[k]=0;});break;
    case 'biome':{const b=settings.biome,bi=world.biome;brushCells(ll.lat,ll.lon,r,(k,f)=>{if(f>0.12){if(b===LAKE_ID){if(hg[k]>sea)lk[k]=2;}else{bi[k]=b;lk[k]=0;}}});break;}
    case 'tectPaint':paintTect(ll,r);break;
    case 'coast':{const s0=stroke;if(!s0)break;const cw=s0.cw||(s0.cw=new Float32Array(N));(s0.dabs||(s0.dabs=[])).push([ll.lon,ll.lat,r]);brushCells(ll.lat,ll.lon,r,(k,f)=>{if(f>cw[k])cw[k]=f;});break;}
    case 'lakeAdd':brushCells(ll.lat,ll.lon,r,(k,f)=>{if(f>0.12&&hg[k]>sea)lk[k]=2;});break;
    case 'lakeDel':brushCells(ll.lat,ll.lon,r,(k,f)=>{if(f>0.12&&isLk(lk[k]))lk[k]=3;});break;
    case 'state':{const s=stroke&&stroke.stateVal!==undefined?stroke.stateVal:settings.stateSel,only=stroke&&stroke.onlyFrom,so=world.state;brushCells(ll.lat,ll.lon,r,(k,f)=>{if(f>0.12&&(hg[k]>sea||s===0)&&(!only||so[k]===only))so[k]=s;});break;}
  }
}
function heightAtLL(ll){const j=clamp(Math.floor((PI/2-ll.lat)/PI*H),0,H-1),i=((Math.floor((ll.lon+PI)/TAU*W)%W)+W)%W;return j*W+i;}

/* =========================================================
   Eingabe: Stift, Finger, Maus
   ========================================================= */
const ptrs=new Map();let penSeen=false,gesture=null,nav=null,stroke=null,spaceDown=false;
function pos(e){const r=c2d.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
function pressureOf(e){return e.pointerType==='pen'?(e.pressure||0.5):null;}
c2d.addEventListener('contextmenu',e=>e.preventDefault());
c2d.addEventListener('pointerdown',e=>{
  e.preventDefault();closeMenu();
  try{c2d.setPointerCapture(e.pointerId);}catch(_){}
  const p=pos(e);ptrs.set(e.pointerId,{x:p.x,y:p.y,type:e.pointerType});
  if(e.pointerType==='pen'&&!penSeen){penSeen=true;if(settings.fingerDraw){settings.fingerDraw=false;renderSide();toast('Apple Pencil erkannt – Finger bewegen & zoomen jetzt nur noch die Ansicht.');}}
  const touches=[...ptrs.entries()].filter(([,q])=>q.type==='touch');
  const onArrow=tool==='tectMove'&&!editMode?tectArrowAt(p):null;
  if(e.pointerType==='touch'){
    if(touches.length>=2){if(stroke&&stroke.ptype==='touch')cancelStroke();nav=null;if(nav)clearTimeout(nav.lp);startGesture(touches);return;}
    if((!settings.fingerDraw&&!onArrow)||((tool==='hand'||tool==='view')&&!editMode)){nav={id:e.pointerId,x:p.x,y:p.y,sx:p.x,sy:p.y,t:performance.now(),touch:true};armLongPress();return;}
  }
  if(e.pointerType==='mouse'&&(e.button===1||e.button===2||spaceDown)){nav={id:e.pointerId,x:p.x,y:p.y,sx:p.x,sy:p.y,t:0,orbit:mode==='relief'&&(e.button===2||e.button===1),ctx:e.button===2&&!spaceDown};return;}
  if(stroke)return;
  if(tool==='tectMove'&&!editMode&&!onArrow){nav={id:e.pointerId,x:p.x,y:p.y,sx:p.x,sy:p.y,t:0,orbit:mode==='relief'&&e.pointerType==='mouse'&&(e.altKey||e.ctrlKey||e.shiftKey)};if(e.pointerType!=='mouse')armLongPress();return;}
  if(tool==='tectMove'&&onArrow)stroke={id:e.pointerId,ptype:e.pointerType,tool:'tectMove',last:null,sx:p.x,sy:p.y,moved:0,hitArrow:onArrow};
  if(editMode){startEditStroke(e,p);return;}
  if(tool==='hand'||tool==='view'){nav={id:e.pointerId,x:p.x,y:p.y,sx:p.x,sy:p.y,t:performance.now(),orbit:mode==='relief'&&e.pointerType==='mouse'&&(e.altKey||e.ctrlKey||e.shiftKey)};if(e.pointerType==='pen')armLongPress();if(tool==='view')c2d.style.cursor='grabbing';return;}
  startStroke(e,p);
});
c2d.addEventListener('pointermove',e=>{
  const p=pos(e);const q=ptrs.get(e.pointerId);if(q){q.x=p.x;q.y=p.y;}
  if(e.pointerType!=='touch'){hover={x:p.x,y:p.y,pr:pressureOf(e)};if(!e.buttons&&!stroke){hoverTip(p);gridHoverAt(p);}else updStatus(p);req();}
  if(gesture){const ts=gesture.ids.map(id=>ptrs.get(id));if(ts[0]&&ts[1])updGesture(ts);return;}
  if(nav&&nav.id===e.pointerId){const dx=p.x-nav.x,dy=p.y-nav.y;nav.x=p.x;nav.y=p.y;if(nav.orbit){relOrbit(dx,dy);req();}else if(mode==='relief'){relGrab(p.x-dx,p.y-dy,p.x,p.y);req();}else panBy(dx,dy);return;}
  if(stroke&&stroke.id===e.pointerId){const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];for(const ce of (evs.length?evs:[e]))moveStroke(ce,pos(ce));req();}
});
function armLongPress(){const n=nav;n.lp=setTimeout(()=>{if(nav===n&&!gesture&&Math.hypot(n.x-n.sx,n.y-n.sy)<8){n.lpFired=true;if(navigator.vibrate)try{navigator.vibrate(15);}catch(_){}showCtx(n.x,n.y);}},550);}
function endPtr(e){
  ptrs.delete(e.pointerId);
  if(gesture&&gesture.ids.includes(e.pointerId)){gesture=null;const rest=[...ptrs.entries()].filter(([,q])=>q.type==='touch');if(rest.length===1)nav={id:rest[0][0],x:rest[0][1].x,y:rest[0][1].y,fromGesture:true};}
  if(nav&&nav.id===e.pointerId){clearTimeout(nav.lp);const mv=Math.hypot(nav.x-nav.sx,nav.y-nav.sy);if(nav.lpFired){nav=null;return;}if(nav.ctx&&mv<5){showCtx(nav.x,nav.y);nav=null;return;}if(nav.t&&!nav.fromGesture&&Math.hypot(nav.x-nav.sx,nav.y-nav.sy)<8&&performance.now()-nav.t<450)tapInfo(nav.x,nav.y,tool==='hand'||tool==='info'||tool==='view');if(tool==='view')c2d.style.cursor='grab';nav=null;}
  if(stroke&&stroke.id===e.pointerId)endStroke(e);
  if(e.pointerType==='pen'&&e.type!=='pointerleave'){}
}
c2d.addEventListener('pointerup',endPtr);c2d.addEventListener('pointercancel',endPtr);
c2d.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch'&&!stroke){hover=null;req();}});
c2d.addEventListener('wheel',e=>{e.preventDefault();const p=pos(e);let d=e.deltaY;if(e.deltaMode===1)d*=16;const f=Math.exp(-d*(e.ctrlKey?0.01:0.0016));
  if(mode==='relief'&&e.shiftKey){relAnimStop();rel.pitch=clamp(rel.pitch-(e.deltaY||e.deltaX)*0.0025,0.22,1.55);req();return;}
  if(mode==='relief'&&e.altKey){relAnimStop();rel.yaw+=(e.deltaY||e.deltaX)*0.003;req();return;}
  if(!e.ctrlKey&&Math.abs(e.deltaX)>Math.abs(e.deltaY)*1.5&&e.deltaMode===0){panBy(-e.deltaX,-e.deltaY);return;}
  zoomAt(p.x,p.y,f);},{passive:false});
document.addEventListener('gesturestart',e=>e.preventDefault());
document.addEventListener('dblclick',e=>e.preventDefault());
c2d.addEventListener('dblclick',e=>{if(tool!=='view'||editMode)return;const p=pos(e);if(mode==='relief'){const g=relGround(p.x,p.y);if(g){animRel({tx:(((mesh.cx||0)+g.x)%W+W)%W,ty:clamp((mesh.cy||0)+g.z,0,H),dist:clamp(rel.dist*(e.shiftKey?2:0.5),10,700)},500);}return;}zoomAt(p.x,p.y,e.shiftKey?0.5:2);});

function panBy(dx,dy){
  if(mode==='2d'){cam.x-=dx/cam.s;cam.y-=dy/cam.s;clampCam();}
  else if(mode==='relief')relPan(dx,dy);
  else{const R=globeR();globe.yaw+=dx/R;globe.pitch=clamp(globe.pitch+dy/R,-1.5,1.5);}
  req();
}
function zoomAt(x,y,f){
  if(mode==='2d'){const bx=(x-vw/2)/cam.s+cam.x,by=(y-vh/2)/cam.s+cam.y;cam.s=clamp(cam.s*f,minS()*0.8,48);cam.x=bx-(x-vw/2)/cam.s;cam.y=by-(y-vh/2)/cam.s;clampCam();}
  else if(mode==='relief')relZoom(x,y,f);
  else{globe.zoom=clamp(globe.zoom*f,0.5,14);}
  req();
}
function startGesture(ts){const a=ts[0][1],b=ts[1][1];gesture={ids:[ts[0][0],ts[1][0]],mx:(a.x+b.x)/2,my:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)||1,ang:Math.atan2(b.y-a.y,b.x-a.x)};}
function updGesture([a,b]){const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,d=Math.hypot(a.x-b.x,a.y-b.y)||1;
  const ang=Math.atan2(b.y-a.y,b.x-a.x);let da=ang-gesture.ang;if(da>PI)da-=TAU;if(da<-PI)da+=TAU;
  if(mode==='relief'){relAnimStop();const ddy=my-gesture.my,ddx=mx-gesture.mx,dr=d/gesture.d;
    gesture.acc=(gesture.acc||0)+Math.abs(ddy);gesture.accX=(gesture.accX||0)+Math.abs(ddx)+Math.abs(dr-1)*200+Math.abs(da)*150;
    if(gesture.acc>gesture.accX*1.4&&gesture.acc>12){rel.pitch=clamp(rel.pitch+ddy*0.006,0.22,1.55);}
    else{rel.yaw+=da;relGrab(gesture.mx,gesture.my,mx,my);relZoom(mx,my,dr);}
    gesture.mx=mx;gesture.my=my;gesture.d=d;gesture.ang=ang;req();return;}
  panBy(mx-gesture.mx,my-gesture.my);zoomAt(mx,my,d/gesture.d);gesture.mx=mx;gesture.my=my;gesture.d=d;gesture.ang=ang;}

function startStroke(e,p){
  if(typeof driftRun!=='undefined'&&driftRun){toast('Während der Drift-Simulation ist Malen gesperrt');return;}
  const ll=screenToLL(p.x,p.y);const pr=pressureOf(e);
  if(!stroke)stroke={id:e.pointerId,ptype:e.pointerType,tool,last:null,sx:p.x,sy:p.y,moved:0};
  if(tool.startsWith('grid')){stroke.tool=tool;gridStroke('down',p,stroke);req();return;}
  if(tool==='tectMove'){const ha=stroke.hitArrow;const P=ha&&world.tect.plates.find(x=>x.id===ha.id);stroke.plate=P;stroke.ll0=ha?{lon:ha.c[0],lat:ha.c[1]}:null;stroke.st=ha?ha.st:null;if(P){tectSel=P.id;tectChanged();beginEdit();saveVec();}req();return;}
  if(isBrush(tool)){beginEdit();if(tool==='tectPaint')saveVec();if(ll){if(tool==='flatten')stroke.target=world.height[heightAtLL(ll)];dab(ll,pr);stroke.last=ll;}
    else if(tool==='flatten')stroke.target=world.sea+0.05;}
  else if(tool==='river'||tool==='road'){if(!ll){stroke=null;return;}stroke.lineType=tool;stroke.w=tool==='river'?settings.lineW:settings.roadW;stroke.pts=[ll.lon*R2D,ll.lat*R2D];stroke.lastXY=p;}
  else if(tool==='select'){const h=hitTest(p.x,p.y);stroke.hit=h;selObj=h?h.obj:null;if(h&&(h.kind==='marker'||h.kind==='label')){beginEdit();saveVec();}req();}
  req();
}
function moveStroke(e,p){
  if(!stroke)return;stroke.moved=Math.max(stroke.moved,Math.hypot(p.x-stroke.sx,p.y-stroke.sy));
  if(stroke.edit&&moveEditStroke(e,p))return;
  if(stroke.tool&&stroke.tool.startsWith('grid')){stroke.lastP=p;gridStroke('move',p,stroke);return;}
  const ll=screenToLL(p.x,p.y);const pr=pressureOf(e);
  if(stroke.tool==='tectMove'){const P=stroke.plate;if(P&&ll&&stroke.ll0&&stroke.moved>6){P.heading=Math.round(bearing(stroke.ll0,ll));P.speed=+clamp(Math.hypot(p.x-stroke.st[0],p.y-stroke.st[1])/90,0.05,2.5).toFixed(2);tectChanged();}return;}
  if(isBrush(stroke.tool)){
    if(!ll){stroke.last=null;return;}
    if(!stroke.last){dab(ll,pr);stroke.last=ll;return;}
    const a=stroke.last;let dlon=ll.lon-a.lon;if(dlon>PI)dlon-=TAU;if(dlon<-PI)dlon+=TAU;
    const dist=Math.acos(clamp(Math.sin(a.lat)*Math.sin(ll.lat)+Math.cos(a.lat)*Math.cos(ll.lat)*Math.cos(dlon),-1,1));
    const r=Math.max(0.25,brushRadiusDeg(pr))*D2R;const step=Math.max(r*0.28,0.15*D2R);
    if(dist<step)return;const n=Math.floor(dist/step);
    for(let s=1;s<=n;s++){const t=s/n*(n*step/dist);dab({lat:a.lat+(ll.lat-a.lat)*t,lon:a.lon+dlon*t},pr);}
    const t=n*step/dist;stroke.last={lat:a.lat+(ll.lat-a.lat)*t,lon:a.lon+dlon*t};
  }else if(stroke.pts){
    if(!ll||Math.hypot(p.x-stroke.lastXY.x,p.y-stroke.lastXY.y)<4)return;stroke.lastXY=p;
    let lon=ll.lon*R2D;const pl=stroke.pts[stroke.pts.length-2];while(lon-pl>180)lon-=360;while(pl-lon>180)lon+=360;stroke.pts.push(lon,ll.lat*R2D);
  }else if(stroke.tool==='select'&&stroke.hit&&(stroke.hit.kind==='marker'||stroke.hit.kind==='label')&&stroke.moved>6&&ll){
    stroke.hit.obj.lon=ll.lon*R2D;stroke.hit.obj.lat=ll.lat*R2D;
  }
}
function endStroke(e){
  const s=stroke;stroke=null;if(!s)return;
  if(s.edit){endEditStroke(s);req();return;}
  if(s.tool&&s.tool.startsWith('grid')){gridStroke('up',s.lastP||{x:s.sx,y:s.sy},s);req();return;}
  if(s.tool==='tectMove'){if(s.plate&&s.moved>6){commitEdit();toast(s.plate.name+': '+s.plate.heading+'° '+COMPASS[Math.round(s.plate.heading/45)%8]+' · '+cmYr(s.plate.speed));}else cur=null;if(DLG.tect)DLG.tect.render(DLG.tect.body);req();return;}
  if(isBrush(s.tool)){if(s.tool==='coast'&&s.cw){saveVec();const n=naturalizeCoast({comp:null,wgt:s.cw,R:coastOpt.R,rough:coastOpt.rough,seed:Date.now()+':'+Math.random()});landReanchor();if(!n)toast('Hier liegt keine Küste – male über die Küstenlinie');}commitEdit();}
  else if(s.pts){if(s.pts.length>=4){beginEdit();saveVec();const L={id:nid(),type:s.lineType,pts:chaikin(s.pts),w:s.w};world.lines.push(L);commitEdit();ovDirty=true;afterAdd();showInfo({kind:'line',obj:L});}}
  else if((s.tool==='marker'||s.tool==='note')&&s.moved<12){const ll=screenToLL(s.sx,s.sy);if(ll){beginEdit();saveVec();const m={id:nid(),type:s.tool==='note'?'note':settings.markerType,name:s.tool==='note'?'Notiz':makeName(),lon:ll.lon*R2D,lat:ll.lat*R2D};world.markers.push(m);commitEdit();afterAdd();showInfo({kind:'marker',obj:m,edit:s.tool==='note'});}}
  else if(s.tool==='info'&&s.moved<12){tapInfo(s.sx,s.sy,true);}
  else if(s.tool==='text'&&s.moved<12){const ll=screenToLL(s.sx,s.sy);if(ll){labelDialog(null,ll);afterAdd();}}
  else if(s.tool==='select'){
    if(s.hit&&(s.hit.kind==='marker'||s.hit.kind==='label')&&s.moved>6){commitEdit();}
    else{cur=null;if(s.moved<=6)tapInfo(s.sx,s.sy,true);}
  }
  req();
}
function cancelStroke(){if(!stroke)return;if(cur){applyEntry(cur);cur=null;}stroke=null;req();}

/* ---------- Treffer-Test ---------- */
function hitTest(x,y,light){
  let best=null,bd=1e9;
  if(layers.markers)for(const m of world.markers)for(const [px,py] of projAll(m.lon,m.lat)){const d=Math.hypot(px-x,py-y);if(d<18&&d<bd){bd=d;best={kind:'marker',obj:m};}}
  if(best)return best;
  if(layers.labels){const pxm=pxPerMapPx();for(const L of world.labels){const fs=L.size*pxm;if(fs<5)continue;const w=fs*0.85*L.text.length+10;for(const [px,py] of projAll(L.lon,L.lat)){if(Math.abs(px-x)<w/2&&Math.abs(py-y)<fs*0.7+6)return {kind:'label',obj:L};}}}
  for(const L of world.lines){if(L.type==='river'&&!layers.rivers)continue;if(L.type==='road'&&!layers.roads)continue;
    const p=L.pts;if(mode==='2d'){const s=cam.s,ox=vw/2-cam.x*s,oy=vh/2-cam.y*s;
      for(let k=-2;k<=2;k++){let px0=null,py0=null;for(let i=0;i<p.length;i+=2){const px=ox+((p[i]+180)/360*W+k*W)*s,py=oy+(90-p[i+1])/180*H*s;if(px0!==null&&segD(x,y,px0,py0,px,py)<9)return {kind:'line',obj:L};px0=px;py0=py;}}}
    else{let pr=null;for(let i=0;i<p.length;i+=2){const q=projAll(p[i],p[i+1])[0];if(pr&&q&&segD(x,y,pr[0],pr[1],q[0],q[1])<9)return {kind:'line',obj:L};pr=q;}}}
  {const ll=screenToLL(x,y);if(ll){const k=heightAtLL(ll);if(world.height[k]>world.sea&&isLk(world.lake[k])){if(light)return {kind:'lake',obj:null};const o=lakeAt(k);if(o)return {kind:'lake',obj:o};}}}
  return null;
}
function segD(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;let t=l?((px-ax)*dx+(py-ay)*dy)/l:0;t=clamp(t,0,1);return Math.hypot(px-ax-dx*t,py-ay-dy*t);}

