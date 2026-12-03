import * as THREE from 'three';
import { createHair, updateHair } from './hair.js';
import { addModelParts } from './model-parts.js';
import { FACIAL_HAIR_OPTIONS } from './facial-hair-options.js';

// Photo -> avatar descriptor (small JSON sent to other players).
// Extracts the face crop, skin tone, hair and clothing colours from the photo.
// A server-side ML photo-to-3D model can replace this function; the descriptor format stays the same.
export function analyzePhoto(img) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const s = Math.min(img.width, img.height);
  ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 128, 128);
  const avg = (x, y, w, h) => {
    const d = ctx.getImageData(x, y, w, h).data;
    let r = 0, g = 0, b = 0, n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    return '#' + [r, g, b].map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('');
  };
  const face = document.createElement('canvas');
  face.width = face.height = 96;
  face.getContext('2d').drawImage(c, 24, 8, 80, 80, 0, 0, 96, 96);
  return {
    skin: avg(52, 40, 24, 20),   // cheeks/forehead area
    hair: avg(40, 2, 48, 10),    // top of head
    shirt: avg(40, 92, 48, 16),  // torso area
    pants: avg(40, 112, 48, 14), // lower area
    face: face.toDataURL('image/jpeg', 0.7)
  };
}

export const OPTIONS = {
  hairStyle: ['short', 'long', 'bun', 'mohawk', 'ponytail', 'curly', 'bald'],
  ...FACIAL_HAIR_OPTIONS,
  shirtStyle: ['short', 'long', 'hoodie'],
  pantsStyle: ['long', 'shorts'],
  hat: ['none', 'cap', 'beanie', 'tophat'],
  glasses: ['none', 'round', 'shades'],
  skullShape: ['round', 'oval', 'wide'],
  chinShape: ['round', 'pointed', 'square'],
  earShape: ['rounded', 'attached', 'pointed'],
  nose: ['none', 'small', 'wide', 'straight', 'upturned'],
  faceFeature: ['none', 'freckles', 'beard']
};
export const MOODS = ['neutral', 'happy', 'excited', 'surprised', 'sad', 'angry', 'tired', 'nervous'];
export const CULTURES = ['wave', 'bow', 'namaste', 'handshake', 'nod'];
export const INTERESTS = ['thrill', 'food', 'games', 'relaxing'];
export const EMOTES = { wave: '👋', bow: '🙇', namaste: '🙏', handshake: '🤝', cheer: '🎉', dance: '💃', point: '👉', shrug: '🤷', nod: '🙂', stretch: '🥱', belly: '😋', shakeHead: '🫨', fist: '✊', beckon: '🫴', clap: '👏' };
export const LANGS = { en: 'English', es: 'Español', fr: 'Français', pt: 'Português', ja: '日本語', hi: 'हिन्दी' };
export const FORMAL = ['casual', 'formal'];
export const SPACES = ['normal', 'close', 'wide'];
export const TRAIT_RANGE = [1, 10];
export const HEIGHT_RANGE = [130, 210], BUILD_RANGE = [0.8, 1.3];
export const PROPORTION_RANGE = [0.85, 1.15];
export const FACE_SIZE_RANGE = [0.7, 1.3];
export const WALK_STYLES = ['standard', 'relaxed', 'energetic'];
export const IDLE_GESTURES = ['auto', 'none', ...Object.keys(EMOTES)];

export const defaultAvatar = () => ({
  skin: '#e0ac8c', hair: '#3a2a1a', eyes: '#59402f', hairStyle: 'short', shirt: '#3b82f6', shirtStyle: 'short',
  beardStyle: 'none', beardLength: 'short', mustacheStyle: 'none', mustacheLength: 'short', sideburnStyle: 'none', sideburnLength: 'short',
  pants: '#334155', pantsStyle: 'long', shoes: '#222222', hat: 'none', accent: '#c0392b',
  glasses: 'none', backpack: false, height: 175, build: 1, headSize: 1, shoulders: 1, hips: 1,
  skullShape: 'round', chinShape: 'round', chinSize: 1, eyeSize: 1, eyelidOpenness: 1, noseSize: 1, earShape: 'rounded', earSize: 1,
  nose: 'none', faceFeature: 'none', face: null, usePhoto: true, walkStyle: 'standard', idleGesture: 'auto',
  strength: 5, agility: 5, endurance: 5, mood: 'happy', culture: 'wave', interest: 'thrill', level: 0, lang: 'en', formal: 'casual', space: 'normal'
});

const mat = (color, rough = 0.6) => new THREE.MeshStandardMaterial({ color, roughness: rough });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function makeEyelid(material, upper, eyeSize, openness) {
  const columns = 16, rows = 4, open = [], closed = [], indices = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
    const u = i / columns * 2 - 1, v = j / rows;
    const edge = 0.0296 * Math.sqrt(Math.max(0, 1 - u * u));
    const outside = edge + 0.006, sign = upper ? 1 : -1;
    const x = u * 0.037, z = 0.263 + 0.004 * (1 - u * u);
    open.push(x, sign * (outside + (edge - outside) * v), z);
    closed.push(x, sign * outside * (1 - v), z);
    if (i < columns && j < rows) {
      const a = j * (columns + 1) + i, b = a + 1, c = a + columns + 1, d = c + 1;
      if (upper) indices.push(a, c, b, b, c, d); else indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices); geometry.setAttribute('position', new THREE.Float32BufferAttribute(open, 3));
  geometry.computeVertexNormals();
  const closedGeometry = new THREE.BufferGeometry();
  closedGeometry.setIndex(indices); closedGeometry.setAttribute('position', new THREE.Float32BufferAttribute(closed, 3));
  closedGeometry.computeVertexNormals();
  geometry.morphAttributes.position = [closedGeometry.getAttribute('position')];
  geometry.morphAttributes.normal = [closedGeometry.getAttribute('normal')];
  const lid = new THREE.Mesh(geometry, material);
  lid.name = 'eyelid'; lid.userData.upper = upper; lid.scale.set(eyeSize, eyeSize, 1);
  lid.morphTargetInfluences[0] = 1 - openness;
  return lid;
}

