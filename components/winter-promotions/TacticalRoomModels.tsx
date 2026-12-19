'use client';

import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { Box3, Vector3, type Group, type PerspectiveCamera } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { usePreviewWebGL } from '@/components/winter-cosmetics/preview-webgl';
import { TacticalEquipmentBay } from './TacticalEquipmentBay';
import type { TacticalItem } from '@/lib/game/tactical-inventory';

const COLORS: Record<TacticalItem, string> = {
  shield: '#95cbe7', 'second-chance': '#f3bd76', cleanse: '#8fd5b9', trip: '#cba4e2',
};
const ITEM_ANGLE: Record<TacticalItem, number> = { shield: .16, 'second-chance': -.32, cleanse: -.15, trip: .26 };

class StageError extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

function MatchedCamera({ wide, count, motion }: { wide: boolean; count: number; motion: boolean }) {
  const { camera, size, invalidate } = useThree();
  const elapsed = useRef(0);
  const position = (progress: number) => {
    const perspective = camera as PerspectiveCamera;
    const frame = wide ? Math.max(3.35, count * 1.15 + 1.03) : 3.03;
    const slope = Math.tan(perspective.fov * Math.PI / 360);
    const aspect = size.width / Math.max(1, size.height);
    const radius = Math.max(frame / Math.max(.1, aspect), wide ? 3.16 : 3.76) / (2 * slope);
    const sway = (1 - progress) * (wide ? .7 : .36);
    perspective.position.set(sway, radius * (.39 + .055 * (1 - progress)), radius * (.91 + .09 * (1 - progress)));
    perspective.lookAt(0, wide ? .65 : .55, .02);
    perspective.updateProjectionMatrix();
  };
  useEffect(() => {
    elapsed.current = 0;
    position(motion ? 0 : 1);
    invalidate();
    // Camera reframes deterministically when the viewport changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, size.width, size.height, wide, count, motion, invalidate]);
  useFrame((_, delta) => {
    if (!motion || elapsed.current >= 4.65) return;
    elapsed.current = Math.min(4.65, elapsed.current + Math.min(delta, .05));
    position(1 - (1 - elapsed.current / 4.65) ** 3);
    if (elapsed.current < 4.65) invalidate();
  });
  return null;
}

function Equipment({ item, at, index, motion }: { item: TacticalItem; at: [number, number, number]; index: number; motion: boolean }) {
  const { scene } = useGLTF(`/assets/items/3d/${item}.glb`, false, false);
  const object = useMemo(() => {
    const copy = clone(scene);
    const bounds = new Box3().setFromObject(copy);
    const extent = bounds.getSize(new Vector3());
    const center = bounds.getCenter(new Vector3());
    const factor = .77 / Math.max(extent.x, extent.y, extent.z, .0001);
    copy.scale.multiplyScalar(factor);
    copy.position.x -= center.x * factor;
    copy.position.z -= center.z * factor;
    copy.position.y -= bounds.min.y * factor;
    return copy;
  }, [scene]);
  const rig = useRef<Group>(null);
  const elapsed = useRef(0);
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    if (!rig.current) return;
    if (motion) {
      elapsed.current = 0;
      invalidate();
      return;
    }
    rig.current.position.y = .122;
    rig.current.rotation.y = ITEM_ANGLE[item];
    invalidate();
  }, [invalidate, item, motion]);
  useFrame(({ invalidate }, delta) => {
    if (!motion || !rig.current) return;
    elapsed.current += Math.min(delta, .05);
    const f = Math.max(0, Math.min(1, (elapsed.current - index * .85 + .15) / 1.12));
    const settle = 1 - (1 - f) ** 3;
    rig.current.position.y = .122 - (1 - settle) * .17;
    rig.current.rotation.y = ITEM_ANGLE[item] + (1 - settle) * .35;
    if (f < 1) invalidate();
  });

  return <group position={at}>
    <mesh position={[0, .035, 0]}>
      <boxGeometry args={[.91, .095, .9]} /><meshStandardMaterial color="#111b20" metalness={.73} roughness={.47} />
    </mesh>
    <mesh position={[0, .091, 0]}>
      <boxGeometry args={[.84, .018, .82]} /><meshStandardMaterial color="#293b42" metalness={.53} roughness={.47} />
    </mesh>
    <mesh position={[0, .044, .453]}>
      <boxGeometry args={[.42, .012, .005]} /><meshBasicMaterial color={COLORS[item]} />
    </mesh>
    <group ref={rig} position={[0, .122, 0]} rotation={[0, ITEM_ANGLE[item], 0]}>
      <primitive object={object} dispose={null} />
    </group>
  </group>;
}

