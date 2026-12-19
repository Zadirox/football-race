import { atlasColumn, atlasPose, type AtlasChapter, type AtlasDirection } from './atlas-motion';
import { buildPathD } from '@/lib/game/map-layout';
import { winterPath } from '@/lib/game/winter-map-layout';

export const ATLAS_MAP_ART = {
  1: '/art/map/map-night.webp',
  2: '/art/map/environment/chapter-02/chapter-02-city-night.jpg',
} as const;

const CHAPTER_TITLES = { 1: 'ЛЮБИТЕЛЬ', 2: 'ЗИМНЯЯ СТОЛИЦА' };
const STROKE = '#d7bd85';
const ROMAN = { 1: 'I', 2: 'II' };

type AtlasPrint = {
  chapter: AtlasChapter;
  direction: AtlasDirection;
  geometry: { left: number; top: number; width: number; height: number };
  paper: HTMLImageElement;
  width: number;
  height: number;
  withRoute: boolean;
};

function printFrame(ctx: CanvasRenderingContext2D, w: number, h: number, direction: AtlasDirection, chapter: AtlasChapter) {
  const m = Math.max(12, Math.min(w, h) * .042);
  const y = Math.max(37, m * 1.6);
  ctx.strokeStyle = '#d7bd8577';
  ctx.lineWidth = Math.max(1, h * .0014);
  ctx.strokeRect(m, m, w - m * 2, h - m * 2);
  ctx.strokeStyle = '#d7bd8545';
  ctx.strokeRect(m + 5, m + 5, w - (m + 5) * 2, h - (m + 5) * 2);
  const side = direction > 0 ? 1 : -1;
  const x = direction > 0 ? m * 1.38 : w - m * 1.38;
  const bottom = h - m * 1.38;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = direction > 0 ? 'left' : 'right';
  ctx.shadowColor = '#111817';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ecdbad';
  ctx.font = `500 ${Math.max(14, Math.floor(h * .027))}px Georgia, serif`;
  ctx.fillText(CHAPTER_TITLES[chapter], x, bottom);
  ctx.fillStyle = '#d7c08d';
  ctx.font = `600 ${Math.max(8, Math.floor(h * .015))}px system-ui, sans-serif`;
  ctx.fillText(`ФУТБОЛЬНЫЙ АТЛАС   ·   ${ROMAN[chapter]}`, x, bottom - Math.max(22, h * .035));
  ctx.shadowBlur = 0;
  ctx.strokeStyle = STROKE;
  ctx.beginPath();
  const x2 = direction > 0 ? w - m * 1.55 : m * 1.55;
  ctx.moveTo(x2, y + 20); ctx.lineTo(x2, y - 10);
  ctx.moveTo(x2 - side * 8, y + 8); ctx.lineTo(x2 + side * 8, y + 8);
  ctx.moveTo(x2 - 4, y + 2); ctx.lineTo(x2, y - 10); ctx.lineTo(x2 + 4, y + 2);
  ctx.stroke();
  ctx.fillStyle = STROKE;
  ctx.textAlign = 'center';
  ctx.font = '500 10px Georgia, serif';
  ctx.fillText('С', x2, y - 13);
}

const stocks: Partial<Record<'front' | 'back', HTMLCanvasElement>> = {};
function grain(ctx: CanvasRenderingContext2D, width: number, height: number, isBack: boolean) {
  const name = isBack ? 'back' : 'front';
  let stock = stocks[name];
  if (!stock) {
    stock = document.createElement('canvas');
    stock.width = stock.height = 192;
    const brush = stock.getContext('2d');
    if (!brush) return;
    let noise = isBack ? 67441 : 9869;
    for (let i = 0; i < 5200; i++) {
      noise = Math.imul(1664525, noise) + 1013904223 >>> 0;
      const x = (noise & 0xffff) * stock.width / 65536;
      const y = (noise >>> 16) * stock.height / 65536;
      brush.fillStyle = i % 2 ? (isBack ? '#3d312810' : '#100d1216') : '#f5e3b51a';
      brush.fillRect(x, y, i % 19 ? 1 : 2.4, i % 13 ? 1 : 2);
    }
    stocks[name] = stock;
  }
  const pattern = ctx.createPattern(stock, 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
  }
}

