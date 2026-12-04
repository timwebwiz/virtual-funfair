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
