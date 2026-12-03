import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildAvatar, defaultAvatar, animateAvatar } from '../public/avatar.js';
import { buildAnatomy } from '../public/anatomy.js';
import { createEyeReflections } from '../public/eye-reflections.js';
import { createSpeech, speechAt } from '../public/speech.js';
import { voiceShape } from '../public/voice.js';

test('eye colour is rendered on avatars without a photo and animation still works', () => {
  const avatar = buildAvatar({ ...defaultAvatar(), eyes: '#123456' });
  let iris;
  avatar.traverse(part => {
    if (part.isMesh && part.material.color?.getHexString() === '123456') iris = part;
  });
  assert.ok(iris);
  assert.doesNotThrow(() => animateAvatar(avatar, 1, { moving: true }));
});

test('anatomy previews are separate schematic models scaled to the avatar', () => {
  for (const [view, part] of [['skeleton', 'skull'], ['muscles', 'chest muscle'], ['organs', 'heart']]) {
    const model = buildAnatomy(view, { height: 210, build: 1.3 });
    assert.ok(model.getObjectByName(part));
    assert.ok(Math.abs(model.children[0].scale.y - 1.2) < 1e-10);
    assert.ok(Math.abs(model.children[0].scale.x - 1.56) < 1e-10);
    assert.equal(model.getObjectByName('body'), undefined);
  }
  assert.throws(() => buildAnatomy('invalid', defaultAvatar()), /Unknown anatomy view/);
});

test('facial details and proportions apply without deleting a disabled photo', () => {
  const model = buildAvatar({ ...defaultAvatar(), face: 'data:image/png;base64,unused', usePhoto: false,
    nose: 'wide', faceFeature: 'freckles', headSize: 1.15, shoulders: 0.85, hips: 1.15 });
  assert.ok(model.getObjectByName('nose'));
  assert.ok(model.getObjectByName('freckle'));
  assert.equal(model.getObjectByName('headPivot').children[0].scale.x, 1.15);
  assert.equal(model.getObjectByName('torso').scale.x, 0.85);
  assert.equal(model.getObjectByName('legR').position.x, 0.12 * 1.15);
  assert.equal(model.userData.hasFace, false);
});

test('facial hair styles and lengths combine, follow the head and use its hair color', t => {
  t.mock.method(THREE.TextureLoader.prototype, 'load', () => new THREE.Texture());
  for (const hair of ['#e1c276', '#233445']) {
    const model = buildAvatar({ hair, hairStyle: 'bald', face: 'data:image/jpeg;base64,photo', faceFeature: 'freckles',
      beardStyle: 'full', beardLength: 'long', mustacheStyle: 'handlebar', mustacheLength: 'long', sideburnStyle: 'tapered', sideburnLength: 'long' });
    const beard = model.getObjectByName('facialBeard'), mustache = model.getObjectByName('mustache');
    const sideburns = model.getObjectsByProperty('name', 'sideburn');
    assert.ok(beard && mustache && model.getObjectByName('freckle'));
    assert.equal(sideburns.length, 2);
    assert.equal(beard.parent, model.getObjectByName('head').parent);
    for (const part of [...beard.children, ...mustache.children, ...sideburns]) assert.equal(part.material.color.getHexString(), hair.slice(1));
    animateAvatar(model, 1, { speech: { width: 0.5, open: 0.5, jaw: 0.5 } });
    assert.ok(beard.position.y < 1.66);
    animateAvatar(model, 2, {});
    assert.equal(beard.position.y, 1.66);
  }
  const short = buildAvatar({ beardStyle: 'goatee', mustacheStyle: 'classic', sideburnStyle: 'straight' });
  const long = buildAvatar({ beardStyle: 'goatee', beardLength: 'long', mustacheStyle: 'classic', mustacheLength: 'long', sideburnStyle: 'straight', sideburnLength: 'long' });
  assert.ok(long.getObjectByName('facialBeardChin').scale.y > short.getObjectByName('facialBeardChin').scale.y);
  assert.ok(long.getObjectByName('mustache').children[0].scale.x > short.getObjectByName('mustache').children[0].scale.x);
  assert.ok(long.getObjectByName('sideburn').geometry.parameters.height > short.getObjectByName('sideburn').geometry.parameters.height);
  assert.equal(short.getObjectByName('facialBeard').children.length, 1);
  assert.equal(buildAvatar({}).getObjectByName('facialBeard'), undefined);
  assert.ok(buildAvatar({ faceFeature: 'beard' }).getObjectByName('beard'));
});

