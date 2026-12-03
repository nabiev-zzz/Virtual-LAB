'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Html, Line, PerformanceMonitor, Text } from '@react-three/drei';
import * as THREE from 'three';
import { PHYSICS_DT, GRAVITY, rk4InclineStep, rk4ProjectileStep, type MotionState, type ProjectileState } from '../lib/physics/mechanics';
import { getPhysicsSnapshot, publishPhysicsSample, resetPhysicsSamples, subscribePhysics, type ExperimentId } from '../lib/physics/telemetry';
import { inclineAcceleration } from '../lib/physics/mechanics';

const topics = [
  { id: 'motion', title: 'Mexanik harakat', room: 'Mexanika laboratoriyasi' },
];

function isWalkablePosition(x: number, z: number) {
  const inCorridor = x >= -3.72 && x <= 3.72 && z >= -18.7 && z <= 14.7;
  const inDoorway = x >= -4.72 && x <= -3.28 && z >= -3.96 && z <= -2.04;
  const inLab = x >= -11.68 && x <= -4.32 && z >= -7.68 && z <= -2.32;
  if (!inCorridor && !inDoorway && !inLab) return false;
  if (inLab) {
    const stationBenches = [[-10,-6.15],[-8,-6.15],[-10,-3.85],[-6.2,-3.85]] as const;
    const onBench = stationBenches.some(([cx,cz]) => Math.abs(x-cx)<0.92 && Math.abs(z-cz)<0.83);
    const cabinet = x > -4.99 && x < -4.05 && z > -7.16 && z < -4.74;
    const safetyCorner = x > -4.96 && x < -4.36 && z > -7.62 && z < -7.02;
    if (onBench || cabinet || safetyCorner) return false;
  }
  return true;
}

function Teacher({ destination, teacherRef, movement, yaw }: { destination: [number, number, number]; teacherRef: { current: THREE.Group | null }; movement: [number, number]; yaw: number }) {
  const ref = teacherRef;
  const leftArm = useRef<THREE.Group>(null);
  const rightArm = useRef<THREE.Group>(null);
  const leftLeg = useRef<THREE.Group>(null);
  const rightLeg = useRef<THREE.Group>(null);
  const target = useMemo(() => new THREE.Vector3(...destination), [destination]);
  const previousLabTarget = useRef(destination[0] < -4);
  const manualControl = useRef(false);
  useFrame(({ clock }, delta) => {
    if (!ref.current) return;
    const position = ref.current.position;
    const isLabDestination = destination[0] < -4;
    if (previousLabTarget.current !== isLabDestination) {
      ref.current.userData.routeStage = 0;
      manualControl.current = false;
      previousLabTarget.current = isLabDestination;
    }
    const movingByInput = Math.hypot(movement[0], movement[1]) > 0.08;
    const speed = 2.35;
    let walking = movingByInput;
    if (movingByInput) {
      // Once the learner takes control, never auto-walk back to the original waypoint.
      manualControl.current = true;
      const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const direction = forward.multiplyScalar(movement[1]).add(right.multiplyScalar(movement[0])).normalize();
      const step = speed * Math.min(delta, 0.05);
      const nextX = position.x + direction.x * step;
      const nextZ = position.z + direction.z * step;
      if (isWalkablePosition(nextX, position.z)) position.x = nextX;
      if (isWalkablePosition(position.x, nextZ)) position.z = nextZ;
    } else if (!manualControl.current) {
      // Auto navigation is only for the initial trip to/from the selected room.
      const routeStage = ref.current.userData.routeStage ?? 0;
      const needsExitRoute = !isLabDestination && position.x < -4.2 && routeStage === 0;
      const waypoint = (isLabDestination || needsExitRoute) && routeStage === 0
        ? new THREE.Vector3(0, 0, -3)
        : target;
      const dx = waypoint.x - position.x;
      const dz = waypoint.z - position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 0.14) {
        walking = true;
        const step = Math.min(distance, speed * delta);
        const nextX = position.x + (dx / distance) * step;
        const nextZ = position.z + (dz / distance) * step;
        if (isWalkablePosition(nextX, position.z)) position.x = nextX;
        if (isWalkablePosition(position.x, nextZ)) position.z = nextZ;
      } else if ((isLabDestination || needsExitRoute) && routeStage === 0) {
        ref.current.userData.routeStage = 1;
      }
    } else {
      // Manual movement released: remain exactly where the learner stopped.
      walking = false;
    }
    ref.current.userData.walking = walking;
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
  return <group position={[x,0,z]} rotation={[0,Math.PI/2,0]}>
    <mesh position={[-0.84,1.45,0]}><boxGeometry args={[0.12,2.9,0.18]}/><meshStandardMaterial color="#18263a"/></mesh>
    <mesh position={[0.84,1.45,0]}><boxGeometry args={[0.12,2.9,0.18]}/><meshStandardMaterial color="#18263a"/></mesh>
    <mesh position={[0,2.88,0]}><boxGeometry args={[1.8,0.12,0.18]}/><meshStandardMaterial color={active?'#6655d9':'#34445c'}/></mesh>
    {active ? <group position={[-0.76,0,0.1]} rotation={[0,Math.PI/2,0]}>
      <mesh position={[0.76,1.35,0]}><boxGeometry args={[1.48,2.55,0.08]}/><meshStandardMaterial color="#284c61" roughness={0.4}/></mesh>
      <mesh position={[1.34,1.3,0.07]}><sphereGeometry args={[0.055,12,12]}/><meshStandardMaterial color="#e9bd69" metalness={0.7}/></mesh>
    </group> : <>
      <mesh position={[0,1.35,0.11]}><boxGeometry args={[1.48,2.55,0.08]}/><meshStandardMaterial color="#26344a" roughness={0.4}/></mesh>
      <mesh position={[0.55,1.3,0.18]}><sphereGeometry args={[0.055,12,12]}/><meshStandardMaterial color="#e9bd69" metalness={0.7}/></mesh>
    </>}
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

function LabStool({ position }: { position:[number,number,number] }) {
  return <group position={position}>
    <mesh position={[0,0.48,0]} castShadow><cylinderGeometry args={[0.27,0.29,0.09,28]}/><meshStandardMaterial color="#8b6848" roughness={0.62}/></mesh>
    {[0,1,2,3].map(i=><mesh key={i} position={[Math.cos(i*Math.PI/2)*0.19,0.23,Math.sin(i*Math.PI/2)*0.19]}><cylinderGeometry args={[0.025,0.035,0.44,10]}/><meshStandardMaterial color="#46515c" metalness={0.72}/></mesh>)}
    <mesh position={[0,0.12,0]}><cylinderGeometry args={[0.21,0.21,0.035,20]}/><meshStandardMaterial color="#46515c" metalness={0.7}/></mesh>
  </group>;
}

function StationBench({ position, tone = '#f1f3f4' }: { position:[number,number,number]; tone?:string }) {
  return <group position={position}>
    <mesh position={[0,0.9,0]} castShadow receiveShadow><boxGeometry args={[1.8,0.12,1.5]}/><meshStandardMaterial color={tone} metalness={0.08} roughness={0.34}/></mesh>
    {[-0.81,0.81].map(x=>[-0.66,0.66].map(z=><mesh key={x+':'+z} position={[x,0.43,z]} castShadow><boxGeometry args={[0.055,0.86,0.055]}/><meshStandardMaterial color='#87939b' metalness={0.82} roughness={0.25}/></mesh>))}
    <mesh position={[0,0.28,0]}><boxGeometry args={[1.62,0.055,1.32]}/><meshStandardMaterial color='#687681' metalness={0.78} roughness={0.3}/></mesh>
    {[-0.745,0.745].map(z=><mesh key={z} position={[0,0.825,z]}><boxGeometry args={[1.68,0.018,0.018]}/><meshStandardMaterial color='#37c4f7' emissive='#159ce8' emissiveIntensity={1.1}/></mesh>)}
  </group>;
}
function InclineExperiment({ canControl, active }: { canControl:boolean; active:boolean }) {
  const [angle, setAngle] = useState(20);
  const [friction, setFriction] = useState(0.04);
  const [running, setRunning] = useState(false);
  useEffect(()=>{if(!canControl || !active)setRunning(false);},[canControl,active]);
  const [elapsed, setElapsed] = useState(0);
  const cartRef = useRef<THREE.Group>(null);
  const stateRef = useRef<MotionState>({ position: 0, velocity: 0 });
  const accumulator = useRef(0);
  const telemetryClock = useRef(0);
  const angleRadians = THREE.MathUtils.degToRad(angle);
  const theoreticalAcceleration = Math.max(0, GRAVITY * (Math.sin(angleRadians) - friction * Math.cos(angleRadians)));
  useFrame((_, delta) => {
    if (!running) return;
    accumulator.current += Math.min(delta, 0.05);
    let steps = 0;
    while (accumulator.current >= PHYSICS_DT && steps < 12) {
      stateRef.current = rk4InclineStep(stateRef.current, PHYSICS_DT, {
        angleRadians,
        frictionCoefficient: friction,
        massKg: 0.45,
        quadraticDrag: 0.012,
      });
      accumulator.current -= PHYSICS_DT;
      steps += 1;
      if (stateRef.current.position >= 0.96) {
        stateRef.current = { position: 0.96, velocity: 0 };
        setRunning(false);
        break;
      }
    }
    if (cartRef.current) {
      cartRef.current.position.x = -0.48 + stateRef.current.position;
      cartRef.current.position.y = 0.16;
    }
    telemetryClock.current += Math.min(delta, 0.05);
    if (telemetryClock.current >= 0.1) {
      telemetryClock.current = 0;
      const measuredA = inclineAcceleration(stateRef.current.velocity, { angleRadians, frictionCoefficient:friction, massKg:0.45, quadraticDrag:0.012 });
      publishPhysicsSample('incline', { time:elapsed + steps*PHYSICS_DT, s:stateRef.current.position, v:stateRef.current.velocity, a:measuredA, theoreticalA:theoreticalAcceleration });
    }
    setElapsed(value => value + steps * PHYSICS_DT);
  });
  const reset = () => {
    stateRef.current = { position: 0, velocity: 0 };
    accumulator.current = 0;
    if (cartRef.current) cartRef.current.position.set(-0.48, 0.16, 0);
    setElapsed(0);
    telemetryClock.current = 0;
    resetPhysicsSamples('incline');
    setRunning(false);
  };
  useEffect(() => { reset(); }, [angle, friction]);
  const measuredAcceleration = stateRef.current.velocity > 0.001 && elapsed > 0
    ? stateRef.current.velocity / elapsed
    : 0;
  const error = theoreticalAcceleration > 0.001 && measuredAcceleration > 0
    ? Math.abs(measuredAcceleration - theoreticalAcceleration) / theoreticalAcceleration * 100
    : 0;
  return <group position={[-2.6,0.96,-0.55]}>
    <mesh position={[0,0.035,0]} castShadow><boxGeometry args={[1.45,0.07,0.38]}/><meshStandardMaterial color="#b18b5e" roughness={0.58}/></mesh>
    <group rotation={[0,0,-angleRadians]} position={[-0.03,0.13,0]}>
      <mesh position={[0,0.035,0]} castShadow><boxGeometry args={[1.28,0.055,0.28]}/><meshStandardMaterial color="#c9a879" roughness={0.55}/></mesh>
      <mesh position={[0,0.075,-0.12]}><boxGeometry args={[1.2,0.018,0.018]}/><meshStandardMaterial color="#8796a5" metalness={0.78} roughness={0.28}/></mesh>
      <mesh position={[0,0.075,0.12]}><boxGeometry args={[1.2,0.018,0.018]}/><meshStandardMaterial color="#8796a5" metalness={0.78} roughness={0.28}/></mesh>
      <group ref={cartRef} position={[-0.48,0.16,0]}>
        <mesh castShadow><boxGeometry args={[0.24,0.13,0.2]}/><meshStandardMaterial color="#d6a24f" metalness={0.48} roughness={0.3}/></mesh>
        <mesh position={[0,0.078,0]}><cylinderGeometry args={[0.025,0.025,0.025,16]}/><meshStandardMaterial color="#313b48" metalness={0.7}/></mesh>
        <mesh position={[0.13,0.06,0]} rotation={[0,0,-Math.PI/2]}><coneGeometry args={[0.035,0.15,12]}/><meshBasicMaterial color="#39c8f2"/></mesh>
      </group>
    </group>
    <mesh position={[0.38,0.09,0]}><boxGeometry args={[0.08,0.18,0.08]}/><meshStandardMaterial color="#596b7b" metalness={0.7}/></mesh>
    <mesh position={[0.38,0.2,0]}><cylinderGeometry args={[0.13,0.13,0.025,20]}/><meshStandardMaterial color="#d1d9df" metalness={0.8}/></mesh>
    {active && <Html position={[4.18,1.16,-2.25]} center distanceFactor={1.5} transform occlude>
      <fieldset disabled={!canControl} style={{border:0,padding:0,margin:0,minWidth:0}}>
      <div className="monitor-controls" style={{width:205,padding:11,borderRadius:12,background:'rgba(12,25,39,.96)',border:'1px solid #4c8094',color:'#edf6fa',fontFamily:'Inter,Arial,sans-serif',boxShadow:'0 10px 28px #0008'}}>
        <div style={{fontSize:11,fontWeight:800,letterSpacing:1,marginBottom:8}}>Qiya tekislik · RK4</div>
        <label style={{display:'flex',justifyContent:'space-between',fontSize:10,marginBottom:4}}>Burchak <b>{angle}°</b></label>
        <input aria-label="Qiya tekislik burchagi" type="range" min="5" max="40" step="1" value={angle} onChange={e=>setAngle(Number(e.target.value))} style={{width:'100%',accentColor:'#55c8df'}}/>
        <label style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:7,marginBottom:4}}>Ishqalanish μ <b>{friction.toFixed(2)}</b></label>
        <input aria-label="Ishqalanish koeffitsiyenti" type="range" min="0" max="0.3" step="0.01" value={friction} onChange={e=>setFriction(Number(e.target.value))} style={{width:'100%',accentColor:'#55c8df'}}/>
        <div style={{display:'flex',gap:6,marginTop:9}}>
          <button onClick={()=>setRunning(v=>!v)} style={{flex:1,padding:'7px 8px',border:0,borderRadius:7,background:'#1e8293',color:'white',fontWeight:700,fontSize:11}}>{running?'Pauza':'Boshlash'}</button>
          <button onClick={reset} style={{padding:'7px 10px',border:'1px solid #567181',borderRadius:7,background:'#203548',color:'white',fontSize:11}}>Qayta</button>
        </div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:5,marginTop:9,fontSize:10}}>
          <span style={{color:'#a7bfca'}}>t = {elapsed.toFixed(2)} s</span><b style={{textAlign:'right'}}>{stateRef.current.velocity.toFixed(2)} m/s</b>
          <span style={{color:'#a7bfca'}}>a nazariy</span><b style={{textAlign:'right'}}>{theoreticalAcceleration.toFixed(2)} m/s²</b>
          <span style={{color:'#a7bfca'}}>a o‘lchangan</span><b style={{textAlign:'right'}}>{measuredAcceleration.toFixed(2)} m/s²</b>
          <span style={{color:'#a7bfca'}}>Xatolik</span><b style={{textAlign:'right'}}>{error.toFixed(1)}%</b>
        </div>
        <div style={{fontSize:8,color:'#7f9baa',marginTop:7}}>g = 9.81 m/s² · dt = 1/240 s · RK4</div>
      </div>
      </fieldset>
    </Html>}
  </group>;
}

