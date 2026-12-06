'use strict';
/* =========================================================
   Klima & Rendering der Rasterkarte
   ========================================================= */
const rowT=new Float32Array(H), rowM=new Float32Array(H);
function updateClimateRows(){
  for(let j=0;j<H;j++){const al=Math.abs(latC[j])*R2D;rowT[j]=(1-al/90)+world.temp;rowM[j]=(world.climate==='sim'?0:-0.26*Math.exp(-(((al-28)/11)**2))+0.16*Math.exp(-((al/12)**2)))+world.wet;}
}
function autoBiome(h,m255,j){
  const sea=world.sea;const e=(h-sea)/(1-sea+1e-6);
  const t=rowT[j]-e*0.55, m=m255/255+rowM[j];
  if(t<0.08)return 9;
  if(e>0.72&&t<0.5)return 9;
  if(e>0.6)return 11;
  if(t<0.22)return 8;
  if(t<0.42)return m<0.32?12:7;
  if(t<0.68){if(m<0.2)return 1;if(m<0.36)return 12;if(m<0.5)return 5;if(m>0.86&&e<0.06)return 10;return 6;}
  if(m<0.22)return 1;if(m<0.42)return 2;if(m<0.62)return 3;if(m>0.92&&e<0.05)return 10;return 4;
}
const stateRGB=new Uint8Array(256*3);
function rebuildStateColors(){stateRGB.fill(200);for(const s of world.states){const c=hex2rgb(s.color);stateRGB[s.id*3]=c[0];stateRGB[s.id*3+1]=c[1];stateRGB[s.id*3+2]=c[2];}}
function makeLUT(stops){const L=new Uint8Array(256*3);for(let x=0;x<256;x++){const t=x/255;let a=stops[0],b=stops[stops.length-1];for(let s=0;s<stops.length-1;s++){if(t>=stops[s][0]&&t<=stops[s+1][0]){a=stops[s];b=stops[s+1];break;}}const u=b[0]===a[0]?0:(t-a[0])/(b[0]-a[0]);for(let c=0;c<3;c++)L[x*3+c]=Math.round(a[1][c]+(b[1][c]-a[1][c])*u);}return L;}
const LUT={
  oceanNatur:makeLUT([[0,[132,184,210]],[0.25,[78,140,184]],[1,[24,62,104]]]),
  oceanHoehen:makeLUT([[0,[178,216,234]],[0.3,[98,160,206]],[1,[26,70,130]]]),
  oceanPerg:makeLUT([[0,[188,204,194]],[1,[118,148,148]]]),
  oceanPol:makeLUT([[0,[176,210,226]],[1,[118,168,198]]]),
  hoehen:makeLUT([[0,[86,150,86]],[0.12,[146,188,108]],[0.3,[214,206,138]],[0.5,[196,154,98]],[0.7,[150,116,88]],[0.86,[200,190,180]],[1,[250,250,250]]])
};
const pix=new Uint8ClampedArray(N*4); const pixU8=new Uint8Array(pix.buffer);
const mapCanvas=document.createElement('canvas');mapCanvas.width=W;mapCanvas.height=H;
const mapCtx=mapCanvas.getContext('2d');const img=new ImageData(pix,W,H);

function renderRows(j0,j1){
  const hg=world.height,bio=world.biome,st=world.state,mo=world.moist,sea=world.sea,lk=world.lake;
  const style=settings.style, relief=layers.relief, K=6*settings.relief, showSt=layers.states||style==='politisch';
  const oL=style==='hoehen'?LUT.oceanHoehen:style==='pergament'?LUT.oceanPerg:style==='politisch'?LUT.oceanPol:LUT.oceanNatur;
  const landSpan=1-sea+1e-6, seaSpan=1+sea+1e-6;
  for(let j=j0;j<=j1;j++){
    const rb=j*W, up=j>0?rb-W:rb, dn=j<H-1?rb+W:rb, polar=rowT[j]<0.035;
    for(let i=0;i<W;i++){
      const k=rb+i,l=i>0?k-1:k+W-1,r=i<W-1?k+1:k-W+1,u=up+i,d=dn+i;
      const h=hg[k];let R,G,B;const o=k*4;
      if(h>sea&&isLk(lk[k])){
        if(style==='pergament'){R=170;G=196;B=192;}else if(style==='hoehen'){R=120;G=176;B=214;}else if(style==='politisch'){R=150;G=192;B=214;}else{R=92;G=150;B=190;}
        if(!isLk(lk[l])||!isLk(lk[r])||!isLk(lk[u])||!isLk(lk[d])){R*=0.82;G*=0.82;B*=0.86;}
      }else if(h>sea){
        const e=(h-sea)/landSpan;
        let b=bio[k]; if(!b) b=autoBiome(h,mo[k],j);
        if(style==='hoehen'){const x=Math.min(255,e*255|0)*3;R=LUT.hoehen[x];G=LUT.hoehen[x+1];B=LUT.hoehen[x+2];}
        else if(style==='pergament'){R=232*0.74+BR[b]*0.26;G=214*0.74+BG[b]*0.26;B=172*0.74+BB[b]*0.26;}
        else if(style==='politisch'){const s=st[k];if(s){R=stateRGB[s*3];G=stateRGB[s*3+1];B=stateRGB[s*3+2];}else{R=214;G=208;B=192;}}
        else{R=BR[b];G=BG[b];B=BB[b];const f=1-e*0.12;R*=f;G*=f;B*=f;}
        if(showSt&&style!=='politisch'){const s=st[k];if(s){const a=0.3;R=R*(1-a)+stateRGB[s*3]*a;G=G*(1-a)+stateRGB[s*3+1]*a;B=B*(1-a)+stateRGB[s*3+2]*a;}}
        if(relief){
          const hl=hg[l]>sea?hg[l]:sea,hr=hg[r]>sea?hg[r]:sea,hu=hg[u]>sea?hg[u]:sea,hd=hg[d]>sea?hg[d]:sea;
          let sh=1+((hr-hl)+(hd-hu))*K*(style==='pergament'?1.3:1);
          sh=sh<0.5?0.5:sh>1.4?1.4:sh;R*=sh;G*=sh;B*=sh;
        }
        if(showSt){const s=st[k];
          if((hg[l]>sea&&st[l]!==s)||(hg[r]>sea&&st[r]!==s)||(hg[u]>sea&&st[u]!==s)||(hg[d]>sea&&st[d]!==s)){
            if(s){R=stateRGB[s*3]*0.45;G=stateRGB[s*3+1]*0.45;B=stateRGB[s*3+2]*0.45;}else{R*=0.55;G*=0.55;B*=0.55;}
          }}
        if(hg[l]<=sea||hg[r]<=sea||hg[u]<=sea||hg[d]<=sea){const f=style==='pergament'?0.5:0.68;R*=f;G*=f;B*=f;}
      }else{
        const dpt=(sea-h)/seaSpan;const x=Math.min(255,Math.pow(dpt,0.6)*255|0)*3;
        R=oL[x];G=oL[x+1];B=oL[x+2];
        if(polar&&(style==='natur'||style==='hoehen')){R=222;G=234;B=240;}
        else{
          if(relief){let sh=1+((hg[r]-hg[l])+(hg[d]-hg[u]))*K*0.12;sh=sh<0.94?0.94:sh>1.05?1.05:sh;R*=sh;G*=sh;B*=sh;}
          if(hg[l]>sea||hg[r]>sea||hg[u]>sea||hg[d]>sea){R+=(255-R)*0.25;G+=(255-G)*0.25;B+=(255-B)*0.25;}
        }
      }
      pix[o]=R;pix[o+1]=G;pix[o+2]=B;pix[o+3]=255;
    }
  }
}

