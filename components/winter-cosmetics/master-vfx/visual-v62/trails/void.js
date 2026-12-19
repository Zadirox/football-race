/**
 * Ghost is a lifted, torn veil. Rift is a fractured sheet with a dark opening,
 * fissure rims and ejected chips. Both are trail-space masks, not circular
 * emanators, image refraction, or copies of the equipped pawn.
 */
const voidCommon = `
float voidHash(float k){return fract(sin(k*17.791+12.989)*43758.5453);}
float voidMixHash(float k){
 float p=floor(k),f=fract(k);f=f*f*(3.-2.*f);
 return mix(voidHash(p),voidHash(p+1.),f);
}
float voidLobe(float k,float w,float aa){return 1.-smoothstep(w,w+aa,abs(k));}
float voidSat(float k){return clamp(k,0.,1.);}
`;
export const ghost62 = {
    tint: [.48, .89, .86],
    width: .182,
    age: 1.36,
    halo: false,
    fragment: voidCommon + `
vec4 paint62(vec2 uv,float life,float ss,float turn,float launch,float settle,float detail){
 float x=max(0.,uv.x),y=uv.y;
 float far=1.-smoothstep(.055,.63,detail);
 float alive=pow(voidSat(life),.79-.19*far);
 float span=smoothstep(.04,.31,x);
 float t=ss*.84;
 // Two overlapping sheets lift in different directions, while their folds
 // travel down the existing path. Bend leans the fabric, not the game route.
 float lean=turn*.18*(.37+.63*span);
 float rag=.081*sin(x*12.-t*1.63)+.037*sin(x*30.+t*1.48)+.024*sin(x*71.-t);
 float crease=rag*(.53+.47*span)+lean;
 float flare=(.55+.45*alive)*(1.+.14*launch);
 float billowA=.64+.36*sin(x*13.4-t*1.12);
 float billowB=.61+.39*sin(x*11.7+t*.82);
 float plume1=y-crease-.28*sin(x*6.3-t*.95)-.15-.079*billowA;
 float plume2=y-crease+.29*sin(x*4.9+t*.68)+.20+.075*billowB-.09*span;
 float torn=voidMixHash(x*13.+t*.73+8.);
 float torn2=voidMixHash(x*19.-t*.56+64.);
 float gap1=.36+.64*smoothstep(.12,.68,torn);
 float gap2=.19+.81*smoothstep(.17,.70,torn2);
 float cloak1=voidLobe(plume1,(.094+.22*billowA+.050*span+.099*far)*flare,.205)*gap1;
 float cloak2=voidLobe(plume2,(.066+.21*billowB+.060*span+.079*far)*flare,.181)*gap2;
 float hem1=voidLobe(plume1+.08+.094*billowA,.035+.043*far,.082)*gap1;
 float hem2=voidLobe(plume2-.09-.062*billowB,.027+.016*(1.-detail),.077)*gap2;
 float throat=voidLobe(y-crease,.33*flare,.29);
 // Soft petrol body keeps pale accents readable on snow. The intervening
 // holes are intentional; haze is broken and doesn't draw a third solid band.
 float dust=voidMixHash(x*31.+y*4.-t)*voidMixHash(x*22.-y*7.+t*.57);
 float shiver=.58+.42*sin(x*20.+y*5.-t*2.);
 float fog=throat*mix(.24,.57,dust);
 float vellum=max(cloak1*.88+cloak2*.23,cloak2*.78+cloak1*.19);
 float silk=max(hem1*.84,hem2*.60)*(.35+.65*shiver);
 float edge=voidLobe(y-crease,.45,.26);
 float later=(1.-alive)*span;
 float disperse=mix(1.,.51+ .49*dust,later);
 float gather=exp(-max(0.,x-.08)*8.)*(.46+.54*launch);
 float fleckRow=floor(x*24.+31.*t);
 float flea=voidHash(fleckRow*1.81+1.);
 float fleck=(1.-smoothstep(.064,.31,abs(fract(x*24.+31.*t)-.46)))*voidLobe(y-(flea-.5)*1.43,.046,.073);
 fleck*=smoothstep(.53,.76,flea)*(.28+.72*detail)*span;
 vec3 quiet=vec3(.025,.081,.099);
 vec3 cold=mix(vec3(.15,.43,.42),vec3(.09,.47,.44),far);
 vec3 weird=vec3(.24,.37,.45);
 vec3 silver=vec3(.65,.94,.88);
 float signal=voidSat(vellum*(.89+.15*far)+silk*.63+fleck*.55);
 vec3 c=mix(quiet,mix(cold,weird,.27+.22*sin(t+x*8.5)),signal);
 c=mix(c,silver,voidSat(silk*(.53+.10*far)+gather*hem1*.36+fleck*.67+vellum*.25*far));
 float a=(fog*(.56+.21*far)+vellum*(.70+.14*far)+silk*.24+fleck*.23)*edge;
 a*=disperse*alive*(.81+.16*gather+.095*settle);
 return vec4(c,min(.82,a));
}`
};
export const rift62 = {
    tint: [.55, .61, 1.],
    width: .186,
    age: 1.35,
    halo: false,
    fragment: voidCommon + `
float fault62(float x){
 return (voidMixHash(x*17.1+3.1)-.5)*.51 + (voidMixHash(x*39.5+17.)-.5)*.14;
}
float shard62(vec2 g,float angle,float skew){
 float c=cos(angle),s=sin(angle);vec2 p=mat2(c,-s,s,c)*g;
 p.x+=p.y*skew;
 float d=max(abs(p.x)*1.23+abs(p.y)*.65,abs(p.y)*1.22);
 return 1.-smoothstep(.72,1.0,d);
}
vec4 paint62(vec2 uv,float life,float ss,float turn,float launch,float settle,float detail){
 float x=max(0.,uv.x),y=uv.y;
 float alive=voidSat(life),far=1.-smoothstep(.055,.65,detail);
 float head=exp(-max(0.,x-.08)*6.0),t=ss;
 // A dark split opens up at the front then pinches shut according to age.
 // The asymmetric branch directions and fracture islands live in the
 // sampled path's longitudinal frame, not in a separate world-space disk.
 float split=fault62(x)+turn*.13*exp(-abs(x-.31)*1.8);
 float breath=.87+.13*sin(t*3.47-x*17.3);
 float aperture=(.076+.31*pow(alive,1.67))*(1.+.17*launch)*breath;
 aperture*=1.-.33*settle;
 float shift=y-split;
 float positive=step(0.,shift);
 float deck=voidLobe(shift,aperture+.116,.188);
 float throat=voidLobe(shift,aperture*.68,.105);
 float zig=.041*floor(sin(x*53.+1.2)*2.)+.057*sin(x*22.);
 float edgeR=abs(shift)-aperture-zig*(positive-.21);
 float ridge=voidLobe(edgeR,.038+.044*far,.086);
 float cell=fract(x*7.4+.22);
 float seed=voidHash(floor(x*7.4+.22)+29.);
 float fork=shift-(step(seed,.47)*2.-1.)*(.76*cell*.52+.043*sin(cell*11.7));
 float notch=smoothstep(.10,.29,cell)*(1.-smoothstep(.63,.98,cell));
 float branch=voidLobe(fork,.021+.015*(1.-detail),.073)*notch*voidLobe(shift,.60,.27);
 float tear=.55+.45*voidMixHash(x*21.2+.22*sin(y*13.));
 float light=pow(max(0.,cos(t*3.7-x*29.4)),4.);
 float glint=(.51+.35*light+.20*head*launch)*tear;
 float rim=voidSat(ridge*(.62+.38*glint)+.59*branch);
 // Tectonic chips: a sparse band of angular cut plates, visibly separate
 // from the two crack rims. They cave inward as the patch stops/ages.
 float bin=x*21.0+2.17;
 float h1=voidHash(floor(bin)*1.9+73.);
 float h2=voidHash(floor(bin)*3.1+8.);
 float side=step(.49,h1)*2.-1.;
 float fall=(.29+.48*h2)*pow(alive,.80)*(1.-settle*.51);
 float px=(fract(bin)-.34+.19*h2+.08*sin(.9*t+h2*7.3))/.26;
 float py=(shift-side*(aperture*.33+fall))/(.087+.088*h2);
 float pieces=shard62(vec2(px,py),h1*2.7+.35*sin(t+h2*6.),.19+.57*h2);
 pieces*=smoothstep(.22,.43,h2)*(.46+.54*detail)*sqrt(alive);
 float mineral=voidSat(pieces*(.62+.38*voidLobe(py,.19,.3)));
 float arcing=voidLobe(shift,.77,.21);
 float web=voidLobe(sin(x*43.+shift*16.+h2*2.),.15,.42)*deck;
 vec3 base=vec3(.031,.024,.094);
 vec3 lilac=vec3(.48,.25,.72);
 vec3 cyan=vec3(.27,.58,.96);
 vec3 white=vec3(.70,.77,1.);
 vec3 c=mix(base,mix(lilac,cyan,.32+.43*positive+.20*light),voidSat(rim*.94+web*.16+mineral*.52));
 c=mix(c,white,voidSat(ridge*glint*.49+mineral*.35+head*launch*.15));
 float opacity=(deck*(.29+.12*far)+throat*.47+rim*(.40+.13*far)+mineral*.76)*arcing;
 opacity*=pow(alive,.84-.14*far)*(.87+.09*head*launch+.07*settle);
 return vec4(c,min(.90,opacity));
}`
};