// Height scales the whole stylized body; build widens or narrows it.
export function buildAvatar(input, eyeEnvironment = null, modelDetails = null) {
  const a = { ...defaultAvatar(), ...input };
  if (a.hat && a.hat[0] === '#') { a.accent = a.hat; a.hat = 'hardhat'; } // NPC work helmets
  const h = clamp(a.height, ...HEIGHT_RANGE) / 175, b = clamp(a.build, ...BUILD_RANGE);
  const headSize = clamp(a.headSize, ...PROPORTION_RANGE), shoulders = clamp(a.shoulders, ...PROPORTION_RANGE), hips = clamp(a.hips, ...PROPORTION_RANGE);
  const chinSize = clamp(a.chinSize, ...FACE_SIZE_RANGE), eyeSize = clamp(a.eyeSize, ...FACE_SIZE_RANGE), noseSize = clamp(a.noseSize, ...FACE_SIZE_RANGE);
  const earSize = clamp(a.earSize, ...FACE_SIZE_RANGE);
  const eyelidOpenness = Number.isFinite(a.eyelidOpenness) ? clamp(a.eyelidOpenness, 0, 1) : 1;
  const skullShape = a.skullShape === 'oval' ? [0.9, 1.13, 0.97] : a.skullShape === 'wide' ? [1.16, 0.94, 1.05] : [1, 1, 1];
  const outer = new THREE.Group(), body = new THREE.Group();
  body.scale.set(h * b, h, h * b); outer.add(body);
  body.userData.walkStyle = a.walkStyle;
  body.userData.shoulders = shoulders;
  body.userData.eyelidOpenness = eyelidOpenness;
  const hairTop = a.hairStyle === 'bun' ? 2.09 : a.hairStyle === 'mohawk' ? 2.07 : 2.01;
  const hatTop = a.hat === 'tophat' ? 2.25 : a.hat === 'beanie' ? 2.06 : a.hat === 'cap' ? 2.055 : a.hat === 'hardhat' ? 2.05 : 0;
  outer.userData.top = (1.5 + (0.2 + (Math.max(hairTop, hatTop) - 1.7) * skullShape[1]) * headSize) * h;
  const add = (parent, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  const skin = mat(a.skin, 0.5), shirt = mat(a.shirt), pants = mat(a.pants), hairM = mat(a.hair, 0.9), acc = mat(a.accent, 0.5);
  hairM.vertexColors = true;

  const waist = new THREE.Group(); waist.name = 'waist'; waist.position.y = 0.93; body.add(waist);
  const upper = new THREE.Group(); upper.position.y = -0.93; waist.add(upper);
  // head group pivots at the neck so it can nod, turn and tilt
  const H = new THREE.Group(); H.position.set(0, 1.5, 0); upper.add(H);
  const headScale = new THREE.Group(); headScale.position.set(0, -1.5 * headSize, 0); headScale.scale.setScalar(headSize); H.add(headScale);
  const skull = new THREE.Group(); skull.name = 'skullShape'; skull.position.y = 1.7; skull.scale.set(...skullShape); headScale.add(skull);
  const HI = new THREE.Group(); HI.position.y = -1.7; skull.add(HI);
  const headGeometry = new THREE.SphereGeometry(0.25, 32, 24), vertices = headGeometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const y = vertices.getY(i), lower = clamp(-y / 0.25, 0, 1);
    const jawWidth = a.chinShape === 'pointed' ? 1 - 0.5 * lower : a.chinShape === 'square' ? 1 + 0.6 * lower : 1;
    vertices.setXYZ(i, vertices.getX(i) * jawWidth, y - 0.07 * (chinSize - 1) * lower, vertices.getZ(i) + 0.06 * (chinSize - 1) * lower);
  }
  headGeometry.computeVertexNormals();
  const jawGeometry = headGeometry.clone(), jawVertices = jawGeometry.attributes.position;
  for (let i = 0; i < jawVertices.count; i++) {
    const lower = clamp((1.65 - (vertices.getY(i) + 1.7)) / 0.13, 0, 1);
    jawVertices.setY(i, vertices.getY(i) - 0.045 * lower);
    jawVertices.setZ(i, vertices.getZ(i) - 0.012 * lower);
  }
  jawGeometry.computeVertexNormals();
  headGeometry.morphAttributes.position = [jawVertices];
  headGeometry.morphAttributes.normal = [jawGeometry.attributes.normal];
  const head = add(HI, headGeometry, skin, 0, 1.7, 0); head.name = 'head';
  const earGeometry = new THREE.SphereGeometry(1, 20, 16), earVertices = earGeometry.attributes.position;
  for (let i = 0; i < earVertices.count; i++) {
    const y = earVertices.getY(i);
    if (a.earShape === 'pointed' && y > 0) earVertices.setXYZ(i, earVertices.getX(i) * (1 - 0.45 * y), y * 1.35, earVertices.getZ(i) * (1 - 0.35 * y));
    else if (a.earShape === 'attached' && y < 0) earVertices.setX(i, earVertices.getX(i) * (1 + 0.4 * y));
  }
  earGeometry.computeVertexNormals();
  const innerEar = mat(new THREE.Color(a.skin).lerp(new THREE.Color('#75413c'), 0.3), 0.65);
  for (const s of [-1, 1]) {
    const ear = new THREE.Group(); ear.name = s < 0 ? 'earL' : 'earR'; ear.position.set(s * 0.247, 1.7, 0.04); ear.scale.setScalar(earSize); HI.add(ear);
    add(ear, earGeometry, skin, 0, 0, 0).scale.set(0.05, 0.08, 0.03);
    add(ear, new THREE.SphereGeometry(1, 16, 12), innerEar, s * 0.008, 0.005, 0.025).scale.set(0.025, 0.049, 0.009);
  }
  const hasFace = !!a.face && a.usePhoto !== false;
  if (hasFace) {
    const tex = new THREE.TextureLoader().load(a.face);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), new THREE.MeshBasicMaterial({ map: tex }));
    face.position.set(0, 1.7, 0.2); HI.add(face);
  }
  if (a.nose !== 'none') {
    const nose = add(HI, new THREE.SphereGeometry(0.03, 16, 12), skin, 0, a.nose === 'upturned' ? 1.69 : 1.68, 0.25);
    nose.name = 'nose';
    const shape = a.nose === 'wide' ? [1.3, 0.9, 0.85] : a.nose === 'straight' ? [0.7, 1.5, 1.15] : a.nose === 'upturned' ? [0.85, 0.75, 1.2] : [0.75, 1, 0.8];
    nose.scale.set(...shape.map(n => n * noseSize));
  }
  const white = new THREE.MeshPhysicalMaterial({ color: '#f4f1ec', roughness: 0.24, clearcoat: 0.8, clearcoatRoughness: 0.08 });
  const iris = mat(a.eyes, 0.35), pupil = mat('#111111', 0.25);
  const corneaMaterial = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, envMap: eyeEnvironment, envMapIntensity: 1 });
  for (const s of [-1, 1]) {
    const eye = add(HI, new THREE.SphereGeometry(0.037, 16, 12), white, s * 0.085, 1.72, 0.225);
    eye.name = 'eye'; eye.scale.set(eyeSize, 0.8 * eyeSize, 0.45);
    const gaze = new THREE.Group(); gaze.name = 'eyeGaze'; gaze.position.set(s * 0.085, 1.72, 0); gaze.userData.baseX = s * 0.085; HI.add(gaze);
    gaze.scale.set(eyeSize, eyeSize, 1);
    gaze.visible = eyelidOpenness > 0;
    add(gaze, new THREE.SphereGeometry(0.019, 16, 12), iris, 0, 0, 0.241).scale.z = 0.4;
    add(gaze, new THREE.SphereGeometry(0.009, 12, 8), pupil, 0, 0, 0.249).scale.z = 0.4;
    const cornea = add(gaze, new THREE.SphereGeometry(0.024, 20, 16), corneaMaterial, 0, 0, 0.25);
    cornea.name = 'cornea'; cornea.scale.z = 0.42; cornea.castShadow = false;
    for (const upperLid of [true, false]) {
      const lid = makeEyelid(skin, upperLid, eyeSize, eyelidOpenness);
      lid.position.set(s * 0.085, 1.72, 0); HI.add(lid);
    }
  }
  if (a.faceFeature === 'freckles') {
    for (const s of [-1, 1]) for (const [x, y] of [[0.10, 1.67], [0.13, 1.66], [0.11, 1.65]]) {
      const freckle = add(HI, new THREE.SphereGeometry(0.006, 8, 8), mat('#7b4a32'), s * x, y, 0.25);
      freckle.name = 'freckle';
    }
  } else if (a.faceFeature === 'beard') {
    const beard = add(HI, new THREE.SphereGeometry(0.16, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), hairM, 0, 1.66, 0.12);
    beard.name = 'beard'; beard.scale.set(1, 0.7, 0.8);
  }
  const facialHair = mat(a.hair, 0.9);
  const lengths = { short: 0, medium: 1, long: 2 };
  if (['full', 'goatee'].includes(a.beardStyle)) {
    const length = lengths[a.beardLength] ?? 0;
    const beard = new THREE.Group(); beard.name = 'facialBeard'; beard.position.y = 1.66; HI.add(beard);
    const chin = add(beard, new THREE.SphereGeometry(1, 24, 16), facialHair, 0, -0.115 - length * 0.025, 0.21);
    chin.name = 'facialBeardChin';
    chin.scale.set(a.beardStyle === 'full' ? 0.17 : 0.075, 0.075 + length * 0.025, 0.065);
    if (a.beardStyle === 'full') for (const s of [-1, 1]) {
      const cheek = add(beard, new THREE.SphereGeometry(1, 16, 12), facialHair, s * 0.145, -0.065, 0.19);
      cheek.scale.set(0.06, 0.07, 0.045); cheek.rotation.z = s * -0.35;
    }
  }
  if (['classic', 'handlebar'].includes(a.mustacheStyle)) {
    const length = lengths[a.mustacheLength] ?? 0;
    const mustache = new THREE.Group(); mustache.name = 'mustache'; HI.add(mustache);
    for (const s of [-1, 1]) {
      const lobe = add(mustache, new THREE.SphereGeometry(1, 16, 12), facialHair, s * (0.034 + length * 0.006), 1.668, 0.263);
      lobe.scale.set(0.038 + length * 0.012, 0.012 + length * 0.003, 0.015);
      lobe.rotation.z = s * (a.mustacheStyle === 'handlebar' ? 0.35 : -0.12);
    }
  }
  if (['straight', 'tapered'].includes(a.sideburnStyle)) {
    const length = 0.065 + (lengths[a.sideburnLength] ?? 0) * 0.04;
    for (const s of [-1, 1]) {
      const sideburn = add(HI, new THREE.CylinderGeometry(0.025, a.sideburnStyle === 'tapered' ? 0.008 : 0.025, length, 12), facialHair, s * 0.205, 1.76 - length / 2, 0.17);
      sideburn.name = 'sideburn'; sideburn.scale.z = 1.5;
    }
  }
  add(upper, new THREE.CylinderGeometry(0.08, 0.09, 0.12), skin, 0, 1.48, 0);

  // hair
  const cap = () => {
    const geometry = new THREE.SphereGeometry(0.27, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const positions = geometry.attributes.position, colors = [];
    for (let i = 0; i < positions.count; i++) {
      const shade = 0.82 + 0.18 * Math.abs(Math.sin(Math.atan2(positions.getZ(i), positions.getX(i)) * 11 + positions.getY(i) * 8));
      colors.push(shade, shade, shade);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mesh = add(HI, geometry, hairM, 0, 1.74, -0.02); mesh.name = 'hairCap'; return mesh;
  };
  if (a.hairStyle === 'short') cap();
  else if (a.hairStyle === 'long') cap();
  else if (a.hairStyle === 'bun') { cap(); add(HI, new THREE.SphereGeometry(0.11, 16, 12), hairM, 0, 1.98, -0.12); }
  else if (a.hairStyle === 'mohawk') add(HI, new THREE.BoxGeometry(0.07, 0.2, 0.4), hairM, 0, 1.97, -0.02);
  else if (a.hairStyle === 'ponytail') cap();
  else if (a.hairStyle === 'curly') {
    cap();
    for (const x of [-0.16, 0, 0.16]) for (const z of [-0.12, 0.08]) add(HI, new THREE.SphereGeometry(0.1, 12, 10), hairM, x, 1.91, z);
  }
  if (a.hairStyle !== 'bald' || a.faceFeature === 'beard') createHair(HI, body, hairM, a.hairStyle, upper, [
    a.chinShape === 'square' ? 0.31 : 0.27, chinSize > 1 ? 0.3 : 0.27, 0.28
  ]);

  // hats
  if (a.hat === 'cap') { add(HI, new THREE.SphereGeometry(0.285, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), acc, 0, 1.77, 0); add(HI, new THREE.BoxGeometry(0.32, 0.03, 0.2), acc, 0, 1.78, 0.3); }
  else if (a.hat === 'beanie') add(HI, new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 1.7), acc, 0, 1.76, 0);
  else if (a.hat === 'tophat') { add(HI, new THREE.CylinderGeometry(0.28, 0.28, 0.03, 24), acc, 0, 1.93, 0); add(HI, new THREE.CylinderGeometry(0.17, 0.17, 0.32, 24), acc, 0, 2.09, 0); }
  else if (a.hat === 'hardhat') add(HI, new THREE.SphereGeometry(0.29, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), acc, 0, 1.76, 0);

  // glasses
  if (a.glasses === 'round') {
    const m = mat('#222', 0.3);
    for (const s of [-1, 1]) { const r = add(HI, new THREE.TorusGeometry(0.06, 0.012, 8, 20), m, s * 0.09, 1.72, 0.28); r.castShadow = false; }
    add(HI, new THREE.BoxGeometry(0.06, 0.012, 0.012), m, 0, 1.72, 0.28);
  } else if (a.glasses === 'shades') {
    const m = mat('#050505', 0.2);
    for (const s of [-1, 1]) add(HI, new THREE.BoxGeometry(0.12, 0.07, 0.02), m, s * 0.09, 1.72, 0.28);
    add(HI, new THREE.BoxGeometry(0.06, 0.015, 0.015), m, 0, 1.73, 0.28);
  }

  // expressive face parts
  const dark = mat('#3a1d1d', 0.8);
  const lips = mat(new THREE.Color(a.skin).lerp(new THREE.Color('#a64d51'), 0.45), 0.4);
  const mouth = new THREE.Group(); mouth.name = 'mouth'; mouth.position.set(0, 1.64, 0.26); HI.add(mouth);
  const lipCurve = points => new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const upperLip = add(mouth, new THREE.TubeGeometry(lipCurve([[-0.05, 0, 0], [-0.025, 0.017, 0.001], [0, 0.022, 0.002], [0.025, 0.017, 0.001], [0.05, 0, 0]]), 24, 0.006, 8), lips, 0, 0, 0);
  upperLip.name = 'upperLip';
  const lowerLip = add(mouth, new THREE.TubeGeometry(lipCurve([[-0.05, 0, 0], [-0.025, 0.005, 0.001], [0, 0.009, 0.002], [0.025, 0.005, 0.001], [0.05, 0, 0]]), 24, 0.007, 8), lips, 0, 0, 0);
  lowerLip.name = 'lowerLip';
  const mouthLine = add(mouth, new THREE.TubeGeometry(lipCurve([[-0.045, 0, 0.002], [0, 0.015, 0.003], [0.045, 0, 0.002]]), 16, 0.002, 6), dark, 0, 0, 0);
  mouthLine.name = 'mouthLine';
  const cavity = add(mouth, new THREE.CircleGeometry(1, 24), dark, 0, 0, 0.001);
  cavity.name = 'mouthCavity'; cavity.visible = false;
  const brows = mat(a.hair, 0.9);
  for (const [n, sx] of [['browL', -1], ['browR', 1]]) { const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.014, 0.014), brows); b2.name = n; b2.position.set(sx * 0.09, 1.78, 0.25); HI.add(b2); }
  const sweat = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), new THREE.MeshStandardMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.85 })); sweat.name = 'sweat'; sweat.position.set(0.2, 1.8, 0.14); sweat.visible = false; HI.add(sweat);
  for (const s of [-1, 1]) {
    const line = add(HI, new THREE.BoxGeometry(0.055, 0.004, 0.004), dark, s * 0.085, 1.72, 0.27);
    line.scale.x = eyeSize; line.name = 'sleepLid'; line.visible = eyelidOpenness === 0;
  }
  H.name = 'headPivot'; body.name = 'body'; body.userData.hasFace = hasFace; outer.userData.hasFace = hasFace;

  // torso
  add(body, new THREE.CapsuleGeometry(0.18, 0.12, 8, 16), shirt, 0, 0.88, 0);
  const torso = add(upper, new THREE.CapsuleGeometry(0.22, 0.31, 8, 16), shirt, 0, 1.2, 0);
  torso.name = 'torso'; torso.scale.x = shoulders;
  if (modelDetails) {
    const base = new THREE.Color(a.vest || a.shirt);
    const light = base.clone().lerp(new THREE.Color('#ffffff'), 0.35);
    const metal = base.clone().lerp(new THREE.Color('#ffffff'), 0.7);
    const detail = addModelParts(upper, modelDetails, [mat(light), mat(metal, 0.3)], 'scriptedAvatarDetail');
    detail.scale.x = shoulders;
  }
  if (a.vest) add(upper, new THREE.CylinderGeometry(0.235, 0.235, 0.3, 20, 1, true), new THREE.MeshStandardMaterial({ color: a.vest, side: THREE.DoubleSide, emissive: a.vest, emissiveIntensity: 0.25 }), 0, 1.15, 0);
  if (a.shirtStyle === 'hoodie') add(upper, new THREE.SphereGeometry(0.17, 16, 12), shirt, 0, 1.52, -0.13);
  if (a.backpack) { add(upper, new THREE.BoxGeometry(0.34, 0.45, 0.16), acc, 0, 1.2, -0.28); }

  // arms (pivot at the shoulder so they swing naturally)
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.name = s < 0 ? 'armL' : 'armR'; arm.position.set(s * 0.34 * shoulders, 1.42, 0); upper.add(arm);
    if (a.shirtStyle === 'short') {
      add(arm, new THREE.CapsuleGeometry(0.075, 0.08, 6, 12), shirt, 0, -0.1, 0);
      add(arm, new THREE.CapsuleGeometry(0.065, 0.07, 6, 12), skin, 0, -0.265, 0);
    } else add(arm, new THREE.CapsuleGeometry(0.07, 0.2, 6, 12), shirt, 0, -0.17, 0);
    const elbow = new THREE.Group(); elbow.name = s < 0 ? 'elbowL' : 'elbowR'; elbow.position.y = -0.34; arm.add(elbow);
    const sleeve = a.shirtStyle === 'short' ? skin : shirt;
    add(elbow, new THREE.SphereGeometry(0.065, 12, 8), sleeve, 0, 0, 0);
    add(elbow, new THREE.CapsuleGeometry(0.06, 0.21, 6, 12), sleeve, 0, -0.17, 0);
    const hand = new THREE.Group(); hand.name = s < 0 ? 'handL' : 'handR'; hand.position.y = -0.34; elbow.add(hand);
    add(hand, new THREE.SphereGeometry(0.06, 12, 10), skin, 0, 0, 0).scale.set(1, 1, 0.7);
    const fingers = new THREE.Group(); fingers.name = s < 0 ? 'fingersL' : 'fingersR'; hand.add(fingers);
    hand.userData.fingerJoints = [];
    for (let i = 0; i < 4; i++) {
      let parent = fingers;
      for (let j = 0; j < 3; j++) {
        const joint = new THREE.Group(); joint.position.set(j ? 0 : (i - 1.5) * 0.025, j ? -0.023 : -0.045, 0);
        if (i === 0 && j === 0) joint.name = s < 0 ? 'pointFingerL' : 'pointFingerR';
        parent.add(joint);
        add(joint, new THREE.CapsuleGeometry(0.011, 0.012, 4, 8), skin, 0, -0.0115, 0);
        hand.userData.fingerJoints.push({ joint, finger: i, segment: j }); parent = joint;
      }
    }
    const thumb = new THREE.Group(); thumb.name = s < 0 ? 'thumbL' : 'thumbR'; thumb.position.set(-s * 0.055, -0.015, 0); thumb.rotation.z = -s * 0.65; hand.add(thumb);
    add(thumb, new THREE.CapsuleGeometry(0.014, 0.02, 4, 8), skin, 0, -0.02, 0);
    const thumbTip = new THREE.Group(); thumbTip.position.y = -0.04; thumb.add(thumbTip);
    add(thumbTip, new THREE.CapsuleGeometry(0.012, 0.017, 4, 8), skin, 0, -0.017, 0);
    hand.userData.thumb = thumb; hand.userData.thumbTip = thumbTip;
    if (s > 0) {
      const food = add(hand, new THREE.SphereGeometry(0.06, 12, 8), mat('#d99543'), 0, -0.03, 0.09);
      food.name = 'eatProp'; food.visible = false;
      const drink = add(hand, new THREE.CylinderGeometry(0.045, 0.035, 0.13, 12), mat('#b3dbea', 0.3), 0, -0.04, 0.1);
      drink.name = 'drinkProp'; drink.visible = false;
    }
  }
  // legs (pivot at the hip)
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.name = s < 0 ? 'legL' : 'legR'; leg.position.set(s * 0.12 * hips, 0.78, 0); body.add(leg);
    add(leg, new THREE.CapsuleGeometry(a.pantsStyle === 'shorts' ? 0.1 : 0.09, 0.18, 6, 12), pants, 0, -0.17, 0);
    const knee = new THREE.Group(); knee.name = s < 0 ? 'kneeL' : 'kneeR'; knee.position.y = -0.37; leg.add(knee);
    const lower = a.pantsStyle === 'shorts' ? skin : pants;
    add(knee, new THREE.SphereGeometry(0.08, 12, 8), lower, 0, 0, 0);
    add(knee, new THREE.CapsuleGeometry(0.08, 0.16, 6, 12), lower, 0, -0.17, 0);
    add(knee, new THREE.BoxGeometry(0.15, 0.08, 0.27), mat(a.shoes, 0.7), 0, -0.36, 0.05);
  }
  return outer;
}

