const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v)),mix=(a,b,t)=>a+(b-a)*t;
export function makeVfx(canvas,arena){
let rm=false,lite=false;let c2d=canvas.getContext('2d',{alpha:true}),CW=0,CH=0,particles=[],burstAt=-1,burstColor='#c7f7ff',burstType='common',vfxDpr=1;
function resizeFX(){let r=arena.getBoundingClientRect();vfxDpr=Math.min(devicePixelRatio,1.3);CW=Math.round(r.width);CH=Math.round(r.height);canvas.width=Math.round(CW*vfxDpr);canvas.height=Math.round(CH*vfxDpr);c2d?.setTransform(vfxDpr,0,0,vfxDpr,0,0)}
const obs=new ResizeObserver(resizeFX);obs.observe(arena);resizeFX();
function burst(t,rarity,strong=true){if(rm||!c2d)return;burstAt=t;burstType=rarity;burstColor={common:'#edac74',rare:'#8bdeff',epic:'#c29bff',legend:'#ffe1a0'}[rarity]||'#cdf6ff';particles=[];let total={common:18,rare:42,epic:74,legend:116}[rarity]||25;if(lite)total=Math.min(32,total);if(!strong)total=Math.floor(total/3);
 for(let i=0;i<total;i++){let a=Math.random()*Math.PI*2,v=(Math.random()*.55+.25)*Math.min(CW,CH);particles.push({a,v,x:Math.random(),k:Math.random()*1.8+.4,l:Math.random()*.8+.6,rot:Math.random()*6})}
}
function drawFX(t){if(!c2d||rm)return;c2d.clearRect(0,0,CW,CH);if(burstAt<0)return;const d=t-burstAt,life=burstType==='legend'?3.4:burstType==='epic'?2.8:1.55;if(d<0||d>life)return;let x=CW*.5,y=CH*.47,max=Math.max(CW,CH);c2d.save();c2d.globalCompositeOperation='screen';
 if(burstType==='legend'||burstType==='epic'){const ringProgress=clamp(d/1.1);c2d.globalAlpha=(1-ringProgress)*.70;c2d.strokeStyle=burstColor;c2d.lineWidth=mix(6,1,ringProgress);c2d.shadowColor=burstColor;c2d.shadowBlur=14;c2d.beginPath();c2d.ellipse(x,y,Math.max(1,ringProgress*max*.78),Math.max(1,ringProgress*max*.27),0,0,Math.PI*2);c2d.stroke();c2d.shadowBlur=0;
 if(burstType==='legend'){for(let k=0;k<6;k++){let ox=CW*(k%2?0.98:.02),oy=CH*(.12+Math.floor(k/2)*.12);let grad=c2d.createLinearGradient(ox,oy,x,y);grad.addColorStop(0,burstColor);grad.addColorStop(1,'#ffffff00');c2d.fillStyle=grad;c2d.globalAlpha=(1-clamp(d/2.5))*.15;c2d.beginPath();c2d.moveTo(ox,oy);c2d.lineTo(x-25,y+CH*.35);c2d.lineTo(x+65,y+CH*.35);c2d.closePath();c2d.fill();}}
 }
 for(let p of particles){let f=clamp(d/p.l);if(f>=1)continue;let r=p.v*d/(1+d*.7),px=x+Math.cos(p.a)*r,py=y+Math.sin(p.a)*r*.62+d*d*18;c2d.globalAlpha=(1-f)*.8;c2d.fillStyle=burstColor;c2d.strokeStyle=burstColor;
 if(burstType==='epic'){c2d.save();c2d.translate(px,py);c2d.rotate(p.rot+d);c2d.beginPath();c2d.moveTo(0,-p.k*6);c2d.lineTo(p.k*2.7,p.k*3);c2d.lineTo(-p.k*2,p.k*2);c2d.closePath();c2d.stroke();c2d.restore()}
 else if(burstType==='legend'){c2d.save();c2d.translate(px,py);c2d.rotate(p.rot+d*4);c2d.fillRect(-p.k*2,-p.k*.6,p.k*4,p.k*1.2);c2d.restore()}
 else{c2d.lineWidth=p.k*.75;c2d.beginPath();c2d.moveTo(px,py);c2d.lineTo(px-Math.cos(p.a)*p.k*7,py-Math.sin(p.a)*p.k*7);c2d.stroke()}
 }c2d.restore()}

return {burst,frame(t,reduced,low){rm=reduced;lite=low;if(rm)c2d?.clearRect(0,0,CW,CH);else drawFX(t)},dispose(){obs.disconnect();c2d?.clearRect(0,0,CW,CH)}}
}