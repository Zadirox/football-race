import {
  Box3, Color, DirectionalLight, Group, HemisphereLight, LoadingManager, Material, Mesh, OrthographicCamera,
  Scene, SRGBColorSpace, Texture, Vector3, WebGLRenderer, type Object3D,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

function releaseModel(model: Object3D) {
  const resources = new Set<{ dispose(): void }>();
  model.traverse(object => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    resources.add(mesh.geometry);
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material: Material) => {
      Object.values(material).forEach(resource => { if (resource instanceof Texture) resources.add(resource); });
      resources.add(material);
    });
  });
  resources.forEach(item => item.dispose());
}

/** Original GLBs. Always keep the approved poster on failed or unavailable WebGL. */
type UpdateModelHandle = { dispose(): void; reset(): void; turn(direction: number): void };

export function mountUpdateModel(host: HTMLElement, path: string, onReady: (available: boolean) => void): UpdateModelHandle | undefined {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!context) return;
  let renderer: WebGLRenderer;
  try { renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true }); } catch { return; }
  canvas.setAttribute('aria-hidden', 'true');
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const scene = new Scene();
  const turntable = new Group();
  const camera = new OrthographicCamera(-1.3, 1.3, 1.3, -1.3, .01, 20);
  camera.position.set(1.55, .91, 3.4);
  camera.lookAt(0, 0, 0);
  scene.add(new HemisphereLight(new Color('#eef9ff'), new Color('#41477a'), 2.5), turntable);
  for (const [color, intensity, position] of [
    ['#fbe8c7', 3.2, [1.1, 2.4, 2.3]],
    ['#7ecaff', 4.1, [-2.4, .6, -1.5]],
  ] as const) {
    const light = new DirectionalLight(color, intensity);
    light.position.set(position[0], position[1], position[2]);
    scene.add(light);
  }

  const textures = new LoadingManager();
  let failedTexture = false;
  textures.onError = () => { failedTexture = true; };
  const loader = new GLTFLoader(textures).setMeshoptDecoder(MeshoptDecoder);
  const aborter = new AbortController();
  const modelUrl = new URL(path, location.href);
  let model: Object3D | undefined;
  let dead = false;
  let visible = false;
  let frame = 0;
  let lastTime: number | undefined;
  const origin = -.13;
  let angle = origin;
  let goal = origin;
  let idleFor = 0;
  let drag: { id: number; x: number; y: number; axis?: 'horizontal'|'vertical' } | undefined;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const render = () => {
    if (!model || dead) return;
    turntable.rotation.y = angle;
    renderer.render(scene, camera);
  };
  const measure = () => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    const aspect = Math.max(.4, w / h);
    const range = 1.18;
    camera.top = aspect < 1 ? range / aspect : range;
    camera.bottom = -camera.top;
    camera.right = camera.top * aspect;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    render();
  };
  const animate = (now: number) => {
    frame = 0;
    if (!visible || dead || document.hidden || !model || reduced.matches) return;
    // Time in view only: no sudden spin after returning to a hidden section.
    const dt = lastTime == null ? 0 : Math.min(42, now - lastTime);
    lastTime = now;
    idleFor += dt;
    if (idleFor > 3200 && !drag) goal += dt * .00025;
    angle += Math.atan2(Math.sin(goal-angle), Math.cos(goal-angle)) * (1-Math.exp(-dt * .017));
    render();
    frame = requestAnimationFrame(animate);
  };
  const syncMotion = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastTime = undefined;
    if (visible && !document.hidden && model && !reduced.matches && !dead) frame = requestAnimationFrame(animate);
  };

  const setAngle = (next: number) => {
    goal = next;
    idleFor = 0;
    if (reduced.matches) { angle = goal; render(); }
  };
  const dragStart = (event: PointerEvent) => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    idleFor = 0;
    if (event.pointerType === 'mouse') canvas.setPointerCapture(event.pointerId);
  };
  const dragMove = (event: PointerEvent) => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX-drag.x, dy = event.clientY-drag.y;
    if (!drag.axis && Math.abs(dx)+Math.abs(dy) > 5) drag.axis = Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical';
    if (drag.axis !== 'horizontal') return;
    canvas.dataset.dragging = 'true';
    drag.x = event.clientX;
    setAngle(goal + dx * .014);
  };
  const dragEnd = (event: PointerEvent) => {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    delete canvas.dataset.dragging;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  };
  canvas.addEventListener('pointerdown', dragStart);
  canvas.addEventListener('pointermove', dragMove);
  canvas.addEventListener('pointerup', dragEnd);
  canvas.addEventListener('pointercancel', dragEnd);
  canvas.addEventListener('lostpointercapture', dragEnd);
  const resize = new ResizeObserver(measure);
  const visibility = new IntersectionObserver(items => {
    visible = items.some(item => item.isIntersecting);
    syncMotion();
  });
  resize.observe(host);
  visibility.observe(host);
  document.addEventListener('visibilitychange', syncMotion);
  reduced.addEventListener('change', syncMotion);

  const retire = () => {
    if (dead) return;
    dead = true;
    if (frame) cancelAnimationFrame(frame);
    aborter.abort();
    resize.disconnect();
    visibility.disconnect();
    reduced.removeEventListener('change', syncMotion);
    document.removeEventListener('visibilitychange', syncMotion);
    canvas.removeEventListener('webglcontextlost', retire);
    canvas.removeEventListener('pointerdown', dragStart);
    canvas.removeEventListener('pointermove', dragMove);
    canvas.removeEventListener('pointerup', dragEnd);
    canvas.removeEventListener('pointercancel', dragEnd);
    canvas.removeEventListener('lostpointercapture', dragEnd);
    if (model) releaseModel(model);
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    delete host.dataset.live;
    onReady(false);
  };
  canvas.addEventListener('webglcontextlost', retire);
  void fetch(modelUrl, { signal: aborter.signal }).then(response => {
    if (!response.ok) throw new Error('Update model not available: ' + response.status);
    return response.arrayBuffer();
  }).then(data => loader.parseAsync(data, new URL('.', modelUrl).href)).then(result => {
    model = result.scene;
    if (dead) { releaseModel(model); return; }
    if (failedTexture) { retire(); return; }
    const bounds = new Box3().setFromObject(model);
    const extent = bounds.getSize(new Vector3()).length();
    if (!Number.isFinite(extent) || extent <= 0) { retire(); return; }
    const scale = 2.32 / extent;
    model.scale.multiplyScalar(scale);
    model.position.sub(bounds.getCenter(new Vector3()).multiplyScalar(scale));
    turntable.add(model);
    host.append(canvas);
    host.dataset.live = 'true';
    onReady(true);
    measure();
    syncMotion();
  }).catch(retire);
  return {dispose:retire, reset:()=>setAngle(origin), turn:direction=>setAngle(goal+direction*.48)};
}
