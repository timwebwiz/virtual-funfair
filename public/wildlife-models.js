function buildModels(runtime, script, kinds, validGroup, validColor, { maxGroup = 2, maxCoordinate = 10, maxScale = 3 } = {}) {
  return kinds.map(kind => {
    if (!runtime.ccall('build_model', 'number', ['string', 'number'], [script, kind])) {
      throw new Error(runtime.UTF8ToString(runtime._model_error()) || 'AngelScript model generation failed');
    }
    const count = runtime._model_part_count();
    if (count < 1 || count > 1000) throw new Error('AngelScript returned an invalid model size');
    const offset = runtime._model_parts() / Float32Array.BYTES_PER_ELEMENT;
    const values = runtime.HEAPF32.slice(offset, offset + count * 9);
    if (values.length !== count * 9) throw new Error('AngelScript returned incomplete model data');
    return Array.from({ length: count }, (_, i) => {
      const part = Array.from(values.subarray(i * 9, i * 9 + 9));
      const [group, color, x, y, z, sx, sy, sz, rotation] = part;
      if (!part.every(Number.isFinite) || !Number.isInteger(group) || group < 0 || group > maxGroup ||
          !validGroup(kind, group) || !Number.isInteger(color) || !validColor(kind, color) ||
          Math.max(Math.abs(x), Math.abs(y), Math.abs(z), Math.abs(rotation)) > maxCoordinate ||
          Math.min(sx, sy, sz) <= 0 || Math.max(sx, sy, sz) > maxScale) {
        throw new Error('AngelScript returned an invalid model part');
      }
      return part;
    });
  });
}

