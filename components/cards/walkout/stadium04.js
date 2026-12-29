// WALKOUT 0.4. Цельная сценография из собственных Cycles-рендеров.
// Время — media.currentTime, цвет клуба и редкость только после точек подтверждения.
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const easeOut=x=>1-Math.pow(1-clamp(x),3);
const mix=(a,b,t)=>a+(b-a)*t;
const GRADE={common:{rgb:[240,181,117],name:'CLUB ENTRY',rush:.40,scale:1.13,sweep:1,particle:0},rare:{rgb:[96,202,255],name:'NIGHT MATCH',rush:.66,scale:1.20,sweep:2,particle:18},epic:{rgb:[186,135,255],name:'ENERGY WALKOUT',rush:.86,scale:1.28,sweep:3,particle:37},legend:{rgb:[255,218,139],name:'STADIUM LEGEND',rush:1.18,scale:1.40,sweep:4,particle:67}};
const CLUBS={
 'ac-milan':'#d23a3e','arsenal':'#e34846','aston-villa':'#8c577b','atletico-madrid':'#ef5964','barcelona':'#a14483','bayern-munich':'#df454a','borussia-dortmund':'#e7c13c','brighton':'#4c91ee','chelsea':'#377fe4','como':'#51afec','fenerbahce':'#ecc758','galatasaray':'#f08b35','inter':'#3583ed','juventus':'#d9e3eb','lille':'#df4d55','liverpool':'#e74347','manchester-city':'#82cfff','manchester-united':'#e24743','napoli':'#65c7f5','psg':'#4977da','rb-leipzig':'#e6505b','real-madrid':'#e7e0cf','roma':'#dc8b37','tottenham':'#c3d6e8'
};
const names={passage:'passage',threshold:'threshold',field:'field',fieldWide:'field-wide',gateLeft:'gate-left',gateRight:'gate-right',lightPassage:'light-passage',lightThreshold:'light-threshold',lightField:'light-field',lightWide:'light-field-wide'};
const assets=Object.fromEntries(Object.entries(names).map(([k,v])=>[k,'/assets/walkout/stadium04/'+v+'.webp']));
const rgb=hex=>{const h=hex.slice(1);return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16))};
const css=(c,a=1)=>'rgba('+c.map(Math.round).join(',')+','+a+')';
const neutral=[154,218,244];
export function stadium04State(t,plan,rarity,reduced=false){
 const confirmed=t>=plan.club,rarityConfirmed=t>=plan.rating,hero=t>=plan.reveal;
 const g=rarityConfirmed?GRADE[rarity]||GRADE.common:GRADE.common;
 const approach=smooth((t-plan.reel)/Math.max(.5,plan.club-plan.reel));
 const threshold=smooth((t-(plan.pitch-.32))/1.18);
 const gate=hero?(reduced?1:easeOut((t-plan.reveal)/g.rush)):0;
 return {confirmed,rarityConfirmed,hero,approach:reduced?0:approach,threshold:hero?1:threshold,gate,field:hero?(reduced?1:smooth((t-plan.reveal)/Math.min(.62,g.rush))):0,profile:rarityConfirmed?rarity:'neutral',heroTime:Math.max(0,t-plan.reveal),gateVisible:threshold>.01&&!hero||hero&&gate<.995};
}
export function makeStadium04(canvas,arena){
 const ctx=canvas.getContext('2d',{alpha:false,desynchronized:true});let images={},promise=null,ready=false,active=null,lastKey='',lastSize='',W=0,H=0,dpr=1,beatIdx=-1,clubCrest=null;
 const tinted=new Map();
 const rand=(n)=>{let x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
 function preload(){if(promise)return promise;
  promise=Promise.all(Object.entries(assets).map(async([key,src])=>{const im=new Image();im.decoding='async';im.src=src;let timer;try{const ok=await Promise.race([im.decode().then(()=>true).catch(()=>false),new Promise(r=>timer=setTimeout(()=>r(false),8000))]);if(ok)images[key]=im;return ok}finally{clearTimeout(timer)}})).then(a=>{ready=a.every(Boolean)&&!!ctx;arena.dataset.stadiumAssets=ready?'ready':'fallback';return ready});
  return promise;
 }
 function reset(){active=null;lastKey='';lastSize='';clubCrest=null;canvas.hidden=true;arena.dataset.stadiumShot='';arena.dataset.stadiumProfile=''}
 function begin(run){reset();if(!ready||!run.plan||!ctx)return false;active=run;canvas.hidden=false;beatIdx=-1;clubCrest=new Image();clubCrest.src='/crests/'+run.player.clubSlug+'.png';return true}
 function size(){
  const w=Math.max(1,arena.clientWidth),h=Math.max(1,arena.clientHeight),mobile=w<760;
  const scale=mobile?Math.min(devicePixelRatio||1,1):Math.min(devicePixelRatio||1,1.15);
  const x=Math.round(w*scale),y=Math.round(h*scale);
  if(canvas.width!==x||canvas.height!==y){canvas.width=x;canvas.height=y;lastSize='';}
  W=w;H=h;dpr=scale;ctx.setTransform(scale,0,0,scale,0,0);
 }
 function placement(im,zoom=1,dx=0,dy=0){const s=Math.max(W/im.width,H/im.height)*zoom,w=im.width*s,h=im.height*s;return {x:(W-w)/2+dx,y:(H-h)/2+dy,w,h}}
 function plate(im,p,alpha=1){if(alpha<=0)return;ctx.globalAlpha=alpha;ctx.drawImage(im,p.x,p.y,p.w,p.h);ctx.globalAlpha=1}
 function tintLight(key,p,c,a){
  if(a<.01||!images[key])return;
  const stamp=key+'|'+c.join(',');let image=tinted.get(stamp);
  if(!image){const mask=images[key];image=document.createElement('canvas');image.width=mask.width;image.height=mask.height;let cc=image.getContext('2d');cc.drawImage(mask,0,0);cc.globalCompositeOperation='source-in';cc.fillStyle=css(c);cc.fillRect(0,0,image.width,image.height);if(tinted.size>16)tinted.clear();tinted.set(stamp,image)}
  ctx.save();ctx.globalAlpha=a;ctx.drawImage(image,p.x,p.y,p.w,p.h);ctx.restore();
 }
 function pos(p,x,y){return [p.x+p.w*x,p.y+p.h*y]}
 function glow(x,y,r,c,a){if(a<=0||r<.1)return;const gr=ctx.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,css(c,a));gr.addColorStop(.28,css(c,a*.45));gr.addColorStop(1,css(c,0));ctx.fillStyle=gr;ctx.fillRect(x-r,y-r,r*2,r*2)}
 function led(x1,y1,x2,y2,c,a,thick=2){
  if(a<.012)return;ctx.strokeStyle=css(c,a);ctx.lineWidth=thick;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
 }
 function softBeam(x,y,tx,ty,width,c,a){
  if(a<=.001)return;const dx=tx-x,dy=ty-y,len=Math.hypot(dx,dy);if(len<1)return;const theta=Math.atan2(dy,dx);
  ctx.save();ctx.translate(x,y);ctx.rotate(theta);
  // Three nested soft cones; origins match the real floodlight or rail in the plate.
  const grad=ctx.createLinearGradient(0,0,len,0);grad.addColorStop(0,css(c,a*.9));grad.addColorStop(.25,css(c,a*.55));grad.addColorStop(1,css(c,0));ctx.fillStyle=grad;
  for(let k=0;k<4;k++){const ww=width*(1-k*.19),alpha=.21+k*.035;ctx.globalAlpha=alpha;
   ctx.beginPath();ctx.moveTo(0,-1.7);ctx.lineTo(len,-ww);ctx.lineTo(len,ww);ctx.lineTo(0,1.7);ctx.closePath();ctx.fill();}
  ctx.globalAlpha=1;ctx.restore();
 }
 function lightTunnel(p,c,t,progress,beat,confirmed){
  ctx.save();ctx.globalCompositeOperation='screen';
  // Perspective segments converge toward the end of the actual corridor.
  for(let side of [-1,1]){
   const near=side<0?.08:.92,far=side<0?.43:.57;
   for(let i=0;i<7;i++){
    const u=i/7,v=(i+1)/7;const perspective=u*u;
    const px=mix(far,near,perspective),py=mix(.56,.95,perspective),px2=mix(far,near,v*v),py2=mix(.56,.95,v*v);
    let wave=(Math.sin((u-progress*1.40)*Math.PI*2)+1)*.5;
    let a=(confirmed?.32:.12)+wave*.32+beat*.24;
    let [x1,y1]=pos(p,px,py),[x2,y2]=pos(p,px2,py2);led(x1,y1,x2,y2,c,a,Math.max(1,3*u));glow(x2,y2,Math.max(8,38*u),c,a*.16);
   }
   for(let i=0;i<5;i++){const u=(i+1)/5,xx=mix(.5,side<0?.16:.84,u),yy=mix(.43,.11,u);const [x,y]=pos(p,xx,yy);glow(x,y,(16+22*u)*Math.max(1,W/1000),c,(confirmed?.12:.08)+beat*.1)}
  }
  ctx.restore();
 }
 function showClub(p,hero,amount,player,color,wide=false){
  if(amount<=.02||W<660)return;
  // Broadcast strips occupy the side lanes; the central UI remains unobscured.
  let short=player.clubNameRu.toUpperCase();if(short.length>23)short=short.slice(0,21)+'…';
  let f=Math.max(12,Math.min(17,W*.012));
  ctx.save();ctx.globalAlpha=amount;
  for(let x of (hero?(wide?[.225,.775]:[.15,.85]):[.10,.90])){
   let [px,py]=pos(p,x,hero?(wide?.63:.68):.48);const sw=hero?Math.min(220,p.w*(wide?.205:.256)):Math.min(165,W*.14),sh=hero?Math.min(120,p.h*(wide?.15:.19)):42;
   px=clamp(px,sw/2+12,W-sw/2-12);
   ctx.fillStyle=hero?'rgba(5,16,24,.80)':'rgba(4,15,24,.70)';ctx.fillRect(px-sw/2,py-sh/2,sw,sh);
   ctx.fillStyle=css(color,.82);ctx.fillRect(px-sw/2,py+sh/2-2,sw,2);
   if(clubCrest?.complete&&clubCrest.naturalWidth){let m=hero?Math.min(48,sh*.5):24;ctx.drawImage(clubCrest,px-m/2,py-sh/2+4,m,m)}
   ctx.font='700 '+Math.max(9,f*.74)+'px Golos, Arial';ctx.textAlign='center';ctx.fillStyle='#e7f2f7';ctx.fillText(short,px,py+sh/2-(hero?12:7),sw-10);
  }
  ctx.restore();
 }
 function heroLights(p,g,t,beat,rarity,lite,reduce){
  if(reduce)return;
  const C=g.rgb,age=Math.max(0,t),intensity=(1-clamp(age/2.9))*.33+.14;ctx.save();ctx.globalCompositeOperation='screen';
  const columns=g.sweep;
  for(let i=0;i<columns;i++){
   let x0=0.15+i*.06,x1=1-x0,y0=.24-i*.03;const [lx,ly]=pos(p,x0,y0),[rx,ry]=pos(p,x1,y0);
   let swing=Math.sin(age*1.9+i*.65)*.09;
   if(rarity==='common'){glow(lx,ly,60,C,intensity*.50);glow(rx,ry,60,C,intensity*.50);continue}
   const alpha=(intensity+beat*.10)*(1-i*.11);
   const targetY=H*(rarity==='legend'?.81:.72);
   softBeam(lx,ly,W*(.64+swing),targetY,W*(.11+i*.012),C,alpha);
   softBeam(rx,ry,W*(.36-swing),targetY,W*(.11+i*.012),C,alpha);
   glow(lx,ly,Math.min(95,W*.08),C,alpha*.67);glow(rx,ry,Math.min(95,W*.08),C,alpha*.67);
  }
  if(rarity==='epic'||rarity==='legend'){
   const k=clamp(age/(rarity==='legend'?.97:.72)),a=(1-k)*.25;
   if(k<1){const y=H*.78;ctx.strokeStyle=css(C,a);ctx.lineWidth=2+(1-k)*4;ctx.beginPath();ctx.ellipse(W*.5,y,Math.max(1,k*W*.79),Math.max(1,k*H*.15),0,0,Math.PI*2);ctx.stroke();}
  }
  if(rarity==='legend'){
   // Compact overhead celebration: golden reflective foil falling around the hero, outside the reading area.
   const N=lite?28:g.particle;
   for(let i=0;i<N;i++){const side=i%2?1:-1,seed=rand(i+8),life=1.5+rand(i+99)*2.1,d=age/life;if(d<=0||d>=1)continue;
    let x=W*.5+side*(W*(.18+seed*.38)+Math.sin(i+age*2)*16),y=H*(.04+rand(i+32)*.22)+age*H*(.09+rand(i+64)*.16);
    ctx.save();ctx.translate(x,y);ctx.rotate(i+age*(2+seed));ctx.fillStyle=css(C,(1-d)*.75);ctx.fillRect(-2,-.8,4+seed*3,1.8);ctx.restore();
   }
  }else if(rarity==='epic'){
   // Luminous route accents across real platform edges; no persistent particle fog.
   const N=lite?12:g.particle;for(let i=0;i<N;i++){let d=age/(1.1+rand(i+17)*.9);if(d>=1)continue;let side=i%2?1:-1,x=W*.5+side*(W*(.12+rand(i+40)*.3)+d*W*.12),y=H*(.52+rand(i+8)*.16)-d*H*.12;led(x,y,x+side*7*(1-d),y-6,C,.3*(1-d),1.2)}
  }
  ctx.restore();
 }
 function frame(t,rm=false,lite=false){
   if(!active||!ready||!ctx)return;let r=active,plan=r.plan,st=stadium04State(t,plan,r.player.rarity,rm);size();
   const key=(Math.round(t*(lite?30:60)))+'|'+canvas.width+'|'+canvas.height+'|'+rm;if(key===lastKey)return;lastKey=key;
   let beats=r.cue.accentCandidates||[];while(beatIdx+1<beats.length&&beats[beatIdx+1]<=t)beatIdx++;
   const pulse=rm?0:Math.max(0,1-(t-(beats[beatIdx]??-10))/.25);
   const club=st.confirmed?rgb(CLUBS[r.player.clubSlug]||'#91c6dc'):neutral;
   const g=st.rarityConfirmed?(GRADE[r.player.rarity]||GRADE.common):GRADE.common,color=st.rarityConfirmed?g.rgb:club;
   arena.dataset.stadiumShot=st.hero?'field':st.threshold>.5?'threshold':'passage';arena.dataset.stadiumProfile=st.profile;
   ctx.fillStyle='#08121c';ctx.fillRect(0,0,W,H);
   let pass=placement(images.passage,1.01+st.approach*.24,rm?0:Math.sin(t*.68)*W*.006,0);
   let through=placement(images.threshold,st.hero?1+st.gate*.30:1+st.threshold*.035,0,0);
   let camera=st.hero?Math.max(1, mix(g.scale,1.02,easeOut(st.heroTime/(g.rush+.32)))):1.02;
   let dx=st.hero&&!rm?(r.player.rarity==='rare'?-1:r.player.rarity==='epic'?1:0)*W*.065*(1-easeOut(st.heroTime/(g.rush+.38))):0;
   const wide=st.hero&&r.player.rarity==='legend',fieldImage=wide?images.fieldWide:images.field;let field=placement(fieldImage,rm?1.02:camera,dx,rm?0:H*.015*(1-st.gate));
   if(!st.hero||st.field<1){
    plate(images.passage,pass,1);if(st.confirmed)tintLight('lightPassage',pass,club,.56+pulse*.22);
    if(!rm)lightTunnel(pass,club,t,st.approach,pulse,st.confirmed);
    if(st.confirmed&&st.threshold<1){ctx.save();ctx.globalCompositeOperation='screen';for(const side of [.10,.90]){const [x,y]=pos(pass,side,.43);glow(x,y,W*.36,club,(.16+pulse*.08)*(1-st.threshold));}ctx.restore();}
    plate(images.threshold,through,st.threshold);if(st.confirmed)tintLight('lightThreshold',through,color,st.threshold*(.56+pulse*.21));
    if(!rm&&st.threshold>.02){ctx.save();ctx.globalCompositeOperation='screen';for(const side of [-1,1]){const [x,y]=pos(through,side<0?.25:.75,.41);glow(x,y,W*.18,color,(.08+pulse*.09)*st.threshold);}ctx.restore();}
   }
   if(st.hero){plate(fieldImage,field,st.field);tintLight(wide?'lightWide':'lightField',field,g.rgb,st.field*(r.player.rarity==='common'?.30:r.player.rarity==='rare'?.63:.72)+pulse*.08);}
   // The two actual Blender alpha layers slide independently out of the doorway, on the same camera as the threshold plate.
   if(st.gateVisible&&st.threshold>.01){
    const shift=st.gate*Math.max(W,through.w)*.58;
    plate(images.gateLeft,{...through,x:through.x-shift},st.threshold*(1-st.gate*.20));
    plate(images.gateRight,{...through,x:through.x+shift},st.threshold*(1-st.gate*.20));
   }
   if(st.confirmed&&!st.hero&&st.threshold<.45)showClub(pass,false,Math.min(1,(t-plan.club)*2)*.75*(1-st.threshold/.45),r.player,club);
   if(st.hero){heroLights(field,g,st.heroTime,pulse,r.player.rarity,lite,rm);showClub(field,true,clamp(st.heroTime*1.6)*.8,r.player,color,wide)}
   // Soft exposure change by rarity without coloring labels or portraits.
   if(st.rarityConfirmed){ctx.save();ctx.globalCompositeOperation='screen';glow(W*.5,H*(st.hero?.72:.46),Math.min(W,H)*.65,color,st.hero?.11:.13+pulse*.04);ctx.restore()}
 }
 return {preload,begin,frame,reset,get ready(){return ready}};
}
