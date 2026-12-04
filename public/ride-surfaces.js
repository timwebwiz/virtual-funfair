import * as THREE from 'three';

const size = 16;
const pixels = new Uint8Array(size * size * 4);
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const color = (x + y) % 8 < 2 ? 145 : 230;
    const index = (y * size + x) * 4;
    pixels.set([color, color, color, 255], index);
  }
}
const tread = new THREE.DataTexture(pixels, size, size);
tread.wrapS = tread.wrapT = THREE.RepeatWrapping;
tread.repeat.set(8, 8);
tread.colorSpace = THREE.SRGBColorSpace;
tread.needsUpdate = true;

export function nonSlipMaterial(color) {
  return new THREE.MeshStandardMaterial({ color, map: tread, roughness: 1 });
}
