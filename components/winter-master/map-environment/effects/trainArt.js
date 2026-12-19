import { BufferAttribute, DataTexture, LinearFilter, Mesh, PlaneGeometry, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector2, Vector4, } from 'three';
/** Screen-paint registration coordinates on the 1600×800 proportional canvas.
 *  Hand-traced locomotive + coaches, original source texels from ctx.map.
 *  The independent cleanup layer removes the original silhouette and its old plume.
 */
const contour = [
    [474, 181], [477, 173], [481, 171], [482, 164], [487, 161], [490, 164], [490, 170], [495, 169],
    [499, 165], [514, 163], [520, 160], [530, 158], [535, 159], [537, 154], [551, 149], [572, 145],
    [597, 140], [602, 143], [609, 139], [634, 134], [659, 129], [664, 134], [667, 143], [665, 150],
    [634, 158], [612, 162], [606, 162], [597, 165], [575, 169], [551, 175], [535, 179], [505, 184],
    [484, 187], [475, 185],
];
const plume = [
    [487, 151, 11.1, 18], [495, 138, 16.3, 20.4], [510, 125, 21.5, 22.5], [525, 112, 27, 25],
    [547, 102, 29.8, 25.1], [566, 95, 31, 20.8], [575, 89, 22, 14.5],
];
const X = 461, Y = 65, W = 220, H = 132;
const ease = (v) => { const a = Math.max(0, Math.min(1, v)); return a * a * (3 - 2 * a); };
/** Intentional local shunt: no extrapolation onto platforms, buildings, or game route. */
export function trainOffset(time) {
    const s = ((Math.max(0, time) + 3.6) % 23.0);
    return s < 8.5 ? 35 * ease(s / 8.5) : s < 11.1 ? 35 : s < 19.7 ? 35 * (1 - ease((s - 11.1) / 8.6)) : 0;
}
function signed(x, y) {
    let nearest = 1e9, inShape = false;
    for (let i = 0, j = contour.length - 1; i < contour.length; j = i++) {
        const a = contour[j], b = contour[i], dx = b[0] - a[0], dy = b[1] - a[1];
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
        const u = x - a[0] - dx * t, v = y - a[1] - dy * t;
        nearest = Math.min(nearest, u * u + v * v);
        if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])
            inShape = !inShape;
    }
    return Math.sqrt(nearest) * (inShape ? 1 : -1);
}
function ellipse(x, y, cx, cy, rx, ry) {
    return Math.hypot((x - cx) / rx, (y - cy) / ry);
}
function matte() {
    const S = 2, values = new Uint8Array(W * S * H * S * 4);
    for (let row = 0; row < H * S; row++)
        for (let col = 0; col < W * S; col++) {
            const x = X + (col + .5) / S, y = Y + (row + .5) / S, i = (row * W * S + col) * 4;
            const d = signed(x, y);
            let cloud = 0;
            for (const [cx, cy, rx, ry] of plume) {
                const q = ellipse(x, y, cx, cy, rx, ry);
                cloud = Math.max(cloud, 1 - ease((q - .65) / .49));
            }
            // Existing platforms and roof are stationary. The train moves behind
            // the warm pole head/shaft instead of carrying the pole with the sprite.
            const lamp = Math.max(1 - ease((ellipse(x, y, 565.8, 161.5, 2.4, 3.8) - .63) / .52), (1 - ease((Math.abs(x - (566.4 - (y - 168) * .027)) - .5) / 1.07)) * ease((y - 159.7) / 2.6) * (1 - ease((y - 180) / 2.6)));
            values[i] = Math.round(255 * ease((d + .55) / 1.20) * (1 - lamp * .95));
            values[i + 1] = Math.round(255 * ease((d + 2.35) / 2.25) * (1 - lamp));
            values[i + 2] = Math.round(255 * cloud);
            values[i + 3] = 255;
        }
    const tex = new DataTexture(values, W * S, H * S, RGBAFormat, UnsignedByteType);
    tex.name = 'Train silhouette and registered cleanup masks';
    tex.minFilter = tex.magFilter = LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
}
const vertex = `
 attribute vec2 paint;
 varying vec2 vPaint;
 void main(){vPaint=paint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const shared = `
 uniform sampler2D uMap,uMatte,uDetail;
 uniform vec4 detailRect;
 uniform float detailReady;
 uniform vec2 shift;
 uniform float uTime,uV6;
 varying vec2 vPaint;
 vec4 maskAt(vec2 q){
  vec2 s=(q-vec2(${X}.,${Y}.))/vec2(${W}.,${H}.);
  return texture2D(uMatte,s);
 }
 vec3 rgb(vec2 p){
  vec2 full=p/vec2(1600.,800.);
  vec2 small=(full-detailRect.xy)/detailRect.zw;
  if(detailReady>.5&&all(greaterThanEqual(small,vec2(.004)))&&all(lessThanEqual(small,vec2(.996)))){
   return texture2D(uDetail,vec2(small.x,1.-small.y)).rgb;
  }
  return texture2D(uMap,vec2(full.x,1.-full.y)).rgb;
 }
