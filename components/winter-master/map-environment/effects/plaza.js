import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Mesh, PlaneGeometry, Points, ShaderMaterial, Vector2, Vector4, } from 'three';
import { clamp, hash, point, WIDTH, HEIGHT } from '../coords';
import { FireworkSoundTimeline } from './FireworkSoundTimeline';
import { PLAZA_SHOW_DURATION } from '../runtime';
const box = [.430, .240, .606, .654];
export { PLAZA_SHOW_DURATION };
const celebration = [
    [6.45, 660, 269, .88],
    [7.62, 774, 254, 1.00],
    [8.78, 698, 237, .85],
    [9.56, 771, 291, .92],
];
const star = [719, 206];
const bulbs = [
    [716, 224], [723, 232], [707, 241], [716, 248], [729, 245], [735, 255],
    [697, 258], [703, 267], [715, 261], [729, 265], [743, 269],
    [693, 280], [703, 285], [720, 284], [732, 281], [746, 289],
    [686, 301], [701, 305], [715, 301], [726, 306], [741, 305], [756, 308],
    [681, 320], [693, 330], [705, 319], [716, 330], [731, 319], [744, 329], [755, 322], [768, 336],
    [679, 343], [693, 342], [705, 348], [748, 345], [768, 348],
];
export const plaza = ({ group }) => {
    const [x0, y0, x1, y1] = box;
    const geo = new PlaneGeometry((x1 - x0) * WIDTH, (y1 - y0) * HEIGHT);
    const mat = new ShaderMaterial({
        uniforms: { uShow: { value: 0 }, uShowAge: { value: -1 }, uAge: { value: -1 }, uTime: { value: 0 }, uReduced: { value: 0 }, uDetail: { value: 1 }, uWide: { value: 1 }, uV6: { value: 0 },
            uBounds: { value: new Vector4(x0, y0, x1, y1) }, uStar: { value: new Vector2(...star) },
            uBulbs: { value: bulbs.map(p => new Vector2(...p)) } },
        vertexShader: `varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `
    varying vec2 vUV;uniform vec4 uBounds;uniform vec2 uBulbs[35],uStar;
    uniform float uTime,uShow,uShowAge,uAge,uDetail,uReduced,uWide,uV6;
    float blob(vec2 p,vec2 s){vec2 q=p/s;return exp(-dot(q,q));}
    float flare(vec2 p,vec2 r,float phase,float dir,float hardness){
     float a=atan(p.y,p.x)-phase;
     return pow(.5+.5*cos(a*dir),hardness)*blob(p,r);
    }
    float bell(float v){return exp(-v*v);}
    float pulse(float v){return pow(.5+.5*cos(v),2.6);}
    float window(float t,vec4 s){
     return smoothstep(s.x,s.y,t)*(1.-smoothstep(s.z,s.w,t));
    }
    float upwave(float y,float t,float begin,float speed){
     float d=(t-begin)/speed;
     float center=mix(350.,213.,clamp(d,0.,1.));
     return bell((y-center)/9.3)*smoothstep(0.,.16,d)*(1.-smoothstep(.85,1.08,d));
    }
    float ringWave(float r,float t,float start,float width){
     float age=(t-start)/2.52;
     float center=mix(.14,1.14,clamp(age,0.,1.));
     return bell((r-center)/width)*smoothstep(0.,.16,age)*(1.-smoothstep(.67,1.,age));
    }
    float painterBeam(vec2 p,vec2 a,vec2 dir,float spread){
     vec2 z=p-a;
     float dist=dot(z,dir)/dot(dir,dir);
     if(dist<0.||dist>1.0)return 0.;
     float d=abs(z.x*dir.y-z.y*dir.x)/length(dir);
     float j=d/(1.9+max(0.,dist)*spread);
     if(j>2.)return 0.;
     return (bell(j*1.04)*.55+bell(j*2.35)*.45)*smoothstep(0.,.10,dist)*(1.-smoothstep(.68,1.,dist));
    }
    void main(){
     vec2 pix=vec2(mix(uBounds.x,uBounds.z,vUV.x)*1400.,mix(uBounds.w,uBounds.y,vUV.y)*700.);
     float t=mix(uTime,uTime*.29,uReduced);
     if(uV6>.5&&uReduced>.5)t=.44;
     float age=uAge;
     float calmScale=1.-uReduced*.57;
     float echo=uShow*(1.-uReduced*.49);
     float starCue=window(age,vec4(1.48,4.02,9.42,12.76))*calmScale;
     float rings=window(age,vec4(3.0,4.3,9.35,12.6))*calmScale;
     float cupCue=window(age,vec4(3.4,5.15,10.32,12.79))*calmScale;
     float beams=window(age,vec4(4.44,6.11,9.90,12.90))*calmScale;
     float show=max(echo,starCue*.50);
     float wide=mix(.89,1.20,uWide);
     float wavePhase=pix.y*.117+t*1.89;
     float rise=(upwave(pix.y,age,.16,2.38)+upwave(pix.y,age,1.0,2.65)*.75+
       upwave(pix.y,age,2.07,2.90)*.66)*calmScale;
     float eventPhase=(pix.y-210.)*.093-max(0.,uShowAge)*4.4;
     float treeD=abs(pix.x-719.);
     float treeY=pix.y-219.;
     float treeWidth=6.9+max(0.,treeY)*.43;
     float tree=(1.-smoothstep(.48,1.03,treeD/max(treeWidth,1.)))*smoothstep(-2.,22.,treeY)*(1.-smoothstep(102.,137.,treeY));
     float spiral=wavePhase+sin(pix.x*.094)*.70+(pix.x-720.)*.031;
     float shoulder=(.61+.39*(1.-smoothstep(.15,.80,abs(treeD/max(treeWidth,1.)-.63))));
     float ribbon=tree*shoulder*(.028+.171*pulse(spiral)+echo*(.026+.147*pulse(eventPhase+sin(pix.x*.065)))+rise*.44);
     float bulbs=0.;
     // Lit vertices on the original ornament layout. The vertical wave travels across them coherently.
     if(pix.y>210.&&pix.y<362.&&treeD<63.)for(int i=0;i<35;i++){
      if(uDetail<.39 && mod(float(i),2.)>0.)continue;
      float f=float(i);
      vec2 d=pix-uBulbs[i];
      if(abs(d.x)>14.||abs(d.y)>14.)continue;
      float fade=pow(.5+.5*sin(t*(.42+.055*mod(f,7.))+f*4.77),7.);
      float stripe=pulse(uBulbs[i].y*.117+t*1.89);
      float showstripe=echo*pulse((uBulbs[i].y-210.)*.093-max(0.,uShowAge)*4.4);
      float wake=(upwave(uBulbs[i].y,age,.16,2.38)+upwave(uBulbs[i].y,age,1.,2.65)*.75+
        upwave(uBulbs[i].y,age,2.07,2.90)*.66)*calmScale;
      float intensity=.083+.19*mix(fade,.29,uReduced)+(.09+.119*showstripe)*stripe+show*.052+wake*.26;
      float size=(2.5+.25*mod(f,5.))*wide+show*.80;
      bulbs+=intensity*blob(d,vec2(size,max(2.07,size*.74)));
     }
     vec2 sp=pix-uStar;
     float sun=.5+.5*sin(t*1.24);
     float phase=.115+sin(t*.49)*.13;
     float spark=flare(sp,vec2(23.,26.)*wide*(1.+starCue*.45),phase,4.,16.);
     float sub=flare(sp,vec2(16.2,15.9)*wide,phase+.37,8.,9.);
     float star=blob(sp,vec2(13.,14.)*wide*(1.+.21*starCue))*(.086+.079*sun+.13*echo+.16*starCue)
       +blob(sp,vec2(4.5,4.0))*(.23+.18*echo+.25*starCue)
       +spark*(.15+.07*sun+.19*echo+.27*starCue)+sub*(.035+.009*sun+.087*show)
       +starCue*flare(sp,vec2(51.,29.)*wide,-.02,4.,32.)*.145;
     // Base light travels in perspective around the existing trophy's circular carved plaza.
     // Not a replacement trophy, orbit particles and a surface wave only.
     vec2 cp=pix-vec2(725.,382.);
     vec2 norm=cp/vec2(78.,32.);
     float r=length(norm),ang=atan(norm.y,norm.x);
     float rr=.80+.038*sin(t*.71);
     float floorline=bell((r-rr)/.073)*(.045+.110*pulse(t*1.63-ang*2.8));
     floorline*=smoothstep(-.38,.25,norm.y);
     float wallWave=bell((r-(.70+.17*sin(max(0.,uShowAge)*1.69)))/.10)*echo
       *(.061+.135*pulse(max(0.,uShowAge)*3.6-ang*2.6));
     wallWave*=smoothstep(-.69,.13,norm.y)*(1.-smoothstep(.93,1.18,r));
     float shine=mix(.44+.56*pow(.5+.5*cos(t*1.2),5.),.48,uReduced);
     float cup=blob(pix-vec2(723.8,369.8),vec2(8.9,12.5))*.073
       +blob(pix-vec2(715.9,363.4),vec2(2.6,6.6))*.10
       +blob(pix-vec2(735.7,365.5),vec2(3.1,7.0))*.064
       +blob(pix-vec2(721.5,351.9),vec2(10.3,1.38))*.076
       +blob(pix-vec2(709.3,360.5),vec2(3.45,3.2))*.055
       +blob(pix-vec2(744.5,362.2),vec2(3.60,3.7))*.045
       +blob(pix-vec2(725.8,402.4),vec2(10.8,1.8))*.086;
     cup*= .66+.62*shine+1.08*echo+1.08*cupCue;
     vec2 gleamPos=mix(vec2(712.,353.),vec2(738.,353.),.5+.5*sin(t*.61));
     float gleam=flare(pix-gleamPos,vec2(9.7,8.0),.22,4.,13.)*(.06+.24*show)*shine;
     vec2 arena=(pix-vec2(724.,379.))/vec2(106.,45.);
     float d=length(arena), fan=atan(arena.y,arena.x);
     float pulseA=ringWave(d,age,3.10,.046)+ringWave(d,age,4.59,.044)+
       ringWave(d,age,6.14,.056)+ringWave(d,age,8.31,.057)+.65*ringWave(d,age,9.71,.064);
     float pavement=(.7+.3*cos(fan*.6))*(.40+.60*smoothstep(-.55,.18,arena.y));
     float gold=floorline+wallWave+pulseA*rings*pavement*(.28+.17*pulse(fan*3.-age*.91));
     // Simulated luminous orbital ribbons in the original image's perspective.
     // The front-facing portions are strongest; behind the bowl we leave a clear silhouette.
     vec2 cupLocal=(pix-vec2(725.,374.))/vec2(59.,17.);
     float energy=0.;
     if(cupCue>.002&&abs(cupLocal.x)<1.32&&abs(cupLocal.y)<2.05)for(int k=0;k<3;k++){
      float i=float(k), a=max(0.,age)*1.28+i*2.03;
      vec2 q=cupLocal+vec2(sin(a)*.10,(-.53+i*.49)+sin(a*.78)*.19);
      q.y-=q.x*sin(a)*.31;
      float ang2=atan(q.y,q.x);
      float cr=length(q);
      float entry=1.-smoothstep(.22,.96,abs(sin(ang2*.5+a*.57)));
      float hide=.36+.64*smoothstep(-.13,.37,q.y);
      float g=bell((cr-(.74+i*.096+.056*cos(a)))/(.055+i*.015));
      energy+=g*entry*hide*cupCue*(.24+.14*pulse(ang2-a*.73));
     }
     float spot=0.;
     if(beams>.002){
      float a=max(0.,age);
      vec2 b1=vec2(67.+sin(a*.72)*25.,-136.+cos(a*.67)*15.);
      vec2 b2=vec2(-62.+sin(a*.66+1.8)*24.,-140.+sin(a*.53)*18.);
      vec2 b3=vec2(19.+cos(a*.79)*22.,-113.);
      spot=(painterBeam(pix,vec2(643.,373.),b1,15.)*.32+
       painterBeam(pix,vec2(806.,377.),b2,15.)*.32+
       painterBeam(pix,vec2(712.,414.),b3,10.)*.17)*beams;
      spot*=1.-blob(pix-vec2(724.,373.),vec2(20.,18.))*.76;
     }
     // Show remains beneath HUD/cosmetics and avoids the exact northern route cell band.
     float safety=1.-.88*(1.-smoothstep(6.5,16.,abs(pix.y-(199.+max(0.,pix.x-752.)*.058))));
     spot*=safety;star*=mix(.72,1.,safety);
     float all=bulbs+star+cup+gleam+gold+ribbon+energy+spot;
     if(all<.002)discard;
     vec3 outColor=(vec3(1.,.51,.10)*bulbs+vec3(1.,.86,.47)*star+
      vec3(1.,.69,.23)*cup+vec3(1.,.92,.61)*gleam+vec3(1.,.69,.29)*gold+
      vec3(1.,.70,.29)*ribbon+vec3(1.,.84,.49)*energy+vec3(1.,.69,.40)*spot)/max(.001,all);
     if(uV6>.5){
      float prongs=1.-smoothstep(.40,.60,abs(sin(spiral*.79)));
      float leaves=ribbon*(.48+.38*prongs);
      vec3 brass=vec3(1.,.64,.24),mint=vec3(.31,.77,.67),ivory=vec3(1.,.91,.63);
      outColor=(brass*bulbs+ivory*star+brass*cup+ivory*gleam+brass*gold+
       mix(brass,mint,.61)*leaves+mint*energy+vec3(.59,.79,.69)*spot)/max(.001,all);
      all*=.88+.12*cupCue;
     }
     gl_FragColor=vec4(outColor,min(.78,all));
     #include <colorspace_fragment>
    }`,
        transparent: true, blending: AdditiveBlending, depthTest: true, depthWrite: false, toneMapped: false,
    });
    const soft = new Mesh(geo, mat);
    soft.position.copy(point((x0 + x1) / 2, (y0 + y1) / 2, .040));
    soft.rotation.x = -Math.PI * .5;
    soft.renderOrder = 12;
    soft.name = 'Plaza / coherent moving tree glow and existing trophy uplighting';
    group.add(soft);
    const countCap = 92;
    const seeds = [];
    for (let i = 0; i < countCap; i++)
        seeds.push(hash(i * 7.7 + .2), hash(i * 11.4 + 3.1), hash(i * 4.3 + 2.7), hash(i * 19.1 + .57));
    const orbitGeo = new BufferGeometry();
    orbitGeo.setAttribute('position', new Float32BufferAttribute(new Float32Array(countCap * 3), 3));
    orbitGeo.setAttribute('aSeed', new Float32BufferAttribute(seeds, 4));
    orbitGeo.setDrawRange(0, 0);
    const orbitMat = new ShaderMaterial({
        uniforms: { uShow: { value: 0 }, uTime: { value: 0 }, uReduced: { value: 0 }, uPixels: { value: 1 }, uWide: { value: 1 } },
        vertexShader: `
    attribute vec4 aSeed;uniform float uTime,uShow,uReduced,uPixels,uWide;
    varying float vAlpha,vTwinkle,vHue;
    void main(){
      float t=uTime*(1.-uReduced*.70);
      float i=aSeed.x,j=aSeed.y,k=aSeed.z;
      float spin=(.18+.36*j)*t*mix(-1.,1.,step(.22,k));
      float a=i*6.2831853+spin+sin(t*.43+k*6.)*.11;
      float rad=mix(15.,70.,pow(j,1.2));
      float crown=step(.73,aSeed.w);
      float lift=cos(.49*t+i*11.)*(.42+uShow*.31);
      vec2 px=vec2(725.,392.)+vec2(cos(a)*rad,sin(a)*rad*.34)-vec2(0.,(rad*.10+lift*6.+4.)*crown);
      px.x+=sin(a+.3)*uShow*3.;
      vec3 p=vec3((px.x/1400.-.5)*20.,.061+.021*crown,(px.y/700.-.5)*10.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      gl_PointSize=clamp(.5*uPixels*abs(projectionMatrix[1][1])*(.020+.036*k+.021*crown)*(1.+uShow*.38+.20*uWide),1.2,10.);
      float glow=pow(.5+.5*cos(t*(.91+j*.7)+k*34.),5.);
      // Behind the cup the points are subdued, avoiding a flat white ring across the model.
      vAlpha=(.28+.47*glow)*(.57+.43*smoothstep(-.30,.16,sin(a)))*(.77+uShow*.62);
      vTwinkle=.51+.49*glow;vHue=j;
    }`,
        fragmentShader: `
    varying float vAlpha,vTwinkle,vHue;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;float r2=dot(p,p);
      float halo=exp(-r2*3.1)*.43;
      float b=exp(-r2*14.1)*.62+exp(-abs(p.x)*22.-abs(p.y)*3.8)*.16+exp(-abs(p.y)*22.-abs(p.x)*3.8)*.12;
      float a=(halo+b)*vAlpha*(1.-smoothstep(.65,1.,r2));
      if(a<.006)discard;
      vec3 c=mix(vec3(1.,.56,.14),vec3(1.,.93,.62),.65*vTwinkle+.27*vHue);
      gl_FragColor=vec4(c,a);
      #include <colorspace_fragment>
    }`,
        transparent: true, blending: AdditiveBlending, depthTest: true, depthWrite: false, toneMapped: false,
    });
    const burstCap = 36;
    const burstSeeds = new Float32Array(burstCap * 4);
    for (let i = 0; i < burstCap; i++)
        burstSeeds.set([hash(i * 19.7 + 1), hash(i * 6.37 + 3), hash(i * 11.41 + 4), hash(i * 4.81 + .7)], i * 4);
    const burstGeo = new BufferGeometry();
    burstGeo.setAttribute('position', new Float32BufferAttribute(new Float32Array(burstCap * 3), 3));
    burstGeo.setAttribute('aSeed', new Float32BufferAttribute(burstSeeds, 4));
    const fireworks = celebration.map(([start, x, y, size], j) => {
        const material = new ShaderMaterial({
            uniforms: { uAge: { value: 0 }, uOrigin: { value: new Vector2(x, y) }, uSpread: { value: size }, uPixels: { value: 1 }, uSalt: { value: j + 1 } },
            vertexShader: `
    attribute vec4 aSeed;
    uniform vec2 uOrigin;
    uniform float uAge,uSpread,uPixels,uSalt;
    varying float vAlpha,vColor,vRotation;
    void main(){
      float t=uAge;
      float k=aSeed.x,l=aSeed.y,m=aSeed.z;
      float angle=k*6.2831853+uSalt*.721;
      float shell=(17.+22.*pow(l,.67))*uSpread;
      float reach=shell*(1.-exp(-t*3.1));
      vec2 delta=vec2(cos(angle),sin(angle))*(reach*(.54+.46*sin(m*4.1)));
      delta.y=delta.y*.68+14.*t*t*(.46+.47*m);
      vec2 px=uOrigin+delta+vec2(7.*t*t*(m-.35),-5.*t);
      gl_Position=projectionMatrix*modelViewMatrix*vec4((px.x/1400.-.5)*20.,.102,(px.y/700.-.5)*10.,1.);
      gl_PointSize=clamp(.5*uPixels*abs(projectionMatrix[1][1])*(.034+.043*m)*(1.13-t*.31),1.2,12.);
      float trail=.70+.30*cos(t*(7.1+aSeed.w*3.5)+m*3.4);
      vAlpha=smoothstep(.02,.098,t)*(1.-smoothstep(.64,1.52,t))*trail*(.51+.46*l);
      vColor=smoothstep(.16,.88,aSeed.w);
      vRotation=angle;
    }`,
            fragmentShader: `
    varying float vAlpha,vColor,vRotation;
    void main(){
     vec2 p=gl_PointCoord*2.-1.;
     vec2 q=vec2(p.x*cos(vRotation)+p.y*sin(vRotation),-p.x*sin(vRotation)+p.y*cos(vRotation));
     float r2=dot(p,p);
     float comet=exp(-q.x*q.x*3.9-q.y*q.y*22.);
     float core=exp(-r2*11.);
     float alpha=(comet*.64+core*.39)*vAlpha*(1.-smoothstep(.79,1.,r2));
     if(alpha<.006)discard;
     gl_FragColor=vec4(mix(vec3(1.,.40,.10),vec3(1.,.94,.61),vColor),alpha);
     #include <colorspace_fragment>
    }`,
            transparent: true, blending: AdditiveBlending, depthTest: true, depthWrite: false, toneMapped: false,
        });
        // Separate draw ranges preserve the hard cap when bursts overlap.
        const geometry = burstGeo.clone();
        const draw = new Points(geometry, material);
        draw.frustumCulled = false;
        draw.renderOrder = 14;
        draw.visible = false;
        draw.name = 'Plaza / scripted small shell ' + (j + 1);
        group.add(draw);
        return { start, draw, material, geometry, u: x / 1400, v: y / 700, index: j };
    });
    burstGeo.dispose();
    const orbit = new Points(orbitGeo, orbitMat);
    orbit.frustumCulled = false;
    orbit.renderOrder = 13;
    orbit.visible = false;
    orbit.name = 'Plaza / drifting golden trophy orbit';
    group.add(orbit);
    const sound = new FireworkSoundTimeline('plaza');
    return {
        id: 'plaza', bounds: box, demand: countCap + burstCap * 2,
        update(f) {
            mat.uniforms.uV6.value = f.creativeEnvironment ? 1 : 0;
            mat.uniforms.uTime.value = f.time;
            mat.uniforms.uReduced.value = f.reduced ? 1 : 0;
            mat.uniforms.uDetail.value = f.detail;
            const impact = f.show < 0 ? 0 : clamp((f.show - .32) / .73) * clamp((6.05 - f.show) / 1.44) * .67;
            const age = f.plazaShow ?? -1;
            const celebrationPower = clamp((age - 1.) / 2.5) * clamp((PLAZA_SHOW_DURATION - age) / 2.8);
            mat.uniforms.uAge.value = age;
            const wide = clamp((f.viewport[2] - f.viewport[0] - .21) / .62);
            mat.uniforms.uShow.value = impact;
            mat.uniforms.uShowAge.value = f.show;
            mat.uniforms.uWide.value = wide;
            orbitMat.uniforms.uTime.value = f.time;
            orbitMat.uniforms.uReduced.value = f.reduced ? 1 : 0;
            orbitMat.uniforms.uShow.value = Math.max(impact, celebrationPower) * (f.reduced ? .49 : 1);
            orbitMat.uniforms.uPixels.value = Math.max(1, f.pixelHeight);
            orbitMat.uniforms.uWide.value = wide;
            let sparks = 0;
            if (!f.reduced)
                for (const shell of fireworks)
                    if (age >= shell.start && age < shell.start + 1.52)
                        sparks++;
            let room = Math.floor(Math.max(0, f.budget));
            const orbitGoal = Math.floor(countCap * (.29 + .48 * f.detail + .23 * Math.max(impact, celebrationPower)) * (f.reduced ? .51 : 1));
            const active = Math.min(orbitGoal, Math.floor(room * (sparks > 0 ? .59 : 1)));
            room -= active;
            let used = active;
            orbit.visible = active > 0;
            orbitGeo.setDrawRange(0, active);
            let remainingBursts = sparks;
            if (age >= 0 && f.onFireworkSound)
                sound.event(f.time, age);
            for (const shell of fireworks) {
                let active = 0;
                if (!f.reduced && age >= shell.start && age < shell.start + 1.52) {
                    active = Math.min(Math.floor(room / remainingBursts), Math.ceil(burstCap * (.46 + .54 * f.detail)));
                    room -= active;
                    remainingBursts--;
                }
                shell.geometry.setDrawRange(0, active);
                shell.draw.visible = active > 0;
                shell.material.uniforms.uPixels.value = Math.max(1, f.pixelHeight);
                shell.material.uniforms.uAge.value = age - shell.start;
                if (!f.reduced && age >= 0 && f.onFireworkSound) {
                    const base = { u: shell.u, v: shell.v, variant: Math.round(f.time - age) % 3, shell: shell.index };
                    sound.emit(f, age, 'prepare', { ...base, mark: shell.start - .60 });
                    if (active > 0)
                        sound.emit(f, age, 'burst', { ...base, mark: shell.start });
                }
                used += active;
            }
            return used;
        },
        dispose() {
            group.remove(soft, orbit);
            geo.dispose();
            mat.dispose();
            orbitGeo.dispose();
            orbitMat.dispose();
            for (const b of fireworks) {
                b.draw.removeFromParent();
                b.geometry.dispose();
                b.material.dispose();
            }
        },
    };
};
