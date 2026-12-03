'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Text } from '@react-three/drei';
import * as THREE from 'three';

const topics = [
  { id: 'motion', title: 'Mexanik harakat', room: 'Fizika laboratoriyasi' },
  { id: 'force', title: 'Kuch va Nyuton qonunlari', room: 'Fizika laboratoriyasi' },
  { id: 'energy', title: 'Energiya va ish', room: 'Fizika laboratoriyasi' },
  { id: 'electricity', title: 'Elektr toki', room: 'Fizika laboratoriyasi' },
];

function Teacher({ destination, teacherRef, movement, yaw }: { destination: [number, number, number]; teacherRef: { current: THREE.Group | null }; movement: [number, number]; yaw: number }) {
  const ref = teacherRef;
  const leftArm = useRef<THREE.Group>(null);
  const rightArm = useRef<THREE.Group>(null);
  const leftLeg = useRef<THREE.Group>(null);
  const rightLeg = useRef<THREE.Group>(null);
  const target = useMemo(() => new THREE.Vector3(...destination), [destination]);
  useFrame(({ clock }, delta) => {
    if (!ref.current) return;
    const distance = ref.current.position.distanceTo(target);
    const movingByInput = Math.hypot(movement[0], movement[1]) > 0.08;
    const walking = movingByInput || distance > 0.14;
    ref.current.userData.walking = walking;
    if (distance > 0.14) ref.current.position.lerp(target, 1 - Math.exp(-delta * 2.2));
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    if (movingByInput) {
      const direction = forward.multiplyScalar(movement[1]).add(right.multiplyScalar(movement[0])).normalize();
      ref.current.position.addScaledVector(direction, delta * 2.35);
    }
    ref.current.rotation.y = THREE.MathUtils.damp(ref.current.rotation.y, yaw, 9, delta);
    ref.current.position.y = 0.03 + Math.sin(clock.elapsedTime * 3.2) * 0.025;
    const gait = walking ? Math.sin(clock.elapsedTime * 7.5) * 0.42 : Math.sin(clock.elapsedTime * 1.8) * 0.025;
    if (leftArm.current) leftArm.current.rotation.x = gait;
    if (rightArm.current) rightArm.current.rotation.x = -gait;
    if (leftLeg.current) leftLeg.current.rotation.x = -gait;
    if (rightLeg.current) rightLeg.current.rotation.x = gait;
  });
  return <group ref={ref} position={[0, 0, 10]} visible={false}>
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
  const angle = useRef(0.48);
  const angularVelocity = useRef(0);
  const previousReset = useRef(resetToken);
  const length = 0.94;
  const gravity = 9.81;
  useFrame((_, delta) => {
    if (previousReset.current !== resetToken) {
      angle.current = 0.48;
      angularVelocity.current = 0;
      previousReset.current = resetToken;
    }
    if (running) {
      // Nonlinear ideal-pendulum equation: theta'' = -(g/L) sin(theta).
      // Small fixed substeps keep the numerical integration stable on mobile.
      const steps = Math.max(1, Math.ceil(Math.min(delta, 0.05) / 0.008));
      const dt = Math.min(delta, 0.05) / steps;
      for (let i = 0; i < steps; i++) {
        const acceleration = -(gravity / length) * Math.sin(angle.current);
        angularVelocity.current += acceleration * dt;
        angle.current += angularVelocity.current * dt;
      }
    }
    if (pivot.current) pivot.current.rotation.z = angle.current;
  });
  const smallAnglePeriod = 2 * Math.PI * Math.sqrt(length / gravity);
  return <group position={[1.8,1.92,-1.6]}>
    <mesh position={[0,0.02,0]}><boxGeometry args={[0.9,0.07,0.08]}/><meshStandardMaterial color="#344d59" metalness={0.72} roughness={0.3}/></mesh>
    <mesh position={[-0.39,-0.36,0]}><boxGeometry args={[0.055,0.72,0.07]}/><meshStandardMaterial color="#344d59" metalness={0.72}/></mesh>
    <mesh position={[0.39,-0.36,0]}><boxGeometry args={[0.055,0.72,0.07]}/><meshStandardMaterial color="#344d59" metalness={0.72}/></mesh>
    <group ref={pivot}>
      <mesh position={[0,-length/2,0]}><cylinderGeometry args={[0.014,0.014,length,12]}/><meshStandardMaterial color="#d7e0df" metalness={0.85} roughness={0.25}/></mesh>
      <mesh position={[0,-length,0]} castShadow><sphereGeometry args={[0.14,24,20]}/><meshStandardMaterial color="#c58b42" metalness={0.78} roughness={0.24}/></mesh>
    </group>
    <mesh position={[0,-0.02,0.055]}><torusGeometry args={[0.055,0.012,8,24]}/><meshStandardMaterial color="#a6b9b8" metalness={0.8}/></mesh>
    <Text position={[0.62,-0.22,0]} fontSize={0.105} color="#f0d7a4" anchorX="left">MAYATNIK</Text>
    <Text position={[0.62,-0.39,0]} fontSize={0.075} color="#d4dfdc" anchorX="left">T₀ ≈ {smallAnglePeriod.toFixed(2)} s</Text>
  </group>;
}
function MicroscopeExperiment({ objective, focus, illumination }: { objective:number; focus:number; illumination:number }) {
  const turret = useRef<THREE.Group>(null);
  const stage = useRef<THREE.Group>(null);
  const lamp = useRef<THREE.PointLight>(null);
  const targetAngle = useMemo(() => -((([4,10,40,100].indexOf(objective)) * Math.PI) / 7), [objective]);
  useFrame((_, delta) => {
    if (turret.current) turret.current.rotation.y = THREE.MathUtils.damp(turret.current.rotation.y, targetAngle, 5, delta);
    if (stage.current) stage.current.position.y = THREE.MathUtils.damp(stage.current.position.y, -0.52 + (focus / 100) * 0.12, 5, delta);
    if (lamp.current) lamp.current.intensity = THREE.MathUtils.damp(lamp.current.intensity, illumination / 100 * 2.4, 5, delta);
  });
  return <group position={[-1.8,1.6,-1.6]}>
    <mesh position={[0,-0.72,0]} rotation={[0,0,-0.04]} castShadow><boxGeometry args={[0.9,0.12,0.62]}/><meshStandardMaterial color="#34445a" metalness={0.68} roughness={0.3}/></mesh>
    <mesh position={[0.16,-0.62,-0.02]} rotation={[0,0,-0.12]} castShadow><boxGeometry args={[0.14,1.18,0.15]}/><meshStandardMaterial color="#73849a" metalness={0.82} roughness={0.24}/></mesh>
    <mesh position={[0.1,-0.02,0.02]} rotation={[0,0,-0.12]} castShadow><boxGeometry args={[0.62,0.14,0.16]}/><meshStandardMaterial color="#53657c" metalness={0.8}/></mesh>
    <mesh position={[0.02,0.42,0.02]} rotation={[0,0,-0.12]} castShadow><cylinderGeometry args={[0.13,0.17,0.72,24]}/><meshStandardMaterial color="#52677f" metalness={0.84} roughness={0.22}/></mesh>
    <mesh position={[-0.025,0.81,0.02]} rotation={[0,0,-0.12]}><cylinderGeometry args={[0.18,0.14,0.12,24]}/><meshStandardMaterial color="#1c293b" metalness={0.55}/></mesh>
    <mesh position={[-0.025,0.89,0.02]} rotation={[0,0,-0.12]}><cylinderGeometry args={[0.12,0.12,0.08,24]}/><meshStandardMaterial color="#a9d8f2" metalness={0.25} roughness={0.12} transparent opacity={0.8}/></mesh>
    <group ref={turret} position={[-0.02,-0.06,0.02]}>
      {[0,1,2,3].map((index)=><group key={index} rotation={[0,index*Math.PI/2,0]}>
        <mesh position={[0,-0.23,0.24]} rotation={[0.12,0,0]}><cylinderGeometry args={[0.045,0.065,0.28,16]}/><meshStandardMaterial color="#aab7c7" metalness={0.9} roughness={0.2}/></mesh>
        <mesh position={[0,-0.39,0.24]}><cylinderGeometry args={[0.052,0.052,0.06,16]}/><meshStandardMaterial color="#8ed8f2" emissive="#3c9bbd" emissiveIntensity={0.18}/></mesh>
      </group>)}
    </group>
    <group ref={stage} position={[0,-0.12,0.02]}>
      <mesh position={[0,0,0]} castShadow><boxGeometry args={[0.72,0.075,0.52]}/><meshStandardMaterial color="#202e43" metalness={0.65}/></mesh>
      <mesh position={[0,0.045,0]}><boxGeometry args={[0.28,0.012,0.2]}/><meshStandardMaterial color="#8ec9d9" transparent opacity={0.72} roughness={0.12}/></mesh>
      <mesh position={[0,0.055,0]}><circleGeometry args={[0.075,32]}/><meshBasicMaterial color="#d4a7ff" transparent opacity={0.65}/></mesh>
      {[-0.26,0.26].map(x=><mesh key={x} position={[x,0.055,0]}><boxGeometry args={[0.035,0.035,0.22]}/><meshStandardMaterial color="#b5c2d3" metalness={0.75}/></mesh>)}
    </group>
    <mesh position={[0,-0.27,0.02]}><cylinderGeometry args={[0.16,0.19,0.2,24]}/><meshStandardMaterial color="#28384d" metalness={0.7}/></mesh>
    <pointLight ref={lamp} position={[0,-0.7,0.02]} color="#a8e8ff" intensity={illumination/100*2.4} distance={1.8}/>
    <mesh position={[0,-0.62,0.02]}><cylinderGeometry args={[0.12,0.1,0.025,24]}/><meshBasicMaterial color="#a8e8ff" transparent opacity={illumination/180}/></mesh>
    <mesh position={[0.48,-0.45,0.04]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[0.09,0.09,0.09,20]}/><meshStandardMaterial color="#9aaabd" metalness={0.8}/></mesh>
    <Text position={[0.55,-0.63,0.08]} fontSize={0.07} color="#dce8f7" anchorX="left">MICROSCOPE</Text>
  </group>;
}