function AirTrackExperiment({ canControl, active }: { canControl:boolean; active:boolean }) {
  const [running,setRunning] = useState(false);
  useEffect(()=>{if(!canControl || !active)setRunning(false);},[canControl,active]);
  const [initialSpeed,setInitialSpeed] = useState(0.8);
  const [elapsed,setElapsed] = useState(0);
  const cart=useRef<THREE.Group>(null);
  const secondCart=useRef<THREE.Group>(null);
  const state=useRef<MotionState>({position:0,velocity:0});
  const secondState=useRef<MotionState>({position:0,velocity:0});
  const accumulator=useRef(0);
  const telemetryClock=useRef(0);
  const [collisions,setCollisions]=useState(0);
  const collided=useRef(false);
  useFrame((_,delta)=>{
    if(!running)return;
    accumulator.current+=Math.min(delta,0.05);
    let steps=0;
    while(accumulator.current>=PHYSICS_DT&&steps<12){
      state.current=rk4InclineStep(state.current,PHYSICS_DT,{angleRadians:0,frictionCoefficient:0.002,massKg:0.45,quadraticDrag:0.001});
      if(state.current.position>0.53&&!collided.current){
        const incoming=state.current.velocity;
        const restitution=0.72;
        state.current={position:0.53,velocity:incoming*(1-restitution)/2};
        secondState.current={position:0,velocity:incoming*(1+restitution)/2};
        collided.current=true;
        setCollisions(value=>value+1);
      }
      if(collided.current&&secondState.current.velocity>0){
        secondState.current=rk4InclineStep(secondState.current,PHYSICS_DT,{angleRadians:0,frictionCoefficient:0.002,massKg:0.45,quadraticDrag:0.001});
        if(secondCart.current)secondCart.current.position.x=0.15+secondState.current.position;
      }
      if(state.current.position<0){state.current={position:0,velocity:0};setRunning(false);}
      if(state.current.position>1.35){state.current={position:1.35,velocity:0};setRunning(false);}
      accumulator.current-=PHYSICS_DT;steps++;
    }
    if(cart.current)cart.current.position.x=-0.68+state.current.position;
    telemetryClock.current+=Math.min(delta,0.05);
    if(telemetryClock.current>=0.1){telemetryClock.current=0;publishPhysicsSample('air-track',{time:elapsed+steps*PHYSICS_DT,s:state.current.position,v:state.current.velocity,a:-0.002*GRAVITY,theoreticalA:0});}
    if(steps>0)setElapsed(value=>value+steps*PHYSICS_DT);
  });
  const reset=()=>{state.current={position:0,velocity:0};secondState.current={position:0,velocity:0};accumulator.current=0;telemetryClock.current=0;resetPhysicsSamples('air-track');collided.current=false;if(cart.current)cart.current.position.x=-0.68;if(secondCart.current)secondCart.current.position.x=0.15;setElapsed(0);setCollisions(0);setRunning(false);};
  const start=()=>{if(state.current.velocity===0&&state.current.position===0)state.current.velocity=initialSpeed;setRunning(value=>!value);};
  return <group position={[-0.15,0.96,-0.55]}>
    <mesh position={[0,0.045,0]} castShadow><boxGeometry args={[1.75,0.09,0.24]}/><meshStandardMaterial color="#53677b" metalness={0.72} roughness={0.28}/></mesh>
    <mesh position={[0,0.098,0]}><boxGeometry args={[1.65,0.018,0.055]}/><meshStandardMaterial color="#c1ccd3" metalness={0.88}/></mesh>
    <group ref={cart} position={[-0.68,0.18,0]}>
      <mesh castShadow><boxGeometry args={[0.3,0.13,0.2]}/><meshStandardMaterial color="#d58c3e" metalness={0.45} roughness={0.32}/></mesh>
      {[-0.1,0.1].map(x=><mesh key={x} position={[x,-0.08,0]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[0.055,0.055,0.035,18]}/><meshStandardMaterial color="#273545" metalness={0.72}/></mesh>)}
    </group>
    <group ref={secondCart} position={[0.15,0.18,0]}>
      <mesh castShadow><boxGeometry args={[0.3,0.13,0.2]}/><meshStandardMaterial color="#3f9bbd" metalness={0.45} roughness={0.32}/></mesh>
      {[-0.1,0.1].map(x=><mesh key={x} position={[x,-0.08,0]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[0.055,0.055,0.035,18]}/><meshStandardMaterial color="#273545" metalness={0.72}/></mesh>)}
    </group>
    {[-0.62,0.62].map(x=><group key={x} position={[x,0.1,0]}>
      <mesh position={[0,0.25,0]}><boxGeometry args={[0.035,0.5,0.18]}/><meshStandardMaterial color="#374b60" metalness={0.7}/></mesh>
      <mesh position={[0,0.49,0]}><boxGeometry args={[0.12,0.035,0.18]}/><meshStandardMaterial color="#e0a84f"/></mesh>
      <mesh position={[0,0.25,0.095]}><sphereGeometry args={[0.035,12,12]}/><meshStandardMaterial color="#73d7ed" emissive="#36b7d5" emissiveIntensity={0.5}/></mesh>
    </group>)}
    {active && <Html position={[1.73,1.16,-2.25]} center distanceFactor={1.5} transform occlude>
      <fieldset disabled={!canControl} style={{border:0,padding:0,margin:0,minWidth:0}}>
      <div className="monitor-controls" style={{width:205,padding:10,borderRadius:11,background:'rgba(12,25,39,.96)',border:'1px solid #4c8094',color:'#edf6fa',fontFamily:'Inter,Arial,sans-serif'}}>
        <b style={{fontSize:11}}>Havo yostiqli rels · dinamika</b>
        <label style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:7}}>Boshlang‘ich tezlik <b>{initialSpeed.toFixed(1)} m/s</b></label>
        <input type="range" min="0.3" max="1.8" step="0.1" value={initialSpeed} onChange={e=>setInitialSpeed(Number(e.target.value))} style={{width:'100%',accentColor:'#55c8df'}}/>
        <div style={{display:'flex',gap:6,marginTop:8}}>
          <button onClick={start} style={{flex:1,padding:7,border:0,borderRadius:7,background:'#1e8293',color:'white',fontWeight:700}}>{running?'Pauza':'Boshlash'}</button>
          <button onClick={reset} style={{padding:7,border:'1px solid #567181',borderRadius:7,background:'#203548',color:'white'}}>Qayta</button>
        </div>
        <div style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:8}}><span>t {elapsed.toFixed(2)} s</span><b>{state.current.velocity.toFixed(2)} m/s</b></div>
        <div style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:4}}><span>To‘qnashuvlar</span><b>{collisions}</b></div>
        <div style={{fontSize:8,color:'#7f9baa',marginTop:6}}>μ = 0.002 · dt = 1/240 s · RK4</div>
      </div>
      </fieldset>
    </Html>}
  </group>;
}

