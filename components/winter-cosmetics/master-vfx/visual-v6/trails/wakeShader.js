export const wakeVert = /*glsl*/ `
 attribute vec4 aWake;
 attribute float aBend;
 varying vec4 vWake;
 varying float vBend;
 varying vec3 vWorld;
 void main(){
  vWake=aWake;vWorld=position;vBend=aBend;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
`;
export const wakeFrag = /*glsl*/ `
 uniform vec3 uInk,uBody,uTrim,uAccent,uToken,uDir;
 uniform float uTime,uKind,uDetail,uPhase,uLife,uReach,uRadius,uStrength,uHead,uStart,uMotion,uQuiet;
 varying vec4 vWake;
 varying float vBend;
 varying vec3 vWorld;
 const float TAU=6.28318530718;
 float h1(float f){return fract(sin(f*43.153+.271)*6215.127);}
 float edge(float x,float halfWidth,float blur){return 1.-smoothstep(halfWidth,halfWidth+blur,abs(x));}
 float stamp(vec2 st,vec2 span){vec2 s=abs(st)/span;return 1.-smoothstep(1.,1.22,s.x+s.y);}
 float band(vec2 st,vec2 span){vec2 s=abs(st)/span;return 1.-smoothstep(.88,1.12,max(s.x,s.y));}
 float lens(vec2 p,vec2 stretch){return 1.-smoothstep(.85,1.15,length(p/stretch));}
 float zig(float x){return abs(fract(x)*2.-1.)*2.-1.;}
 void main(){
  float x=vWake.x,ab=abs(x),arc=vWake.z;
  float clock=uTime*(1.-uQuiet*.94);
  float aa=clamp(fwidth(x)*.68,.016,.155);
  float aArc=clamp(fwidth(arc)*.65,.02,.43);
  vec2 rel=(vWorld.xz-uToken.xz)/uRadius;
  float clear=smoothstep(.93,1.35,length(rel));
  float guard=mix(smoothstep(-.05,.48,-dot(rel,uDir.xz)),1.,smoothstep(1.42,2.50,length(rel)));
  float phase=clock*uPhase;
  float age=clamp((uTime-vWake.y)/uLife,0.,1.);
  float fade=pow(1.-age,.79)*(1.-smoothstep(uReach*.65,uReach,arc));
  float ink=0., body=0., trim=0., glint=0., sheen=0.;
  float curve=vBend;
  if(vWake.w>.5){
   float y=vWake.y;
   float x2=ab-.10;
   // All six caps have a distinct outline; they stay behind the pawn.
   if(uKind<.5){ // two swept tips of a gust
    float f=abs(y-(.26-ab*1.03));
    ink=edge(f,.19,aa+.09)*(1.-smoothstep(.67,.98,ab));
    body=edge(f,.11,aa+.03);trim=edge(f,.042,aa+.024);
    body=max(body,stamp(vec2(x+.36,y+.20),vec2(.16,.29))*.57);
   }else if(uKind<1.5){ // molten lance
    ink=stamp(vec2(x,y+.13),vec2(.98,1.07));
    body=stamp(vec2(x,y+.045),vec2(.72,.93));
    trim=max(stamp(vec2(x-.035,y-.11),vec2(.39,.66)),stamp(vec2(x+.23,y+.16),vec2(.23,.36))*.78);
    glint=stamp(vec2(x+.23,y+.22),vec2(.16,.41));
   }else if(uKind<2.5){ // machined rear cross gate, cut corners
    ink=band(vec2(x,y),vec2(.89,.66))*(1.-stamp(vec2(ab-.91,abs(y)-.63),vec2(.33,.31)));
    body=band(vec2(x2,y-.085),vec2(.44,.55));
    trim=max(band(vec2(x,y-.22),vec2(.48,.13)),band(vec2(ab-.68,y+.12),vec2(.12,.45)));
    glint=band(vec2(x,y+.23),vec2(.30,.09));
   }else if(uKind<3.5){ // bullion spearhead, embossed diamond
    ink=stamp(vec2(x,y),vec2(.98,1.05));body=stamp(vec2(x,y),vec2(.77,.85));
    trim=max(stamp(vec2(x,y),vec2(.62,.67))-stamp(vec2(x,y),vec2(.36,.43)),stamp(vec2(x,y-.03),vec2(.24,.35)));
    glint=stamp(vec2(x+.41,y-.04),vec2(.15,.26));
   }else if(uKind<4.5){ // a soft, hollow spectre, not a second token
    float c=abs(length(vec2(x,y*.65)-vec2(.10,.18))-.61);
    ink=edge(c,.15,aa+.07)*smoothstep(-.39,.06,y);
    body=edge(c,.09,aa+.054)*smoothstep(-.31,.10,y);
    trim=edge(c,.032,aa+.050)*smoothstep(-.11,.36,y);
   }else{ // tilted split shard
    float fracture=x+.36*y-abs(y+.13)*.38;
    ink=edge(fracture,.42,aa+.17)*edge(y,.66,aa+.22);
    body=edge(fracture,.31,aa+.10)*edge(y,.63,aa+.20);
    trim=max(edge(fracture+.17,.072,aa),stamp(vec2(x-.32,y+.44),vec2(.23,.27))*.85)*edge(y,.52,aa+.24);
    glint=edge(fracture-.17,.057,aa)*edge(y,.52,aa+.24)*.74;
   }
   fade=uHead*.89;
  }else{
   float swirl=sin(arc*.86-phase*2.35);
   float trail=1.-smoothstep(.82,.99,ab);
   float slot=arc*(.54+.12*uDetail);
   float cell=floor(slot),local=fract(slot)-.5,pick=h1(cell+uKind*113.);
   if(uKind<.5){
    // Cerulean wedge, braided ice lanes and etched specks pulled downwind.
    float p=sin(arc*.79+phase*2.1),q=sin(arc*.59-phase*1.18);
    float lane1=x-.34-.12*p-.13*curve,lane2=x+.27+.16*q;
    float lobes=.68+.12*sin(arc*1.2+phase);
    ink=edge(x+.06*q,lobes,aa+.16)*(.79+.12*p);
    sheen=edge(x-.034*q,.62,aa+.20)*(.46+.22*p);
    body=max(edge(lane1,.19,aa+.08),edge(lane2,.22,aa+.095));
    trim=max(edge(lane1,.078,aa+.048)*(.79+.19*p),edge(lane2,.064,aa+.044)*(.81+.18*q));
    glint=uDetail*stamp(vec2(x-(pick-.50)*1.58,local+.12*sin(phase+pick*5.)),vec2(.10,.14))*smoothstep(.12,.45,pick);
   }else if(uKind<1.5){
    // Alternating flame tongues and the cooled dark edge. No smeared full strip.
    float wobble=sin(arc*.67+phase*7.3);
    float heat=.52+.48*pow(1.-age,.64);
    float tongue=.58+.23*wobble+.12*sin(arc*1.64-phase*5.);
    float c=x+.18*wobble*heat;
    ink=edge(c,.80-.08*age,aa+.13)*(.92+.08*wobble);
    sheen=edge(c,.61+.12*wobble,aa+.13)*(.69+.19*wobble)*heat;
    body=max(edge(c,tongue,aa+.17),edge(x+.55-.14*wobble,.10,aa+.08)*(.53+.44*wobble))*heat;
    trim=edge(c,tongue*(.61+.13*(1.-uDetail))+.05,aa+.067)*(.85+.15*wobble)*(.91+.09*heat);
    glint=uDetail*stamp(vec2(x-(pick-.50)*1.52,local),vec2(.102,.25))*(.50+.50*sin(phase*6.+pick*TAU));
   }else if(uKind<2.5){
    // Non-scalloped hard side rails, center remains hollow. A bend marker
    // rises at real change in direction rather than moving the trail vertices.
    float rail=abs(ab-.59);
    float gates=abs(fract(arc*.31-.62*phase)-.5);
    float scan=edge(gates,.11,aArc*.31+.045);
    float elbow=smoothstep(.12,.58,abs(curve));
    ink=max(edge(rail,.19,aa+.085),edge(x,.67,aa)*(.32*scan+.34*elbow));
    body=max(edge(rail,.136,aa+.038),edge(x,.61,aa)*scan*.67);
    sheen=edge(rail,.22,aa+.12)*.48+edge(x,.62,aa+.15)*(.18+.21*scan);
    trim=max(edge(rail,.076,aa*.74)*(.78+.18*scan),edge(x,.53,aa)*scan*(.53+.35*elbow));
    glint=uDetail*band(vec2(rail,local),vec2(.15,.13))*.56+elbow*edge(x,.42,aa)*.30;
   }else if(uKind<3.5){
    // Double braid like twisted fabric under a gold thread; the brighter
    // band trades front/back at each crossing rather than uniform gloss.
    float braid=sin(arc*.63-phase*1.8);
    float ribbon=x-.51*braid,other=x+.51*braid;
    float w=sin(arc*.63-phase*1.8+.78);
    ink=max(edge(ribbon,.22,aa+.09),edge(other,.22,aa+.09))*.97;
    sheen=max(edge(ribbon,.29,aa+.12)*(.47+.17*w),edge(other,.29,aa+.12)*(.47-.17*w));
    body=max(edge(ribbon,.125,aa+.062)*(.88+.12*w),edge(other,.13,aa+.055)*(.87-.13*w));
    trim=max(edge(ribbon,.071,aa+.051)*(.68+.28*w),edge(other,.070,aa+.043)*(.67-.27*w));
    float cl=local+sin(phase+pick*.9)*.055;
    glint=uDetail*stamp(vec2(x-pick*.7+.34,cl),vec2(.12,.15))*.76;
   }else if(uKind<4.5){
    // Gapped, hollow spectral saillets; the thin continuation avoids
    // perceiving them as extra player pieces.
    float ph=fract(arc*.244-phase*.145), p=ph-.47;
    float sway=(pick-.5)*.24;
    // Open curved sails, never closed disks or phantom pawn silhouettes.
    float fold=abs(1.34*p+.44*x*x+.29*x+sway);
    float innerFold=abs(1.43*p+.56*x*x+.19*x+sway+.18);
    float wing=edge(x-.095*swirl,.82,aa+.12)*smoothstep(-.18,.21,p+.23);
    // Cold dark selvage and soft white on each open sail; the transparent
    // trough remains legible over lamps rather than becoming an opaque blob.
    ink=max(edge(fold,.24,aa+.09)*wing*.92,edge(x,.58,aa+.31)*.46);
    body=max(edge(fold,.16,aa+.081)*wing,edge(x-.09*swirl,.38,aa+.22)*.43);
    trim=max(edge(fold,.076,aa+.046)*wing*.97,edge(innerFold,.058,aa+.048)*wing*.71);
    sheen=edge(x-.09*swirl,.70,aa+.19)*.54+edge(fold,.21,aa+.071)*wing*.29;
    glint=uDetail*lens(vec2(x-(pick-.5)*1.18,local),vec2(.12,.11))*.59;
   }else{
    // Irregular angular slit with asymmetric branch propagation.
    // The ink cavity closes toward its back; no framebuffer/refraction.
    float fracture=.34*zig(arc*.24-phase*.11)+.13*zig(arc*.49+1.6)+curve*.17;
    float q=x-fracture;
    float latch=1.-smoothstep(.45,1.,age);
    float fork=abs(x-fracture-sign(sin(arc*.77))*(.25+.29*zig(arc*.30)));
    float tear=abs(q)-(.10+.11*latch);
    ink=max(edge(q,.51,aa+.18),edge(fork,.17,aa+.08)*.71);
    sheen=max(edge(tear,.19,aa+.13)*.63,edge(fork,.22,aa+.10)*.22);
    body=max(edge(tear,.099,aa+.07),edge(fork,.08,aa+.045)*.68)*(.67+.33*latch);
    trim=max(edge(tear,.063,aa+.028)*(.69+.30*latch),edge(fork,.047,aa*.96)*(.48+.37*latch));
    glint=uDetail*stamp(vec2(x-fracture-(pick-.5)*.98,local),vec2(.095,.17))*.70;
   }
   ink*=trail;body*=trail;trim*=trail;glint*=trail;sheen*=trail;
   fade*=smoothstep(.83,1.68,arc);
  }
  float choice=max(max(body,trim*.94),sheen*.80);
  float alpha=max(ink*.88,max(body*.92,trim*.998));
  alpha=max(alpha,sheen*.79);
  alpha=max(alpha,glint*.60);
  alpha*=uStrength*clear*mix(1.,guard,uMotion)*fade;
  // Start gives a local short accent, not an expanding field around the piece.
  alpha*=1.+uStart*.08;
  if(alpha<.006)discard;
  vec3 tone=mix(uInk,uBody,clamp(choice,0.,1.));
  tone=mix(tone,uAccent,clamp(glint*.78+body*.12,0.,.85));
  tone=mix(tone,uTrim,clamp(trim*.88+glint*.28,0.,.92));
  gl_FragColor=vec4(tone,clamp(alpha,0.,.88));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }
`;