/* =========================================================
   Undo / Redo
   ========================================================= */
let undoStack=[],redoStack=[],cur=null;
function beginEdit(){cur={rows:new Map(),vec:null};}
function saveRow(j){if(cur&&!cur.rows.has(j)){const o=j*W;cur.rows.set(j,{h:world.height.slice(o,o+W),b:world.biome.slice(o,o+W),s:world.state.slice(o,o+W),l:world.lake.slice(o,o+W),m:world.moist.slice(o,o+W)});}}
function saveAllRows(){for(let j=0;j<H;j++)saveRow(j);}
function vecSnap(){return JSON.stringify({driftAge:world.driftAge||0,tectPlates:world.tect?world.tect.plates:null,states:world.states,lines:world.lines,markers:world.markers,labels:world.labels,lakes:world.lakes,lands:world.lands||[],sea:world.sea,temp:world.temp,wet:world.wet,climate:world.climate});}
function saveVec(){if(cur&&!cur.vec){cur.vec=vecSnap();cur.tg=world.tect?world.tect.grid.slice():null;}}
function restoreVec(s){const v=JSON.parse(s);const tp=v.tectPlates;delete v.tectPlates;Object.assign(world,v);if(world.tect&&tp)world.tect.plates=tp;tectChanged();}
function commitEdit(){if(cur&&(cur.rows.size||cur.vec)){if(cur.vec&&cur.vec===vecSnap()&&!cur.rows.size&&!(cur.tg&&world.tect&&!cur.tg.every((v,i)=>v===world.tect.grid[i]))){cur=null;return;}undoStack.push(cur);if(undoStack.length>40)undoStack.shift();redoStack=[];changed();}cur=null;updUndo();}
function applyEntry(e){
  const inv={rows:new Map(),vec:null};let a=H,b=-1;
  for(const [j,r] of e.rows){const o=j*W;inv.rows.set(j,{h:world.height.slice(o,o+W),b:world.biome.slice(o,o+W),s:world.state.slice(o,o+W),l:world.lake.slice(o,o+W),m:world.moist.slice(o,o+W)});
    world.height.set(r.h,o);world.biome.set(r.b,o);world.state.set(r.s,o);if(r.l)world.lake.set(r.l,o);if(r.m)world.moist.set(r.m,o);a=Math.min(a,j);b=Math.max(b,j);}
  if(e.vec){inv.vec=vecSnap();inv.tg=world.tect?world.tect.grid.slice():null;restoreVec(e.vec);if(e.tg&&world.tect)world.tect.grid.set(e.tg);tectChanged();afterVecChange();if(DLG.tect)DLG.tect.render(DLG.tect.body);}
  if(b>=a)markDirty(a-1,b+1);
  return inv;
}
function afterVecChange(){if(editMode&&!exists({kind:editMode.kind,obj:editMode.obj}))stopEdit();rebuildStateColors();updateClimateRows();markDirty(0,H-1);ovDirty=true;renderSide();if(infoT&&!infoEdit)renderInfo();req();}
function undo(){const e=undoStack.pop();if(!e)return;redoStack.push(applyEntry(e));updUndo();changed();}
function redo(){const e=redoStack.pop();if(!e)return;undoStack.push(applyEntry(e));updUndo();changed();}
function updUndo(){$('#bUndo').disabled=!undoStack.length;$('#bRedo').disabled=!redoStack.length;}