function ProjectileExperiment({ canControl, active }: { canControl:boolean; active:boolean }) {
  const [angle,setAngle]=useState(45);
  const [speed,setSpeed]=useState(5);
  const [running,setRunning]=useState(false);
  useEffect(()=>{if(!canControl || !active)setRunning(false);},[canControl,active]);
  const ball=useRef<THREE.Group>(null);
  const state=useRef<ProjectileState>({x:0,y:0,vx:0,vy:0});
  const accumulator=useRef(0);
  const telemetryClock=useRef(0);
  const projectileElapsed=useRef(0);
  const trail=useRef<THREE.Vector3[]>([]);
  const [trailPoints,setTrailPoints]=useState<THREE.Vector3[]>([]);
  const [vectorState,setVectorState]=useState<ProjectileState>({x:0,y:0,vx:0,vy:0});
  const a=THREE.MathUtils.degToRad(angle);
  const trajectory=useMemo(()=>{
    const points:THREE.Vector3[]=[];
    let s:ProjectileState={x:0,y:0,vx:speed*Math.cos(a),vy:speed*Math.sin(a)};
    for(let i=0;i<720&&s.y>=0;i++){
      points.push(new THREE.Vector3(s.x,s.y+0.2,0.16));
      s=rk4ProjectileStep(s,PHYSICS_DT,GRAVITY,0.002);
    }
    return points;
  },[angle,speed,a]);
  useFrame((_,delta)=>{
    if(!running)return;
    accumulator.current+=Math.min(delta,0.05);
    let steps=0;
    while(accumulator.current>=PHYSICS_DT&&steps<12){
      state.current=rk4ProjectileStep(state.current,PHYSICS_DT,GRAVITY,0.002);
      accumulator.current-=PHYSICS_DT;steps++;
      if(state.current.y<0){state.current={...state.current,y:0};setRunning(false);break;}
    }
    if(ball.current)ball.current.position.set(state.current.x,state.current.y+0.2,0.16);
    projectileElapsed.current+=steps*PHYSICS_DT;
    telemetryClock.current+=Math.min(delta,0.05);
    if(telemetryClock.current>=0.1){
      telemetryClock.current=0;
      const current=state.current;
      const magnitude=Math.hypot(current.vx,current.vy);
      const ax=-0.002*current.vx*magnitude;
      const ay=-GRAVITY-0.002*current.vy*magnitude;
      publishPhysicsSample('projectile',{time:projectileElapsed.current,s:current.x,v:current.vx,a:ax,theoreticalA:0,x:current.x,y:current.y,vx:current.vx,vy:current.vy,ax,ay});
      trail.current=[...trail.current,new THREE.Vector3(current.x,current.y+0.2,0.16)].slice(-90);
      setTrailPoints(trail.current);
      setVectorState(current);
    }
  });
  const reset=()=>{state.current={x:0,y:0,vx:0,vy:0};accumulator.current=0;telemetryClock.current=0;projectileElapsed.current=0;trail.current=[];setTrailPoints([]);resetPhysicsSamples('projectile');setVectorState(state.current);if(ball.current)ball.current.position.set(0,0.2,0.16);setRunning(false);};
  const launch=()=>{state.current={x:0,y:0,vx:speed*Math.cos(a),vy:speed*Math.sin(a)};accumulator.current=0;telemetryClock.current=0;projectileElapsed.current=0;trail.current=[];setTrailPoints([]);resetPhysicsSamples('projectile');setVectorState(state.current);if(ball.current)ball.current.position.set(0,0.2,0.16);setRunning(true);};
  const toggleRun=()=>{if(running){setRunning(false);return;}if(projectileElapsed.current===0&&state.current.vx===0&&state.current.vy===0)launch();else setRunning(true);};
  const range=speed*speed*Math.sin(2*a)/GRAVITY;
  const maxHeight=speed*speed*Math.sin(a)**2/(2*GRAVITY);
  return <group position={[1.25,0.955,0.95]}>
    <mesh position={[0,0.15,0]} rotation={[0,0,-a]}><cylinderGeometry args={[0.075,0.075,0.55,20]}/><meshStandardMaterial color="#5e7183" metalness={0.78}/></mesh>
    <mesh position={[0.045,0.31,0]} rotation={[0,0,-a]}><cylinderGeometry args={[0.092,0.092,0.08,20]}/><meshStandardMaterial color="#c58c45" metalness={0.7}/></mesh>
    <mesh position={[0,0.04,0]}><boxGeometry args={[0.42,0.07,0.28]}/><meshStandardMaterial color="#384b60" metalness={0.7}/></mesh>
    {trajectory.length>1&&<Line points={trajectory} color="#55d4e8" lineWidth={1.5} transparent opacity={0.28}/>}
    {trailPoints.length>1&&<Line points={trailPoints} color="#55d4e8" lineWidth={2.5} transparent opacity={0.95}/>}
    <Line points={[new THREE.Vector3(state.current.x,state.current.y+0.2,0.16),new THREE.Vector3(state.current.x+vectorState.vx*0.12,state.current.y+0.2+vectorState.vy*0.12,0.16)]} color="#66e0bd" lineWidth={2.5}/>
    <Line points={[new THREE.Vector3(state.current.x,state.current.y+0.2,0.16),new THREE.Vector3(state.current.x,state.current.y+0.2-0.28,0.16)]} color="#f0b45b" lineWidth={2.5}/>
    <group ref={ball} position={[0,0.2,0.16]}><mesh castShadow><sphereGeometry args={[0.055,18,16]}/><meshStandardMaterial color="#f0ad4c" metalness={0.5} roughness={0.28}/></mesh></group>
    {active && <Html position={[0.33,1.165,-3.75]} center distanceFactor={1.5} transform occlude>
      <fieldset disabled={!canControl} style={{border:0,padding:0,margin:0,minWidth:0}}>
      <div className="monitor-controls" style={{width:205,padding:10,borderRadius:11,background:'rgba(12,25,39,.96)',border:'1px solid #4c8094',color:'#edf6fa',fontFamily:'Inter,Arial,sans-serif'}}>
        <b style={{fontSize:11}}>Gorizontalga burchak ostida otish</b>
        <label style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:7}}>Burchak <b>{angle}°</b></label>
        <input type="range" min="15" max="75" step="1" value={angle} onChange={e=>setAngle(Number(e.target.value))} style={{width:'100%',accentColor:'#55c8df'}}/>
        <label style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:6}}>Tezlik <b>{speed.toFixed(1)} m/s</b></label>
        <input type="range" min="2" max="9" step="0.5" value={speed} onChange={e=>setSpeed(Number(e.target.value))} style={{width:'100%',accentColor:'#55c8df'}}/>
        <div style={{display:'flex',gap:6,marginTop:8}}><button onClick={toggleRun} style={{flex:1,padding:7,border:0,borderRadius:7,background:'#1e8293',color:'white',fontWeight:700}}>{running?'Pauza':'Boshlash'}</button><button onClick={reset} style={{padding:7,border:'1px solid #567181',borderRadius:7,background:'#203548',color:'white'}}>Qayta</button></div>
        <div style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:8}}><span>Masofa</span><b>{range.toFixed(2)} m</b></div>
        <div style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:4}}><span>Maks. balandlik</span><b>{maxHeight.toFixed(2)} m</b></div>
        <div style={{fontSize:8,color:'#7f9baa',marginTop:6}}>g = 9.81 m/s² · kᵥ = 0.002 · RK4</div>
      </div>
      </fieldset>
    </Html>}
  </group>;
}