test('skull shape and size carry hair and accessories with the head', () => {
  const model = buildAvatar({ skullShape: 'wide', headSize: 1.15, hairStyle: 'long', hat: 'cap' });
  const pivot = model.getObjectByName('skullShape'), head = model.getObjectByName('head'), cap = model.getObjectByName('hairCap');
  assert.deepEqual(pivot.scale.toArray(), [1.16, 0.94, 1.05]);
  assert.equal(model.getObjectByName('headPivot').children[0].scale.x, 1.15);
  assert.equal(head.parent, cap.parent);
  assert.equal(pivot.getObjectByName('hairLock').parent, head.parent);
  const hair = model.getObjectByName('body').userData.hair;
  assert.equal(hair.head, head.parent);
  const oval = buildAvatar({ skullShape: 'oval' }).getObjectByName('skullShape');
  assert.ok(oval.scale.y > pivot.scale.y && oval.scale.x < pivot.scale.x);
});

test('chin shape and size deform the 3-D head independently of the skull', () => {
  const vertices = options => buildAvatar(options).getObjectByName('head').geometry.attributes.position.array;
  const round = vertices({}), pointed = vertices({ chinShape: 'pointed' }), square = vertices({ chinShape: 'square' });
  const large = vertices({ chinSize: 1.3 }), small = vertices({ chinSize: 0.7 });
  assert.notDeepEqual(pointed, round);
  assert.notDeepEqual(square, round);
  assert.notDeepEqual(large, small);
  assert.notDeepEqual(pointed, square);
});

test('eye and nose sizes affect 3-D features, including photo faces and sleep lids', t => {
  t.mock.method(THREE.TextureLoader.prototype, 'load', () => new THREE.Texture());
  const model = buildAvatar({ face: 'data:image/jpeg;base64,photo', eyeSize: 1.3, nose: 'straight', noseSize: 1.3 });
  const nose = model.getObjectByName('nose'), eye = model.getObjectByName('eye'), gaze = model.getObjectByName('eyeGaze');
  assert.ok(nose && nose.scale.y > nose.scale.x);
  assert.equal(eye.scale.x, 1.3);
  assert.equal(gaze.scale.x, 1.3);
  animateAvatar(model, 1, { activity: 'sleep' });
  assert.ok(model.getObjectsByProperty('name', 'sleepLid').every(lid => lid.visible && lid.scale.x === 1.3));
  const smaller = buildAvatar({ eyeSize: 0.7, nose: 'upturned', noseSize: 0.7 });
  assert.ok(smaller.getObjectByName('nose').scale.z < nose.scale.z);
  assert.equal(smaller.getObjectByName('eye').scale.x, 0.7);
});

test('ear sizes and shapes create distinct 3-D geometry on both sides', () => {
  const model = buildAvatar({ earShape: 'pointed', earSize: 1.3, skullShape: 'wide' });
  const left = model.getObjectByName('earL'), right = model.getObjectByName('earR');
  assert.equal(left.scale.x, 1.3);
  assert.equal(right.scale.x, 1.3);
  assert.ok(left.position.x < 0 && right.position.x > 0);
  assert.equal(left.parent, model.getObjectByName('head').parent);
  assert.ok(left.children.length >= 2 && right.children.length >= 2);
  const rounded = buildAvatar({ earShape: 'rounded', earSize: 0.7 }).getObjectByName('earL');
  const attached = buildAvatar({ earShape: 'attached' }).getObjectByName('earL');
  assert.equal(rounded.scale.x, 0.7);
  assert.notDeepEqual(left.children[0].geometry.attributes.position.array, rounded.children[0].geometry.attributes.position.array);
  assert.notDeepEqual(attached.children[0].geometry.attributes.position.array, rounded.children[0].geometry.attributes.position.array);
});

