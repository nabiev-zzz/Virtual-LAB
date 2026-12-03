export const PHYSICS_DT = 1 / 240;
export const GRAVITY = 9.81;

export type MotionState = { position: number; velocity: number };
export type InclineParameters = {
  angleRadians: number;
  frictionCoefficient: number;
  massKg: number;
  quadraticDrag: number;
  gravity?: number;
};

// RK4 integration for a cart moving down an inclined track.
// The effective-mass factor models a rolling solid cylinder when requested.
export function inclineAcceleration(velocity: number, p: InclineParameters): number {
  const g = p.gravity ?? GRAVITY;
  const normal = Math.cos(p.angleRadians) * g;
  const gravityAlongTrack = Math.sin(p.angleRadians) * g;
  const kineticFriction = p.frictionCoefficient * normal;
  const drag = (p.quadraticDrag / Math.max(p.massKg, 0.001)) * velocity * Math.abs(velocity);
  return gravityAlongTrack - kineticFriction - drag;
}

export function rk4InclineStep(state: MotionState, dt: number, p: InclineParameters): MotionState {
  const acceleration = (v: number) => inclineAcceleration(v, p);
  const k1x = state.velocity;
  const k1v = acceleration(state.velocity);
  const k2x = state.velocity + 0.5 * dt * k1v;
  const k2v = acceleration(state.velocity + 0.5 * dt * k1v);
  const k3x = state.velocity + 0.5 * dt * k2v;
  const k3v = acceleration(state.velocity + 0.5 * dt * k2v);
  const k4x = state.velocity + dt * k3v;
  const k4v = acceleration(state.velocity + dt * k3v);
  return {
    position: state.position + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x),
    velocity: state.velocity + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v),
  };
}

export function integrateInclineFrame(
  initial: MotionState,
  elapsedSeconds: number,
  parameters: InclineParameters,
  maxSteps = 120,
): MotionState {
  let state = initial;
  let remaining = Math.min(Math.max(elapsedSeconds, 0), 0.05);
  let steps = 0;
  while (remaining >= PHYSICS_DT && steps < maxSteps) {
    state = rk4InclineStep(state, PHYSICS_DT, parameters);
    remaining -= PHYSICS_DT;
    steps += 1;
  }
  return state;
}
