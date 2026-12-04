import * as THREE from 'three';
import {
  MIDWAY_ACCESSIBILITY,
  MIDWAY_ACCESSIBLE_REST_BAYS,
  MIDWAY_AVENUE,
  MIDWAY_BENCHES,
  MIDWAY_FOOD_TENTS,
  MIDWAY_LINKS,
  MIDWAY_SHOPS,
  MIDWAY_STAGE
} from './midway-layout.js';
import { PARK_BRAND, PARK_GLOW_BLUE } from './park-brand.js';
import { getParkLogoTexture } from './park-branding.js';

const SEASONS = [
  { name: 'Winter Lights', colors: [PARK_BRAND.gold, PARK_BRAND.maroon, PARK_BRAND.cream] },
  { name: 'Spring Bloom', colors: [PARK_BRAND.maroon, PARK_BRAND.gold, PARK_BRAND.cream] },
  { name: 'Summer Celebration', colors: [PARK_BRAND.gold, PARK_BRAND.black, PARK_BRAND.maroon] },
  { name: 'Autumn Harvest', colors: [PARK_BRAND.maroon, PARK_BRAND.gold, PARK_BRAND.black] }
];

export function midwaySeason(date = new Date()) {
  const month = date.getMonth();
  return SEASONS[month === 11 || month < 2 ? 0 : month < 5 ? 1 : month < 8 ? 2 : 3];
}

function box(parent, width, height, depth, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function signTexture(text, background) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = PARK_GLOW_BLUE;
  context.lineWidth = 8;
  context.strokeRect(5, 5, 502, 118);
  context.fillStyle = PARK_BRAND.cream;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `bold ${text.length > 16 ? 34 : 42}px system-ui`;
  context.fillText(text, 256, 64, 472);
  return new THREE.CanvasTexture(canvas);
}