function RotationExperiment({ canControl, active }: { canControl:boolean; active:boolean }) {
  const [running,setRunning]=useState(false);
  useEffect(()=>{if(!canControl || !active)setRunning(false);},[canControl,active]);
  const [omega,setOmega]=useState(1.5);
  const disc=useRef<THREE.Group>(null);
  const [turns,setTurns]=useState(0);
  const accumulated=useRef(0);
  const elapsed=useRef(0);
  const telemetryClock=useRef(0);
  const reset=()=>{if(disc.current)disc.current.rotation.y=0;accumulated.current=0;elapsed.current=0;telemetryClock.current=0;setTurns(0);resetPhysicsSamples('rotation');setRunning(false);};
  useFrame((_,delta)=>{
    if(!running||!disc.current)return;
    const step=Math.min(delta,0.05);
    disc.current.rotation.y+=omega*step;
    elapsed.current+=step;
    telemetryClock.current+=step;
    if(telemetryClock.current>=0.1){telemetryClock.current=0;publishPhysicsSample('rotation',{time:elapsed.current,s:elapsed.current*omega,v:omega,a:0,theoreticalA:0});}
    accumulated.current+=omega*step/(Math.PI*2);
    if(accumulated.current>=1){const whole=Math.floor(accumulated.current);accumulated.current-=whole;setTurns(value=>value+whole);}
  });
  return <group position={[2.45,0.925,-0.55]}>
    <group ref={disc}>
      <mesh position={[0,0.08,0]} castShadow><cylinderGeometry args={[0.43,0.43,0.09,48]}/><meshStandardMaterial color="#64798d" metalness={0.7} roughness={0.3}/></mesh>
      <mesh position={[0,0.132,0]}><cylinderGeometry args={[0.38,0.38,0.018,48]}/><meshStandardMaterial color="#d8e3e7" metalness={0.55} roughness={0.4}/></mesh>
      <mesh position={[0,0.15,0]}><cylinderGeometry args={[0.045,0.045,0.025,24]}/><meshStandardMaterial color="#d79b42" metalness={0.78}/></mesh>
      {Array.from({length:24},(_,i)=><mesh key={i} position={[Math.cos(i*Math.PI/12)*0.34,0.147,Math.sin(i*Math.PI/12)*0.34]}><boxGeometry args={[0.012,0.012,0.045]}/><meshStandardMaterial color="#334454"/></mesh>)}
      <mesh position={[0.19,0.19,0]}><sphereGeometry args={[0.055,16,16]}/><meshStandardMaterial color="#bd664e" roughness={0.4}/></mesh>
    </group>
    {active && <Html position={[-0.87,1.195,-2.25]} center distanceFactor={1.5} transform occlude>
      <fieldset disabled={!canControl} style={{border:0,padding:0,margin:0,minWidth:0}}>
      <div className="monitor-controls" style={{width:205,padding:10,borderRadius:11,background:'rgba(12,25,39,.96)',border:'1px solid #4c8094',color:'#edf6fa',fontFamily:'Inter,Arial,sans-serif'}}>
        <b style={{fontSize:11}}>Aylanma harakat</b>
        <label style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:7}}>ω <b>{omega.toFixed(1)} rad/s</b></label>
        <input type="range" min="0.2" max="8" step="0.1" value={omega} onChange={e=>setOmega(Number(e.target.value))} style={{width:'100%',accentColor:'#55c8df'}}/>
        <div style={{display:'flex',gap:6,marginTop:8}}><button onClick={()=>setRunning(v=>!v)} style={{flex:1,padding:7,border:0,borderRadius:7,background:'#1e8293',color:'white',fontWeight:700}}>{running?'Pauza':'Boshlash'}</button><button onClick={reset} style={{padding:7,border:'1px solid #567181',borderRadius:7,background:'#203548',color:'white'}}>Qayta</button></div>
        <div style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:8}}><span>To‘liq aylanish</span><b>{turns}</b></div>
        <div style={{fontSize:8,color:'#7f9baa',marginTop:6}}>α = 0 · φ = ωt</div>
      </div>
      </fieldset>
    </Html>}
  </group>;
}

function FreeFallExperiment({ canControl, active }: { canControl:boolean; active:boolean }) {
  const [running,setRunning]=useState(false);
  useEffect(()=>{if(!canControl || !active)setRunning(false);},[canControl,active]);
  const [height,setHeight]=useState(0.72);
  const [elapsed,setElapsed]=useState(0);
  const ball=useRef<THREE.Group>(null);
  const state=useRef<ProjectileState>({x:0,y:0,vx:0,vy:0});
  const accumulator=useRef(0);
  const telemetryClock=useRef(0);
  useFrame((_,delta)=>{
    if(!running)return;
    accumulator.current+=Math.min(delta,0.05);
    let steps=0;
    while(accumulator.current>=PHYSICS_DT&&steps<12){
      state.current=rk4ProjectileStep(state.current,PHYSICS_DT);
      accumulator.current-=PHYSICS_DT;steps++;
      if(state.current.y>=height){state.current={...state.current,y:height};setRunning(false);break;}
    }
    if(ball.current)ball.current.position.y=-state.current.y;
    telemetryClock.current+=Math.min(delta,0.05);
    if(telemetryClock.current>=0.1){telemetryClock.current=0;publishPhysicsSample('free-fall',{time:elapsed+steps*PHYSICS_DT,s:-state.current.y,v:-state.current.vy,a:GRAVITY,theoreticalA:GRAVITY});}
    if(steps>0)setElapsed(value=>value+steps*PHYSICS_DT);
  });
  const reset=()=>{state.current={x:0,y:0,vx:0,vy:0};accumulator.current=0;telemetryClock.current=0;resetPhysicsSamples('free-fall');if(ball.current)ball.current.position.y=0;setElapsed(0);setRunning(false);};
  const theoreticalTime=Math.sqrt(2*height/GRAVITY);
  return <group position={[0.48,1.76,0.485]}>
    <group ref={ball}>
      <mesh castShadow><sphereGeometry args={[0.055,18,16]}/><meshStandardMaterial color="#c9d5dc" metalness={0.8} roughness={0.22}/></mesh>
    </group>
    {active && <Html position={[3.72,0.36,-4.235]} center distanceFactor={1.5} transform occlude>
      <fieldset disabled={!canControl} style={{border:0,padding:0,margin:0,minWidth:0}}>
      <div className="monitor-controls" style={{width:205,padding:10,borderRadius:11,background:'rgba(12,25,39,.96)',border:'1px solid #4c8094',color:'#edf6fa',fontFamily:'Inter,Arial,sans-serif'}}>
        <b style={{fontSize:11}}>Elektromagnitli erkin tushish</b>
        <label style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:7}}>Balandlik <b>{height.toFixed(2)} m</b></label>
        <input type="range" min="0.25" max="0.8" step="0.05" value={height} onChange={e=>{setHeight(Number(e.target.value));reset();}} style={{width:'100%',accentColor:'#55c8df'}}/>
        <div style={{display:'flex',gap:6,marginTop:8}}>
          <button onClick={()=>setRunning(v=>!v)} style={{flex:1,padding:7,border:0,borderRadius:7,background:'#1e8293',color:'white',fontWeight:700}}>{running?'Pauza':'Boshlash'}</button>
          <button onClick={reset} style={{padding:7,border:'1px solid #567181',borderRadius:7,background:'#203548',color:'white'}}>Qayta</button>
        </div>
        <div style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:8}}><span>t o‘lchangan</span><b>{elapsed.toFixed(3)} s</b></div>
        <div style={{display:'flex',justifyContent:'space-between',fontSize:10,marginTop:4}}><span>t nazariy</span><b>{theoreticalTime.toFixed(3)} s</b></div>
        <div style={{fontSize:8,color:'#7f9baa',marginTop:6}}>g = 9.81 m/s² · dt = 1/240 s</div>
      </div>
      </fieldset>
    </Html>}
  </group>;
}

function UnifiedLabBench() {
  return <group>
    <mesh position={[0,0.82,0.3]} castShadow receiveShadow><boxGeometry args={[7.55,0.14,2.6]}/><meshStandardMaterial color="#edf0ee" metalness={0.12} roughness={0.32}/></mesh>
    {[-3.48,3.48].map(x=>[-0.82,1.42].map(z=><mesh key={`${x}:${z}`} position={[x,0.42,z]} castShadow><boxGeometry args={[0.12,0.82,0.12]}/><meshStandardMaterial color="#71818c" metalness={0.82} roughness={0.28}/></mesh>))}
    <mesh position={[0,0.48,1.48]}><boxGeometry args={[6.9,0.52,0.08]}/><meshStandardMaterial color="#536675" metalness={0.55} roughness={0.38}/></mesh>
    <mesh position={[0,0.91,0.3]}><boxGeometry args={[7.45,0.025,2.5]}/><meshStandardMaterial color="#36bfe5" emissive="#159ce8" emissiveIntensity={0.55}/></mesh>
  </group>;
}

