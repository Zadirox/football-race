export const isEliteTrail = (id) => id === '04' || id === '05' || id === '06';
/* Straight alpha: one composited ground pass. No full-screen scene color
   capture. Texture channels are linear masks, not sRGB color. */
const shared = /* glsl */ `
uniform sampler2D eliteFlip,eliteFoil;
uniform float eliteArc,eliteStop;
float g63(float v){return exp(-v*v);}
float line63(float d,float w){
 float aa=clamp(fwidth(d)*.62,.007,.072);
 return 1.-smoothstep(max(.001,w-aa),w+aa,abs(d));
}
float rnd63(float t){return fract(sin(t*81.317+9.23)*41432.721);}
float wob63(float x){float a=floor(x),k=fract(x);return mix(rnd63(a),rnd63(a+1.),k*k*(3.-2.*k));}
vec2 tile63(vec2 uv,float i){
 return (vec2(mod(i,4.),floor(i*.25))+mix(vec2(.014),vec2(.986),clamp(uv,0.,1.)))*.25;
}
vec3 flip63(vec2 uv,float time){
 float f=mod(time,16.);
 return mix(texture2D(eliteFlip,tile63(uv,floor(f))).rgb,
            texture2D(eliteFlip,tile63(uv,mod(floor(f)+1.,16.))).rgb,fract(f));
}
`;
// A poured, interlacing main stream: cold window reflections vs amber folds,
// alternating cutbacks plus a capillary film that retracts into menisci.
const gold = /* glsl */ `
vec3 metal63(float q,float a,float rough){
 float face=sin(a)*.55+q*.70;
 float castLight=smoothstep(-.46,.36,face);
 float broad=exp(-abs(face-.34)*(3.1+rough*2.7));
 float hot=g63((face-.34)/(.072+.039*rough));
 float cool=g63((face+.59)/.22);
 return mix(vec3(.071,.018,.006),vec3(.78,.365,.058),castLight)
       +broad*vec3(.54,.42,.16)+hot*vec3(.60,.54,.34)
       +cool*vec3(.13,.21,.32)*(.64+.36*abs(q));
}
vec4 paint62(vec2 uv,float life,float t,float turn,float launch,float stop,float det){
 float x=uv.x,y=uv.y,w=eliteArc-x;
 float age=pow(life,.57);
 float neck=smoothstep(.15,.43,x);
 float melt=sin(w*9.5-t*2.06)+.37*cos(w*20.8+t*1.14);
 float crest=melt*.19+turn*.12;
 float pulse=sin(w*22.-t*3.1);
 float satin=.34+.30*pulse+.19*cos(w*9.7-1.6*t);
 float plate=g63((x-.46)/.33);
 float broad=(.22+.108*plate+.05*pulse)*(.5+.5*age)*(1.-.26*stop);
 float a=y-crest,b=y+crest*.72-.29*sin(w*9.5+2.55-t*2.06)-.109;
 float m=texture2D(eliteFoil,fract(vec2(w*1.73-t*.045,y*.31+.49)+vec2(.13,.07)*cos(w*2.9))).r;
 float fold=flip63(vec2(fract(w*4.4+.83),y*.48+.5),t*10.+w*1.9).r;
 float mottle=mix(satin,.64*m+.36*fold,.70);
 float skin=line63(a,broad);
 float sub=line63(b,broad*.61)*(.55+.45*smoothstep(-.83,.63,melt));
 float meniscus=line63(abs(a)-broad*.86,.019+.009*(1.-det))*(.45+.53*mottle);
 float tributary=line63(y-crest*.46-.56*cos(w*13.-t*.95),.038+.016*age)
    *smoothstep(.15,.78,sin(w*25.-t*1.95))*neck*age;
 // Bright grains follow the lensing surface and fall away with the film.
 float flakeId=floor(w*54.1),flick=rnd63(flakeId+7.13);
 float flakeX=fract(w*54.1)-(.22+.55*flick);
 float flakeY=y-crest-(flick-.5)*broad*3.4;
 float glint=g63(flakeX/.092)*g63(flakeY/(.036+.012*(1.-det)))*
     smoothstep(.49,.85,sin(t*(3.6+flick*2.7)+flick*39.));
 float wave=g63((x-.28-(1.-launch)*.33)/.10)*launch+
    g63((x-.25-(1.-stop)*.22)/.14)*stop*.86;
 float puddle=line63(a,broad*1.66+.036)*(1.-skin*.87);
 float deep=1.-exp(-(puddle*.62+sub*.31)*1.48);
 vec3 c=mix(vec3(.042,.013,.008),metal63(b/max(.03,broad*.77),w*12.2-t*1.83+2.2,mottle),sub*.81);
 c=mix(c,metal63(a/max(.04,broad),w*11.1-t*2.07,mottle),skin*(.86+.14*mottle));
 c=mix(c,vec3(1.,.79,.42),clamp(meniscus*.72+tributary*.75+wave*.18*skin,0.,.93));
 c+=vec3(.14,.059,.009)*wave*fold*skin;
 c=mix(c,vec3(1.43,1.08,.61),min(.86,glint));
 float alpha=(1.-exp(-(deep+skin*1.73+tributary*.42+meniscus*.31+glint*1.6)*1.32))*age;
 return vec4(c,alpha*(1.-smoothstep(.84,1.,abs(y))));
}
`;
// A spectral cloak rather than smoke: alternating inverted folds, a torn
// taper, separately shaded veil/crest and a cold shadow painted below.
const ghost = /* glsl */ `
vec4 paint62(vec2 uv,float life,float t,float turn,float launch,float stop,float det){
 float x=uv.x,y=uv.y,w=eliteArc-x;
 float age=pow(life,.62);
 float sheet=.29*sin(w*7.7-t*1.1)+.09*sin(w*17.+t*.55)+.13*turn;
 float sail=g63((x-.44)/.27);
 float bell=(.29+.40*sail+.056*sin(w*13.-t*2.1))*(.57+.43*age)*(1.-.21*stop);
 float q=(y-sheet)/max(bell,.11);
 float fold=.36*sin(w*19.1+t*1.83)+.18*cos(w*44.-t*1.26);
 float tatter=flip63(vec2(fract(w*2.95+.34),q*.43+.5),t*11.+w*5.).g;
 float veil=1.-smoothstep(.67,.99,abs(q-.079*fold)+.52*(1.-life)*(1.-tatter));
 float north=line63(q-.47-fold*.55-.13*tatter,.115+.061*(1.-det));
 float south=line63(q+.51+fold*.39,.054+.032*(1.-det));
 float rolled=line63(q-.17-.34*sin(w*9.6-t*2.3),.105)*(.3+.70*tatter);
 float forkLine=line63(y+sheet*.54+.52*sin(w*6.8-t*1.04+2.78),.075+.03*life);
 float fork=forkLine*pow(.5+.5*sin(w*13.8+t*1.5),1.75)*smoothstep(.17,.61,x);
 float torn=veil*(.60+.40*tatter)*smoothstep(.033,.25,life);
 float under=(1.-smoothstep(.78,1.31,abs(q+.05)))*(.36+.24*tatter);
 float seam=(north*.79+south*.59+rolled*.42)*veil;
 // The irregular crown is a ghost's crest: it hooks and splits without
 // placing anything shaped like a second player on the route.
 float curl=sin(w*9.8+t*1.46);
 float hook=line63(y-sheet-(.38+.23*curl),.073+.032*(1.-det))
  *g63((x-.30-.07*curl)/.17)*(.41+.59*tatter);
 float glow=clamp(seam+fork*.76+hook*.59,0.,.98);
 vec3 c=mix(vec3(.018,.012,.074),vec3(.201,.145,.54),torn);
 c=mix(c,vec3(.404,.526,.98),glow*.97);
 c=mix(c,vec3(.72,.92,1.13),clamp(glow*glow+launch*.16*torn,0.,.93));
 float a=(1.-exp(-(under*.49+torn*.93+glow*1.36+fork*.59)*1.32))*age;
 return vec4(c,a*(1.-smoothstep(.89,1.,abs(y))));
}
`;
// Depth is built in authored UV space. The near lip displaces the background
// via occlusion, the side wall darkens towards a counter-scrolling inner
// sky, and only the inside of a closed mouth gets the core/curl.
const rift = /* glsl */ `
vec4 paint62(vec2 uv,float life,float t,float turn,float launch,float stop,float det){
 float x=uv.x,y=uv.y,w=eliteArc-x;
 float id=floor(w*3.93+.37),key=rnd63(id*2.37);
 float bay=fract(w*3.93+.37)-(.42+.15*key);
 float mantle=g63(bay/(.23+.082*key));
 float saw=(wob63(w*34.8+1.6)-.5)*.24;
 float lean=(wob63(w*9.1+.4)-.5)*.62+saw*.21;
 float amplitude=pow(life,.62)*(1.-eliteStop*(.68+.26*key));
 float alive=smoothstep(.06,.68,life)*(1.-smoothstep(.79,1.,x));
 float pocket=(.1+.69*mantle)*amplitude;
 float v=y-lean-turn*.12;
 float edge=abs(v)-pocket-saw*(.24+.52*mantle);
 float mouth=1.-smoothstep(-.044,.034,edge);
 float outer=1.-smoothstep(.025,.20+.045*(1.-det),edge);
 float nearLip=line63(edge+.016,.041+.016*(1.-det));
 float beveled=(outer-mouth)*(.47+.53*wob63(w*53.+sign(v)*6.7));
 float altitude=clamp((abs(v)+.032)/max(.06,pocket),0.,1.);
 float well=mouth*(1.-smoothstep(.25,1.12,altitude));
 float flicker=.53+.47*sin(w*39.4-t*5.5+key*7.2);
 float neb=flip63(vec2(fract(w*3.7+t*.036),clamp(v/max(.26,pocket)*.36+.5,0.,1.)),t*9.+key*7.2).b;
 float ny=v/(.20+.48*pocket);
 float nx=bay*3.6;
 float swirl=sin(atan(ny,nx)*2.65-length(vec2(nx,ny))*4.3-t*3.9);
 float maw=(.28+.72*neb)*(.48+.52*swirl*swirl)*well*.93;
 float arc=line63(v+.20*sin(w*24.2+key*8.-t*4.1),.027+.009*(1.-det))*mouth*mantle;
 float farGlow=nearLip*(.43+.51*mantle)*(.66+.34*flicker);
 float streak=arc*arc*well*pow(flicker,1.75);
 float chip=line63(edge-.105-.063*sin(w*78.+key*5.2),.027)*mantle*alive;
 // Partial, oblique collar (never a full ring) around each lower bay.
 float collar=line63(length(vec2(nx+.12,ny*.90))-(.66+.11*sin(t*4.2+key*8.)),.069)
   *smoothstep(-.40,.26,ny)*mouth*mantle;
 float caving=clamp(nearLip*stop*.64*mantle+launch*.29*nearLip,0.,.84);
 vec3 stone=mix(vec3(.024,.012,.050),vec3(.112,.047,.18),beveled);
 vec3 rgb=mix(stone,vec3(.005,.002,.023),mouth);
 rgb=mix(rgb,vec3(.22,.063,.689),maw*.82);
 rgb=mix(rgb,vec3(.43,.11,.95),clamp(mouth*(1.-well)*neb*.58+farGlow*.79+chip*.41,0.,.92));
 rgb=mix(rgb,vec3(.36,.81,1.),clamp(streak*1.40+farGlow*flicker*.69+collar*.75+caving,0.,.92));
 float opacity=max(max(mouth*.92,beveled*.86),nearLip*.91+chip*.33)*alive;
 return vec4(rgb,min(.97,opacity)*(1.-smoothstep(.91,1.,abs(y))));
}
`;
export const eliteArt = {
    '04': { tint: [1, .62, .18], width: .237, age: 1.55, fragment: shared + gold },
    '05': { tint: [.60, .78, 1.], width: .238, age: 1.63, fragment: shared + ghost },
    '06': { tint: [.59, .41, 1.], width: .251, age: 1.61, fragment: shared + rift },
};
