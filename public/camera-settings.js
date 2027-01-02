// Fallback rows matching camera.as.
export const CAMERA_FALLBACK = [
  [45, 60, 100, 1],
  [0.25, 1, 3, 0.05],
  [4, 8, 16, 0.5],
  [-1.2, 0, 1.2, 0.05],
  [0.72, 0.92, 0.25, 1],
  [8, 12, 8, 1],
  [6, 4, 2.5, 1]
];

export function cameraSpec(rows = CAMERA_FALLBACK) {
  const range = ([min, initial, max, step]) => ({ min, default: initial, max, step });
  const [fov, sensitivity, distance, pitch, eye, names, rates] = rows;
  return {
    fov: range(fov), sensitivity: range(sensitivity), distance: range(distance), pitch: range(pitch),
    eye: { seated: eye[0], standing: eye[1], lying: eye[2] },
    names: { near: names[0], interaction: names[1], seconds: names[2] },
    rates: { yaw: rates[0] / 1000, pitch: rates[1] / 1000, gamepad: rates[2] }
  };
}

export function sanitizeCamera(saved, spec, levelHorizon = false) {
  const number = (key) => Number.isFinite(saved?.[key]) ? Math.min(spec[key].max, Math.max(spec[key].min, saved[key])) : spec[key].default;
  const flag = (key, fallback) => typeof saved?.[key] === 'boolean' ? saved[key] : fallback;
  return {
    mode: saved?.mode === 'first' ? 'first' : 'third',
    fov: number('fov'), sensitivity: number('sensitivity'), distance: number('distance'),
    invertX: flag('invertX', false), invertY: flag('invertY', false), levelHorizon: flag('levelHorizon', levelHorizon)
  };
}

// Rides and games start in first person; a toggle made during one lasts only until it ends.
export const activeView = (mode, immersive, override) => immersive ? override || 'first' : mode;

export const showName = ({ distance, grouped, revealedUntil = 0, now, near }) => grouped || distance <= near || now < revealedUntil;