/** Local coordinates of the physical flight case; GLBs are children of its foam interior. */
function FlightCase({ width, depth, children }: { width: number; depth: number; children: ReactNode }) {
  const panel = (key: string, p: [number, number, number], size: [number, number, number], color = '#283b46', metalness = .58) =>
    <mesh key={key} position={p}><boxGeometry args={size} /><meshStandardMaterial color={color} metalness={metalness} roughness={.52} /></mesh>;
  const w = width / 2, d = depth / 2;
  return <group name="Tactical flight case">
    {panel('base', [0,-.045,0], [width,.115,depth], '#141c21')}
    {panel('foam', [0,.015,0], [width-.17,.057,depth-.17], '#263039', .05)}
    {[-1,1].map(n => <group key={n}>
      {panel('side', [n*w,.12,0], [.087,.28,depth+.065])}
      {panel('end', [0,.10,n*d], [width+.08,.245,.09])}
      {panel('side trim', [n*w,.267,0], [.103,.021,depth+.11], '#9cb2ba', .8)}
      {panel('end trim', [0,.228,n*d], [width+.09,.018,.104], '#9cb2ba', .8)}
      {panel('latch', [n*w*.63,.10,d+.075], [.16,.19,.075], '#bc8851', .7)}
    </group>)}
    <group name="Open hinged lid" position={[0,.22,-d]} rotation={[-.20,0,0]}>
      {panel('shell', [0,depth/2,0], [width+.075,depth,.11], '#3c505b')}
      {panel('liner', [0,depth/2,.067], [width-.18,depth-.19,.06], '#24303b', .15)}
      {[-1,1].map(n => <group key={n}>
        {panel('lid trim', [n*w,depth/2,.07], [.058,depth,.065], '#8aa5ae', .75)}
        {panel('hinge', [n*w*.67,.016,.105], [.23,.12,.13], '#81939a', .75)}
      </group>)}
      {panel('top', [0,depth,.055], [width+.06,.045,.089], '#8aa5ae', .75)}
      {[-.29,0,.29].map(r => panel('rib'+r, [0,depth*(r+.5),.103], [width-.31,.025,.02], '#4a5d69', .27))}
    </group>
    <group name="Foam instrument seats" position={[0,.04,0]}>{children}</group>
  </group>;
}

function InventoryRig({ items, motion, spotlight, onReady }: { items: readonly TacticalItem[]; motion: boolean; spotlight: number; onReady: () => void }) {
  const width = useThree(state => state.size.width);
  const wide = width >= 535 || items.length < 3;
  const marked = useRef(false);
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => invalidate(), [spotlight, invalidate]);
  const litRow = wide ? 0 : Math.floor(spotlight / 2);
  const litCols = wide ? items.length : Math.min(items.length - litRow * 2, 2);
  const litCol = wide ? spotlight : spotlight % 2;
  useFrame(() => { if (!marked.current) { marked.current = true; onReady(); } });
  return <>
    <color attach="background" args={['#192a35']} />
    <fog attach="fog" args={['#192a35', 5.4, 15]} />
    <MatchedCamera wide={wide} count={items.length} motion={motion} />
    <TacticalEquipmentBay />
    <hemisphereLight args={['#d2e7fb', '#222225', 1.48]} />
    <directionalLight position={[-3, 5, 5]} color="#ffdab0" intensity={2.55} />
    <directionalLight position={[4, 3, -3]} color="#82caf1" intensity={1.46} />
    <spotLight position={[-.8, 2.8, 1.7]} color="#ffd19e" intensity={12} angle={.79} penumbra={.64} decay={2} />
    {spotlight >= 0 && <pointLight position={[(litCol - (litCols - 1) / 2) * 1.12, .88, wide ? .22 : (litRow - .5) * 1.18 + .22]} color={COLORS[items[spotlight]!]} intensity={3.5} distance={1.3} decay={2} />}
    <FlightCase width={wide ? Math.max(2.4, items.length * 1.12 + .26) : 2.58} depth={wide ? 1.27 : 2.54}>
    {items.map((item, index) => {
      const row = wide ? 0 : Math.floor(index / 2);
      const columns = wide ? items.length : Math.min(items.length - row * 2, 2);
      const col = wide ? index : index % 2;
      return <Equipment key={item} item={item} index={index} motion={motion}
        at={[(col - (columns - 1) / 2) * 1.12, -row * .02, wide ? 0 : (row - .5) * 1.18]} />;
    })}
    </FlightCase>
  </>;
}

const ignoreUnavailable = () => undefined;

export default function TacticalRoomModels({ items, motion, spotlight, onReady }: { items: readonly TacticalItem[]; motion: boolean; spotlight: number; onReady: () => void }) {
  const canRender = usePreviewWebGL(ignoreUnavailable);
  if (!canRender) return null;
  return <StageError><Canvas dpr={[1, 1.4]} frameloop="demand"
    camera={{ fov: 40, near: .1, far: 30, position: [0, 3.4, 6] }} gl={{ alpha: true, antialias: true }} fallback={null}>
    <Suspense fallback={null}><InventoryRig items={items} motion={motion} spotlight={spotlight} onReady={onReady} /></Suspense>
  </Canvas></StageError>;
}
