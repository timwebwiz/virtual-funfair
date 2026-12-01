import * as THREE from 'three';

export function createEyeReflections(renderer, scene) {
  const target = new THREE.WebGLCubeRenderTarget(64);
  const camera = new THREE.CubeCamera(0.05, 150, target);
  const position = new THREE.Vector3();
  return {
    texture: target.texture,
    update(avatar) {
      avatar.getObjectByName('skullShape').getWorldPosition(position);
      camera.position.copy(position);
      const visibleCorneas = [];
      scene.traverse(object => {
        if (object.name === 'cornea' && object.visible) { visibleCorneas.push(object); object.visible = false; }
      });
      const visible = avatar.visible, autoUpdate = renderer.shadowMap.autoUpdate;
      avatar.visible = false;
      renderer.shadowMap.autoUpdate = false;
      try {
        camera.update(renderer, scene);
      } finally {
        avatar.visible = visible;
        visibleCorneas.forEach(cornea => { cornea.visible = true; });
        renderer.shadowMap.autoUpdate = autoUpdate;
      }
    }
  };
}
