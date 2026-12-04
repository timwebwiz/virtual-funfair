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
  const [grass, tree, water, avatar, wheel, carousel, mascotBody, mascotWing, entrance, foodTent, wheelCabin, dinosaur, prehistoricLandscape, stegosaurus, triceratops, sauropod, paradeFoliage, paradeLog, paradePlatform, paradeTent, beeCar, beeFlower] = buildModels(
    runtime,
    script,
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
    (kind, group) => kind === 9 ? group <= 5 : kind === 19 ? group >= 1 && group <= 4 : kind === 10 ? group <= 1 : kind === 11 ? group <= 3 : group === 0,
    (kind, color) => color >= 0 && color <= [2, 3, 1, 1, 1, 1, 1, 1, 2, 8, 3, 4, 5, 3, 3, 3, 2, 1, 1, 3, 2, 2][kind],
    { maxGroup: 5, maxScale: 10, maxCoordinate: 14 }
  );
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
  return { grass, tree, water, avatar, wheel, carousel, mascot: { body: mascotBody, wing: mascotWing }, entrance, foodTent, wheelCabin, cabinMotion, dinosaur, prehistoricLandscape, stegosaurus, triceratops, sauropod, paradeFoliage, paradeLog, paradePlatform, paradeTent, beeCar, beeFlower };
};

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
