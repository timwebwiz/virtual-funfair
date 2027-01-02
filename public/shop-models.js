import * as THREE from 'three';
import createRuntime from './angelscript-runtime.mjs';
import { SHIRT_DESIGNS } from './shop-catalog.js';
import { PARK_BRAND } from './park-brand.js';

const SIZES = ['XS', 'S', 'M', 'L', 'XL'];
const SHIRT_COLORS = { black: ['#17171b', '#d8a928'], maroon: ['#7a1f35', '#d8a928'], gold: ['#d8a928', '#17171b'] };
const ITEM_COLORS = {
  1: ['#ffe45c', '#f4fbff', '#e8364f', '#f6c915', '#d9f4ff'],
  2: ['#ffffff', '#fff3c4', '#c8202f', '#f7d35c'],
  3: ['#ffffff', '#d9b48a', '#ffffff', '#ffffff', '#ffffff', '#ff8fc8'],
  4: ['#ffffff', '#fff7e6', '#d8a928']
};

const clamp = (value, low, high, fallback) => Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;

export function createShopModels(runtime, script) {
  const cache = new Map();
  const build = (kind, { shoulders = 1, hips = 1, build: girth = 1, height = 175 } = {}) => {
    const measures = [
      clamp(shoulders, 0.85, 1.15, 1), clamp(hips, 0.85, 1.15, 1),
      clamp(girth, 0.8, 1.3, 1), clamp(height, 130, 210, 175)
    ].map(value => value.toFixed(3));
    const key = `${kind}:${kind === 0 || kind === 5 ? measures.join() : ''}`;
    if (cache.has(key)) return cache.get(key);
    const source = ['SHOULDERS', 'HIPS', 'BUILD', 'HEIGHT']
      .map((name, i) => `const float ${name} = ${measures[i]};\n`).join('') + script;
    if (!runtime.ccall('build_model', 'number', ['string', 'number'], [source, kind])) {
      throw new Error(runtime.UTF8ToString(runtime._model_error()) || 'AngelScript shop model failed');
    }
    const count = runtime._model_part_count();
    if (count < 1 || count > 1000) throw new Error('AngelScript returned an invalid shop model');
    const offset = runtime._model_parts() / Float32Array.BYTES_PER_ELEMENT;
    const values = runtime.HEAPF32.slice(offset, offset + count * 9);
    const parts = Array.from({ length: count }, (_, i) => Array.from(values.subarray(i * 9, i * 9 + 9)));
    if (!parts.every(part => part.every(Number.isFinite))) throw new Error('AngelScript returned an invalid shop part');
    cache.set(key, parts);
    return parts;
  };
  return {
    item: kind => build(kind),
    staffUniform(measurements) {
      const surfaces = new Map();
      for (const [group, material, x, y, z, width, span, depth, angle] of build(5, measurements)) {
        if (!surfaces.has(group)) surfaces.set(group, { anchor: Math.floor(group / 100), material, rings: [] });
        surfaces.get(group).rings.push({ x, y, z, width, depth, from: angle - span, to: angle + span });
      }
      return [...surfaces.values()];
    },
    fitShirt(measurements) {
      const parts = build(0, measurements);
      const rings = group => parts.filter(part => part[0] === group)
        .map(([, color, , y, , width, , depth]) => ({ color, y, width, depth }));
      const label = parts.find(part => part[0] === 4);
      return {
        torso: rings(0), sleeve: rings(1), print: rings(2), trim: rings(3),
        size: SIZES[Math.round(label[5]) - 1], chest: label[2], length: label[3]
      };
    }
  };
}

let models = null;
export const setShopModels = value => { models = value; };
export const getShopModels = () => models;

export async function loadShopModels() {
  const [runtime, response] = await Promise.all([createRuntime(), fetch(new URL('./shop-models.as', import.meta.url))]);
  if (!response.ok) throw new Error(`Shop models: HTTP ${response.status}`);
  const loaded = createShopModels(runtime, await response.text());
  loaded.fitShirt();
  setShopModels(loaded);
}

