'use client';

import { Component, useEffect, useMemo, type ReactNode } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { WINTER_COSMETIC_KEYS, type WinterCosmeticKey } from '@/lib/game/winter-cosmetics-map';
import { WINTER_MODEL_CATALOG, winterModelUrl, type WinterModelCategory } from './catalog';

export class MapCosmeticBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

const modelPath = (family: WinterModelCategory, id: WinterCosmeticKey) =>
  winterModelUrl(family, WINTER_MODEL_CATALOG[family][WINTER_COSMETIC_KEYS.indexOf(id)]!);
const meshopt = (loader: GLTFLoader) => { loader.setMeshoptDecoder(MeshoptDecoder); };
export function MapCosmeticModel({ family, id, onReady }: {
  family: WinterModelCategory;
  id: WinterCosmeticKey;
  onReady?: (ready: boolean) => void;
}) {
  const gltf = useLoader(GLTFLoader, modelPath(family, id), meshopt);
  const invalidate = useThree((state) => state.invalidate);
  const model = useMemo(() => {
    const object = gltf.scene.clone(true);
    const box = new Box3().setFromObject(object);
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const scale = 1 / Math.max(.001, size.x, size.y, size.z);
    const y = family === 'tokens' ? box.min.y : center.y;
    return { object, scale, offset: [-center.x * scale, -y * scale, -center.z * scale] as [number, number, number] };
  }, [gltf, family]);
  useEffect(() => {
    onReady?.(true);
    invalidate();
    return () => onReady?.(false);
  }, [invalidate, model, onReady]);
  return <group position={model.offset} scale={model.scale}><primitive object={model.object} dispose={null} /></group>;
}
