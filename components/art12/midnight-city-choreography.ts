/** ART-12.7. Real atlas coordinates at 1774×887; all layers are temporary
 * cosmetic projections, no mutation of the interactive map or game assets. */
const W=1774,H=887,TAU=Math.PI*2;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const ease=(x:number)=>{const a=clamp(x);return a*a*(3-2*a);};
const rng=(seed:number)=>()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
function glow(color:string){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d')!;const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,color);g.addColorStop(.14,color.replace(/,[^,]*\)$/ ,',.43)'));g.addColorStop(1,'rgba(255,230,150,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return c;}
type Spark={x:number;y:number;phase:number;r:number;speed:number;color:number};
function sprite(path:string){const img=new Image();img.decoding='async';img.src=path;return img;}
function ready(img:HTMLImageElement){return img.complete&&img.naturalWidth>0;}
const gold='rgba(255,207,112,.95)',pearl='rgba(255,247,218,.95)',ice='rgba(131,204,255,.92)';
const colors=['#ffd877','#fff3ca','#dd6a4b','#8ad2ff','#70d7ae'];
const TRAIN_URL='/art/secret-wish/show-127/express-train.webp';
const SLEIGH_URL='/art/secret-wish/show-127/santa-sleigh.webp';
const trainAt=(t:number)=>{const u=clamp(t/15.5),front=375+570*ease(u);return {x:front,y:187-(front-375)*.105};};
const sleighAt=(t:number)=>{const u=clamp((t-64)/26);return {x:-240+2250*u,y:279-92*Math.sin(Math.PI*u)+17*Math.sin(u*TAU*1.5)};};
function flare(ctx:CanvasRenderingContext2D,img:HTMLCanvasElement,x:number,y:number,r:number,a:number){ctx.globalAlpha=clamp(a);ctx.drawImage(img,x-r,y-r,r*2,r*2);}
function ellipse(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);}
function trainLayer(ctx:CanvasRenderingContext2D,t:number,train:HTMLImageElement,warm:HTMLCanvasElement,mist:HTMLCanvasElement,low:boolean){
 if(t>=16)return;const p=trainAt(t),a=ease(t/1.7)*(1-ease((t-13.5)/2.1));if(a<=0)return;
 const width=290,height=width*(ready(train)?train.naturalHeight/train.naturalWidth:.34);
 const left=p.x-width*.93,top=p.y-height*.68;
 ctx.save();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=a;
 // The original painted train stays on the lower track; express travels on the parallel upper track.
 // Render a soft contact shadow and the actual generated alpha sprite.
 ctx.fillStyle='rgba(7,11,19,.32)';ellipse(ctx,left+width*.52,p.y+9,width*.43,9);ctx.fill();
 if(ready(train))ctx.drawImage(train,left,top,width,height);
 ctx.globalCompositeOperation='screen';flare(ctx,warm,p.x-8,p.y-2,28,a*.7);
 // Engine steam is synchronized with its path rather than painted into the train.
 const n=low?14:24;for(let i=0;i<n;i++){const age=((t*.95+i/n)%1)*3.25,q=trainAt(Math.max(0,t-age));const f=1-age/3.25;
  flare(ctx,mist,q.x-42-age*17,q.y-height*.63-age*17+Math.sin(i*1.7+t*.7)*4,8+age*10,a*f*.24);
 }
 // Golden snow kicked up immediately behind the wheels; no detached particle cloud.
 for(let i=0;i<(low?22:42);i++){const age=(t*.7+i*.071)%1.6,q=trainAt(Math.max(0,t-age)),v=1-age/1.6;flare(ctx,warm,q.x-width*.9-age*42,q.y+8+Math.sin(i*6.37)*7,2.4+age*1.9,a*v*.65);}
 ctx.restore();
}
function treeLayer(ctx:CanvasRenderingContext2D,t:number,warm:HTMLCanvasElement,white:HTMLCanvasElement,points:Spark[]){
 const lift=ease((t-16.642)/5.5);if(lift<=0)return;
 const sustain=t<113?1:1-ease((t-113)/7);
 ctx.save();ctx.globalCompositeOperation='screen';
 // Individual bulbs follow the existing tree silhouette, from bottom tiers to its crown.
 for(const p of points){const delay=(452-p.y)*.028;const on=ease((t-16.642-delay)/.55)*sustain;const pulse=.63+.37*Math.sin(t*5.9+p.phase);
  flare(ctx,p.color===0?white:warm,p.x,p.y,p.r*2.7,on*(.44+.45*pulse));ctx.globalAlpha=on*.8;ctx.fillStyle=p.color===0?'#fff5d5':'#ffd47b';ctx.fillRect(p.x-.8,p.y-.8,1.6,1.6);
 }
 const star=ease((t-21.361)/.35)*sustain;
 flare(ctx,warm,910,260,55,star*.61);flare(ctx,white,910,260,24,star*.92);
 // Long, material-like reflected sweep through the city square at measured accents.
 const waves=[16.642,20.234,29.633,91.861,98.586,105.740];
 for(const at of waves){const d=t-at;if(d<0||d>3.1)continue;const r=25+d*226,a=(1-d/3.1)*.52;ctx.globalAlpha=a;ctx.strokeStyle='rgba(255,222,144,.65)';ctx.lineWidth=1.5+3*(1-d/3.1);ellipse(ctx,910,447,r,r*.44);ctx.stroke();ctx.globalAlpha=a*.17;ctx.strokeStyle='#ffcb6d';ctx.lineWidth=14;ellipse(ctx,910,447,r,r*.44);ctx.stroke();}
 ctx.restore();
}
function stadiumLayer(ctx:CanvasRenderingContext2D,t:number,warm:HTMLCanvasElement,white:HTMLCanvasElement,confetti:Spark[]){
 if(t<36||t>65)return;const a=ease((t-36)/.7)*(1-ease((t-63)/2.0));
 ctx.save();ctx.globalCompositeOperation='screen';
 // Back and side stands only; lights are mounted in the real arena.
 const phase=(t-36)*1.23;
 for(let row=0;row<3;row++)for(let i=0;i<38;i++){
  const angle=Math.PI+.13+i/37*(Math.PI-.30),x=1361+Math.cos(angle)*(139+row*6),y=153+Math.sin(angle)*(23+row*4);
  const energy=Math.pow(Math.max(0,Math.cos(angle*2.1-phase+row*.43)),8)*a;
  flare(ctx,warm,x,y,4.3,energy*.82);ctx.globalAlpha=energy;ctx.fillStyle='#ffe0a0';ctx.fillRect(x-1,y-1,2,2);
 }
 for(let i=0;i<6;i++){const x=[1239,1273,1434,1472,1510,1316][i]!,y=[117,97,96,116,172,192][i]!;const pulse=.62+.38*Math.sin(t*14.03+i*.9);flare(ctx,white,x,y,29,a*pulse*.70);}
 // Project typography onto the field plane, well within the original pitch.
 const field=ease((t-39.2)/1.1)*(1-ease((t-61.5)/2.3))*a;
 ctx.save();ctx.beginPath();ctx.moveTo(1260,161);ctx.lineTo(1420,158);ctx.lineTo(1450,189);ctx.lineTo(1307,201);ctx.closePath();ctx.clip();
 ctx.translate(1359,179);ctx.transform(1,-.035,.33,.49,0,0);
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 58px system-ui,sans-serif';ctx.globalAlpha=field*.96;ctx.fillStyle='#fff5cb';ctx.shadowColor='#ffe3a2';ctx.shadowBlur=8;ctx.fillText('2027',0,0);ctx.restore();
 // Confetti flows above the stadium, rather than a full-screen snow substitute.
 ctx.globalCompositeOperation='source-over';
 for(const p of confetti){const k=((t-36)*p.speed+p.phase)%1;const x=1360+p.x+k*20*Math.sin(p.phase*40),y=94+k*160;const fade=a*Math.sin(Math.PI*k)*.83;
  ctx.globalAlpha=fade;ctx.fillStyle=colors[p.color]!;ctx.save();ctx.translate(x,y);ctx.rotate(p.phase+t*1.7);ctx.fillRect(-p.r,0,p.r*2.0,1.7);ctx.restore();
 }
 ctx.restore();
}
function giftSilhouette(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,a:number){
 ctx.save();ctx.translate(x,y);ctx.globalAlpha=clamp(a);ctx.strokeStyle='#ffe49c';ctx.lineWidth=1.7;ctx.lineJoin='round';
 ctx.beginPath();ctx.moveTo(-r,0);ctx.lineTo(0,-r*.51);ctx.lineTo(r,0);ctx.lineTo(r,r*.85);ctx.lineTo(0,r*1.3);ctx.lineTo(-r,r*.85);ctx.closePath();ctx.moveTo(-r,0);ctx.lineTo(0,r*.44);ctx.lineTo(r,0);ctx.moveTo(0,r*.44);ctx.lineTo(0,r*1.3);ctx.moveTo(-r*.53,-r*.23);ctx.lineTo(r*.52,r*.22);ctx.lineTo(r*.52,r*1.08);ctx.stroke();
 ctx.beginPath();ctx.moveTo(0,-r*.5);ctx.bezierCurveTo(-r*.9,-r*1.32,-r*.95,-r*.35,0,-r*.5);ctx.bezierCurveTo(r*.86,-r*1.3,r*.95,-r*.35,0,-r*.5);ctx.stroke();ctx.restore();
}
function sleighLayer(ctx:CanvasRenderingContext2D,t:number,sleigh:HTMLImageElement,warm:HTMLCanvasElement,white:HTMLCanvasElement,low:boolean){
 if(t<64||t>91)return;const p=sleighAt(t),a=ease((t-64)/1.5)*(1-ease((t-88.5)/2.3));if(a<=0)return;
 ctx.save();ctx.globalCompositeOperation='screen';
 for(let i=0;i<(low?50:90);i++){const age=i/(low?50:90)*4.7,q=sleighAt(Math.max(64,t-age));const fade=a*(1-age/4.7);const x=q.x-178-age*27,y=q.y+31+Math.sin(age*3+t+i*.3)*(6+age*5);flare(ctx,i%4===0?white:warm,x,y,4.0+(i%6)*1.0,fade*.98);ctx.globalAlpha=fade*.9;ctx.fillStyle='#ffe39c';ctx.fillRect(x,y,1.4,1.4);}
 // Wide, flowing warm ribbon from the sleigh's lamps, with fading ends.
 for(let i=0;i<35;i++){const age=i/35*3.2,q=sleighAt(Math.max(64,t-age)),v=1-age/3.2;flare(ctx,warm,q.x-192-age*16,q.y+26+Math.sin(age*3+t)*9,5+5*v,a*v*.65);}
 // Gift-light silhouettes are ephemeral and purely decorative, never actual rewards.
 for(const at of [70.1,74.401,79.998,85.146]){const d=t-at;if(d<0||d>3.5)continue;const q=sleighAt(at),x=q.x-100-d*24,y=q.y+46+d*19;flare(ctx,warm,x,y,35,Math.sin(d/3.5*Math.PI)*.45);giftSilhouette(ctx,x,y,15+d*2,Math.sin(d/3.5*Math.PI)*.9);}
 ctx.globalCompositeOperation='source-over';
 if(ready(sleigh)){const width=440,height=width*sleigh.naturalHeight/sleigh.naturalWidth;ctx.globalAlpha=a;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-.015+Math.sin(t*1.8)*.024);ctx.drawImage(sleigh,-width*.50,-height*.5,width,height);ctx.restore();}
 ctx.globalCompositeOperation='screen';flare(ctx,warm,p.x-160,p.y+20,26,a*.55);flare(ctx,white,p.x+195,p.y-2,14,a*.53);ctx.restore();
}
function digitDots(){const c=document.createElement('canvas');c.width=650;c.height=230;const g=c.getContext('2d')!;g.fillStyle='white';g.textAlign='center';g.textBaseline='middle';g.font='900 215px system-ui,sans-serif';g.fillText('2027',325,121);const d=g.getImageData(0,0,650,230).data,out:Spark[]=[],random=rng(71027);for(let y=7;y<225;y+=9)for(let x=6;x<647;x+=9)if(d[(y*650+x)*4+3]!>160)out.push({x:x-325,y:y-115,phase:random()*TAU,r:1.18+random()*1.7,speed:random(),color:random()<.2?0:1});return out;}
function finaleLayer(ctx:CanvasRenderingContext2D,t:number,warm:HTMLCanvasElement,white:HTMLCanvasElement,dots:Spark[],low:boolean){
 if(t<91||t>113)return;const a=ease((t-91.861)/2)*(1-ease((t-109)/4)),build=ease((t-91.861)/4.3);
 ctx.save();ctx.globalCompositeOperation='screen';const cx=887,cy=178;
 // Glowing letterforms emerge from the materialized drone lights; a restrained
 // golden centre fill makes the finale legible against a detailed city.
 ctx.save();ctx.globalAlpha=a*build*.68;ctx.font='900 154px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 const grad=ctx.createLinearGradient(0,cy-65,0,cy+65);grad.addColorStop(0,'#fff5ce');grad.addColorStop(.48,'#ffd77b');grad.addColorStop(1,'#c38b37');ctx.fillStyle=grad;ctx.shadowColor='#ffd47f';ctx.shadowBlur=15;ctx.fillText('2027',cx,cy);ctx.restore();
 for(let i=0;i<dots.length;i+=(low?2:1)){const p=dots[i]!,spread=(1-build)*(66+p.speed*160),x=cx+p.x*.72+Math.cos(p.phase+t*.22)*spread,y=cy+p.y*.72+Math.sin(p.phase+t*.22)*spread*.65;
 const pulse=.66+.34*Math.sin(t*6.2+p.phase);const alpha=a*pulse;flare(ctx,p.color===0?white:warm,x,y,p.r*2.5,alpha*.67);ctx.globalAlpha=alpha;ctx.fillStyle=p.color===0?'#fff9e3':'#ffce75';ctx.fillRect(x-p.r*.52,y-p.r*.52,p.r*1.04,p.r*1.04);}
 ctx.restore();
}
export function createCityChoreographer(low:boolean){
 const train=sprite(TRAIN_URL),sleigh=sprite(SLEIGH_URL);const warm=glow(gold),white=glow(pearl),mist=glow('rgba(192,202,220,.76)'),random=rng(202701);
 const tree:Spark[]=[],confetti:Spark[]=[],snow:Spark[]=[];
 for(let i=0;i<104;i++){const y=278+i/104*168,spread=Math.min(67,(y-270)*.40),angle=i*1.32;tree.push({x:910+Math.sin(angle)*spread,y,phase:random()*TAU,r:2.6+random()*1.9,speed:1,color:i%7===0?0:1});}
 for(let i=0;i<(low?60:120);i++)confetti.push({x:(random()-.5)*310,y:0,phase:random(),r:1.2+random()*2.2,speed:.10+random()*.22,color:i%colors.length});
 for(let i=0;i<(low?32:66);i++)snow.push({x:random()*W,y:random()*H,phase:random()*TAU,r:.7+random()*1.5,speed:7+random()*12,color:0});
 const dots=digitDots();
 return {draw(ctx:CanvasRenderingContext2D,t:number){ctx.save();ctx.globalCompositeOperation='source-over';
   for(const p of snow){ctx.globalAlpha=.16+.18*Math.sin(p.phase+t*.22)**2;ctx.fillStyle='#e7f2ff';ctx.fillRect((p.x+Math.sin(t*.3+p.phase)*10+W)%W,(p.y+t*p.speed)%H,p.r,p.r);}
   ctx.restore();trainLayer(ctx,t,train,warm,mist,low);treeLayer(ctx,t,warm,white,tree);stadiumLayer(ctx,t,warm,white,confetti);sleighLayer(ctx,t,sleigh,warm,white,low);finaleLayer(ctx,t,warm,white,dots,low);
 },assetsReady:()=>ready(train)&&ready(sleigh)};
}
