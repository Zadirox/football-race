// Value noise in signed wake coordinates, no sampler, clock or resolution
// dependency. Smoothed in the projected fragment footprint.
const textures = /*glsl*/ `
 float w62_hash(vec2 x){
  vec3 q=fract(vec3(x.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
 }
 float w62_noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(w62_hash(i),w62_hash(i+vec2(1.,0.)),f.x),
   mix(w62_hash(i+vec2(0.,1.)),w62_hash(i+vec2(1.)),f.x),f.y);
 }
 float w62_blade(float v,float w,float a){return 1.-smoothstep(w,w+a,abs(v));}
 float w62_diamond(vec2 p,vec2 size){return 1.-smoothstep(.76,1.15,dot(abs(p/size),vec2(1.)));}
 vec2 w62_rotate(vec2 p,float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c)*p;}
`;
export const snow62 = {
    tint: [.38, .67, .95], width: .202, age: 1.26,
    fragment: textures + /*glsl*/ `
 float w62_snowFlake(vec2 p,float aa){
  float a=atan(p.y,p.x),r=length(p);
  float q=r*abs(sin(a*3.0));
  float stem=w62_blade(q,.038,.045+aa)*(1.-smoothstep(.72,1.02,r));
  float forks=w62_blade(q-abs(r-.57)*.57,.026,.032+aa)*smoothstep(.42,.51,r)*(1.-smoothstep(.65,.83,r));
  return max(stem,forks*.78);
 }
 vec4 paint62(vec2 uv,float life,float ss,float turn,float launch,float settle,float detail){
  float x=uv.x,y=uv.y, motion=ss*1.65;
  float px=clamp(fwidth(y)*.88,.023,.20), d=clamp(detail,0.,1.);
  float shear=.32*turn*(1.-smoothstep(.25,1.12,x));
  // Counter-rotating folds. The lee side is uneven like actual wind-driven snow.
  float a=sin(x*15.3-motion*2.7),b=sin(x*8.6+motion*.98);
  vec2 coord=vec2(x*9.2-motion*.68,y*3.7);
  float low=w62_noise(coord+vec2(b*.62,a*.58));
  float high=w62_noise(coord*2.2+vec2(5.2,3.8));
  float density=.68*low+.32*high;
  float crest=.23*a+.13*b+shear;
  float opaq=w62_blade(y-crest,.65+.12*b+launch*.07,.17+px)*(.71+.27*low);
  float plumes=w62_blade(y-crest-.28*(low-.4),.49+.16*b,.18+px)*smoothstep(.12,.78,density);
  float nearN=w62_blade(y-crest+.14*low,.26+launch*.13,.09+px);
  float frost=w62_blade(y-.10*b,.22,.21+px)*smoothstep(.16,.88,x+settle*.25)*(.55+.35*high);
  // Pearled upper rib and a separate counterflow. No thin double rails.
  float curls=.56+.44*sin(x*22.2-motion*1.87+y*2.1);
  float foil=w62_blade(y-crest-.28*low,-.02+.17*curls,.10+px)*nearN*(.74+.26*b);
  foil=max(foil,w62_blade(y+.28+.21*sin(x*13.8+motion*1.08)-shear,.082,.08+px)*(.37+.39*low))*pow(life,.38);
  float chip=0., gleam=0., flakes=0.;
  // The traveled sheet carries actual silhouettes, not unbounded sprites.
  // Distance slots vary scale, tint and yaw; new data never spawns while stopped.
  if(d>.15){
   float slot=x*9.5, serial=floor(slot), yn=w62_hash(vec2(serial,12.7));
   float roll=(ss*(yn+.64)+serial)*1.84;
   vec2 rp=vec2((fract(slot)-.48)*.96,y-(1.4*yn-.67)-shear*.54);
   vec2 q=w62_rotate(rp,roll);
   chip=w62_diamond(q-vec2(.055,0.),vec2(.175,.20))*(.51+.49*yn)*d;
   gleam=w62_diamond(q-vec2(.018,-.025),vec2(.098,.13))*d;
   float small=x*5.2+.22, id=floor(small),seed=w62_hash(vec2(id,3.1));
   vec2 f=vec2((fract(small)-.51)*1.14,y-((seed-.5)*1.31)-shear*.35);
   f=w62_rotate(f,ss*(.55+seed*1.12)+id*2.1);
   flakes=w62_snowFlake(f/(.14+.065*seed),px*.17)*smoothstep(.23,.77,d)*step(.38,seed)*(.45+.55*life);
  }
  float young=smoothstep(.04,.77,life);
  float edge=max(opaq*(.68+.17*young),max(chip*.87,flakes*.85));
  float relief=max(plumes*(.56+.31*young),max(frost*.66,nearN*.77));
  float glow=max(foil*.85,max(gleam*.81,flakes*.92));
  vec3 steel=mix(vec3(.021,.071,.151),vec3(.078,.223,.397),low*.63+frost*.25);
  vec3 powder=mix(vec3(.051,.255,.461),vec3(.33,.64,.85),clamp(density*.74+nearN*.21,0.,1.));
  vec3 rgb=mix(steel,powder,clamp(relief,0.,.94));
  rgb=mix(rgb,vec3(.74,.93,.995),clamp(glow*.81+launch*nearN*.19,0.,.89));
  float settled=frost*(1.-young)*.26;
  float alpha=max(edge,max(relief*.83,glow*.91))*(.80+.20*life)+settled;
  return vec4(rgb,clamp(alpha,0.,.93));
 }
 `,
};
export const fire62 = {
    tint: [.94, .37, .11], width: .193, age: 1.18,
    fragment: textures + /*glsl*/ `
 vec4 paint62(vec2 uv,float life,float ss,float turn,float launch,float settle,float detail){
  float x=uv.x,y=uv.y,d=clamp(detail,0.,1.);
  float aa=clamp(fwidth(y)*.86,.023,.21);
  float clock=ss*2.28;
  // Noise advects into the actual dragged wake and curls outward: broad
  // cavities, small folds, two independent tongue banks and no orange stripe.
  float swing=.11*sin(x*17.-clock*4.9)+.15*turn;
  vec2 p=vec2(x*12.3-clock*1.53,(y-swing)*3.95);
  float shape=w62_noise(p), detailV=w62_noise(p*2.0+vec2(27.1,10.6));
  float thermal=.70*shape+.30*detailV;
  float boil=.5+.5*sin(x*21.6-clock*3.4+thermal*5.3);
  float baseWidth=.32+.27*boil+.10*shape;
  float warp=y-swing+.23*(shape-.50)+.09*sin(x*33.1-clock*5.15);
  float heat=pow(max(.002,life),.77);
  float f=w62_blade(warp,baseWidth*(.72+.24*heat),.12+aa)*smoothstep(.11,.66,thermal);
  float lick=w62_blade(warp-.42-.17*boil,.090+.095*thermal,.102+aa)*smoothstep(.48,.88,shape)*(1.-smoothstep(.75,1.23,x));
  float reverse=w62_blade(warp+.39+.14*sin(x*15.4+clock*2.7),.12,.10+aa)*smoothstep(.35,.76,1.-detailV);
  float body=max(f,max(lick*.86,reverse*.72))*(.67+.33*heat);
  float tongue1=w62_blade(warp+(thermal-.45)*.15,baseWidth*(.42+.12*(1.-d)),.09+aa)*( .66+.31*boil);
  float tongue2=w62_blade(warp-.26-.095*boil,.087,.10+aa)*smoothstep(.43,.88,shape);
  float core=max(tongue1,tongue2*.82)*smoothstep(.04,.49,life);
  core=max(core,launch*body*.58)*(.84+.16*heat);
  // Light above soft, deeply tinted smoke. The dark edge also separates
  // the brightest surface from similarly orange lamp pools.
  float puff=w62_blade(y-.20*sin(x*10.7+clock*.45)-.21*turn,.60+.20*shape,.15+aa);
  float smoke=puff*(.29+.48*smoothstep(.25,.87,shape*shape+detailV*.38));
  smoke*=.74+.22*(1.-heat)+settle*.08;
  float charCore=w62_blade(warp,.54+.15*boil,.125+aa)*(.67+.30*shape);
  float embers=0.,hotSparks=0.;
  if(d>.12){
   float slot=x*11.9, id=floor(slot+ .09), s=w62_hash(vec2(id,27.1));
   float timeDrift=sin(ss*(2.21+s)+id*4.3);
   vec2 q=vec2((fract(slot+.09)-.49)*1.12,y-(s-.50)*1.47-.16*timeDrift-swing);
   q=w62_rotate(q,.41*(timeDrift-.50)+1.55);
   embers=w62_diamond(q,vec2(.095,.27))*smoothstep(.10,.52,d)*(.47+.50*s);
   hotSparks=w62_diamond(q-vec2(.018,.035),vec2(.049,.15))*d*heat;
  }
  float h=max(core,hotSparks*.79);
  float infrared=body*(.79+.21*heat);
  vec3 cold=mix(vec3(.051,.015,.029),vec3(.146,.041,.045),clamp(body*.27+thermal*.40,0.,.81));
  vec3 flame=mix(vec3(.60,.065,.016),vec3(1.,.31,.048),clamp(heat*.54+body*.37,0.,1.));
  vec3 rgb=mix(cold,flame,max(infrared,embers*.80));
  rgb=mix(rgb,vec3(1.,.87,.61),clamp(h*.92+embers*.19,0.,.95));
  float alpha=max(max(smoke*.68,charCore*.51),max(body*.80,max(h*.98,embers*.74)));
  return vec4(rgb,clamp(alpha,.0,.94));
 }
 `,
};