export const buildWildlifeModels = (runtime, script) => buildModels(runtime, script, [0, 1, 2], (kind, group) => kind === 2 || group === 0, (_, color) => color >= 0 && color <= 5);
export const buildParkDetails = (runtime, script) => {
  const [grass, treeBase, water, avatar, wheel, carousel, mascotBody, mascotWing, entrance, foodTent, wheelCabin, dinosaur, prehistoricLandscape, stegosaurus, triceratops, sauropod, paradeFoliage, paradeLog, paradePlatform, paradeTent, beeCar, beeFlower, spiderBody, spiderArm, spiderCar, spiderAnimatronic, spiderMotion, beeMotion, teaProfile, teaDecoration, teaCat, teaHatter, teaAlice, teaPot, walkwayCurve, pineBase, shrubBase, flower, treeLayer, pineLayer, shrubLayer, wheelSupports, paradeSeats, paradeSupports, stegosaurusDetail, triceratopsDetail, sauropodDetail, paradeFoliageDetail, paradeIslandDetail, elevatedSurround, elevatedMotion, paradeFence, wheelLights, carouselLights, platformLights, entranceLights, gameLights, stageLights, tentLights, genericLights, lightPatterns, seasons] = buildModels(
    runtime,
    script,
    Array.from({ length: 62 }, (_, i) => i),
    (kind, group) => kind >= 52 && kind <= 59 ? group <= 1 : kind === 9 ? group <= 5 : kind === 19 ? group >= 1 && group <= 4 : kind === 10 || kind === 49 ? group <= 1 : kind === 11 || kind === 51 ? group <= 3 : kind === 41 || (kind >= 43 && kind <= 46) ? group <= 2 : group === 0,
    (kind, color) => color >= 0 && color <= [2, 3, 1, 1, 1, 1, 1, 1, 2, 8, 3, 4, 5, 3, 3, 3, 2, 1, 1, 3, 2, 2, 2, 2, 1, 1, 0, 0, 0, 1, 2, 3, 3, 1, 0, 3, 3, 2, 3, 3, 3, 2, 2, 0, 5, 5, 5, 4, 2, 1, 0, 3, 5, 5, 5, 5, 5, 5, 5, 5, 2, 0][kind],
    { maxGroup: 5, maxScale: 10, maxCoordinate: 14 }
  );
  if (seasons.length !== 12 || seasons.some((part, i) =>
    part[2] !== i || part.slice(3).some(value => value < 0 || value > 1))) {
    throw new Error('AngelScript returned invalid seasonal growth');
  }
  const cabinMotion = buildModels(
    runtime, script, Array.from({ length: 17 }, (_, i) => 100 + i),
    (_, group) => group === 0, (_, color) => color === 0
  ).map(parts => {
    if (parts.length !== 1) throw new Error('AngelScript returned invalid cabin motion');
    return parts[0][8];
  });
  if (cabinMotion.some((angle, i) => Math.abs(angle + i * Math.PI / 8) > 0.001)) {
    throw new Error('AngelScript returned invalid cabin counter-rotation');
  }
  if (spiderMotion.length !== 101 || spiderMotion.some((part, i) =>
    Math.abs(part[2] - i / 100) > 0.0001 || part[3] < 0 || part[3] > 1.00001 || part[4] < 0 || part[4] > 1.00001 ||
    (i > 0 && part[3] < spiderMotion[i - 1][3]))) {
    throw new Error('AngelScript returned invalid spider ride motion');
  }
  if (beeMotion.length !== 101 || beeMotion.some((part, i) => {
    const u = i / 100;
    return Math.abs(part[2] - u) > 0.0001 ||
      Math.abs(part[3] - u ** 3 * (10 + u * (-15 + 6 * u))) > 0.0001 ||
      Math.abs(part[4] - 16 * u ** 2 * (1 - u) ** 2) > 0.0001 ||
      Math.abs(part[8] - 32 * u * (1 - u) * (1 - 2 * u)) > 0.0001;
  })) throw new Error('AngelScript returned invalid Bumblebee ride motion');
  if (teaProfile.length !== 7 || teaProfile.some(part => part[2] < 0 || part[3] < 0 || part[2] > 2 || part[3] > 2)) throw new Error('AngelScript returned an invalid teacup profile');
  if (walkwayCurve.length !== 33 || walkwayCurve.some((part, i) =>
    Math.abs(part[2] - i / 32) > 0.00001 || Math.abs(part[3] - Math.cos(i * Math.PI / 64)) > 0.00001 ||
    Math.abs(part[4] - Math.sin(i * Math.PI / 64)) > 0.00001)) throw new Error('AngelScript returned an invalid walkway curve');
  if (paradeSeats.length !== 16 || paradeSupports.length !== 3 || paradeSupports.some((part, i) => part[0] !== i)) throw new Error('AngelScript returned invalid carousel seating');
  if (elevatedSurround.length !== 30 || elevatedSurround.filter(part => part[0] === 0).length !== 24 ||
      elevatedSurround.filter(part => part[0] === 1).length !== 6) throw new Error('AngelScript returned invalid elevated ride geometry');
  if (paradeFence.length < 100 || [0, 1, 2, 3].some(group => !paradeFence.some(part => part[0] === group))) {
    throw new Error('AngelScript returned an invalid carousel safety fence');
  }
  if (elevatedMotion.length !== 101 || elevatedMotion.some((part, i) =>
    Math.abs(part[2] - i / 100) > 0.0001 || part[3] < 0 || part[3] > 2.2 ||
    Math.abs(part[4]) > 0.161 || Math.abs(part[5] - 1) > 0.121 || Math.abs(part[8]) > 0.141)) {
    throw new Error('AngelScript returned invalid elevated ride motion');
  }
  const parkLights = { wheel: wheelLights, carousel: carouselLights, platform: platformLights, entrance: entranceLights, game: gameLights, stage: stageLights, tent: tentLights, generic: genericLights, patterns: lightPatterns };
  if (Object.values(parkLights).some(parts => parts.length < 30) || lightPatterns.length !== 99 ||
      lightPatterns.some(part => part[2] < 0 || part[2] > 1.00001 || part[3] < 0 || part[3] > 1.00001)) {
    throw new Error('AngelScript returned invalid chasing lights');
  }
  return { parkLights, seasons, grass, tree: [...treeBase, ...treeLayer], pine: [...pineBase, ...pineLayer], shrub: [...shrubBase, ...shrubLayer], flower, water, avatar, wheel, wheelSupports, carousel, mascot: { body: mascotBody, wing: mascotWing }, entrance, foodTent, wheelCabin, cabinMotion, dinosaur, prehistoricLandscape, stegosaurus, triceratops, sauropod, stegosaurusDetail, triceratopsDetail, sauropodDetail, paradeFoliage, paradeFoliageDetail, paradeIslandDetail, paradeLog, paradePlatform, paradeTent, paradeSeats, paradeSupports, beeCar, beeFlower, beeMotion, spiderBody, spiderArm, spiderCar, spiderAnimatronic, spiderMotion, teaProfile, teaDecoration, teaCat, teaHatter, teaAlice, teaPot, walkwayCurve, elevatedSurround, elevatedMotion, paradeFence };
};

export function buildCameraSettings(runtime, script) {
  const [parts] = buildModels(runtime, script, [0], (_, group) => group === 0, (_, color) => color === 0,
    { maxCoordinate: 200, maxScale: 10 });
  const rows = parts.map(([, , a, b, c, step]) => [a, b, c, step].map(value => Math.round(value * 1000) / 1000));
  if (rows.length !== 7 || parts.some((part, i) => part[8] !== i) ||
      rows.slice(0, 4).some(([min, initial, max]) => min > initial || initial > max) ||
      rows[0][0] <= 0 || rows[0][2] >= 180 || rows[4].slice(0, 3).some(value => value <= 0) ||
      rows.slice(5).some(row => row.slice(0, 3).some(value => value <= 0))) {
    throw new Error('AngelScript returned invalid camera settings');
  }
  return rows;
}

export async function loadWildlifeModels() {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./wildlife-worker.js', import.meta.url), { type: 'module' });
    const finish = (error, models) => {
      clearTimeout(timer);
      worker.terminate();
      if (error) reject(error); else resolve(models);
    };
    const timer = setTimeout(() => finish(new Error('AngelScript model generation timed out')), 30000);
    worker.onmessage = event => {
      if (event.data.error) finish(new Error(event.data.error));
      else finish(null, event.data);
    };
    worker.onerror = event => finish(new Error(`AngelScript worker failed: ${event.message}`));
  });
}
