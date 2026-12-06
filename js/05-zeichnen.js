'use strict';
/* =========================================================
   Vektor-Ebenen zeichnen
   ========================================================= */
function riverColor(){return settings.style==='pergament'?'#5b7f96':settings.style==='hoehen'?'#3c74ad':'#4581b6';}
function strokeLines(c,toXY,pxm,list){
  c.lineCap='round';c.lineJoin='round';
  for(const L of (list||world.lines)){
    if(L.type==='river'&&!layers.rivers)continue;if(L.type==='road'&&!layers.roads)continue;
    const p=L.pts,n=p.length/2;if(n<2)continue;
    if(L.type==='river'){c.strokeStyle=riverColor();c.setLineDash([]);let [x0,y0]=toXY(p[0],p[1]);
      for(let i=1;i<n;i++){const [x1,y1]=toXY(p[2*i],p[2*i+1]);c.lineWidth=Math.max(0.6,(L.ws?L.ws[i]:L.w*(0.28+0.72*i/(n-1)))*pxm);c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke();x0=x1;y0=y1;}}
    else{const lw=Math.max(0.8,L.w*pxm*0.7);c.strokeStyle='#6d4a2c';c.lineWidth=lw;c.setLineDash([lw*3,lw*2]);c.beginPath();for(let i=0;i<n;i++){const [x,y]=toXY(p[2*i],p[2*i+1]);i?c.lineTo(x,y):c.moveTo(x,y);}c.stroke();c.setLineDash([]);}
  }
}
function drawGraticule(c,toXY,lw){
  c.strokeStyle='rgba(30,40,55,.28)';c.lineWidth=lw;c.beginPath();
  for(let lo=-180;lo<=180;lo+=15){for(let la=-90;la<=90;la+=3){const [x,y]=toXY(lo,la);la===-90?c.moveTo(x,y):c.lineTo(x,y);}}
  for(let la=-75;la<=75;la+=15){for(let lo=-180;lo<=180;lo+=3){const [x,y]=toXY(lo,la);lo===-180?c.moveTo(x,y):c.lineTo(x,y);}}
  c.stroke();
  c.strokeStyle='rgba(150,40,30,.35)';c.beginPath();for(let lo=-180;lo<=180;lo+=3){const [x,y]=toXY(lo,0);lo===-180?c.moveTo(x,y):c.lineTo(x,y);}c.stroke();
}
function drawMarkerIcon(c,x,y,type,r){
  c.lineWidth=Math.max(1,r*0.32);c.strokeStyle='#23190f';
  switch(type){
    case 'capital':c.fillStyle='#fffaf0';c.beginPath();c.arc(x,y,r,0,TAU);c.fill();c.stroke();c.fillStyle='#b3342b';c.beginPath();c.arc(x,y,r*0.48,0,TAU);c.fill();break;
    case 'town':c.fillStyle='#fffaf0';c.beginPath();c.arc(x,y,r,0,TAU);c.fill();c.stroke();break;
    case 'village':c.fillStyle='#23190f';c.beginPath();c.arc(x,y,r,0,TAU);c.fill();break;
    case 'castle':{const w=r*1.7,h=r*1.6;c.fillStyle='#e9e2d4';c.beginPath();c.moveTo(x-w/2,y+h/2);c.lineTo(x-w/2,y-h/2);c.lineTo(x-w/6,y-h/2);c.lineTo(x-w/6,y-h/4);c.lineTo(x+w/6,y-h/4);c.lineTo(x+w/6,y-h/2);c.lineTo(x+w/2,y-h/2);c.lineTo(x+w/2,y+h/2);c.closePath();c.fill();c.stroke();break;}
    case 'port':c.fillStyle='#e6f1f8';c.beginPath();c.arc(x,y,r,0,TAU);c.fill();c.strokeStyle='#1f4f73';c.stroke();c.fillStyle='#1f4f73';c.beginPath();c.arc(x,y,r*0.4,0,TAU);c.fill();break;
    case 'temple':c.fillStyle='#f3e7c4';c.beginPath();c.moveTo(x,y-r*1.15);c.lineTo(x+r,y+r*0.8);c.lineTo(x-r,y+r*0.8);c.closePath();c.fill();c.stroke();break;
    case 'note':{const w=r*1.5,h=r*1.8;c.fillStyle='#f4e3b0';c.strokeStyle='#6b4a1c';c.beginPath();c.rect(x-w/2,y-h/2,w,h);c.fill();c.stroke();c.lineWidth=Math.max(0.8,r*0.18);c.beginPath();for(let q=1;q<=3;q++){c.moveTo(x-w/2+w*0.2,y-h/2+h*q/4);c.lineTo(x+w/2-w*0.2,y-h/2+h*q/4);}c.stroke();break;}
    case 'dungeon':c.strokeStyle='#7d1c14';c.lineWidth=Math.max(1.5,r*0.45);c.beginPath();c.moveTo(x-r,y-r);c.lineTo(x+r,y+r);c.moveTo(x+r,y-r);c.lineTo(x-r,y+r);c.stroke();break;
    default:c.fillStyle='#f6d36b';c.beginPath();c.moveTo(x,y-r*1.2);c.lineTo(x+r,y);c.lineTo(x,y+r*1.2);c.lineTo(x-r,y);c.closePath();c.fill();c.stroke();
  }
}
let selObj=null;
function drawObjects(c,proj,pxm){
  const zf=clamp(Math.sqrt(pxm)*1.1,0.7,2.6);
  if(layers.labels){
    c.textAlign='center';c.textBaseline='middle';
    for(const L of world.labels){
      const fs=L.size*pxm;if(fs<5)continue;if(mode==='relief'&&fs>90)continue;const fsz=Math.min(fs,mode==='relief'?60:140);
      c.font=`600 ${fsz}px Cinzel, Georgia, serif`;if('letterSpacing' in c)c.letterSpacing=(fsz*0.14)+'px';
      for(const [x,y,a] of proj(L.lon,L.lat)){c.globalAlpha=a*(L.auto?0.85:1);c.lineWidth=Math.max(2,fsz*0.16);c.strokeStyle='rgba(250,244,228,.55)';c.strokeText(L.text.toUpperCase(),x,y);c.fillStyle=L.color||'#3a2c1e';c.fillText(L.text.toUpperCase(),x,y);
        if(selObj===L){c.strokeStyle=getCss('--acc');c.lineWidth=2;const w=c.measureText(L.text.toUpperCase()).width;c.strokeRect(x-w/2-4,y-fsz/2-4,w+8,fsz+8);}}
    }
    if('letterSpacing' in c)c.letterSpacing='0px';c.globalAlpha=1;
    if(pxm>0.55)for(const L of world.lakes||[]){if(!L.name)continue;const fs=clamp(11*Math.sqrt(pxm),10,19);c.font=`italic 500 ${fs}px "EB Garamond", Georgia, serif`;
      for(const [x,y,a] of proj(L.lon,L.lat)){c.globalAlpha=a;c.lineWidth=3;c.strokeStyle='rgba(235,245,250,.75)';c.strokeText(L.name,x,y);c.fillStyle='#1f4f73';c.fillText(L.name,x,y);if(selObj===L){c.strokeStyle=getCss('--acc');c.lineWidth=2;c.strokeRect(x-c.measureText(L.name).width/2-4,y-fs/2-4,c.measureText(L.name).width+8,fs+8);}}}
    c.globalAlpha=1;
  }
  if(layers.markers){
    c.textAlign='left';c.textBaseline='middle';
    for(const m of world.markers){
      const r=MT_BASE[m.type]*zf;const show=pxm>=MT_SHOW[m.type];
      if(m.type==='village'&&pxm<0.6)continue;
      for(const [x,y,a] of proj(m.lon,m.lat)){
        c.globalAlpha=a;drawMarkerIcon(c,x,y,m.type,r);
        if(selObj===m){c.strokeStyle=getCss('--acc');c.lineWidth=2;c.beginPath();c.arc(x,y,r+5,0,TAU);c.stroke();}
        if(show&&m.name){const fs=clamp(10.5*Math.sqrt(pxm),10,20)*(m.type==='capital'?1.15:m.type==='village'?0.9:1);
          c.font=`${m.type==='capital'?600:500} ${fs}px "EB Garamond", Georgia, serif`;c.lineWidth=3;c.strokeStyle='rgba(255,250,238,.85)';c.strokeText(m.name,x+r+4,y);c.fillStyle='#1d150e';c.fillText(m.name,x+r+4,y);}
      }
    }
    c.globalAlpha=1;
  }
}
const cssCache={};function getCss(v){return cssCache[v]||(cssCache[v]=getComputedStyle(document.documentElement).getPropertyValue(v).trim());}

