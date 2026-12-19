import {
  ExtrudeGeometry, Group, InstancedMesh, MeshStandardMaterial, Object3D,
  Shape, DoubleSide,
} from 'three';

// A foil star punched from a stolen parcel's wrapping. The beveled edge
// catches the same scene light as the gifts instead of painting a glow decal.
function star() {
  const shape = new Shape();
  for (let point = 0; point < 8; point++) {
    const a = Math.PI / 2 + point * Math.PI / 4;
    const r = point % 2 ? .31 : point % 4 === 0 ? 1 : .68;
    const x = r * Math.cos(a), y = r * Math.sin(a);
    if (point === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth: .12, bevelEnabled: true, bevelSize: .065, bevelThickness: .06,
    bevelSegments: 1, curveSegments: 1,
  });
  geometry.center();
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

export function createStolenStarlight() {
  const group = new Group();
  group.name = 'ChristmasThief.StolenStarlight';
  const geometry = star();
  const gold = new MeshStandardMaterial({
    color: '#ffc071', emissive: '#b65328', emissiveIntensity: .58,
    metalness: .34, roughness: .31, side: DoubleSide,
  });
  const ice = new MeshStandardMaterial({
    color: '#f5ffff', emissive: '#56a5a9', emissiveIntensity: .47,
    metalness: .21, roughness: .29, side: DoubleSide,
  });
  const ornaments = new InstancedMesh(geometry, gold, 6);
  const fragments = new InstancedMesh(geometry, ice, 6);
  // Very small effect, but motion moves instance positions beyond the base geometry.
  ornaments.frustumCulled = fragments.frustumCulled = false;
  group.add(ornaments, fragments);
  const temp = new Object3D();
  let staticDetail = -1, staticActivation = -1;

  function step(time: number, progress: number, activation: number, motion: number, reduced: boolean) {
    // Primary ornaments always flank the token. Zoom only changes the scale of
    // the tertiary pieces, not the pose, so there is no hard LOD cut at the tier.
    const brightness = Math.min(1, activation);
    if (reduced && staticDetail === progress && Math.abs(staticActivation - brightness) < .003) return;
    staticDetail = reduced ? progress : -1;
    staticActivation = brightness;
    const calm = reduced ? 0 : 1;
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const rank = i >> 1;
      const wave = Math.sin(time * 1.42 + i * 1.86) * calm;
      temp.position.set(
        side * (1.04 + .14 * rank + .055 * wave),
        .26 + rank * .18 + .09 * wave,
        (rank === 1 ? .41 : -.52) + side * .17 + .07 * motion * wave,
      );
      temp.rotation.set(.16 * wave, side * (.48 + wave * .42), .20 * wave);
      const size = rank === 0 ? .205 : rank === 1 ? .16 * progress : .095 * progress ** 2;
      temp.scale.setScalar(size * (.72 + brightness * .28));
      temp.updateMatrix();
      ornaments.setMatrixAt(i, temp.matrix);
      temp.position.x += side * .23;
      temp.position.y += .14;
      temp.position.z += .27;
      temp.scale.multiplyScalar(.47 * progress);
      temp.updateMatrix();
      fragments.setMatrixAt(i, temp.matrix);
    }
    fragments.visible = progress > .01;
    ornaments.instanceMatrix.needsUpdate = fragments.instanceMatrix.needsUpdate = true;
  }
  return {
    group, step,
    dispose() {
      group.removeFromParent();
      ornaments.dispose(); fragments.dispose();
      geometry.dispose(); gold.dispose(); ice.dispose();
    },
  };
}
