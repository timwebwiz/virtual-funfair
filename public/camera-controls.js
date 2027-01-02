import * as THREE from 'three';
import { activeView, sanitizeCamera } from './camera-settings.js';

const STORAGE_KEY = 'vf-camera';
const UP = new THREE.Vector3(0, 1, 0);

export function createCameraControls({ camera, canvas, spec, reduceMotion, canDrag }) {
  const $ = id => document.getElementById(id);
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch {}
  let settings = sanitizeCamera(saved, spec, reduceMotion);
  // yaw and pitch steer the free camera; look is the head turn while anchored to a ride seat or game.
  let yaw = 0, pitch = 0, look = { yaw: 0, pitch: 0 }, session = null, override = null, pointer = null;
  const view = () => activeView(settings.mode, !!session, override);
  const anchored = () => !!session && view() === 'first';
  const clampPitch = value => THREE.MathUtils.clamp(value, spec.pitch.min, spec.pitch.max);

  const turn = (dYaw, dPitch) => {
    dYaw *= settings.sensitivity * (settings.invertX ? -1 : 1);
    dPitch *= settings.sensitivity * (settings.invertY ? -1 : 1);
    if (anchored()) { look.yaw += dYaw; look.pitch = clampPitch(look.pitch + dPitch); }
    else { yaw += dYaw; pitch = clampPitch(pitch + dPitch); }
  };

  const ranges = [['fov', 'cameraFov', v => `${v}°`], ['sensitivity', 'cameraSensitivity', v => `${v.toFixed(2)}×`], ['distance', 'cameraDistance', v => `${v} m`]];
  const checks = [['invertX', 'cameraInvertX'], ['invertY', 'cameraInvertY'], ['levelHorizon', 'cameraLevel']];
  const render = () => {
    for (const [key, id, text] of ranges) { $(id).value = settings[key]; $(`${id}Value`).textContent = text(settings[key]); }
    for (const [key, id] of checks) $(id).checked = settings[key];
    const first = view() === 'first';
    $('viewToggle').textContent = first ? '👁 First person' : '🎥 Third person';
    $('viewToggle').setAttribute('aria-pressed', String(first));
    document.body.classList.toggle('first-person', first);
    if (camera.fov !== settings.fov) { camera.fov = settings.fov; camera.updateProjectionMatrix(); }
  };
  const save = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch {}
    render();
  };
  const toggle = () => {
    const next = view() === 'first' ? 'third' : 'first';
    if (session) { override = next; render(); } else { settings.mode = next; save(); }
  };
  const openPanel = open => { $('cameraPanel').hidden = !open; $('cameraSettingsButton').setAttribute('aria-expanded', String(open)); };

  for (const [key, id] of ranges) {
    const input = $(id);
    Object.assign(input, { min: spec[key].min, max: spec[key].max, step: spec[key].step });
    input.oninput = () => { settings[key] = Number(input.value); save(); };
    // Return keyboard control to the avatar after using a pointer.
    input.onpointerup = () => input.blur();
  }
  for (const [key, id] of checks) $(id).onchange = () => { settings[key] = $(id).checked; $(id).blur(); save(); };
  $('viewToggle').onclick = () => { toggle(); $('viewToggle').blur(); };
  $('cameraSettingsButton').onclick = () => { openPanel($('cameraPanel').hidden); $('cameraSettingsButton').blur(); };
  $('cameraReset').onclick = () => { settings = sanitizeCamera(null, spec, reduceMotion); yaw = pitch = 0; look = { yaw: 0, pitch: 0 }; save(); };
  addEventListener('keydown', e => { if (e.key === 'Escape') openPanel(false); });

  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', e => { if (canDrag()) pointer = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  const release = e => { if (pointer?.id === e.pointerId) pointer = null; };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  addEventListener('pointermove', e => {
    if (pointer?.id !== e.pointerId) return;
    turn(-(e.clientX - pointer.x) * spec.rates.yaw, -(e.clientY - pointer.y) * spec.rates.pitch);
    pointer.x = e.clientX; pointer.y = e.clientY;
  });
  canvas.addEventListener('wheel', e => {
    settings.distance = THREE.MathUtils.clamp(settings.distance + e.deltaY * 0.01, spec.distance.min, spec.distance.max);
    save();
  });

  $('cameraBar').hidden = false;
  render();

  const goal = new THREE.Vector3(), matrix = new THREE.Matrix4(), base = new THREE.Quaternion(), offset = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ'), forward = new THREE.Vector3();
  return {
    toggle,
    get yaw() { return yaw; },
    get dragging() { return !!pointer; },
    get firstPerson() { return view() === 'first'; },
    gamepad: (x, y, dt) => turn(-x * spec.rates.gamepad * dt, -y * spec.rates.gamepad * dt),
    setSession(key) {
      if (key === session) return;
      session = key; override = null; look = { yaw: 0, pitch: 0 };
      render();
    },
    // anchor: { seat } while riding, or { eye, target } while playing a game.
    place({ position, top, posture, anchor }) {
      if (view() !== 'first') {
        const d = settings.distance;
        goal.set(position.x + Math.sin(yaw) * d, position.y + Math.max(0.5, 4.5 * d / 8 + 0.5 - pitch * d * 0.5), position.z + Math.cos(yaw) * d);
        camera.position.lerp(goal, 0.15);
        camera.lookAt(position.x, position.y + 1.3 * top / 2, position.z);
        return;
      }
      if (anchor?.eye) {
        camera.position.copy(anchor.eye);
        base.setFromRotationMatrix(matrix.lookAt(anchor.eye, anchor.target, UP));
      } else {
        camera.position.set(position.x, position.y + top * spec.eye[posture], position.z);
        if (anchor?.seat) {
          anchor.seat.getWorldQuaternion(base);
          if (settings.levelHorizon) {
            forward.set(0, 0, 1).applyQuaternion(base);
            base.setFromAxisAngle(UP, Math.atan2(forward.x, forward.z));
          }
          // Seats face +Z; cameras look down -Z.
          base.multiply(offset.setFromAxisAngle(UP, Math.PI));
        }
      }
      if (anchor) camera.quaternion.copy(base).multiply(offset.setFromEuler(euler.set(look.pitch, look.yaw, 0)));
      else camera.quaternion.setFromEuler(euler.set(pitch, yaw, 0));
    }
  };
}
