'use client';

import { Canvas } from '@react-three/fiber';
import { Environment, OrbitControls } from '@react-three/drei';

function LabPreview() {
  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight position={[5, 8, 5]} intensity={2} castShadow />
      <mesh position={[0, -0.12, 0]} receiveShadow>
        <boxGeometry args={[12, 0.24, 9]} />
        <meshStandardMaterial color="#273449" roughness={0.82} />
      </mesh>
      <mesh position={[0, 1.45, -4.35]}>
        <boxGeometry args={[12, 3.2, 0.2]} />
        <meshStandardMaterial color="#d8e1ec" roughness={0.9} />
      </mesh>
      <mesh position={[-2.6, 0.8, -1.5]} castShadow>
        <boxGeometry args={[3.2, 0.16, 1.2]} />
        <meshStandardMaterial color="#8b98a8" metalness={0.25} roughness={0.45} />
      </mesh>
      <mesh position={[-2.6, 0.38, -1.5]}>
        <boxGeometry args={[0.16, 0.8, 0.16]} />
        <meshStandardMaterial color="#475569" metalness={0.45} />
      </mesh>
      <mesh position={[2.5, 0.8, -1.5]} castShadow>
        <boxGeometry args={[3.2, 0.16, 1.2]} />
        <meshStandardMaterial color="#8b98a8" metalness={0.25} roughness={0.45} />
      </mesh>
      <mesh position={[2.5, 0.38, -1.5]}>
        <boxGeometry args={[0.16, 0.8, 0.16]} />
        <meshStandardMaterial color="#475569" metalness={0.45} />
      </mesh>
      <Environment preset="warehouse" />
      <OrbitControls makeDefault minDistance={5} maxDistance={18} maxPolarAngle={Math.PI / 2.05} />
    </>
  );
}

export default function Home() {
  return (
    <main className="shell">
      <header className="topbar"><div className="brand"><span className="brand-mark">V</span><span>VIRTUAL <b>LAB</b></span></div><span className="status"><i /> 3D MUHIT</span></header>
      <section className="intro"><div className="eyebrow">INTERACTIVE SCIENCE • 01</div><h1>Ilmni <span>tajriba</span> orqali kashf et.</h1><p>Virtual laboratoriyaga xush kelibsiz. Jihozlarni o‘rganing, tajribalarni kuzating va ilmiy jarayonlarni 3D muhitda sinab ko‘ring.</p></section>
      <section className="viewport"><div className="viewport-label">LABORATORIYA / KO‘RINISH 01</div><Canvas shadows camera={{ position: [9, 7, 11], fov: 48 }}><color attach="background" args={['#111827']} /><LabPreview /></Canvas><div className="hint">Sichqoncha yoki sensorli ekran bilan aylantiring</div></section>
      <footer><span>VIRTUAL LAB · PREVIEW BUILD</span><span>O‘QITUVCHI NAZORATIDAGI TAJRIBALAR</span></footer>
    </main>
  );
}
