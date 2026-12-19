/** The receipt's physical set: back wall, recessed dispatch windows and one shared bench. */
export function TacticalEquipmentBay() {
  const posts = [-4.5, -2.72, 0, 2.72, 4.5];
  return <group>
    <mesh position={[0, 1.28, -2.35]}>
      <boxGeometry args={[12, 4.5, .2]} />
      <meshStandardMaterial color="#263b46" roughness={.89} />
    </mesh>
    <mesh position={[0, -.62, 0]}>
      <boxGeometry args={[14, .26, 10]} />
      <meshStandardMaterial color="#293338" roughness={.9} />
    </mesh>
    {posts.map(x => <mesh key={x} position={[x, 1.1, -2.18]}>
      <boxGeometry args={[.18, 4.2, .2]} />
      <meshStandardMaterial color="#172631" metalness={.27} roughness={.67} />
    </mesh>)}
    {[-1.38, 1.38].map(x => <group key={x} position={[x, 1.4, -2.19]}>
      <mesh><boxGeometry args={[1.97, 1.1, .12]} /><meshStandardMaterial color="#111e2a" /></mesh>
      <mesh position={[0, .02, .07]}><planeGeometry args={[1.76, .9]} /><meshStandardMaterial color="#447693" emissive="#416a85" emissiveIntensity={.56} roughness={.45} /></mesh>
      {[-.5, 0, .5].map(bar => <mesh key={bar} position={[bar, 0, .09]}><boxGeometry args={[.035, .96, .03]} /><meshStandardMaterial color="#263f52" /></mesh>)}
      <mesh position={[0, -.08, .1]}><boxGeometry args={[1.83, .045, .03]} /><meshStandardMaterial color="#263f52" /></mesh>
      <mesh position={[0, -.52, .12]}><boxGeometry args={[1.99, .083, .22]} /><meshStandardMaterial color="#67818b" /></mesh>
    </group>)}
    <mesh position={[0, -.25, -.06]}>
      <boxGeometry args={[5.45, .49, 2.85]} />
      <meshStandardMaterial color="#23343b" metalness={.5} roughness={.57} />
    </mesh>
    <mesh position={[0, -.027, -.055]}>
      <boxGeometry args={[5.55, .055, 2.94]} />
      <meshStandardMaterial color="#37434a" metalness={.38} roughness={.75} />
    </mesh>
    <mesh position={[0, -.17, 1.43]}>
      <boxGeometry args={[5.34, .05, .025]} />
      <meshStandardMaterial color="#807051" metalness={.6} roughness={.48} />
    </mesh>
    {[-1.44, 0, 1.44].map(x => <group key={x} position={[x, -.3, 1.43]}>
      <mesh><boxGeometry args={[1.19, .145, .025]} /><meshStandardMaterial color="#17272e" metalness={.45} roughness={.58} /></mesh>
      <mesh position={[0, .032, .027]}><boxGeometry args={[.28, .025, .04]} /><meshStandardMaterial color="#92928a" metalness={.68} roughness={.47} /></mesh>
    </group>)}
    <mesh position={[0, 2.05, -1.32]}>
      <boxGeometry args={[3.9, .09, .27]} />
      <meshStandardMaterial color="#293132" metalness={.5} roughness={.57} />
    </mesh>
    <mesh position={[0, 2.002, -1.32]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[3.67, .20]} />
      <meshBasicMaterial color="#ffdaad" side={2} />
    </mesh>
  </group>;
}
