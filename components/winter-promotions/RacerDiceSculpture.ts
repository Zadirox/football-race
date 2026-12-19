import type { DiceTier } from '@/lib/game/dice';

type V = [number, number, number];
type Face = { nodes: number[]; tone: number; mark?: number };
type Shape = { points: V[]; faces: Face[] };

function box(): Shape {
  const B = .77;
  const cut = .58;
  const points: V[] = [];
  const faces: Face[] = [];
  const maps: number[][] = [];
  for (let axis = 0; axis < 3; axis++) for (const sign of [-1,1]) {
    const ids: number[] = [];
    for (const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]] as const) {
      const v: V = [0,0,0];
      v[axis] = B * sign;
      v[(axis+1)%3] = a * cut;
      v[(axis+2)%3] = b * cut;
      ids.push(points.push(v)-1);
    }
    maps.push(ids);
    faces.push({ nodes:ids, tone: 1, mark:[1,6,2,5,3,4][maps.length-1] });
  }
  for (let a = 0; a < 3; a++) for (let b = a+1; b < 3; b++) for (const s of [-1,1]) for (const t of [-1,1]) {
    const c = 3-a-b;
    const an = maps[a*2 + Number(s>0)]!.filter(k => Math.sign(points[k]![b]!) === t).sort((x,y)=>points[x]![c]!-points[y]![c]!);
    const bn = maps[b*2 + Number(t>0)]!.filter(k => Math.sign(points[k]![a]!) === s).sort((x,y)=>points[y]![c]!-points[x]![c]!);
    faces.push({nodes:[...an,...bn],tone:1.12});
  }
  for (const x of [-1,1]) for (const y of [-1,1]) for (const z of [-1,1]) {
    faces.push({nodes:points.map((v,i)=>Math.sign(v[0])===x&&Math.sign(v[1])===y&&Math.sign(v[2])===z?i:-1).filter(i=>i>=0),tone:1.21});
  }
  return { points, faces };
}
function prism(sides: number, height: number): Shape {
  const points: V[] = [];
  for (let j = 0; j < 2; j++) for (let i=0;i<sides;i++) {
    const a=2*Math.PI*i/sides;
    points.push([.85*Math.cos(a),(j-.5)*height,.85*Math.sin(a)]);
  }
  const ends = [...Array(sides).keys()];
  return {points,faces:[{nodes:ends,tone:1,mark:1},{nodes:ends.map(i=>i+sides),tone:1,mark:2},...ends.map(i=>{
    const j=(i+1)%sides;
    return {nodes:[i,j,j+sides,i+sides],tone:sides>3?.65:1,mark:sides===3?i+1:undefined};
  })]};
}
const shapes: Record<DiceTier,Shape> = {
  gold:box(),
  silver:{points:[[.96,.84,.96],[-.96,-.84,.96],[-.96,.84,-.96],[.96,-.84,-.96]],faces:[[0,1,2],[0,2,3],[0,3,1],[1,3,2]].map((nodes,i)=>({nodes,tone:1,mark:i+1}))},
  bronze:prism(3,1.30),
  wood:prism(18,.22),
};
const metals:Record<DiceTier,V> = {
  gold:[239,178,68],silver:[181,213,224],bronze:[218,126,76],wood:[175,117,69],
};
function minus(a:V,b:V):V { return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]; }
function cross(a:V,b:V):V { return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]; }
function dot(a:V,b:V) { return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
function rgb(col:V,l:number) { return `rgb(${col.map(x=>Math.min(255,Math.round(x*l))).join(' ')})`; }

export function racerSculpture(tier: DiceTier) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  canvas.setAttribute('aria-hidden','true');
  return {canvas, draw(rx: number,ry: number,rz: number) {
    const c = canvas.getContext('2d');
    if (!c) return;
    c.clearRect(0,0,256,256);
    const shape=shapes[tier];
    // Idle tetrahedron shows two contrasting planes, not a head-on triangle.
    if(tier==='silver') { rx+=.57; ry+=.73; }
    if(tier==='wood') { rx+=1.36; }
    const vertices=shape.points.map(([x,y,z]):V=>{
      const a=y*Math.cos(rx)-z*Math.sin(rx), b=y*Math.sin(rx)+z*Math.cos(rx);
      const d=x*Math.cos(ry)+b*Math.sin(ry), e=b*Math.cos(ry)-x*Math.sin(ry);
      return [d*Math.cos(rz)-a*Math.sin(rz),d*Math.sin(rz)+a*Math.cos(rz),e];
    });
    const project=([x,y,z]:V) => {const scale=280/(4.7-z);return [128+x*scale,116-y*scale] as const;};
    const ground=c.createRadialGradient(128,203,3,128,203,83);
    ground.addColorStop(0,'#000a');
    ground.addColorStop(1,'#0000');
    c.save(); c.translate(0,203); c.scale(1,.27); c.translate(0,-203); c.fillStyle=ground; c.fillRect(44,119,168,168); c.restore();
    const sorted=shape.faces.map((f)=>{
      const p=f.nodes.map(i=>vertices[i]!);
      const mid=p.reduce<V>((sum,v)=>[sum[0]+v[0]/p.length,sum[1]+v[1]/p.length,sum[2]+v[2]/p.length],[0,0,0]);
      const norm=cross(minus(p[1]!,p[0]!),minus(p[2]!,p[0]!));
      const m=(dot(norm,mid)<0?-1:1)/Math.max(.00001,Math.hypot(...norm));
      return {...f,p,mid,n:norm.map(v=>v*m) as V};
    }).filter(f=>dot(f.n,minus([0,0,4.7],f.mid))>0).sort((a,b)=>a.mid[2]-b.mid[2]);
    for (const f of sorted) {
      const path=(p:V[])=>{
        c.beginPath();
        p.forEach((v,i)=>{const [x,y]=project(v);if(i)c.lineTo(x,y);else c.moveTo(x,y);});
        c.closePath();
      };
      const [x,y]=project(f.mid);
      const l=(.49+.58*Math.max(0,dot(f.n,[-.39,.76,.53])))*f.tone;
      const paint=c.createLinearGradient(x-66,y-52,x+61,y+77);
      paint.addColorStop(0,rgb(metals[tier],l*1.52));
      paint.addColorStop(.38,rgb(metals[tier],l*1.16));
      paint.addColorStop(.62,rgb(metals[tier],l*.91));
      paint.addColorStop(1,rgb(metals[tier],l*.56));
      path(f.p); c.fillStyle=paint; c.fill(); c.strokeStyle=rgb(metals[tier],l*1.49); c.lineWidth=.85; c.stroke();
      if(f.mark) {
        const top=f.p[0]!,right=f.p[1]!,bottom=f.p[f.p.length-1]!;
        const e=minus(right,top), v=minus(bottom,top);
        if(tier==='gold') {
          const pattern:Record<number,[number,number][]>={1:[[0,0]],2:[[-1,-1],[1,1]],3:[[-1,-1],[0,0],[1,1]],4:[[-1,-1],[-1,1],[1,-1],[1,1]],5:[[-1,-1],[-1,1],[0,0],[1,-1],[1,1]],6:[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]};
          for(const [u,w] of pattern[f.mark] ?? []) {
            const pip:V[]=[];
            for(let i=0;i<16;i++){
              const a=i/16*2*Math.PI;
              pip.push(f.mid.map((m,k)=>m+e[k]!*(u*.26+Math.cos(a)*.075)+v[k]!*(w*.26+Math.sin(a)*.075)) as V);
            }
            path(pip); c.fillStyle='#252017'; c.fill(); c.strokeStyle='#ffecab82'; c.lineWidth=.8; c.stroke();
          }
        } else {
          c.save(); path(f.p); c.clip(); c.fillStyle='#101e27'; c.font=`750 ${Math.max(11,28*f.n[2])}px ui-monospace,monospace`; c.textAlign='center'; c.textBaseline='middle'; c.fillText(String(f.mark),x,y); c.restore();
        }
      }
    }
  }};
}
