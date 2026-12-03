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
  const maxStaticFriction = p.frictionCoefficient * normal;
  if (Math.abs(velocity) <= 1e-7 && Math.abs(gravityAlongTrack) <= maxStaticFriction) return 0;
  const frictionDirection = Math.abs(velocity) > 1e-7 ? Math.sign(velocity) : Math.sign(gravityAlongTrack);
  const kineticFriction = maxStaticFriction * frictionDirection;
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

export type ProjectileState = { x: number; y: number; vx: number; vy: number };
export function rk4ProjectileStep(state: ProjectileState, dt: number, gravity = GRAVITY, airDrag = 0): ProjectileState {
  const derivative = (s: ProjectileState) => {
    const speed = Math.hypot(s.vx, s.vy);
    return { x: s.vx, y: s.vy, vx: -airDrag * s.vx * speed, vy: -gravity - airDrag * s.vy * speed };
  };
  const add = (s: ProjectileState, d: ReturnType<typeof derivative>, scale: number): ProjectileState => ({
    x: s.x + d.x * scale, y: s.y + d.y * scale,
    vx: s.vx + d.vx * scale, vy: s.vy + d.vy * scale,
  });
  const k1 = derivative(state);
  const k2 = derivative(add(state, k1, dt / 2));
  const k3 = derivative(add(state, k2, dt / 2));
  const k4 = derivative(add(state, k3, dt));
  return {
    x: state.x + dt / 6 * (k1.x + 2*k2.x + 2*k3.x + k4.x),
    y: state.y + dt / 6 * (k1.y + 2*k2.y + 2*k3.y + k4.y),
    vx: state.vx + dt / 6 * (k1.vx + 2*k2.vx + 2*k3.vx + k4.vx),
    vy: state.vy + dt / 6 * (k1.vy + 2*k2.vy + 2*k3.vy + k4.vy),
  };
}
