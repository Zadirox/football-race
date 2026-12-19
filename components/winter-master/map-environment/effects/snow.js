import { AdditiveBlending, BufferAttribute, BufferGeometry, Mesh, NormalBlending, PlaneGeometry, Points, ShaderMaterial, } from 'three';
import { FULL, HEIGHT, WIDTH, clamp, hash } from '../coords';
const countByQuality = { low: 125, medium: 250, high: 410, ultra: 580 };
const CAP = countByQuality.ultra;
const flakeVert = /* glsl */ `
 attribute vec4 aSeed;
 attribute vec3 aDrift;
 uniform float uTime;
 uniform float uPixels;
 uniform float uDensity;
 uniform float uDetail;
 uniform float uCalm;
 uniform float uOverview,uV6;
 varying float vAlpha;
 varying float vKind;
 varying float vSpin;

 float windPulse(float t,float seed){
  return sin(t*.54+seed*3.1)*.063+sin(t*.19+seed*5.2)*.103;
 }
 void main(){
  float time=uTime;
  float layer=aSeed.z;
  float velocity=mix(.048,.15,layer);
  float shear=mix(.006,.019,layer);
  // Different altitude bands have separate shear and slightly differing flake drift.
  float advect=velocity*time+windPulse(time,aSeed.w)+sin(time*.88+aDrift.x*9.4)*.096;
  float v=fract(aSeed.y+mix(.016,.043,layer)*time+sin(time*.50+aSeed.w*20.)*shear);
  float u=fract(aSeed.x+advect*.29+sin(v*18.+aDrift.x*6.28)*.009);
  // Locally accelerated snow, individual gust centres are also used by the low fog pass.
  float coreA=exp(-dot(vec2((u-.24)*3.9,(v-.53)*4.7),vec2((u-.24)*3.9,(v-.53)*4.7)));
  float coreB=exp(-dot(vec2((u-.77)*5.5,(v-.30)*5.6),vec2((u-.77)*5.5,(v-.30)*5.6)));
  float gust=coreA*(.5+.5*sin(time*.78+.41))+coreB*(.5+.5*sin(time*.64+2.7));
  u=fract(u+gust*.042*sin(time*.70+aSeed.w*3.6));
  v=fract(v+gust*.014*cos(time*.62+aSeed.w*4.5));
  vec3 p=vec3((u-.5)*20.,mix(.047,.105,layer),(v-.5)*10.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  float worldSize=mix(.012,.036,layer)*(0.66+.63*aDrift.y)*(1.+gust*.20);
  float px=.5*uPixels*abs(projectionMatrix[1][1])*worldSize;
  float floorPx=mix(1.4,3.8,layer)*uOverview;
  gl_PointSize=uV6>.5?clamp(max(px*.90,floorPx*.81),1.25,7.2):clamp(max(px,floorPx),1.25,8.2);
  float border=smoothstep(0.,.020,u)*smoothstep(0.,.025,v)*(1.-smoothstep(.979,1.,u))*(1.-smoothstep(.975,1.,v));
  float twinkle=.74+.26*sin(time*(.55+aDrift.y)+aSeed.w*14.5);
  vAlpha=mix(.35,.68,layer)*border*twinkle*(.70+gust*.19)*uDensity;
  vKind=step(.73,aDrift.z)*step(.38,layer)*step(.55,uDetail);
  if(uV6>.5){
   vAlpha*=.78+.22*layer;
   vKind*=smoothstep(.55,.875,layer)*(1.-uOverview);
  }
  vSpin=aSeed.w*6.283+time*(.21+layer*.20)*(1.-uCalm*.88);
 }`;
const flakeFrag = /* glsl */ `
 varying float vAlpha;
 varying float vKind;
 varying float vSpin;
 void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float r=length(p);
  float soft=exp(-r*r*5.4)*(1.-smoothstep(.74,1.,r));
  float theta=atan(p.y,p.x)-vSpin;
  float cell=.52359877559;
  float folded=abs(mod(theta+cell,cell*2.)-cell);
  float distal=r*cos(folded),crossDist=r*sin(folded);
  float spine=(1.-smoothstep(.052,.13,crossDist))*(1.-smoothstep(.69,.87,distal));
  float branch=(1.-smoothstep(.048,.116,abs(crossDist-(distal-.38)*.81)))*
     smoothstep(.34,.45,distal)*(1.-smoothstep(.64,.78,distal));
  float star=max(spine*.97,branch*.82)*(1.-smoothstep(.82,.98,r));
  float alpha=mix(soft,max(.19*soft,star),vKind*.75)*vAlpha;
  if(alpha<.006) discard;
  gl_FragColor=vec4(mix(vec3(.64,.82,.96),vec3(.88,.96,1.),vKind),alpha);
  #include <colorspace_fragment>
 }`;
