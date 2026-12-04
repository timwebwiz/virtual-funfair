import * as THREE from 'three';

const DAY = 1440, SYNODIC_MS = 29.530588853 * 86400000, NEW_MOON_MS = 947182440000;
const clamp01 = v => Math.min(1, Math.max(0, v));
const PHASE_NAMES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];

// 0 = new moon, 0.5 = full moon, from the real calendar so each night shows a different phase.
export const moonPhase = (ms = Date.now()) => (((ms - NEW_MOON_MS) / SYNODIC_MS) % 1 + 1) % 1;
export const moonPhaseName = phase => PHASE_NAMES[Math.round(phase * 8) % 8];

// Sun rises at 06:00 and sets at 18:00 (minutes after midnight); the moon trails it by its phase.
export function bodyDirection(clockMin, phaseOffset = 0) {
  const a = 2 * Math.PI * (clockMin - 360 - phaseOffset * DAY) / DAY;
  return new THREE.Vector3(-Math.cos(a), Math.sin(a), -0.3).normalize();
}

export function shadowLightPosition(direction) {
  return new THREE.Vector3(direction.x * 240, Math.max(48, direction.y * 240), direction.z * 240);
}

// 1 from 20:00 to 06:00, fading to 0 across the preceding and following hour.
export function nightAmount(clockMin) {
  const dist = Math.abs((((clockMin - 60 + 720) % DAY) + DAY) % DAY - 720);
  return 1 - clamp01((dist - 300) / 120);
}

const MOON_VERTEX = 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const MOON_FRAGMENT = `uniform float phase; uniform float alpha; varying vec3 vN;
void main(){
  float th = 6.2831853 * phase;
  vec3 L = vec3(sin(th), 0.0, -cos(th));
  float lit = smoothstep(-0.04, 0.06, dot(normalize(vN), L));
  float maria = 0.9 + 0.1 * sin(vN.x * 9.0) * cos(vN.y * 7.0);
  vec3 col = mix(vec3(0.05, 0.06, 0.09), vec3(0.96, 0.95, 0.86) * maria, lit);
  gl_FragColor = vec4(col, alpha);
}`;