function MechanicalTableKit({ canControl, activeExperiment }: { canControl:boolean; activeExperiment:ExperimentId }) {
  const steel = <meshStandardMaterial color="#8796a5" metalness={0.78} roughness={0.28}/>;
  return <group>
    <UnifiedLabBench/>
    <InclineExperiment canControl={canControl} active={activeExperiment==='incline'}/>
    <AirTrackExperiment canControl={canControl} active={activeExperiment==='air-track'}/>
    <RotationExperiment canControl={canControl} active={activeExperiment==='rotation'}/>
    {/* Sample bodies: solid sphere, cylinder and ring on a felt tray. */}
    <group position={[3.05,0.955,1.35]}>
      <mesh position={[-0.34,0.09,0]} castShadow><sphereGeometry args={[0.09,24,20]}/><meshStandardMaterial color="#c77d42" metalness={0.42} roughness={0.3}/></mesh>
      <mesh position={[0,0.09,0]} castShadow><cylinderGeometry args={[0.075,0.075,0.18,24]}/><meshStandardMaterial color="#8b9eae" metalness={0.72} roughness={0.26}/></mesh>
      <mesh position={[0.34,0.09,0]} castShadow><torusGeometry args={[0.095,0.018,12,32]}/><meshStandardMaterial color="#d5b36c" metalness={0.78}/></mesh>
      <mesh position={[0,0.018,0]}><boxGeometry args={[0.92,0.025,0.32]}/><meshStandardMaterial color="#45645f" roughness={0.9}/></mesh>
    </group>
    <ProjectileExperiment canControl={canControl} active={activeExperiment==='projectile'}/>
    {/* Vertical measuring grid and electromagnetic ball-release unit. */}
    <group position={[-2.7,0,0.95]}>
      {[-0.38,0.38].map(dx=><group key={dx}>
        <mesh position={[0.55+dx,1.7,-0.18]}><boxGeometry args={[0.025,1.35,0.025]}/>{steel}</mesh>
        <mesh position={[0.55+dx,0.99,-0.18]}><boxGeometry args={[0.14,0.06,0.18]}/><meshStandardMaterial color="#53677b" metalness={0.72}/></mesh>
      </group>)}
      <mesh position={[0.55,1.7,-0.18]}><boxGeometry args={[0.72,1.35,0.018]}/><meshStandardMaterial color="#9bd4e6" transparent opacity={0.16} roughness={0.2}/></mesh>
      {Array.from({length:9},(_,i)=><mesh key={'gh'+i} position={[0.55,1.08+i*0.155,-0.16]}><boxGeometry args={[0.72,0.008,0.012]}/><meshStandardMaterial color="#5caecb" transparent opacity={0.72}/></mesh>)}
      {Array.from({length:6},(_,i)=><mesh key={'gv'+i} position={[0.19+i*0.144,1.7,-0.16]}><boxGeometry args={[0.008,1.35,0.012]}/><meshStandardMaterial color="#5caecb" transparent opacity={0.72}/></mesh>)}
      <mesh position={[0.48,1.43,0.38]}><boxGeometry args={[0.07,0.95,0.07]}/>{steel}</mesh>
      <mesh position={[0.48,1.94,0.38]}><boxGeometry args={[0.32,0.12,0.18]}/><meshStandardMaterial color="#334b61" metalness={0.72}/></mesh>
      <mesh position={[0.48,1.86,0.485]}><cylinderGeometry args={[0.075,0.075,0.05,20]}/><meshStandardMaterial color="#d79c45" metalness={0.72}/></mesh>
      <FreeFallExperiment canControl={canControl} active={activeExperiment==='free-fall'}/>
      <mesh position={[0.48,0.99,0.38]}><boxGeometry args={[0.34,0.05,0.22]}/><meshStandardMaterial color="#43586a" metalness={0.65}/></mesh>
    </group>
    <group position={[-1.55,0.9475,1.42]}>
      <mesh position={[0,0.025,0]}><boxGeometry args={[0.9,0.025,0.055]}/><meshStandardMaterial color="#e8e2d1" roughness={0.7}/></mesh>
      {Array.from({length:19},(_,i)=><mesh key={i} position={[-0.42+i*0.047,0.041,0.012]}><boxGeometry args={[0.008,0.008,i%5===0?0.04:0.02]}/><meshStandardMaterial color="#263748"/></mesh>)}
    </group>
    <group position={[-0.55,0.9525,1.42]}>
      <mesh position={[0,0.02,0]}><boxGeometry args={[0.22,0.025,0.18]}/><meshStandardMaterial color="#d9e1e5" metalness={0.3}/></mesh>
      <mesh position={[0,0.04,0]}><torusGeometry args={[0.075,0.008,8,24,Math.PI]}/><meshStandardMaterial color="#d49c42" metalness={0.65}/></mesh>
    </group>
    <group position={[0.35,0.955,1.42]}>
      <mesh position={[0,0.07,0]}><boxGeometry args={[0.2,0.13,0.13]}/><meshStandardMaterial color="#33495d" roughness={0.4}/></mesh>
      <mesh position={[0,0.142,0.068]}><boxGeometry args={[0.13,0.045,0.008]}/><meshStandardMaterial color="#9ad6d0" emissive="#3e8883" emissiveIntensity={0.18}/></mesh>
    </group>
    <group position={[2.95,0.96,-0.55]}>
      <mesh position={[0,0.06,0]}><boxGeometry args={[0.3,0.12,0.25]}/><meshStandardMaterial color="#71818d" metalness={0.62}/></mesh>
      <mesh position={[0,0.13,0]}><boxGeometry args={[0.2,0.018,0.16]}/><meshStandardMaterial color="#dce7e8" roughness={0.3}/></mesh>
    </group>
  </group>;
}

function PhysicsDisplay({ experiment }: { experiment:ExperimentId }) {
  const snapshot=useSyncExternalStore(subscribePhysics,()=>getPhysicsSnapshot(experiment),()=>getPhysicsSnapshot(experiment));
  const latest=snapshot.latest;
  const samples=snapshot.samples;
  const graphSeries=[
    {key:'s' as const,label:'s(t)',unit:experiment==='rotation'?'rad':'m',value:latest.s},
    {key:'v' as const,label:'v(t)',unit:experiment==='rotation'?'rad/s':'m/s',value:latest.v},
    {key:'a' as const,label:'a(t)',unit:experiment==='rotation'?'rad/s²':'m/s²',value:latest.a}
  ];
  const error=latest.theoreticalA!==undefined&&Math.abs(latest.theoreticalA)>0.001
    ?Math.abs(latest.a-latest.theoreticalA)/Math.abs(latest.theoreticalA)*100:0;
  const graphPath=(key:'s'|'v'|'a')=>{
    const values=samples.map(sample=>sample[key]);
    if(!values.length)return '';
    const minimum=Math.min(...values);
    const maximum=Math.max(...values);
    const span=Math.max(maximum-minimum,Math.abs(maximum)*0.12,0.05);
    return values.map((value,index)=>{
      const x=4+(values.length<=1?0:index/(values.length-1)*92);
      const y=45-((value-minimum)/span)*34;
      return (index===0?'M ':'L ')+x.toFixed(1)+' '+y.toFixed(1);
    }).join(' ');
  };
  return <group>
    <Html position={[2.87,2.12,-2.80]} center distanceFactor={1.5} transform occlude>
      <div className="monitor-analytics" style={{width:205,padding:7,borderRadius:12,background:'linear-gradient(145deg,#101d2b,#172b3b)',border:'1px solid #5d8798',color:'#eaf6fb',boxShadow:'0 12px 34px #0009',fontFamily:'Inter,Arial,sans-serif',pointerEvents:'auto'}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:5}}>
          <b style={{fontSize:12,letterSpacing:.5}}>JONLI TAHLIL</b>
          <span style={{fontSize:10,color:samples.length?'#79dfbd':'#d5b878'}}>● {samples.length?'LIVE':'KUTISH'}</span>
        </div>
        <div className="monitor-graphs" style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:4}}>
          {graphSeries.map(item=><div key={item.key} style={{minWidth:0,textAlign:'center',padding:'3px 2px',border:'1px solid #365061',borderRadius:6,background:'#102333'}}>
            <b style={{display:'block',fontSize:12,color:'#83e1d0'}}>{item.label}</b>
            <svg viewBox="0 0 100 54" width="100%" height="54" role="img" aria-label={item.label+' grafigi'}>
              <line x1="4" y1="45" x2="96" y2="45" stroke="#7895a5" strokeWidth="1"/>
              <line x1="4" y1="5" x2="4" y2="45" stroke="#7895a5" strokeWidth="1"/>
              <path d={graphPath(item.key)||'M 4 45'} fill="none" stroke="#53d6c1" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <small style={{display:'block',fontSize:9,color:'#dceaf2'}}>{item.value.toFixed(2)} {item.unit}</small>
          </div>)}
        </div>
        <div className="monitor-results" style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'4px 8px',borderTop:'1px solid #365061',paddingTop:6,marginTop:6,fontSize:10}}>
          <span style={{color:'#9eb7c4'}}>Vaqt</span><b style={{textAlign:'right'}}>{latest.time.toFixed(2)} s</b>
          <span style={{color:'#9eb7c4'}}>Tezlik</span><b style={{textAlign:'right'}}>{latest.v.toFixed(2)} {experiment==='rotation'?'rad/s':'m/s'}</b>
          <span style={{color:'#9eb7c4'}}>Tezlanish</span><b style={{textAlign:'right'}}>{latest.a.toFixed(2)} {experiment==='rotation'?'rad/s²':'m/s²'}</b>
          {latest.theoreticalA!==undefined&&<><span style={{color:'#9eb7c4'}}>Nazariy a</span><b style={{textAlign:'right'}}>{latest.theoreticalA.toFixed(2)} {experiment==='rotation'?'rad/s²':'m/s²'}</b><span style={{color:'#9eb7c4'}}>Farq</span><b style={{textAlign:'right'}}>{error.toFixed(1)}%</b></>}
        </div>
      </div>
    </Html>
  </group>;
}