/** Rasterize the currently framed approved map art, not a second map or player snapshot. */
export function printAtlasCard({ chapter, direction, geometry, paper, width: w, height: h, withRoute }: AtlasPrint) {
  const front = document.createElement('canvas');
  const back = document.createElement('canvas');
  front.width = back.width = w;
  front.height = back.height = h;
  const ctx = front.getContext('2d');
  const verso = back.getContext('2d');
  if (!ctx || !verso) return null;
  ctx.fillStyle = '#0c1820';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(paper, geometry.left, geometry.top, geometry.width, geometry.height);
  if (withRoute) {
    ctx.save();
    ctx.translate(geometry.left, geometry.top);
    ctx.scale(geometry.width / 4096, geometry.height / 2048);
    ctx.strokeStyle = '#12263272';
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.stroke(new Path2D(chapter === 1 ? buildPathD() : winterPath));
    ctx.strokeStyle = '#e6c087b5';
    ctx.lineWidth = 9;
    ctx.stroke(new Path2D(chapter === 1 ? buildPathD() : winterPath));
    ctx.restore();
  }

  const patina = ctx.createLinearGradient(0, 0, w * .84, h);
  patina.addColorStop(0, '#101c28a1');
  patina.addColorStop(.33, '#5e361226');
  patina.addColorStop(.75, '#3c291327');
  patina.addColorStop(1, '#100f0dac');
  ctx.fillStyle = patina;
  ctx.fillRect(0, 0, w, h);
  grain(ctx, w, h, false);
  printFrame(ctx, w, h, direction, chapter);

  const stamp = verso.createLinearGradient(0, 0, w, h);
  stamp.addColorStop(0, '#594733');
  stamp.addColorStop(.26, '#796142');
  stamp.addColorStop(.67, '#a98b56');
  stamp.addColorStop(1, '#624d37');
  verso.fillStyle = stamp;
  verso.fillRect(0, 0, w, h);
  verso.save();
  verso.globalAlpha = .19;
  // Reverse impression in the paper. Mirror around the height-axis only for the verso.
  verso.translate(w, 0);
  verso.scale(-1, 1);
  verso.drawImage(front, 0, 0);
  verso.restore();
  grain(verso, w, h, true);
  return { front, back };
}

type Point = { x: number; y: number };

function project(u: number, z: number, ratio: number, direction: AtlasDirection, w: number, h: number,
  lift: number, bottom = false): Point {
  const mag = 1 + .55 * z;
  const corner = bottom ? 1 : -1;
  const xx = (.5 + (u - .5) * mag + (.026 + corner * .084) * z * ratio) * w;
  // Set the paper back from the full-screen map as it gains curvature, so that
  // at least one of the bent edges stays in frame rather than reading as a wipe.
  const yy = (.5 + corner * (.5 - .063 * lift + .13 * z) - .105 * z) * h;
  return { x: direction > 0 ? xx : w - xx, y: yy };
}

/**
 * Two affine triangles map the front/verso to a projected trapezoid. A .6px
 * overlap along their shared edge avoids visible antialias gaps in the paper.
 */
function drawStrip(ctx: CanvasRenderingContext2D, input: HTMLCanvasElement, topA: Point, topB: Point, bottomA: Point, bottomB: Point,
  uA: number, uB: number, direction: AtlasDirection, shade: number, bleed = true) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const dx = topB.x - topA.x;
  if (Math.abs(dx) < .24 || Math.max(topA.x, topB.x) < -1 || Math.min(topA.x, topB.x) > w + 1) return;
  const edge = Math.sign(dx);
  const xExtra = bleed ? edge * .65 : 0;
  const xB = topB.x + xExtra;
  const xBottom = bottomB.x + xExtra;
  const take = (uB - uA) * input.width;
  const sx = (direction > 0 ? uA : 1 - uB) * input.width;

  const stamp = () => {
    if (direction > 0) {
      ctx.drawImage(input, sx, 0, take, h, 0, 0, 1, 1);
    } else {
      ctx.translate(1, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(input, sx, 0, take, h, 0, 0, 1, 1);
    }
  };

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(topA.x, topA.y);
  ctx.lineTo(xB, topB.y);
  ctx.lineTo(bottomA.x, bottomA.y + 1);
  ctx.closePath();
  ctx.clip();
  ctx.transform(xB - topA.x, topB.y - topA.y, bottomA.x - topA.x, bottomA.y - topA.y, topA.x, topA.y);
  stamp();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(xB, topB.y - 1);
  ctx.lineTo(xBottom, bottomB.y);
  ctx.lineTo(bottomA.x, bottomA.y);
  ctx.closePath();
  ctx.clip();
  ctx.transform(xBottom - bottomA.x, bottomB.y - bottomA.y, xBottom - xB, bottomB.y - topB.y,
    xB - xBottom + bottomA.x, topB.y - bottomB.y + bottomA.y);
  stamp();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(topA.x, topA.y);
  ctx.lineTo(xB, topB.y);
  ctx.lineTo(xBottom, bottomB.y);
  ctx.lineTo(bottomA.x, bottomA.y);
  ctx.closePath();
  ctx.fillStyle = shade >= 0 ? `rgba(12,15,20,${shade})` : `rgba(255,235,189,${-shade})`;
  ctx.fill();
}