test('glossy eye layers follow gaze and hide during sleep while lips animate', () => {
  const texture = new THREE.CubeTexture(), model = buildAvatar({}, texture);
  const corneas = model.getObjectsByProperty('name', 'cornea'), mouth = model.getObjectByName('mouth');
  assert.equal(corneas.length, 2);
  for (const cornea of corneas) {
    assert.equal(cornea.parent.name, 'eyeGaze');
    assert.equal(cornea.material.envMap, texture);
    assert.ok(cornea.material.transparent && cornea.material.clearcoat > 0);
  }
  assert.ok(mouth.getObjectByName('upperLip').isMesh);
  assert.ok(mouth.getObjectByName('lowerLip').isMesh);
  animateAvatar(model, 1, { look: 1, mood: 'happy' });
  assert.ok(corneas.every(c => c.parent.position.x > c.parent.userData.baseX));
  assert.equal(mouth.rotation.z, Math.PI);
  const lipCenter = mouth.getObjectByName('upperLip').geometry.parameters.path.getPoint(0.5);
  assert.ok(lipCenter.applyEuler(mouth.rotation).y < 0);
  animateAvatar(model, 2, { activity: 'sleep' });
  assert.ok(corneas.every(c => !c.visible));
  animateAvatar(model, 3, {});
  assert.ok(corneas.every(c => c.visible));
});

test('eyelids cover the eyes progressively and sleep restores the selected openness', t => {
  t.mock.method(THREE.TextureLoader.prototype, 'load', () => new THREE.Texture());
  for (const face of [null, 'data:image/jpeg;base64,photo']) {
    for (const openness of [0, 0.5, 1]) {
      const model = buildAvatar({ face, eyelidOpenness: openness, eyeSize: 1.3 });
      const lids = model.getObjectsByProperty('name', 'eyelid');
      assert.equal(lids.length, 4);
      for (const lid of lids) {
        assert.equal(lid.scale.x, 1.3);
        assert.equal(lid.morphTargetInfluences[0], 1 - openness);
        const index = 4 * 17 + 8;
        const openY = lid.geometry.attributes.position.getY(index);
        const closedY = lid.geometry.morphAttributes.position[0].getY(index);
        const edge = openY * openness + closedY * (1 - openness);
        assert.ok(Math.abs(edge - (lid.userData.upper ? 1 : -1) * 0.0296 * openness) < 1e-6);
      }
      animateAvatar(model, 1, { look: 1 });
      assert.ok(model.getObjectsByProperty('name', 'eyeGaze').every(eye => eye.visible === (openness > 0)));
      assert.ok(model.getObjectsByProperty('name', 'sleepLid').every(line => line.visible === (openness === 0)));
      animateAvatar(model, 2, { activity: 'sleep' });
      assert.ok(lids.every(lid => lid.morphTargetInfluences[0] === 1));
      assert.ok(model.getObjectsByProperty('name', 'eyeGaze').every(eye => !eye.visible));
      animateAvatar(model, 3, {});
      assert.ok(lids.every(lid => lid.morphTargetInfluences[0] === 1 - openness));
    }
  }
});

test('avatars blink independently, respecting selected openness, sleep and reduced motion', () => {
  const first = buildAvatar({ hairStyle: 'bald', eyelidOpenness: 0.5 });
  const second = buildAvatar({ hairStyle: 'bald', eyelidOpenness: 0.5 });
  const lid = model => model.getObjectByName('eyelid').morphTargetInfluences[0];
  let firstBlinked = false, secondBlinked = false, different = false, reopened = false;
  for (let t = 0; t < 12; t += 0.02) {
    animateAvatar(first, t); animateAvatar(second, t);
    if (lid(first) > 0.7) firstBlinked = true;
    if (lid(second) > 0.7) secondBlinked = true;
    if (Math.abs(lid(first) - lid(second)) > 0.1) different = true;
    if (firstBlinked && lid(first) === 0.5) reopened = true;
  }
  assert.ok(firstBlinked && secondBlinked && different && reopened);
  animateAvatar(first, 13, { activity: 'sleep' });
  assert.equal(lid(first), 1);
  animateAvatar(first, 14, { calm: true });
  assert.equal(lid(first), 0.5);
  for (let t = 14; t < 20; t += 0.05) {
    animateAvatar(first, t, { calm: true });
    assert.equal(lid(first), 0.5);
  }
  const closed = buildAvatar({ hairStyle: 'bald', eyelidOpenness: 0 });
  animateAvatar(closed, 0); animateAvatar(closed, 10);
  assert.equal(lid(closed), 1);
  assert.ok(closed.getObjectsByProperty('name', 'eyeGaze').every(eye => !eye.visible));
});