function buildShop(scene, shop) {
  const lights = [];
  const group = new THREE.Group();
  group.name = `midwayShop:${shop.name}`;
  group.position.set(shop.x, 0, shop.z);
  scene.add(group);
  const body = new THREE.MeshStandardMaterial({ color: PARK_BRAND.cream, roughness: 0.85 });
  const trim = new THREE.MeshStandardMaterial({ color: shop.color, roughness: 0.75 });
  const dark = new THREE.MeshStandardMaterial({ color: PARK_BRAND.black, roughness: 0.9 });
  box(group, 3.4, 1.65, 2.35, body, 0, 0.83, 0);
  box(group, 3.8, 0.3, 2.8, trim, 0, 1.72, 0);
  box(group, 3.55, 0.16, 2.5, dark, 0, 1.16, 0);

  const sign = new THREE.Group();
  sign.position.set(-Math.sign(shop.x) * 1.76, 2.45, 0);
  sign.rotation.y = -Math.sign(shop.x) * Math.PI / 2;
  sign.add(new THREE.Mesh(
    new THREE.PlaneGeometry(3.15, 0.78),
    new THREE.MeshBasicMaterial({ map: signTexture(shop.name, shop.color), side: THREE.DoubleSide })
  ));
  group.add(sign);
  const signGlow = new THREE.Mesh(
    new THREE.BoxGeometry(3.05, 0.045, 0.045),
    new THREE.MeshStandardMaterial({ color: PARK_GLOW_BLUE, emissive: PARK_GLOW_BLUE, emissiveIntensity: 1.4 })
  );
  signGlow.position.set(-Math.sign(shop.x) * 1.76, 1.98, 0);
  signGlow.rotation.y = -Math.sign(shop.x) * Math.PI / 2;
  signGlow.name = 'midwayShopGlowSign';
  group.add(signGlow);

  for (const z of [-0.95, 0.95]) for (const x of [-1.52, 1.52]) {
    const support = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.35, 8), trim);
    support.position.set(x, 0.77, z);
    support.castShadow = true;
    group.add(support);
  }
  for (let index = 0, x = -1.6; x <= 1.61; x += 0.4, index++) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.08, 2.82),
      new THREE.MeshStandardMaterial({ color: index % 2 ? shop.color : PARK_BRAND.cream })
    );
    stripe.position.set(x, 1.91, 0);
    group.add(stripe);
  }
  for (const x of [-1.35, 1.35]) {
    const bulbMaterial = new THREE.MeshStandardMaterial({
      color: PARK_BRAND.gold,
      emissive: PARK_BRAND.gold,
      emissiveIntensity: 0.8,
      roughness: 0.25
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), bulbMaterial);
    bulb.position.set(x, 1.98, 1.35);
    group.add(bulb);
    lights.push(bulbMaterial);
  }
  if (shop.name === 'Park Souvenirs') {
    const shirtShape = new THREE.Shape();
    shirtShape.moveTo(-0.2, 0.3);
    shirtShape.lineTo(-0.48, 0.44);
    shirtShape.lineTo(-0.67, 0.16);
    shirtShape.lineTo(-0.48, 0.03);
    shirtShape.lineTo(-0.36, 0.16);
    shirtShape.lineTo(-0.36, -0.42);
    shirtShape.lineTo(0.36, -0.42);
    shirtShape.lineTo(0.36, 0.16);
    shirtShape.lineTo(0.48, 0.03);
    shirtShape.lineTo(0.67, 0.16);
    shirtShape.lineTo(0.48, 0.44);
    shirtShape.lineTo(0.2, 0.3);
    shirtShape.lineTo(0.13, 0.2);
    shirtShape.lineTo(-0.13, 0.2);
    shirtShape.closePath();
    const shirtGeometry = new THREE.ExtrudeGeometry(shirtShape, { depth: 0.05, bevelEnabled: false });
    const texture = getParkLogoTexture();
    const mascotTexture = new THREE.TextureLoader().load('/funfair-flamingo.svg');
    mascotTexture.colorSpace = THREE.SRGBColorSpace;
    const shirtColors = [PARK_BRAND.black, PARK_BRAND.maroon, PARK_BRAND.gold];
    for (let i = 0; i < shirtColors.length; i++) {
      const shirt = new THREE.Mesh(shirtGeometry, new THREE.MeshStandardMaterial({ color: shirtColors[i], roughness: 0.85 }));
      shirt.position.set((i - 1) * 1.35, 0.48, 1.2);
      group.add(shirt);
      const logo = new THREE.Mesh(
        new THREE.PlaneGeometry(i === 1 ? 0.22 : 0.34, i === 1 ? 0.275 : 0.085),
        new THREE.MeshBasicMaterial({ map: i === 1 ? mascotTexture : texture, side: THREE.DoubleSide })
      );
      if (i === 1) logo.name = 'mascotSouvenirShirt';
      logo.position.set((i - 1) * 1.35, 0.75, 1.255);
      group.add(logo);
    }
    const poster = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 1.125),
      new THREE.MeshBasicMaterial({ map: mascotTexture, side: THREE.DoubleSide })
    );
    poster.name = 'mascotSouvenirPoster';
    poster.position.set(-1.81, 1.05, 0);
    poster.rotation.y = -Math.PI / 2;
    group.add(poster);
  }
  return lights;
}

