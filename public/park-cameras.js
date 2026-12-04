import * as THREE from 'three';
import { isPrivateArea, SECURITY_CAMERAS, SECURITY_DRONE_ROUTE } from './security-layout.js';
import { PREHISTORIC_PARADE, RIDES } from './activities.js';

function cameraProp(parent, name, x, y, z) {
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.18, 0.36),
    new THREE.MeshStandardMaterial({ color: '#171316', roughness: 0.55 })
  );
  body.name = name;
  body.position.set(x, y, z);
  parent.add(body);
  const lens = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#e4b64f', emissive: '#e4b64f', emissiveIntensity: 0.4 })
  );
  lens.position.set(0, 0, 0.2);
  body.add(lens);
  return body;
}

function viewCamera(parent, position, target, aspect) {
  const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 150);
  const origin = new THREE.Vector3(...position), aim = new THREE.Vector3(...target);
  camera.position.copy(origin).add(aim.clone().sub(origin).normalize().multiplyScalar(0.35));
  parent.add(camera);
  camera.lookAt(parent.localToWorld(aim));
  return camera;
}

export function createParkCameras(scene, cabins, horses, aspect = 1) {
  const views = [];
  for (const point of SECURITY_CAMERAS) {
    const station = new THREE.Group();
    station.name = `securityCameraStation:${point.id}`;
    station.position.set(point.x, 0, point.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, point.y, 8), new THREE.MeshStandardMaterial({ color: '#171316' }));
    pole.position.y = point.y / 2;
    station.add(pole);
    const prop = cameraProp(station, 'publicAreaCamera', 0, point.y, 0);
    scene.add(station);
    const target = new THREE.Vector3(...point.target);
    prop.lookAt(target);
    const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 150);
    camera.position.set(point.x, point.y, point.z);
    camera.position.add(target.clone().sub(camera.position).normalize().multiplyScalar(0.35));
    camera.lookAt(target);
    scene.add(camera);
    views.push({ id: point.id, label: point.label, camera });
  }

  for (const [ride, label, seats, offsets] of [
    ['wheel', RIDES.wheel.label, cabins, { forward: [[0, 0.5, -0.1], [0, 0.5, 8]], passenger: [[0, 0.5, 1.15], [0, 0, 0]] }],
    ['carousel', RIDES.carousel.label, horses, { forward: [[0, 2.2, 0.15], [0, 2.2, 8]], passenger: [[0, 2, 2], [0, 1.3, 0]] }]
  ]) {
    for (const seat of seats) {
      for (const [direction, [position, target]] of Object.entries(offsets)) {
        const prop = cameraProp(seat, `rideCamera:${direction}`, ...position);
        prop.lookAt(seat.localToWorld(new THREE.Vector3(...target)));
      }

    }
    for (const [direction, [position, target]] of Object.entries(offsets)) {
      views.push({
        id: `${ride}-${direction}`,
        label: `${label} – ${direction === 'forward' ? 'forward-facing' : 'passenger-facing'}`,
        camera: viewCamera(seats[0], position, target, aspect)
      });
    }
  }

  const overview = new THREE.PerspectiveCamera(60, aspect, 0.1, 150);
  overview.position.set(PREHISTORIC_PARADE.x + 19, 13, PREHISTORIC_PARADE.z + 20);
  overview.lookAt(PREHISTORIC_PARADE.x, 2, PREHISTORIC_PARADE.z);
  scene.add(overview);
  views.push({ id: 'carousel-overview', label: `${RIDES.carousel.label} – overview`, camera: overview });

  const drone = new THREE.Group();
  drone.name = 'securityPatrolDrone';
  const droneBody = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.2, 0.55), new THREE.MeshStandardMaterial({ color: '#171316' }));
  drone.add(droneBody);
  for (const x of [-0.5, 0.5]) for (const z of [-0.4, 0.4]) {
    const rotor = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.035, 6, 16), new THREE.MeshStandardMaterial({ color: '#e4b64f' }));
    rotor.rotation.x = Math.PI / 2;
    rotor.position.set(x, 0.08, z);
    drone.add(rotor);
  }
  cameraProp(drone, 'droneCamera', 0, -0.13, 0);
  drone.position.set(SECURITY_DRONE_ROUTE.x, SECURITY_DRONE_ROUTE.height, SECURITY_DRONE_ROUTE.south);
  scene.add(drone);
  const droneCamera = viewCamera(drone, [0, -0.2, 0], [0, -6, -7], aspect);
  views.push({ id: 'drone', label: 'Midway drone patrol', camera: droneCamera });

  return {
    views, drone,
    setDrone(position) {
      if (position) drone.position.set(position.x, SECURITY_DRONE_ROUTE.height, position.z);
    },
    resize(nextAspect) {
      for (const view of views) { view.camera.aspect = nextAspect; view.camera.updateProjectionMatrix(); }
    }
  };
}

export function renderCameraView(renderer, scene, camera, people) {
  const hidden = [];
  try {
    for (const person of people) {
      if (person.visible && (isPrivateArea(person.position) ||
          isPrivateArea({ x: person.userData.tx, z: person.userData.tz }))) {
        hidden.push(person);
        person.visible = false;
      }
    }
    renderer.render(scene, camera);
  } finally {
    for (const person of hidden) person.visible = true;
  }
}
