import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Mesh, PlaneGeometry, Points, ShaderMaterial, Vector4, } from 'three';
import { clamp, hash, point, WIDTH, HEIGHT } from '../coords';
const box = [.641, 0, .891, .322];
// Lamp banks; coordinates from the untouched 2:1 master at 1400×700.
const banks = [
    [973, 89, 1020, 153], [1002, 75, 1090, 145], [1126, 75, 1047, 145], [1152, 83, 1083, 152],
    [1043, 155, 1018, 101], [1072, 156, 1111, 97], [1154, 148, 1087, 98], [1180, 145, 1115, 90],
];
export const stadium = ({ group }) => {
    const [x0, y0, x1, y1] = box;
    const geo = new PlaneGeometry((x1 - x0) * WIDTH, (y1 - y0) * HEIGHT);
    const material = new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uShowAge: { value: -1 }, uQuality: { value: 1 }, uReduced: { value: 0 }, uWide: { value: 1 }, uV6: { value: 0 },
            uBounds: { value: new Vector4(x0, y0, x1, y1) }, uBank: { value: banks.map(a => new Vector4(...a)) } },
        vertexShader: `varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `
    varying vec2 vUV;
    uniform vec4 uBounds,uBank[8];
    uniform float uTime,uShow,uShowAge,uQuality,uReduced,uWide,uV6;
    float blob(vec2 p,vec2 size){vec2 q=p/size;return exp(-dot(q,q));}
    float h(vec2 p){return fract(sin(dot(mod(p,vec2(180.)),vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
     return mix(mix(h(i),h(i+vec2(1.,0.)),u.x),mix(h(i+vec2(0.,1.)),h(i+1.),u.x),u.y);}
    float scallop(float p){return pow(.5+.5*cos(p),2.65);}
    float softBeam(vec2 p,vec2 a,vec2 d,float width,float salt){
      vec2 z=p-a;
      float along=dot(z,d)/dot(d,d);
      if(along<-.012||along>1.08)return 0.;
      float side=(z.x*d.y-z.y*d.x)/length(d);
      float w=(2.65+12.9*max(0.,along))*width;
      float u=side/max(w,2.4);
      if(abs(u)>1.16)return 0.;
      float dome=exp(-u*u*1.52)*(1.-smoothstep(.76,1.16,abs(u)));
      float axis=exp(-u*u*10.4);
      float airy=noise(vec2(along*4.5+salt*.31,side*.14)+vec2(-uTime*.23,salt*9.));
      float range=smoothstep(-.012,.12,along)*(1.-smoothstep(.71,1.08,along));
      return range*(dome*(.57+.32*airy)+axis*.21);
    }
    void main(){
     vec2 pix=vec2(mix(uBounds.x,uBounds.z,vUV.x)*1400.,mix(uBounds.w,uBounds.y,vUV.y)*700.);
     vec3 rgb=vec3(0.);float alpha=0.;
     float wide=mix(.86,1.18,uWide);
     float show=uShow*(1.-uReduced*.48);
     float t=mix(uTime,uTime*.34,uReduced);
     if(uV6>.5&&uReduced>.5)t=1.5;
     float calmWave=.34+.66*scallop(t*.81+.8);
     // Keep the four readable roof sectors alive even in Low quality. The alternating banks join the show.
     for(int i=0;i<8;i++){
      vec4 b=uBank[i];float f=float(i);
      if(uQuality<.4 && mod(f,2.)>0. && (uV6<.5||i!=1))continue;
      if(uV6>.5&&uQuality<.4&&show<.03&&(i==4||i==6))continue;
      vec2 z=pix-b.xy, d=b.zw-b.xy;
      float local=.55+.45*sin(t*.71+f*1.69);
      float fan=sin(t*.71+f*.79)*.33+sin(t*.36+f*1.23)*.10;
      float cue=sin(max(0.,uShowAge)*1.47+f*.62);
      float swing=(fan+cue*.32*show)*(uV6>.5?.54:1.);
      mat2 rot=mat2(cos(swing),-sin(swing),sin(swing),cos(swing));
      vec2 aim=rot*d*(1.13+.20*local+.32*show);
      float narrow=softBeam(pix,b.xy,aim,wide*(.72+show*.49),f+1.);
      
      float idle=.083+.105*local+.057*calmWave;
      idle*=i==1||i==2?1.17:i==5||i==6?1.01:.74;
      float cueChase=.49+.51*scallop(max(0.,uShowAge)*2.65-f*.83);
      float beam=narrow*(idle+show*(.10+.113*cueChase))*(.87+.13*uQuality);
      // A pair of wide, unmistakable airborne scanning beams carries the quiet rotation in map view.
      // During the show the secondary pair joins. A soft exclusion softens the seven *existing* route cells.
      float sky=0.;
      if(i<4 && (i==1 || i==2 || show>.025)){
       float layer=i==1||i==2?1.:0.;
       float phase=t*.53+1.4+f*1.41;
       float drift=.75*sin(phase)+.17*cos(t*.27+f);
       float fanOut=(layer>.5?0.12:.45)*(f<1.6?-1.:1.);
       drift+=fanOut+show*.24*sin(max(0.,uShowAge)*1.58+f*.9);
       vec2 airyAim=vec2(sin(drift),-cos(drift))*mix(81.,106.,show);
       float skyline=softBeam(pix,b.xy,airyAim,wide*(1.15+.30*show),f+8.);
       float routeX=916.2+56.2*floor((pix.x-916.2)/56.2+.5);
       float routeY=45.4+max(0.,routeX-1110.)*.065;
       vec2 cell=vec2(pix.x-routeX,pix.y-routeY);
       float room=1.-blob(cell,vec2(12.,9.2))*.91;
       float fadeY=smoothstep(1.5,26.,pix.y);
       float striation=softBeam(pix,b.xy,airyAim*1.03,wide*.35,f+14.);
       sky=(skyline*(.165+.109*local+.25*show*cueChase)+striation*(.053+.091*show))*fadeY*room*(layer+show*(1.-layer)*.86);
      }
      float wing=blob(z,vec2(9.8,7.15))*(.085+.093*show)*(.63+.37*local);
      float focus=blob(z,vec2(3.55,2.70))*(.29+.36*show)*(.68+.32*local);
      float warm=.10+.28*mod(f,3.);
      vec3 beamColor=mix(vec3(.255,.56,1.),vec3(1.,.79,.42),warm*(.68+.54*show));
      vec3 skyColor=mix(vec3(.16,.47,1.),vec3(.49,.70,1.),local);
      vec3 lampColor=mix(vec3(.74,.87,1.),vec3(1.,.88,.64),warm);
      if(uV6>.5){
       beam*=.68;sky*=.48;wing*=.79;focus*=1.08;
       beamColor=mix(vec3(.20,.59,.65),vec3(.99,.74,.36),warm*(.67+.26*show));
       skyColor=mix(vec3(.10,.36,.48),vec3(.29,.62,.68),local);
       lampColor=mix(vec3(.64,.89,.92),vec3(1.,.80,.47),warm);
      }
      alpha+=beam+sky+wing+focus;
      rgb+=beamColor*beam+skyColor*sky+lampColor*(wing+focus);
     }
     // Moving rake across the *painted pitch*, softened strongly at the drawn grass edges.
     vec2 pitchUV=pix-vec2(1082.,135.);
     vec2 skew=vec2(pitchUV.x-pitchUV.y*1.24,pitchUV.y);
     float pitchMask=(1.-smoothstep(.68,1.04,abs(skew.x)/74.))*(1.-smoothstep(.59,1.03,abs(skew.y)/13.4));
     float scan=sin(t*.69+.45)*68.+show*sin(max(0.,uShowAge)*1.67)*34.;
     float edge=blob(skew-vec2(scan,-2.),vec2(21.3,15.2));
     float medal=blob(skew-vec2(scan*.67,2.),vec2(10.3,13.7));
     float roll=pitchMask*(edge*(.106+.123*show)+medal*(.056+.093*show));
     alpha+=roll;rgb+=roll*mix(vec3(.55,.82,.59),vec3(.9,.95,.56),show);
     // Waves follow the painted east/west grandstand arcs, not the pitch or route.
     vec2 stands=(pix-vec2(1080.,126.))/vec2(97.,35.);
     float rr=length(stands),angle=atan(stands.y,stands.x);
     float seatMask=exp(-(rr-.94)*(rr-.94)*49.)*(1.-smoothstep(-.23,.27,stands.y));
     float wave=seatMask*(.024+.069*scallop(t*.88+angle*3.1)+show*(.069+.18*scallop(max(0.,uShowAge)*2.6-angle*4.5)));
     alpha+=wave;rgb+=wave*mix(vec3(.58,.68,1.),vec3(.98,.65,.27),.35+show*.42);
     if(alpha<.0019)discard;
     gl_FragColor=vec4(rgb/max(alpha,.001),clamp(alpha,0.,.86));
     #include <colorspace_fragment>
    }`,
        transparent: true, blending: AdditiveBlending, depthTest: true, depthWrite: false, toneMapped: false,
    });
    const lights = new Mesh(geo, material);
    lights.position.copy(point((x0 + x1) / 2, (y0 + y1) / 2, .038));
    lights.rotation.x = -Math.PI * .5;
    lights.renderOrder = 12;
    lights.name = 'Stadium / moving portrait-anchored searchlights, pitch sweeps and seat waves';
    group.add(lights);
    const people = 124, vertices = [], random = [], preferred = [];
    const rows = [
        [982, 101, 1030, 104, 993, 123, 1043, 121],
        [1037, 99, 1105, 98, 1044, 119, 1117, 116],
        [1110, 99, 1160, 111, 1122, 117, 1180, 132],
        [1181, 125, 1191, 133, 1177, 145, 1187, 146],
    ];
    for (let i = 0; i < people; i++) {
        const n = rows[i % rows.length], a = hash(i + 57), b = hash(i + 318);
        const x = (n[0] + (n[2] - n[0]) * a) * (1 - b) + (n[4] + (n[6] - n[4]) * a) * b;
        const y = (n[1] + (n[3] - n[1]) * a) * (1 - b) + (n[5] + (n[7] - n[5]) * a) * b;
        const p = point(x / 1400, y / 700, .047);
        vertices.push(p.x, p.y, p.z);
        random.push(hash(i * 7.7));
        preferred.push(i % 11 === 5 ? 1 : 0);
    }
    const gp = new BufferGeometry();
    gp.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    gp.setAttribute('aSeed', new Float32BufferAttribute(random, 1));
    gp.setAttribute('aCamera', new Float32BufferAttribute(preferred, 1));
    const mp = new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uPx: { value: 1 }, uReduced: { value: 0 }, uV6: { value: 0 } },
        vertexShader: `
   attribute float aSeed,aCamera;uniform float uTime,uShow,uPx,uReduced,uV6;varying float vOpacity,vCamera;
   void main(){
    float phase=.5+.5*cos(uTime*(.63+aSeed*.31)+aSeed*79.);
    float flash=pow(.5+.5*cos(uTime*(.70+aSeed*.13)+aSeed*117.),9.);
    vCamera=aCamera;
    vOpacity=mix((.018+phase*.14)*(1.-aCamera)+(flash*.42+.018)*aCamera,.07,uReduced);
    if(uV6>.5){
     float ebb=.5+.5*cos(uTime*.72+aSeed*8.3);
     vOpacity=mix((.025+ebb*.090)*(1.-aCamera)+(.053+ebb*.058)*aCamera,.07,uReduced);
    }
    vOpacity*=.58+uShow*.72;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(uPx*abs(projectionMatrix[1][1])*(.021+aCamera*.038),1.,12.);
   }`,
        fragmentShader: `
   varying float vOpacity,vCamera;
   void main(){
    vec2 p=(gl_PointCoord-.5)*2.;
    float glow=exp(-dot(p,p)*(2.2+vCamera))*vOpacity;
    if(glow<.007)discard;
    gl_FragColor=vec4(mix(vec3(1.,.56,.39),vec3(.72,.86,1.),vCamera),glow);
    #include <colorspace_fragment>
   }`,
        transparent: true, blending: AdditiveBlending, depthTest: true, depthWrite: false, toneMapped: false,
    });
    const crowd = new Points(gp, mp);
    crowd.renderOrder = 13;
    crowd.name = 'Stadium / seats and sparse camera flashes';
    group.add(crowd);
    return {
        id: 'stadium', bounds: box, demand: people,
        update(f) {
            const active = f.show >= 0;
            const show = active ? clamp(f.show / .56) * clamp((5.72 - f.show) / 1.20) : 0;
            const v6 = f.creativeEnvironment ? 1 : 0;
            material.uniforms.uV6.value = mp.uniforms.uV6.value = v6;
            material.uniforms.uTime.value = f.time;
            material.uniforms.uShow.value = show;
            material.uniforms.uShowAge.value = f.show;
            material.uniforms.uQuality.value = f.detail;
            material.uniforms.uReduced.value = f.reduced ? 1 : 0;
            material.uniforms.uWide.value = clamp((f.viewport[2] - f.viewport[0] - .21) / .62);
            mp.uniforms.uTime.value = f.time;
            mp.uniforms.uShow.value = show * (f.reduced ? .58 : 1);
            mp.uniforms.uPx.value = f.pixelHeight;
            mp.uniforms.uReduced.value = f.reduced ? 1 : 0;
            const count = Math.floor(Math.min(people, f.budget, people * (f.reduced ? .42 : f.detail * .76 + .24)));
            gp.setDrawRange(0, count);
            crowd.visible = count > 0;
            return count;
        },
        dispose() {
            group.remove(lights, crowd);
            geo.dispose();
            material.dispose();
            gp.dispose();
            mp.dispose();
        },
    };
};