function LabRoom({ pendulumRunning, resetToken, microscopeObjective, microscopeFocus, microscopeLight }: { pendulumRunning: boolean; resetToken: number; microscopeObjective:number; microscopeFocus:number; microscopeLight:number }) {
  return <group position={[-8,0,-5]}>
    {/* Warm neutral walls, deep teal lower panels and a durable slate floor. */}
    <mesh position={[0,1.55,-3]}><boxGeometry args={[8,3.1,0.18]}/><meshStandardMaterial color="#d9e2dc" roughness={0.92}/></mesh>
    <mesh position={[0,0.78,-2.88]}><boxGeometry args={[7.72,1.45,0.035]}/><meshStandardMaterial color="#526e70" roughness={0.86}/></mesh>
    <mesh position={[-3.9,1.55,0]}><boxGeometry args={[0.18,3.1,6]}/><meshStandardMaterial color="#d2ddd7" roughness={0.9}/></mesh>
    <mesh position={[3.9,1.55,0]}><boxGeometry args={[0.18,3.1,6]}/><meshStandardMaterial color="#d2ddd7" roughness={0.9}/></mesh>
    <mesh position={[0,0.02,0]} receiveShadow><boxGeometry args={[7.8,0.08,6]}/><meshStandardMaterial color="#65777a" roughness={0.78}/></mesh>
    {/* Ceiling and practical light fixtures. */}
    <mesh position={[0,3.12,0]}><boxGeometry args={[7.8,0.12,5.9]}/><meshStandardMaterial color="#e8ece5" roughness={0.95}/></mesh>
    {[-2.2,2.2].map(x=><group key={x}>
      <mesh position={[x,3.035,0]}><boxGeometry args={[0.95,0.035,1.45]}/><meshStandardMaterial color="#f4e8c9" emissive="#f4e8c9" emissiveIntensity={0.22}/></mesh>
      <pointLight position={[x,2.85,0]} color="#fff0d2" intensity={0.55} distance={5}/>
    </group>)}
    {/* Storage cabinets and glass-front equipment cupboards on the side walls. */}
    {[-1.85,0.15,2.05].map((z,i)=><group key={z} position={[-3.48,0,z]}>
      <mesh position={[0,0.58,0]} castShadow><boxGeometry args={[0.62,1.16,1.55]}/><meshStandardMaterial color={i===1?"#34585a":"#405f60"} roughness={0.58}/></mesh>
      <mesh position={[0.322,0.62,0]}><boxGeometry args={[0.018,0.92,1.34]}/><meshStandardMaterial color="#9db7ad" metalness={0.18} roughness={0.32}/></mesh>
      {[-0.42,0.42].map(d=><mesh key={d} position={[0.34,0.62,d]}><boxGeometry args={[0.025,0.86,0.018]}/><meshStandardMaterial color="#d2ded4" metalness={0.35}/></mesh>)}
      <mesh position={[0.36,0.58,0.59]}><sphereGeometry args={[0.035,12,12]}/><meshStandardMaterial color="#c99b55" metalness={0.75}/></mesh>
      <mesh position={[0,1.19,0]}><boxGeometry args={[0.7,0.07,1.62]}/><meshStandardMaterial color="#293f43" roughness={0.55}/></mesh>
    </group>)}
    {/* High windows with restrained daylight on the opposite wall. */}
    {[-1.75,0.25,2.1].map(z=><group key={z} position={[3.79,2.05,z]}>
      <mesh><boxGeometry args={[0.035,1.25,1.45]}/><meshStandardMaterial color="#a9c8c5" roughness={0.28} metalness={0.12}/></mesh>
      <mesh position={[-0.025,0,0]}><boxGeometry args={[0.025,1.34,1.54]}/><meshStandardMaterial color="#f0eee2" roughness={0.55}/></mesh>
      <mesh position={[-0.045,0,0]}><boxGeometry args={[0.035,0.045,1.48]}/><meshStandardMaterial color="#607b78" metalness={0.45}/></mesh>
      <mesh position={[-0.045,0,0]}><boxGeometry args={[0.035,1.28,0.045]}/><meshStandardMaterial color="#607b78" metalness={0.45}/></mesh>
    </group>)}
    {/* Teaching board and labeled wall panel. */}
    <mesh position={[0,1.92,-2.82]}><boxGeometry args={[2.35,1.02,0.07]}/><meshStandardMaterial color="#244447" roughness={0.72}/></mesh>
    <mesh position={[0,2.48,-2.78]}><boxGeometry args={[2.48,0.07,0.1]}/><meshStandardMaterial color="#bd9556" metalness={0.42}/></mesh>
    <Text position={[0,2.02,-2.77]} fontSize={0.2} color="#e7e4cf" anchorX="center">FIZIKA LABORATORIYASI</Text>
    <Text position={[0,1.72,-2.77]} fontSize={0.085} color="#b9d1c6" anchorX="center">TAJRIBA · KUZATISH · O‘LCHASH</Text>
    {/* Work benches with matching steel frames. */}
    <Bench position={[-1.8,0,-1.6]} color="#9b8b70"/>
    <Bench position={[1.8,0,-1.6]} color="#9b8b70"/>
    <mesh position={[-1.8,1.18,-1.6]}><cylinderGeometry args={[0.16,0.2,0.42,24]}/><meshStandardMaterial color="#79a9a1" transparent opacity={0.82} roughness={0.2}/></mesh>
    <mesh position={[1.8,1.18,-1.6]}><cylinderGeometry args={[0.13,0.17,0.36,24]}/><meshStandardMaterial color="#c18d52" transparent opacity={0.82}/></mesh>
    <mesh position={[0,1.18,-1.4]}><boxGeometry args={[0.65,0.42,0.45]}/><meshStandardMaterial color="#344c50" metalness={0.32} roughness={0.55}/></mesh>
    <PendulumExperiment running={pendulumRunning} resetToken={resetToken}/>
    <MicroscopeExperiment objective={microscopeObjective} focus={microscopeFocus} illumination={microscopeLight}/>
  </group>;
}
function CameraRig({ teacherRef, yaw }: { teacherRef: { current: THREE.Group | null }; yaw: number }) {
  const { camera } = useThree();
  useFrame(({ clock }, delta) => {
    const teacher = teacherRef.current;
    if (!teacher) return;
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const walking = teacher.userData.walking ? Math.abs(Math.sin(clock.elapsedTime * 7.5)) : 0;
    const headBob = walking * 0.018;
    const eyePosition = teacher.position.clone().add(new THREE.Vector3(0, 1.62 + headBob, 0));
    const lookTarget = eyePosition.clone().addScaledVector(forward, 5).add(new THREE.Vector3(0, -0.06, 0));
    camera.position.lerp(eyePosition, 1 - Math.exp(-delta * 8));
    camera.lookAt(lookTarget);
  });
  return null;
}