function glowTexture(inner, outer) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d'), g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export function createSky(scene) {
  const root = new THREE.Group(); scene.add(root);
  const base = { fog: false, depthWrite: false, depthTest: false };

  const sunMat = new THREE.MeshBasicMaterial({ color: '#fff4c2', ...base });
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(11, 24, 16), sunMat);
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture('rgba(255,240,180,0.9)', 'rgba(255,200,120,0)'), blending: THREE.AdditiveBlending, transparent: true, ...base });
  const sunGlow = new THREE.Sprite(glowMat); sunGlow.scale.set(120, 120, 1);
  const sun = new THREE.Group(); sun.add(sunDisc, sunGlow); root.add(sun);

  const moonMat = new THREE.ShaderMaterial({ uniforms: { phase: { value: 0 }, alpha: { value: 1 } }, vertexShader: MOON_VERTEX, fragmentShader: MOON_FRAGMENT, transparent: true, ...base });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(14, 32, 20), moonMat);
  const moonGlowMat = new THREE.SpriteMaterial({ map: glowTexture('rgba(210,225,255,0.35)', 'rgba(210,225,255,0)'), blending: THREE.AdditiveBlending, transparent: true, ...base });
  const moonGlow = new THREE.Sprite(moonGlowMat); moonGlow.scale.set(90, 90, 1); moon.add(moonGlow);
  root.add(moon);

  const starCount = 1100, starPositions = new Float32Array(starCount * 3), starColors = new Float32Array(starCount * 3);
  let seed = 4242;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < starCount; i++) {
    const y = rand() * 1.05 - 0.05, a = rand() * Math.PI * 2, r = Math.sqrt(1 - Math.min(1, y * y));
    starPositions.set([Math.cos(a) * r * 270, y * 270, Math.sin(a) * r * 270], i * 3);
    const warm = rand(), bright = 0.55 + rand() * 0.45;
    starColors.set([bright, bright * (0.9 + warm * 0.1), bright * (1 - warm * 0.25)], i * 3);
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeometry.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, ...base });
  const stars = new THREE.Points(starGeometry, starMat); stars.frustumCulled = false;
  const starSky = new THREE.Group(); starSky.add(stars); root.add(starSky);
  for (const o of [sunDisc, sunGlow, moon, moonGlow, stars]) o.renderOrder = -10;

  const cloudMat = new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,0.95)', 'rgba(255,255,255,0)'), transparent: true, fog: false, depthWrite: false });
  const clouds = [], cloudLayer = new THREE.Group(); scene.add(cloudLayer);
  for (let i = 0; i < 16; i++) {
    const cloud = new THREE.Group(), puffs = 5 + Math.floor(rand() * 3);
    for (let j = 0; j < puffs; j++) {
      const puff = new THREE.Sprite(cloudMat), w = 26 + rand() * 20;
      puff.scale.set(w, w * (0.45 + rand() * 0.15), 1);
      puff.position.set((j - puffs / 2) * 13 + rand() * 6, rand() * 4, rand() * 8);
      cloud.add(puff);
    }
    cloud.position.set((rand() - 0.5) * 320, 55 + rand() * 25, (rand() - 0.5) * 320);
    cloud.userData.speed = 0.7 + rand() * 0.8;
    cloudLayer.add(cloud); clouds.push(cloud);
  }

  const tint = new THREE.Color(), cloudDay = new THREE.Color('#ffffff'), cloudDusk = new THREE.Color('#ffb48a'), cloudNight = new THREE.Color('#252c45'), cloudRain = new THREE.Color('#6d7480');
  const sunLow = new THREE.Color('#ff8a3c'), sunHigh = new THREE.Color('#fff4c2');

  function update({ clockMin, weather, dt, t, reduceMotion = false, lite = 0, camera, light, date = Date.now() }) {
    camera.getWorldPosition(root.position);
    const night = nightAmount(clockMin), rain = weather === 'rain', phase = moonPhase(date);
    const sunDir = bodyDirection(clockMin), moonDir = bodyDirection(clockMin, phase);
    sun.position.copy(sunDir).multiplyScalar(250);
    sun.visible = sunDir.y > -0.12 && night < 1;
    sunMat.color.lerpColors(sunLow, sunHigh, clamp01(sunDir.y * 3));
    glowMat.opacity = (rain ? 0.2 : 1) * (1 - night);
    sunMat.opacity = 1; sunMat.transparent = rain; if (rain) sunMat.opacity = 0.35;

    moon.position.copy(moonDir).multiplyScalar(240);
    moon.visible = moonDir.y > -0.12;
    moonMat.uniforms.phase.value = phase;
    moonMat.uniforms.alpha.value = (rain ? 0.35 : 1) * (0.3 + 0.7 * night);
    moonGlowMat.opacity = night * (rain ? 0.2 : 0.8) * Math.sin(Math.PI * phase) ** 2;

    starMat.opacity = night * (rain ? 0.12 : 0.9) * (reduceMotion ? 1 : 0.88 + 0.12 * Math.sin(t * 1.7));
    stars.visible = night > 0.01 && lite < 2;
    starSky.rotation.y = t * 0.002;

    const dusk = !rain && night < 1 && (clockMin > 1020 || clockMin < 480) ? 1 : 0;
    tint.copy(rain ? cloudRain : cloudDay).lerp(cloudDusk, rain ? 0 : dusk * (1 - night) * 0.8).lerp(cloudNight, night);
    cloudMat.color.copy(tint);
    cloudMat.opacity = rain ? 0.95 : 0.8 - night * 0.3;
    const wind = (rain ? 2.4 : 1) * (reduceMotion ? 0.25 : 1), visibleClouds = lite >= 2 ? 6 : clouds.length;
    clouds.forEach((cloud, i) => {
      cloud.visible = i < visibleClouds;
      cloud.position.x += cloud.userData.speed * wind * dt;
      if (cloud.position.x > 190) cloud.position.x -= 380;
    });
    if (light) {
      const dir = night > 0.5 ? moonDir : sunDir;
      light.position.copy(shadowLightPosition(dir));
      light.color.set(night > 0.5 ? '#9fb4ff' : tint.set('#ffffff').lerp(sunLow, clamp01(1 - sunDir.y * 2.5) * 0.5));
    }
    return { phase, phaseName: moonPhaseName(phase), night };
  }
  return { update, root, cloudLayer, clouds, sun, moon, stars };
}
