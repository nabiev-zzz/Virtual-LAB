export type ExperimentId = 'incline' | 'air-track' | 'projectile' | 'free-fall' | 'rotation';
export type PhysicsSample = { time:number; s:number; v:number; a:number; x?:number; y?:number; vx?:number; vy?:number; ax?:number; ay?:number; theoreticalA?:number };
export type PhysicsSnapshot = { experiment:ExperimentId; samples:PhysicsSample[]; latest:PhysicsSample };
const empty: PhysicsSnapshot = { experiment:'incline', samples:[], latest:{time:0,s:0,v:0,a:0} };
const snapshots: Record<ExperimentId,PhysicsSnapshot> = {
  'incline':{...empty,experiment:'incline'},
  'air-track':{...empty,experiment:'air-track'},
  'projectile':{...empty,experiment:'projectile'},
  'free-fall':{...empty,experiment:'free-fall'},
  'rotation':{...empty,experiment:'rotation'}
};
const listeners = new Set<() => void>();
export function publishPhysicsSample(experiment:ExperimentId, sample:PhysicsSample) {
  const previous=snapshots[experiment];
  const samples=[...previous.samples,sample].slice(-64);
  snapshots[experiment]={experiment,samples,latest:sample};
  listeners.forEach(listener=>listener());
}
export function resetPhysicsSamples(experiment:ExperimentId) {
  snapshots[experiment]={experiment,samples:[],latest:{time:0,s:0,v:0,a:0}};
  listeners.forEach(listener=>listener());
}
export function getPhysicsSnapshot(experiment:ExperimentId) { return snapshots[experiment]; }
export function subscribePhysics(listener:()=>void) { listeners.add(listener); return ()=>listeners.delete(listener); }
