import { DataTexture, DoubleSide, LinearFilter, Mesh, PlaneGeometry, RGBAFormat, ShaderMaterial, Vector4, } from 'three';
import { point, WIDTH, HEIGHT } from '../coords';
const IMG_W = 1774, IMG_H = 887;
const rect = [733, 672, 1048, 887];
const bounds = [rect[0] / IMG_W, rect[1] / IMG_H, rect[2] / IMG_W, rect[3] / IMG_H];
// Water alone, in the coordinates of the supplied 1774×887 art. The two
// silhouette gaps are separated at the lower bridge. Rock exclusion paths
// are intentionally a little larger than the snowy rocks in the reference.
const waterNorth = [
    [873, 691], [880, 687], [888, 683], [901, 680], [914, 678], [927, 676], [941, 679], [952, 683], [966, 689],
    [974, 694], [979, 701], [975, 708], [980, 719], [987, 725], [996, 731], [1006, 737], [1020, 742], [1033, 744],
    [1037, 749], [1027, 754], [1011, 754], [999, 756], [987, 757], [976, 760], [962, 764], [953, 769],
    [944, 775], [937, 783], [933, 788], [927, 790], [917, 789], [906, 786], [896, 784], [891, 780],
    [891, 770], [895, 764], [900, 757], [906, 746], [910, 735], [905, 727], [898, 720], [889, 714],
    [881, 707], [875, 701],
];
const waterSouth = [
    [810, 839], [815, 833], [822, 829], [829, 827], [842, 822], [855, 819], [869, 822], [881, 826], [897, 833],
    [912, 842], [920, 850], [920, 855], [910, 860], [898, 861], [893, 868], [902, 877], [911, 882],
    [914, 891], [740, 891], [744, 882], [754, 881], [765, 876], [777, 873], [789, 871], [801, 867], [806, 861], [805, 851],
];
const dry = [
    [[874, 699], [889, 697], [901, 699], [909, 706], [902, 710], [886, 708]],
    [[975, 703], [979, 702], [993, 706], [1001, 713], [998, 719], [986, 716], [975, 714]],
    [[922, 763], [925, 759], [934, 758], [937, 765], [933, 767], [927, 766]],
    [[959, 756], [961, 751], [968, 750], [975, 755], [971, 760], [964, 762]],
    [[795, 861], [807, 856], [815, 856], [823, 861], [819, 865], [805, 867]],
    [[885, 852], [894, 848], [905, 849], [908, 853], [905, 857], [893, 858]],
];
function polygon(x, y, pts) {
    let inside = false, best = Infinity;
    for (let k = 0, j = pts.length - 1; k < pts.length; j = k++) {
        const [ax, ay] = pts[j], [bx, by] = pts[k];
        if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax)
            inside = !inside;
        const dx = bx - ax, dy = by - ay, dot = dx * dx + dy * dy;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / dot));
        best = Math.min(best, (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2);
    }
    return inside ? Math.sqrt(best) : -Math.sqrt(best);
}
function soft(lo, hi, v) {
    const n = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
    return n * n * (3 - 2 * n);
}
// Tangent of the miniature river survey, downstream positive. Where the
// north reach's eastern inlet meets the main stream, flow first sweeps west.
function flowAt(x, y) {
    const et = soft(951, 1026, x) * soft(718, 742, y) * (1 - soft(750, 775, y));
    const lower = soft(831, 877, y), north = soft(681, 720, y);
    const dx = (y >= 810 ? (-.21 - .48 * lower) : (.38 - .98 * north)) * (1 - et) - et * .93;
    const dy = 1.0 - et * .64;
    const length = Math.hypot(dx, dy);
    return [dx / length, dy / length];
}
function flowTexture() {
    const w = 196, h = 132, m = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            const x = rect[0] + (i + .5) * (rect[2] - rect[0]) / w;
            const y = rect[1] + (j + .5) * (rect[3] - rect[1]) / h;
            let a = soft(1.7, 7.2, Math.max(polygon(x, y, waterNorth), polygon(x, y, waterSouth)));
            if (a > .001)
                for (const poly of dry)
                    a *= 1 - soft(-5, -1, polygon(x, y, poly));
            const [du, dv] = flowAt(x, y);
            const k = (j * w + i) * 4;
            m[k] = Math.round(a * 255);
            m[k + 1] = Math.round((du * .5 + .5) * 255);
            m[k + 2] = Math.round((dv * .5 + .5) * 255);
            m[k + 3] = 255;
        }
    const tex = new DataTexture(m, w, h, RGBAFormat);
    tex.magFilter = LinearFilter;
    tex.minFilter = LinearFilter;
    tex.needsUpdate = true;
    tex.name = 'River V2 · surveyed bank mask + downstream vector field';
    return tex;
}
const vert = /* glsl */ `
varying vec2 vUV;
void main(){
 vUV=vec2(uv.x,1.0-uv.y);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}
`;
const frag = /* glsl */ `
uniform sampler2D uFlow;
#ifdef CITY_MAP
uniform sampler2D uCity;
uniform float uFlip;
#endif
uniform vec4 uRect;
uniform float uT,uDetail,uOverview,uCold,uFog,uV6,uVeil;
varying vec2 vUV;

float h(vec2 p){
 vec3 v=fract(vec3(p.xyx)*.1031);
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
float noise2(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);
}
#ifdef CITY_MAP
vec3 baseAt(vec2 px) {
 vec2 uv=px/vec2(1774.,887.);
 return texture2D(uCity,vec2(uv.x,mix(uv.y,1.-uv.y,uFlip))).rgb;
}
vec3 windowTone(vec2 px,vec3 fallback) {
 vec3 c=(baseAt(px)+baseAt(px+vec2(2.5,-1.0))+baseAt(px+vec2(-2.0,1.3)))/3.;
 return mix(fallback,max(c,vec3(.39,.14,.026)),.50);
}
#endif
// A reflection is a vertical bundle of windows broken into horizontal streaks,
// not a mirrored duplicate of the building. Inlet windows are tinted from the
// supplied map where a sampler is available; warm tint has a standalone fallback.
float reflection(vec2 px,vec2 center,vec2 size,float t,float drift) {
 vec2 p=(px-center)/size;
 float sway=(sin(px.y*.093-t*1.6+drift)*.28+sin(px.y*.21+t*.91+drift)*.11)*(1.+abs(p.y)*.14);
 float envelope=exp(-pow(p.x+sway,2.)-pow(p.y,2.));
 float scan=sin(px.y*.57+px.x*.047-t*6.2+drift+1.6*noise2(px*.081-vec2(0.,t*.82)));
 float stripe=pow(.5+.5*scan,6.0);
 float o=noise2(vec2(px.x*.27+t*.037,px.y*.126-t*.23));
 return envelope*(.09+stripe*.74)*( .37+.63*o );
}

void main(){
 vec3 fld=texture2D(uFlow,vUV).rgb;
 float wet=fld.x;
 if(wet<.008)discard;
 vec2 src=uRect.xy+vUV*uRect.zw;
 vec2 px=src*vec2(1774.,887.);
 vec2 current=normalize(fld.yz*2.-1.+vec2(1e-4));
 vec2 crossFlow=vec2(current.y,-current.x);
 float time=uT;
 float breadth=mix(1.,1.29,uOverview);
 // Phase moves downstream with the tangent. Late noise phase folds the current
 // around local banks instead of putting the same sine motion on every pixel.
 vec2 q=vec2(dot(px-vec2(911.,728.),crossFlow),dot(px-vec2(911.,728.),current));
 vec2 adv=vec2(q.x,q.y-time*10.4);
 float surge=noise2(adv*vec2(.021,.034)+vec2(.05*time,2.6));
 float depth=noise2(adv*vec2(.038,.062)+vec2(-.02*time,8.0));
 float fold=7.6*noise2(vec2(adv.x*.031,adv.y*.013))+1.6*sin(adv.x*.087+time*.52);
 float wavePhase=(adv.y+fold+adv.x*.11)/breadth;
 float big=sin(wavePhase*.53);
 float med=sin(wavePhase*.97+adv.x*.163-depth*4.3);
 float sharp=pow(.5+.5*big,5.3)*(.32+.68*surge) +
             pow(.5+.5*med,7.0)*(.15+.45*depth)*(.45+.55*uDetail);
 float rollers=(.5+.5*sin(wavePhase*.282+surge*2.7))*(.36+.64*surge);
 float currentPulse=smoothstep(.15,.83,rollers);
 vec2 shift=(crossFlow*(big*(1.60+1.35*uOverview)+med*.67)+current*med*.95)*wet;
 // Tiny broken wave-caps at the sheltered shore. Broad waves are retained at
 // full-board scale; very fine surface ribs matter only when the camera zooms in.
 float tiny=sin(adv.y*1.8-adv.x*.12+surge*6.2)*.5+.5;
 float micro=pow(tiny,11.)*depth*uDetail*(1.-uOverview);
 float vapor=noise2(px*vec2(.029,.086)-vec2(time*.061,time*.112));
 float vapor2=noise2(px*vec2(.066,.137)-vec2(time*.018,time*.26));
 float lowBank=exp(-dot((px-vec2(969.,739.))/vec2(61.,27.),(px-vec2(969.,739.))/vec2(61.,27.)));
 lowBank=max(lowBank,exp(-dot((px-vec2(873.,870.))/vec2(62.,28.),(px-vec2(873.,870.))/vec2(62.,28.)))*.83);
 float curtain=smoothstep(.36,.88,.62*vapor+.38*vapor2);
 if(uFog>.5){
   // A shallow second layer floats above the water and drifts at a different
   // velocity. The inset map mask still protects architecture at the bridge.
   float strand=exp(-pow((fract((q.y+q.x*.22-time*6.)*.048)-.5)*3.3,2.));
   float m=lowBank*curtain*strand*(.29+uCold*.032);
   float alpha=wet*m*(.63+.37*depth);
   if(alpha<.012)discard;
   gl_FragColor=vec4(mix(vec3(.24,.41,.62),vec3(.46,.61,.77),surge),alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   return;
 }
 float sun1=reflection(px,vec2(924.,698.0),vec2(15.,29.),time,1.0);
 float sun2=reflection(px,vec2(856.,853.0),vec2(18.,38.),time,3.8);
 float row1=reflection(px,vec2(971.,734.0),vec2(13.,31.),time,7.6);
 float row2=reflection(px,vec2(997.,739.0),vec2(12.,17.),time,9.1);
 float row3=reflection(px,vec2(948.,765.0),vec2(8.,19.),time,2.9);
 vec3 gold=vec3(.99,.48,.105),ember=vec3(.88,.27,.078);
 #ifdef CITY_MAP
 vec3 buildings=windowTone(vec2(1007.,648.),gold)*row1+
                 windowTone(vec2(1019.,650.),ember)*row2+
                 windowTone(vec2(968.,681.),gold)*row3;
 #else
 vec3 buildings=gold*row1+ember*row2+gold*row3;
 #endif
 vec3 lamps=gold*(sun1+sun2*.98);
 vec3 flecks=vec3(.10,.29,.49)*(sharp*.63+micro*.26);
 vec3 volume=vec3(.18,.31,.48)*lowBank*curtain*(.065+.037*uCold);
 vec3 phaseColor=vec3(.09,.24,.425)*currentPulse+vec3(.018,.049,.10)*(1.-currentPulse);
 #ifdef CITY_MAP
 // The main passage still shows the supplied map's stone and lighting colors.
 // Only sample two pixels from within the padded wet area, not the bridges.
 vec3 water=baseAt(px+shift*.82);
 vec3 col=water*(.74+.28*currentPulse)+phaseColor*.37+flecks*.67+
          (lamps*.89+buildings*.82)+volume;
 float alpha=wet*(.50+.13*uOverview+.09*sharp+.11*max(sun1,sun2));
 #else
 // Transparent accents permit a headless/integration fallback with no map asset.
 vec3 col=phaseColor*.83+flecks+volume+(lamps+buildings)*1.02;
 float alpha=wet*min(.68,.073+sharp*.35+currentPulse*.31+
                              (sun1+sun2+row1+row2+row3)*.33+curtain*.11);
 col=col*2.0;
 #endif
 if(uV6>.5){
   float furrow=sin(adv.y*.73+surge*3.1+adv.x*.082);
   float ripple=pow(.5+.5*furrow,8.)*(.25+.75*depth);
   float amber=smoothstep(.04,.40,sun1+sun2+row1+row2);
   vec3 glint=mix(vec3(.16,.43,.48),vec3(.97,.53,.19),amber);
   col=col*.91+glint*ripple*(.09+.13*uDetail)+vec3(.014,.056,.063)*depth;
   // Composite thin frost into the existing water draw and wet mask.
   float strand=exp(-pow(abs((fract((q.y+q.x*.22-time*6.)*.048)-.5)*3.3),2.));
   float mist=wet*lowBank*curtain*strand*(.18+uCold*.025)*(.63+.37*depth)*uVeil;
   float total=alpha+mist*(1.-alpha);
   vec3 frost=mix(vec3(.17,.34,.43),vec3(.31,.52,.56),surge);
   col=(col*alpha*(1.-mist)+frost*mist)/max(.001,total);
   alpha=total;
 }
 if(alpha<.008)discard;
 gl_FragColor=vec4(col,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
export const river = ({ group, map }) => {
    const flow = flowTexture();
    const geo = new PlaneGeometry((bounds[2] - bounds[0]) * WIDTH, (bounds[3] - bounds[1]) * HEIGHT);
    geo.rotateX(-Math.PI * .5);
    const globals = {
        uFlow: { value: flow }, uCity: { value: map ?? null }, uFlip: { value: map?.flipY ? 1 : 0 },
        uRect: { value: new Vector4(bounds[0], bounds[1], bounds[2] - bounds[0], bounds[3] - bounds[1]) },
        uT: { value: 0 }, uDetail: { value: .65 }, uOverview: { value: 1 }, uCold: { value: 0 }, uV6: { value: 0 }, uVeil: { value: 0 },
    };
    const layer = (elevation, isFog) => {
        const mat = new ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { ...globals, uFog: { value: isFog ? 1 : 0 } },
            defines: map ? { CITY_MAP: 1 } : {}, side: DoubleSide, toneMapped: false,
            transparent: true, depthTest: true, depthWrite: false });
        const obj = new Mesh(geo, mat);
        obj.position.copy(point((bounds[0] + bounds[2]) * .5, (bounds[1] + bounds[3]) * .5, elevation));
        obj.name = isFog ? 'River V2 · drifting frost volume' : 'River V2 · advected waves and reflected windows';
        obj.renderOrder = isFog ? 1.5 : 1;
        group.add(obj);
        return { obj, mat };
    };
    const water = layer(.014, false);
    const veil = layer(.047, true);
    let clock = 0;
    return {
        id: 'river', bounds,
        update(f) {
            clock = (clock + Math.max(0, Math.min(.10, f.dt)) * (f.reduced ? .25 : 1)) % 4096;
            const v6 = !!f.creativeEnvironment;
            globals.uV6.value = v6 ? 1 : 0;
            globals.uVeil.value = f.quality === 'low' ? 0 : 1;
            water.mat.forceSinglePass = v6;
            globals.uT.value = v6 && f.reduced ? 0 : clock;
            globals.uDetail.value = f.detail;
            globals.uCold.value = f.snow;
            globals.uOverview.value = soft(.32, .89, f.viewport[3] - f.viewport[1]);
            veil.obj.visible = !v6 && (f.detail > .22 || f.quality !== 'low');
            return 0;
        },
        dispose() {
            group.remove(water.obj, veil.obj);
            geo.dispose();
            water.mat.dispose();
            veil.mat.dispose();
            flow.dispose();
        },
    };
};