function buildScriptedFoodTent(scene, tent, parts) {
  const group = new THREE.Group();
  group.name = `midwayFoodTent:${tent.name}`;
  group.userData.openEntry = true;
  group.userData.accessibleEntryWidth = 3;
  group.userData.staffPresent = true;
  group.userData.tieDownCount = 4;
  group.position.set(tent.x, 0, tent.z);
  if (tent.x > 0) group.rotation.y = Math.PI;
  scene.add(group);

  const materials = [
    new THREE.MeshStandardMaterial({ color: PARK_BRAND.maroon, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: PARK_BRAND.black, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: '#9a673e', roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: '#5d402c', roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: PARK_BRAND.maroon, roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ color: '#d9a77d', roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold, roughness: 0.75 })
  ];
  const lightMaterial = new THREE.MeshStandardMaterial({
    color: PARK_BRAND.gold,
    emissive: PARK_BRAND.gold,
    emissiveIntensity: 1.1,
    roughness: 0.2
  });
  const categories = [];
  const categoryNames = ['canopy', 'stall', 'attendant', 'table', 'tieDown', 'decorations'];
  let category = null, tableIndex = 0, tieDownIndex = 0;
  let ropeEnds = [];
  const setCategory = id => {
    if (id === 3) tableIndex++;
    if (id === 4) tieDownIndex++;
    const name = categoryNames[id];
    category = categories[id];
    if (!category || id === 3 || id === 4) {
      category = new THREE.Group();
      category.name = id === 3
        ? `midwayFoodPicnicTable:${tent.name}:${tableIndex}`
        : id === 4
          ? `midwayFoodTieDownBarricade:${tent.name}:${tieDownIndex}`
          : `midwayFoodTent${name[0].toUpperCase()}${name.slice(1)}:${tent.name}`;
      if (id === 1) category.userData.counterLength = 3.55;
      if (id === 2) {
        category.userData.role = 'food-vendor-attendant';
        category.userData.monitorsDiningArea = true;
      }
      if (id === 3) category.userData.accessibleCirculation = true;
      if (id === 4) category.userData.safetyBarrier = true;
      group.add(category);
      if (id !== 3 && id !== 4) categories[id] = category;
    }
    return category;
  };
  const makePanel = (radius, eaveHeight, peakHeight, angle) => {
    const geometry = new THREE.BufferGeometry();
    const half = Math.PI / 8;
    const point = offset => [
      radius * Math.cos(angle + offset),
      eaveHeight,
      radius * Math.sin(angle + offset)
    ];
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      0, peakHeight, 0,
      ...point(half),
      ...point(-half)
    ], 3));
    geometry.computeVertexNormals();
    return geometry;
  };

  for (const [partType, color, x, y, z, sx, sy, sz, rotation] of parts) {
    if (partType === 5) {
      category = setCategory(color);
      ropeEnds = [];
      continue;
    }
    if (!category) throw new Error('AngelScript food tent part is missing its category marker');
    if (partType === 4) {
      ropeEnds.push(new THREE.Vector3(x, y, z));
      if (ropeEnds.length === 2) {
        const start = ropeEnds[0], end = ropeEnds[1];
        const direction = end.clone().sub(start);
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, direction.length(), 6), materials[color]);
        rope.name = 'midwayFoodTentTieDown';
        rope.position.copy(start).add(end).multiplyScalar(0.5);
        rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
        category.add(rope);
        ropeEnds = [];
      }
      continue;
    }

    let geometry;
    if (partType === 0) geometry = new THREE.BoxGeometry(sx, sy, sz);
    else if (partType === 1) geometry = makePanel(sx, sy, sz, rotation);
    else if (partType === 2) geometry = new THREE.CylinderGeometry(sx, sz, sy, 8);
    else if (partType === 3) geometry = new THREE.SphereGeometry(1, 10, 8);
    else throw new Error(`Unknown AngelScript food tent part type: ${partType}`);

    const material = category.name === 'midwayFoodTentDecorations:' + tent.name && partType === 3
      ? lightMaterial
      : materials[color];
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    if (partType === 0) mesh.rotation.y = rotation;
    if (partType === 3) mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (partType === 1) mesh.name = 'midwayFoodTentCanopyPanel';
    if (partType === 3 && material === lightMaterial) mesh.name = 'midwayFoodTentStringLight';
    category.add(mesh);
  }
  if (ropeEnds.length) throw new Error('AngelScript food tent has an incomplete tie-down');

  const stall = categories[1];
  if (stall) {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.62),
      new THREE.MeshBasicMaterial({ map: signTexture(tent.name, PARK_BRAND.black), side: THREE.DoubleSide })
    );
    sign.name = 'midwayFoodVendorSign';
    sign.position.set(2.87, 2.05, 2.3);
    sign.rotation.y = Math.PI / 2;
    stall.add(sign);
  }
  return [lightMaterial];
}

function buildBench(scene, position) {
  const group = new THREE.Group();
  group.position.set(position.x, 0, position.z);
  scene.add(group);
  const wood = new THREE.MeshStandardMaterial({ color: PARK_BRAND.maroon, roughness: 0.85 });
  const metal = new THREE.MeshStandardMaterial({ color: PARK_BRAND.black, metalness: 0.4, roughness: 0.65 });
  box(group, 0.48, 0.16, 2.45, wood, 0, 0.58, 0);
  box(group, 0.16, 0.8, 2.45, wood, 0, 0.98, -0.16);
  for (const z of [-0.85, 0.85]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 0.12), metal);
    leg.position.set(0, 0.3, z);
    group.add(leg);
  }
}

