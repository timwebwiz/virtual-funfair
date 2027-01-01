import * as THREE from 'three';
import { PARK_BRAND, PARK_GLOW_BLUE } from './park-brand.js';
import { midwaySeason } from './midway-avenue.js';
import { ARMBAND_BOOTHS, ARMBAND_BOOTH_RADIUS, ENTRANCE_FEATURES, ENTRANCE_FLOW } from './midway-layout.js';
import { PARK_RULES } from './park-rules.js';

function addRulesSign(scene) {
  let texture = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = PARK_BRAND.black; ctx.fillRect(0, 0, 1024, 1024);
      ctx.strokeStyle = PARK_BRAND.gold; ctx.lineWidth = 12; ctx.strokeRect(8, 8, 1008, 1008);
      ctx.fillStyle = PARK_BRAND.gold; ctx.font = 'bold 42px system-ui'; ctx.fillText('PARK RULES', 35, 60);
      ctx.fillStyle = PARK_BRAND.cream; ctx.font = '26px system-ui';
      let y = 105;
      PARK_RULES.forEach((rule, index) => {
        const words = `${index + 1}. ${rule}`.split(' ');
        let line = '';
        for (const word of words) {
          if (line && `${line} ${word}`.length > 65) { ctx.fillText(line, 35, y); y += 30; line = ''; }
          line += `${line ? ' ' : ''}${word}`;
        }
        ctx.fillText(line, 35, y); y += 40;
      });
      texture = new THREE.CanvasTexture(canvas);
    }
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2),
    new THREE.MeshBasicMaterial({ color: texture ? '#ffffff' : PARK_BRAND.gold, map: texture, side: THREE.DoubleSide }));
  sign.name = 'entranceParkRules';
  sign.position.set(12, 2, 28);
  scene.add(sign);
}

function makeSignTexture(label, accent) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.fillStyle = PARK_BRAND.black;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = accent;
  context.lineWidth = 8;
  context.strokeRect(5, 5, 502, 118);
  context.fillStyle = PARK_BRAND.cream;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = 'bold 38px system-ui';
  context.fillText(label.toUpperCase(), 256, 64, 472);
  return new THREE.CanvasTexture(canvas);
}

function addSign(parent, label, accent, x, y, z, width = 2.4, height = 0.62) {
  const texture = makeSignTexture(label, accent);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ color: texture ? '#ffffff' : accent, map: texture, side: THREE.DoubleSide })
  );
  sign.position.set(x, y, z);
  sign.name = `entrySign:${label}`;
  parent.add(sign);
  return sign;
}

function buildArmbandBooth(scene, feature, signTexture) {
  const booth = new THREE.Group();
  booth.name = `armbandBooth:${feature.id}`;
  booth.position.set(feature.x, 0, feature.z);
  const body = new THREE.MeshStandardMaterial({ color: PARK_BRAND.cream, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: PARK_BRAND.black, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold, roughness: 0.65 });
  const canvas = [PARK_BRAND.maroon, PARK_BRAND.gold, PARK_BRAND.black].map(color =>
    new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide }));
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.7, 48), body);
  base.name = 'armbandBoothBody';
  base.position.y = 0.35;
  base.castShadow = true;
  base.receiveShadow = true;
  booth.add(base);
  const counter = new THREE.Mesh(new THREE.CylinderGeometry(ARMBAND_BOOTH_RADIUS, ARMBAND_BOOTH_RADIUS, 0.1, 48), dark);
  counter.name = 'accessibleEntryCounter';
  counter.position.y = 0.75;
  booth.add(counter);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.1, 12), gold);
  pole.position.y = 1.75;
  booth.add(pole);
  for (let i = 0; i < 12; i++) {
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.5, 6, 1, true, i * Math.PI / 6, Math.PI / 6), canvas[i % canvas.length]);
    canopy.name = 'armbandBoothCanopy';
    canopy.position.y = 3.45;
    canopy.castShadow = true;
    booth.add(canopy);
  }
  const trim = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.05, 6, 72),
    new THREE.MeshStandardMaterial({ color: PARK_GLOW_BLUE, emissive: PARK_GLOW_BLUE, emissiveIntensity: 1.1 }));
  trim.name = 'attractionGlowTrim';
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 2.7;
  booth.add(trim);
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2;
    const station = new THREE.Group();
    station.rotation.y = angle;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.35, 0.08), dark);
    screen.name = 'armbandTerminal';
    screen.position.set(0, 0.99, 0.78);
    station.add(screen);
    const display = new THREE.Mesh(new THREE.PlaneGeometry(0.39, 0.26), new THREE.MeshBasicMaterial({ color: PARK_BRAND.gold }));
    display.name = 'armbandTerminalDisplay';
    display.position.set(0, 0.99, 0.825);
    station.add(display);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.35),
      new THREE.MeshBasicMaterial({ color: signTexture ? '#ffffff' : PARK_BRAND.gold, map: signTexture, side: THREE.DoubleSide }));
    sign.name = 'armbandBoothSign';
    sign.position.set(0, 2.3, 0.95);
    station.add(sign);
    booth.add(station);
  }
  scene.add(booth);
  return booth;
}