function draw2D(c,w,h,cm,opts){
  opts=opts||{};const s=cm.s,ox=w/2-cm.x*s,oy=h/2-cm.y*s;
  c.fillStyle='#0d1014';c.fillRect(0,0,w,h);
  c.imageSmoothingEnabled=true;if('imageSmoothingQuality' in c)c.imageSmoothingQuality=s>2?'low':'high';
  const k0=Math.floor(-ox/(W*s))-1,k1=Math.floor((w-ox)/(W*s))+1;
  for(let k=k0;k<=k1;k++){const x=ox+k*W*s;if(x>w||x+W*s<0)continue;c.drawImage(mapCanvas,x,oy,W*s,H*s);if(tectOn()&&world.tect&&!opts.proj){tectBound();c.drawImage(tectCanvas,x,oy,W*s,H*s);}if(gridOn()&&grid.ids&&!opts.proj){drawGridCanvas();c.drawImage(gridCanvas,x,oy,W*s,H*s);}if(!opts.proj&&lmHiOn()){const sm=c.imageSmoothingEnabled;c.imageSmoothingEnabled=false;c.drawImage(lmCanvas,x,oy,W*s,H*s);c.imageSmoothingEnabled=sm;}}
  for(let k=k0;k<=k1;k++){
    const tx=(lo,la)=>[ox+((lo+180)/360*W+k*W)*s,oy+(90-la)/180*H*s];
    if(layers.grid)drawGraticule(c,tx,1);
    strokeLines(c,tx,s);
  }
  const proj=opts.proj||projAll;
  drawObjects(c,proj,s);
}