test('eyebrows match customized hair color and remain expressive on photo faces', t => {
  t.mock.method(THREE.TextureLoader.prototype, 'load', () => new THREE.Texture());
  for (const hair of ['#e1c276', '#233445']) {
    const model = buildAvatar({ face: 'data:image/jpeg;base64,photo', hair, hairStyle: 'long' });
    const left = model.getObjectByName('browL'), right = model.getObjectByName('browR');
    assert.equal(left.material.color.getHexString(), hair.slice(1));
    assert.equal(right.material.color.getHexString(), hair.slice(1));
    animateAvatar(model, 1, { mood: 'neutral' });
    assert.ok(left.visible && right.visible);
    animateAvatar(model, 2, { mood: 'angry' });
    assert.ok(left.rotation.z < 0 && right.rotation.z > 0);
    animateAvatar(model, 3, { mood: 'surprised' });
    assert.ok(left.position.y > 1.8 && right.position.y > 1.8);
  }
});

test('modeled lips remain visible on neutral photo faces', t => {
  t.mock.method(THREE.TextureLoader.prototype, 'load', () => new THREE.Texture());
  const model = buildAvatar({ face: 'data:image/jpeg;base64,photo', usePhoto: true });
  animateAvatar(model, 1, { mood: 'neutral' });
  assert.equal(model.getObjectByName('mouth').visible, true);
  assert.equal(model.getObjectByName('upperLip').visible, true);
});

test('eye reflection capture hides avatars and reflective surfaces, restoring state on failure', t => {
  const scene = new THREE.Scene(), avatar = buildAvatar({}), other = buildAvatar({});
  scene.add(avatar, other); avatar.position.set(3, 0, 4);
  const visible = other.getObjectsByProperty('name', 'cornea');
  visible[0].visible = false;
  const renderer = { shadowMap: { autoUpdate: true } };
  const probe = createEyeReflections(renderer, scene);
  t.mock.method(THREE.CubeCamera.prototype, 'update', function (render, capturedScene) {
    assert.equal(render, renderer);
    assert.equal(capturedScene, scene);
    assert.equal(avatar.visible, false);
    assert.ok(scene.getObjectsByProperty('name', 'cornea').every(c => !c.visible));
    assert.equal(renderer.shadowMap.autoUpdate, false);
    assert.equal(this.position.x, 3);
    assert.equal(this.position.z, 4);
    throw new Error('capture failed');
  });
  assert.throws(() => probe.update(avatar), /capture failed/);
  assert.equal(avatar.visible, true);
  assert.equal(visible[0].visible, false);
  assert.equal(visible[1].visible, true);
  assert.equal(renderer.shadowMap.autoUpdate, true);
});

test('walking style follows the model after multiplayer metadata replacement and respects reduced motion', () => {
  const standard = buildAvatar(defaultAvatar());
  const energetic = buildAvatar({ ...defaultAvatar(), walkStyle: 'energetic' });
  const relaxed = buildAvatar({ ...defaultAvatar(), walkStyle: 'relaxed' });
  energetic.userData = {};
  const state = { moving: true, mood: 'neutral' };
  for (const model of [standard, energetic, relaxed]) animateAvatar(model, Math.PI / 16, state);
  const angle = model => Math.abs(model.getObjectByName('legL').rotation.x);
  assert.ok(angle(energetic) > angle(standard));
  assert.ok(angle(relaxed) < angle(standard));
  animateAvatar(energetic, Math.PI / 16, { ...state, calm: true });
  animateAvatar(standard, Math.PI / 16, { ...state, calm: true });
  assert.equal(angle(energetic), angle(standard));
});

