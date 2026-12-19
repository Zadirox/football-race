/** Neon / Ceremonial gold. Source-authored optical pigments, no asset/network dependency.
 * All materials sample the *actual* ribbon coordinate system, never the straight line
 * between head and a historic point. Radius bounds and envelope are owned by the host. */
export const neon62 = {
    tint: [.123, .615, 1.],
    width: .182,
    age: 1.04,
    halo: false,
    fragment: /* glsl */ `
float n62I(float n){
 return fract(sin(n*63.173+17.234)*28717.81);
}
float n62Band(float p,float w){
 float aa=clamp(fwidth(p)*.75,.014,.195);
 return 1.-smoothstep(max(.001,w-aa),w+aa,abs(p));
}
float n62Box(vec2 p,vec2 size,float r){
 vec2 q=abs(p)-size;
 return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
}
float n62Chip(vec2 p,vec2 size){
 float d=n62Box(p,size,.035);
 return (1.-smoothstep(-.03,.095,d));
}
vec4 paint62(vec2 uv,float life,float ss,float turn,float launch,float settle,float detail){
 float s=uv.x;
 float age=clamp(life,0.,1.);
 float exitFade=smoothstep(.03,.46,age);
 float far=1.-detail;
 float b=clamp(turn,-1.,1.);
 float apex=abs(b);
 // Concentric rings would mask the token. These are separate rails on its path:
 // flare the banking-side rail around the bend and converge on the pass-through track.
 float bank=(.21+b*.10)*b*(.52+.48*cos(s*3.1));
 float y=uv.y-bank;
 float pulse=fract(s*2.9-ss*1.30+.055*sin(s*9.));
 float packet=smoothstep(.047,.16,pulse)*(1.-smoothstep(.42,.70,pulse));
 float head=exp(-abs(s-(.17+.22*(1.-launch)))*13.)*launch;
 float damping=1.-settle*.30;
 float spine=.048*sin(s*14.1-ss*1.83)+b*.068*sin(s*9.5+ss*.55);
 float spread=(.30+.07*(1.-age)+.16*apex)*(1.-settle*.22);
 float left=spine+spread*(1.+.21*max(0.,b));
 float right=spine-spread*(.95+.19*max(0.,-b));
 float d0=y-left,d1=y-right;
 float tracing=n62Band(y-spine,.115+.12*apex);
 float ground=n62Band(y-spine,.42+apex*.12);
 // Two synchronized timing buses, deliberately offset so the main trail never disconnects.
 float gate0=fract(s*10.4-ss*2.3);
 float gate1=fract(s*10.4-ss*2.3+.49);
 float slit0=.31+.69*(1.-smoothstep(.64,.89,gate0));
 float slit1=.39+.61*smoothstep(.09,.30,gate1);
 float railW=(.052+.023*far+.024*apex)*(1.-settle*.19);
 float rail0=n62Band(d0,railW)*slit0;
 float rail1=n62Band(d1,railW*.79)*slit1;
 float halo=(n62Band(d0,railW+.13)*slit0+n62Band(d1,railW+.11)*slit1)*.19;
 // Asymmetric, optically nested signal wedges drift inside the lanes.
 // They do not form regularly spaced transverse sleepers across the route.
 float prong=s*9.5+abs(y-spine)*1.61-ss*2.85;
 float shardId=floor(prong);
 float notch=fract(prong);
 float channel=n62Band(y-spine-.033*sin(s*15.3+ss*2.9),.041+.029*far);
 float compass=n62Band(y-spine-(.14+.065*sin(s*6.8-ss*.91)),.028+.017*far);
 float dash=smoothstep(.031,.22,notch)*(1.-smoothstep(.46+.21*n62I(shardId),.92,notch));
 float bus=(channel*.74+compass*.38)*dash*(.34+.60*packet);
 // Compact holographic checksums, displaced outside the rail opposite the turn.
 // No spawning all the way to a cell edge; align and taper toward the historical tail.
 float switchSide=step(0.,y-spine);
 float tile=floor(s*18.2+.22*switchSide);
 float lane=fract(s*18.2+.22*switchSide)-.5;
 float salt=n62I(tile+97.3*switchSide);
 float drift=.10*sin(ss*2.25+salt*13.+switchSide*2.);
 float glyphY=(y-spine)-(switchSide*2.-1.)*(.60+.12*salt+.082*apex+drift);
 vec2 glyph=vec2(lane*1.92+glyphY*.49,glyphY*3.8);
 float on=n62Chip(glyph,vec2(.17+.16*salt,.092));
 float edge=n62Chip(glyph,vec2(.21+.16*salt,.129));
 float recess=n62Chip(glyph-vec2(.074*sign(glyph.y),.015),vec2(.059,.071));
 float block=(.21*edge+.75*on)*(1.-recess*.65)*smoothstep(.31,.44,salt);
 float pop=smoothstep(.03,.36,fract(salt+ss*.87))*(.49+.51*packet);
 float data=block*pop*(.53+.47*detail)*exitFade*(1.-settle*.54);
 float copper=n62Band(y-(left+.15+.04*sin(s*8.)),.035)*packet*apex*.45;
 float leading=(head*.59+packet*.28)*(rail0*.87+rail1*.48) + head*tracing*.38;
 float ink=(ground*(.18+.16*far)+tracing*.17)*(1.-settle*.26);
 float energy=(rail0*.63+rail1*.65+halo)*(.77+.21*packet+.14*head)*damping;
 float core=bus*.77+leading*.56;
 float alpha=(ink+energy+core+data*.60+copper)*exitFade*(1.-smoothstep(.88,1.,abs(uv.y)));
 vec3 indigo=vec3(.009,.030,.107), blue=vec3(.025,.25,.96),cyan=vec3(.055,.73,.96);
 vec3 cold=mix(blue,cyan,.51+.37*packet);
 float ridgeTone=.5+.5*sin(s*8.9-ss*1.25);
 vec3 prism=mix(vec3(.218,.11,.73),vec3(.080,.77,.94),ridgeTone);
 vec3 top=vec3(.53,.89,1.);
 vec3 col=(indigo*ink+cold*energy+top*core+prism*data*.60+vec3(.21,.41,1.)*copper)/
  max(.01,ink+energy+core+data*.60+copper);
 return vec4(min(vec3(1.),col),min(.898,alpha));
}`,
};
export const gold62 = {
    tint: [1., .61, .14],
    width: .199,
    age: 1.16,
    halo: false,
    fragment: /* glsl */ `
float g62H(float n){
 return fract(sin(n*113.912+5.774)*32717.71);
}
float g62Mask(float x,float w){
 float aa=clamp(fwidth(x)*.69,.013,.18);
 return 1.-smoothstep(max(.001,w-aa),w+aa,abs(x));
}
float g62Foil(float x,float y,float a){
 // Rolled metal in cross section. One cold edge, warm body and a broad key ramp.
 float s=clamp(1.-abs(y),0.,1.);
 float rolling=.5+.5*sin(x*23.6+a+y*3.4);
 float crisp=pow(rolling,4.)*s;
 float one=smoothstep(-.94,-.49,y)*(.74+.26*rolling)-smoothstep(-.16,.65,y)*.42;
 return clamp(one*.71+crisp*.34+.13*s,0.,1.);
}
vec3 g62Leaf(vec2 a,float spin,float salt,float detail){
 // Crest silhouette for a curved metal flake, with asymmetric shifted facets,
 // end foreshortening and bounced indigo underside. Less transparent than a sparkle.
 float c=cos(spin),s=sin(spin);
 vec2 uv=vec2(a.x*c+a.y*s,-a.x*s+a.y*c);
 uv.x*=1.+.39*sin(spin)*sin(spin);
 uv.y+=.36*uv.x*uv.x-.06;
 float wing=abs(uv.x)+abs(uv.y)*.86+(.22+.12*salt)*abs(uv.x*uv.y);
 float body=1.-smoothstep(.82,1.,wing);
 float spine=1.-smoothstep(.02,.24,abs(uv.y-.18*uv.x+.06));
 float crease=smoothstep(-.30,.19,uv.y-.29*uv.x+.16*sin(spin));
 float bright=(.29+.48*crease+.23*spine)*(.72+.28*cos(spin+uv.x*.67));
 float nip=(1.-smoothstep(.14,.57,abs(uv.x+.16)))*spine*detail;
 return vec3(body,bright,nip);
}
vec4 paint62(vec2 uv,float life,float ss,float turn,float launch,float settle,float detail){
 float s=uv.x;
 float age=clamp(life,0.,1.);
 float tail=smoothstep(.035,.67,age);
 float b=clamp(turn,-1.,1.);
 float flung=b*.14*(.41+.59*age);
 float y=uv.y-flung;
 float curtain=s*10.5-ss*2.36+.31*sin(s*9.3)+b*.65;
 float wave=sin(curtain),braid=sin(curtain+2.32);
 float gesture=sin(s*7.0-ss*.65+1.51);
 float startRise=exp(-abs(s-(.18+.34*(1.-launch)))*9.1)*launch;
 // A long scalloped silk foil fold with a second smaller hand-wound band.
 float offset=(.17+.12*tail+.10*startRise)*(1.-.31*settle);
 float yy0=y-wave*offset-(.039+.071*b)*sin(s*6.4);
 float yy1=y-braid*offset*.73+.034;
 float yy2=y-gesture*(.29+.12*abs(b))-.196;
 float r0=(.130+.062*tail)*(.8+.20*braid);
 float r1=(.071+.058*tail)*(.85+.15*wave);
 float r2=.054+.050*tail;
 float body0=g62Mask(yy0,r0),body1=g62Mask(yy1,r1),body2=g62Mask(yy2,r2);
 float shadow0=g62Mask(yy0+.039,r0+.134),shadow1=g62Mask(yy1-.043,r1+.079);
 float under=max(shadow0*.61,shadow1*.44)*(.68+.32*age);
 float soft=g62Mask(y+.055,.52)*(.095+.14*exp(-abs(y)*5.));
 float lit0=g62Foil(s,yy0/max(.05,r0),.49*wave-ss*1.13);
 float lit1=g62Foil(s,yy1/max(.05,r1),.42*braid-ss*.91+1.19);
 float p0=body0*(.54+.34*lit0+.12*startRise);
 float p1=body1*(.36+.42*lit1)*(.73+.24*wave+.15*startRise);
 float stream=body2*(.23+.40*smoothstep(.12,.95,braid))*(.62+detail*.29);
 float finish=(smoothstep(.11,.38,age)*settle)*exp(-abs(s-.22)*7.4)*.26;
 // Deliberate individual leaves rather than random billows. Each stored interval
 // turns a different silhouette: leaf face and bright/cool split stay in a stable lane.
 float salt=g62H(floor(s*12.7));
 float k=fract(s*12.7)-.5;
 float orbit=sin(ss*1.7+salt*11.4+s*5.1);
 float station=sign(salt-.47)*(.43+.25*salt)+orbit*.13+b*.13;
 float leafSpan=mix(.22,.37,salt);
 float taper=tail*(.62+.38*smoothstep(.2,.8,salt));
 vec2 shape=vec2((k+.071*cos(ss+salt*9.1))/leafSpan,(y-station)/(.13+.10*salt));
 vec3 leaf=g62Leaf(shape,salt*4.3+ss*(.92+salt*.75)+s*6.2,salt,detail);
 float foil=leaf.x*(.57+.36*taper)*smoothstep(.16,.27,salt)*(1.-.36*settle);
 float groove=g62Mask(yy0+(r0*.19)*sin(s*16.-ss*.5),.016+.015*(1.-detail));
 float chased=.49+.51*sin(curtain*1.21+s*8.6);
 float shoulder=g62Mask(yy1+r1*.31,.018)*(.46+.54*lit1);
 float caught=(pow(max(0.,chased),3.7)*(p0*.32+p1*.18)+groove*.46+shoulder*.28)*(.74+.26*detail);
 float radiance=stream*.60+finish*body0;
 float ink=under*(1.-.86*max(body0,body1))*(1.-foil*.59)+soft*.81;
 float all=ink+p0+p1+foil+radiance+caught;
 vec3 umber=vec3(.051,.018,.036),grain=vec3(.49,.162,.029);
 vec3 oldGold=vec3(.71,.32,.067),lemon=vec3(1.,.76,.27),ivory=vec3(1.,.95,.72);
 vec3 main=mix(oldGold,lemon,lit0);
 main=mix(main,ivory,pow(lit0,3.)*.92);
 vec3 reverse=mix(vec3(.45,.17,.093),vec3(.95,.62,.167),lit1);
 vec3 shard=mix(vec3(.27,.105,.038),lemon,leaf.y);
 shard=mix(shard,ivory,min(.71,leaf.z*.73+pow(max(0.,leaf.y),7.)*.79));
 vec3 bright=(ink*umber+p0*main+p1*reverse+foil*shard+
  radiance*mix(grain,lemon,.61+startRise*.27)+caught*ivory)/max(.01,all);
 float alpha=(1.-exp(-all*1.19))*tail*(1.-smoothstep(.88,1.,abs(uv.y)));
 return vec4(min(bright,vec3(1.)),min(.914,alpha));
}`,
};
