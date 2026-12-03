import * as THREE from 'three';
import { PARK_BRAND } from './park-brand.js';
import { parkHours } from './park-hours.js';
import { addModelParts } from './model-parts.js';

let logoTexture;

export function getParkLogoTexture() {
  if (!logoTexture) {
    logoTexture = new THREE.TextureLoader().load('/park-logo.svg');
    logoTexture.colorSpace = THREE.SRGBColorSpace;
  }
  return logoTexture;
}

export const isParkOpen = (date = new Date()) => parkHours(date).open;

export function createParkEntrance(scene, texture = getParkLogoTexture(), scriptedDetails = null) {
  const entrance = new THREE.Group();
  entrance.name = 'parkEntranceBranding';
  entrance.position.set(0, 0, 31);

  const black = new THREE.MeshStandardMaterial({ color: PARK_BRAND.black, roughness: 0.6, metalness: 0.2 });
  const maroon = new THREE.MeshStandardMaterial({ color: PARK_BRAND.maroon, roughness: 0.65 });
  const gold = new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold, roughness: 0.4, metalness: 0.55 });
  const cream = new THREE.MeshStandardMaterial({ color: PARK_BRAND.cream, roughness: 0.8 });

  const jurassicGate = new THREE.Group();
  jurassicGate.name = 'scriptedJurassicGate';
  if (scriptedDetails?.length) {
    addModelParts(jurassicGate, scriptedDetails, [maroon, cream, gold], 'angelscriptGateCarvings');
  } else {
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-5.15, 2.6, 0),
      new THREE.Vector3(-4.9, 3.5, 0),
      new THREE.Vector3(-3.8, 4.65, 0),
      new THREE.Vector3(0, 5, 0),
      new THREE.Vector3(3.8, 4.65, 0),
      new THREE.Vector3(4.9, 3.5, 0),
      new THREE.Vector3(5.15, 2.6, 0)
    ]);
    jurassicGate.add(new THREE.Mesh(new THREE.TubeGeometry(archCurve, 24, 0.62, 10, false), maroon));
    for (const x of [-5.15, 5.15]) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 3.1, 10), maroon);
      pier.position.set(x, 1.5, 0);
      jurassicGate.add(pier);
    }
  }
  jurassicGate.position.z = 0.2;
  entrance.add(jurassicGate);

  const doors = [];
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.name = 'jurassicGateLeaf';
    hinge.position.set(side * 4.8, 0, 1.2);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(4.78, 2.35, 0.2), maroon);
    panel.position.set(-side * 2.39, 1.25, 0);
    panel.castShadow = true;
    hinge.add(panel);
    for (const offset of [-1.7, 0, 1.7]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.05, 0.24), gold);
      rib.position.set(-side * 2.39 + offset, 1.25, 0.02);
      hinge.add(rib);
    }
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(4.86, 0.15, 0.26), gold);
    topRail.position.set(-side * 2.39, 2.38, 0);
    hinge.add(topRail);
    entrance.add(hinge);
    doors.push({ hinge, side });
  }

  const security = new THREE.Group();
  security.name = 'entranceSecurityMonitor';
  const cameraMaterial = new THREE.MeshStandardMaterial({ color: PARK_BRAND.black, metalness: 0.35, roughness: 0.4 });
  for (const side of [-1, 1]) {
    const camera = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.28), cameraMaterial);
    camera.name = 'entranceSecurityCamera';
    camera.position.set(side * 5.8, 4.4, 0.55);
    camera.rotation.y = side * 0.25;
    entrance.add(camera);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), gold);
    lens.position.set(side * 5.8, 4.4, 0.72);
    entrance.add(lens);
  }
  const statusLightMaterial = new THREE.MeshStandardMaterial({
    color: '#47c878', emissive: '#47c878', emissiveIntensity: 1.2
  });
  const statusLight = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), statusLightMaterial);
  statusLight.name = 'entranceGateStatusLight';
  statusLight.position.set(0, 5.75, 0.3);
  security.add(statusLight);
  entrance.add(security);

  for (const x of [-10, 10]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1, 6, 1.2), maroon);
    pillar.position.set(x, 3, 0);
    pillar.castShadow = true;
    entrance.add(pillar);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.13, 5.2, 1.25), gold);
    trim.position.set(x - Math.sign(x) * 0.37, 3, 0);
    entrance.add(trim);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.3, 1.5), gold);
    cap.position.set(x, 6.15, 0);
    entrance.add(cap);
  }

  const header = new THREE.Mesh(new THREE.BoxGeometry(18.5, 4.6, 0.9), black);
  header.position.set(0, 7.6, 0);
  header.castShadow = true;
  entrance.add(header);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 4.5),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
  );
  sign.position.set(0, 7.6, 0.47);
  entrance.add(sign);

  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), gold);
  crest.position.set(0, 10.25, 0);
  entrance.add(crest);
  scene.add(entrance);

  const gateZ = entrance.position.z + 1.2;
  return Object.assign(entrance, {
    gateZ,
    isOpen: isParkOpen,
    update(date, dt = 1, playerPosition = null, paradePosition = null) {
      const operating = isParkOpen(date);
      const emergencyExit = !operating && playerPosition &&
        playerPosition.z < gateZ && playerPosition.z > gateZ - 2.5 &&
        Math.abs(playerPosition.x) < 4.8;
      const paradePassage = !operating && paradePosition?.active &&
        Math.abs(paradePosition.position.z - gateZ) < 5 &&
        Math.abs(paradePosition.position.x) < 4;
      const open = operating || emergencyExit || Boolean(paradePassage);
      const target = open ? Math.PI / 2 : 0;
      for (const { hinge, side } of doors) {
        hinge.rotation.y = THREE.MathUtils.damp(hinge.rotation.y, -side * target, 4, dt);
      }
      statusLightMaterial.color.set(open ? '#47c878' : '#e34343');
      statusLightMaterial.emissive.set(open ? '#47c878' : '#e34343');
      return open;
    }
  });
}