test('eye gaze moves within the eyes on photo and non-photo avatars', t => {
  t.mock.method(THREE.TextureLoader.prototype, 'load', () => new THREE.Texture());
  for (const face of [null, 'data:image/jpeg;base64,photo']) {
    const model = buildAvatar({ face, usePhoto: true });
    const eyes = model.getObjectsByProperty('name', 'eyeGaze');
    assert.equal(eyes.length, 2);
    animateAvatar(model, 1, { look: 1.2 });
    for (const eye of eyes) assert.ok(eye.position.x > eye.userData.baseX && eye.position.x - eye.userData.baseX <= 0.0171);
    assert.ok(model.getObjectByName('headPivot').rotation.y > 0);
    animateAvatar(model, 2, { look: -1.2 });
    for (const eye of eyes) assert.ok(eye.position.x < eye.userData.baseX);
    animateAvatar(model, 3, { calm: true });
    for (const eye of eyes) assert.equal(eye.position.x, eye.userData.baseX);
  }
});

test('idle gaze and body movement are subtle and respect reduced motion', () => {
  const model = buildAvatar({ hairStyle: 'bald' }), eyes = model.getObjectsByProperty('name', 'eyeGaze');
  const head = model.getObjectByName('headPivot'), waist = model.getObjectByName('waist');
  let moved = false;
  for (let t = 0; t < 3; t += 0.2) {
    animateAvatar(model, t, { mood: 'neutral' });
    assert.ok(eyes.every(eye => Math.abs(eye.position.x - eye.userData.baseX) <= 0.0041));
    if (Math.abs(head.rotation.z) > 0.005 && Math.abs(waist.rotation.z) > 0.002) moved = true;
  }
  assert.ok(moved);
  animateAvatar(model, 3, { mood: 'neutral', calm: true });
  assert.equal(head.rotation.z, 0);
  assert.equal(waist.rotation.z, 0);
  assert.ok(eyes.every(eye => eye.position.x === eye.userData.baseX && eye.position.y === 1.72));
});

test('head, shoulder and hand gestures animate and return to rest', () => {
  const model = buildAvatar({});
  const head = model.getObjectByName('headPivot'), arm = model.getObjectByName('armR'), hand = model.getObjectByName('handR');
  animateAvatar(model, 1, { emote: 'shakeHead', et: 0.3 });
  assert.notEqual(head.rotation.y, 0);
  assert.equal(head.rotation.x, 0);
  animateAvatar(model, 1, { emote: 'nod', et: 0.3 });
  assert.notEqual(head.rotation.x, 0);
  assert.equal(head.rotation.y, 0);
  animateAvatar(model, 1, { emote: 'shrug', et: 1.25 });
  assert.ok(arm.position.y > 1.42);
  animateAvatar(model, 1, { emote: 'wave', et: 0.3 });
  assert.notEqual(hand.rotation.z, 0);
  assert.equal(arm.position.y, 1.42);
  animateAvatar(model, 1, { emote: 'point', et: 0.3 });
  assert.equal(model.getObjectByName('pointFingerR').visible, true);
  assert.ok(hand.userData.fingerJoints[0].joint.rotation.x === 0);
  assert.ok(hand.userData.fingerJoints[3].joint.rotation.x < 0);
  animateAvatar(model, 1, { emote: 'point', et: 0.3, activity: 'sleep' });
  assert.ok(hand.userData.fingerJoints.every(({ joint }) => joint.rotation.x === 0));
  animateAvatar(model, 1, {});
  assert.equal(hand.rotation.z, 0);
  assert.equal(head.rotation.y, 0);
});

test('emotional states change facial expression and posture', () => {
  const model = buildAvatar({});
  const waist = model.getObjectByName('waist'), brow = model.getObjectByName('browL'), mouth = model.getObjectByName('mouth');
  animateAvatar(model, 1, { mood: 'happy' });
  assert.equal(mouth.rotation.z, Math.PI);
  animateAvatar(model, 1, { mood: 'angry' });
  assert.ok(brow.rotation.z < 0);
  assert.equal(mouth.rotation.z, 0);
  animateAvatar(model, 1, { mood: 'sad' });
  assert.ok(waist.rotation.x > 0);
  assert.ok(brow.rotation.z > 0);
  animateAvatar(model, 1, { mood: 'surprised' });
  assert.ok(brow.position.y > 1.8);
  assert.ok(model.getObjectByName('mouthCavity').visible);
});

