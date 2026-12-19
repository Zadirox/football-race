'use client';

import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { SRGBColorSpace, TextureLoader, type Texture } from 'three';

const CITY = '/art/winter-interface/equipment-window.webp';

function CityWindow() {
  const [glass, setGlass] = useState<Texture>();
  const { invalidate } = useThree();
  useEffect(() => {
    let open = true;
    const texture = new TextureLoader().load(CITY, loaded => {
      if (!open) return;
      loaded.colorSpace = SRGBColorSpace;
      loaded.repeat.set(.84, .64);
      loaded.offset.set(.06, .17);
      setGlass(loaded);
      invalidate();
    }, undefined, () => { /* Keep the reflective blue pane. No change to model readiness. */ });
    return () => { open=false; texture.dispose(); };
  },[invalidate]);
  return <group position={[0,1.71,-2.61]}>
    <mesh><planeGeometry args={[4.44,2.38]} /><meshBasicMaterial map={glass ?? null} color={glass ? '#b5cbed' : '#172f51'} /></mesh>
    <mesh position={[0,0,.014]}><planeGeometry args={[4.44,2.38]} /><meshBasicMaterial color="#526f95" transparent opacity={.12} depthWrite={false} /></mesh>
    {[-2.25,-.76,.76,2.25].map(x=><mesh key={x} position={[x,0,.029]}>
      <boxGeometry args={[.054,2.52,.08]} /><meshStandardMaterial color="#516479" metalness={.63} roughness={.36} />
    </mesh>)}
    {[-1.2,.46,1.2].map(y=><mesh key={y} position={[0,y,.031]}>
      <boxGeometry args={[4.58,.058,.09]} /><meshStandardMaterial color="#526783" metalness={.6} roughness={.41} />
    </mesh>)}
    <mesh position={[0,-1.23,.09]}><boxGeometry args={[4.75,.14,.23]} /><meshStandardMaterial color="#96aec5" metalness={.26} roughness={.64}/></mesh>
  </group>;
}

/** Fitting room environment only; item meshes, clips and textures untouched. */
export function ClubRoom({ accent }: { accent: string }) {
  return <group>
    <mesh position={[0,-.193,-1.04]} receiveShadow>
      <boxGeometry args={[15,.126,12]} /><meshStandardMaterial color="#182837" roughness={.69} metalness={.21} />
    </mesh>
    <mesh position={[0,1.58,-2.78]}>
      <boxGeometry args={[15,3.8,.14]} /><meshStandardMaterial color="#162332" roughness={.77} />
    </mesh>
    <CityWindow />
    <mesh position={[0,.378,-2.49]}>
      <boxGeometry args={[11,.15,.37]} /><meshStandardMaterial color="#594335" roughness={.55} metalness={.05} />
    </mesh>
    {[-4.7,-3.6,-2.56,2.56,3.6,4.7].map((x,i)=><group key={x} position={[x,0,-2.46]}>
      <mesh position={[0,1.6,-.06]}><boxGeometry args={[.98,2.34,.12]} /><meshStandardMaterial color={i%2?'#293949':'#223449'} roughness={.5} metalness={.28}/></mesh>
      <mesh position={[-.50,1.63,.023]}><boxGeometry args={[.049,2.55,.18]} /><meshStandardMaterial color="#5e7486" roughness={.37} metalness={.59}/></mesh>
      <mesh position={[.32,1.21,.028]}><boxGeometry args={[.045,.22,.077]} /><meshStandardMaterial color="#bc9b66" roughness={.31} metalness={.7}/></mesh>
      <mesh position={[0,2.76,.045]}><boxGeometry args={[.92,.025,.13]} /><meshBasicMaterial color={Math.abs(x)>4?'#dceeff':'#ead1a2'} toneMapped={false}/></mesh>
    </group>)}
    <mesh position={[0,2.96,-2.46]}><boxGeometry args={[12,.10,.41]} /><meshStandardMaterial color="#768da0" roughness={.66} metalness={.32}/></mesh>
    <mesh rotation-x={-Math.PI/2} position={[0,-.126,1.15]}>
      <planeGeometry args={[2.98,5.08]} /><meshStandardMaterial color="#23364b" roughness={.95}/>
    </mesh>
    {[-1.39,1.39].map(x=><mesh key={x} rotation-x={-Math.PI/2} position={[x,-.123,1.15]}>
      <planeGeometry args={[.021,5.02]} /><meshStandardMaterial color="#6c879f" metalness={.55} roughness={.43}/>
    </mesh>)}
    <pointLight position={[-2.7,2.6,-2.12]} color="#e2bb8a" intensity={8} distance={5} decay={2}/>
    <pointLight position={[2.8,2.55,-2.05]} color="#9dcbff" intensity={13} distance={5} decay={2}/>
    <spotLight position={[-1.3,3.7,1]} color={accent} intensity={13} angle={.58} penumbra={.83} distance={8}/>
  </group>;
}

export function FittingPitch() {
  return <group position-y={-.025}>
    <mesh rotation-x={-Math.PI / 2}><planeGeometry args={[24,24]} /><meshBasicMaterial color="#122132" /></mesh>
    {Array.from({ length: 10 }, (_, i) => <mesh key={i} position={[(i - 4.5) * .34, .001, 0]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[.339, 1.43]} /><meshBasicMaterial color={i % 2 ? '#233d54' : '#2a455b'} />
    </mesh>)}
    {([[-1.7,0,.015,1.43],[1.7,0,.015,1.43],[0,0,.014,1.43],[0,-.718,3.415,.015],[0,.718,3.415,.015]] as const).map(([x,z,w,h]) =>
      <mesh key={`${x}:${z}`} position={[x,.003,z]} rotation-x={-Math.PI / 2}><planeGeometry args={[w,h]} /><meshBasicMaterial color="#7896aa" /></mesh>)}
    <mesh position-y={.004} rotation-x={-Math.PI/2}><ringGeometry args={[.242,.251,50]} /><meshBasicMaterial color="#7896aa" /></mesh>
  </group>;
}
