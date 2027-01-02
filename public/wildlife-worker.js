import createRuntime from './angelscript-runtime.mjs';
import { buildWildlifeModels, buildParkDetails, buildCameraSettings } from './wildlife-models.js';

try {
  const runtime = await createRuntime();
  const result = { models: null, details: null, camera: null, errors: [] };
  for (const [file, key, build] of [
    ['wildlife.as', 'models', buildWildlifeModels],
    ['park-details.as', 'details', buildParkDetails],
    ['camera.as', 'camera', buildCameraSettings]
  ]) {
    try {
      const response = await fetch(new URL(file, import.meta.url));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      result[key] = build(runtime, await response.text());
    } catch (error) {
      result.errors.push(`${file}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  postMessage(result);
} catch (error) {
  postMessage({ error: error instanceof Error ? error.message : String(error) });
}