const vaporVert = /* glsl */ `
 varying vec2 vUV;
 void main(){vUV=vec2(uv.x,1.-uv.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const vaporFrag = /* glsl */ `
 varying vec2 vUV;
 uniform float uTime;
 uniform float uDensity;
 float h(vec2 p){return fract(sin(dot(mod(p,vec2(256.)),vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){
  vec2 i=floor(p),f=fract(p),k=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1.,0.)),k.x),mix(h(i+vec2(0.,1.)),h(i+1.),k.x),k.y);
 }
 float fbm(vec2 p){return .62*noise(p)+.25*noise(p*2.07+3.1)+.13*noise(p*4.2-11.);}
 float spot(vec2 p,vec2 c, vec2 scale){vec2 q=(p-c)*scale;return exp(-dot(q,q));}
 void main(){
  vec2 p=vUV;
  float t=uTime;
  vec2 c1=vec2(.24+.09*sin(t*.23),.53+.026*sin(t*.38));
  vec2 c2=vec2(.77+.06*sin(t*.20+2.),.30+.038*sin(t*.34+5.));
  float s=spot(p,c1,vec2(6.7,12.))*(.36+.64*pow(.5+.5*sin(t*.57+1.1),2.));
  s+=spot(p,c2,vec2(7.7,10.6))*(.32+.68*pow(.5+.5*sin(t*.46+4.3),2.));
  if(s<.058)discard; // outside both gusts, skip the expensive 3-octave field
  vec2 q=vec2(p.x*19.-t*.52,(p.y+p.x*.18)*20.-t*.17);
  float n=fbm(vec2(q.x*.64,q.y*2.2));
  float shred=smoothstep(.35,.76,n);
  float thin=.40+.60*noise(vec2(q.x*.46,q.y*1.1)+vec2(4.4,8.7));
  float alpha=s*shred*thin*uDensity*.126;
  alpha*=smoothstep(.015,.07,p.x)*smoothstep(.02,.07,p.y)*(1.-smoothstep(.92,.995,p.x))*(1.-smoothstep(.94,.99,p.y));
  if(alpha<.002) discard;
  gl_FragColor=vec4(.54,.72,.92,min(.102,alpha));
  #include <colorspace_fragment>
 }`;
export const snow = ({ group }) => {
    const geo = new BufferGeometry();
    const seeds = new Float32Array(CAP * 4), drift = new Float32Array(CAP * 3), origin = new Float32Array(CAP * 3);
    for (let i = 0; i < CAP; i++) {
        const index = i + 1;
        seeds.set([hash(index * 1.17), hash(index * 3.49), [0.08, .51, .92][i % 3], hash(index * 9.47)], i * 4);
        drift.set([hash(index * 2.89), hash(index * 5.67), hash(index * 7.31)], i * 3);
    }
    geo.setAttribute('position', new BufferAttribute(origin, 3));
    geo.setAttribute('aSeed', new BufferAttribute(seeds, 4));
    geo.setAttribute('aDrift', new BufferAttribute(drift, 3));
    geo.setDrawRange(0, 0);
    const flakeMat = new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uPixels: { value: 800 }, uDensity: { value: 0 }, uDetail: { value: 1 }, uCalm: { value: 0 }, uOverview: { value: 1 }, uV6: { value: 0 } },
        vertexShader: flakeVert, fragmentShader: flakeFrag, transparent: true, blending: AdditiveBlending,
        depthTest: true, depthWrite: false, toneMapped: false,
    });
    const flakes = new Points(geo, flakeMat);
    flakes.name = 'Снег: ближний, средний и дальний слой';
    flakes.frustumCulled = false;
    flakes.renderOrder = 6;
    flakes.visible = false;
    const mistGeo = new PlaneGeometry(WIDTH, HEIGHT);
    const mistMat = new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uDensity: { value: 0 } }, vertexShader: vaporVert, fragmentShader: vaporFrag,
        transparent: true, blending: NormalBlending, depthTest: true, depthWrite: false, toneMapped: false,
    });
    const haze = new Mesh(mistGeo, mistMat);
    haze.name = 'Морозные позёмки и локальные порывы';
    haze.rotation.x = -Math.PI * .5;
    haze.position.y = .044;
    haze.renderOrder = 4;
    haze.visible = false;
    group.add(haze, flakes);
    let clock = 0;
    return {
        id: 'snow', bounds: FULL, demand: CAP,
        update(f) {
            clock += Math.max(0, Math.min(f.dt, .15)) * (f.reduced ? .27 : 1);
            const strength = clamp(f.snow, 0, 1.55);
            const v6 = !!f.creativeEnvironment, close = f.closeDetail ?? 0;
            const count = Math.floor(Math.min(f.budget, countByQuality[f.quality]) * (f.reduced ? .45 : 1) * clamp(strength, 0, 1) * (v6 ? .80 + .20 * close : 1));
            const time = v6 && f.reduced ? 0 : clock;
            flakeMat.uniforms.uV6.value = v6 ? 1 : 0;
            flakes.visible = count > 0 && strength > .01;
            haze.visible = strength > .08 && f.quality !== 'low';
            geo.setDrawRange(0, flakes.visible ? count : 0);
            flakeMat.uniforms.uTime.value = time;
            flakeMat.uniforms.uDensity.value = Math.min(.91, strength * .83) * (f.reduced ? .74 : 1);
            flakeMat.uniforms.uDetail.value = f.detail;
            flakeMat.uniforms.uCalm.value = f.reduced ? 1 : 0;
            flakeMat.uniforms.uOverview.value = f.overview ?? 1;
            flakeMat.uniforms.uPixels.value = Math.max(1, f.pixelHeight);
            mistMat.uniforms.uTime.value = time;
            mistMat.uniforms.uDensity.value = Math.min(.87, strength * .78) * (f.reduced ? .66 : 1) * (v6 ? .63 + .37 * close : 1);
            return flakes.visible ? count : 0;
        },
        dispose() {
            flakes.removeFromParent();
            haze.removeFromParent();
            geo.dispose();
            flakeMat.dispose();
            mistGeo.dispose();
            mistMat.dispose();
        },
    };
};
