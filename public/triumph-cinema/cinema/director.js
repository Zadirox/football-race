/** Authored camera/beat plans for final Phase B.2 chest mechanics. Seconds, Y up, Z forward. */
import {GLB_LID} from './lid-curves.js';
const clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v));
const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u);};
const round=x=>Math.round(x*1e6)/1e6;
const rad=Math.PI/180;
function define(tier,lead,duration,mechanics,extra,camera,fitHeight){
  const tracks=GLB_LID[tier].tracks;
  const clipDuration=tracks['LidPivot.rotation'].duration;
  const liftAt=tracks['LidPivot.rotation'].first;
  const t=(track,side='first')=>round(lead+tracks[track][side]);
  const cues=[
    ...mechanics.map(row=>({id:row[0],at:t(row[1],row[2])})),
    ...extra.map(([id,at])=>({id,at})),
    {id:'open',at:round(lead+liftAt)},
    {id:'settle',at:round(lead+clipDuration)},
  ].sort((a,b)=>a.at-b.at).map(Object.freeze);
  return Object.freeze({tier,lead,duration,clipDuration,liftAt,fitHeight,cues:Object.freeze(cues),camera:Object.freeze(camera.map(Object.freeze))});
}
// Time, azimuth°, elevation°, focal distance, target x/y/z, vertical lens°.
// Position changes follow the reveal: not a single orbital move cloned across rewards.
export const PLANS=Object.freeze({
  professional:define('professional',1.16,4.12,[['gate','SteelLeverPivot.rotation']], [['latch',1.51],['field',3.27]],[
    [0,24,23,6.12,-.10,.90,-.05,35],
    [.72,17,18,5.89,-.03,.92,.04,33],
    [1.32,11,11,5.18,0,.90,.17,33],
    [1.66,9,10,5.17,0,.93,.17,33],
    [2.26,13,16,6.29,0,1.32,.00,35],
    [2.78,17,18,6.97,0,1.60,-.08,38],
    [3.24,21,20,7.08,0,1.55,-.13,39],
    [4.12,21,21,7.10,0,1.55,-.13,39],
  ],3.40),
  master:define('master',1.37,4.62,[['rail-left','LatchSlider_Left.translation'],['rail-right','LatchSlider_Right.translation']], [['crowd',2.77]],[
    [0,-23,14,6.03,.02,.94,-.04,33],
    [.88,-13,17,5.89,0,.96,.04,32],
    [1.57,-7,15,5.25,.04,.96,.14,33],
    [2.06,-6,14,5.30,-.02,1.03,.14,33],
    [2.74,-11,19,6.18,0,1.31,-.13,33],
    [3.78,-17,24,6.96,0,1.47,-.15,34],
    [4.62,-17,24,7.00,0,1.47,-.15,34],
  ],2.70),
  elite:define('elite',1.15,5.13,[['rotor','LockRotor.rotation'],['bolt','LatchBolt.translation'],['detent','LatchBolt.translation','stop']],[],[
    [0,25,11,6.43,0,1.00,-.05,33],
    [.72,20,13,5.85,.02,.97,.06,33],
    [1.47,11,12,5.44,.03,1.00,.16,33],
    [2.03,9,13,5.53,.01,1.01,.16,33],
    [2.68,13,17,6.63,0,1.20,-.08,35],
    [3.69,18,22,7.33,0,1.40,-.17,36],
    [5.13,18,22,7.39,0,1.38,-.17,36],
  ],3.21),
  legend:define('legend',1.83,5.68,[['rotor','ChampionBallRotor.rotation'],['petals','IrisPetal_01.rotation']], [['fanfare',3.46],['crowd',3.53]],[
    [0,24,7,6.40,-.06,.92,-.04,34],
    [.76,17,9,6.13,-.04,.92,.05,33],
    [1.50,11,11,5.77,.04,.99,.15,32],
    [2.28,7,11,5.60,.02,1.02,.16,32],
    [2.91,8,12,5.73,0,1.12,.06,33],
    [3.53,12,14,6.25,0,1.48,-.10,34],
    [4.57,19,15,7.21,0,1.67,-.17,37],
    [5.68,22,17,7.49,0,1.73,-.19,37],
  ],2.79),
  santa:define('santa',1.76,6.48,[['ribbon','RibbonTail_Left.rotation'],['rotor','BaubleRotor.rotation'],['latch','LatchSlider_Right.translation']],
    [[ 'lamp-1',.24],['lamp-2',.48],['lamp-3',.72],['lamp-4',.96],['lamp-5',1.20],['snow',3.64],['winter-reflection',4.68]],[
    [0,-28,6,6.96,.00,1.03,-.05,34],
    [.70,-23,12,6.75,.05,1.18,.08,33],
    [1.30,-19,20,6.38,.06,1.43,.17,34],
    [1.96,-18,19,6.39,.04,1.40,.12,34],
    [2.59,-15,14,6.18,0,1.18,.06,33],
    [3.18,-16,15,6.36,0,1.21,.04,33],
    [4.34,-19,24,7.28,0,1.48,-.09,34],
    [5.76,-23,27,7.68,0,1.61,-.12,34],
    [6.48,-23,28,7.77,0,1.62,-.12,34],
  ],3.18),
});
function sample(curve,x){
  if(x<=curve[0][0])return curve[0][1];
  for(let i=1;i<curve.length;i++) if(x<=curve[i][0]){
    const [a,y]=curve[i-1],[b,z]=curve[i];
    return y+(z-y)*(x-a)/(b-a);
  }
  return curve.at(-1)[1];
}
/** clip follows the source exactly at 1×. open is interpolated quaternion angle divided
 * by the authored final angle; bounce is preserved in the mixer and clamped for effect gain. */