function LabRoom({ canControl, activeExperiment, setActiveExperiment, onMonitorClick, onMonitorBack, monitorFocused, roomRef }: { canControl:boolean; activeExperiment:ExperimentId; setActiveExperiment:(id:ExperimentId)=>void; onMonitorClick:()=>void; onMonitorBack:()=>void; monitorFocused:boolean; roomRef:{current:THREE.Group|null} }) {
  return <group ref={roomRef} position={[-8,0,-5]}>
    {/* Exact room envelope: 8 m x 6 m x 3.2 m; floor level is y=0. */}
    <mesh position={[0,-0.06,0]} receiveShadow><boxGeometry args={[8,0.12,6]}/><meshStandardMaterial color="#879395" metalness={0.08} roughness={0.42}/></mesh>
    <mesh position={[0,3.16,0]}><boxGeometry args={[8,0.08,6]}/><meshStandardMaterial color="#e9ece5" roughness={0.82}/></mesh>
    <mesh position={[0,1.6,-2.98]} receiveShadow><boxGeometry args={[8,3.2,0.08]}/><meshStandardMaterial color="#dce3dc" roughness={0.9}/></mesh>
    <mesh position={[0,0.66,-2.92]}><boxGeometry args={[7.9,1.28,0.035]}/><meshStandardMaterial color="#536e6d" roughness={0.86}/></mesh>
    <mesh position={[-3.98,1.6,0]}><boxGeometry args={[0.08,3.2,6]}/><meshStandardMaterial color="#dce3dc" roughness={0.78}/></mesh>
    <mesh position={[3.98,1.6,-0.95]}><boxGeometry args={[0.08,3.2,4.1]}/><meshStandardMaterial color="#dce3dc" roughness={0.78}/></mesh>
    <mesh position={[3.98,1.6,2.95]}><boxGeometry args={[0.08,3.2,0.1]}/><meshStandardMaterial color="#dce3dc" roughness={0.78}/></mesh>
    {/* Left-wall daylight windows, with frame, sill and mullions. */}
    <group position={[-3.91,2.05,-0.25]} rotation={[0,Math.PI/2,0]}>
      <mesh><boxGeometry args={[2.5,1.25,0.045]}/><meshPhysicalMaterial color="#a9d8e5" roughness={0.12} metalness={0.04} transmission={0.38} transparent opacity={0.72}/></mesh>
      <mesh position={[0,0,-0.035]}><boxGeometry args={[2.62,1.37,0.06]}/><meshStandardMaterial color="#f0eee3" roughness={0.52}/></mesh>
      <mesh position={[0,0,0.045]}><boxGeometry args={[0.035,1.28,0.025]}/><meshStandardMaterial color="#617a7a" metalness={0.45}/></mesh>
      <mesh position={[0,0,0.045]}><boxGeometry args={[2.55,0.035,0.025]}/><meshStandardMaterial color="#617a7a" metalness={0.45}/></mesh>
      <mesh position={[0,0.68,0.08]}><boxGeometry args={[2.72,0.08,0.18]}/><meshStandardMaterial color="#8b9a98" roughness={0.6}/></mesh>
    </group>
    {/* Front teaching board and legible mechanics formula panel. */}
    <mesh position={[0,2.05,-2.88]}><boxGeometry args={[3.1,1.45,0.045]}/><meshStandardMaterial color="#203e3d" roughness={0.82}/></mesh>
    <mesh position={[0,2.81,-2.84]}><boxGeometry args={[3.2,0.06,0.08]}/><meshStandardMaterial color="#bd9556" metalness={0.45}/></mesh>
    <Text position={[0,2.5,-2.84]} fontSize={0.17} color="#f2e9cc" anchorX="center">MEXANIK HARAKAT</Text>
    <Text position={[0,2.19,-2.84]} fontSize={0.12} color="#d8e8dc" anchorX="center">s = v · t     v = v + a · t</Text>
    <Text position={[0.665,2.145,-2.84]} fontSize={0.075} color="#d8e8dc" anchorX="center">0</Text>
    <Text position={[0,1.91,-2.84]} fontSize={0.12} color="#d8e8dc" anchorX="center">s = vt + at² / 2</Text>
    <Text position={[-0.245,1.865,-2.84]} fontSize={0.075} color="#d8e8dc" anchorX="center">0</Text>
    <Text position={[0,1.63,-2.84]} fontSize={0.105} color="#d8e8dc" anchorX="center">g = 9,81 m/s²</Text>
    {/* Four independent workstations are built in MechanicalTableKit. */}
    <MechanicalTableKit canControl={canControl} activeExperiment={activeExperiment}/>
    <group position={[2.22,2.12,-2.90]}>
      <mesh position={[0,0,0]} castShadow onClick={(event)=>{event.stopPropagation();if(!monitorFocused)onMonitorClick();}}>
        <boxGeometry args={[2.52,1.48,0.12]}/><meshStandardMaterial color="#111b27" metalness={0.82} roughness={0.2}/>
      </mesh>
      <mesh position={[0,0,0.066]} onClick={(event)=>{event.stopPropagation();if(!monitorFocused)onMonitorClick();}}>
        <boxGeometry args={[2.40,1.35,0.012]}/><meshBasicMaterial color="#102433"/>
      </mesh>
      <mesh position={[0,0.755,0.01]}><boxGeometry args={[2.52,0.035,0.10]}/><meshStandardMaterial color="#566574" metalness={0.72}/></mesh>
      <mesh position={[0,-0.755,0.01]}><boxGeometry args={[2.52,0.035,0.10]}/><meshStandardMaterial color="#566574" metalness={0.72}/></mesh>
    </group>
    <Html position={[2.22,2.69,-2.80]} center distanceFactor={1.5} transform occlude>
      <nav className="monitor-tabs" aria-label="Tajriba tanlash">
        {([{id:'incline',label:'Qiya tekislik'},{id:'air-track',label:'Havo relsi'},{id:'projectile',label:'Otish'},{id:'free-fall',label:'Erkin tushish'},{id:'rotation',label:'Aylanish'}] as {id:ExperimentId;label:string}[]).map(item=><button key={item.id} className={activeExperiment===item.id?'active':''} onClick={()=>{setActiveExperiment(item.id);if(!monitorFocused)onMonitorClick();}}>{item.label}</button>)}
        {monitorFocused&&<button className="monitor-back" onClick={onMonitorBack}>← Orqaga</button>}
      </nav>
    </Html>
    <PhysicsDisplay experiment={activeExperiment}/>
    {/* Right wall instrument cabinet with glass doors and shelves. */}
    <group position={[3.55,0,-0.95]}>
      <mesh position={[0,1.0,0]} castShadow><boxGeometry args={[0.82,2.0,2.25]}/><meshStandardMaterial color="#345454" roughness={0.58}/></mesh>
      <mesh position={[-0.42,1.0,0]}><boxGeometry args={[0.025,1.76,2.05]}/><meshPhysicalMaterial color="#b9dce2" transparent opacity={0.34} transmission={0.72} thickness={0.025} roughness={0.08} metalness={0.04}/></mesh>
      {[-0.55,0,0.55].map(z=><mesh key={z} position={[-0.44,1.0,z]}><boxGeometry args={[0.035,1.82,0.025]}/><meshStandardMaterial color="#c5d4d0" metalness={0.35}/></mesh>)}
      {[0.42,0.92,1.42].map(y=><mesh key={y} position={[-0.02,y,0]}><boxGeometry args={[0.72,0.035,2.12]}/><meshStandardMaterial color="#b4a080" roughness={0.6}/></mesh>)}
      <mesh position={[-0.46,1.0,0.96]}><sphereGeometry args={[0.035,12,12]}/><meshStandardMaterial color="#d8b46d" metalness={0.8}/></mesh>
    </group>
    {/* Safety corner: extinguisher and first-aid cabinet. */}
    <group position={[3.35,0,-2.35]}>
      <mesh position={[0,0.42,0]} castShadow><cylinderGeometry args={[0.13,0.15,0.78,24]}/><meshStandardMaterial color="#bd3f36" metalness={0.18} roughness={0.4}/></mesh>
      <mesh position={[0,0.84,0]}><cylinderGeometry args={[0.045,0.045,0.08,16]}/><meshStandardMaterial color="#252f38" metalness={0.6}/></mesh>
      <mesh position={[0.1,0.72,0]}><torusGeometry args={[0.09,0.018,8,16,Math.PI]}/><meshStandardMaterial color="#303c46" metalness={0.7}/></mesh>
      <mesh position={[-0.3,1.35,-0.05]}><boxGeometry args={[0.42,0.48,0.12]}/><meshStandardMaterial color="#e7e9e4" roughness={0.6}/></mesh>
      <mesh position={[-0.3,1.35,0.02]}><boxGeometry args={[0.28,0.34,0.025]}/><meshStandardMaterial color="#f7f5e9"/></mesh>
      <mesh position={[-0.3,1.35,0.04]}><boxGeometry args={[0.07,0.24,0.015]}/><meshStandardMaterial color="#bf4640"/></mesh>
      <mesh position={[-0.3,1.35,0.04]}><boxGeometry args={[0.24,0.07,0.015]}/><meshStandardMaterial color="#bf4640"/></mesh>
      <Text position={[-0.3,1.08,0.05]} fontSize={0.065} color="#f4eee1" anchorX="center">APTECHKA</Text>
      <Text position={[0,0.96,0.12]} fontSize={0.065} color="#f4eee1" anchorX="center">O‘T O‘CHIRGICH</Text>
    </group>
    {/* Wall clock and laboratory safety information. */}
    <group position={[3.88,2.52,-2.42]} rotation={[0,-Math.PI/2,0]}>
      <mesh rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[0.28,0.28,0.055,40]}/><meshStandardMaterial color="#263b49" metalness={0.72} roughness={0.24}/></mesh>
      <mesh position={[0,0,0.032]}><circleGeometry args={[0.235,40]}/><meshStandardMaterial color="#e8eee9" roughness={0.5}/></mesh>
      <mesh position={[0,0.008,0.047]}><boxGeometry args={[0.012,0.15,0.008]}/><meshStandardMaterial color="#263b49"/></mesh>
      <mesh position={[0.045,-0.025,0.049]} rotation={[0,0,-0.55]}><boxGeometry args={[0.1,0.009,0.008]}/><meshStandardMaterial color="#b54b43"/></mesh>
      {Array.from({length:12},(_,i)=><mesh key={i} position={[Math.sin(i*Math.PI/6)*0.19,Math.cos(i*Math.PI/6)*0.19,0.05]}><sphereGeometry args={[0.009,8,8]}/><meshStandardMaterial color="#263b49"/></mesh>)}
    </group>
    <group position={[3.88,1.68,-2.42]} rotation={[0,-Math.PI/2,0]}>
      <mesh><boxGeometry args={[0.62,0.72,0.045]}/><meshStandardMaterial color="#e9eee8" roughness={0.72}/></mesh>
      <mesh position={[0,0.23,0.03]}><boxGeometry args={[0.54,0.12,0.012]}/><meshStandardMaterial color="#315f61"/></mesh>
      <Text position={[0,0.23,0.04]} fontSize={0.055} color="#f4f7ee" anchorX="center">XAVFSIZLIK</Text>
      <Text position={[0,0.04,0.04]} fontSize={0.043} color="#31434a" anchorX="center">Himoya ko‘zoynagi</Text>
      <Text position={[0,-0.08,0.04]} fontSize={0.043} color="#31434a" anchorX="center">Jihozni tekshiring</Text>
      <Text position={[0,-0.20,0.04]} fontSize={0.043} color="#31434a" anchorX="center">Ustoz ruxsati bilan</Text>
    </group>
    {/* Ceiling luminaires and soft daylight fill. */}
    {[-2,0,2].map(x=><group key={x}>
      <mesh position={[x,3.09,-0.35]}><boxGeometry args={[0.85,0.045,1.15]}/><meshStandardMaterial color="#f7f0d9" emissive="#fff0c9" emissiveIntensity={0.25}/></mesh>
      <pointLight position={[x,2.95,-0.35]} color="#fff1d6" intensity={0.48} distance={5}/>
    </group>)}
    <pointLight position={[-3.4,2.2,-0.2]} color="#c6e9ff" intensity={0.45} distance={5}/>
    <Text position={[0,0.15,2.82]} rotation={[0,Math.PI,0]} fontSize={0.12} color="#e4e8df" anchorX="center">MEXANIKA LABORATORIYASI · 8 m × 6 m</Text>
  </group>;
}
function CameraRig({ teacherRef, roomRef, yaw, onYawChange, movement, monitorFocused, selected, cameraZoom, resetToken }: {
  teacherRef:{current:THREE.Group|null};
  roomRef:{current:THREE.Group|null};
  yaw:number;
  onYawChange:(value:number)=>void;
  movement:[number,number];
  monitorFocused:boolean;
  selected:boolean;
  cameraZoom:number;
  resetToken:number;
}) {
  const { camera, size } = useThree();
  const roomBounds = useRef<THREE.Box3|null>(null);
  const roomPosition = useRef<THREE.Vector3|null>(null);
  const lastResetToken = useRef(-1);
  const wasSelected = useRef(false);
  useFrame(({ clock }, delta) => {
    const aspect = size.width / Math.max(size.height,1);
    const perspectiveCamera = camera as THREE.PerspectiveCamera;

    if (selected && roomRef.current) {
      if (!roomBounds.current) roomBounds.current = new THREE.Box3().setFromObject(roomRef.current);
      const bounds = roomBounds.current;
      if (bounds.isEmpty()) return;
      const monitorTarget = new THREE.Vector3(bounds.max.x - 1.78, bounds.min.y + 2.24, bounds.min.z + 0.10);

      // Re-entering the room or pressing Overview always restores the same safe entry position.
      if (!wasSelected.current || lastResetToken.current !== resetToken || !roomPosition.current) {
        const entryPosition = new THREE.Vector3(
          bounds.min.x + 0.35,
          THREE.MathUtils.clamp(1.8, bounds.min.y + 0.42, bounds.max.y - 0.30),
          bounds.max.z - 0.35
        );
        roomPosition.current = entryPosition;
        const toMonitor = monitorTarget.clone().sub(entryPosition);
        const initialYaw = Math.atan2(-toMonitor.x, -toMonitor.z);
        onYawChange(initialYaw);
        camera.position.copy(entryPosition);
        lastResetToken.current = resetToken;
      }
      wasSelected.current = true;

      const safeMinX = bounds.min.x + 0.30;
      const safeMaxX = bounds.max.x - 0.30;
      const safeMinZ = bounds.min.z + 0.30;
      const safeMaxZ = bounds.max.z - 0.30;
      const safeMinY = bounds.min.y + 0.42;
      const safeMaxY = bounds.max.y - 0.30;

      if (!monitorFocused && Math.hypot(movement[0], movement[1]) > 0.01) {
        const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        const direction = forward.multiplyScalar(movement[1]).add(right.multiplyScalar(movement[0])).normalize();
        const next = roomPosition.current!.clone().addScaledVector(direction, 2.1 * Math.min(delta, 0.05));
        // Clamp the camera centre inside the measured room envelope, keeping a 30 cm wall clearance.
        next.x = THREE.MathUtils.clamp(next.x, safeMinX, safeMaxX);
        next.z = THREE.MathUtils.clamp(next.z, safeMinZ, safeMaxZ);
        next.y = THREE.MathUtils.clamp(next.y, safeMinY, safeMaxY);
        roomPosition.current = next;
      }

      if (monitorFocused) {
        const monitorPosition = new THREE.Vector3(
          monitorTarget.x,
          THREE.MathUtils.clamp(monitorTarget.y, safeMinY, safeMaxY),
          THREE.MathUtils.clamp(monitorTarget.z + (aspect < 1 ? 3.8 : 3.2), safeMinZ, safeMaxZ)
        );
        const monitorFov = aspect < 1 ? 76 : 45;
        if (Math.abs(perspectiveCamera.fov - monitorFov) > 0.01) {
          perspectiveCamera.fov = monitorFov;
          perspectiveCamera.updateProjectionMatrix();
        }
        camera.position.lerp(monitorPosition, 1 - Math.exp(-delta * 6));
        camera.lookAt(monitorTarget);
      } else {
        // Portrait needs a wide vertical FOV; landscape uses a tighter FOV so the room fills the frame.
        const baseFov = aspect < 1 ? 96 : 42;
        const desiredFov = THREE.MathUtils.clamp(baseFov / cameraZoom, 42, 108);
        const nextFov = THREE.MathUtils.damp(perspectiveCamera.fov, desiredFov, 6, delta);
        if (Math.abs(perspectiveCamera.fov - nextFov) > 0.01) {
          perspectiveCamera.fov = nextFov;
          perspectiveCamera.updateProjectionMatrix();
        }
        camera.position.lerp(roomPosition.current!, 1 - Math.exp(-delta * 8));
        const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const lookTarget = camera.position.clone().addScaledVector(forward, 8).add(new THREE.Vector3(0, 0.30, 0));
        camera.lookAt(lookTarget);
      }
      return;
    }

    if (!selected) {
      wasSelected.current = false;
      roomPosition.current = null;
      roomBounds.current = null;
    }
    if (Math.abs(perspectiveCamera.fov - 76) > 0.01) {
      perspectiveCamera.fov = 76;
      perspectiveCamera.updateProjectionMatrix();
    }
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

function CorridorScene({ selected, pendulumRunning, resetToken, microscopeObjective, microscopeFocus, microscopeLight, movement, yaw, onYawChange, cameraZoom, cameraResetToken, renderQuality, canControl, activeExperiment, setActiveExperiment, monitorFocused, onMonitorClick, onMonitorBack }: { selected:boolean; pendulumRunning:boolean; resetToken:number; microscopeObjective:number; microscopeFocus:number; microscopeLight:number; movement:[number,number]; yaw:number; onYawChange:(value:number)=>void; cameraZoom:number; cameraResetToken:number; renderQuality:'high'|'balanced'|'low'; canControl:boolean; activeExperiment:ExperimentId; setActiveExperiment:(id:ExperimentId)=>void; monitorFocused:boolean; onMonitorClick:()=>void; onMonitorBack:()=>void }) {
  const destination:[number,number,number] = selected ? [-5.5,0,-3] : [0,0,10];
  const teacherRef = useRef<THREE.Group>(null);
  const roomRef = useRef<THREE.Group>(null);
  return <>
    <color attach="background" args={['#101827']}/>
    <fog attach="fog" args={['#101827',18,42]}/>
    <ambientLight intensity={0.42} color="#dce8f2"/>
    <hemisphereLight args={["#d9edff", "#4b514d", 0.62]}/>
    <directionalLight position={[-5,9,4]} intensity={2.25} color="#fff1d9" castShadow={renderQuality !== 'low'}
      shadow-mapSize-width={renderQuality === 'high' ? 1024 : 512} shadow-mapSize-height={renderQuality === 'high' ? 1024 : 512}
      shadow-camera-left={-14} shadow-camera-right={5}
      shadow-camera-top={7} shadow-camera-bottom={-7}
      shadow-bias={-0.00012} shadow-normalBias={0.025}/>
    <pointLight position={[0,3,3]} intensity={1.1} color="#c6bcff"/>
    <mesh position={[0,-0.12,-2]} receiveShadow><boxGeometry args={[8,0.24,34]}/><meshStandardMaterial color="#34445a" roughness={0.7}/></mesh>
    <mesh position={[0,3.25,-2]}><boxGeometry args={[8,0.2,34]}/><meshStandardMaterial color="#dce4ef" roughness={0.85}/></mesh>
    <mesh position={[4,1.6,-2]}><boxGeometry args={[0.18,3.2,34]}/><meshStandardMaterial color="#c9d5e3" roughness={0.9}/></mesh>
    <mesh position={[-4,1.6,-11.45]}><boxGeometry args={[0.18,3.2,15.1]}/><meshStandardMaterial color="#c9d5e3" roughness={0.9}/></mesh>
    <mesh position={[-4,1.6,6.45]}><boxGeometry args={[0.18,3.2,12.9]}/><meshStandardMaterial color="#c9d5e3" roughness={0.9}/></mesh>
    {[-13,-8,-3,2,7,12].map((z,i)=><group key={z}>
      <Door x={-3.89} z={z} label={i===2?'FIZIKA LAB':'LAB '+String(i+1).padStart(2,'0')} active={i===2}/>
      <Door x={3.89} z={z} label={'LAB '+String(i+7).padStart(2,'0')}/>
      <mesh position={[0,3.12,z]}><boxGeometry args={[1.2,0.035,0.18]}/><meshStandardMaterial color="#f3d58b" emissive="#f3d58b" emissiveIntensity={0.8}/></mesh>
    </group>)}
    {[-12,-6,0,6,12].map(z=><group key={z}><mesh position={[-2.2,3.05,z]}><boxGeometry args={[1.2,0.045,1.1]}/><meshStandardMaterial color="#fff0c8" emissive="#ffe5ad" emissiveIntensity={0.7}/></mesh><mesh position={[2.2,3.05,z]}><boxGeometry args={[1.2,0.045,1.1]}/><meshStandardMaterial color="#fff0c8" emissive="#ffe5ad" emissiveIntensity={0.7}/></mesh></group>)}
    <LabRoom canControl={canControl} activeExperiment={activeExperiment} setActiveExperiment={setActiveExperiment} onMonitorClick={onMonitorClick} onMonitorBack={onMonitorBack} monitorFocused={monitorFocused} roomRef={roomRef}/>
    {renderQuality !== 'low' && <ContactShadows position={[-8,0.012,-5]} opacity={0.28} scale={8.5} blur={2.4} far={4.5} resolution={renderQuality === 'high' ? 256 : 128}/>}
    <Teacher destination={destination} teacherRef={teacherRef} movement={movement} yaw={yaw}/>
    <CameraRig teacherRef={teacherRef} roomRef={roomRef} yaw={yaw} onYawChange={onYawChange} movement={movement} monitorFocused={monitorFocused} selected={selected} cameraZoom={cameraZoom} resetToken={cameraResetToken}/>
    <Environment preset="warehouse"/>
  </>;
}

function FrameRateMonitor({ onFpsChange }: { onFpsChange:(fps:number)=>void }) {
  const frames = useRef(0);
  const elapsed = useRef(0);
  useFrame((_, delta) => {
    frames.current += 1;
    elapsed.current += delta;
    if (elapsed.current >= 1) {
      onFpsChange(Math.round(frames.current / elapsed.current));
      frames.current = 0;
      elapsed.current = 0;
    }
  });
  return null;
}

export default function Home() {
  const [query,setQuery] = useState('');
  const [selected,setSelected] = useState(false);
  const [activeTopic,setActiveTopic] = useState<typeof topics[number] | null>(null);
  const [immersive,setImmersive] = useState(false);
  const [activeExperiment,setActiveExperiment] = useState<ExperimentId>('incline');
  const [monitorFocused,setMonitorFocused] = useState(false);
  const [lessonPanelOpen,setLessonPanelOpen] = useState(false);
  const [showHint,setShowHint] = useState(true);
  const [pendulumRunning,setPendulumRunning] = useState(true);
  const [pendulumResetToken,setPendulumResetToken] = useState(0);
  const [microscopeObjective,setMicroscopeObjective] = useState(10);
  const [microscopeFocus,setMicroscopeFocus] = useState(50);
  const [microscopeLight,setMicroscopeLight] = useState(65);
  const [movement,setMovement] = useState<[number,number]>([0,0]);
  const [yaw,setYaw] = useState(0);
  const [cameraZoom,setCameraZoom] = useState(1);
  const [cameraResetToken,setCameraResetToken] = useState(0);
  const [renderQuality,setRenderQuality] = useState<'high'|'balanced'|'low'>('balanced');
  const [deviceClass,setDeviceClass] = useState<'mobile'|'desktop'>('desktop');
  const [fps,setFps] = useState(0);
  const [teacherMode,setTeacherMode] = useState(false);
  const [classroomMode,setClassroomMode] = useState(true);
  const [groupScores,setGroupScores] = useState([0,0,0,0]);
  const [lessonStatus,setLessonStatus] = useState<'ready'|'active'|'paused'|'finished'>('ready');
  const [lessonStartedAt,setLessonStartedAt] = useState<string>('');
  const canControl = true;
  const dragRef = useRef<{x:number;y:number}|null>(null);
  useEffect(()=>{if(!immersive)return;setShowHint(true);const timer=window.setTimeout(()=>setShowHint(false),5000);return()=>window.clearTimeout(timer);},[immersive]);
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
    const device = navigator as Navigator & { deviceMemory?: number };
    const memory = device.deviceMemory ?? 8;
    const cores = navigator.hardwareConcurrency || 8;
    setDeviceClass(mobile ? 'mobile' : 'desktop');
    setRenderQuality(mobile ? (memory <= 4 || cores <= 4 ? 'low' : 'balanced') : 'high');
  }, []);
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
  function startLesson() {
    if (lessonStatus === 'ready' || lessonStatus === 'finished') {
      (['incline','air-track','projectile','free-fall','rotation'] as ExperimentId[]).forEach(resetPhysicsSamples);
      setLessonStartedAt(new Date().toISOString());
    }
    setLessonStatus('active');
  }
  function exportLessonReport() {
    const ids:ExperimentId[]=['incline','air-track','projectile','free-fall','rotation'];
    const names:Record<ExperimentId,string>={incline:'Qiya tekislik','air-track':'Havo relsi',projectile:'Burchak ostida otish','free-fall':'Erkin tushish',rotation:'Aylanma harakat'};
    const rows:unknown[][]=[['Virtual LAB — tajriba hisoboti'],['Dars boshlangan vaqt',lessonStartedAt||'Vaqt qayd etilmagan'],['Holat',lessonStatus],['Dars rejimi',classroomMode?'Sinf ekrani — umumiy qurilma':'Shaxsiy qurilmalar'],[],['Guruh ishtiroki','To‘g‘ri javoblar soni'],...groupScores.map((score,index)=>['Guruh '+(index+1),score]),[],['Tajriba','Vaqt (s)','s (m/rad)','v (m/s yoki rad/s)','a (m/s² yoki rad/s²)','Nazariy a']];
    const firstSampleRow=rows.length;
    ids.forEach(id=>getPhysicsSnapshot(id).samples.forEach(sample=>rows.push([names[id],sample.time.toFixed(3),sample.s.toFixed(5),sample.v.toFixed(5),sample.a.toFixed(5),sample.theoreticalA===undefined?'':sample.theoreticalA.toFixed(5)])));
    if(rows.length===firstSampleRow) rows.push(['Hali tajriba ma’lumotlari yozilmagan']);
    const csv='\uFEFF'+rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(';')).join('\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a'); link.href=url; link.download='virtual-lab-tajriba-hisoboti.csv'; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  }
  function chooseTopic(topic:typeof topics[number]) { setActiveTopic(topic); setSelected(true); setMonitorFocused(false); setMovement([0,0]); setCameraZoom(1); setQuery(""); }
  return <>
    <main className="shell">
      <header className="topbar"><div className="brand"><span className="brand-mark">V</span><span>VIRTUAL <b>LAB</b></span></div><span className="status"><i/> 3D MUHIT TAYYOR</span></header>
      <section className="intro home-intro"><div className="eyebrow">VIRTUAL SCIENCE CAMPUS</div><h1>Bilim sari <span>yo‘l</span>.</h1><p>Fizika va boshqa fanlarni interaktiv 3D tajribalar orqali o‘rganing. Mavzuni tanlang, laboratoriyaga kiring va jarayonni harakatda kuzating.</p>
        <button className="launch-3d" onClick={()=>setImmersive(true)}><span className="launch-icon">▶</span><span><b>Mavzularni 3D formatda o‘rganing</b><small>Interaktiv laboratoriyani ochish</small></span><span className="launch-arrow">↗</span></button>
      </section>
      <footer><span>VIRTUAL LAB · INTERACTIVE SCIENCE</span><span>TAJRIBALAR O‘QITUVCHI NAZORATIDA</span></footer>
    </main>
    {immersive && <section className="immersive" role="dialog" aria-modal="true" aria-label="3D virtual laboratoriya">
      <header className="immersive-top"><div className="brand"><span className="brand-mark">V</span><span>VIRTUAL <b>LAB</b></span></div><div className="immersive-heading"><b>3D MAVZULAR LABORATORIYASI</b><small>Mavzuni tanlang — ustoz laboratoriyaga yo‘l oladi</small></div><button className="exit-3d" onClick={()=>{setImmersive(false);setSelected(false);setMonitorFocused(false);setMovement([0,0]);}} aria-label="Asosiy saytga qaytish">✕ <span>Saytga qaytish</span></button></header>
      {!selected && <div className="immersive-controls">
        <div className="immersive-search"><label htmlFor="topic-search">MAVZUNI TANLANG</label><input id="topic-search" aria-label="Mavzu qidirish" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Masalan: Mexanik harakat..." />{query && <button className="clear" onClick={()=>{setQuery('');setSelected(false);setActiveTopic(null)}}>Tozalash</button>}</div>
        {query && <div className="immersive-results">{filtered.length ? filtered.map(topic=><button key={topic.id} className="result" onClick={()=>chooseTopic(topic)}><span>{topic.title}</span><small>{topic.room} ↗</small></button>) : <div className="no-results">Bu mavzu hozircha topilmadi.</div>}</div>}
      </div>}
      <div className="immersive-stage" onWheel={event=>{if(!selected||monitorFocused)return;setCameraZoom(value=>THREE.MathUtils.clamp(value+(event.deltaY<0?0.08:-0.08),0.75,1.5));}} onPointerDown={event=>{ if (monitorFocused || (event.target as HTMLElement).closest('button, input, select, label')) return; dragRef.current={x:event.clientX,y:event.clientY}; }} onPointerMove={event=>{ if(monitorFocused || !dragRef.current) return; const dx=event.clientX-dragRef.current.x; dragRef.current={x:event.clientX,y:event.clientY}; setYaw(value=>value-dx*0.004); }} onPointerUp={()=>{dragRef.current=null;}} onPointerCancel={()=>{dragRef.current=null;}}><div className="viewport-label">BIRINCHI SHAXS · USTOZ KO‘ZI BILAN</div><Canvas
        shadows={renderQuality !== 'low'}
        dpr={renderQuality === 'high' ? [1, 1.5] : renderQuality === 'balanced' ? [0.8, 1.1] : [0.65, 0.85]}
        gl={{ antialias: renderQuality === 'high', powerPreference: 'high-performance', alpha: false }}
        performance={{ min: 0.55, max: 1, debounce: 250 }}
        camera={{position:[0,1.62,10],fov:76}}
      >
        <PerformanceMonitor
          onDecline={() => setRenderQuality('low')}
          onIncline={() => setRenderQuality(deviceClass === 'mobile' ? 'balanced' : 'high')}
        />
        <FrameRateMonitor onFpsChange={setFps}/>
        <CorridorScene selected={selected} pendulumRunning={pendulumRunning} resetToken={pendulumResetToken} microscopeObjective={microscopeObjective} microscopeFocus={microscopeFocus} microscopeLight={microscopeLight} movement={movement} yaw={yaw} onYawChange={setYaw} cameraZoom={cameraZoom} cameraResetToken={cameraResetToken} renderQuality={renderQuality} canControl={canControl} activeExperiment={activeExperiment} setActiveExperiment={setActiveExperiment} monitorFocused={monitorFocused} onMonitorClick={()=>{setMovement([0,0]);setMonitorFocused(true);}} onMonitorBack={()=>{setMovement([0,0]);setMonitorFocused(false);}}/>
      </Canvas>{!monitorFocused && <><div className="camera-controls" aria-label="Kamera boshqaruvi">{selected && <button className="camera-overview" onClick={()=>{setMovement([0,0]);setCameraZoom(1);setMonitorFocused(false);setCameraResetToken(value=>value+1);}}>Umumiy ko‘rinish</button>}<button aria-label="Kattalashtirish" onClick={()=>setCameraZoom(value=>THREE.MathUtils.clamp(value+0.12,0.75,1.5))}>＋</button><button aria-label="Kichraytirish" onClick={()=>setCameraZoom(value=>THREE.MathUtils.clamp(value-0.12,0.75,1.5))}>−</button></div><div className="move-pad" aria-label="Yurish boshqaruvi"><button aria-label="Oldinga yurish" onPointerDown={()=>setMovement([0,1])} onPointerUp={()=>setMovement([0,0])} onPointerLeave={()=>setMovement([0,0])} onPointerCancel={()=>setMovement([0,0])}>▲</button><button aria-label="Chapga yurish" onPointerDown={()=>setMovement([-1,0])} onPointerUp={()=>setMovement([0,0])} onPointerLeave={()=>setMovement([0,0])} onPointerCancel={()=>setMovement([0,0])}>◀</button><button aria-label="Orqaga yurish" onPointerDown={()=>setMovement([0,-1])} onPointerUp={()=>setMovement([0,0])} onPointerLeave={()=>setMovement([0,0])} onPointerCancel={()=>setMovement([0,0])}>▼</button><button aria-label="O‘ngga yurish" onPointerDown={()=>setMovement([1,0])} onPointerUp={()=>setMovement([0,0])} onPointerLeave={()=>setMovement([0,0])} onPointerCancel={()=>setMovement([0,0])}>▶</button></div></>}{!monitorFocused && showHint && <div className="hint">Ekranni suring — qarash · joystick — yurish · + / − — yaqinlashtirish</div>}<div className="performance-hud"><b>{fps || '--'} FPS</b><span>{renderQuality === 'high' ? 'Yuqori' : renderQuality === 'balanced' ? 'Balansli' : 'Tejamkor'} · {deviceClass === 'mobile' ? 'Telefon' : 'Kompyuter'}</span></div></div>
      <div className="immersive-footer"><span>3D TAJRIBA MUHITI</span><span>TAJRIBALAR O‘QITUVCHI NAZORATIDA</span></div>
    </section>}
  </>;
}