function addQueueGuide(scene, side, accent) {
  const railMaterial = new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold, metalness: 0.45, roughness: 0.5 });
  const ropeMaterial = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.8 });
  const boundaries = [side * 4.35, side * 6.45];
  for (const x of boundaries) {
    for (const z of [26.4, 28.5, 30.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.88, 8), railMaterial);
      post.position.set(x, 0.58, z);
      post.castShadow = true;
      post.name = 'entranceQueueStanchion';
      scene.add(post);
    }
  }
  for (const x of boundaries) {
    for (const z of [27.45, 29.55]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.1, 6), ropeMaterial);
      rope.position.set(x, 0.68, z);
      rope.rotation.x = Math.PI / 2;
      scene.add(rope);
    }
  }
  for (const z of [27.45, 29.55]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.1, 6), ropeMaterial);
    rope.position.set(side * 5.4, 0.68, z);
    rope.rotation.z = Math.PI / 2;
    scene.add(rope);
  }
}

function buildSecurityScanner(scene, side, accent) {
  const scanner = new THREE.Group();
  scanner.name = 'entranceSecurityCheckpoint';
  scanner.position.set(side * 4.7, 0.14, 30);
  const frameMaterial = new THREE.MeshStandardMaterial({ color: PARK_BRAND.black, metalness: 0.55, roughness: 0.4 });
  for (const x of [-0.52, 0.52]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.18), frameMaterial);
    post.position.set(x, 1.1, 0);
    scanner.add(post);
  }
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.18), frameMaterial);
  crossbar.position.y = 2.18;
  scanner.add(crossbar);
  const lampMaterial = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.9 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), lampMaterial);
  lamp.position.set(-side * 0.62, 2.08, 0);
  lamp.name = 'entranceScannerStatus';
  scanner.add(lamp);
  addSign(scanner, 'SECURITY', accent, 0, 2.6, 0.15, 1.5, 0.35);
  scene.add(scanner);
}

function addDropZone(scene, position, label, color) {
  const group = new THREE.Group();
  group.name = `entryTrafficZone:${label}`;
  group.position.set(position.x, 0, position.z);
  group.userData.stepFree = true;
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(5.15, 0.01, 8.15), paint);
  pad.name = 'entryStepFreeZonePad';
  pad.position.y = 0.005;
  group.add(pad);
  const edgeMaterial = new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold });
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.01, 8.4), edgeMaterial);
    line.position.set(side * 2.65, 0.012, 0);
    group.add(line);
  }
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.01, 0.1), edgeMaterial);
    line.position.set(0, 0.012, side * 4.15);
    group.add(line);
  }
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8), new THREE.MeshStandardMaterial({ color: PARK_BRAND.black }));
  post.position.set(-2.8, 1.1, 0);
  group.add(post);
  addSign(group, label, PARK_BRAND.gold, -2.8, 2.4, 0.1, 2.8, 0.6);
  scene.add(group);
  return group;
}