test('speech moves lips and deforms the chin while retaining emotion and restoring rest', () => {
  const model = buildAvatar({ chinShape: 'square', faceFeature: 'beard' });
  const head = model.getObjectByName('head'), mouth = model.getObjectByName('mouth');
  const chin = head.geometry.attributes.position, jaw = head.geometry.morphAttributes.position[0];
  const bottom = Array.from({ length: chin.count }, (_, i) => i).reduce((a, b) => chin.getY(a) < chin.getY(b) ? a : b);
  assert.ok(jaw.getY(bottom) < chin.getY(bottom));
  animateAvatar(model, 1, { mood: 'angry', speech: { width: 0.55, open: 0.6, jaw: 0.5 } });
  assert.equal(head.morphTargetInfluences[0], 0.5);
  assert.equal(mouth.scale.x, 0.55);
  assert.ok(model.getObjectByName('mouthCavity').visible);
  assert.ok(model.getObjectByName('lowerLip').position.y < model.getObjectByName('upperLip').position.y);
  assert.ok(model.getObjectByName('beard').position.y < 1.66);
  assert.ok(model.getObjectByName('browL').rotation.z < 0);
  animateAvatar(model, 2, { mood: 'happy' });
  assert.equal(head.morphTargetInfluences[0], 0);
  assert.equal(model.getObjectByName('beard').position.y, 1.66);
  assert.equal(model.getObjectByName('mouthCavity').visible, false);
  assert.equal(model.getObjectByName('lowerLip').scale.y, 1);
  assert.equal(mouth.rotation.z, Math.PI);
});

test('NPC text shapes vary with spelling and microphone shapes respond to sound', () => {
  const round = createSpeech('oo', 1000), wide = createSpeech('ee', 1000), closed = createSpeech('m', 1000);
  assert.ok(speechAt(round, 1100).width < speechAt(wide, 1100).width);
  assert.ok(speechAt(round, 1100).open > speechAt(wide, 1100).open);
  assert.equal(speechAt(closed, 1060).open, 0);
  assert.equal(speechAt(round, 1200), null);
  assert.equal(speechAt(createSpeech('', 0), 0), null);
  const capped = createSpeech('a '.repeat(100), 0, 3.8);
  assert.ok(capped.duration <= 3.8);
  assert.equal(voiceShape(0, 0, 0), null);
  assert.ok(voiceShape(0.1, 100, 10).width < voiceShape(0.1, 10, 100).width);
});

test('jointed limbs flex in plausible directions and reset after walking and sitting', () => {
  const model = buildAvatar({});
  const part = name => model.getObjectByName(name);
  assert.equal(part('elbowL').parent, part('armL'));
  assert.equal(part('handL').parent, part('elbowL'));
  assert.equal(part('kneeL').parent, part('legL'));
  assert.equal(part('waist').parent, part('body'));
  assert.ok(part('waist').getObjectByName('headPivot'));
  assert.equal(part('eatProp').parent, part('handR'));
  assert.equal(part('drinkProp').parent, part('handR'));
  animateAvatar(model, Math.PI / 16, { moving: true, speed: 8 });
  assert.ok(part('elbowR').rotation.x < 0);
  assert.ok(part('kneeL').rotation.x > 0);
  assert.equal(part('kneeR').rotation.x, 0);
  animateAvatar(model, 1, { activity: 'sit' });
  for (const side of ['L', 'R']) {
    assert.ok(part(`leg${side}`).rotation.x < 0);
    assert.ok(part(`knee${side}`).rotation.x > 0);
    assert.ok(Math.abs(part(`leg${side}`).rotation.x + part(`knee${side}`).rotation.x) < 1e-10);
  }
  animateAvatar(model, 1, { activity: 'drink' });
  assert.ok(part('elbowR').rotation.x < 0);
  assert.equal(part('drinkProp').visible, true);
  animateAvatar(model, 1, {});
  for (const name of ['elbowL', 'elbowR', 'kneeL', 'kneeR', 'waist']) assert.equal(part(name).rotation.x, 0);
  assert.equal(part('drinkProp').visible, false);
});

