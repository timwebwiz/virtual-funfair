import * as THREE from 'three';
import { PARK_BRAND } from './park-brand.js';
import { addModelParts } from './model-parts.js';

export const MASCOT_NAME = 'Funfair Flamingo';
export const PARADE_JOIN_RANGE = 16;

export function canJoinParade(playerPosition, mascotPosition, appearance) {
  return ['parade', 'performance'].includes(appearance)
    && Math.hypot(playerPosition.x - mascotPosition.x, playerPosition.z - mascotPosition.z) <= PARADE_JOIN_RANGE;
}

function mascotPosition(time) {
  const phase = ((time % 100) + 100) % 100;
  if (phase < 10) return { z: 38, mode: 'greeting', direction: 1 };
  if (phase < 40) return { z: 38 - (phase - 10) * (82 / 30), mode: 'parade', direction: -1 };
  if (phase < 55) return { z: -44, mode: 'performance', direction: 1 };
  if (phase < 85) return { z: -44 + (phase - 55) * (82 / 30), mode: 'parade', direction: 1 };
  return { z: 38, mode: 'greeting', direction: -1 };
}

export function createParkMascot(scene, details = null, season = 'Summer Celebration') {
  const mascot = new THREE.Group();
  mascot.name = 'funfairFlamingo';
  scene.add(mascot);
  const pink = new THREE.MeshStandardMaterial({ color: '#f67ca7', roughness: 0.7 });
  const hotPink = new THREE.MeshStandardMaterial({ color: '#ff168d', roughness: 0.5 });
  const cream = new THREE.MeshStandardMaterial({ color: PARK_BRAND.cream, roughness: 0.75 });
  const black = new THREE.MeshStandardMaterial({ color: PARK_BRAND.black, roughness: 0.5 });
  const gold = new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold, metalness: 0.35, roughness: 0.45 });
  const shirt = new THREE.MeshStandardMaterial({ color: '#f2c14e', roughness: 0.8 });
  const shorts = new THREE.MeshStandardMaterial({ color: '#385a95', roughness: 0.85 });

  function part(parent, name, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function sphere(parent, name, material, x, y, z, sx, sy, sz) {
    const mesh = part(parent, name, new THREE.SphereGeometry(1, 16, 12), material, x, y, z);
    mesh.scale.set(sx, sy, sz);
    return mesh;
  }

  const seasonalColors = {
    'Winter Lights': [PARK_BRAND.gold, PARK_BRAND.cream, PARK_BRAND.maroon],
    'Spring Bloom': [PARK_BRAND.maroon, PARK_BRAND.gold, PARK_BRAND.cream],
    'Summer Celebration': [PARK_BRAND.gold, PARK_BRAND.maroon, PARK_BRAND.cream],
    'Autumn Harvest': [PARK_BRAND.maroon, PARK_BRAND.gold, PARK_BRAND.black]
  }[season] || [PARK_BRAND.gold, PARK_BRAND.maroon, PARK_BRAND.cream];

  const paradeFloat = new THREE.Group();
  paradeFloat.name = 'midwayParadeFloat';
  paradeFloat.userData.season = season;
  paradeFloat.visible = false;
  part(paradeFloat, 'paradeFloatBase', new THREE.BoxGeometry(1.15, 0.18, 0.72), gold, 1, 0.42, 0);
  part(paradeFloat, 'paradeFloatBody', new THREE.BoxGeometry(1.3, 0.36, 0.82), black, 1, 0.68, 0);
  part(paradeFloat, 'paradeFloatSign', new THREE.BoxGeometry(1.22, 0.64, 0.055), black, 1, 1.23, 0.41);
  part(paradeFloat, 'paradeFloatTopBar', new THREE.BoxGeometry(1.32, 0.07, 0.09), gold, 1, 1.59, 0.42);
  const pennantShape = new THREE.Shape();
  pennantShape.moveTo(-0.15, 0.22);
  pennantShape.lineTo(0.15, 0.22);
  pennantShape.lineTo(0, -0.19);
  pennantShape.closePath();
  seasonalColors.forEach((color, index) => {
    const pennant = new THREE.Mesh(
      new THREE.ShapeGeometry(pennantShape),
      new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.75 })
    );
    pennant.name = 'paradeSeasonalPennant';
    pennant.position.set(0.65 + index * 0.35, 1.26, 0.45);
    paradeFloat.add(pennant);
  });
  for (const x of [0.62, 1.38]) for (const z of [-0.32, 0.32]) {
    const wheel = part(paradeFloat, 'paradeFloatWheel', new THREE.CylinderGeometry(0.13, 0.13, 0.07, 16), hotPink, x, 0.17, z);
    wheel.rotation.z = Math.PI / 2;
  }
  mascot.add(paradeFloat);

  const body = new THREE.Group();
  body.name = 'mascotBody';
  mascot.add(body);
  sphere(body, 'pinkBody', pink, 0, 1.15, 0, 0.34, 0.62, 0.25);
  sphere(body, 'colorfulShirt', shirt, 0, 1.2, 0.02, 0.36, 0.52, 0.3);
  sphere(body, 'bermudaShorts', shorts, 0, 0.79, 0, 0.34, 0.3, 0.26);
  if (details?.mascot) addModelParts(body, details.mascot.body, [pink, hotPink], 'scriptedMascotDetails');

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.55, 0),
    new THREE.Vector3(-0.15, 1.85, 0),
    new THREE.Vector3(0.1, 2.1, 0),
    new THREE.Vector3(0, 2.4, 0)
  ]);
  part(body, 'flamingoNeck', new THREE.TubeGeometry(neckCurve, 24, 0.12, 10, false), pink, 0, 0, 0);
  sphere(body, 'flamingoHead', pink, 0, 2.48, 0, 0.32, 0.29, 0.3);
  const beakCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.4, 0.2), new THREE.Vector3(0, 2.4, 0.6),
    new THREE.Vector3(0, 2.35, 0.9), new THREE.Vector3(0, 2.28, 1.0)
  ]);
  part(body, 'flamingoBeak', new THREE.TubeGeometry(beakCurve, 16, 0.085, 10, false), cream, 0, 0, 0);
  const tipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.3, 0.97), new THREE.Vector3(0, 2.2, 1.06), new THREE.Vector3(0, 2.06, 1.1)
  ]);
  part(body, 'beakTip', new THREE.TubeGeometry(tipCurve, 12, 0.075, 10, false), black, 0, 0, 0);
  for (const x of [-0.13, 0.13]) {
    const lens = part(body, 'sunglassesLens', new THREE.BoxGeometry(0.22, 0.15, 0.07), black, x, 2.54, 0.275);
    lens.rotation.z = Math.sign(x) * 0.08;
  }
  part(body, 'sunglassesBridge', new THREE.BoxGeometry(0.08, 0.035, 0.08), gold, 0, 2.54, 0.29);
  part(body, 'fedoraBrim', new THREE.CylinderGeometry(0.42, 0.42, 0.07, 24), hotPink, 0, 2.76, 0);
  part(body, 'fedoraCrown', new THREE.CylinderGeometry(0.22, 0.28, 0.32, 16), hotPink, 0, 2.94, 0);
  part(body, 'fedoraBand', new THREE.CylinderGeometry(0.27, 0.28, 0.08, 16), black, 0, 2.82, 0);

  const logoGeometry = new THREE.PlaneGeometry(0.44, 0.11, 10, 1);
  const logoPositions = logoGeometry.attributes.position;
  for (let i = 0; i < logoPositions.count; i++) {
    const x = logoPositions.getX(i);
    logoPositions.setZ(i, 0.3 * Math.sqrt(1 - (x / 0.36) ** 2) + 0.03);
  }
  const logoMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true });
  part(body, 'shirtLogo', logoGeometry, logoMaterial, 0, 1.25, 0.02).castShadow = false;
  if (typeof document !== 'undefined') {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 800; canvas.height = 200;
      canvas.getContext('2d').drawImage(image, 0, 0, 800, 200);
      logoMaterial.map = new THREE.CanvasTexture(canvas);
      logoMaterial.map.colorSpace = THREE.SRGBColorSpace;
      logoMaterial.needsUpdate = true;
    };
    image.src = '/park-logo.svg';
  }

  const wings = [-1, 1].map(side => {
    const wing = new THREE.Group();
    wing.position.set(side * 0.34, 1.4, 0);
    body.add(wing);
    const feather = sphere(wing, side < 0 ? 'wavingWing' : 'glassWing', pink, side * 0.17, -0.22, 0.08, 0.08, 0.35, 0.07);
    feather.rotation.z = side * 0.55;
    const sleeve = sphere(wing, 'shirtSleeve', shirt, side * 0.13, -0.15, 0.08, 0.095, 0.3, 0.09);
    sleeve.rotation.z = side * 0.55;
    if (details?.mascot) {
      const feathers = addModelParts(wing, details.mascot.wing, [pink, hotPink], 'scriptedWingFeathers');
      feathers.scale.x = side;
    } else {
      sphere(wing, 'wingFeather', hotPink, side * 0.3, -0.45, 0.1, 0.07, 0.28, 0.03).rotation.z = side * 0.5;
    }
    return wing;
  });
  const footShape = new THREE.Shape();
  footShape.moveTo(-0.04, 0);
  footShape.lineTo(-0.24, 0.3);
  footShape.quadraticCurveTo(-0.1, 0.18, 0, 0.4);
  footShape.quadraticCurveTo(0.1, 0.18, 0.24, 0.3);
  footShape.lineTo(0.04, 0);
  const webbedFootGeometry = new THREE.ExtrudeGeometry(footShape, { depth: 0.025, bevelEnabled: false });

  const legs = [-1, 1].map(side => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.15, 0.7, 0);
    mascot.add(leg);
    part(leg, 'flamingoLeg', new THREE.CylinderGeometry(0.045, 0.045, 0.62, 8), pink, 0, -0.31, 0);
    part(leg, 'bermudaShortsLeg', new THREE.CylinderGeometry(0.1, 0.12, 0.34, 14), shorts, 0, -0.1, 0);
    const foot = part(leg, 'flamingoFoot', webbedFootGeometry, pink, 0, -0.62, 0);
    foot.rotation.x = Math.PI / 2;
    for (const angle of [-0.55, 0, 0.55]) {
      const toe = part(foot, 'webbedToe', new THREE.CylinderGeometry(0.018, 0.018, 0.3, 6), hotPink, Math.sin(angle) * 0.14, Math.cos(angle) * 0.14, 0.012);
      toe.rotation.z = -angle;
    }
    return leg;
  });

  let time = 0;
  let greetingUntil = 0;
  function update(nextTime, reduceMotion = false) {
    time = nextTime;
    const appearance = mascotPosition(time);
    mascot.position.set(0, 0.14, appearance.z);
    mascot.rotation.y = appearance.direction < 0 ? Math.PI : 0;
    mascot.userData.appearance = appearance.mode;
    const moving = appearance.mode === 'parade';
    paradeFloat.visible = moving || appearance.mode === 'performance';
    paradeFloat.position.y = reduceMotion ? 0 : Math.sin(time * 4) * 0.025;
    const wave = time < greetingUntil || appearance.mode === 'performance';
    const motion = reduceMotion ? 0 : Math.sin(time * (moving ? 7 : 3));
    body.position.y = moving ? Math.abs(motion) * 0.05 : motion * 0.025;
    wings[0].rotation.z = wave ? (reduceMotion ? -1 : -1 + motion * 0.45) : motion * 0.12;
    wings[1].rotation.z = moving ? -0.4 + motion * 0.1 : -0.4;
    legs[0].rotation.x = moving ? motion * 0.4 : 0;
    legs[1].rotation.x = moving ? -motion * 0.4 : 0;
  }
  update(0);

  return {
    group: mascot,
    update,
    greet(playerPosition) {
      if (Math.hypot(playerPosition.x - mascot.position.x, playerPosition.z - mascot.position.z) > 4) {
        return `Find ${MASCOT_NAME} on Midway Avenue and move closer to say hello.`;
      }
      greetingUntil = time + 3;
      return `${MASCOT_NAME}: ${PARK_BRAND.slogan}`;
    }
  };
}