/* =========================================================
   Haupt-Renderschleife
   ========================================================= */
let dirtyA=H,dirtyB=-1,rafP=false;
let hVer=0;
function markDirty(a,b){hVer++;dirtyA=Math.min(dirtyA,Math.max(0,a));dirtyB=Math.max(dirtyB,Math.min(H-1,b));req();}
function req(){if(!rafP){rafP=true;requestAnimationFrame(frame);}}
function fullRefresh(){rebuildStateColors();updateClimateRows();markDirty(0,H-1);ovDirty=true;texFull=true;$('#wname').value=world.name;renderSide();req();}
let hover=null;
function frame(){
  rafP=false;
  if(dirtyB>=dirtyA){const a=dirtyA,b=dirtyB;renderRows(a,b);mapCtx.putImageData(img,0,0,0,a,W,b-a+1);
    if(gl&&mode==='globe'&&!texFull){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texMap);gl.texSubImage2D(gl.TEXTURE_2D,0,0,a,W,b-a+1,gl.RGBA,gl.UNSIGNED_BYTE,pixU8.subarray(a*W*4,(b+1)*W*4));}
    else texFull=true;
    if(rgl&&mode==='relief'&&!rTexFull){rgl.activeTexture(rgl.TEXTURE0);rgl.bindTexture(rgl.TEXTURE_2D,rTexMap);rgl.texSubImage2D(rgl.TEXTURE_2D,0,0,a,W,b-a+1,rgl.RGBA,rgl.UNSIGNED_BYTE,pixU8.subarray(a*W*4,(b+1)*W*4));}
    else rTexFull=true;
    mesh.dirty=true;
    dirtyA=H;dirtyB=-1;}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  if(mode!=='2d'){
    ctx.clearRect(0,0,vw,vh);
    if(mode==='relief'){const cs=$('#rcomp svg');if(cs)cs.style.transform=`rotate(${rel.yaw}rad)`;if(rgl)drawRelief();else{ctx.fillStyle='#ccc';ctx.font='15px Inter';ctx.textAlign='center';ctx.fillText('Die Reliefansicht braucht WebGL, das hier nicht verfügbar ist.',vw/2,vh/2);}}
    else if(gl)drawGlobe();else{ctx.fillStyle='#ccc';ctx.font='15px Inter';ctx.textAlign='center';ctx.fillText('Der Globus braucht WebGL, das hier nicht verfügbar ist.',vw/2,vh/2);}
    drawObjects(ctx,projAll,pxPerMapPx());
    if(stroke&&stroke.pts&&stroke.pts.length>=4){ctx.save();const L={type:stroke.lineType,pts:stroke.pts,w:stroke.w};
      ctx.lineCap='round';ctx.strokeStyle=L.type==='river'?riverColor():'#6d4a2c';ctx.lineWidth=Math.max(1.5,L.w*pxPerMapPx()*0.8);ctx.beginPath();let pen=false;
      for(let i=0;i<L.pts.length;i+=2){const p=projAll(L.pts[i],L.pts[i+1])[0];if(!p){pen=false;continue;}pen?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]);pen=true;}ctx.stroke();ctx.restore();}
  }else{
    draw2D(ctx,vw,vh,cam);
    if(stroke&&stroke.pts&&stroke.pts.length>=4){const s=cam.s,ox=vw/2-cam.x*s,oy=vh/2-cam.y*s;for(const k of [-1,0,1])strokeLines(ctx,(lo,la)=>[ox+((lo+180)/360*W+k*W)*s,oy+(90-la)/180*H*s],s,[{type:stroke.lineType,pts:stroke.pts,w:stroke.w}]);}
  }
  drawEditOverlay();drawGridPreview();drawTectArrows();drawHover();drawCoastStroke();drawCursor();updQbar();
}
function drawCoastStroke(){if(!stroke||stroke.tool!=='coast'||!stroke.dabs)return;ctx.save();ctx.fillStyle='rgba(120,200,255,.16)';ctx.beginPath();
  for(const [lon,lat,r] of stroke.dabs)for(const [x,y] of projAll(lon*R2D,lat*R2D)){const ry=mode==='2d'?r/PI*H*cam.s:r*globeR(),rx=mode==='2d'?Math.min(W*cam.s,r/TAU*W*cam.s/Math.max(0.06,Math.cos(lat))):ry;ctx.moveTo(x+rx,y);ctx.ellipse(x,y,rx,ry,0,0,TAU);}
  ctx.fill();ctx.restore();}