export function drawAtlasCover(ctx: CanvasRenderingContext2D, texture: HTMLCanvasElement) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.globalAlpha = 1;
  ctx.drawImage(texture, 0, 0, ctx.canvas.width, ctx.canvas.height);
}

type AtlasTextures = NonNullable<ReturnType<typeof printAtlasCard>>;

export function drawAtlasTurn(
  ctx: CanvasRenderingContext2D,
  destination: AtlasTextures,
  source: AtlasTextures,
  progress: number,
  direction: AtlasDirection,
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const pose = atlasPose(progress, w, h);
  const slices = w > 1000 ? 29 : 23;
  const flatRight = Math.max(0, Math.min(1, pose.hinge));
  const edgeSample = atlasColumn(1, pose);
  const sweep = Math.sin(progress * Math.PI);
  const anchor = (direction > 0 ? flatRight : 1 - flatRight) * w;

  // Destination chapter is always the base layer. The opened area must reveal
  // only the destination map; source map exists only on the turning page.
  drawAtlasCover(ctx, destination.front);

  if (sweep > .001) {
    const shadowBlur = Math.min(w * .14, h * .29);
    const shadow = ctx.createLinearGradient(anchor - shadowBlur, 0, anchor + shadowBlur, 0);
    shadow.addColorStop(0, 'transparent');
    shadow.addColorStop(.39, `rgba(9,12,16,${sweep * .53})`);
    shadow.addColorStop(.53, `rgba(9,12,16,${sweep * .47})`);
    shadow.addColorStop(1, 'transparent');
    ctx.fillStyle = shadow;
    ctx.fillRect(anchor - shadowBlur, 0, shadowBlur * 2, h);
  }

  const flatWidth = flatRight * w;
  if (flatWidth > 0) {
    // Exact 1:1 crop, so the first frame lines up with the live map view.
    // Source chapter is drawn only on the still-unturned page area.
    const x = direction > 0 ? 0 : w - flatWidth;
    ctx.globalAlpha = pose.opacity;
    const padding = .063 * pose.lift * h;
    ctx.drawImage(source.front, x, 0, flatWidth, h, x, padding, flatWidth, h - padding * 2);
    ctx.globalAlpha = 1;
  }

  if (edgeSample.z <= .0001 || (1 - flatRight) < .0001) return;
  const ratio = Math.min(1, h / w);
  // Paint nearer material last. The curl actually turns to a lit reverse side,
  // and a slight undershadow sits on the destination map, not on the HUD.
  const n = Math.max(5, Math.ceil(slices * (1 - flatRight)));
  ctx.globalAlpha = pose.opacity;
  // Ascending paper distance is already depth order: its lifted z only increases.
  for (let i = 0; i < n; i++) {
    const a = flatRight + (1 - flatRight) * i / n;
    const b = flatRight + (1 - flatRight) * (i + 1) / n;
    const p = atlasColumn(a, pose);
    const q = atlasColumn(b, pose);
    const avg = (p.normal + q.normal) / 2;
    const z = (p.z + q.z) / 2;
    const back = avg < 0;
    const shade = back ? .22 + avg * .27 : .38 * (1 - avg) - z * .7;
    drawStrip(ctx, back ? source.back : source.front,
      project(p.x, p.z, ratio, direction, w, h, pose.lift), project(q.x, q.z, ratio, direction, w, h, pose.lift),
      project(p.x, p.z, ratio, direction, w, h, pose.lift, true), project(q.x, q.z, ratio, direction, w, h, pose.lift, true),
      a, b, direction, shade, b < .999);
  }
  // Specular glint at the visible cut edge, not a full-screen flash.
  const top = project(edgeSample.x, edgeSample.z, ratio, direction, w, h, pose.lift);
  const bottom = project(edgeSample.x, edgeSample.z, ratio, direction, w, h, pose.lift, true);
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(bottom.x, bottom.y);
  ctx.strokeStyle = '#e1caa3cf';
  ctx.lineWidth = Math.max(.8, w * .0015);
  ctx.stroke();
  ctx.globalAlpha = 1;
}