test('fist curls visible finger and thumb joints and opens again', () => {
  const model = buildAvatar({});
  for (const side of ['L', 'R']) {
    const hand = model.getObjectByName(`hand${side}`);
    assert.equal(hand.userData.fingerJoints.length, 12);
    const tip = hand.userData.fingerJoints[2].joint;
    const tipDistance = () => hand.worldToLocal(tip.localToWorld(new THREE.Vector3(0, -0.023, 0))).length();
    animateAvatar(model, 1, {});
    const openDistance = tipDistance();
    animateAvatar(model, 1, { emote: 'fist', et: 1.25 });
    assert.ok(tipDistance() < openDistance);
    for (const { joint } of hand.userData.fingerJoints) {
      assert.ok(joint.visible && joint.rotation.x < 0);
      assert.ok(joint.children.some(child => child.isMesh));
    }
    assert.ok(hand.userData.thumb.rotation.x < 0);
    assert.ok(hand.userData.thumbTip.rotation.x < 0);
    animateAvatar(model, 1, {});
    assert.ok(hand.userData.fingerJoints.every(({ joint }) => joint.rotation.x === 0));
    assert.ok(hand.userData.thumb.rotation.x === 0);
    assert.ok(hand.userData.thumbTip.rotation.x === 0);
  }
});

test('clapping brings hands together and beckoning curls the fingers', () => {
  for (const shoulders of [0.85, 1.15]) {
    const model = buildAvatar({ shoulders });
    const handL = model.getObjectByName('handL'), handR = model.getObjectByName('handR');
    const distance = () => handL.getWorldPosition(new THREE.Vector3()).distanceTo(handR.getWorldPosition(new THREE.Vector3()));
    animateAvatar(model, 1, { emote: 'clap', et: 0 });
    const together = distance();
    animateAvatar(model, 1, { emote: 'clap', et: Math.PI / 10 });
    assert.ok(together < 0.13 && distance() > together + 0.15);
    animateAvatar(model, 1, { emote: 'beckon', et: 0 });
    assert.ok(handR.userData.fingerJoints.every(({ joint }) => joint.rotation.x === 0));
    animateAvatar(model, 1, { emote: 'beckon', et: Math.PI / 8 });
    assert.ok(handR.userData.fingerJoints.every(({ joint }) => joint.rotation.x < 0));
    animateAvatar(model, 1, {});
    assert.ok(handR.userData.fingerJoints.every(({ joint }) => joint.rotation.x === 0));
  }
});

test('kneel, crawl, climb, swim and jump use distinct coordinated poses and reset', () => {
  const model = buildAvatar({});
  const part = name => model.getObjectByName(name);
  animateAvatar(model, 1, { activity: 'kneel', calm: true });
  assert.ok(part('body').position.y < -0.4);
  assert.ok(part('kneeL').rotation.x > 1.5);
  animateAvatar(model, Math.PI / 16, { activity: 'crawl', moving: true });
  assert.equal(part('body').rotation.x, Math.PI / 2);
  assert.notEqual(part('armL').rotation.x, part('armR').rotation.x);
  assert.ok(part('elbowL').rotation.x < -1);
  animateAvatar(model, Math.PI / 16, { activity: 'climb', moving: true });
  assert.equal(part('body').rotation.x, 0);
  assert.notEqual(part('armL').rotation.x, part('armR').rotation.x);
  assert.ok(part('kneeL').rotation.x > 0);
  animateAvatar(model, Math.PI / 16, { activity: 'swim', moving: true });
  assert.equal(part('body').rotation.x, Math.PI / 2);
  assert.notEqual(part('armL').rotation.x, part('armR').rotation.x);
  animateAvatar(model, 1, { jumping: true });
  assert.ok(part('kneeL').rotation.x > 0 && part('armL').rotation.x < -1);
  animateAvatar(model, 1, {});
  assert.equal(part('body').rotation.x, 0);
  assert.equal(part('kneeL').rotation.x, 0);
});

test('long-hair torso collision follows the bending waist', () => {
  const model = buildAvatar({ hairStyle: 'long' });
  for (let i = 0; i < 180; i++) animateAvatar(model, i / 60, { emote: 'bow', et: 1.25, hair: { dt: 1 / 60 } });
  const hair = model.getObjectByName('body').userData.hair;
  assert.ok(model.getObjectByName('waist').rotation.x > 0.8);
  for (const lock of hair.locks) for (const particle of lock.points.slice(1)) {
    const p = hair.torso.worldToLocal(particle.pos.clone());
    assert.ok(Math.hypot(p.x / 0.24, (p.y - 1.15) / 0.47, p.z / 0.24) >= 0.999);
  }
});