// Lofts elliptical rings into cloth; angle 0 faces the avatar's front (+z).
function loft(rings, from = -Math.PI, to = Math.PI, segments = 40) {
  const positions = [], uvs = [], indices = [];
  const low = rings[0].y, span = rings[rings.length - 1].y - low || 1;
  rings.forEach(ring => {
    for (let i = 0; i <= segments; i++) {
      const angle = from + (to - from) * i / segments;
      positions.push((ring.x || 0) + Math.sin(angle) * ring.width, ring.y, (ring.z || 0) + Math.cos(angle) * ring.depth);
      uvs.push(i / segments, (ring.y - low) / span);
    }
  });
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < segments; i++) {
      const a = r * (segments + 1) + i, b = a + segments + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const MASCOT = '/funfair-flamingo.svg';
const LOGO = '/park-logo.svg';
const printTextures = new Map();
// The park SVGs have no intrinsic pixel size, which WebGL rejects, so rasterise them first.
function printTexture(url, width, height) {
  if (typeof document === 'undefined') return null;
  const key = `${url}:${width}x${height}`;
  if (printTextures.has(key)) return printTextures.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const image = new Image();
  image.onload = () => {
    const [w, h] = url === MASCOT ? [320, 400] : [1200, 300];
    const scale = Math.min(width / w, height / h);
    canvas.getContext('2d').drawImage(image, (width - w * scale) / 2, (height - h * scale) / 2, w * scale, h * scale);
    texture.needsUpdate = true;
  };
  image.src = url;
  printTextures.set(key, texture);
  return texture;
}

export function addFittedShirt(upper, arms, measurements, design) {
  if (!models || !SHIRT_DESIGNS.includes(design)) return null;
  const fit = models.fitShirt(measurements);
  const [base, trim] = SHIRT_COLORS[design].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide }));
  const add = (parent, geometry, material, name) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name; mesh.castShadow = true; parent.add(mesh);
    return mesh;
  };
  add(upper, loft(fit.torso), base, 'souvenirShirt');
  for (const arm of arms) {
    const rings = fit.sleeve.slice().sort((a, b) => a.y - b.y);
    add(arm, loft(rings.filter(ring => ring.color === 0), -Math.PI, Math.PI, 20), base, 'souvenirShirtSleeve');
    add(arm, loft(rings.filter(ring => ring.color === 1), -Math.PI, Math.PI, 20), trim, 'souvenirShirtCuff');
  }
  for (const ring of fit.trim) {
    const band = add(upper, new THREE.TorusGeometry(1, 0.09, 8, 40), trim, 'souvenirShirtTrim');
    band.rotation.x = Math.PI / 2;
    band.position.y = ring.y;
    band.scale.set(ring.width, ring.depth, 0.16);
  }
  const map = printTexture(design === 'maroon' ? MASCOT : LOGO, 512, 440);
  if (map) add(upper, loft(fit.print, -0.55, 0.55, 14), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8 }), 'souvenirShirtPrint');
  return fit;
}

const textTextures = new Map();
function textTexture(lines, height) {
  if (typeof document === 'undefined') return null;
  const key = lines.join('\n');
  if (textTextures.has(key)) return textTextures.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const size = Math.floor(height / lines.length * 0.82);
  context.fillStyle = PARK_BRAND.maroon;
  context.font = `900 ${size}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  lines.forEach((line, i) => context.fillText(line, 256, (i + 0.5) * height / lines.length, 500));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textTextures.set(key, texture);
  return texture;
}

export const STAFF_BACK_TEXT = 'Staff';
export const STAFF_CAP_TEXT = ["Let's get this", 'party started'];

// Dresses an avatar in the ride operator and game vendor uniform.
export function addStaffUniform({ torso, arms, head, knees }, measurements) {
  const surfaces = models.staffUniform(measurements);
  const solid = (color, roughness = 0.85, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
  const print = (map, extra) => new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8, visible: !!map, ...extra });
  const materials = [
    solid(PARK_BRAND.gold),
    solid('#121012', 0.55),
    solid('#c9ccd1', 0.3, 0.7),
    print(printTexture(LOGO, 512, 128)),
    print(textTexture([STAFF_BACK_TEXT], 188)),
    print(textTexture(STAFF_CAP_TEXT, 150)),
    solid('#08080a', 1),
    solid('#5b5b60', 0.7),
    solid('#c8963a')
  ];
  const names = [null, null, null, 'staffShirtLogo', 'staffShirtLettering', 'staffCapSlogan'];
  const surfaceNames = { 1: ['staffShirt', 'staffBelt'], 2: ['staffShirtSleeve'], 3: ['staffCap'], 4: ['staffBoot'] };
  const anchors = { 1: [torso], 2: arms, 3: [head], 4: knees };
  for (const { anchor, material, rings } of surfaces) {
    const span = rings[0].to - rings[0].from;
    const geometry = loft(rings, rings[0].from, rings[0].to, Math.max(8, Math.round(span * 6)));
    const name = names[material] || (anchor === 1 && (material === 1 || material === 2) ? surfaceNames[1][1] : surfaceNames[anchor][0]);
    for (const parent of anchors[anchor]) {
      const mesh = new THREE.Mesh(geometry, materials[material]);
      mesh.name = name;
      mesh.castShadow = !materials[material].transparent;
      parent.add(mesh);
    }
  }
}

export function buildItemModel(kind) {
  if (!models) return null;
  const group = new THREE.Group();
  group.name = `shopItem:${kind}`;
  const materials = ITEM_COLORS[kind].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.65 }));
  for (const [shape, color, x, y, z, sx, sy, sz, rotation] of models.item(kind)) {
    const geometry = shape === 0 ? new THREE.BoxGeometry(sx, sy, sz)
      : shape === 1 ? new THREE.CylinderGeometry(sx, sz, sy, 18)
        : new THREE.SphereGeometry(1, 12, 10);
    const mesh = new THREE.Mesh(geometry, materials[color]);
    if (shape === 2) mesh.scale.set(sx, sy, sz);
    mesh.position.set(x, y, z);
    mesh.rotation.z = rotation;
    mesh.castShadow = true;
    group.add(mesh);
  }
  const map = kind === 4 ? printTexture(MASCOT, 320, 400) : null;
  if (map) {
    const art = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.375), new THREE.MeshBasicMaterial({ map, transparent: true }));
    art.position.set(0, 0.23, 0.01);
    group.add(art);
  }
  return group;
}
