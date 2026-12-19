/** CPU translation of Master's RouteContact fragment, only for software WebGL. */
const smooth = (lo: number, hi: number, value: number) => {
  const x = Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const color = { shadow: [.045, .126, .19], launch: [.58, .85, .98], landing: [.99, .78, .39] } as const;

export const CONTACT_PHASE_FRAMES = 16;
export const CONTACT_PLANE_PX = .45 * 4096 / 20;

export function contactPixel(x: number, y: number, age: number, landing: boolean): [number, number, number, number] {
  const r = Math.hypot(x, y), ax = Math.abs(x), ay = Math.abs(y);
  const corners = 1 - smooth(.11, .29, Math.abs(ax - ay));
  const radius = landing ? .38 + .56 * age : .66;
  const stroke = 1 - smooth(.021, .055, Math.abs(r - radius));
  const brace = stroke * corners * smooth(.22, .38, r);
  const line = stroke * (1 - smooth(.04, .095, Math.min(ax, ay))) * .32;
  const core = (brace + line) * .82 * (1 - age);
  const edge = (1 - smooth(.034, .091, Math.abs(r - radius))) * corners * .44 * (1 - age);
  if (core + edge < .005) return [0, 0, 0, 0];
  const tint = landing ? color.landing : color.launch;
  const light = smooth(.05, .4, core);
  const rgb = (i: 0 | 1 | 2) => lerp(color.shadow[i], tint[i], light) * 255;
  return [rgb(0), rgb(1), rgb(2), Math.min(.77, core + edge) * 255];
}

const urls = new Map<boolean, string>();
export function contactSprite(landing: boolean): string | undefined {
  const previous = urls.get(landing);
  if (previous) return previous;
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size * CONTACT_PHASE_FRAMES;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  const image = ctx.createImageData(canvas.width, size);
  for (let frame = 0; frame < CONTACT_PHASE_FRAMES; frame++) {
    for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
      const px = (col + .5) * 2 / size - 1, py = (row + .5) * 2 / size - 1;
      const rgba = contactPixel(px, py, frame / (CONTACT_PHASE_FRAMES - 1), landing);
      image.data.set(rgba, (row * canvas.width + frame * size + col) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  const uri = canvas.toDataURL();
  urls.set(landing, uri);
  return uri;
}