function brushRadiusDeg(pr){return settings.size*(settings.pSize&&pr!=null?(0.25+0.75*pr):1);}
function drawCursor(){
  if(!hover||!(editBrush()||(!editMode&&isBrush(tool))))return;const ll=screenToLL(hover.x,hover.y);if(!ll)return;
  const r=brushRadiusDeg(hover.pr)*D2R;ctx.save();ctx.lineWidth=1.5;ctx.strokeStyle='rgba(255,255,255,.85)';ctx.setLineDash([4,3]);
  if(mode==='2d'){const ry=r/PI*H*cam.s,rx=r/TAU*W*cam.s/Math.max(0.06,Math.cos(ll.lat));ctx.beginPath();ctx.ellipse(hover.x,hover.y,Math.min(rx,W*cam.s),ry,0,0,TAU);ctx.stroke();}
  else{const c=[Math.cos(ll.lat)*Math.sin(ll.lon),Math.sin(ll.lat),Math.cos(ll.lat)*Math.cos(ll.lon)];let u=[c[2],0,-c[0]];let ul=Math.hypot(...u);if(ul<1e-6)u=[1,0,0];else u=u.map(v=>v/ul);
    const v=[c[1]*u[2]-c[2]*u[1],c[2]*u[0]-c[0]*u[2],c[0]*u[1]-c[1]*u[0]];ctx.beginPath();let pen=false;
    for(let a=0;a<=48;a++){const t=a/48*TAU,cr=Math.cos(r),sr=Math.sin(r);const p=[0,1,2].map(q=>c[q]*cr+(u[q]*Math.cos(t)+v[q]*Math.sin(t))*sr);
      const pr=projAll(Math.atan2(p[0],p[2])*R2D,Math.asin(clamp(p[1],-1,1))*R2D)[0];if(!pr){pen=false;continue;}pen?ctx.lineTo(pr[0],pr[1]):ctx.moveTo(pr[0],pr[1]);pen=true;}ctx.stroke();}
  ctx.restore();
}