const parts = g => g.userData.parts || (g.userData.parts = {
  ...Object.fromEntries(['body', 'waist', 'headPivot', 'head', 'beard', 'facialBeard', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR', 'legL', 'legR', 'kneeL', 'kneeR', 'mouth', 'upperLip', 'lowerLip', 'mouthLine', 'mouthCavity', 'browL', 'browR', 'sweat', 'eatProp', 'drinkProp'].map(n => [n, g.getObjectByName(n)])),
  lids: g.getObjectsByProperty('name', 'sleepLid'),
  eyelids: g.getObjectsByProperty('name', 'eyelid'),
  corneas: g.getObjectsByProperty('name', 'cornea'),
  eyes: g.getObjectsByProperty('name', 'eyeGaze')
});
const PI = Math.PI;

function blinkAmount(body, t, paused) {
  let blink = body.userData.blink;
  if (!blink || t < blink.last) {
    const seed = (body.id * 0.61803398875) % 1;
    blink = body.userData.blink = { seed, next: t + 2.8 + seed * 2, count: 0, last: t };
  }
  blink.last = t;
  if (paused) { blink.next = t + 2.8 + blink.seed * 2; return 0; }
  const elapsed = t - blink.next;
  if (elapsed >= 0.23) {
    blink.count++;
    const variation = (blink.seed + blink.count * 0.38196601125) % 1;
    blink.next = t + 2.8 + variation * 2;
    return 0;
  }
  if (elapsed < 0) return 0;
  return elapsed < 0.09 ? elapsed / 0.09 : 1 - (elapsed - 0.09) / 0.14;
}

// Full-body pose: gait, posture, mood, temperature, fatigue, injury, carrying and emotes.
// s: {moving, speed, sprint, mood, tired(0-1), temp('cold'|'hot'|''), hurt, carry, push, stumble(0-1), look, emote, et,
//     slope (rise per metre along travel), sway (0-1 instability), calm (reduced motion), speech (width/open/jaw)}
export function animateAvatar(g, t, s = {}) {
  const P = parts(g), mood = s.mood || 'neutral', tired = s.tired || 0;
  if (!P.body) return;
  let swing = s.moving ? 0.6 * (s.sprint ? 1.35 : 1) * (1 - 0.3 * tired) : 0;
  if (P.body.userData.walkStyle === 'relaxed') swing *= 0.7;
  else if (P.body.userData.walkStyle === 'energetic' && !s.calm) swing *= 1.3;
  if (mood === 'happy' || mood === 'excited') swing *= 1.15; else if (mood === 'sad' || mood === 'tired') swing *= 0.7;
  const ph = Math.sin(t * (s.speed || 8));
  let aL = -ph * swing, aR = ph * swing, lL = ph * swing, lR = -ph * swing, aLz = 0.05, aRz = -0.05;
  let elbowL = s.moving ? -0.2 - Math.max(0, -ph) * 0.35 : 0;
  let elbowR = s.moving ? -0.2 - Math.max(0, ph) * 0.35 : 0;
  let kneeL = s.moving ? Math.max(0, ph) * 0.75 : 0;
  let kneeR = s.moving ? Math.max(0, -ph) * 0.75 : 0;
  let fist = 0, beckonCurl = 0;
  const look = Number.isFinite(s.look) ? clamp(s.look, -1.2, 1.2) : 0;
  let lean = tired * 0.25 + (s.sprint && s.moving ? 0.15 : 0), hx = 0, hy = look * 0.65, hz = 0, bz = 0, bob = Math.sin(t * 6) * 0.008 * (1 + tired * 4), shake = 0, shoulderLift = 0;
  if (s.moving && P.body.userData.walkStyle === 'energetic' && !s.calm) bob += Math.abs(ph) * 0.035;
  if (mood === 'sad') { lean += 0.15; hx = 0.35; } else if (mood === 'tired') { lean += 0.2; hx = 0.2; }
  else if (mood === 'angry') { aLz = -0.12; aRz = 0.12; hx = 0.1; } else if (mood === 'happy') hx = -0.08;
  else if (mood === 'excited') bob += Math.abs(Math.sin(t * 7)) * 0.04;
  else if (mood === 'nervous') { shake = Math.sin(t * 25) * 0.012; hy += Math.sin(t * 2.2) * 0.3; }
  if (s.hurt) { lL *= 0.3; bz = Math.sin(t * (s.speed || 8)) * 0.08 * (s.moving ? 1 : 0); lean += 0.15; hx += 0.2; aR = Math.min(aR, -0.5); aRz = -0.7; }
  if (s.temp === 'cold') { shake += Math.sin(t * 38) * 0.03; if (!s.moving) { aL = aR = -0.9; aLz = -0.55; aRz = 0.55; } }
  if (s.temp === 'hot' && !s.moving && (t % 6) < 0.9) { aR = -2.5; aRz = -0.2 + Math.sin(t * 10) * 0.2; }
  if (s.carry) { aL = aR = -1.15; elbowL = elbowR = -0.45; aLz = 0.15; aRz = -0.15; lean -= 0.1; fist = 0.65; }
  if (s.push) { aL = aR = -1.4; elbowL = elbowR = -0.25; lean += 0.3; }
  if (s.stumble) { lean += 0.7 * s.stumble; aL = aR = -1.2 * s.stumble; }

  const sl = Math.max(-0.6, Math.min(0.6, s.slope || 0));
  lean += sl * 0.9; // lean into an uphill, back on a downhill
  if (s.moving && Math.abs(sl) > 0.12) bob -= Math.abs(sl) * 0.08; // knees bend on steep ground
  const sway = s.sway || 0;
  if (sway > 0.25) { aLz = -(0.5 + sway); aRz = 0.5 + sway; aL = aR = -0.2; bz += Math.sin(t * 9) * sway * 0.14; } // arms out to balance

  const e = s.emote, et = s.et || 0;
  const gesturing = e && !s.moving && !s.activity;
  if (gesturing) {
    const env = Math.sin(Math.min(et / 2.5, 1) * PI);
    if (e === 'wave') { aR = -2.6; elbowR = -0.45; aRz = -0.3 + Math.sin(et * 12) * (s.calm ? 0.1 : 0.35); }
    else if (e === 'bow') { lean = 0.9 * env; hx = 0.3 * env; }
    else if (e === 'namaste') { aL = aR = -1.0; elbowL = elbowR = -0.8; aLz = 0.45; aRz = -0.45; lean += 0.3 * env; hx = 0.3; }
    else if (e === 'handshake') { aR = -1.2 + Math.sin(et * 14) * 0.12; elbowR = -0.4; aRz = -0.15; }
    else if (e === 'cheer') { aL = aR = -2.8; elbowL = elbowR = -0.3; aLz = -0.4; aRz = 0.4; bob += Math.abs(Math.sin(et * 8)) * 0.14; }
    else if (e === 'dance') { const w = Math.sin(et * 8); aL = -1.5 + w * 0.8; aR = -1.5 - w * 0.8; bz = w * 0.15; lL = w * 0.4; lR = -w * 0.4; bob += Math.abs(w) * 0.05; hz = w * 0.15; }
    else if (e === 'point') { aR = -1.55; elbowR = 0; aRz = -0.08; }
    else if (e === 'shrug') { aL = aR = -0.5; elbowL = elbowR = -0.65; aLz = -0.6; aRz = 0.6; hz = 0.2 * env; shoulderLift = 0.1 * env; }
    else if (e === 'nod') hx = Math.sin(et * 8) * 0.25 * env * (s.calm ? 0.35 : 1);
    else if (e === 'shakeHead') hy += Math.sin(et * 8) * 0.45 * env * (s.calm ? 0.35 : 1);
    else if (e === 'stretch') { aL = aR = -3.0; aLz = -0.2; aRz = 0.2; lean = -0.2; }
    else if (e === 'belly') { aR = -0.9; aRz = -0.5; lean += 0.05; }
    else if (e === 'fist') { aR = -0.65; elbowR = -0.8; fist = env; }
    else if (e === 'beckon') { aR = -1.15; elbowR = -0.75; aRz = -0.15; beckonCurl = (1 - Math.cos(et * 8)) * 0.5; }
    else if (e === 'clap') { const clap = (1 + Math.cos(et * 10)) * 0.5; aL = aR = -0.9; elbowL = elbowR = -0.9; const close = Math.asin(clamp((P.armR.position.x - 0.055) / 0.55, 0, 1)); aLz = close * (0.4 + 0.6 * clap); aRz = -aLz; }
  }
  if (s.activity === 'sit' || s.activity === 'ride') { lL = lR = -1.35; kneeL = kneeR = 1.35; bob -= 0.3; }
  else if (s.activity === 'lie' || s.activity === 'sleep') { lean = 0; bob = 0.25; lL = lR = kneeL = kneeR = 0; aL = aR = elbowL = elbowR = 0; fist = 0; }
  else if (s.activity === 'kneel') { lL = lR = -0.35; kneeL = kneeR = 1.92; bob = -0.43 * P.body.scale.y; }
  else if (s.activity === 'crawl') {
    const w = s.moving ? Math.sin(t * (s.speed || 5)) : 0;
    lean = 0; bob = 0.5 * P.body.scale.y;
    aL = -1.05 + w * 0.15; aR = -1.05 - w * 0.15; elbowL = elbowR = -1.6;
    lL = -1.55 - w * 0.15; lR = -1.55 + w * 0.15; kneeL = kneeR = 1.5; hx = -0.35;
  }
  else if (s.activity === 'swim') {
    const w = s.moving ? Math.sin(t * (s.speed || 6)) : 0;
    lean = 0; bob = (0.32 + (s.moving ? Math.sin(t * 3) * 0.02 : 0)) * P.body.scale.y;
    aL = -2.35 + w * 0.65; aR = -2.35 - w * 0.65; elbowL = elbowR = -0.4;
    lL = w * 0.3; lR = -w * 0.3; kneeL = 0.25 + Math.max(0, w) * 0.3; kneeR = 0.25 + Math.max(0, -w) * 0.3; hx = -0.45;
  }
  else if (s.activity === 'climb') {
    const w = s.moving ? Math.sin(t * (s.speed || 5)) : 0;
    aL = -2.45 + w * 0.45; aR = -2.45 - w * 0.45; elbowL = elbowR = -0.5;
    lL = -0.45 + w * 0.35; lR = -0.45 - w * 0.35; kneeL = 0.7 + Math.max(0, w) * 0.5; kneeR = 0.7 + Math.max(0, -w) * 0.5;
  }
  else if (s.activity === 'eat' || s.activity === 'drink') { aR = -1.0 + Math.sin(t * 4) * 0.15; elbowR = -1.15; aRz = -0.25; fist = 0.55; }
  else if (s.activity === 'sport') lR = -0.4 - Math.max(0, Math.sin(t * 5)) * 0.7;
  else if (s.activity === 'game') { aR = -1.2 + Math.sin(t * 4) * 0.4; elbowR = -0.4; }
  else if (s.jumping) { aL = aR = -1.5; elbowL = elbowR = -0.4; lL = lR = -0.35; kneeL = kneeR = 0.75; }
  if (!s.calm && !s.moving && !s.activity && !gesturing && !s.jumping) {
    const idle = Math.sin(t * 1.1 + P.body.id * 0.3);
    hz += idle * 0.018; bz += idle * 0.008;
  }
  P.armL.rotation.set(aL, 0, aLz); P.armR.rotation.set(aR, 0, aRz);
  P.armL.position.y = P.armR.position.y = 1.42 + shoulderLift;
  P.elbowL.rotation.x = clamp(elbowL, -2.2, 0); P.elbowR.rotation.x = clamp(elbowR, -2.2, 0);
  P.handL.rotation.set(0, 0, 0);
  P.handR.rotation.set(0, 0, gesturing && e === 'wave' ? Math.sin(et * 12) * (s.calm ? 0.1 : 0.35) : 0);
  const point = gesturing && e === 'point';
  for (const [hand, right] of [[P.handL, false], [P.handR, true]]) {
    for (const { joint, finger, segment } of hand.userData.fingerJoints) {
      const curl = point && right ? (finger === 0 ? 0 : 1) : gesturing && e === 'beckon' && right ? beckonCurl : fist;
      joint.rotation.x = -curl * [1.05, 1.15, 0.8][segment];
    }
    const thumbCurl = point && right ? 1 : gesturing && e === 'beckon' && right ? beckonCurl * 0.4 : fist;
    hand.userData.thumb.rotation.x = -thumbCurl * 0.9;
    hand.userData.thumbTip.rotation.x = -thumbCurl * 0.8;
  }
  P.legL.rotation.x = lL; P.legR.rotation.x = lR;
  P.kneeL.rotation.x = clamp(kneeL, 0, 2.2); P.kneeR.rotation.x = clamp(kneeR, 0, 2.2);
  if (s.calm) { shake = 0; if (!['lie', 'sleep', 'kneel', 'crawl', 'swim'].includes(s.activity)) bob *= 0.2; bz *= 0.4; }
  P.body.rotation.set(['lie', 'sleep', 'crawl', 'swim'].includes(s.activity) ? PI / 2 : 0, 0, 0); P.body.position.y = bob;
  P.waist.rotation.set(clamp(lean, -0.6, 1), 0, bz + shake);
  P.headPivot.rotation.set(hx, hy, hz);
  const blinking = blinkAmount(P.body, t, s.calm || s.activity === 'sleep');
  const openness = s.activity === 'sleep' ? 0 : P.body.userData.eyelidOpenness * (1 - blinking);
  const idleGaze = s.calm || s.activity === 'sleep' ? 0 : (1 - Math.min(1, Math.abs(look) * 10)) * Math.sin(t * 0.7 + P.body.id * 0.4);
  for (const eye of P.eyes) {
    eye.position.x = eye.userData.baseX + clamp(look * 0.015 + idleGaze * 0.004, -0.017, 0.017);
    eye.position.y = 1.72 + idleGaze * 0.002;
    eye.visible = openness > 0;
  }
  P.eyelids.forEach(lid => { lid.morphTargetInfluences[0] = 1 - openness; });
  P.lids.forEach(lid => { lid.visible = openness === 0; });
  P.corneas.forEach(cornea => { cornea.visible = openness > 0; });
  P.eatProp.visible = s.activity === 'eat'; P.drinkProp.visible = s.activity === 'drink';
  updateHair(P.body.userData.hair, t, { ...s.hair, calm: s.calm });

  const m = P.mouth, bl = P.browL, br = P.browR;
  m.visible = true;
  bl.visible = br.visible = true;
  const smile = mood === 'happy' || mood === 'excited' || mood === 'neutral';
  m.rotation.z = smile ? PI : 0;
  m.scale.set(mood === 'excited' ? 1.3 : 1, mood === 'tired' || mood === 'nervous' ? 0.25 : mood === 'excited' ? 1.4 : 1, 1);
  m.position.y = smile ? 1.665 : 1.635;
  const speech = s.speech || (mood === 'surprised' ? { width: 0.65, open: 0.48, jaw: 0.35 } : null);
  const opening = speech ? clamp(speech.open, 0, 1) : 0, jaw = speech ? clamp(speech.jaw, 0, 1) : 0;
  P.head.morphTargetInfluences[0] = jaw;
  if (P.beard) P.beard.position.y = 1.66 - jaw * 0.025;
  if (P.facialBeard) P.facialBeard.position.y = 1.66 - jaw * 0.025;
  P.mouthCavity.visible = !!speech && opening > 0.01;
  P.mouthLine.visible = !speech || opening <= 0.01;
  P.upperLip.position.set(0, 0, 0); P.lowerLip.position.set(0, 0, 0);
  P.lowerLip.scale.y = 1;
  if (speech) {
    m.rotation.z = 0; m.position.y = 1.64 - jaw * 0.01;
    m.scale.set(clamp(speech.width, 0.4, 1.4), 1, 1);
    P.upperLip.position.set(0, opening * 0.022 - 0.006, 0.004);
    P.lowerLip.position.set(0, -opening * 0.022 + 0.006, 0.004);
    P.lowerLip.scale.y = -1;
    P.mouthCavity.scale.set(0.046, opening * 0.027, 1);
  }
  bl.rotation.z = mood === 'angry' ? -0.45 : mood === 'sad' || mood === 'nervous' ? 0.4 : 0;
  br.rotation.z = -bl.rotation.z;
  bl.position.y = br.position.y = 1.78 + (mood === 'surprised' ? 0.035 : mood === 'excited' || mood === 'nervous' ? 0.02 : 0) - (mood === 'tired' ? 0.015 : 0);
  P.sweat.visible = s.temp === 'hot';
  if (P.sweat.visible) P.sweat.position.y = 1.82 - ((t * 0.7) % 1) * 0.25;
}

export function animateWalk(g, t, moving, speed = 8) { animateAvatar(g, t, { moving, speed }); }
