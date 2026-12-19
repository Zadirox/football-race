import {useMemo} from 'react'
import {useFrame} from '@react-three/fiber'
import type {ChristmasThiefSession} from '../../christmas-thief/reveal/session'
import {CHRISTMAS_THIEF_TIMES as beat} from '../../christmas-thief/reveal/session'
const vert=`varying vec2 panel;void main(){panel=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const floor=`
uniform float clock,reduced;varying vec2 panel;
float plot(float x,float edge,float w){float d=abs(x-edge);float aa=max(w*.65,min(.028,fwidth(x)*.68));return clamp(w/(w+aa*.65),.14,1.)*(1.-smoothstep(max(.0,w-aa*.4),w+aa,d));}
void main(){
 vec2 d=panel*1.405;float r=length(d);if(r>1.393)discard;
 float a=atan(d.y,d.x),ta=6.28318530718;
 vec2 p=vec2(cos(a),sin(a));
 float sector=mod(a+ta/16.+ta,ta/8.)-ta/16.;
 vec2 leaf=vec2((r-1.10)*cos(sector),sector*1.16);
 float q=length(vec2((leaf.x-.026)/.155,leaf.y/.116));
 float leaf2=length(vec2((leaf.x+.034)/.155,leaf.y/.116));
 float grove=plot(q,1.,.017)*smoothstep(.0,.12,abs(leaf.y))+
  plot(leaf2,1.,.017)*smoothstep(.0,.13,abs(leaf.y))+
  plot(leaf.y,.0,.004)*smoothstep(-.123,-.1,leaf.x)*(1.-smoothstep(.09,.138,leaf.x));
 float ring=plot(r,1.365,.0024)+plot(r,1.323,.0024)+plot(r,1.066,.0031);
 float stamps=plot(abs(sector),.0,.008)*smoothstep(1.295,1.31,r)*(1.-smoothstep(1.347,1.37,r));
 float filigree=plot(r,.45+.17*cos(a*8.)+.033*cos(a*24.),.0035)+plot(r,.69+.019*cos(a*16.),.0024);
 float pulse=smoothstep(4.,8.,clock)*(1.-smoothstep(10.3,12.5,clock));
 float dPulse=smoothstep(.35,1.05,r)*(.56+.44*cos(a*2.-clock*(1.-reduced)*.9))*pulse;
 float crack=smoothstep(10.04,10.38,clock)*(1.-smoothstep(10.38,11.44,clock));
 float shimmer=sin(a*16.+r*13.)*.5+.5;
 float laminate=.018*sin(d.x*137.+sin(d.y*50.)*.46)+.013*sin(d.y*211.);
 float light=.48+.34*dot(p,vec2(.52,.65))+.15*dot(d,vec2(.06,-.3));
 vec3 base=mix(vec3(.023,.055,.057),vec3(.039,.145,.12),light+laminate);
 vec3 bronze=mix(vec3(.38,.244,.09),vec3(.90,.73,.47),light*.83);
 float etched=min(1.,ring*.70+stamps*.78+grove*.68+filigree*.46);
 vec3 c=mix(base,bronze,etched)+vec3(.042,.22,.141)*dPulse*(.54+.46*shimmer)+vec3(.25,.37,.09)*crack*(.3+.7*etched);
 gl_FragColor=vec4(c,1.);
}`
const back=`
uniform float clock,reduced;varying vec2 panel;
float plot(float x,float e,float w){return 1.-smoothstep(w,w*2.,abs(x-e));}
void main(){
 vec2 p=panel*vec2(1.72,1.06);
 float r=length(p*vec2(.95,1.08));
 float a=atan(p.y,p.x);
 float charge=smoothstep(5.4,9.7,clock),release=smoothstep(10.,10.4,clock)*(1.-smoothstep(10.4,12.4,clock));
 float curtain=exp(-p.x*p.x*.8836-p.y*p.y*.8649);
 float rays=pow(.5+.5*cos(p.x*11.+sin(p.y*4.11+clock*.18*(1.-reduced))*.76),6.)*curtain;
 float edge=pow(.5+.5*cos((r-.19)*68.),17.)*smoothstep(.41,.70,r)*(1.-smoothstep(.87,1.26,r));
 float arch=plot(r,.88+.065*cos(a*8.),.003)*smoothstep(-.72,.47,p.y);
 vec3 c=vec3(.017,.041,.063)+vec3(.017,.132,.107)*curtain+vec3(.015,.083,.061)*rays*(charge*.55+.33);
 c+=vec3(.091,.059,.022)*(arch*.85+edge*.24)*curtain;
 c+=vec3(.039,.15,.084)*release*curtain;
 gl_FragColor=vec4(c,.87);
}`
export function PrizeEngraving({session,reduced}:{session:ChristmasThiefSession;reduced:boolean}){
 const u=useMemo(()=>({clock:{value:0},reduced:{value:0}}),[])
 useFrame(()=>{u.clock.value=Math.min(session.read(),beat.final);u.reduced.value=Number(reduced)})
 return <>
  <mesh position={[0,-.013,0]} rotation-x={-Math.PI/2} renderOrder={2}>
   <planeGeometry args={[2.81,2.81]}/>
   <shaderMaterial vertexShader={vert} fragmentShader={floor} uniforms={u} toneMapped={false}/>
  </mesh>
  <mesh position={[0,1.68,-3.18]} renderOrder={-3}>
   <planeGeometry args={[15,9]}/>
   <shaderMaterial vertexShader={vert} fragmentShader={back} uniforms={u} toneMapped={false} transparent depthWrite={false}/>
  </mesh>
 </>
}