export function frameAt(tier,seconds){
  const p=PLANS[tier];
  if(!p)throw new RangeError('Unknown cinematic tier');
  const time=clamp(Number(seconds)||0,0,p.duration);
  const clip=clamp(time-p.lead,0,p.clipDuration);
  const open=clamp(sample(GLB_LID[tier].curve,clip));
  let cue=null;
  for(const entry of p.cues){if(entry.at>time)break;cue=entry.id;}
  return {tier,time,phase:time<p.lead?'intro':time<p.lead+p.clipDuration?'mechanic':'settle',
    clip,open,liftAt:p.liftAt,progress:time/p.duration,cue,cues:p.cues};
}
// Monotone cubic with zero tangent at a local stop: authored silences/holds stay visible.
// Preserving the common tangent makes the dolly physically legible across lock beats.
function pathAt(keys,x){
  let j=0;
  while(j+2<keys.length && x>keys[j+1][0])j++;
  const a=keys[j],b=keys[j+1],h=b[0]-a[0],u=clamp((x-a[0])/h);
  const tangent=(k,i)=>{
    if(k===0||k===keys.length-1)return 0;
    const prev=keys[k-1], here=keys[k], next=keys[k+1];
    const l=here[0]-prev[0],r=next[0]-here[0];
    const d0=(here[i]-prev[i])/l,d1=(next[i]-here[i])/r;
    if(d0*d1<=0)return 0;
    const w=2*r+l,v=r+2*l;
    return (w+v)/(w/d0+v/d1);
  };
  return a.slice(1).map((v,n)=>{
    const i=n+1, uu=u*u, uuu=uu*u;
    return v*(2*uuu-3*uu+1)+b[i]*(-2*uuu+3*uu)+h*(tangent(j,i)*(uuu-2*uu+u)+tangent(j+1,i)*(uuu-uu));
  });
}
/** Fitted in normalized world space, not screen pixels. Vertical FOV is returned with
 * camera pose. Reduced-motion phase is identical to stable final composition. */
export function shot(tier,time,{aspect=16/9,reduced=false,openHeight}={}){
  const p=PLANS[tier];
  if(!p)throw new RangeError('Unknown cinematic tier');
  const t=reduced?p.duration:clamp(Number(time)||0,0,p.duration);
  let [az,el,r,x,y,z,fov]=pathAt(p.camera,t);
  const ob=frameAt(tier,t).open;
  const mobile=1-smooth(.53,1.31,aspect);
  // Don't clip left/right corners in portrait. Prefer slightly wider vertical lens to pushing far
  // enough back to lose perspective; keep the final vertical silhouette above the lower UI rail.
  fov+=8*mobile;
  const excess=Number.isFinite(openHeight)?clamp(openHeight-p.fitHeight,-.30,.65):0;
  y+=excess*.46*ob+.04*mobile;
  r+=excess*.6*ob;
  const hHalf=1.84+.16*Math.abs(Math.sin(az*rad));
  r=Math.max(r,.78+hHalf/(Math.max(.35,aspect)*Math.tan(fov*rad/2)*.91));
  const q=az*rad,u=el*rad,c=Math.cos(u);
  return {position:[x+r*c*Math.sin(q),y+r*Math.sin(u),z+r*c*Math.cos(q)],target:[x,y,z],fov};
}