function buildSeasonalGarden(scene, side, colors) {
  const group = new THREE.Group();
  group.name = 'entranceSeasonalGarden';
  group.position.set(side * 10.2, 0.14, 27.8);
  const stone = new THREE.MeshStandardMaterial({ color: PARK_BRAND.maroon, roughness: 0.9 });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.55, 10), stone);
  pot.position.y = 0.28;
  group.add(pot);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 12), new THREE.MeshStandardMaterial({ color: '#45352b' }));
  soil.position.y = 0.57;
  group.add(soil);
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 1.2 + (i % 3) * 0.25, 7),
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.75 })
    );
    const angle = i * Math.PI * 2 / 7;
    leaf.position.set(Math.cos(angle) * 0.35, 1.15, Math.sin(angle) * 0.35);
    leaf.rotation.z = Math.cos(angle) * 0.3;
    leaf.rotation.x = Math.sin(angle) * 0.3;
    group.add(leaf);
  }
  for (const x of [-0.48, 0.48]) {
    const egg = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), new THREE.MeshStandardMaterial({ color: PARK_BRAND.cream, roughness: 0.35 }));
    egg.position.set(x, 0.86, 0.25);
    egg.scale.set(0.7, 1.2, 0.7);
    group.add(egg);
  }
  scene.add(group);
  return group;
}

// Booth screens are drawn per browser, so each visitor only ever sees their own balance.
function walletScreens(scene) {
  const displays = [];
  scene.traverse?.(object => { if (object.name === 'armbandTerminalDisplay') displays.push(object); });
  let texture = null;
  return data => {
    if (typeof document === 'undefined') return;
    const canvas = texture?.image || Object.assign(document.createElement('canvas'), { width: 384, height: 256 });
    const context = canvas.getContext('2d');
    if (!context) return;
    const warn = data && data.alerts.method !== 'auditory' && data.alerts.low.length > 0;
    context.fillStyle = warn ? '#7a1020' : PARK_BRAND.black;
    context.fillRect(0, 0, 384, 256);
    context.fillStyle = '#ffffff';
    context.textAlign = 'center';
    context.font = 'bold 38px sans-serif';
    context.fillText('YOUR ARMBAND', 192, 52);
    if (data) {
      context.fillText(`${data.wallets.armband.tokens} tokens`, 192, 116);
      context.fillText(`${data.wallets.armband.tickets} tickets`, 192, 166);
      context.fillText(warn ? 'LOW — TOP UP' : 'Ready to ride', 192, 226);
    } else context.fillText('Sign in to view', 192, 150);
    if (!texture) {
      texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      for (const display of displays) {
        display.material.map = texture;
        display.material.color.set('#ffffff');
        display.material.needsUpdate = true;
      }
    }
    texture.needsUpdate = true;
  };
}

