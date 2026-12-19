import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, Vector4, } from 'three';
/**
 * Isolated artwork masks on the 1600×800 registration grid. Each is a small
 * shaped island, not a crop covering the whole rink. x/y/rx/ry cover a painted
 * figure, its contact shadow and the darkest portion of its reflection.
 * Donors are adjacent clean ice. Three nearby offsets preserve local grain.
 */
const patches = [
    // x,y, outer radii, donor dx/dy, core body top, core body bottom
    [1269.5, 571.0, 7.2, 15.8, 12.0, 1.3, 559.8, 576.2],
    [1267.7, 590.2, 8.2, 16.3, -13.4, -1.7, 579.3, 595.7],
    [1303.2, 557.2, 7.3, 12.4, -10.3, 2.0, 550.0, 563.8],
    [1311.5, 586.2, 11.3, 21.5, -13.7, 2.1, 572.2, 591.6],
    [1326.3, 574.5, 8.1, 16.2, -4.5, -11.7, 564.3, 578.7],
    [1337.8, 584.2, 9.3, 17.4, 11.3, -1.4, 572.0, 591.0],
    [1360.5, 572.8, 9.2, 26.8, -13.0, -2.0, 554.5, 581.8],
    [1391.6, 577.5, 10.3, 23.1, 12.0, 0.3, 565.0, 587.1],
    [1305.9, 614.0, 10.1, 16.2, 12.9, -2.7, 601.3, 622.0],
    [1355.8, 608.2, 9.1, 14.7, -11.4, -2.2, 598.9, 616.4],
];
/** Original-image pixel rectangle, same numbers times four in the HD master. */
export const rinkCrop = [1333, 600, 1578, 706];
const VS = `
 attribute vec2 paint;
 attribute vec4 bounds;
 attribute vec4 patchData;
 varying vec2 p;
 varying vec4 b,d;
 void main(){
  p=paint;b=bounds;d=patchData;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
 }
`;
const FS = `
 uniform sampler2D lowMap,closeMap;
 uniform vec4 hdBounds;
 uniform float ready,uContinuous;
 varying vec2 p;varying vec4 b,d;
 vec3 ice(vec2 px) {
  vec2 low=vec2(px.x/1600.,1.-px.y/800.);
  return texture2D(lowMap,low).rgb;
 }
 void main(){
  if(uContinuous>.5){
   vec2 registered=(p-hdBounds.xy)/hdBounds.zw;
   vec2 edge=min(registered,1.-registered);
   float cover=smoothstep(.002,.026,edge.x)*smoothstep(.002,.054,edge.y);
   if(cover<.003)discard;
   vec3 clean=texture2D(closeMap,vec2(registered.x,1.-registered.y)).rgb;
   gl_FragColor=vec4(clean,cover);
   #include <colorspace_fragment>
   return;
  }
  float x=(p.x-b.x)/b.z, y=(p.y-b.y)/b.w;
  float r=length(vec2(x,y));
  if(r>=1.)discard;
  vec2 hi=(p-hdBounds.xy)/hdBounds.zw;
  if(ready>.5&&all(greaterThan(hi,vec2(.004)))&&all(lessThan(hi,vec2(.996)))){
   vec3 clean=texture2D(closeMap,vec2(hi.x,1.-hi.y)).rgb;
   gl_FragColor=vec4(clean,1.-smoothstep(.88,1.,r));
  } else {
  float bodyMask=smoothstep(d.z-3.1,d.z+.9,p.y)*(1.-smoothstep(d.w-1.,d.w+8.,p.y));
  // Tight solid center; only the outer edge is translucent. Reconstruct the
  // local ice gradient rather than cloning any full neighboring object.
  float a=max(1.-smoothstep(.59,1.,r),bodyMask*(1.-smoothstep(.68,.92,r)));
  float yl=p.y;
  vec2 left=vec2(b.x-(b.z+1.1),yl);
  vec2 right=vec2(b.x+(b.z+1.1),yl);
  vec3 L=ice(left)*.68+.17*ice(left+vec2(-1.7,-1.2))+.15*ice(left+vec2(-1.7,1.2));
  vec3 R=ice(right)*.68+.17*ice(right+vec2(1.7,-1.2))+.15*ice(right+vec2(1.7,1.2));
  // At opposite edges there may be a neighboring coat, tree, or shadow.
  // Blend toward the lit ice reference in that case, never import the shape.
  float dL=max(max(L.r,L.g),L.b);
  float dR=max(max(R.r,R.g),R.b);
  if(dL<dR*.56)L=mix(R,L,.25);
  if(dR<dL*.56)R=mix(L,R,.25);
  vec3 c=mix(L,R,clamp(x*.48+.5,0.,1.));
  vec2 donor=vec2(1241.,585.)+(p-b.xy)*vec2(.34,.32)+d.xy*.017;
  vec3 grain=ice(donor)-.25*(ice(donor+vec2(2.0,0.))+ice(donor-vec2(2.0,0.))+ice(donor+vec2(0.,2.0))+ice(donor-vec2(0.,2.0)));
  c=max(vec3(.015),c+clamp(grain,vec3(-.055),vec3(.055))*(.50+.32*bodyMask));
  gl_FragColor=vec4(c,a);
  }
  #include <colorspace_fragment>
 }
`;
export function restoreIce(group, map, hd) {
    if (!map)
        return { update(_f) { return false; }, dispose() { } };
    const g = new BufferGeometry(), verts = [], paint = [], b = [], d = [];
    for (const patch of patches) {
        const [x, y, rx, ry, dx, dy, top, bottom] = patch;
        for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [-1, 1], [1, 1], [1, -1]]) {
            const X = x + rx * u, Y = y + ry * v;
            verts.push(X / 80 - 10, .019, Y / 80 - 5);
            paint.push(X, Y);
            b.push(x, y, rx, ry);
            d.push(dx, dy, top, bottom);
        }
    }
    // At close, the registered crop already contains the cleanup. Composite it once
    // rather than exposing ten color-discontinuous individually clipped islands.
    const islandCount = verts.length / 3;
    const [x0, y0, x1, y1] = rinkCrop;
    for (const [x, y] of [[x0, y0], [x0, y1], [x1, y0], [x0, y1], [x1, y1], [x1, y0]]) {
        const px = x / 1774 * 1600, py = y / 887 * 800;
        verts.push(px / 80 - 10, .019, py / 80 - 5);
        paint.push(px, py);
        b.push(0, 0, 1, 1);
        d.push(0, 0, 0, 0);
    }
    g.setDrawRange(0, islandCount);
    g.setAttribute('position', new BufferAttribute(new Float32Array(verts), 3));
    g.setAttribute('paint', new BufferAttribute(new Float32Array(paint), 2));
    g.setAttribute('bounds', new BufferAttribute(new Float32Array(b), 4));
    g.setAttribute('patchData', new BufferAttribute(new Float32Array(d), 4));
    const box = new Vector4(rinkCrop[0] / 1774 * 1600, rinkCrop[1] / 887 * 800, (rinkCrop[2] - rinkCrop[0]) / 1774 * 1600, (rinkCrop[3] - rinkCrop[1]) / 887 * 800);
    const mat = new ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true,
        depthTest: true, depthWrite: false, toneMapped: false, name: 'Chapter 02 • selective ice reconstruction',
        uniforms: { lowMap: { value: map }, closeMap: { value: hd ?? map }, hdBounds: { value: box }, ready: { value: 0 }, uContinuous: { value: 0 } },
    });
    const overlay = new Mesh(g, mat);
    overlay.name = 'Rink clean ice islands (individual baked-skater masks)';
    overlay.renderOrder = 3;
    overlay.frustumCulled = false;
    group.add(overlay);
    return {
        update(f) {
            const ready = !!hd && (f.closeDetail ?? 0) > .13;
            const continuous = ready && !!f.creativeEnvironment;
            mat.uniforms.ready.value = ready ? 1 : 0;
            mat.uniforms.uContinuous.value = continuous ? 1 : 0;
            g.setDrawRange(continuous ? islandCount : 0, continuous ? 6 : islandCount);
            return true;
        },
        dispose() {
            group.remove(overlay);
            mat.dispose();
            g.dispose();
            // Map textures are borrowed and stay owned by the map/crop loader.
        },
    };
}
