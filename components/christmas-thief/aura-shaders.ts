const turn='6.28318530718'
export const ringV=`
varying vec2 local;
void main(){
 local=position.xz;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
export const ringF=`
uniform float clock,weight,impulse,impact,rare,speed,close,readable,distanceLod;
uniform vec2 heading;
varying vec2 local;
const float TAU=${turn};
float line(float at,float value,float width){
 float d=abs(at-value);return 1.-smoothstep(width*.3,width,d);
}
float sdSegment(vec2 p,vec2 a,vec2 b){
 vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));
}
float needle(vec2 p,vec2 a,vec2 b,float w){
 return 1.-smoothstep(w*.44,w,sdSegment(p,a,b));
}
float rosette(vec2 p){
 float r=length(p); if(r>.09)return 0.;
 float a=atan(p.y,p.x);float q=mod(a+TAU/12.,TAU/6.)-TAU/12.;
 vec2 f=r*vec2(cos(q),abs(sin(q)));
 return max(needle(f,vec2(.007,0.),vec2(.071,0.),.0048),
 max(needle(f,vec2(.031,0.),vec2(.026,.015),.004),
 needle(f,vec2(.05,0.),vec2(.043,.020),.004)));
}
void main(){
 float r=length(local),a=atan(local.y,local.x);
 if(readable>.5){
  // The actual map sees a straight-down ceremonial seal, not a smaller
  // perspective ribbon. The open center and the fade protect cell artwork.
  float far=distanceLod;
  float px=max(fwidth(r)*.70,.005);
  float aa=clamp(px,.008,.075);
  float pulse=.91+.09*sin(clock*1.61+a*.5);
  float shoulder=1.36+.027*cos(a*8.);
  float plate=smoothstep(.988,1.12,r)*(1.-smoothstep(1.53,1.665,r));
  float shadow=plate*.66;
  float glow=exp(-pow((r-1.355-.024*sin(a*4.-clock*.9))/(.21+.034*far),2.))*plate;
  float vein=line(r,1.285+.032*sin(a*4.-clock*.83),.105+aa*.35)*(.81+.19*cos(a*2.-clock));
  float braid=line(r,shoulder,.048+aa*.38);
  float outer=line(r,1.502+.035*impulse,.044+aa*.42);
  float opening=line(r,1.555-.455*impact,.062)*impact;
  float angle4=mod(a+TAU/8.,TAU/4.)-TAU/8.;
  vec2 fil=vec2(angle4*1.45,r-1.44);
  float inset=line(abs(fil.x)+abs(fil.y)*.87,.074,.021)*float(abs(fil.x)<.14);
  // A leaf-cut emerald in a warm crown bezel. It survives when the 3D
  // crown isn't drawn, and never occupies the route-cell/portrait center.
  vec2 emblem=(local-vec2(0.,-1.39))*vec2(.82,1.);
  float dd=abs(emblem.x)+abs(emblem.y)*.88;
  float gem=1.-smoothstep(.059,.122,dd);
  float trim=line(dd,.131,.042)*(far*.9+.1);
  float metal=clamp((outer*.91+braid*.69+inset*.91+trim*.96+opening*.83)*pulse,0.,1.);
  float magic=clamp((glow*.52+vein*.78+gem*.97)*(.87+.25*impulse),0.,1.);
  float flourish=(1.-far)*rosette(vec2(mod(a+TAU/16.,TAU/8.)*1.235-.485,r-1.173))*.27;
  vec3 mixGold=mix(vec3(.74,.29,.035),vec3(1.,.79,.30),metal);
  vec3 mixEm=mix(vec3(.013,.35,.105),vec3(.13,.96,.43),max(gem,magic*.76));
  vec3 ink=vec3(.004,.038,.020);
  vec3 tint=mix(mix(ink,mixEm,magic),mixGold,min(1.,metal+flourish));
  float opacity=max(shadow,max(metal*.94,magic*.81))*smoothstep(.89,.99,r)*(1.-smoothstep(1.61,1.69,r))*min(weight,1.);
  gl_FragColor=vec4(tint,opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  return;
 }
 float k=mod(a+TAU/16.,TAU/8.)-TAU/16.;
 vec2 o=vec2(1.235*k,r-1.236);
 float rBig=1.38+close*.04+impulse*.05;
 float motBias=.75+.25*dot(normalize(local+vec2(.0001)),heading)*speed;
 float heat=(.76+.24*cos(a*3.-clock*.72))*motBias;
 float e=exp(-pow((r-1.32-.04*sin(a*5.+clock*.56))/.106,2.))*heat;
 float eVein=line(r,1.3+.045*sin(a*5.+clock*.58),.012)*heat;
 float g=line(r,1.025,.010)*.51+line(r,1.08,.007)*.71+line(r,1.11,.009)*.70;
 g+=line(r,rBig,.011)*.9+line(r,rBig+.031,.007)*.73;
 g+=rosette(o)*.82;
 float scallop=1.241+.065*cos(a*16.)+.016*sin(a*32.);
 g+=line(r,scallop,.008)*smoothstep(.76,.97,cos(a*8.))*.65;
 float rune=abs(sin(a*48.));
 g+=line(r,1.348+cos(a*24.)*.008,.013)*smoothstep(.88,.965,rune)*.5;
 float m=mod(a*8.+TAU*.5,TAU)-TAU*.5;
 float stud=1.-smoothstep(.012,.036,length(vec2(m*.15,r-rBig-.031)));
 g+=stud*1.13;
 float runeV=clamp(.65+.25*cos(a*4.-clock*.49)+.13*sin(a*13.+clock*.8),.25,1.05);
 float waveCenter=1.01+(.53*(1.-impact));
 float shock=line(r,waveCenter,.024)*impact*.95;
 float shock2=line(r,waveCenter-.06,.04)*impact*.35;
 float perimeter=smoothstep(.95,1.02,r)*(1.-smoothstep(1.5+close*.18,1.59+close*.22,r));
 vec3 emerald=vec3(.004,.64,.19);
 vec3 gold=vec3(1.,.52,.11);
 vec3 ice=vec3(.67,1.,.91);
 float ga=g*runeV, ea=e*(.41+close*.12)+eVein*.38;
 vec3 rgb=(gold*ga+emerald*ea+mix(gold,ice,.5)*(shock+shock2))+.12*gold*stud;
 float alpha=clamp(ga*.87+ea*.7+shock+shock2,0.,.86)*perimeter*weight;
 gl_FragColor=vec4(rgb/max(.26,ga+ea+shock+shock2),alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
export const ribbonV=`
varying vec2 wuv;
uniform float time, roll, lift, bloom;
void main(){
 wuv=uv;
 vec3 p=position;
 float c=cos(roll),s=sin(roll);
 p.xz=mat2(c,s,-s,c)*p.xz;
 p.y+=lift*sin(uv.x*9.+time*.8);
 p.xz*=1.+bloom*.073;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`
export const ribbonF=`
varying vec2 wuv;
uniform float time, alpha, variant, flow;
void main(){
 float y=wuv.y-.5;
 float fx=smoothstep(0.,.13,wuv.x)*(1.-smoothstep(.85,1.,wuv.x));
 float glint=pow(.5+.5*cos(wuv.x*25.-time*2.35*flow+variant*3.),8.);
 float shimmer=.20+.80*glint;
 float precession=.64+.36*sin(wuv.x*13.+time*1.22);
 vec3 c;float a;
 if(variant<.5){
  float hems=exp(-pow((abs(y)-.372)/.062,2.));
  float scroll=exp(-pow((abs(y)-(.123+.124*cos(wuv.x*227.+y*4.)))/.05,2.));
  float body=exp(-pow(y/.45,4.));
  float lace=hems*.68+scroll*.30;
  c=mix(vec3(.38,.112,.009),vec3(1.,.67,.24),min(1.,lace*1.03+glint*.48));
  a=(body*(.47+shimmer*.25)+hems*.27)*precession;
 }else{
  float a0=1.05*exp(-pow((y-.06*sin(wuv.x*73.5+time*1.56))/.086,2.));
  float a1=exp(-pow((y-.225*sin(wuv.x*96.5-time*.31))/.076,2.))*.46;
  float halo=exp(-pow(y/.307,2.))*.37;
  float tongue=pow(.5+.5*sin(wuv.x*103.+time*1.63),4.);
  a=(a0+a1+halo)*(.45+.52*shimmer)*(.51+.49*tongue);
  c=mix(vec3(.011,.62,.18),vec3(.18,.92,.35),clamp(a0*shimmer,0.,1.));
 }
 gl_FragColor=vec4(c,clamp(a,0.,.92)*fx*alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
export const moteV=`
attribute vec4 seed;
uniform float phase,intensity,travel,burst,viewport,maxSize,reduced,budget;
varying vec3 color;
varying float style,opacity;
void main(){
 float z=seed.z;style=z;
 float a=seed.x+phase*(.19+seed.w*.28);
 float r=seed.y;float y=0.;
 if(z<.42){
  y=.18+.49*sin(seed.w*1.57)+.087*sin(phase*1.3+seed.x*2.);
  r+=.045*sin(seed.x*3.+phase);
  color=mix(vec3(.99,.48,.12),vec3(1.,.87,.59),seed.w);
 }
 else if(z<.76){
  y=.10+(.80+.5*seed.w)*fract(seed.w-phase*.135);
  a=-seed.x+phase*(.095+seed.w*.055);
  r+=.032*cos(phase*1.43+seed.x);
  color=vec3(.76,.96,1.);
 }
 else{
  float k=1.-burst;
  y=.13+sin(k*2.2)*seed.w*.57;
  a=seed.x+.089*seed.w;
  r=min(1.62,1.03+k*(.46+.33*seed.w));
  color=mix(vec3(.12,.98,.44),vec3(1.,.78,.25),seed.w);
 }
 vec4 mv=modelViewMatrix*vec4(cos(a)*r,y,sin(a)*r,1.);
 gl_Position=projectionMatrix*mv;
 float dist=max(.14,-mv.z);
 float ortho=1.-step(.4,abs(projectionMatrix[3][3]));
 float dia=z<.42?mix(.017,.041,seed.w):z<.76?mix(.026,.069,seed.w):mix(.024,.043,seed.w);
 float scale=length(modelMatrix[0].xyz);
 float pixel=dia*scale*viewport*projectionMatrix[1][1]*.5/mix(1.,dist,ortho);
 gl_PointSize=clamp(pixel,1.,maxSize);
 float twinkle=.36+.64*pow(.5+.5*sin(seed.x*9.23+phase*(.94+1.6*seed.w)),2.);
 opacity=(z<.76?twinkle*(.62+travel*.19):burst*.93)*intensity*min(1.,pixel*.65)*mix(1.,.48,reduced);
}`
export const moteF=`
varying vec3 color;
varying float style,opacity;
void main(){
 vec2 p=gl_PointCoord*2.-1.;float r=length(p);
 float s=0.;
 if(style>.42&&style<.76){
  float a=abs(mod(atan(p.y,p.x)+.523599,1.047198)-.523599);
  float ray=r*sin(a);
  float spokes=(1.-smoothstep(.023,.08,ray))*(1.-smoothstep(.38,.86,r));
  float branch=(1.-smoothstep(.027,.09,abs(ray-(r-.48)*.8)))*smoothstep(.42,.55,r)*(1.-smoothstep(.51,.76,r));
  s=max(spokes,branch*.73);
 } else {
  vec2 q=abs(p);
  float glare=(1.-smoothstep(.018,.19,min(q.x,q.y)))*(1.-smoothstep(.12,1.,max(q.x,q.y)));
  s=exp(-dot(p,p)*9.)+glare*.52;
 }
 if(opacity*s<.013)discard;
 gl_FragColor=vec4(color,clamp(s*opacity,0.,1.));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
