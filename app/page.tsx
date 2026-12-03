'use client';

import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Text } from '@react-three/drei';
import * as THREE from 'three';

const topics = [
  { id: 'motion', title: 'Mexanik harakat', room: 'Fizika laboratoriyasi' },
  { id: 'force', title: 'Kuch va Nyuton qonunlari', room: 'Fizika laboratoriyasi' },
  { id: 'energy', title: 'Energiya va ish', room: 'Fizika laboratoriyasi' },
  { id: 'electricity', title: 'Elektr toki', room: 'Fizika laboratoriyasi' },
];

function Teacher({ destination, teacherRef }: { destination: [number, number, number]; teacherRef: { current: THREE.Group | null } }) {
  const ref = teacherRef;
  const leftArm = useRef<THREE.Group>(null);
  const rightArm = useRef<THREE.Group>(null);
  const leftLeg = useRef<THREE.Group>(null);
  const rightLeg = useRef<THREE.Group>(null);
  const target = useMemo(() => new THREE.Vector3(...destination), [destination]);
  useFrame(({ clock }, delta) => {
    if (!ref.current) return;
    const distance = ref.current.position.distanceTo(target);
    const walking = distance > 0.14;
    ref.current.position.lerp(target, 1 - Math.exp(-delta * 2.2));
    ref.current.position.y = 0.03 + Math.sin(clock.elapsedTime * 3.2) * 0.025;
    ref.current.rotation.y = THREE.MathUtils.lerp(ref.current.rotation.y, destination[0] < 0 ? Math.PI / 2 : 0, delta * 2);
    const gait = walking ? Math.sin(clock.elapsedTime * 7.5) * 0.42 : Math.sin(clock.elapsedTime * 1.8) * 0.025;
    if (leftArm.current) leftArm.current.rotation.x = gait;
    if (rightArm.current) rightArm.current.rotation.x = -gait;
    if (leftLeg.current) leftLeg.current.rotation.x = -gait;
    if (rightLeg.current) rightLeg.current.rotation.x = gait;
  });
  return <group ref={ref} position={[0, 0, 10]}>
    <mesh position={[0, 1.42, 0]} castShadow><sphereGeometry args={[0.22, 24, 24]} /><meshStandardMaterial color="#d6a77f" roughness={0.7}/></mesh>
    <mesh position={[0, 1.68, 0]} castShadow><sphereGeometry args={[0.225, 24, 16]} /><meshStandardMaterial color="#26344b" roughness={0.85}/></mesh>
    <mesh position={[0, 0.91, 0]} castShadow><capsuleGeometry args={[0.25, 0.58, 5, 12]} /><meshStandardMaterial color="#5141a5" roughness={0.65}/></mesh>
    <group ref={leftArm} position={[-0.29,1.12,0]}>
      <mesh position={[0,-0.24,0]} rotation={[0,0,-0.18]} castShadow><capsuleGeometry args={[0.075,0.48,4,8]}/><meshStandardMaterial color="#d6a77f"/></mesh>
    </group>
    <group ref={rightArm} position={[0.29,1.12,0]}>
      <mesh position={[0,-0.24,0]} rotation={[0,0,0.18]} castShadow><capsuleGeometry args={[0.075,0.48,4,8]}/><meshStandardMaterial color="#d6a77f"/></mesh>
    </group>
    <group ref={leftLeg} position={[-0.13,0.48,0]}>
      <mesh position={[0,-0.2,0]} castShadow><capsuleGeometry args={[0.09,0.42,4,8]}/><meshStandardMaterial color="#202a3b"/></mesh>
    </group>
    <group ref={rightLeg} position={[0.13,0.48,0]}>
      <mesh position={[0,-0.2,0]} castShadow><capsuleGeometry args={[0.09,0.42,4,8]}/><meshStandardMaterial color="#202a3b"/></mesh>
    </group>
    <mesh position={[0,0.61,0.255]}><boxGeometry args={[0.13,0.23,0.025]}/><meshStandardMaterial color="#e5e7eb"/></mesh>
  </group>;
}