function CorridorScene({ selected, pendulumRunning, resetToken, microscopeObjective, microscopeFocus, microscopeLight, movement, yaw }: { selected:boolean; pendulumRunning:boolean; resetToken:number; microscopeObjective:number; microscopeFocus:number; microscopeLight:number; movement:[number,number]; yaw:number }) {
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
    <LabRoom pendulumRunning={pendulumRunning} resetToken={resetToken} microscopeObjective={microscopeObjective} microscopeFocus={microscopeFocus} microscopeLight={microscopeLight}/>
    <Teacher destination={destination} teacherRef={teacherRef} movement={movement} yaw={yaw}/>
    <CameraRig teacherRef={teacherRef} yaw={yaw}/>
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
  const [microscopeObjective,setMicroscopeObjective] = useState(10);
  const [microscopeFocus,setMicroscopeFocus] = useState(50);
  const [microscopeLight,setMicroscopeLight] = useState(65);
  const [movement,setMovement] = useState<[number,number]>([0,0]);
  const [yaw,setYaw] = useState(0);
  const dragRef = useRef<{x:number;y:number}|null>(null);
  useEffect(() => {
    const keys = new Set<string>();
    const update = () => setMovement([
      (keys.has('a') || keys.has('arrowleft') ? -1 : 0) + (keys.has('d') || keys.has('arrowright') ? 1 : 0),
      (keys.has('w') || keys.has('arrowup') ? 1 : 0) + (keys.has('s') || keys.has('arrowdown') ? -1 : 0)
    ]);
    const down = (event: KeyboardEvent) => { const key = event.key.toLowerCase(); if (['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)) { keys.add(key); update(); } };
    const up = (event: KeyboardEvent) => { keys.delete(event.key.toLowerCase()); update(); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);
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
      <div className="immersive-stage" onPointerDown={event=>{ if ((event.target as HTMLElement).closest('button, input, select, label')) return; dragRef.current={x:event.clientX,y:event.clientY}; }} onPointerMove={event=>{ if(!dragRef.current) return; const dx=event.clientX-dragRef.current.x; dragRef.current={x:event.clientX,y:event.clientY}; setYaw(value=>value-dx*0.004); }} onPointerUp={()=>{dragRef.current=null;}} onPointerCancel={()=>{dragRef.current=null;}}><div className="viewport-label">BIRINCHI SHAXS · USTOZ KO‘ZI BILAN</div><div className="simulation-controls" aria-label="Tajriba boshqaruvi"><div className="sim-control-group"><span>MAYATNIK</span><button onClick={()=>setPendulumRunning(value=>!value)}>{pendulumRunning ? 'Ⅱ' : '▶'}</button><button onClick={()=>{setPendulumRunning(false);setPendulumResetToken(value=>value+1)}}>↺</button></div><div className="sim-control-group microscope-controls"><span>MIKROSKOP</span><select aria-label="Obyektiv kattalashtirishi" value={microscopeObjective} onChange={event=>setMicroscopeObjective(Number(event.target.value))}><option value={4}>4×</option><option value={10}>10×</option><option value={40}>40×</option><option value={100}>100×</option></select><label title="Fokus"><small>F</small><input aria-label="Mikroskop fokus sozlamasi" type="range" min="0" max="100" value={microscopeFocus} onChange={event=>setMicroscopeFocus(Number(event.target.value))}/></label><label title="Yoritish"><small>☼</small><input aria-label="Mikroskop yoritishi" type="range" min="0" max="100" value={microscopeLight} onChange={event=>setMicroscopeLight(Number(event.target.value))}/></label></div></div><Canvas shadows camera={{position:[0,1.62,10],fov:76}}><CorridorScene selected={selected} pendulumRunning={pendulumRunning} resetToken={pendulumResetToken} microscopeObjective={microscopeObjective} microscopeFocus={microscopeFocus} microscopeLight={microscopeLight} movement={movement} yaw={yaw}/></Canvas><div className="move-pad" aria-label="Yurish boshqaruvi"><button aria-label="Oldinga yurish" onPointerDown={()=>setMovement([0,1])} onPointerUp={()=>setMovement([0,0])} onPointerLeave={()=>setMovement([0,0])}>▲</button><button aria-label="Chapga yurish" onPointerDown={()=>setMovement([-1,0])} onPointerUp={()=>setMovement([0,0])} onPointerLeave={()=>setMovement([0,0])}>◀</button><button aria-label="Orqaga yurish" onPointerDown={()=>setMovement([0,-1])} onPointerUp={()=>setMovement([0,0])} onPointerLeave={()=>setMovement([0,0])}>▼</button><button aria-label="O‘ngga yurish" onPointerDown={()=>setMovement([1,0])} onPointerUp={()=>setMovement([0,0])} onPointerLeave={()=>setMovement([0,0])}>▶</button></div><div className="hint">Ekranni suring — qarash · joystick — yurish · kompyuterda WASD</div><div className="teacher-caption"><span className="avatar-dot">●</span><span><b>{selected ? 'Laboratoriyaga kirish' : 'Koridorni kuzatish'}</b><small>{activeTopic ? activeTopic.title : 'Ustoz nigohi · real ko‘rish nuqtasi'}</small></span></div></div>
      <div className="immersive-footer"><span>3D TAJRIBA MUHITI</span><span>TAJRIBALAR O‘QITUVCHI NAZORATIDA</span></div>
    </section>}
  </>;
}