function buildAccessibleRestBay(scene, position) {
  const bay = new THREE.Group();
  bay.name = 'midwayAccessibleRestBay';
  bay.position.set(position.x, 0, position.z);
  bay.userData.stepFree = true;
  bay.userData.companionSpace = true;
  bay.userData.clearWidth = MIDWAY_ACCESSIBILITY.restBayWidth;
  scene.add(bay);
  const surface = new THREE.Mesh(
    new THREE.BoxGeometry(MIDWAY_ACCESSIBILITY.restBayWidth, 0.008, 1.45),
    new THREE.MeshStandardMaterial({ color: PARK_BRAND.cream, roughness: 0.95 })
  );
  surface.name = 'midwayAccessibleRestSurface';
  surface.position.y = 0.004;
  bay.add(surface);
  const border = new THREE.Mesh(
    new THREE.BoxGeometry(MIDWAY_ACCESSIBILITY.restBayWidth, 0.004, 0.045),
    new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold, roughness: 0.8 })
  );
  for (const z of [-0.69, 0.69]) {
    const edge = border.clone();
    edge.position.set(0, 0.009, z);
    bay.add(edge);
  }
}

function buildLamp(scene, x, z, accent) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  scene.add(group);
  const postMaterial = new THREE.MeshStandardMaterial({ color: PARK_BRAND.black, metalness: 0.55, roughness: 0.4 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 3.5, 10), postMaterial);
  post.position.y = 1.75;
  post.castShadow = true;
  group.add(post);
  const bulbMaterial = new THREE.MeshStandardMaterial({
    color: PARK_BRAND.gold,
    emissive: accent,
    emissiveIntensity: 1.4,
    roughness: 0.2
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), bulbMaterial);
  bulb.position.y = 3.62;
  group.add(bulb);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.3, 12), postMaterial);
  cap.position.y = 3.92;
  group.add(cap);
  return bulbMaterial;
}

function buildPerformer(scene, x, z, color) {
  const group = new THREE.Group();
  group.name = 'midwayPerformer';
  group.position.set(x, 0.62, z);
  const body = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: '#f2c6a0', roughness: 0.8 });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.78, 10), body);
  torso.position.y = 0.55;
  group.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), skin);
  head.position.y = 1.12;
  group.add(head);
  const arms = [-1, 1].map(side => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.7, 8), skin);
    arm.position.set(side * 0.3, 0.64, 0);
    group.add(arm);
    return arm;
  });
  scene.add(group);
  return { group, arms, baseY: group.position.y };
}