function Door({ x, z, label, active = false }: { x:number; z:number; label:string; active?:boolean }) {
  return <group position={[x,0,z]}>
    <mesh position={[0,1.45,0]}><boxGeometry args={[1.8,2.9,0.18]}/><meshStandardMaterial color="#18263a"/></mesh>
    <mesh position={[0,1.35,0.11]}><boxGeometry args={[1.48,2.55,0.08]}/><meshStandardMaterial color={active?'#284c61':'#26344a'} roughness={0.4}/></mesh>
    <mesh position={[0.55,1.3,0.18]}><sphereGeometry args={[0.055,12,12]}/><meshStandardMaterial color="#e9bd69" metalness={0.7}/></mesh>
    <mesh position={[0,3.15,0.03]}><boxGeometry args={[1.85,0.34,0.12]}/><meshStandardMaterial color={active?'#6655d9':'#34445c'}/></mesh>
    <Text position={[0,3.16,0.11]} fontSize={0.12} color="#f4f2ff" anchorX="center" anchorY="middle">{label}</Text>
  </group>;
}

function Bench({ position, color = '#8796a9' }: { position:[number,number,number]; color?:string }) {
  return <group position={position}>
    <mesh position={[0,0.82,0]} castShadow receiveShadow><boxGeometry args={[2.8,0.14,0.85]}/><meshStandardMaterial color={color} metalness={0.25} roughness={0.48}/></mesh>
    {[-1.18,1.18].map(x=><mesh key={x} position={[x,0.39,0]}><boxGeometry args={[0.12,0.78,0.72]}/><meshStandardMaterial color="#34445a" metalness={0.35}/></mesh>)}
  </group>;
}

function PendulumExperiment({ running, resetToken }: { running: boolean; resetToken: number }) {
  const pivot = useRef<THREE.Group>(null);
  const elapsed = useRef(0);
  const previousReset = useRef(resetToken);
  useFrame((_, delta) => {
    if (previousReset.current !== resetToken) {
      elapsed.current = 0;
      previousReset.current = resetToken;
    }
    if (running) elapsed.current += delta;
    if (pivot.current) pivot.current.rotation.z = Math.sin(elapsed.current * 2.15) * 0.48;
  });
  return <group position={[1.8,1.92,-1.6]}>
    <mesh position={[0,0.02,0]}><boxGeometry args={[0.9,0.07,0.08]}/><meshStandardMaterial color="#53657c" metalness={0.65}/></mesh>
    <mesh position={[-0.39,-0.36,0]}><boxGeometry args={[0.055,0.72,0.07]}/><meshStandardMaterial color="#53657c" metalness={0.65}/></mesh>
    <mesh position={[0.39,-0.36,0]}><boxGeometry args={[0.055,0.72,0.07]}/><meshStandardMaterial color="#53657c" metalness={0.65}/></mesh>
    <group ref={pivot}>
      <mesh position={[0,-0.46,0]}><cylinderGeometry args={[0.018,0.018,0.88,12]}/><meshStandardMaterial color="#d9e3ef" metalness={0.82} roughness={0.24}/></mesh>
      <mesh position={[0,-0.94,0]} castShadow><sphereGeometry args={[0.14,24,20]}/><meshStandardMaterial color="#d8b66f" metalness={0.78} roughness={0.22}/></mesh>
    </group>
    <mesh position={[0,-0.02,0.055]}><torusGeometry args={[0.055,0.012,8,24]}/><meshStandardMaterial color="#9ba9bd" metalness={0.8}/></mesh>
    <Text position={[0.62,-0.22,0]} fontSize={0.105} color="#dce8f7" anchorX="left">MAYATNIK</Text>
    <Text position={[0.62,-0.39,0]} fontSize={0.075} color="#9ba9bd" anchorX="left">T = 2π√(l/g)</Text>
  </group>;
}

