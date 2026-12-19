import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, ShaderMaterial, Vector2 } from 'three';
import { point } from '../map-environment/coords';
const box = [950, 65, 1207, 172];
const banks = [[973, 89], [1002, 75], [1126, 75], [1152, 83], [1043, 155], [1072, 156], [1154, 148], [1180, 145]];
const position = point((box[0] + box[2]) / 2800, (box[1] + box[3]) / 1400, .057);
// Dedicated, map-registered cue irrespective of the fan's transform. The ambient stadium is untouched.
export function FanStadium({ state }) {
    const scene = useThree(s => s.scene), node = useRef(null);
    const material = useMemo(() => new ShaderMaterial({
        name: 'FanStadium response',
        uniforms: { age: { value: 0 }, calm: { value: 0 }, bank: { value: banks.map(p => new Vector2(...p)) } },
        transparent: true, blending: AdditiveBlending, depthWrite: false, depthTest: true, toneMapped: false,
        vertexShader: 'varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `
    varying vec2 vUV;
    uniform float age,calm;
    uniform vec2 bank[8];
    float blot(vec2 xy,vec2 s){vec2 q=xy/s;return exp(-dot(q,q));}
    float pulse(float e,float span){float x=e/span;return exp(-x*x);}
    float hash(vec2 p){return fract(sin(dot(p,vec2(128.748,38.419)))*43758.55);}
    void main(){
      vec2 p=vec2(mix(950.,1207.,vUV.x),mix(172.,65.,vUV.y));
      float a=0.;vec3 rgb=vec3(0.);
      float ending=smoothstep(3.62,3.98,age)*(1.-smoothstep(4.29,5.08,age));
      float open=smoothstep(.57,1.36,age)*(1.-smoothstep(4.36,5.10,age));
      for(int i=0;i<8;i++){
        float f=float(i),side=f/7.;
        float start=mix(.59,1.81,side);
        float q=age-start;
        float cue=(pulse(q,.20)+.75*pulse(q-.52,.19)+.65*pulse(q-1.10,.23))*.85;
        vec2 d=vec2(1083.+(side-.5)*25.,131.)-bank[i];
        vec2 z=p-bank[i];float travel=dot(z,d)/dot(d,d);
        vec2 spread=z-travel*d;
        float beam=blot(spread,vec2(2.4+7.*max(travel,0.)))*smoothstep(-.02,.08,travel)*(1.-smoothstep(.76,1.,travel));
        float w=(cue*(.34+.16*(1.-calm))+ending*.24)*(beam*.56+blot(z,vec2(9.,6.))*.39+blot(z,vec2(3.4,2.7))*.83);
        vec3 light=mix(vec3(.25,.55,1.),vec3(1.,.51,.15),mod(f,3.)<.5?.71:.10);
        rgb+=light*w;a+=w;
      }
      // Four grandstand sectors light one after another; compact profile excludes pitch and roads.
      float x=(p.x-981.)/208.;
      float y=p.y-(99.+4.*x+41.*pow(max(x,0.),4.));
      float mask=smoothstep(-.025,.04,x)*(1.-smoothstep(.94,1.015,x))*smoothstep(-2.,4.,y)*(1.-smoothstep(14.,21.,y));
      float progress=(age-1.24)/1.64;
      float wave=pulse(x-progress,.115);
      wave+=.57*pulse(x-(age-2.22)/1.45,.17);
      vec2 cell=p/vec2(2.6,2.1);
      vec2 gp=fract(cell)-.5;float id=hash(floor(cell));
      float flags=blot(gp-vec2(.11*sin(age*7.+id*31.)*(1.-calm),-.085),vec2(.28,.28));
      float crowd=mask*(open*(.04+wave*.18)+ending*.18)*(1.-.33*calm);
      float flagsLight=crowd*flags*(.46+.76*id);
      rgb+=flagsLight*mix(vec3(.23,.48,1.),vec3(1.,.62,.24),step(.49,id));a+=flagsLight;
      rgb+=crowd*.44*vec3(.39,.55,1.);a+=crowd*.44;
      if(a<.006)discard;
      gl_FragColor=vec4(rgb/max(.001,a),min(a,.64));
      #include <colorspace_fragment>
    }
   `
    }), []);
    useFrame(() => {
        const s = state.current, running = s.phase === 'active' && s.elapsed < 5.12;
        if (node.current)
            node.current.visible = running;
        material.uniforms.age.value = s.elapsed;
        material.uniforms.calm.value = s.reduced ? 1 : 0;
    });
    useEffect(() => () => material.dispose(), [material]);
    return createPortal(_jsx("mesh", { name: "Fan / rhythmic lamp banks and grandstand response", ref: node, visible: false, renderOrder: 17, rotation: [-Math.PI / 2, 0, 0], position: position, raycast: () => null, material: material, children: _jsx("planeGeometry", { args: [(box[2] - box[0]) / 70, (box[3] - box[1]) / 70] }) }), scene);
}
