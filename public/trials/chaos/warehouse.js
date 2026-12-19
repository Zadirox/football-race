import { projectWarehouseParts } from "./warehouse-pending.js";
import { bindWarehousePointer } from "./warehouse-pointer.js";
import{$ as mt,A as ct,B as pt,E as Pt,H as Vt,K as ft,N as Bt,O as tt,P as jt,Q as qt,T as Ft,U as Nt,V as Ut,W as wt,X as W,Y as et,Z as ut,c as Lt,d as It,e as zt,f as Rt,g as $t,h as Q,i as Ht,j as Ct,k as Ot,m as Gt,n as Wt,o as Dt,t as _t,u as C,v as J}from"./shared/chunk-FYBQHGRJ.js";var gt=(o,t,e)=>Math.max(t,Math.min(e,o)),Kt=o=>o===0?.81:-.83,Yt=o=>-5+10.2*gt(o,0,1),bt=o=>o.product+(o.defective?"!":""),we=-.2,ot=class{constructor(t,e,a,d){this.node=t;this.quiet=a;let n=this.scene;n.fog=new Wt("#261433",.022);let i=this.renderer=new Ft({antialias:!0,alpha:!0,powerPreference:"default",preserveDrawingBuffer:!1});i.setClearColor(0,0),i.outputColorSpace=zt,i.toneMapping=Lt,i.toneMappingExposure=1.12,i.setPixelRatio(a?1:Math.min(devicePixelRatio||1,1.35)),i.domElement.tabIndex=-1,i.domElement.setAttribute("aria-hidden","true"),t.prepend(i.domElement);let s=document.createElement("canvas");s.width=s.height=64;let w=s.getContext("2d"),b=w.createRadialGradient(32,32,1,32,32,28);b.addColorStop(0,"rgba(0,0,0,0.65)"),b.addColorStop(.55,"rgba(0,0,0,0.25)"),b.addColorStop(1,"rgba(0,0,0,0)"),w.fillStyle=b,w.fillRect(0,0,64,64),this.shadowMap=new ct(s),this.shadowMat=new _t({map:this.shadowMap,transparent:!0,opacity:.9,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2}),this.camera.position.set(6.6,7,12.9),this.camera.lookAt(0,.98,-.38);let r=new Bt("#ffeaf1","#533070",2.55),c=new qt("#fff0d6",2.4);c.position.set(-5,9,5);let p=new tt("#d35bff",40,14,2);p.position.set(2.2,3.8,-3.3);let y=new tt("#91b5ff",26,13,2);y.position.set(-5,3.2,2),this.spot=new tt("#8418cf",17,12,2),this.spot.position.set(5,2.4,1.5),n.add(r,c,p,y,this.spot,this.floorGroup);let u=(h,f=.7,v=.1)=>new ft({color:h,roughness:f,metalness:v}),l={floor:u("#241e34",.83,.07),grout:u("#382950",1,0),frame:u("#2f2941",.62,.46),steel:u("#726781",.38,.54),rubber:u("#282332",.92,.1),lilac:u("#8e73a1",.55,.28),plum:u("#5e297d",.54,.46),purple:u("#8a2cb7",.47,.36),shade:u("#1b1828",.8,.2),box:u("#9b6749",.88,0),tape:u("#edc38e",.76,0),cream:u("#f7d8b0",.72,0),red:u("#8c2857",.55,.2),gold:u("#dca850",.46,.44),leaf:u("#216c50",.82,.05),snow:u("#acadc9",.52,.04)},M=document.createElement("canvas");M.width=128,M.height=128;let z=M.getContext("2d"),T=z.createImageData(128,128),E=6072807;for(let h=0;h<128;h++){E=Math.imul(E,1664525)+1013904223>>>0;let f=168+E%57;for(let v=0;v<128;v++){E=Math.imul(E,1664525)+1013904223>>>0;let L=(h*128+v)*4,k=f+E%22;T.data[L]=T.data[L+1]=T.data[L+2]=k,T.data[L+3]=255}}z.putImageData(T,0,0);let R=new ct(M);R.wrapS=R.wrapT=It,R.repeat.set(2,1),l.steel.roughnessMap=R,l.frame.roughnessMap=R;let G=(h,f=1)=>new ft({color:h,emissive:h,emissiveIntensity:f,roughness:.5}),K=G("#ba3dfb",1.18),m=G("#ffd481",1.45),x=G("#fbe7ff",1.8),S=G("#91f3d9",.75),I=this.led=G("#ae6aff",1.2),_=new pt(1,1,1),se=new Nt(1,1,1,2,.1),g=(h,f,v,L,k,$,X,pe=this.floorGroup,fe=!1)=>{let Z=new C(fe?se:_,h);return Z.position.set(f,v,L),Z.scale.set(k,$,X),pe.add(Z),Z};g(l.floor,0,-.17,1.8,14.4,.25,5.7);for(let h=-4;h<=4;h++)g(l.grout,h*1.6,-.035,1.8,.026,.008,5.7);for(let h=0;h<32;h++){let f=g(h%2?l.shade:l.gold,-6+h*.38,-.019,2.16,.22,.012,.16);f.rotation.y=-.52}g(l.frame,.04,.72,0,11.1,.4,3.32,this.floorGroup,!0),g(l.shade,.03,.91,0,10.87,.15,3.1);let ie=new pt(.115,.052,3.11),ht=this.slats=new J(ie,l.rubber,86);ht.frustumCulled=!1,ht.instanceMatrix.setUsage(Rt),this.floorGroup.add(ht);let ne=new Pt(.047,.047,.09,9).rotateX(Math.PI/2),dt=new J(ne,l.steel,106);dt.frustumCulled=!1,this.floorGroup.add(dt);for(let h=0;h<106;h++)this.matrix.makeTranslation(-5.27+h%53*.206,.91,h<53?-1.6:1.6),dt.setMatrixAt(h,this.matrix);for(let h of[-1.63,1.63])g(l.steel,0,1.035,h,11.02,.08,.122,this.floorGroup,!0),g(I,0,.796,h+(h>0?.066:-.066),10.7,.028,.034);g(l.steel,0,1.004,0,10.7,.052,.049);for(let h=0;h<17;h++){let f=g(l.lilac,-4.83+h*.6,1.035,0,.056,.025,.115);f.rotation.y=.32}for(let h of[-4.62,-2.36,0,2.36,4.62])for(let f of[-1.43,1.43]){g(l.frame,h,.34,f,.15,.69,.15),g(l.gold,h,.095,f,.34,.15,.28);let v=g(l.steel,h+Math.sign(h||1)*.19,.33,f,.067,.64,.078);v.rotation.z=.55*Math.sign(h||1)}for(let h of[-5.57,5.51]){g(l.plum,h,1.57,0,.36,1.4,3.3,this.floorGroup,!0),g(l.shade,h,1.34,0,.38,.54,2.92,this.floorGroup,!0),g(l.purple,h,2.07,0,.39,.39,3.31,this.floorGroup,!0),g(K,h+(h<0?.225:-.225),1.9,0,.04,.074,2.88),g(m,h+(h<0?.25:-.25),2.28,-1.2,.12,.17,.12,this.floorGroup,!0),g(I,h+(h<0?.25:-.25),2.28,1.22,.12,.17,.12,this.floorGroup,!0);for(let f=0;f<13;f++)g(f%2?l.gold:l.shade,h+(h<0?.199:-.199),2.03,-1.31+f*.221,.035,.1,.17)}let Y=(h,f,v,L,k,$)=>{g(v,h,$*.5,f,k,$,k*.89,this.floorGroup,!0),g(l.shade,h,$+.005,f,k*.88,.04,k*.76);for(let X of[-1,1])g(v,h+X*k*.48,$+.09,f,.065,.19,k*.94),g(v,h,$+.09,f+X*k*.43,k,.19,.075);g(L,h,$*.5,f+k*.456,k*.46,$*.36,.03,this.floorGroup,!0)};Y(-4.33,3.08,l.plum,l.cream,1.1,.41),Y(3.92,2.84,l.red,m,1.08,.46),Y(2.45,3.16,l.box,l.tape,.78,.36),Y(1.47,3.3,l.purple,l.cream,.69,.31),g(l.frame,-3.21,.54,2.92,.83,.97,.62,this.floorGroup,!0),g(l.steel,-3.21,1.02,2.92,.94,.13,.81,this.floorGroup,!0);let he=g(l.shade,-3.21,1.19,2.82,.52,.33,.32,this.floorGroup,!0);he.rotation.x=-.19;let de=g(S,-3.21,1.21,2.99,.39,.2,.034,this.floorGroup,!0);de.rotation.x=-.19,g(l.gold,-3,1.1,3.18,.19,.05,.22,this.floorGroup,!0);for(let[h,f,v,L]of[[0,0,12.2,4.8],[-4.3,3.05,1.7,1.2],[3.89,2.87,1.45,1.3],[-.3,-.88,12.8,1]]){let k=new C(this.shadowGeo,this.shadowMat);k.rotation.x=-Math.PI*.5,k.position.set(h,-.027,f),k.scale.set(v,L,1),this.floorGroup.add(k)}let lt=new Map,At=new Set;for(let h of[...this.floorGroup.children]){if(!(h instanceof C)||h instanceof J||Array.isArray(h.material)||h.material.transparent)continue;h.updateMatrix();let f=(h.geometry.index?h.geometry.toNonIndexed():h.geometry.clone()).applyMatrix4(h.matrix),v=lt.get(h.material)??[];v.push({mesh:h,geometry:f}),lt.set(h.material,v),At.add(h.geometry)}for(let[h,f]of lt){let v=Ut(f.map(L=>L.geometry));if(v){let L=new C(v,h);this.floorGroup.add(L);for(let k of f)this.floorGroup.remove(k.mesh)}for(let L of f)L.geometry.dispose()}let le=new Set(this.floorGroup.children.filter(h=>h instanceof C).map(h=>h.geometry));for(let h of At)le.has(h)||h.dispose();let ce=new Map(e.map(h=>[bt(h),h]));for(let[h,f]of ce)this.pool.set(h,[et(f.product,f.defective),et(f.product,f.defective)]);for(let h=0;h<16;h++){let f=new C(this.shadowGeo,this.shadowMat);f.rotation.x=-Math.PI/2,f.visible=!1,f.position.y=1.02,n.add(f),this.shadowPool.push(f)}this.observer=new ResizeObserver(()=>this.resize()),this.observer.observe(t),this.resize(),this.sync(d?e.filter(h=>h.at<1):[]),this.render(0,0)}renderer;scene=new Dt;camera=new jt(-7.2,7.2,4.2,-4.2,.1,80);observer;floorGroup=new Gt;slats;led;spot;pool=new Map;live=new Map;shadowPool=[];shadowGeo=new Vt(1,1);shadowMap;shadowMat;matrix=new Ot;v=new Ht;prevPixels=new Q;phase=0;dead=!1;w=1;h=1;narrow=!1;resize(){let{clientWidth:t,clientHeight:e}=this.node,a=Math.max(2,t),d=Math.max(2,e);if(a===this.w&&d===this.h)return;this.w=a,this.h=d;let n=this.w/this.h;this.narrow=n<1.46;let i=this.narrow?11.05:13.6,s=i/n;this.camera.left=-i*.5,this.camera.right=i*.5,this.camera.top=s*.5,this.camera.bottom=-s*.5,this.camera.position.set(this.narrow?5.8:6.4,this.narrow?7.3:7.8,12.8),this.camera.lookAt(0,this.narrow?1.26:1.12,-.45),this.camera.updateProjectionMatrix(),this.camera.updateMatrixWorld(),(this.prevPixels.x!==this.w||this.prevPixels.y!==this.h)&&(this.renderer.setSize(this.w,this.h,!1),this.prevPixels.set(this.w,this.h))}sync(t){let e=new Set(t.map(a=>a.id));for(let[a,d]of this.live)e.has(a)||(this.scene.remove(d.group),this.pool.get(bt(d.item))?.push(d.group),d.shadow.visible=!1,this.shadowPool.push(d.shadow),this.live.delete(a));for(let a of t)if(!this.live.has(a.id)){let d=this.pool.get(bt(a))?.pop()??et(a.product,a.defective),n=this.shadowPool.pop();if(!n)continue;let i=W[a.product]?.width??1,s=W[a.product]?.depth??1,w=Math.max(.56,Math.min(1.2,Math.max(i,s)*1.3));n.scale.set(w,w*.86,1),n.visible=!0,this.scene.add(d),this.live.set(a.id,{id:a.id,item:a,group:d,shadow:n})}}render(t,e){if(this.dead)return;this.resize();let a=this.scene;e!==this.phase&&(this.phase=e,this.led.color.set(e===1?"#e26f82":e===2?"#ff8b6a":"#ae6aff"),this.led.emissive.copy(this.led.color),this.spot.color.set(e===1?"#d344a0":e===2?"#fa4955":"#8418cf"));let d=this.quiet?0:t/1e3*(e===0?.76:e===1?1.06:1.34)%.128;this.slats.count=86;for(let n=0;n<86;n++){let i=-5.46+n*.128+d;this.matrix.makeTranslation(i,.989,0),this.slats.setMatrixAt(n,this.matrix)}this.slats.instanceMatrix.needsUpdate=!0;for(let n of this.live.values()){let i=n.item,s=gt((t-i.at)/Math.max(1,i.until-i.at),0,1),w=W[i.product]?.height??.8,b=.009*(this.quiet?0:Math.sin(t*.012+i.id)),r=Yt(s),c=Kt(i.lane);n.group.position.set(r,1.04+b,c);let p=this.merchSize(w);n.group.scale.set(p,p,p),n.group.rotation.y=we+.15*Math.sin(i.id*21.05)+(i.defective?.19:0),n.shadow.position.set(r,1.018,c)}this.renderer.render(a,this.camera)}merchSize(t){return $t.clamp(1.11/Math.max(.45,t),.77,1.34)*(this.w<480?1.18:1.04)}project(t,e,a){let d=gt((e-t.at)/Math.max(1,t.until-t.at),0,1),n=W[t.product]?.height??.8,i=this.merchSize(n);return this.v.set(Yt(d),1.05+n*.43*i,Kt(t.lane)).project(this.camera),a.set((this.v.x*.5+.5)*this.w,(.5-this.v.y*.5)*this.h)}stats(){return{drawCalls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles}}dispose(){if(this.dead)return;this.dead=!0,this.observer.disconnect();let t=new Set,e=new Set,a=new Set;(n=>n.traverse(i=>{if(i instanceof C){i.geometry&&t.add(i.geometry);for(let s of Array.isArray(i.material)?i.material:[i.material])if(s&&!e.has(s)){e.add(s);for(let w of Object.values(s))w instanceof Ct&&a.add(w)}}}))(this.floorGroup),t.add(this.shadowGeo),e.add(this.shadowMat),a.add(this.shadowMap);for(let n of t)n.dispose();for(let n of a)n.dispose();for(let n of e)n.dispose();this.scene.clear(),this.pool.clear(),this.live.clear(),this.renderer.dispose(),this.renderer.forceContextLoss(),this.renderer.domElement.remove()}};var Xt=`
.wh *{box-sizing:border-box}
.wh{
 --ink:#fff5ee;--muted:#d0b8d7;--pink:#fdafd9;--green:#a4f6c6;--yellow:#ffe294;--orange:#ffc285;
 position:relative;display:grid;min-width:0;isolation:isolate;color:var(--ink);font:500 13px/1.26 system-ui,sans-serif;
 background:#161125;box-shadow:0 12px 36px #06020cbb;container-type:inline-size;
}
.wh button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.wh :focus-visible{outline:2px solid #fff4ad;outline-offset:3px}
.wh-sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.wh-shift{
 position:relative;z-index:3;display:grid;grid-template-columns:1.55fr 1.2fr .85fr auto;align-items:center;gap:12px;
 min-height:62px;padding:8px 18px;background:linear-gradient(104deg,#311746,#21132d 48%,#151023);border-block:1px solid #725083;
}
.wh-shift>span{min-width:0}
.wh-shift>span:not(.wh-brand){padding-inline-start:13px;border-inline-start:1px solid #745383}
.wh-shift small{display:block;color:#e3c9e6;font-size:9px;font-weight:840;letter-spacing:.13em;white-space:nowrap}
.wh-shift b{display:block;font-weight:900;font-variant-numeric:tabular-nums}
.wh-brand{display:flex;align-items:center;gap:9px}
.wh-sign{
 display:grid;place-items:center;flex:none;width:38px;height:38px;background:#d838a0;color:#fff4ed;
 clip-path:polygon(15% 0,100% 0,100% 78%,78% 100%,0 100%,0 15%);
}
.wh-sign svg{width:26px;height:26px}
.wh-brand b{font-size:clamp(11px,1.8vw,15px);white-space:nowrap}
.wh-lamp{display:inline-block;width:6px;height:6px;margin:0 5px 2px 0;border-radius:50%;background:#fdaddd;box-shadow:0 0 9px #fa4cc8}
.wh[data-wh-level="1"] .wh-lamp{background:#ffcc91;box-shadow:0 0 8px #fe9678}
.wh[data-wh-level="2"] .wh-lamp{background:#ff8982;box-shadow:0 0 10px #ff5b56}
.wh-ship-meter b,.wh-error-meter b{font-size:15px}
.wh-error-meter b[data-low]{color:#ffb39e}
.wh-segments{display:flex;gap:3px;margin-top:3px}
.wh-segments i{width:clamp(4px,.9vw,10px);height:3px;background:#6c4a73;transform:skewX(-19deg)}
.wh-ship-meter [data-lit]{background:#9df4b8;box-shadow:0 0 6px #87dcad80}
.wh-error-meter [data-lit]{background:#ff9a86;box-shadow:0 0 6px #ff978a80}
.wh-clock b{font-size:25px;line-height:1;letter-spacing:-.06em}
.wh-clock[data-last] b{color:#ffd090}
.wh-room{
 position:relative;z-index:1;isolation:isolate;overflow:hidden;min-height:0;
 height:clamp(275px,45vh,465px);background:#151023;touch-action:manipulation;
}
.wh-room:before{content:"";position:absolute;z-index:1;inset:0;pointer-events:none;box-shadow:inset 0 12px 24px -11px #090711,inset 0 -21px 30px -16px #0e0719}
.wh[data-wh-game]{user-select:none}
.wh .wh-spot{touch-action:none}
.wh-spot[data-wh-pressed-source]{outline:2px solid #fff3c1;outline-offset:1px}
.wh-spot[data-wh-drag-source]{opacity:.24}
.wh [data-wh-to][data-wh-pending]{box-shadow:inset 0 0 0 2px #eac685}
.wh .wh-slot[data-state="open"]:not([data-wh-ready]) .wh-box{grid-row:1}
.wh .wh-slot .wh-send{min-height:44px;margin:0 5px 5px}
.wh .wh-slot .wh-send[data-wh-reserve]{visibility:hidden}
.wh-pointer-ghost{position:fixed;inset:0 auto auto 0;z-index:20;pointer-events:none;object-fit:contain;filter:drop-shadow(0 5px 8px #12051f9c);will-change:transform}
.wh-room canvas{width:100%;height:100%;display:block;position:absolute;inset:0;z-index:0;user-select:none;pointer-events:none}
.wh-room[data-fallback] canvas{display:none}
.wh-room[data-fallback]{background:linear-gradient(158deg,#361648 0%,#1d142a 41%,#653d76 42%,#36263f 44%,#39324a 55%,#2a2335 69%,#ae6cb6 70%,#1b1427 71%)}
.wh-room[data-fallback]:after{content:"";position:absolute;z-index:0;inset:42% 0 30%;transform:skewY(-7deg);background:repeating-linear-gradient(99deg,#555063 0 3px,#352d3e 4px 16px);border-block:3px solid #a68abc;opacity:.72}
.wh-belt{position:absolute;inset:0;z-index:2;pointer-events:none}
.wh-room-mark{position:absolute;top:12px;right:13px;z-index:1;padding:3px 7px 4px;background:#21112ecc;border-left:2px solid #f7a5cf;color:#ffddf2;text-align:right;font-size:12px;letter-spacing:.13em;font-weight:900;pointer-events:none}
.wh-room-mark small{display:block;color:#eccce6;font-size:8px}
.wh-room-mark small i{color:#ffd080;font-style:normal;letter-spacing:.02em}
.wh-spot{
 appearance:none;user-select:none;position:absolute;top:0;left:0;display:grid;place-items:center;
 pointer-events:auto;border:1px solid #ffebff53;width:59px;height:53px;border-radius:9px;
 background:#7e688b17;cursor:grab;color:#fff4ff;z-index:1;
 box-shadow:inset 0 0 0 1px #1a112377;
}
.wh-spot[data-new]{animation:wh-in .18s ease-out}
@keyframes wh-in{from{opacity:0}to{opacity:1}}
.wh-spot img{display:none;width:100%;height:100%;object-fit:contain;pointer-events:none}
.wh-room[data-fallback] .wh-spot img{display:block}
.wh-spot>.wh-caption{
 position:absolute;bottom:-1px;left:50%;width:max-content;max-width:136px;overflow:hidden;color:#fff8fc;
 background:#1b102aea;border-radius:2px;padding:1px 5px;font-size:10px;font-weight:820;text-overflow:ellipsis;white-space:nowrap;transform:translate(-50%,100%);
}
.wh-spot .wh-broken{position:absolute;right:-5px;top:-7px;display:grid;place-items:center;background:#722b37;color:#fff5e0;border:1px solid #ffc89b;border-radius:2px;
 padding:1px 4px;font-size:9px;font-weight:900;box-shadow:0 2px 5px #210c26}
.wh-spot .wh-tail{position:absolute;width:3px;height:88%;left:0;bottom:6%;background:#ffe59c;transform-origin:center bottom;opacity:.8;border-radius:3px;pointer-events:none}
.wh-spot[data-low] .wh-tail{background:#ff907f}
.wh-spot:hover,.wh-spot:focus-visible,.wh-spot[aria-pressed=true]{border-color:#ffeab3;background:#ffe7a621;z-index:5;box-shadow:0 0 14px #ffe4a740,inset 0 0 0 1px #f4d189}
.wh-spot[aria-pressed=true] .wh-caption{color:#1e1727;background:#fbe2a5}

.wh-control-status{
 display:grid;grid-template-columns:minmax(104px,1fr) minmax(120px,1.7fr) auto;align-items:center;gap:10px;
 min-height:43px;padding:3px 14px;background:#261634;border-block:1px solid #6c497b;color:#f8e6f4;z-index:3;
}
.wh-control-status [data-wh-selection]{font-weight:770}
.wh-control-status [data-wh-selection] b{color:#ffe8a3}
.wh-control-status .wh-shortkeys{color:#d9badc;font-size:10px;text-align:right}
.wh-boss{
 min-width:0;display:flex;align-items:center;gap:7px;pointer-events:none;
}
.wh-boss b{font-size:11px;display:block;color:#ffd9f6;line-height:1.05}
.wh-boss small{display:block;color:#e3cbe4;line-height:1.15;font-size:10px}
.wh-boss[data-wh-reaction=tilt] small,.wh-boss[data-wh-reaction=nok] small{color:#ffd0a4}
.wh-boss[data-wh-reaction=ok] small,.wh-boss[data-wh-reaction=win] small{color:#c4f6d5}
.wh-boss .wh-avatar{display:block;position:relative;width:35px;height:35px;flex-shrink:0;overflow:hidden;transform-origin:50% 95%;background:#4b275e;border:1px solid #d87cc0;border-radius:50%}
.wh-avatar>span{display:block;position:absolute;background-image:var(--wh-serge);background-size:190px 190px;background-repeat:no-repeat;filter:drop-shadow(0 1px 1px #160e21)}
.wh-avatar .wh-body{width:46px;height:74px;background-position:-1.1px -1.1px;left:-6px;top:20px}
.wh-avatar .wh-head{width:32px;height:37px;left:1px;top:-1px;background-position:-48.8px -1.1px;transform-origin:52% 80%}
.wh .wh-boss[data-wh-reaction=nok] .wh-head{transform:rotate(-5deg)}
.wh .wh-boss[data-wh-reaction=tilt] .wh-head{animation:wh-tilt .33s ease-in-out 2}
.wh .wh-boss[data-wh-reaction=ok] .wh-head,.wh .wh-boss[data-wh-reaction=win] .wh-head{animation:wh-nod .48s ease both}
@keyframes wh-tilt{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(6deg) translateX(1px)}}
@keyframes wh-nod{0%,80%,100%{transform:none}40%{transform:scaleY(.91) translateY(3px) rotate(4deg)}}

.wh-dock{
 display:grid;grid-template-columns:minmax(118px,.74fr) minmax(0,4fr) minmax(118px,.74fr);align-items:end;gap:12px;
 background:repeating-linear-gradient(100deg,#191122 0 4px,#1c1328 4px 8px);
 padding:8px 12px 13px;border-bottom:5px solid #4d3058;
}
.wh-pack{min-width:0}
.wh-packmark{height:20px;display:flex;align-items:center;gap:8px;padding:0 4px 4px;color:#e5c4d6;font-size:9px;font-weight:850;letter-spacing:.13em;white-space:nowrap}
.wh-packmark i{flex:1;height:1px;background:#7a596b}
.wh-orders{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-content:start;gap:6px;min-width:0}
.wh[data-wh-training] .wh-orders{grid-template-columns:repeat(2,minmax(0,1fr))}
.wh-slot{
 position:relative;display:grid;grid-template-rows:1fr auto;align-content:space-between;min-width:0;min-height:95px;
 color:#432826;background:linear-gradient(#ffdfaa 0%,#dfb183 76%,#c88d5f 77%,#ae754c 100%);
 border:1px solid #d6ad85;border-top:4px solid #f9d5a5;border-bottom:0;border-radius:4px 6px 2px 2px;
 box-shadow:0 3px 0 #5d392c,0 5px 5px #0d061844;
}
.wh-slot:before{content:"";position:absolute;pointer-events:none;inset:0 0 auto;height:4px;background:repeating-linear-gradient(90deg,transparent 0 3px,#b47b50a3 3px 4px);opacity:.42}
.wh-slot[data-urgent]{border-top-color:#ff9058}
.wh-slot[data-wh-ready]{border-top-color:#a8eebc;box-shadow:0 3px 0 #426450,0 0 0 1px #8ee9a5}
.wh-slot[data-state="sent"]{border-top-color:#71c39e;background:linear-gradient(#37614e,#2e493e 76%,#284137 77%);color:#e1ffe9;border-color:#659780;box-shadow:none}
.wh-slot[data-state="late"]{background:linear-gradient(#4e304a,#3a253c);color:#ffe7e7;border-color:#8c5676;box-shadow:none}
.wh-slot[data-state="empty"]{
 display:grid;grid-template-rows:auto auto;gap:5px;place-content:center;justify-items:center;
 border:1px dashed #7e628f;background:#20172d88;color:#bfabc6;box-shadow:none;
}
.wh-slot[data-state="empty"] svg{width:24px;height:24px;opacity:.54}
.wh-slot[data-state="empty"]:before{display:none}
.wh-slot .wh-box{
 width:100%;border:0;background:none;color:inherit;display:grid;align-content:start;gap:4px;padding:4px 5px 0;border-radius:2px;user-select:none;text-align:left;
}
.wh-slot .wh-box[disabled]{cursor:default}
.wh-box-top{display:flex;justify-content:space-between;align-items:center;gap:1px;font-size:12px;font-weight:910;min-width:0;white-space:nowrap}
.wh-box-top small{display:inline-grid;place-items:center;background:#644132;color:#fff1d3;min-width:14px;height:14px;padding-inline:2px;border-radius:2px;font-size:9px}
.wh-rush{position:relative;display:flex;align-items:center;gap:2px;padding:1px 4px 4px;color:#fff6e2;background:#773b38;border-radius:2px;font-size:9px;white-space:nowrap}
.wh-rush svg{width:10px;height:12px;color:#fac46c;flex:none;fill:#fac46c}
.wh-rush i{position:absolute;inset:auto 0 0;height:2px;transform:scaleX(var(--wh-rush-left,1));transform-origin:left;background:#ffd06d}
.wh-rush[data-wh-expiring]{background:#9d292c}
.wh-box-items{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px;min-height:27px}
.wh-part{
 position:relative;display:grid;place-items:center;min-width:0;aspect-ratio:1;max-height:43px;
 border:1px solid #895641;background:#624232;border-radius:3px;box-shadow:inset 0 1px 3px #331f0b5c;
}
.wh-part img{width:100%;height:100%;min-width:0;max-height:43px;object-fit:contain;pointer-events:none}
.wh-part[data-wh-collected]{background:#294f3b;border-color:#3e8f63}
.wh-part[data-wh-collected] img{opacity:.57}
.wh-part[data-wh-collected]:after{position:absolute;right:0;bottom:0;content:"\u2713";font-size:13px;color:#daffd4;text-shadow:0 1px 3px #000;font-weight:900}
.wh-slot .wh-send{
 display:flex;align-items:center;justify-content:center;gap:2px;
 margin:4px 4px 5px;min-width:0;min-height:26px;padding:1px 4px;border:1px solid #447858;border-radius:3px;background:#294c3a;
 white-space:nowrap;font-size:11px;font-weight:850;color:#f1ffec;letter-spacing:-.02em;
}
.wh-slot .wh-send svg{width:13px;height:13px;flex:none}
.wh-slot .wh-send:disabled{background:transparent;border-color:transparent;color:inherit;cursor:default}
.wh-slot[data-wh-ready] .wh-send:hover{background:#225833}
.wh-slot[data-state="sent"] .wh-send{color:#d3ffe2}
.wh-dock>.wh-button{
 position:relative;display:grid;justify-items:center;align-content:center;min-width:0;min-height:95px;
 gap:3px;padding:5px 7px;border:0;text-align:center;font-weight:870;
}
.wh-dock>.wh-return{
 border:1px solid #7ec5cf;border-bottom:4px solid #447c89;border-radius:28px 8px 5px 5px;
 background:linear-gradient(152deg,#254f5e,#1b374a 78%);
 color:#d5f7ff;
}
.wh-dock>.wh-defect{background:#c78d60;color:#ffebda;border-radius:2px;border:0;isolation:isolate;clip-path:polygon(11% 0,89% 0,100% 15%,100% 100%,0 100%,0 15%)}
.wh-defect:before{content:"";position:absolute;z-index:-1;inset:1px 1px 5px;background:repeating-linear-gradient(-40deg,#6e3939 0 6px,#4c2639 6px 12px);clip-path:inherit}
.wh-defect:after{content:"";position:absolute;z-index:-1;inset:12px 4px 9px;background:#562f3d;clip-path:inherit}
.wh-dock>.wh-defect:focus-visible{outline-offset:-6px}
.wh-button small{font-size:9px;font-weight:720;line-height:1}
.wh-button svg{width:29px;height:29px;display:block}
.wh-return svg{color:#c2f6f1}
.wh-defect svg{color:#ffca91}
.wh-dock kbd{position:absolute;top:5px;right:5px;font:780 9px/1 system-ui,sans-serif;border:1px solid currentColor;border-radius:2px;padding:2px 3px;opacity:.82}
.wh [data-wh-to]:hover{filter:brightness(1.13)}
.wh [data-wh-to][data-wh-hover]{box-shadow:inset 0 0 0 2px #fff3c1;color:#fff9dc;background:#63475d}
.wh[data-wh-holding] .wh-dock [data-wh-to]:not([disabled]){cursor:copy}
.wh [data-wh-flash=bad]{animation:wh-bad .38s linear}
.wh [data-wh-flash=good]{animation:wh-good .38s linear}
@keyframes wh-bad{0%{box-shadow:inset 0 0 0 2px #fc9996,0 0 12px #fb729e4f}100%{box-shadow:none}}
@keyframes wh-good{0%{box-shadow:inset 0 0 0 2px #aeffdc,0 0 12px #a0edc846}100%{box-shadow:none}}

.wh-practice{display:flex;align-items:center;gap:10px;min-height:39px;padding:5px 12px;background:#ffdea4;color:#352133;border-bottom:1px solid #7b4d70;z-index:3}
.wh-practice strong{font-size:13px}
.wh-practice-step{display:flex;gap:3px;flex:none}
.wh-practice-step i{width:7px;height:7px;background:#ac746c;border-radius:1px;transform:rotate(45deg)}
.wh[data-wh-step="0"] .wh-practice-step i:nth-child(1),
.wh[data-wh-step="1"] .wh-practice-step i:nth-child(-n+2),
.wh[data-wh-step="2"] .wh-practice-step i:nth-child(-n+3),
.wh[data-wh-step="3"] .wh-practice-step i,
.wh[data-wh-step="4"] .wh-practice-step i{background:#613164}
.wh-tutorial-trace{position:absolute;z-index:6;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.wh-tutorial-trace[hidden]{display:none}
.wh-course{fill:none;stroke:#ffeb99;stroke-width:2px;stroke-dasharray:3 7;opacity:.88;filter:drop-shadow(0 1px 3px #16081a)}
.wh-coach-dot{fill:#fff6ba;stroke:#663558;stroke-width:1px;offset-distance:0%;animation:wh-route 1.8s ease-in-out infinite}
.wh[data-wh-training] [data-wh-coach]{box-shadow:inset 0 0 0 2px #fff2a7,0 0 15px #fdc78972;animation:wh-demo 1.8s ease-in-out infinite}
@keyframes wh-route{0%{offset-distance:0%;opacity:0}17%,75%{opacity:1}100%{offset-distance:100%;opacity:0}}
@keyframes wh-demo{0%,100%{box-shadow:inset 0 0 0 2px #fff2a7,0 0 12px #fdc78944}50%{box-shadow:inset 0 0 0 2px #fff8cc,0 0 21px #fdc789a2}}
.wh[data-wh-quiet] *{animation:none!important}
.wh[data-wh-quiet] .wh-coach-dot{display:none}

@container (max-width:720px){
 .wh-dock{grid-template-columns:96px minmax(0,1fr) 96px;gap:7px;padding-inline:8px}
 .wh-slot .wh-box{padding-inline:3px}
 .wh-dock>.wh-button{padding:5px}
 .wh-room{height:clamp(218px,40vh,374px)}
 .wh-control-status{gap:7px;padding-inline:9px}
}
@container (max-width:570px){
 .wh-shift{gap:6px;padding:5px 8px;min-height:51px;grid-template-columns:1.28fr 1fr .85fr auto;}
 .wh-shift>span:not(.wh-brand){padding-inline-start:5px}
 .wh-shift small{font-size:7.6px;letter-spacing:.075em}
 .wh-brand{gap:4px}
 .wh-sign{width:27px;height:27px}
 .wh-sign svg{width:18px;height:18px}
 .wh-brand b{font-size:11px}
 .wh-ship-meter b,.wh-error-meter b{font-size:13px}
 .wh-segments{gap:2px}
 .wh-segments i{width:4px}
 .wh-clock b{font-size:21px}
 .wh-room{height:clamp(176px,29vh,274px)}
 .wh-room-mark{font-size:9px;top:5px;right:5px;padding:2px 4px}
 .wh-room-mark small{font-size:7px}
 .wh-control-status{grid-template-columns:minmax(111px,1fr) minmax(0,1.25fr);min-height:39px;font-size:11px}
 .wh-control-status .wh-shortkeys{display:none}
 .wh-boss .wh-avatar{width:31px;height:31px}
 .wh-dock{grid-template-columns:1fr 1fr;gap:6px;padding:4px 7px 8px}
 .wh-pack{grid-column:1/-1;grid-row:1}
 .wh-orders{grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
 .wh-packmark{height:15px;font-size:8px}
 .wh-slot{min-height:77px}
 .wh-slot[data-state="empty"]{min-height:65px}
 .wh-box-items{min-height:22px}
 .wh-slot .wh-send{font-size:10px;min-height:29px}
 .wh-dock>.wh-button{min-height:46px;grid-template-columns:29px 1fr;grid-template-rows:auto auto;justify-items:start;gap:0 5px;padding:4px 7px}
 .wh-button>span{grid-row:1/3}
 .wh-button svg{width:24px;height:24px}
 .wh-button kbd{display:none}
 .wh-spot{width:44px;height:44px;border-radius:7px}
 .wh-spot>.wh-caption{font-size:8px;max-width:92px;padding:0 3px}
 .wh-spot .wh-broken{font-size:7px}
 .wh-practice{gap:7px;min-height:37px}
 .wh-practice strong{font-size:11px}
}
@media (prefers-reduced-motion:reduce){.wh *{animation:none!important}.wh-coach-dot{display:none}}

/* V6.7 \xB7 Thermal shipping slips, dispatch stencil and visibly distinct docks. */
.wh .wh-shift{color:#231c21;background:radial-gradient(circle,#50312425 .55px,transparent .9px) 0 0/4px 4px,#f3e4c9;border-block:1px solid #bd996b;border-bottom:3px solid #a72562}
.wh .wh-shift>span:not(.wh-brand){border-inline-start:1px dashed #7e625699}
.wh .wh-shift small{color:#503845}
.wh .wh-sign{background:#a32363;color:#fff1dd}
.wh .wh-ship-meter b,.wh .wh-clock b{color:#171b20;font-style:italic;letter-spacing:-.065em;font-size:clamp(18px,2.7vw,29px);line-height:1}
.wh .wh-error-meter b{color:#362625}
.wh .wh-error-meter b[data-low],.wh .wh-clock[data-last] b{color:#9e211c}
.wh .wh-segments i{background:#b49e91}
.wh .wh-ship-meter [data-lit]{background:#306445;box-shadow:none}
.wh .wh-error-meter [data-lit]{background:#ae3227;box-shadow:none}
.wh .wh-room-mark{background:#f8e6c6;color:#241b2c;clip-path:polygon(5% 0,100% 0,96% 100%,0 100%);border:0;padding:5px 10px 5px}
.wh .wh-room-mark small{color:#713252}
.wh .wh-room-mark small i{color:#ac245c}
.wh .wh-spot>.wh-caption{background:#f5e4c8;color:#281d27;box-shadow:0 2px 4px #0f071b8c;font-weight:900;border-radius:0}
.wh .wh-spot[aria-pressed=true] .wh-caption{color:#1e1727;background:#fbe2a5}
.wh .wh-control-status{background:#21172b;border-block:1px solid #835171;border-bottom:2px solid #98586e}
.wh .wh-dock{border-bottom:5px solid #962756;background:radial-gradient(circle,#f2d3ff18 .6px,transparent 1px) 0 0/4px 4px,#26182d}
.wh .wh-packmark{color:#f1ddc2;border-bottom:1px dashed #e6bc9d60}
.wh .wh-slot:not([data-state="empty"]):not([data-state="sent"]):not([data-state="late"]){
 color:#241d24;border:0;border-top:4px solid #d1a96c;border-radius:0 8px 0 0;
 background:repeating-linear-gradient(0deg,#f5e8cf 0 17px,#efdcb6 17px 18px);box-shadow:0 3px #8e674e;
}
.wh .wh-slot[data-urgent]:not([data-state="empty"]):not([data-state="sent"]):not([data-state="late"]){border-top-color:#bd3829}
.wh .wh-slot[data-wh-ready]:not([data-state="empty"]):not([data-state="sent"]):not([data-state="late"]){border-top-color:#338052;box-shadow:0 3px #285643,0 0 0 1px #8ee9a5}
.wh .wh-slot[data-state="empty"]{border:1px dashed #ad8799;border-radius:0;background:#24192d;color:#ddc3d1}
.wh .wh-box-top small{background:#392535}
.wh .wh-part{background:#3b3038;border:1px solid #714957;border-radius:0;box-shadow:none}
.wh .wh-part[data-wh-collected]{background:#294f3b;border-color:#3e8f63}
.wh .wh-dock>.wh-return{
 border:1px solid #95d1df;border-bottom:4px solid #173b64;border-radius:0 10px 0 0;
 background:repeating-linear-gradient(138deg,#315782 0 8px,#2a4b70 8px 10px);color:#f7ecdb
}
.wh .wh-dock>.wh-defect{background:#e2af6c;clip-path:polygon(7% 0,93% 0,100% 15%,100% 100%,0 100%,0 15%);color:#fff3dc}
.wh .wh-defect:before{inset:2px 2px 4px;background:repeating-linear-gradient(-40deg,#3b211f 0 6px,#b9663c 6px 12px)}
.wh .wh-defect:after{inset:7px 5px 6px;background:#662e30}
.wh .wh-practice{background:#f4e5c7;color:#33242d;border-bottom:3px solid #a22764}
.wh [data-wh-to]:focus-visible{outline:2px solid #f5b750;outline-offset:-3px}
@container(max-width:570px){
 .wh .wh-ship-meter b,.wh .wh-clock b{font-size:18px}
 .wh .wh-room-mark{padding:3px 6px}
 .wh .wh-dock>.wh-return{border-radius:0 7px 0 0}
}

/* V6.9 live set: photograph-like drawn distance plate, practical LED rail and scan station. */
.wh .wh-room,.wh .wh-room[data-fallback]{
 background:linear-gradient(180deg,#10091b12 0 34%,#130b2256 58%,#160c20 100%),var(--wh-set) center 46%/cover no-repeat,#211632;
}
.wh .wh-room::before{box-shadow:inset 0 0 28px #1007196b,inset 0 -21px 25px -14px #110b20}
.wh .wh-room canvas{z-index:1}
.wh-set-wash{position:absolute;inset:0;pointer-events:none;z-index:0;background:linear-gradient(110deg,#4511404d 3%,transparent 42% 72%,#22395135);box-shadow:inset 0 0 42px #2115355e}
.wh .wh-room[data-fallback]::after{z-index:1;inset:39% 0 26%;transform:skewY(-7deg);border-block:3px solid #d59fc4;border-bottom-width:5px;background:repeating-linear-gradient(96deg,#5b4c62 0 1px,#332c3d 3px 12px,#41364d 13px 15px);box-shadow:0 12px 0 #120d20c9,0 13px 0 #e042af88;opacity:.97}
.wh .wh-wayfinding{position:absolute;z-index:2;top:11px;left:13px;pointer-events:none;padding:6px 12px 5px;background:#671542ed;border-inline-start:3px solid #f59bd3;color:#ffedf9;box-shadow:0 4px 11px #1c10258f}
.wh .wh-wayfinding span{display:block;font:950 clamp(16px,2.2vw,26px)/1 system-ui,sans-serif;letter-spacing:-.07em}
.wh .wh-wayfinding small{display:block;color:#ffcced;font-size:8px;font-weight:840;letter-spacing:.11em;margin-top:3px}
.wh .wh-room-mark{background:#1b1024ed;color:#fcebf7;clip-path:none;border-block-start:2px solid #c977b7;border-inline-end:1px solid #ac689c}
.wh .wh-room-mark small{color:#f3c9e6}
.wh .wh-room-mark small i{color:#ffb5d8}
.wh .wh-shift{color:#fff3fa;background:linear-gradient(109deg,#4a1341,#261329 62%,#211829);border-color:#9f577f;border-bottom:3px solid #cc438e}
.wh .wh-shift>span:not(.wh-brand){border-inline-start-color:#a87092}
.wh .wh-shift small{color:#f4c9e4}
.wh .wh-sign{background:#9f1d67;clip-path:none;border:1px solid #ed99d0;border-block-start-width:2px;color:#ffe9f7}
.wh .wh-ship-meter b,.wh .wh-clock b{color:#fff1fc;font-style:normal;letter-spacing:-.055em;font-variant-numeric:tabular-nums}
.wh .wh-error-meter b{color:#fff1fc}
.wh .wh-error-meter b[data-low],.wh .wh-clock[data-last] b{color:#ffbc9b}
.wh .wh-segments i{background:#846281;transform:none}
.wh .wh-ship-meter [data-lit]{background:#98e6b4}
.wh .wh-error-meter [data-lit]{background:#ffa280}
.wh .wh-spot{border-color:#f8cbeb9c;background:#21112d5c}
.wh .wh-spot>.wh-caption{color:#fff5fc;background:#21112bf3;border-block-start:1px solid #d782b4;box-shadow:0 2px 6px #100919a3}
.wh .wh-spot[aria-pressed=true] .wh-caption{color:#28162d;background:#fde4ab;border-color:#ffe8b7}
.wh .wh-control-status{border-block-color:#9d4c83;background:#25182d;color:#faecf7}
.wh .wh-dock{background:linear-gradient(0deg,#191323,#2f1933);border-bottom-color:#b33979}
.wh .wh-packmark{color:#f1d1e5;letter-spacing:.08em}
.wh .wh-slot:not([data-state="empty"]):not([data-state="sent"]):not([data-state="late"]){background:repeating-linear-gradient(0deg,#f9edf1 0 19px,#f0d7e4 19px 20px)}
.wh .wh-slot[data-state="empty"]{background:#2c1f37;border-color:#977395}
.wh .wh-box-top{font-variant-numeric:tabular-nums}
.wh .wh-dock>.wh-return{background:linear-gradient(126deg,#294b65,#1d3448);border:1px solid #94bdd7;border-bottom:4px solid #274663;border-radius:0;color:#e3f6ff}
.wh .wh-dock>.wh-defect{clip-path:none;border:1px solid #d8926d;border-bottom:4px solid #8e463d;border-radius:0;background:#512e3a;color:#fff4ea}
.wh .wh-defect:before,.wh .wh-defect:after{display:none}
.wh .wh-dock>.wh-defect svg{color:#ffd7a3}
@container(max-width:570px){
 .wh .wh-wayfinding{top:5px;left:6px;padding:4px 6px}
 .wh .wh-wayfinding small{font-size:7px;letter-spacing:.035em}
 .wh .wh-shift small{font-size:7px;letter-spacing:.025em}
 .wh .wh-dock>.wh-return{border-radius:0}
}

@container(max-width:355px){
 .wh .wh-brand .wh-sign{display:none}
 .wh .wh-brand>span:nth-child(2){min-width:0}
 .wh .wh-brand b{white-space:normal;font-size:10px}
 .wh .wh-shift{gap:4px;padding-inline:6px;grid-template-columns:1.28fr 1.04fr .74fr auto}
}

/* V6.9.2: true oversized box targets, independent timer rails per open order. */
.wh .wh-slot:not([data-state="empty"]){
 min-height:128px;border-radius:4px;grid-template-rows:minmax(0,1fr) auto;
}
.wh .wh-slot .wh-box{
 min-height:98px;height:100%;padding:7px 7px 5px;align-content:space-between;gap:6px;border-radius:2px;
}

.wh .wh-slot[data-wh-ready] .wh-send{min-height:44px;margin:0 5px 5px;white-space:normal}
.wh .wh-dock{align-items:stretch}
.wh .wh-packmark{margin-bottom:5px}
.wh .wh-dock>.wh-button{min-height:64px}
.wh .wh-box-items{gap:3px;min-height:30px}
.wh .wh-part,.wh .wh-part img{max-height:47px}
.wh .wh-urgent-mark{background:#713244;color:#fff4e9;padding:2px 4px;display:inline-flex;align-items:center;gap:2px;border-radius:2px;font:850 9px/1.1 system-ui,sans-serif}
.wh .wh-urgent-mark svg{width:9px;height:11px;color:#ffd69a;flex:none}
.wh .wh-box-deadline{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px;min-height:24px;padding:2px 4px 4px;background:#443246;color:#fff5ee;font-size:9px;line-height:1.04;font-weight:840;text-align:left}
.wh .wh-box-deadline[hidden]{display:none}
.wh-box-deadline strong{font-variant-numeric:tabular-nums;font-size:13px;font-weight:950;letter-spacing:-.03em}
.wh .wh-box-deadline i{position:absolute;height:2px;inset:auto 0 0;background:#fdb5da;transform-origin:left;transform:scaleX(var(--wh-order-left,1))}
.wh .wh-slot[data-wh-last-chance] .wh-box-deadline{background:#871e33;color:#fff9e9;box-shadow:inset 0 0 0 1px #ffb594}
.wh .wh-slot[data-wh-last-chance] .wh-box-deadline i{background:#ffd096}
.wh .wh-slot[data-wh-last-chance] .wh-box-deadline strong{font-size:15px}
.wh .wh-part[data-wh-tentative]{background:#735024;border-color:#ffd080;box-shadow:inset 0 0 0 2px #e6a65159}
.wh .wh-part[data-wh-tentative] img{opacity:.57}
.wh .wh-part[data-wh-tentative]:after{position:absolute;right:2px;bottom:1px;content:"···";font-size:15px;line-height:1;color:#fff4d0;text-shadow:0 1px 3px #201309;font-weight:950}
.wh .wh-slot:has(.wh-box[data-wh-hover]){outline:2px solid #fff3c1;outline-offset:1px}
.wh[data-wh-holding] .wh-slot[data-state="open"] .wh-box:not([disabled]){box-shadow:inset 0 0 0 1px #744c6d}
@container(max-width:570px){
 .wh .wh-slot:not([data-state="empty"]){min-height:101px}
 .wh .wh-slot .wh-box{min-height:78px;padding:5px;gap:3px}
 .wh .wh-dock>.wh-button{min-height:46px}
 .wh .wh-box-items{min-height:23px}
 .wh .wh-part,.wh .wh-part img{max-height:32px}
 .wh .wh-packmark{margin-bottom:2px}
}
/* Часы смены рядом с лентой и коробками; ни один слой не перекрывает ввод. */
.wh .wh-shift{grid-template-columns:1.55fr 1.2fr .85fr}
.wh .wh-control-status{grid-template-columns:minmax(104px,1fr) minmax(0,1.65fr) auto auto}
.wh .wh-clock{
 display:flex;flex-flow:row wrap;align-items:center;justify-content:center;gap:2px 6px;
 min-width:65px;padding:3px 6px;border:1px solid #d780b7;border-radius:4px;
 background:#311636;color:#f6d4eb;pointer-events:none;
}
.wh .wh-clock small{font-size:8px;font-weight:780;white-space:nowrap;letter-spacing:.045em}
.wh .wh-clock b{font-size:clamp(16px,2.4vw,25px);font-weight:860;font-variant-numeric:tabular-nums;white-space:nowrap}
.wh .wh-clock[data-last]{border-color:#ffbc9b;background:#562333}
@container(max-width:570px){
 .wh .wh-shift{grid-template-columns:1.28fr 1.04fr .74fr}
 .wh .wh-control-status{grid-template-columns:minmax(0,1fr) minmax(0,1.1fr) auto;gap:5px}
 .wh .wh-control-status .wh-shortkeys{display:none}
}

`;var at="warehouse-v65-r1",yt=["\u0420\u0430\u0437\u043C\u0438\u043D\u043A\u0430","\u041D\u0430\u0447\u0430\u043B\u0441\u044F \u043F\u0438\u0437\u0434\u0435\u0446","\u041D\u043E\u0432\u043E\u0433\u043E\u0434\u043D\u0438\u0439 \u0447\u0430\u0441 \u043F\u0438\u043A"],ue=["dumpling","tarragon","potato","football","street-ball","gold-boot","black-boot","cape-verde","rashford","headset","smartphone","water","mandarin"],me=["sock","grinch","medical","duck","guitar","dumbbell","snowman","trophy","wb-box","secret-pack","gift"],be=[["tarragon","water"],["football","street-ball"],["gold-boot","black-boot"],["cape-verde","rashford"]],ge=[{at:0,ends:2e4,n:2,motion:8200,extra:0,incoming:2425},{at:2e4,ends:45e3,n:3,motion:7e3,extra:3,incoming:1730},{at:45e3,ends:7e4,n:3,motion:6650,extra:3,incoming:1620},{at:7e4,ends:95e3,n:4,motion:5700,extra:4,incoming:1475},{at:95e3,ends:12e4,n:4,motion:5250,extra:4,incoming:1375}],xt=(o,t)=>o[Math.min(o.length-1,Math.floor(t()*o.length))],q=(o,t)=>{let e=[...o];for(let a=e.length-1;a>0;a--){let d=Math.min(a,Math.floor(t()*(a+1)));[e[d],e[a]]=[e[a],e[d]]}return e};function Mt(o,t=1){return o<2e4*t?0:o<7e4*t?1:2}function Zt(o,t){let e=Number.isFinite(t?.time)&&Number(t?.time)>0?Number(t?.time):1,a=s=>Math.round(s*e),d=[],n=[];ge.forEach((s,w)=>{let b=q(ue,o),r=[],c=w===0?-1:Math.floor(o()*s.n),p=w>0?xt(be,o):null,y=w===0?[2,3]:w<3?[2,3,3]:[2,2,3,4],u=q(y,o),l=q(Array.from({length:s.n},(m,x)=>x),o),M=[...b];if(p)for(let m of p){let x=M.indexOf(m);x>=0&&M.splice(x,1)}let z=l.map((m,x)=>p?.[x]);for(let m=0;m<s.n;m++){let x=l.indexOf(m),S=u[m],I=z[x]?[z[x]]:[];for(;I.length<S;)I.push(M.shift());let _={id:128+d.length,slot:m,at:a(s.at),until:a(s.ends),urgent:m===c,need:I,filled:I.map(()=>null),state:"open"};r.push(_),d.push(_)}let T=[],E=r.find(m=>m.urgent),R=q(r,o),G=new Map(R.map(m=>[m.id,q(m.need,o)]));for(let m=0;m<4;m++)for(let x of m%2===0&&E?[E,...R.filter(S=>S!==E)]:R){let S=G.get(x.id)?.shift();S&&T.push({o:x,product:S,defective:!1})}if(E){let m=T.filter(S=>S.o===E),x=T.filter(S=>S.o!==E);T.length=0,T.push(m[0],x.shift(),...m.slice(1).flatMap((S,I)=>I===0&&x.length?[S,x.shift()]:[S]),...x)}for(let m=0;m<s.extra;m++){let x=(m+w)%2===0,S={product:xt(x?r.flatMap(_=>_.need):me,o),defective:x},I=Math.min(T.length,2+Math.floor((m+1)/(s.extra+1)*(T.length-1)));T.splice(I,0,S)}let K=E?T.map(m=>m.o).lastIndexOf(E):-1;if(T.forEach((m,x)=>{let S=s.at+650+x*s.incoming+Math.floor(o()*161),I=Math.min(s.ends-340,S+s.motion+x%2*120);n.push({id:n.length,product:m.product,at:a(S),until:a(I),lane:(x+w)%2,defective:m.defective,order:m.o?.id??null,state:"waiting"})}),E&&K>=0){let m=n[n.length-T.length+K];E.until=a(Math.min(s.ends-3500,Math.max(s.at+13500,Math.round(m.at/e)+6100)))}});let i=d.map(s=>s.need.join("+")).join("/");return{revision:at,phase:"shift",deadline:a(12e4),clockFactor:e,orders:d,items:n,errors:0,shipped:0,urgent:0,log:[],result:null,cohort:i}}var kt=(o,t)=>o.orders.filter(e=>e.at<=t&&t<e.until&&e.state==="open"),rt=(o,t)=>o.orders.filter(e=>e.at<=t&&t<e.until),Qt=(o,t)=>o.items.filter(e=>e.at<=t&&t<e.until&&e.state==="waiting"),F=o=>o.filled.every(Boolean);function xe(o,t,e){return t.defective?"defect":t.order===null?"return":kt(o,e).filter(a=>a.need.some((d,n)=>d===t.product&&!a.filled[n])).sort((a,d)=>a.until-d.until)[0]?.id}function Jt(o,t,e){let a=e==="clock"&&o.shipped>=12;o.phase="done",o.deadline=null,o.result={won:a,reason:a?"\u0421\u043C\u0435\u043D\u0430 \u0437\u0430\u043A\u0440\u044B\u0442\u0430. \u0417\u0430\u043A\u0430\u0437\u044B \u0443\u0441\u043F\u0435\u043B\u0438 \u0443\u0435\u0445\u0430\u0442\u044C.":e==="errors"?"\u041F\u044F\u0442\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430 \u2014 \u0441\u043C\u0435\u043D\u0430 \u0437\u0430\u043A\u043E\u043D\u0447\u0438\u043B\u0430\u0441\u044C \u0440\u0430\u043D\u044C\u0448\u0435.":"\u0421\u043C\u0435\u043D\u0430 \u0437\u0430\u043A\u043E\u043D\u0447\u0438\u043B\u0430\u0441\u044C. \u0414\u043E 12 \u0437\u0430\u043A\u0430\u0437\u043E\u0432 \u043D\u0435 \u0445\u0432\u0430\u0442\u0438\u043B\u043E.",score:`${o.shipped} / 12 \u0437\u0430\u043A\u0430\u0437\u043E\u0432 \xB7 ${o.errors} \u043E\u0448\u0438\u0431\u043E\u043A`,outcome:a?"win":e==="clock"?"timeout":"loss",at:t}}function vt(o,t){o.errors++,o.errors>=5&&Jt(o,t,"errors")}function te(o,t,e){if(o.result||o.revision!==at||!Number.isFinite(e)||e<0)return!1;let a=Math.floor(e),d=o.deadline??12e4,n=Math.min(a,d),i=!1,s=o.items.filter(r=>r.state==="waiting"&&r.until<=n),w=o.orders.filter(r=>r.state==="open"&&r.until<=n),b=[...s.map(r=>({at:r.until,i:r,o:null})),...w.map(r=>({at:r.until,i:null,o:r}))].sort((r,c)=>r.at-c.at||(r.i?0:1)-(c.i?0:1));for(let r of b){if(r.i){let c=r.i;c.state="missed",o.log.push({at:r.at,action:"miss",ok:!1,item:c.id,expected:c.defective?"defect":c.order??"return",why:"\u0422\u043E\u0432\u0430\u0440 \u0443\u0435\u0445\u0430\u043B \u0441 \u043B\u0435\u043D\u0442\u044B."}),vt(o,r.at)}else if(r.o){let c=r.o;c.state="late",o.log.push({at:r.at,action:"late",ok:!1,order:c.id,why:c.urgent?"\u0421\u0440\u043E\u0447\u043D\u044B\u0439 \u0437\u0430\u043A\u0430\u0437 \u043D\u0435 \u0443\u0441\u043F\u0435\u043B\u0438 \u043E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C.":"\u041A\u043E\u0440\u043E\u0431\u043A\u0443 \u043D\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u0438\u043B\u0438."}),F(c)&&vt(o,r.at)}if(i=!0,o.result)return!0}if(n>=d)return Jt(o,d,"clock"),!0;if(t.type==="tick")return i;if(t.type==="place"){let r=o.items.find(l=>l.id===t.item&&l.state==="waiting"&&l.at<=a&&a<l.until);if(!r||typeof t.to!="number"&&!["return","defect"].includes(t.to))return i;let c=xe(o,r,a),p=typeof t.to=="number"?kt(o,a).find(l=>l.id===t.to):void 0;if(typeof t.to=="number"&&!p)return i;let y=p?.need.findIndex((l,M)=>l===r.product&&!p.filled[M])??-1,u=typeof t.to=="number"?!r.defective&&r.order!==null&&y>=0:c===t.to;return r.state="sorted",o.log.push({at:a,action:"place",item:r.id,chosen:t.to,expected:c??r.order??"return",ok:u,...u?{}:{why:r.defective?"\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0451\u043D\u043D\u044B\u0439 \u0442\u043E\u0432\u0430\u0440 \u043D\u0443\u0436\u043D\u043E \u043E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C \u0432 \u0431\u0440\u0430\u043A.":r.order===null?"\u0422\u0430\u043A\u043E\u0439 \u0442\u043E\u0432\u0430\u0440 \u043D\u0435 \u043D\u0443\u0436\u0435\u043D \u043D\u0438 \u043E\u0434\u043D\u043E\u043C\u0443 \u0437\u0430\u043A\u0430\u0437\u0443.":"\u0422\u043E\u0432\u0430\u0440 \u043F\u043E\u043B\u043E\u0436\u0438\u043B\u0438 \u043D\u0435 \u0432 \u0442\u0443 \u043A\u043E\u0440\u043E\u0431\u043A\u0443."}}),u&&p&&(p.filled[y]=r.product),u||vt(o,a),!0}if(t.type==="ship"){let r=kt(o,a).find(c=>c.id===t.order);return!r||!F(r)?i:(r.state="sent",r.sentAt=a,o.shipped++,r.urgent&&o.urgent++,o.log.push({at:a,action:"ship",order:r.id,ok:!0}),!0)}return i}var nt=o=>new URL("../../"+o,import.meta.url).href,ve=nt("trials/assets/art/v69/warehouse.webp"),ae=nt("art/map/residents/anime/serge-atlas.webp"),ke={nok:"voice-v66/warehouse-serge-nok.mp3",start:"voice-v68/warehouse-serge-start.mp3",firstError:"voice-v68/warehouse-serge-first-error.mp3",rush:"voice-v68/warehouse-serge-rush.mp3",ok:"voice-v65/warehouse-serge-ok.mp3",tilt:"voice-v65/warehouse-serge-tilt.mp3",win:"voice-v65/warehouse-serge-win.mp3"},Tt=o=>nt("audio/city-v4/"+ke[o]),st=(o,t=!1)=>nt(mt(o,t)),ye=(o,t=!1)=>mt(o,t).replace(/^trials\//,""),O=o=>W[o]?.name??"\u0422\u043E\u0432\u0430\u0440",Me={"cape-verde":"\u041A\u0430\u0431\u043E-\u0412\u0435\u0440\u0434\u0435",rashford:"\u0420\u044D\u0448\u0444\u043E\u0440\u0434",dumpling:"\u041F\u0435\u043B\u044C\u043C\u0435\u043D\u044C",tarragon:"\u0422\u0430\u0440\u0445\u0443\u043D",grinch:"\u0413\u0440\u0438\u043D\u0447",mandarin:"\u041C\u0430\u043D\u0434\u0430\u0440\u0438\u043D",medical:"\u0410\u043F\u0442\u0435\u0447\u043A\u0430",headset:"\u041D\u0430\u0443\u0448\u043D\u0438\u043A\u0438","wb-box":"\u041A\u043E\u0440\u043E\u0431\u043A\u0430 WB",sock:"\u041D\u043E\u0441\u043E\u043A",snowman:"\u0421\u043D\u0435\u0433\u043E\u0432\u0438\u043A",trophy:"\u041A\u0443\u0431\u043E\u043A",water:"\u0412\u043E\u0434\u0430",gift:"\u041F\u043E\u0434\u0430\u0440\u043E\u043A",duck:"\u0423\u0442\u043E\u0447\u043A\u0430"},V=o=>typeof o=="number"?"\u0417\u0430\u043A\u0430\u0437 \u2116"+o:o==="return"?"\u0412\u043E\u0437\u0432\u0440\u0430\u0442":o==="defect"?"\u0411\u0440\u0430\u043A":"\u041D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D",H=o=>String(o??"").replace(/[<>&"']/g,t=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&#39;"})[t]??t),N=o=>`<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${o}</svg>`,B={crate:N('<path d="M5 10 16 4l11 6v13l-11 5-11-5Zm0 0 11 5 11-5m-11 5v13m-5-21 11 5v5"/>'),reject:N('<path d="M5 9h22m-19 0 2 17h12l2-17M12 9V5h8v4m-7 6 6 6m0-6-6 6"/>'),return:N('<path d="M4 23h21m-19 4h16m-3-7h4l4-4v-6a4 4 0 0 0-4-4H6m5-4-5 4 5 4m15 6h-8l-3 3H7"/>'),send:N('<path d="m3 16 25-11-8 22-4-8-7-1 19-13M6 22l-3 3m9-2-2 5"/>'),urgent:N('<path d="M18 3 6 18h9l-1 11 12-15h-9Z"/>')},P={start:"\u041D\u0443 \u0447\u0451, \u0447\u0435\u043C\u043F\u0438\u043E\u043D. \u041F\u043E\u0433\u043D\u0430\u043B\u0438",firstError:"\u041D\u0435 \u0442\u0443\u0434\u0430",rush:"\u0411\u043B\u044F, \u0432\u0441\u0451 \u043F\u043E\u0435\u0445\u0430\u043B\u043E",idle:"\u041D\u0430 \u0441\u043C\u0435\u043D\u0435",good:"\u0414\u044F\u043A\u0443\u044E, \u0447\u0435\u043C\u043F\u0438\u043E\u043D",miss:"\u041E\u043A\u0430\u0439 \u0433\u0430\u0440\u0440\u0438",bad:"\u0422\u044B \u043A\u0443\u0434\u0430 \u044D\u0442\u043E \u043F\u043E\u043D\u0451\u0441?!",win:"\u0427\u0415\u041C\u041F\u0418\u041E\u041D!"},Et=["\u041C\u0430\u043D\u0434\u0430\u0440\u0438\u043D \u0435\u0441\u0442\u044C \u043D\u0430 \u043D\u0430\u043A\u043B\u0430\u0434\u043D\u043E\u0439. \u041F\u0435\u0440\u0435\u043B\u043E\u0436\u0438 \u0435\u0433\u043E \u0441 \u043B\u0435\u043D\u0442\u044B \u0432 \u043A\u043E\u0440\u043E\u0431\u043A\u0443.","\u041A\u043E\u0440\u043E\u0431\u043A\u0430 \u0441\u043E\u0431\u0440\u0430\u043D\u0430. \u041E\u0442\u043F\u0440\u0430\u0432\u044C \u0435\u0451.","\u0423 \u0441\u043C\u0430\u0440\u0442\u0444\u043E\u043D\u0430 \u0442\u0440\u0435\u0441\u043D\u0443\u043B \u044D\u043A\u0440\u0430\u043D. \u041E\u0442\u043F\u0440\u0430\u0432\u044C \u0435\u0433\u043E \u0432 \u043E\u0442\u0441\u0435\u043A \u0431\u0440\u0430\u043A\u0430.","\u0426\u0435\u043B\u043E\u0433\u043E \u043D\u043E\u0441\u043A\u0430 \u043D\u0435\u0442 \u0432 \u0437\u0430\u043A\u0430\u0437\u0435. \u041E\u0442\u043F\u0440\u0430\u0432\u044C \u0435\u0433\u043E \u043D\u0430 \u0432\u043E\u0437\u0432\u0440\u0430\u0442.","\u0413\u043E\u0442\u043E\u0432\u043E! \u041D\u0430 \u0441\u043C\u0435\u043D\u0435 \u0442\u043E\u0432\u0430\u0440\u044B \u0435\u0434\u0443\u0442 \u0431\u0435\u0437 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438."],Te=()=>({revision:at,phase:"shift",deadline:null,clockFactor:1,cohort:"tutorial",errors:0,shipped:0,urgent:0,result:null,log:[],orders:[{id:101,slot:0,at:0,until:999999,urgent:!1,need:["mandarin"],filled:[null],state:"open"}],items:[{id:901,product:"mandarin",at:0,until:999999,lane:0,defective:!1,order:101,state:"waiting"},{id:902,product:"smartphone",at:0,until:999999,lane:0,defective:!0,order:null,state:"waiting"},{id:903,product:"sock",at:0,until:999999,lane:0,defective:!1,order:null,state:"waiting"}]}),Ee=o=>({...o,at:-6600*.45,until:6600*.55});function Se(o,t=!1,e=!1){let a=e?`<div class="wh-practice"><span class="wh-practice-step" aria-hidden="true"><i></i><i></i><i></i><i></i></span><strong data-wh-practice-step="0" role="status">${Et[0]}</strong></div>`:"";return o.innerHTML=`<style>${Xt}</style><section class="wh" data-wh-game ${t?"data-wh-quiet":""} ${e?'data-wh-training data-wh-step="0"':""} tabindex="0" aria-label="\u0421\u043A\u043B\u0430\u0434, \u0441\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u043A\u0430 \u0437\u0430\u043A\u0430\u0437\u043E\u0432">
 <div class="wh-shift" aria-label="\u0425\u043E\u0434 \u0441\u043C\u0435\u043D\u044B"><span class="wh-brand"><span class="wh-sign" aria-hidden="true">${B.crate}</span><span><small>WB / \u0421\u0415\u0412\u0415\u0420\u041D\u042B\u0419 \u0425\u0410\u0411</small><b><i class="wh-lamp"></i><span data-wh-phase-name>${e?"\u0421\u0442\u0430\u0436\u0438\u0440\u043E\u0432\u043A\u0430":"\u0420\u0430\u0437\u043C\u0438\u043D\u043A\u0430"}</span></b></span></span><span class="wh-ship-meter"><small>${e?"\u0423\u0427\u0415\u0411\u041D\u042B\u0419 \u0417\u0410\u041A\u0410\u0417":"\u041E\u0422\u041F\u0420\u0410\u0412\u041B\u0415\u041D\u041E"}</small><b data-wh-shipped>0 / ${e?1:12}</b><span class="wh-segments" aria-hidden="true">${"<i></i>".repeat(e?1:12)}</span></span><span class="wh-error-meter"><small>\u041E\u0428\u0418\u0411\u041A\u0418</small><b data-wh-errors>0 / 4</b><span class="wh-segments" aria-hidden="true">${"<i></i>".repeat(4)}</span></span></div>
 ${a}
 <div class="wh-room" data-wh-room style="--wh-set:url('${H(ve)}')">
  <div class="wh-set-wash" aria-hidden="true"></div>
  <div class="wh-wayfinding" aria-hidden="true"><span>Wildberries</span><small>31 / 12 \xB7 \u041D\u041E\u0427\u041D\u0410\u042F \u0421\u041C\u0415\u041D\u0410</small></div>
  <div class="wh-room-mark" aria-hidden="true"><span>\u041B\u0418\u041D\u0418\u042F 01</span><small>\u041F\u0420\u0418\u0401\u041C\u041A\u0410 <i>\u2192</i></small></div>
  <div class="wh-belt" data-wh-belt aria-label="\u0422\u043E\u0432\u0430\u0440\u044B \u043D\u0430 \u043A\u043E\u043D\u0432\u0435\u0439\u0435\u0440\u0435"></div>
 </div>
 <div class="wh-control-status"><span class="wh-boss" data-wh-boss style="--wh-serge:url('${H(ae)}')"><span class="wh-avatar" aria-hidden="true"><span class="wh-body"></span><span class="wh-head"></span></span><span class="wh-bossmsg"><b>\u0421\u0435\u0440\u0436</b><small data-wh-bossline>\u041D\u0430\u0447\u0430\u043B\u044C\u043D\u0438\u043A \u0441\u043C\u0435\u043D\u044B</small></span></span><span data-wh-selection role="status">\u0412\u044B\u0431\u0435\u0440\u0438 \u0442\u043E\u0432\u0430\u0440 \u2192 \u043A\u0443\u0434\u0430 \u0435\u0433\u043E \u043F\u043E\u043B\u043E\u0436\u0438\u0442\u044C.</span><small class="wh-shortkeys">1\u20134 \u043A\u043E\u0440\u043E\u0431\u043A\u0438 \xB7 Q \u0432\u043E\u0437\u0432\u0440\u0430\u0442 \xB7 E \u0431\u0440\u0430\u043A</small><span class="wh-clock"><small data-wh-shift-label>${e?"\u0411\u0415\u0417 \u0421\u041F\u0415\u0428\u041A\u0418":"\u0414\u041E \u041A\u041E\u041D\u0426\u0410"}</small><b data-wh-clock ${e?'':'role="timer" aria-label="До конца смены"'}>\u2014</b></span></div>
 <div class="wh-dock" aria-label="\u0421\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u043E\u0447\u043D\u0430\u044F \u0441\u0442\u0430\u043D\u0446\u0438\u044F">
  <button class="wh-button wh-return" type="button" data-wh-to="return"><span aria-hidden="true">${B.return}</span><strong>\u0412\u043E\u0437\u0432\u0440\u0430\u0442</strong><small>\u041D\u0435 \u0437\u0430\u043A\u0430\u0437\u0430\u043D\u043E</small><kbd>Q</kbd></button>
  <div class="wh-pack"><div class="wh-packmark"><span>\u0421\u041E\u0420\u0422\u0418\u0420\u041E\u0412\u041A\u0410 / \u0423\u041F\u0410\u041A\u041E\u0412\u041A\u0410</span><i></i><span>${e?"\u041E\u0411\u0423\u0427\u0415\u041D\u0418\u0415":"\u0421\u0422\u0410\u041D\u0426\u0418\u042F 01"}</span></div><div class="wh-orders" data-wh-orders aria-label="\u041A\u043E\u0440\u043E\u0431\u043A\u0438 \u0437\u0430\u043A\u0430\u0437\u043E\u0432"></div></div>
  <button class="wh-button wh-defect" type="button" data-wh-to="defect"><span aria-hidden="true">${B.reject}</span><strong>\u0411\u0440\u0430\u043A</strong><small>\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u043E</small><kbd>E</kbd></button>
 </div>
 ${e?'<svg class="wh-tutorial-trace" aria-hidden="true"><defs><marker id="wh66-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0 0 6 3 0 6Z" fill="#ffeb99"/></marker></defs><path class="wh-course" d="" marker-end="url(#wh66-arrow)"/><circle class="wh-coach-dot" r="4" cx="0" cy="0"/></svg>':""}
 </section>`,o.querySelector(".wh")}var A=(o,t)=>o.querySelector(t),Ae=(o,t)=>`<span class="wh-part" ${t?"data-wh-collected":""} title="${H(O(o))}${t?", \u0432 \u043A\u043E\u0440\u043E\u0431\u043A\u0435":""}"><img draggable="false" alt="${H(O(o))}${t?", \u0432 \u043A\u043E\u0440\u043E\u0431\u043A\u0435":""}" loading="eager" src="${H(st(o))}"></span>`,St=o=>{let t=Math.max(0,Math.ceil(o/1e3));return Math.floor(t/60)+":"+String(t%60).padStart(2,"0")},D=new WeakMap,oe=!1,it=class{constructor(t,e,a,d=!1){this.host=t;this.s=e;this.api=a;this.practice=d;this.shell=Se(t,a.reduced,d),this.shell.tabIndex=-1,this.room=A(this.shell,"[data-wh-room]"),this.belt=A(this.shell,"[data-wh-belt]"),this.slots=A(this.shell,"[data-wh-orders]"),this.logIndex=e.log.length,this.started=!1,this.now=()=>this.practice?0:Math.max(0,this.api.now?.()??this.time);let{signal:n}=this.observers;try{this.scene=new ot(this.room,e.items,a.reduced===!0,!1),this.room.addEventListener("webglcontextlost",()=>{this.disposed||(this.fallback=!0,this.room.querySelectorAll("canvas").forEach(i=>{i.style.display="none"}),Object.assign(this.room.dataset,{fallback:"true",whRender:"2d",whDraw:"0",whTriangles:"0"}),this.sync(!0),this.render(this.now(),!0))},{signal:n,capture:!0})}catch(i){this.room.querySelectorAll("canvas").forEach(s=>s.remove()),this.fallback=!0,this.room.dataset.fallback="true",a.record?.("warehouse-fallback",{message:String(i).slice(0,120)})}this.host.addEventListener("keydown",i=>this.keyboard(i),{signal:n}),this.shell.addEventListener("click",i=>this.click(i),{signal:n}),this.pointer=bindWarehousePointer(this.shell,{
      signal:n,
      findTarget:element=>this.dropTarget(element),
      onTap:item=>this.choose(item),
      onDrop:(item,target)=>{
        const id=target.dataset.whTo;
        this.deliver(id==="return"||id==="defect"?id:Number(id),item);
      },
      onMiss:(_item,reason)=>{
        this.recentText=reason==="item-unavailable"
          ?"Товар уже ушёл с ленты."
          :"Положи товар в коробку, в возврат или в брак.";
        if(reason==="item-unavailable")this.chosen=null;
        this.selection();
      },
      record:(type,data)=>this.api.record?.(type,data),
    }),this.room.dataset.whRender=this.fallback?"2d":"3d",d&&(this.practiceShift=e),this.update(e,a),this.render(this.now(),!0),d&&(this.practiceObserver=new ResizeObserver(()=>this.render(0,!0)),this.practiceObserver.observe(this.room))}shell;room;belt;slots;chosen=null;shown=new Map;orderSlots=[];pendingItems=new Set;pendingBoxes=new Set;pendingShips=new Set;pendingParts=new Map;
pendingLabel="";pendingVersion="";selectionText="";scene=null;live="";level=-1;practiceStep=0;logIndex=0;started=!1;lastFeedback=-1/0;lastVoice=-1/0;clearAt=-1/0;time=0;active=[];pointer;observers=new AbortController;anchor=new Q;practiceShift=null;recentText="";audioOrders=new Set;lastTimeLabel="";visualRenderAt=-1/0;disposed=!1;fallback=!1;streak=0;firstErrorSpoken=!1;resumeView=!0;practiceObserver=null;now;update(t,e){this.api=e;if(this.s===t&&this.started)return;this.s=t,this.time=this.now(),this.listenToLog(),this.render(this.time,!0)}sync(force=false){
    const elapsed=this.practice?0:this.time;
    const pendingChanged=this.refreshPending();
    if(pendingChanged||this.pendingState!==this.s){
      this.pendingState=this.s;
      this.pendingParts=projectWarehouseParts(this.s,this.api.pending?.()??[]);
    }
    const available=this.practice
      ? (this.practiceStep===0?[this.s.items[0]]:this.practiceStep===2?[this.s.items[1]]:this.practiceStep===3?[this.s.items[2]]:[]).map(Ee)
      : Qt(this.s,elapsed).filter(item=>!this.pendingItems.has(item.id));
    this.active=available;
    const ids=available.map(item=>item.id).join(",");
    if(ids!==this.live||force){
      this.live=ids;
      const visible=new Set(available.map(item=>item.id));
      for(const [id,node] of this.shown){
        if(visible.has(id))continue;
        const heldFocus=node===this.shell.ownerDocument.activeElement;
        this.pointer?.removeSource(node);
        node.remove();
        this.shown.delete(id);
        if(heldFocus)this.shell.focus({preventScroll:true});
      }
      if(this.chosen!==null&&!visible.has(this.chosen)){
        this.chosen=null;
        this.recentText="Товар уже ушёл с ленты.";
        this.selection();
      }
      for(const item of available){
        if(this.shown.has(item.id))continue;
        const node=this.shell.ownerDocument.createElement("button");
        node.type="button";
        node.className="wh-spot";
        node.dataset.whItem=String(item.id);
        node.dataset.whProduct=item.product;
        node.toggleAttribute("data-wh-defective",item.defective);
        node.toggleAttribute("data-new",!this.api.reduced);
        node.title=O(item.product)+(item.defective?" · брак":"");
        node.setAttribute("aria-label",node.title);
        node.setAttribute("aria-pressed","false");
        node.draggable=false;
        node.innerHTML=`<img draggable="false" alt="" src="${H(st(item.product,item.defective))}"><span class="wh-tail" aria-hidden="true"></span><small class="wh-caption" aria-hidden="true">${H(Me[item.product]??O(item.product))}</small>${item.defective?'<small class="wh-broken" aria-hidden="true">БРАК</small>':""}`;
        this.shown.set(item.id,node);
        this.belt.append(node);
      }
      if(!this.fallback)this.scene?.sync(available);
    }
    this.orders(elapsed);
    if(pendingChanged)this.selection();
  }
  refreshPending(){
    if(!this.api.pending||this.practice)return false;
    const actions=this.api.pending();
    const key=actions.map(action=>action.type==="ship"?"ship:"+action.order:
      action.type==="place"?"place:"+action.item+":"+action.to:"").join(",");
    if(key===this.pendingVersion)return false;
    this.pendingVersion=key;
    this.pendingItems.clear();
    this.pendingBoxes.clear();
    this.pendingShips.clear();
    for(const action of actions){
      if(action.type==="place"){this.pendingItems.add(action.item);this.pendingBoxes.add(action.to)}
      if(action.type==="ship")this.pendingShips.add(action.order);
    }
    this.pendingLabel=this.pendingShips.size
      ?"Отправка на проверке."
      :this.pendingItems.size?"Сортировка на проверке.":"";
    for(const kind of ["return","defect"]){
      A(this.shell,'[data-wh-to="'+kind+'"]').toggleAttribute("data-wh-pending",this.pendingBoxes.has(kind));
    }
    return true;
  }orders(elapsed){
    const current=rt(this.s,elapsed);
    const latestAt=this.s.orders.filter(order=>order.at<=elapsed).at(-1)?.at;
    const shown=current.length?current:this.s.orders.filter(order=>order.at===latestAt&&order.state!=="open");
    for(let i=0;i<(this.practice?2:4);i++){
      const order=shown.find(order=>order.slot===i);
      let slot=this.orderSlots[i];
      if(!slot||slot.id!==(order?.id??null)){
        const prior=slot;
        const node=this.shell.ownerDocument.createElement("div");
        node.className="wh-slot";
        if(order){
          node.dataset.whSlot=String(i+1);
          node.toggleAttribute("data-urgent",order.urgent);
          node.innerHTML=`
            <button type="button" class="wh-box" data-wh-to="${order.id}">
              <span class="wh-box-top"><span><small>${i+1}</small> №${order.id}</span>${order.urgent?'<span class="wh-urgent-mark">'+B.urgent+' Срочно</span>':""}</span>
              <span class="wh-box-items">${order.need.map((product,k)=>Ae(product,!!order.filled[k])).join("")}</span>
              ${this.practice?"":`<span class="wh-box-deadline"><span data-wh-last-label>До отправки</span><strong data-wh-order-clock="${order.id}">—</strong><i aria-hidden="true"></i></span>`}
            </button>
            <button type="button" class="wh-send" data-wh-send="${order.id}" aria-label="Отправить заказ №${order.id}" disabled></button>`;
          slot={
            id:order.id,node,
            box:A(node,".wh-box"),
            send:A(node,".wh-send"),
            parts:Array.from(node.querySelectorAll(".wh-part")),
            clock:A(node,"[data-wh-order-clock]"),
            label:A(node,"[data-wh-last-label]"),
            version:"",
            progress:"",
          };
        }else{
          node.dataset.state="empty";
          node.setAttribute("aria-hidden","true");
          node.innerHTML=B.crate+"<small>Пусто</small>";
          slot={id:null,node};
        }
        this.orderSlots[i]=slot;
        if(prior){
          const heldFocus=prior.node.contains(this.shell.ownerDocument.activeElement);
          prior.node.replaceWith(node);
          if(heldFocus)this.shell.focus({preventScroll:true});
        }else this.slots.append(node);
      }
      if(!order)continue;
      const open=order.state==="open";
      const ready=open&&F(order);
      const shipping=this.pendingShips.has(order.id);
      const filling=this.pendingBoxes.has(order.id);
      const tentative=this.pendingParts.get(order.id);
      const canQueue=open&&!this.practice&&!!tentative&&order.filled.every((value,index)=>!!value||tentative.includes(index));
      const version=[order.state,order.filled.join(","),shipping,filling,tentative?.join(",")].join(":");
      if(version!==slot.version){
        slot.version=version;
        slot.node.dataset.state=order.state;
        slot.node.toggleAttribute("data-wh-ready",ready||canQueue);
        const focused=this.shell.ownerDocument.activeElement;
        const losesFocus=(!open&&focused===slot.box)||(((!ready&&!canQueue)||shipping)&&focused===slot.send);
        slot.box.disabled=!open;
        slot.box.toggleAttribute("data-wh-pending",open&&filling);
        const remaining=order.need.filter((_product,k)=>!order.filled[k]).map(O).join(", ");
        slot.box.setAttribute("aria-label","Заказ №"+order.id+(order.urgent?", срочный":"")+". Осталось: "+(remaining||"ничего"));
        slot.send.disabled=(!ready&&!canQueue)||shipping;
        if(losesFocus)this.shell.focus({preventScroll:true});
        slot.send.toggleAttribute("data-wh-reserve",open&&!ready&&!canQueue);
        if(shipping)slot.send.setAttribute("aria-busy","true");
        else slot.send.removeAttribute("aria-busy");
        const sendMarkup=shipping?"Проверяем…":order.state==="sent"?"✓ Отправлен":
          order.state==="late"?"Не успел":B.send+(canQueue?" В очередь":" Отправить");
        if(slot.sendMarkup!==sendMarkup){slot.sendMarkup=sendMarkup;slot.send.innerHTML=sendMarkup;}
        if(slot.clock)slot.clock.parentElement.hidden=!open;
        slot.parts.forEach((part,k)=>{
          const collected=!!order.filled[k];
          const checking=!collected&&!!tentative?.includes(k);
          part.toggleAttribute("data-wh-collected",collected);
          part.toggleAttribute("data-wh-tentative",checking);
          const caption=O(order.need[k])+(collected?", в коробке":checking?", в коробке; ждём подтверждения":"");
          if(part.title!==caption){part.title=caption;part.firstElementChild.alt=caption;}
        });
      }
      if(!slot.clock||!open)continue;
      const remaining=order.until-elapsed;
      const urgent=remaining>0&&remaining<=5000;
      const display=St(remaining);
      const progress=Math.max(0,Math.min(1,remaining/Math.max(1,order.until-order.at))).toFixed(3);
      if(slot.clock.textContent!==display)slot.clock.textContent=display;
      if(slot.progress!==progress){
        slot.progress=progress;
        slot.clock.parentElement.style.setProperty("--wh-order-left",progress);
      }
      if(slot.node.hasAttribute("data-wh-last-chance")!==urgent){
        slot.node.toggleAttribute("data-wh-last-chance",urgent);
        slot.label.textContent=urgent?"Последний шанс":"До отправки";
      }
    }
  }selection(){
    for(const [id,node] of this.shown){
      const selected=String(id===this.chosen);
      if(node.getAttribute("aria-pressed")!==selected)node.setAttribute("aria-pressed",selected);
    }
    const selected=this.active.find(item=>item.id===this.chosen);
    this.shell.toggleAttribute("data-wh-holding",!!selected);
    const text=selected?"<b>"+H(O(selected.product)+(selected.defective?" · брак":""))+"</b>. Куда положить?":
      H(this.pendingLabel||this.recentText||"Выбери товар → куда его положить.");
    if(text===this.selectionText)return;
    this.selectionText=text;
    A(this.shell,"[data-wh-selection]").innerHTML=text;
  }choose(item,toggle=true){
    if(!this.practice&&!Qt(this.s,this.now()).some(candidate=>candidate.id===item)){
      this.recentText="Товар уже ушёл с ленты.";
      this.selection();
      return;
    }
    if(!this.active.some(candidate=>candidate.id===item))return;
    this.chosen=this.chosen===item&&toggle?null:item;
    this.recentText="";
    this.selection();
    if(this.chosen!==null)this.api.sound("wh-scan");
    if(this.practice)this.coach();
  }apply(t){if(!this.practice){
      if(t.type==="ship"&&(!kt(this.s,this.now()).some(order=>order.id===t.order&&(F(order)||order.filled.every((value,index)=>!!value||this.pendingParts.get(order.id)?.includes(index))))||this.pendingShips.has(t.order)))return false;
      const accepted=this.api.send?.(t);
      if(accepted===false){
        this.recentText="Действие больше недоступно. Проверь ленту и заказы.";
        this.selection();
        return false;
      }
      this.recentText="";
      this.sync(); // Only reconcile input/DOM here; never block a release on a WebGL draw.
      return true;
    }if(!this.practiceShift||this.practiceStep>=4)return;let e=this.practiceStep,a=[{type:"place",item:901,to:101},{type:"ship",order:101},{type:"place",item:902,to:"defect"},{type:"place",item:903,to:"return"}][e],d=t.type===a.type&&(t.type==="place"?t.item===a.item&&t.to===a.to:t.type==="ship"?t.order===a.order:!1),n=A(this.shell,"[data-wh-practice-step]");if(!d){this.api.sound("wrong"),n.textContent=e===0?"\u041D\u0430\u043A\u043B\u0430\u0434\u043D\u0430\u044F \u0441 \u043C\u0430\u043D\u0434\u0430\u0440\u0438\u043D\u043E\u043C \u2014 \u043F\u0435\u0440\u0432\u0430\u044F \u043A\u043E\u0440\u043E\u0431\u043A\u0430.":e===2?"\u0422\u0440\u0435\u0441\u043D\u0443\u0432\u0448\u0438\u0439 \u044D\u043A\u0440\u0430\u043D \u2014 \u0431\u0440\u0430\u043A. \u041D\u0430\u0436\u043C\u0438 \xAB\u0411\u0440\u0430\u043A\xBB.":e===3?"\u041D\u043E\u0441\u043A\u0430 \u043D\u0435\u0442 \u0432 \u0437\u0430\u043A\u0430\u0437\u0435. \u041D\u0430\u0436\u043C\u0438 \xAB\u0412\u043E\u0437\u0432\u0440\u0430\u0442\xBB.":Et[e];return}this.api.sound("correct");let i=this.practiceShift.orders[0];e===0&&(i.filled[0]="mandarin"),e===1&&(i.state="sent",this.practiceShift.shipped=1),this.practiceStep++,this.chosen=null,this.shell.dataset.whStep=String(this.practiceStep),n.setAttribute("data-wh-practice-step",String(this.practiceStep)),n.textContent=Et[this.practiceStep],this.sync(!0),this.render(0,!0),this.selection(),this.practiceStep===4?this.api.done?.():this.practiceStep===1?this.shell.querySelector('[data-wh-send="101"]')?.focus({preventScroll:!0}):this.shell.querySelector("[data-wh-item]")?.focus({preventScroll:!0})}deliver(target,item=this.chosen){
    if(item===null){
      this.recentText="Сначала выбери товар на ленте.";
      this.selection();
      return;
    }
    if(!this.practice&&(!Qt(this.s,this.now()).some(candidate=>candidate.id===item)||this.pendingItems.has(item))){
      this.chosen=null;
      this.recentText="Товар уже ушёл с ленты.";
      this.selection();
      this.api.record?.("warehouse-cancel",{item,reason:"item-unavailable-at-release"});
      return;
    }
    if(!this.practice&&typeof target==="number"&&!kt(this.s,this.now()).some(order=>order.id===target)){
      this.recentText="Эта коробка уже закрыта.";
      this.api.record?.("warehouse-cancel",{item,reason:"box-closed-at-release"});
      this.selection();
      return;
    }
    this.chosen=null;
    this.apply({type:"place",item,to:target});
    this.selection();
    if(this.practice)this.coach();
  }click(event){
    const target=event.target;
    const item=target.closest("[data-wh-item]");
    if(item){this.choose(Number(item.dataset.whItem));return;}
    const send=target.closest("[data-wh-send]");
    if(send){if(!send.disabled)this.apply({type:"ship",order:Number(send.dataset.whSend)});return;}
    // The full order slot is a drop/tap zone. Keep its reserved footer usable
    // for sorting while the real send button has not appeared.
    const action=this.dropTarget(target);
    if(!action)return;
    const to=action.dataset.whTo;
    this.deliver(to==="return"||to==="defect"?to:Number(to));
  }keyboard(t){if(t.ctrlKey||t.altKey||t.metaKey||t.repeat)return;let e=t.code;if(e==="KeyQ"||e==="KeyE"){t.preventDefault(),this.deliver(e==="KeyQ"?"return":"defect");return}if(e.startsWith("Digit")){let a=+e.slice(-1),d=this.s.orders.find(n=>n.slot===a-1&&n.at<=this.time&&n.until>this.time&&n.state==="open");if(!d)return;t.preventDefault(),this.chosen!==null?this.deliver(d.id):F(d)&&this.apply({type:"ship",order:d.id});return}if(e==="Enter"&&(t.target===this.shell||t.target===this.host)){let a=this.active[0];if(a){t.preventDefault(),this.choose(a.id,!1);return}}e==="Escape"&&this.chosen!==null&&(t.preventDefault(),t.stopPropagation(),this.chosen=null,this.selection())}dropTarget(t){if(!(t instanceof Element))return null;let a=t.closest(".wh-slot")?.querySelector("[data-wh-to]")??t.closest("[data-wh-to]");return a&&!a.disabled?a:null}listeningReaction(t,e,a){let d=A(this.shell,"[data-wh-boss]");d.dataset.whReaction=t,A(this.shell,"[data-wh-bossline]").textContent=e,this.clearAt=a+2200,!this.practice&&!this.api.preflight&&!document.hidden&&!this.api.isMuted?.()&&a-this.lastVoice>7100&&(this.lastVoice=a,this.api.playVoice?.(Tt(t)))}listenToLog(){if(!this.started){this.resumeView=this.now()>1200,this.logIndex=this.s.log.length,this.started=!0,!this.practice&&!this.api.preflight&&(this.api.freshShift?.()??this.now()<1200)&&this.logIndex===0&&(A(this.shell,"[data-wh-bossline]").textContent=P.start,this.clearAt=this.now()+3800,!this.api.isMuted?.()&&!document.hidden&&this.api.playVoice?.(Tt("start"),this.api.freshShift?{opening:true}:undefined));return}let t=this.s.log.slice(this.logIndex);if(this.logIndex=this.s.log.length,!t.length)return;let e=t.at(-1),a=this.now();if(!(a-e.at>1900)){if(e.action==="ship")this.recentText="\u0417\u0430\u043A\u0430\u0437 \u2116"+e.order+" \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D.",this.api.sound("wh-ship"),this.api.sound("correct"),this.streak++,this.streak>=3&&a-this.lastFeedback>4900&&(this.listeningReaction("ok",P.good,a),this.streak=0,this.lastFeedback=a);else if(e.ok){if(e.action==="place"){let d=this.s.items.find(n=>n.id===e.item);this.recentText=(d?O(d.product)+": ":"")+V(e.chosen)+".",this.api.sound(e.chosen==="defect"?"wh-defect":e.chosen==="return"?"wh-return":"wh-pack")}}else if(this.streak=0,this.recentText=e.why??"\u041E\u0448\u0438\u0431\u043A\u0430",this.api.sound("wrong"),a-this.lastFeedback>4200&&this.s.errors>0){let d=this.s.errors>=2,n=!this.firstErrorSpoken&&this.s.errors===1;this.firstErrorSpoken=!0,this.listeningReaction(n?"firstError":d?"tilt":"nok",n?P.firstError:d?P.bad:P.miss,a),this.lastFeedback=a}if(e.chosen!==void 0){let d=this.shell.querySelector('[data-wh-to="'+e.chosen+'"]');d&&(d.removeAttribute("data-wh-flash"),d.offsetWidth,d.dataset.whFlash=e.ok?"good":"bad")}this.selection()}}render(t,e=!1){if(this.disposed)return;this.time=Math.max(0,t);let a=this.practice?0:this.time,d=this.practice?0:Mt(a,this.s.clockFactor);if(d!==this.level&&(this.level=d,this.shell.dataset.whLevel=String(d),A(this.shell,"[data-wh-phase-name]").textContent=yt[d],!this.practice&&!this.api.preflight&&(this.api.arrange?.(d),this.resumeView||this.api.sound("wh-belt")),d!==0&&this.started&&!this.api.preflight&&(this.api.sound("warning"),d===2&&!this.resumeView&&a-this.lastFeedback>4200&&this.listeningReaction("rush",P.rush,a))),!this.practice&&!this.api.preflight)for(let s of rt(this.s,a))s.urgent&&!this.audioOrders.has(s.id)&&(this.audioOrders.add(s.id),!this.resumeView&&a-s.at<390&&this.api.sound("wh-urgent"));this.resumeView=!1;let n=this.practice?"\u2014":St((this.s.deadline??12e4*this.s.clockFactor)-a);if(n!==this.lastTimeLabel||e){this.lastTimeLabel=n,A(this.shell,"[data-wh-clock]").textContent=n,A(this.shell,"[data-wh-shipped]").textContent=this.s.shipped+" / "+(this.practice?1:12);let s=A(this.shell,"[data-wh-errors]");s.textContent=this.s.errors+" / "+4,s.toggleAttribute("data-low",this.s.errors>=3),this.shell.querySelectorAll(".wh-ship-meter i").forEach((b,r)=>b.toggleAttribute("data-lit",r<this.s.shipped)),this.shell.querySelectorAll(".wh-error-meter i").forEach((b,r)=>b.toggleAttribute("data-lit",r<this.s.errors));let w=!this.practice&&a>=(this.s.deadline??12e4*this.s.clockFactor)-5e3;A(this.shell,".wh-clock").toggleAttribute("data-last",w),A(this.shell,"[data-wh-shift-label]").textContent=this.practice?"\u0411\u0415\u0417 \u0421\u041F\u0415\u0428\u041A\u0418":w?"\u041F\u041E\u0421\u041B\u0415\u0414\u041D\u0418\u0415 \u0421\u0415\u041A\u0423\u041D\u0414\u042B":"\u0414\u041E \u041A\u041E\u041D\u0426\u0410"}this.sync(),a>=this.clearAt&&this.clearAt>0&&(A(this.shell,"[data-wh-boss]").removeAttribute("data-wh-reaction"),A(this.shell,"[data-wh-bossline]").textContent=d===2?"\u0427\u0430\u0441 \u043F\u0438\u043A":"\u041D\u0430\u0447\u0430\u043B\u044C\u043D\u0438\u043A \u0441\u043C\u0435\u043D\u044B",this.clearAt=-1/0);let i=performance.now();if(!(!e&&i-this.visualRenderAt<16)){if(this.visualRenderAt=i,!this.fallback&&this.scene&&(this.scene.render(a,d),e)){let{drawCalls:s,triangles:w}=this.scene.stats();this.room.dataset.whDraw=String(s),this.room.dataset.whTriangles=String(w)}for(let s of this.active){let w=this.shown.get(s.id);if(!w)continue;if(this.fallback||!this.scene){let c=this.practice?.45:Math.max(0,Math.min(1,(a-s.at)/(s.until-s.at)));this.anchor.set((.115+c*.79)*this.room.clientWidth,(.65-c*.22-s.lane*.16)*this.room.clientHeight)}else this.scene.project(s,a,this.anchor);w.style.transform=`translate3d(${this.anchor.x.toFixed(1)}px,${this.anchor.y.toFixed(1)}px,0) translate(-50%,-50%)`;let b=this.practice?1:Math.max(0,Math.min(1,(s.until-a)/(s.until-s.at))),r=w.firstElementChild?.nextElementSibling;r&&(r.style.transform="scaleY("+b.toFixed(2)+")"),w.toggleAttribute("data-low",b<.25)}this.practice&&this.coach()}}coach(){if(!this.practice||this.disposed)return;let t=this.shell;t.querySelectorAll("[data-wh-coach]").forEach(z=>z.removeAttribute("data-wh-coach"));let e=t.querySelector("[data-wh-item]"),a=['[data-wh-to="101"]','[data-wh-send="101"]','[data-wh-to="defect"]','[data-wh-to="return"]'][this.practiceStep],d=a?t.querySelector(a):null,n=t.querySelector(".wh-course"),i=t.querySelector(".wh-coach-dot"),s=n?.ownerSVGElement;if(!n||!i||!s)return;if(d&&(d.dataset.whCoach="target"),e&&!this.chosen&&(e.dataset.whCoach="source"),!e||!d||this.chosen!==null){s.setAttribute("hidden","");return}s.removeAttribute("hidden");let w=e.getBoundingClientRect(),b=d.getBoundingClientRect(),r=t.getBoundingClientRect(),c=w.left+w.width*.5-r.left,p=w.bottom+5-r.top,y=b.left+b.width*.5-r.left,u=b.top-9-r.top,l=p+(u-p)*.57,M=`M ${c} ${p} C ${c} ${l}, ${y} ${l}, ${y} ${u}`;n.setAttribute("d",M),i.style.offsetPath=`path("${M}")`}suspend(){this.pointer?.clear("suspend")}destroy(){this.disposed||(this.disposed=!0,this.observers.abort(),this.practiceObserver?.disconnect(),this.scene?.dispose(),this.scene=null,this.host.replaceChildren())}};function Le(o,t){return Zt(o,t)}function Ie(o,t,e){if(e.preflight&&!oe){let d=wt.map(n=>n.id);ut(d),ut(d,!0),oe=!0}let a=D.get(o);a?a.update(t,e):t.result||D.set(o,new it(o,t,e))}function ze(o,t,e,a){D.get(o)?.render(e)}function re(o){D.get(o)?.destroy(),D.delete(o)}function Re(o,t){let e=new it(o,Te(),t,!0);return D.set(o,e),()=>re(o)}function $e(o){if(!o.result)return null;let t=o.log.filter(r=>r.action==="place"),e=t.filter(r=>r.ok).length,a=t.length-e,d=o.log.filter(r=>r.action==="place"&&!r.ok&&r.expected==="defect"&&typeof r.chosen=="number").length,n=o.log.filter(r=>r.action==="miss").length,i=r=>r.action==="miss"||r.action==="place"&&!r.ok||r.action==="late"&&!!o.orders.find(c=>c.id===r.order)?.filled.every(Boolean),s=o.log.filter(i).length===o.errors,w=0,b=o.log.map(r=>{let c=s?i(r):null,p=c?++w:void 0,y=St(r.at),u={charged:c,charge:p,when:y};if(r.action==="ship")return{...u,whKind:"sent",title:V(r.order),status:"ok",explanation:"\u0413\u043E\u0442\u043E\u0432\u0430\u044F \u043A\u043E\u0440\u043E\u0431\u043A\u0430 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0430 \u0432\u043E\u0432\u0440\u0435\u043C\u044F. \u0417\u0430\u043A\u0430\u0437 \u0437\u0430\u0441\u0447\u0438\u0442\u0430\u043D \u0432 \u043F\u043B\u0430\u043D."};if(r.action==="late"){let E=o.orders.find(R=>R.id===r.order)?.filled.every(Boolean);return{...u,whKind:"deadline",title:V(r.order),status:c?"wrong":"info",player:E===!0?"\u041A\u043E\u0440\u043E\u0431\u043A\u0430 \u0441\u043E\u0431\u0440\u0430\u043D\u0430, \u043D\u043E \u043D\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0430":E===!1?"\u041A\u043E\u0440\u043E\u0431\u043A\u0430 \u043D\u0435 \u0431\u044B\u043B\u0430 \u0441\u043E\u0431\u0440\u0430\u043D\u0430 \u043A \u0441\u0440\u043E\u043A\u0443":"\u0417\u0430\u043A\u0430\u0437 \u043D\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D",correct:"\u041E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C \u0433\u043E\u0442\u043E\u0432\u0443\u044E \u043A\u043E\u0440\u043E\u0431\u043A\u0443 \u0434\u043E "+y,explanation:c?"\u0421\u0440\u043E\u043A \u0438\u0441\u0442\u0451\u043A, \u043F\u043E\u043A\u0430 \u0433\u043E\u0442\u043E\u0432\u0430\u044F \u043A\u043E\u0440\u043E\u0431\u043A\u0430 \u043E\u0441\u0442\u0430\u0432\u0430\u043B\u0430\u0441\u044C \u043D\u0430 \u0441\u0442\u043E\u043B\u0435.":c===!1?"\u041E\u0442\u0434\u0435\u043B\u044C\u043D\u0443\u044E \u043E\u0448\u0438\u0431\u043A\u0443 \u0437\u0430 \u043D\u0435\u043F\u043E\u043B\u043D\u0443\u044E \u043A\u043E\u0440\u043E\u0431\u043A\u0443 \u043D\u0435 \u043D\u0430\u0447\u0438\u0441\u043B\u0438\u043B\u0438.":"\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u043E\u0441\u0442\u0438 \u043D\u0430\u0447\u0438\u0441\u043B\u0435\u043D\u0438\u044F \u043D\u0435 \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u043B\u0438\u0441\u044C."}}let l=o.items.find(T=>T.id===r.item),M=l?O(l.product)+(l.defective?" \xB7 \u0431\u0440\u0430\u043A":""):"\u0422\u043E\u0432\u0430\u0440",z=l?ye(l.product,l.defective):void 0;return r.action==="place"&&r.ok?{...u,whKind:"sorted",title:M,status:"ok",player:{label:V(r.chosen),image:z},explanation:"\u0422\u043E\u0432\u0430\u0440 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D \u0432 \u043D\u0443\u0436\u043D\u043E\u0435 \u043C\u0435\u0441\u0442\u043E."}:{...u,whKind:r.action==="miss"?"miss":"sort",title:M,status:r.action==="miss"?"missed":"wrong",player:{label:r.action==="miss"?"\u0423\u0435\u0445\u0430\u043B \u0441 \u043B\u0435\u043D\u0442\u044B":V(r.chosen),image:z},correct:{label:V(r.expected),image:z},explanation:r.action==="miss"?"\u041D\u0435 \u0443\u0441\u043F\u0435\u043B \u0437\u0430\u0431\u0440\u0430\u0442\u044C \u0442\u043E\u0432\u0430\u0440 \u0434\u043E \u043A\u043E\u043D\u0446\u0430 \u043B\u0435\u043D\u0442\u044B.":r.why}});return{version:1,game:"passenger",summary:o.result.reason,warehouse:{shipped:o.shipped,goal:12,errors:o.errors,maxErrors:4,won:o.result.won,exactCharges:s,finish:o.result.outcome==="loss"?"error-limit":"clock"},stats:[{label:"\u041E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043E \u0437\u0430\u043A\u0430\u0437\u043E\u0432",value:o.shipped+" / "+12},{label:"\u041E\u0448\u0438\u0431\u043E\u043A",value:o.errors+" \xB7 \u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u043E "+4},{label:"\u041F\u0440\u0430\u0432\u0438\u043B\u044C\u043D\u043E \u043E\u0442\u0441\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043E",value:e},{label:"\u041D\u0435 \u0442\u0443\u0434\u0430",value:a},{label:"\u0422\u043E\u0432\u0430\u0440\u043E\u0432 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043E",value:n},{label:"\u0411\u0440\u0430\u043A \u0443\u0448\u0451\u043B \u0432 \u0437\u0430\u043A\u0430\u0437",value:d},{label:"\u0421\u0440\u043E\u0447\u043D\u044B\u0445 \u0437\u0430\u043A\u0430\u0437\u043E\u0432 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043E",value:o.urgent},{label:"\u041D\u043E\u043C\u0435\u0440\u0430 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043D\u044B\u0445 \u0437\u0430\u043A\u0430\u0437\u043E\u0432",value:o.orders.filter(r=>r.state==="sent").map(r=>"\u2116"+r.id).join(", ")||"\u2014"}],rows:b}}function He(o,t,e){if(!e)return;let a=document.createElement("p");return a.className="wh-result",a.style.cssText="max-width:28rem;margin:.75rem auto;padding:.55rem .85rem;color:#ffe1fc;background:#21152c;border:1px solid #7e688e;border-radius:8px;font-weight:700",a.dataset.whResultReaction=o.won?"win":"nok",a.textContent="\u0421\u0435\u0440\u0436: "+(o.won?"\xAB\u0427\u0415\u041C\u041F\u0418\u041E\u041D!\xBB":"\xAB\u041E\u043A\u0430\u0439 \u0433\u0430\u0440\u0440\u0438\xBB"),e.querySelector("[data-wh-result-actions],.ft2-actions")?.before(a),t?.isMuted?.()||t?.playVoice?.(Tt(o.won?"win":"nok"),{terminal:!0}),()=>a.remove()}function Ce(o,t){return`${yt[Mt(t,o.clockFactor)]} \xB7 ${o.shipped}/${12} \u0437\u0430\u043A\u0430\u0437\u043E\u0432 \xB7 ${o.errors}/${4} \u043E\u0448\u0438\u0431\u043E\u043A`}var Xe={start:Le,step:te,view:Ie,animate:ze,tutorial:Re,review:$e,dispose:re,suspend:o=>D.get(o)?.suspend(),hud:Ce,assets:[ae,...wt.flatMap(o=>[st(o.id),st(o.id,!0)])],resultReaction:He};export{at as WAREHOUSE_REVISION,te as advanceWarehouse,Zt as createShift,Xe as default};