export function createParkEntryArea(scene, date = new Date()) {
  const season = midwaySeason(date);
  const [accent, alternate] = season.colors;
  const forecourt = new THREE.Group();
  forecourt.name = 'entranceForecourt';
  const pavementMaterial = new THREE.MeshStandardMaterial({ color: '#55434a', roughness: 0.95 });
  const southApron = new THREE.Mesh(new THREE.BoxGeometry(34, 0.02, 11.5), pavementMaterial);
  southApron.name = 'stepFreeEntranceApron';
  southApron.position.set(0, 0.01, 38.75);
  southApron.receiveShadow = true;
  forecourt.add(southApron);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.02, 6.5), pavementMaterial);
    wing.name = 'stepFreeEntranceWing';
    wing.position.set(side * 10.75, 0.01, 29.75);
    wing.receiveShadow = true;
    forecourt.add(wing);
  }
  scene.add(forecourt);

  const boothSign = makeSignTexture('ARMBAND SERVICES', PARK_BRAND.gold);
  const guestSign = makeSignTexture('ARMBANDS & GUEST SERVICES', PARK_BRAND.gold);
  ARMBAND_BOOTHS.forEach(feature => buildArmbandBooth(scene, feature, feature.id === 'entrance-east' ? guestSign : boothSign));
  addRulesSign(scene);
  for (const side of [-1, 1]) {
    addQueueGuide(scene, side, side < 0 ? accent : alternate);
    buildSecurityScanner(scene, side, side < 0 ? accent : alternate);
    buildSeasonalGarden(scene, side, season.colors);
  }

  addDropZone(scene, ENTRANCE_FLOW.dropOff, 'DROP-OFF', accent);
  addDropZone(scene, ENTRANCE_FLOW.pickUp, 'PICK-UP', alternate);

  const compass = new THREE.Group();
  compass.name = 'entranceFossilCompass';
  compass.position.set(ENTRANCE_FEATURES.fossilCompass.x, 0.14, ENTRANCE_FEATURES.fossilCompass.z);
  const compassStand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.34, 0.95, 10),
    new THREE.MeshStandardMaterial({ color: PARK_BRAND.maroon, roughness: 0.65 })
  );
  compassStand.position.y = 0.48;
  compass.add(compassStand);
  const fossilRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.9, 0.12, 8, 24),
    new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold, emissive: PARK_BRAND.gold, emissiveIntensity: 0.4, metalness: 0.5 })
  );
  fossilRing.rotation.x = Math.PI / 2;
  fossilRing.position.y = 1.15;
  compass.add(fossilRing);
  const fossilCoreMaterial = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.5, roughness: 0.35 });
  const fossilCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), fossilCoreMaterial);
  fossilCore.position.y = 1.15;
  compass.add(fossilCore);
  scene.add(compass);

  const accessibleRoute = new THREE.Group();
  accessibleRoute.name = 'stepFreeParadeRoute';
  accessibleRoute.userData.stepFree = true;
  accessibleRoute.userData.clearWidth = ENTRANCE_FLOW.paradeHalfWidth * 2;
  const routeMarkerMaterial = new THREE.MeshStandardMaterial({ color: '#d8c99e', roughness: 1 });
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.004, 15), routeMarkerMaterial);
    line.position.set(side * ENTRANCE_FLOW.paradeHalfWidth, 0.022, 33.5);
    accessibleRoute.add(line);
  }
  scene.add(accessibleRoute);
  const paradeMark = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 0.004, 0.14),
    new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold, emissive: PARK_BRAND.gold, emissiveIntensity: 0.15 })
  );
  paradeMark.name = 'paradeRouteMarker';
  paradeMark.position.set(0, 0.022, 30.6);
  scene.add(paradeMark);

  let firstVisitIssued = false;
  try { firstVisitIssued = localStorage.getItem('vf-first-visit-armband') === 'true'; } catch {}
  const showWallet = walletScreens(scene);
  showWallet(null);
  return {
    season: season.name,
    showWallet,
    interact(action, position) {
      const feature = action === 'armbandKiosk'
        ? ARMBAND_BOOTHS.find(booth => Math.hypot(position.x - booth.x, position.z - booth.z) <= booth.range)
        : ENTRANCE_FEATURES[action];
      if (action === 'armbandKiosk' && !feature) {
        return { message: 'Approach an armband booth to use it.', openArmband: false };
      }
      if (!feature) return null;
      if (Math.hypot(position.x - feature.x, position.z - feature.z) > feature.range) {
        return { message: `Approach the ${feature.label} to use it.`, openArmband: false };
      }
      if (action === 'armbandKiosk') {
        const firstVisit = !firstVisitIssued;
        firstVisitIssued = true;
        try { localStorage.setItem('vf-first-visit-armband', 'true'); } catch {}
        return {
          message: firstVisit
            ? 'Welcome! Your first-visit armband is ready. Use the park map, guest services and accessibility information in the Armband panel.'
            : 'Your visitor armband is active. The Armband panel has your park map, day passes and support information.',
          openArmband: true,
          firstVisit
        };
      }
      if (action === 'guestServices') {
        return {
          message: 'Guest Services can help with the park map, day passes and accessible routes. Open the Armband panel for those tools.',
          openArmband: true
        };
      }
      if (action === 'securityCheckpoint') {
        return { message: 'Entry checkpoint cleared. Keep the wide center lane open for parades; use the side lanes for kiosks and queues.', openArmband: false };
      }
      fossilCoreMaterial.emissiveIntensity = 1.8;
      return { message: `The ${season.name} fossil compass glows and points toward Midway Avenue.`, openArmband: false };
    },
    update(time, playerPosition) {
      compass.rotation.y = time * 0.45;
      fossilCore.rotation.y = time * 0.8;
      const nearby = playerPosition &&
        Math.hypot(playerPosition.x - compass.position.x, playerPosition.z - compass.position.z) < 8;
      fossilCoreMaterial.emissiveIntensity = nearby ? 1.1 + Math.sin(time * 2) * 0.2 : 0.45 + Math.sin(time) * 0.1;
    }
  };
}
