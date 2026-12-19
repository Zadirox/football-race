import { AdditiveBlending, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import { intersects, point } from '../coords';
import { cityGlows, citySteam } from './station';
import { restoreIce } from './rinkClean';
import { makeSkaters } from './rinkPeople';
const bounds = [.658, .557, .951, .855];
const iceClip = [.754, .670, .893, .803];
const steamClip = [.766, .573, .882, .636];
// Calibrated against the art in 1400x700 design coordinates. The oval sits
// *inside* the rink fence. Selective restoration and articulated figures
// are separate so ice, glare, moving bodies and reflections stay registered.
const vertexShader = `
varying vec2 q;
void main(){
 q=vec2(uv.x*2.0-1.0,1.0-uv.y*2.0);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}`;
const fragmentShader = `
 varying vec2 q;
 uniform float t, close, reduced, uV6;
 uniform vec2 stretch;
 void main(){
  vec2 p=q*stretch;
  float r=length(p);
  float mask=1.0-smoothstep(.70,1.0,r);
  if(mask<.012)discard;
  float a=atan(p.y,p.x);
  float along=p.x+.26*p.y;
  float h0=exp(-pow((along-.66*sin(t*.43))/.17,2.0));
  float h1=exp(-pow((along-.61*sin(t*.35+2.35))/.28,2.0));
  float edge=exp(-pow((r-.78)/.10,2.0));
  float rinkSweep=pow(max(0.0,cos(a-t*.87)),11.0)*edge;
  float scratches=pow(.5+.5*cos(r*42.0+p.y*17.0+.12*sin(t*.46)),7.0)
     *(.5+.5*cos(along*19.0))*close;
  float quiet=1.0-reduced*.68;
  float intensity=mask*(.112*h0+.064*h1+.18*rinkSweep+.017*scratches)*quiet;
  vec3 ice=mix(vec3(.20,.52,.86),vec3(.62,.86,1.0),.32+.41*h0);
  if(uV6>.5){
    // Scored ice over blue resurfacing bands; all inside the original oval.
    vec2 g=vec2(p.x+.32*p.y,p.y-.15*p.x);
    float broad=.5+.5*cos(g.y*31.+.88*sin(g.x*9.));
    float lamp=exp(-pow(abs((g.x+.41)/.26),2.)-pow(abs((g.y+.56)/.17),2.));
    float crossing=abs(sin((g.y+.23*g.x*g.x+.08*g.x)*31.+1.2*sin(g.x*10.4)));
    float passing=abs(sin((g.x-.34*g.y*g.y)*23.+1.4*sin(g.y*12.1)));
    float fine=(1.-smoothstep(.028,.21,crossing))*(.21+.79*broad);
    fine+=.44*(1.-smoothstep(.05,.24,passing))*(.35+.65*sin(g.y*7.9)*sin(g.y*7.9));
    float pale=.47*h0+.24*h1+.29*broad;
    ice=mix(vec3(.09,.27,.39),vec3(.35,.68,.78),pale);
    ice=mix(ice,vec3(.99,.57,.22),lamp*.66);
    intensity=mask*(.028+.045*broad+.047*lamp+.044*fine*close+.056*quiet*(.51*h0+.49*h1)+.047*quiet*rinkSweep);
  }
  gl_FragColor=vec4(ice,intensity);
  #include <colorspace_fragment>
 }`;
export const market = ({ group, map, detailMaps }) => {
    const skaterGroup = new Group();
    group.add(skaterGroup);
    const restoration = restoreIce(skaterGroup, map, detailMaps?.market);
    const people = makeSkaters(skaterGroup);
    const windows = cityGlows(group, [
        { x: 1170, y: 487, radius: 12, ink: '#ffb56a', weight: .43 },
        { x: 1195, y: 485, radius: 11, ink: '#ffc879', weight: .41 },
        { x: 1232, y: 496, radius: 11, ink: '#ffb766', weight: .45 },
        { x: 1267, y: 485, radius: 11, ink: '#ffd18a', weight: .34 },
        { x: 1343, y: 469, radius: 11, ink: '#ffc56f', weight: .46 },
        { x: 1392, y: 484, radius: 11, ink: '#ffbe66', weight: .52 },
        { x: 1411, y: 518, radius: 12, ink: '#ffbb65', weight: .42 },
        { x: 1472, y: 514, radius: 13, ink: '#f8b86e', weight: .46 },
        { x: 1285, y: 534, radius: 9, ink: '#ffce7e', weight: .46 },
        { x: 1363, y: 540, radius: 8, ink: '#ffca77', weight: .40 },
        { x: 1423, y: 569, radius: 9, ink: '#ffd48a', weight: .41 },
    ]);
    const steam = citySteam(group, [
        { x: 1244, y: 493, dx: 5, dy: -16, span: 12, opacity: .32 },
        { x: 1377, y: 505, dx: 6, dy: -13, span: 11, opacity: .28 },
    ], 17, 301);
    const gel = new PlaneGeometry(208 / 70, 64 / 70).rotateX(-Math.PI / 2);
    const coat = new ShaderMaterial({ vertexShader, fragmentShader, name: 'Chapter 02 • ice caustics',
        uniforms: { t: { value: 0 }, close: { value: 0 }, reduced: { value: 0 }, uV6: { value: 0 }, stretch: { value: new Vector2(1, 1) } },
        transparent: true, blending: AdditiveBlending, depthTest: true, depthWrite: false, toneMapped: false });
    const sheen = new Mesh(gel, coat);
    sheen.name = 'Каток: прохладные блики на льду';
    sheen.renderOrder = 7;
    sheen.visible = false;
    sheen.position.copy(point(1176 / 1400, 516 / 700, .058));
    sheen.rotation.y = .126;
    group.add(sheen);
    return { id: 'market', bounds, demand: 17, update(f) {
            windows.update(f);
            sheen.visible = intersects(f.viewport, iceClip);
            skaterGroup.visible = sheen.visible && Boolean(map);
            if (skaterGroup.visible) {
                restoration.update(f);
                people.update(f);
            }
            coat.uniforms.uV6.value = f.creativeEnvironment ? 1 : 0;
            coat.uniforms.t.value = f.creativeEnvironment && f.reduced ? 0 : f.time;
            coat.uniforms.close.value = f.closeDetail ?? 0;
            coat.uniforms.reduced.value = f.reduced ? 1 : 0;
            return steam.update(f, steamClip);
        }, dispose() { steam.dispose(); windows.dispose(); people.dispose(); restoration.dispose(); group.remove(sheen, skaterGroup); coat.dispose(); gel.dispose(); } };
};
