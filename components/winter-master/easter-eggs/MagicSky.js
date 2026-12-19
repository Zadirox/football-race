'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Vector2 } from 'three';
import { WIDTH, HEIGHT } from '../map-environment/coords';
const vert = `
 varying vec2 V;
 void main(){
   V=vec2(uv.x,1.-uv.y);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
`;
const frag = `
 varying vec2 V;
 uniform vec2 center;
 uniform float t, calm;
 float hump(float x) { return exp2(-x*x); }
 float h(vec2 p) { return fract(sin(dot(p,vec2(41.173,289.17)))*41218.193); }

 // A perspective-projected auroral curtain. The four colour bands share the
 // same slowly moving spine, but separate at the lower, vertical folds.
 vec4 aurora(vec2 map, float tm, float offset, float scale){
   float travel=smoothstep(.85,3.8,tm);
   float xx=map.x;
   float yy=map.y;
   float shape=.233+offset+.058*sin(xx*8.6+tm*.22)+.061*sin(xx*17.7-tm*.16);
   shape+=.018*sin(xx*29.7+tm*.49);
   float fold=(.33+.67*pow(.5+.5*sin(xx*89.+sin(xx*32.)*2.35-tm*.92),1.85));
   float fine=.73+.27*sin(xx*493.+tm*.21+2.6*sin(xx*77.));
   float dy=yy-shape;
   float head=hump(dy/(.021*scale))*fold;
   float lower=.78*hump((dy-.054*scale)/(.075*scale))*smoothstep(-.012,.041,dy)*fold*fine;
   float filament=hump((dy+.013*scale)/(.009*scale))*(.20+.80*fold);
   float upper=.57*hump((dy+.021*scale)/(.051*scale))*fold;
   float ends=smoothstep(.04,.185,xx)*(1.-smoothstep(.785,.970,xx))*smoothstep(.035,.129,yy)*(1.-smoothstep(.36,.52,yy));
   float wipe=1.-smoothstep(.06,.32,abs(xx-.52)-travel*.75);
   vec3 c=mix(vec3(.016,.16,.54),vec3(.018,.83,.68),smoothstep(-.064,.028,dy));
   c=mix(c,vec3(.045,.82,.29),.72*smoothstep(.012,.065,dy));
   c=mix(c,vec3(.37,.23,.90),.43*filament*scale);
   return vec4(c,ends*wipe*(.76*head+lower+upper+filament*.34)*.35);
 }
 // The local lights follow the printed districts, not the zoom or viewport.
 float envelope(float lo,float peak,float release,float end,float x){
   return smoothstep(lo,peak,x)*(1.-smoothstep(release,end,x));
 }
 float wash(vec2 p,vec2 origin,vec2 size,float time,float down){
   vec2 q=(p-origin)/size;
   return exp2(-dot(q,q)*4.3)*envelope(down,down+.30,down+.46,down+1.66,time);
 }
 void main(){
   vec2 world=(V-center)*vec2(20.,10.);
   float radius=length(world);
   float darkEdge=smoothstep(0.,.047,V.x)*smoothstep(0.,.054,V.y)*(1.-smoothstep(.955,1.,V.x))*(1.-smoothstep(.950,1.,V.y));
   float tail=1.-smoothstep(9.40,12.15,t);
   // Restrict expensive curtain evaluation to the upper half of the source map.
   vec4 a=vec4(0.),b=vec4(0.),c=vec4(0.);
   float motion=mix(t,.85+max(0.,t-.85)*.45,calm);
   if(V.y>.034&&V.y<.53&&V.x>.04&&V.x<.97&&t>.85){
     a=aurora(V,motion,0.,1.);
     b=aurora(V,motion,-.097,.78);
     c=aurora(V,motion+.48,.073,.58);
   }
   float hue=pow(.5+.5*cos((t-4.20)*1.02),2.);
   float aurFade=smoothstep(.85,2.65,t)*tail*(.62+.38*hue);
   vec3 sky=(a.rgb*a.a+b.rgb*b.a*.73+c.rgb*c.a*.44)*aurFade*1.28;
   float aur=(a.a+b.a*.73+c.a*.44)*aurFade;
   float travel=clamp(t-1.65,0.,12.)*3.22;
   float echo=clamp(t-2.20,0.,12.)*2.99;
   float thick=.115+travel*.029;
   float phase=envelope(1.65,1.98,7.50,9.40,t);
   float beam=hump((radius-travel)/(thick*(1.+calm*.9)));
   float trace=hump((radius-echo)/(thick*1.7));
   float spill=hump((radius-travel+.34)/(thick*4.1));
   float lattice=hump((radius-travel+.30)/(thick*2.8))*smoothstep(.88,1.,h(floor(V*vec2(314.,157.))));
   float gold=phase*(.42*(1.-calm*.68)*beam+.15*trace+.115*spill+.21*(1.-calm)*lattice);
   float blocks=.18*wash(V,vec2(.282,.176),vec2(.224,.118),t,2.02)
    +.17*wash(V,vec2(.483,.476),vec2(.26,.205),t,2.45)
    +.15*wash(V,vec2(.813,.706),vec2(.235,.216),t,4.65)
    +.20*wash(V,vec2(.790,.197),vec2(.201,.145),t,4.20);
   // Three offset ellipses across the plaza stones. Keep the opaque trophy
   // centre outside the emission, preserving the original art and player hits.
   vec2 plaza=(V-vec2(.505,.539))*vec2(20.,11.1);
   float pr=length(plaza);
   float ang=atan(plaza.y,plaza.x);
   float focus=envelope(2.45,3.15,7.82,10.05,t);
   float crest=.53+.47*envelope(5.62,6.40,7.20,8.48,t);
   float ring0=hump((pr-.47-.025*sin(motion*1.24+ang*3.))/.028);
   float ring1=hump((pr-.66-.038*cos(motion*1.48-ang*5.))/.023);
   float ring2=hump((pr-.86-.022*sin(motion+ang*4.))/.028);
   float strands=pow(.5+.5*cos(ang*4.-motion*1.46),3.);
   float periphery=hump((pr-.66)/.26);
   float hoops=(ring0*(.24+.26*strands)+ring1*(.19+.23*(1.-strands))+ring2*.15+periphery*.11)*focus*crest;
   float star=wash(V,vec2(.507,.305),vec2(.066,.112),t,6.20)*.20;
   float rest=1.-.53*calm;
   float flare=(gold+blocks+hoops+star)*darkEdge*tail;
   vec3 energy=(sky+vec3(1.,.61,.14)*(gold+blocks+star)+vec3(1.,.77,.32)*hoops)*darkEdge*tail;
   float mono=(aur*darkEdge*tail+flare);
   float alpha=min(.64,mono*rest);
   if(alpha<.005) discard;
   gl_FragColor=vec4(energy/max(.005,mono),alpha);
   #include <colorspace_fragment>
 }
`;
/** One composited landscape plane, above atmosphere and below route/avatars. */
export function MagicSky({ state, center }) {
    const ref = useRef(null);
    const u = useMemo(() => ({ center: { value: new Vector2(center[0], center[1]) }, t: { value: 0 }, calm: { value: 0 } }), [center[0], center[1]]);
    useFrame(() => {
        if (!ref.current)
            return;
        const s = state.current;
        ref.current.visible = s.phase === 'active' && s.elapsed < 12.2;
        if (ref.current.visible) {
            u.t.value = s.elapsed;
            u.calm.value = s.reduced ? 1 : 0;
        }
    });
    return _jsxs("mesh", { ref: ref, visible: false, name: "Golden city front and aurora", position: [0, .115, 0], rotation: [-Math.PI / 2, 0, 0], renderOrder: 48, children: [_jsx("planeGeometry", { args: [WIDTH, HEIGHT] }), _jsx("shaderMaterial", { uniforms: u, vertexShader: vert, fragmentShader: frag, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })] });
}