function LabRoom({ pendulumRunning, resetToken }: { pendulumRunning: boolean; resetToken: number }) {
  return <group position={[-8,0,-5]}>
    <mesh position={[0,1.55,-3]}><boxGeometry args={[8,3.1,0.18]}/><meshStandardMaterial color="#dce5ef"/></mesh>
    <mesh position={[-3.9,1.55,0]}><boxGeometry args={[0.18,3.1,6]}/><meshStandardMaterial color="#cbd7e5"/></mesh>
    <mesh position={[3.9,1.55,0]}><boxGeometry args={[0.18,3.1,6]}/><meshStandardMaterial color="#cbd7e5"/></mesh>
    <mesh position={[0,0.02,0]}><boxGeometry args={[7.8,0.08,6]}/><meshStandardMaterial color="#52647a"/></mesh>
    <Bench position={[-1.8,0, -1.6]}/>
    <Bench position={[1.8,0,-1.6]} color="#788ba0"/>
    <mesh position={[0,1.85,-2.87]}><boxGeometry args={[2.1,1.05,0.06]}/><meshStandardMaterial color="#202e43" emissive="#172b4c" emissiveIntensity={0.35}/></mesh>
    <Text position={[0,1.88,-2.82]} fontSize={0.22} color="#a9d6ff" anchorX="center">FIZIKA LABORATORIYASI</Text>
    <mesh position={[-1.8,1.18,-1.6]}><cylinderGeometry args={[0.16,0.2,0.42,24]}/><meshStandardMaterial color="#7ed8db" transparent opacity={0.72} roughness={0.15}/></mesh>
    <mesh position={[1.8,1.18,-1.6]}><cylinderGeometry args={[0.13,0.17,0.36,24]}/><meshStandardMaterial color="#b3a0ff" transparent opacity={0.72}/></mesh>
    <mesh position={[0,1.18,-1.4]}><boxGeometry args={[0.65,0.42,0.45]}/><meshStandardMaterial color="#26344a" metalness={0.4}/></mesh>
    <PendulumExperiment running={pendulumRunning} resetToken={resetToken}/>
  </group>;
}

function CameraRig({ teacherRef }: { teacherRef: { current: THREE.Group | null } }) {
  const { camera } = useThree();
  useFrame((_, delta) => {
    const teacher = teacherRef.current;
    if (!teacher) return;
    const forward = new THREE.Vector3(0, 0, -1).applyEuler(teacher.rotation).setY(0).normalize();
    const desiredPosition = teacher.position.clone()
      .addScaledVector(forward, -5.6)
      .add(new THREE.Vector3(0, 2.55, 0));
    const lookTarget = teacher.position.clone()
      .addScaledVector(forward, 2.8)
      .add(new THREE.Vector3(0, 1.25, 0));
    camera.position.lerp(desiredPosition, 1 - Math.exp(-delta * 3.2));
    camera.lookAt(lookTarget);
  });
  return null;
}

function CorridorScene({ selected, pendulumRunning, resetToken }: { selected:boolean; pendulumRunning:boolean; resetToken:number }) {
  const destination:[number,number,number] = selected ? [-5.5,0,-3] : [0,0,10];
  const teacherRef = useRef<THREE.Group>(null);
  return <>
    <color attach="background" args={['#101827']}/>
    <fog attach="fog" args={['#101827',18,42]}/>
    <ambientLight intensity={0.7}/>
    <directionalLight position={[2,9,5]} intensity={2.1} castShadow/>
    <pointLight position={[0,3,3]} intensity={1.1} color="#c6bcff"/>
    <mesh position={[0,-0.12,-2]} receiveShadow><boxGeometry args={[8,0.24,34]}/><meshStandardMaterial color="#34445a" roughness={0.7}/></mesh>
    <mesh position={[0,3.25,-2]}><boxGeometry args={[8,0.2,34]}/><meshStandardMaterial color="#dce4ef" roughness={0.85}/></mesh>
    {[-4,4].map(x=><mesh key={x} position={[x,1.6,-2]}><boxGeometry args={[0.18,3.2,34]}/><meshStandardMaterial color="#c9d5e3" roughness={0.9}/></mesh>)}
    {[-13,-8,-3,2,7,12].map((z,i)=><group key={z}>
      <Door x={-3.89} z={z} label={i===2?'FIZIKA LAB':'LAB '+String(i+1).padStart(2,'0')} active={i===2}/>
      <Door x={3.89} z={z} label={'LAB '+String(i+7).padStart(2,'0')}/>
      <mesh position={[0,3.12,z]}><boxGeometry args={[1.2,0.035,0.18]}/><meshStandardMaterial color="#f3d58b" emissive="#f3d58b" emissiveIntensity={0.8}/></mesh>
    </group>)}
    {[-12,-6,0,6,12].map(z=><group key={z}><mesh position={[-2.2,3.05,z]}><boxGeometry args={[1.2,0.045,1.1]}/><meshStandardMaterial color="#fff0c8" emissive="#ffe5ad" emissiveIntensity={0.7}/></mesh><mesh position={[2.2,3.05,z]}><boxGeometry args={[1.2,0.045,1.1]}/><meshStandardMaterial color="#fff0c8" emissive="#ffe5ad" emissiveIntensity={0.7}/></mesh></group>)}
    <LabRoom pendulumRunning={pendulumRunning} resetToken={resetToken}/>
    <Teacher destination={destination} teacherRef={teacherRef}/>
    <CameraRig teacherRef={teacherRef}/>
    <Environment preset="warehouse"/>
  </>;
}

