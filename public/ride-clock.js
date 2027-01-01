import * as THREE from 'three';

export function createRideClock(duration) {
  let elapsed = 0, target = 0, phase = 'loading', cycle = 0;
  return {
    sync(operation) {
      const nextPhase = operation?.phase ?? 'loading', nextCycle = operation?.cycle ?? 0;
      if (nextPhase === 'running' && Number.isFinite(operation.elapsed)) {
        target = THREE.MathUtils.clamp(operation.elapsed, 0, duration);
        if (phase !== 'running' || cycle !== nextCycle) elapsed = target;
      } else if (nextPhase === 'unloading') {
        elapsed = duration;
      } else if (nextPhase !== 'stopped') {
        elapsed = 0;
      }
      phase = nextPhase;
      cycle = nextCycle;
    },
    advance(dt) {
      if (phase === 'running') {
        target = Math.min(duration, target + dt);
        const correction = THREE.MathUtils.clamp((target - elapsed) * 2, -0.25, 0.25);
        elapsed = Math.min(duration, elapsed + dt * (1 + correction));
      }
      return elapsed;
    }
  };
}
