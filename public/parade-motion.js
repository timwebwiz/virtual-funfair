export const PARADE_CYCLE_SECONDS = 14;
export const PARADE_MAX_SPEED = 0.5;
export const PARADE_RAMP_SECONDS = 2;

// Cosine-eased ramps keep acceleration continuous, so the ride starts and stops without a jolt.
const rampDistance = (t, ramp, speed) => speed * (t / 2 - ramp * Math.sin(Math.PI * t / ramp) / (2 * Math.PI));

export function paradeTravel(elapsed) {
  const t = Math.max(0, Math.min(PARADE_CYCLE_SECONDS, elapsed));
  const ramp = PARADE_RAMP_SECONDS, speed = PARADE_MAX_SPEED;
  if (t <= ramp) return rampDistance(t, ramp, speed);
  const rampTotal = speed * ramp / 2;
  if (t <= PARADE_CYCLE_SECONDS - ramp) return rampTotal + speed * (t - ramp);
  const remaining = PARADE_CYCLE_SECONDS - t;
  return speed * (PARADE_CYCLE_SECONDS - ramp) - rampDistance(remaining, ramp, speed);
}

export function advanceParadeAngle(angle, target, distance, dt) {
  const difference = Math.atan2(Math.sin(target - angle), Math.cos(target - angle));
  const correction = difference * (1 - Math.exp(-4 * dt));
  return angle + Math.min(0, -Math.max(0, distance) + correction);
}

export function createParadeClock() {
  let elapsed = 0, target = 0, phase = 'loading', cycle = 0;
  return {
    sync(operation) {
      const nextPhase = operation?.phase ?? 'loading', nextCycle = operation?.cycle ?? 0;
      if (nextPhase === 'running' && Number.isFinite(operation.elapsed)) {
        target = Math.max(0, Math.min(PARADE_CYCLE_SECONDS, operation.elapsed));
        if (phase !== 'running' || cycle !== nextCycle) elapsed = target;
      } else if (nextPhase === 'unloading') {
        elapsed = PARADE_CYCLE_SECONDS;
      } else if (nextPhase !== 'stopped') {
        elapsed = 0;
      }
      phase = nextPhase;
      cycle = nextCycle;
    },
    advance(dt) {
      if (phase === 'running') {
        target = Math.min(PARADE_CYCLE_SECONDS, target + dt);
        const correction = Math.max(-0.25, Math.min(0.25, (target - elapsed) * 2));
        elapsed = Math.min(PARADE_CYCLE_SECONDS, elapsed + dt * (1 + correction));
      }
      return elapsed;
    }
  };
}