export default function Home() {
  const [query,setQuery] = useState('');
  const [selected,setSelected] = useState(false);
  const [activeTopic,setActiveTopic] = useState<typeof topics[number] | null>(null);
  const [immersive,setImmersive] = useState(false);
  const [pendulumRunning,setPendulumRunning] = useState(true);
  const [pendulumResetToken,setPendulumResetToken] = useState(0);
  const filtered = topics.filter(t=>t.title.toLowerCase().includes(query.toLowerCase()));
  function chooseTopic(topic:typeof topics[number]) { setActiveTopic(topic); setSelected(true); setQuery(topic.title); }
  return <>
    <main className="shell">
      <header className="topbar"><div className="brand"><span className="brand-mark">V</span><span>VIRTUAL <b>LAB</b></span></div><span className="status"><i/> 3D MUHIT TAYYOR</span></header>
      <section className="intro home-intro"><div className="eyebrow">VIRTUAL SCIENCE CAMPUS</div><h1>Bilim sari <span>yo‘l</span>.</h1><p>Fizika va boshqa fanlarni interaktiv 3D tajribalar orqali o‘rganing. Mavzuni tanlang, laboratoriyaga kiring va jarayonni harakatda kuzating.</p>
        <button className="launch-3d" onClick={()=>setImmersive(true)}><span className="launch-icon">▶</span><span><b>Mavzularni 3D formatda o‘rganing</b><small>Interaktiv laboratoriyani ochish</small></span><span className="launch-arrow">↗</span></button>
      </section>
      <footer><span>VIRTUAL LAB · INTERACTIVE SCIENCE</span><span>TAJRIBALAR O‘QITUVCHI NAZORATIDA</span></footer>
    </main>
    {immersive && <section className="immersive" role="dialog" aria-modal="true" aria-label="3D virtual laboratoriya">
      <header className="immersive-top"><div className="brand"><span className="brand-mark">V</span><span>VIRTUAL <b>LAB</b></span></div><div className="immersive-heading"><b>3D MAVZULAR LABORATORIYASI</b><small>Mavzuni tanlang — ustoz laboratoriyaga yo‘l oladi</small></div><button className="exit-3d" onClick={()=>setImmersive(false)} aria-label="Asosiy saytga qaytish">✕ <span>Saytga qaytish</span></button></header>
      <div className="immersive-controls">
        <div className="immersive-search"><label htmlFor="topic-search">MAVZUNI TANLANG</label><input id="topic-search" aria-label="Mavzu qidirish" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Masalan: Mexanik harakat..." />{query && <button className="clear" onClick={()=>{setQuery('');setSelected(false);setActiveTopic(null)}}>Tozalash</button>}</div>
        {query && <div className="immersive-results">{filtered.length ? filtered.map(topic=><button key={topic.id} className="result" onClick={()=>chooseTopic(topic)}><span>{topic.title}</span><small>{topic.room} ↗</small></button>) : <div className="no-results">Bu mavzu hozircha topilmadi.</div>}</div>}
      </div>
      <div className="immersive-stage"><div className="viewport-label">3D KORIDOR · UCHINCHI SHAXS KO‘RINISHI</div><div className="simulation-controls" aria-label="Mayatnik tajribasi boshqaruvi"><span>MAYATNIK</span><button onClick={()=>setPendulumRunning(value=>!value)}>{pendulumRunning ? 'Ⅱ To‘xtatish' : '▶ Davom ettirish'}</button><button onClick={()=>{setPendulumRunning(false);setPendulumResetToken(value=>value+1)}}>↺ Qayta</button></div><Canvas shadows camera={{position:[0,4,16],fov:62}}><CorridorScene selected={selected} pendulumRunning={pendulumRunning} resetToken={pendulumResetToken}/></Canvas><div className="hint">Kamera ustoz ortidan avtomatik kuzatadi · qo‘lda aylantirish va zoom o‘chirilgan</div><div className="teacher-caption"><span className="avatar-dot">U</span><span><b>{selected ? 'Ustoz xonangiz oldida' : 'Ustoz sizni kutmoqda'}</b><small>{activeTopic ? activeTopic.title : 'Mavzuni qidiruvdan tanlang'}</small></span></div></div>
      <div className="immersive-footer"><span>3D TAJRIBA MUHITI</span><span>TAJRIBALAR O‘QITUVCHI NAZORATIDA</span></div>
    </section>}
  </>;
}