test('long-hair collision follows a reshaped skull and jaw', () => {
  const model = buildAvatar({ skullShape: 'wide', chinShape: 'square', chinSize: 1.3, hairStyle: 'long' });
  for (let i = 0; i < 180; i++) animateAvatar(model, i / 60, { hair: { dt: 1 / 60, windX: 2 } });
  const hair = model.getObjectByName('body').userData.hair;
  for (const lock of hair.locks) for (const particle of lock.points.slice(1)) {
    const p = hair.head.worldToLocal(particle.pos.clone()).sub(new THREE.Vector3(0, 1.7, 0));
    assert.ok(Math.hypot(p.x / hair.headRadii.x, p.y / hair.headRadii.y, p.z / hair.headRadii.z) >= 0.999);
  }
});

test('long hair responds to wind and avatar movement', () => {
  const still = buildAvatar({ hairStyle: 'long' });
  const windy = buildAvatar({ hairStyle: 'long' });
  const state = model => model.getObjectByName('body').userData.hair;
  for (let i = 0; i < 180; i++) {
    animateAvatar(still, i / 60, { hair: { dt: 1 / 60 } });
    animateAvatar(windy, i / 60, { hair: { dt: 1 / 60, windX: 3 } });
  }
  const tip = model => state(model).locks[3].points[3].pos;
  assert.ok(tip(windy).x > tip(still).x + 0.1);
  still.position.x += 0.3;
  animateAvatar(still, 3, { hair: { dt: 1 / 60 } });
  assert.ok(tip(still).x < still.position.x);
  assert.ok(windy.getObjectByName('hairLock'));
});

test('wet hair gradually darkens and dries while retaining its chosen colour', () => {
  const model = buildAvatar({ hairStyle: 'short', hair: '#bd7432' });
  const hair = model.getObjectByName('body').userData.hair;
  const original = hair.material.color.clone();
  for (let i = 0; i < 100; i++) animateAvatar(model, i * 0.1, { hair: { dt: 0.1, rain: true } });
  assert.ok(hair.wetness > 0.9);
  assert.ok(hair.material.color.r < original.r);
  assert.ok(hair.material.roughness < 0.9);
  for (let i = 0; i < 1200; i++) animateAvatar(model, 10 + i * 0.1, { hair: { dt: 0.1 } });
  assert.ok(hair.wetness < 0.01);
  assert.ok(Math.abs(hair.material.color.r - original.r) < 0.002);
});

test('hair particles stay outside the body and obstacle footprints', () => {
  const model = buildAvatar({ hairStyle: 'ponytail' });
  const wall = { x: 0.22, z: -0.25, r: 0.12 };
  for (let i = 0; i < 180; i++) animateAvatar(model, i / 60, { hair: { dt: 1 / 60, windX: 3, obstacles: [wall] } });
  const hair = model.getObjectByName('body').userData.hair;
  hair.body.updateWorldMatrix(true, false);
  for (const lock of hair.locks) for (const particle of lock.points.slice(1)) {
    const p = particle.pos.clone();
    assert.ok(Math.hypot(p.x - wall.x, p.z - wall.z) >= wall.r + 0.0249);
    hair.body.worldToLocal(p);
    const distance = Math.hypot(p.x / 0.24, (p.y - 1.15) / 0.47, p.z / 0.24);
    assert.ok(distance >= 0.999);
  }
});

test('hair remains outside the head and above the ground after teleporting', () => {
  const model = buildAvatar({ hairStyle: 'long' });
  const environment = { dt: 1 / 60, groundHeight: () => 1.3 };
  for (let i = 0; i < 60; i++) animateAvatar(model, i / 60, { hair: environment });
  model.position.set(10, 0, 0);
  animateAvatar(model, 1, { hair: environment });
  const hair = model.getObjectByName('body').userData.hair;
  hair.head.updateWorldMatrix(true, false);
  for (const lock of hair.locks) for (const particle of lock.points.slice(1)) {
    assert.ok(particle.pos.y >= 1.325);
    const p = hair.head.worldToLocal(particle.pos.clone());
    assert.ok(Math.hypot(p.x, p.y - 1.7, p.z) >= 0.2699);
    assert.ok(particle.pos.x > 9);
  }
});