function walkwayArc(link, inner, outer, material, y, samples) {
  const { x, z, radius, start, end } = link.curve;
  const delta = end - start, count = Math.max(4, Math.ceil(Math.abs(delta) / (Math.PI / 2) * 32));
  const positions = [], indices = [];
  for (let i = 0; i <= count; i++) {
    const angle = Math.abs(delta) * i / count;
    let c = Math.cos(angle), s = Math.sin(angle);
    if (samples && i > 0 && i < count) {
      const quadrant = Math.floor(angle / (Math.PI / 2));
      const index = (angle / (Math.PI / 2) - quadrant) * 32;
      const lower = Math.min(31, Math.floor(index)), fraction = index - lower;
      const a = samples[lower], b = samples[lower + 1];
      let u = THREE.MathUtils.lerp(a[3], b[3], fraction), v = THREE.MathUtils.lerp(a[4], b[4], fraction);
      const length = Math.hypot(u, v); u /= length; v /= length;
      if (quadrant === 0) { c = u; s = v; }
      else { c = -v; s = u; }
    }
    s *= Math.sign(delta);
    const dx = Math.cos(start) * c - Math.sin(start) * s;
    const dz = Math.sin(start) * c + Math.cos(start) * s;
    for (const r of [inner, outer]) positions.push(x + dx * r, y, z + dz * r);
    if (i < count) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      if (delta > 0) indices.push(a, c, b, b, c, d);
      else indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.curveSource = samples ? 'AngelScript' : 'fallback';
  return mesh;
}

export function createMidwayAvenue(scene, date = new Date(), foodTentParts = null, walkwayCurve = null) {
  const season = midwaySeason(date);
  const palette = season.colors;
  const pavement = new THREE.MeshStandardMaterial({ color: '#30252a', roughness: 0.95 });
  const joint = new THREE.MeshStandardMaterial({ color: PARK_BRAND.maroon, roughness: 1 });
  const pavementMesh = box(
    scene,
    MIDWAY_AVENUE.width, 0.02, MIDWAY_AVENUE.south - MIDWAY_AVENUE.north,
    pavement, MIDWAY_AVENUE.x, 0.01, (MIDWAY_AVENUE.south + MIDWAY_AVENUE.north) / 2
  );
  pavementMesh.name = 'midwayPavement';
  pavementMesh.userData.stepFree = true;
  pavementMesh.userData.clearRouteWidth = MIDWAY_ACCESSIBILITY.clearRouteWidth;
  const guideStrip = box(
    scene,
    MIDWAY_ACCESSIBILITY.guideStripWidth, 0.004, MIDWAY_AVENUE.south - MIDWAY_AVENUE.north,
    new THREE.MeshStandardMaterial({ color: PARK_GLOW_BLUE, emissive: PARK_GLOW_BLUE, emissiveIntensity: 1.4, roughness: 0.55 }),
    MIDWAY_AVENUE.x, 0.022, (MIDWAY_AVENUE.south + MIDWAY_AVENUE.north) / 2
  );
  guideStrip.name = 'midwayStepFreeGuideStrip';
  guideStrip.userData.stepFree = true;
  guideStrip.userData.glowColor = PARK_GLOW_BLUE;
  const border = new THREE.MeshStandardMaterial({ color: PARK_BRAND.black, roughness: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold, metalness: 0.2, roughness: 0.55 });
  for (const side of [-1, 1]) {
    const avenueLength = MIDWAY_AVENUE.south - MIDWAY_AVENUE.north;
    const avenueCenter = (MIDWAY_AVENUE.south + MIDWAY_AVENUE.north) / 2;
    box(scene, 0.18, 0.02, avenueLength, border, side * 4.35, 0.01, avenueCenter);
    box(scene, 0.045, 0.004, avenueLength, gold, side * 3.83, 0.022, avenueCenter);
    const edge = box(
      scene,
      0.055, 0.008, avenueLength,
      new THREE.MeshStandardMaterial({ color: PARK_GLOW_BLUE, emissive: PARK_GLOW_BLUE, emissiveIntensity: 1.4 }),
      side * 4.08, 0.025, avenueCenter
    );
    edge.name = 'midwayGlowPathwayEdge';
    edge.userData.stepFree = true;
  }
  for (let z = MIDWAY_AVENUE.north + 1.4; z < MIDWAY_AVENUE.south; z += 2.8) {
    box(scene, 8.55, 0.004, 0.035, joint, 0, 0.022, z);
  }
  const glowEdge = () => new THREE.MeshStandardMaterial({ color: PARK_GLOW_BLUE, emissive: PARK_GLOW_BLUE, emissiveIntensity: 1.4 });
  for (const link of MIDWAY_LINKS) {
    if (link.curve) {
      const { radius } = link.curve;
      const flat = (inner, outer, material, y) => walkwayArc(link, inner, outer, material, y, walkwayCurve);
      const path = flat(radius - link.width / 2, radius + link.width / 2, pavement, 0.02);
      path.name = 'midwayRideConnection';
      path.userData.stepFree = true;
      scene.add(path);
      const edges = new THREE.Group();
      edges.name = 'midwayGlowRideConnectionEdges';
      edges.userData.stepFree = true;
      for (const side of [-1, 1]) {
        const offset = side * (link.width / 2 - 0.08);
        edges.add(flat(radius + offset - 0.0275, radius + offset + 0.0275, glowEdge(), 0.025));
      }
      scene.add(edges);
      continue;
    }
    const dx = link.to.x - link.from.x, dz = link.to.z - link.from.z;
    const path = box(
      scene,
      Math.hypot(dx, dz), 0.02, link.width, pavement,
      (link.from.x + link.to.x) / 2, 0.01, (link.from.z + link.to.z) / 2
    );
    path.rotation.y = -Math.atan2(dz, dx);
    path.name = 'midwayRideConnection';
    path.userData.stepFree = true;
    const edges = new THREE.Group();
    edges.name = 'midwayGlowRideConnectionEdges';
    edges.position.set((link.from.x + link.to.x) / 2, 0.025, (link.from.z + link.to.z) / 2);
    edges.rotation.y = path.rotation.y;
    edges.userData.stepFree = true;
    for (const side of [-1, 1]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(dx, dz), 0.008, 0.055), glowEdge());
      edge.position.z = side * (link.width / 2 - 0.08);
      edges.add(edge);
    }
    scene.add(edges);
  }

  const shopLights = MIDWAY_SHOPS
    .filter(shop => shop.kind !== 'food')
    .flatMap(shop => buildShop(scene, shop));
  const foodTentLights = foodTentParts?.length
    ? MIDWAY_FOOD_TENTS.flatMap(tent => buildScriptedFoodTent(scene, tent, foodTentParts))
    : [];
  MIDWAY_BENCHES.forEach(bench => buildBench(scene, bench));
  MIDWAY_ACCESSIBLE_REST_BAYS.forEach(bay => buildAccessibleRestBay(scene, bay));

  const lampLights = [];
  for (const z of [-45, -12, 0, 28]) {
    for (const side of [-1, 1]) lampLights.push(buildLamp(scene, side * 5.25, z, palette[side < 0 ? 0 : 1]));
  }

  const stage = new THREE.Group();
  stage.name = 'midwayStage';
  stage.position.set(MIDWAY_STAGE.x, 0, MIDWAY_STAGE.z);
  scene.add(stage);
  box(stage, 10, 0.62, 4.6, new THREE.MeshStandardMaterial({ color: PARK_BRAND.black, roughness: 0.8 }), 0, 0.31, 0);
  box(stage, 9.5, 2.8, 0.25, new THREE.MeshStandardMaterial({ color: PARK_BRAND.maroon, roughness: 0.85 }), 0, 1.7, -2.05);
  const marquee = new THREE.Mesh(
    new THREE.PlaneGeometry(8.7, 1.55),
    new THREE.MeshBasicMaterial({ map: signTexture(`MIDWAY LIVE · ${season.name.toUpperCase()}`, PARK_BRAND.black), side: THREE.DoubleSide })
  );
  marquee.position.set(0, 1.9, -1.89);
  stage.add(marquee);
  const stageLogo = new THREE.Mesh(
    new THREE.PlaneGeometry(7.6, 1.9),
    new THREE.MeshBasicMaterial({ map: getParkLogoTexture(), side: THREE.DoubleSide })
  );
  stageLogo.position.set(0, 4.25, 2.34);
  stage.add(stageLogo);

  const bulbs = [];
  for (const side of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.2, 10), new THREE.MeshStandardMaterial({ color: PARK_BRAND.gold, metalness: 0.4 }));
    pole.position.set(side * 4.45, 2.1, 1.6);
    stage.add(pole);
    for (const y of [2.8, 3.55]) {
      const material = new THREE.MeshStandardMaterial({ color: palette[side < 0 ? 0 : 1], emissive: palette[side < 0 ? 0 : 1], emissiveIntensity: 1.1 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), material);
      bulb.position.set(side * 4.45, y, 1.6);
      stage.add(bulb);
      bulbs.push(material);
    }
  }
  const performers = [
    buildPerformer(stage, -2.2, 0.2, palette[0]),
    buildPerformer(stage, 0, 0.35, palette[1]),
    buildPerformer(stage, 2.2, 0.2, palette[2])
  ];

  const sculpture = new THREE.Group();
  sculpture.name = 'midwayLightSculpture';
  sculpture.position.set(-5.9, 1.2, -47);
  const ringMaterial = new THREE.MeshStandardMaterial({ color: palette[0], emissive: palette[0], emissiveIntensity: 0.8, metalness: 0.35 });
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75 + i * 0.28, 0.075, 8, 32), ringMaterial);
    ring.rotation.set(i * 0.6, i * 0.5, 0);
    sculpture.add(ring);
  }
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.32, 1),
    new THREE.MeshStandardMaterial({ color: palette[1], emissive: palette[1], emissiveIntensity: 0.9, roughness: 0.3 })
  );
  sculpture.add(core);
  scene.add(sculpture);
  const allLights = [...lampLights, ...shopLights, ...foodTentLights, ...bulbs];

  return {
    season: season.name,
    update(time, playerPosition) {
      for (let i = 0; i < performers.length; i++) {
        const performer = performers[i];
        performer.group.position.y = performer.baseY + Math.sin(time * 3 + i * 1.8) * 0.09;
        performer.arms[0].rotation.z = Math.sin(time * 3.5 + i) * 0.75;
        performer.arms[1].rotation.z = -Math.sin(time * 3.5 + i + 1) * 0.75;
      }
      for (let i = 0; i < allLights.length; i++) {
        const light = allLights[i];
        light.emissiveIntensity = 0.8 + (0.25 + 0.2 * Math.sin(time * 1.6 + i * 0.7));
      }
      sculpture.rotation.y = time * 0.35;
      sculpture.rotation.x = Math.sin(time * 0.45) * 0.12;
      const nearby = playerPosition && Math.hypot(playerPosition.x - sculpture.position.x, playerPosition.z - sculpture.position.z) < 10;
      ringMaterial.emissiveIntensity = nearby ? 1.7 : 0.8 + Math.sin(time * 1.2) * 0.2;
      core.rotation.y = time * 1.1;
    }
  };
}