`;
const cleanup = `${shared}
 void main(){
  vec4 a=maskAt(vPaint);
  float k=1.-(1.-a.g)*(1.-a.b);
  if(k<.004)discard;
  float x=vPaint.x,y=vPaint.y;
  // Twin painted track height/slope is carried into the vacant rails.
  // Patches sample original texture windows, not a reskinned full map.
  float xTrack=589.+.335*(x-474.);
  float yTrack=y-.190*(xTrack-x)-19.2;
  vec3 rail=rgb(vec2(xTrack,yTrack));
  // An oblique stenciled donor band avoids carrying the baked plume.
  // Longitudinal sampling tracks the rail slope, preserving its grain.
  float xSteam=x+101.2;
  float ySteam=y-.185*(xSteam-x)+1.2;
  vec3 trackDonor=rgb(vec2(xSteam,ySteam));
  // The upper public road follows a different projected grade from the
  // rail yard. Its donor patch uses the road grade, not the rail slope.
  vec3 roadDonor=rgb(vec2(xSteam+3.1,y+10.5));
  roadDonor=mix(roadDonor,rgb(vec2(xSteam+17.1,y+12.1)),.25);
  vec3 cloudGone=mix(roadDonor,trackDonor,smoothstep(121.0,142.5,y+.183*(x-486.)));

  vec3 base=mix(cloudGone,rail,smoothstep(.02,.84,a.g));
  gl_FragColor=vec4(base,k);
  #include <colorspace_fragment>
 }`;
const train = `${shared}
 float egg(vec2 p,vec2 center,vec2 axes){
  vec2 q=(p-center)/axes;return exp(-dot(q,q)*3.1);
 }
 void main(){
  vec4 m=maskAt(vPaint);
  if(m.r<.004)discard;
  vec2 dest=vPaint+shift;
  // Recorded foreground platform post (not part of train art); a small
  // depth matte reveals it in front of each coach wherever the two cross.
  float pole=egg(dest,vec2(566.,168.),vec2(1.7,11.0));
  float fringe=egg(dest,vec2(686.,144.),vec2(3.0,12.));
  float head=egg(dest,vec2(565.8,161.9),vec2(2.6,4.));
  vec3 col=rgb(vPaint);
  float lit=0.;
  // Window row in the two coaches. Hot details stay inside the cutout.
  float y=vPaint.y+.184*(vPaint.x-486.);
  lit=exp(-pow((y-173.3)/2.85,2.))*smoothstep(537.,547.,vPaint.x)*(1.-smoothstep(657.,663.,vPaint.x));
  float warm=clamp((col.r-col.b)*2.1,0.,1.)*clamp((col.g-.17)*1.15,0.,1.);
  col+=vec3(.31,.142,.037)*lit*warm*(.34+.16*sin(uTime*1.14+vPaint.x*.071));
  if(uV6>.5){
   float sash=.44+.56*smoothstep(.15,.83,abs(sin(vPaint.x*.29)));
   float rail=exp(-pow(abs((y-176.1)/.94),2.))*smoothstep(508.,545.,vPaint.x);
   float steel=exp(-pow(abs((y-166.14)/1.51),2.))*smoothstep(516.,543.,vPaint.x);
   float below=smoothstep(175.2,182.0,y);
   col=col*(1.-below*.19)+vec3(.11,.055,.012)*rail+vec3(.032,.077,.088)*steel;
   col+=vec3(.22,.112,.031)*lit*sash*(.27+.73*warm);
  }
  gl_FragColor=vec4(col,m.r*(1.-max(max(pole,head),fringe)*.94));
  #include <colorspace_fragment>
 }`;
function patch(group, frag, tex, mask, hd, name, level, renderOrder) {
    const geo = new PlaneGeometry(W / 80, H / 80).rotateX(-Math.PI / 2);
    const p = geo.getAttribute('position'), pts = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
        pts[i * 2] = X + W / 2 + p.getX(i) * 80;
        pts[i * 2 + 1] = Y + H / 2 + p.getZ(i) * 80;
    }
    geo.setAttribute('paint', new BufferAttribute(pts, 2));
    const mat = new ShaderMaterial({ vertexShader: vertex, fragmentShader: frag, transparent: true,
        depthTest: true, depthWrite: false, toneMapped: false, name,
        uniforms: { uMap: { value: tex }, uMatte: { value: mask }, uDetail: { value: hd ?? tex }, detailReady: { value: hd ? 1 : 0 }, detailRect: { value: new Vector4(495 / 1774, 50 / 887, (893 - 495) / 1774, (240 - 50) / 887) }, shift: { value: new Vector2() }, uTime: { value: 0 }, uV6: { value: 0 } },
    });
    const mesh = new Mesh(geo, mat);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    mesh.position.set((X + W / 2) / 80 - 10, level, (Y + H / 2) / 80 - 5);
    group.add(mesh);
    return { mesh, mat, dispose() { group.remove(mesh); geo.dispose(); mat.dispose(); } };
}
export function paintTrain(group, map, hd) {
    const mask = matte();
    const plate = patch(group, cleanup, map, mask, hd, 'Station local ice-track reconstruction', .024, 4);
    const rolling = patch(group, train, map, mask, hd, 'Cutout 01 locomotive + 02 coaches', .037, 6);
    const x0 = rolling.mesh.position.x, z0 = rolling.mesh.position.z;
    return {
        update(x, t, v6 = false) {
            const y = -.188 * x;
            rolling.mesh.position.x = x0 + x / 80;
            rolling.mesh.position.z = z0 + y / 80;
            rolling.mat.uniforms.shift.value.set(x, y);
            rolling.mat.uniforms.uTime.value = t;
            rolling.mat.uniforms.uV6.value = v6 ? 1 : 0;
        },
        dispose() {
            rolling.dispose();
            plate.dispose();
            mask.dispose();
        },
    };
}
