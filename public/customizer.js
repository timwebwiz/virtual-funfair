import * as THREE from 'three';
import { buildAvatar, animateAvatar, OPTIONS, HEIGHT_RANGE, BUILD_RANGE, PROPORTION_RANGE, FACE_SIZE_RANGE, WALK_STYLES, IDLE_GESTURES, MOODS, CULTURES, INTERESTS, TRAIT_RANGE, LANGS, FORMAL, SPACES } from './avatar.js';
import { buildAnatomy } from './anatomy.js';
import { createEyeReflections } from './eye-reflections.js';
import { IDLE_EMOTE } from './playerstate.js';

const COLORS = [['skin', 'Skin'], ['hair', 'Hair'], ['eyes', 'Eye colour'], ['shirt', 'Top'], ['pants', 'Bottoms'], ['shoes', 'Shoes'], ['accent', 'Hat / bag colour']];
const SELECTS = [['hairStyle', 'Hair style'], ['beardStyle', 'Beard style'], ['beardLength', 'Beard length'], ['mustacheStyle', 'Mustache style'], ['mustacheLength', 'Mustache length'], ['sideburnStyle', 'Sideburn style'], ['sideburnLength', 'Sideburn length'], ['skullShape', 'Skull shape'], ['chinShape', 'Chin shape'], ['earShape', 'Ear shape'], ['nose', 'Nose shape'], ['faceFeature', 'Facial detail'], ['shirtStyle', 'Top style'], ['pantsStyle', 'Bottoms'], ['hat', 'Hat'], ['glasses', 'Glasses']];
const PROPORTIONS = [['headSize', 'Skull size'], ['shoulders', 'Shoulder width'], ['hips', 'Hip width']];
const FACE_SIZES = [['chinSize', 'Chin size'], ['eyeSize', 'Eye size'], ['noseSize', 'Nose size'], ['earSize', 'Ear size']];
const TRAITS = [['strength', 'Strength'], ['agility', 'Agility'], ['endurance', 'Endurance']];
const PERSONAL = [['walkStyle', 'Walking style', WALK_STYLES], ['idleGesture', 'Idle gesture', IDLE_GESTURES], ['mood', 'Mood', MOODS], ['culture', 'Greeting style', CULTURES], ['lang', 'NPC greets me in', Object.keys(LANGS)], ['formal', 'Formality', FORMAL], ['space', 'Personal space', SPACES], ['interest', 'Interest', INTERESTS]];
const cap = s => (s[0].toUpperCase() + s.slice(1)).replace(/([A-Z])/g, ' $1').trim();

export function initCustomizer({ root, get, set, getModelDetails = () => null }) {
  const f = root.querySelector('#fields'), canvas = root.querySelector('#preview');
  const inputs = {};
  const row = (label, el) => { const d = document.createElement('label'); d.className = 'row'; d.append(label, el); f.append(d); return el; };

  const view = row('Preview', document.createElement('select'));
  for (const [value, label] of [['appearance', 'Appearance'], ['face', 'Face close-up'], ['skeleton', 'Skeleton'], ['muscles', 'Muscles'], ['organs', 'Organs']]) view.add(new Option(label, value));
  const motion = row('Preview motion', document.createElement('select'));
  for (const [value, label] of [['still', 'Still'], ['walk', 'Walk'], ['greeting', 'Greeting'], ['idle', 'Idle gesture']]) motion.add(new Option(label, value));
  for (const [value, label] of [['run', 'Run'], ['jump', 'Jump'], ['kneel', 'Kneel'], ['crawl', 'Crawl'], ['climb', 'Climb'], ['swim', 'Swim'], ['wave', 'Wave'], ['nod', 'Nod'], ['shakeHead', 'Shake head'], ['shrug', 'Shrug'], ['point', 'Point'], ['fist', 'Fist'], ['beckon', 'Beckon'], ['clap', 'Clap'], ['gaze', 'Eye gaze']]) motion.add(new Option(label, value));
  const weather = row('Preview weather', document.createElement('select'));
  for (const [value, label] of [['dry', 'Dry'], ['wind', 'Wind'], ['rain', 'Rain']]) weather.add(new Option(label, value));
  const note = document.createElement('p');
  note.style.fontSize = '12px';
  note.textContent = 'Anatomy views are simplified generic illustrations, not your anatomy or medical models.';
  f.append(note);

  let unit = localStorage.getItem('vf-unit') === 'in' ? 'in' : 'cm';
  const toDisp = cm => unit === 'in' ? Math.round(cm / 2.54 * 10) / 10 : Math.round(cm);
  const toCm = v => unit === 'in' ? v * 2.54 : v;
  const u = row('Height unit', document.createElement('select'));
  u.add(new Option('Centimeters (cm)', 'cm')); u.add(new Option('Inches (in)', 'in')); u.value = unit;
  const h = row('Height', Object.assign(document.createElement('input'), { type: 'number', step: unit === 'in' ? 0.5 : 1 }));
  const setRange = () => { h.min = toDisp(HEIGHT_RANGE[0]); h.max = toDisp(HEIGHT_RANGE[1]); h.step = unit === 'in' ? 0.5 : 1; };
  setRange();
  u.addEventListener('change', e => {
    e.stopPropagation();
    const cm = Math.min(HEIGHT_RANGE[1], Math.max(HEIGHT_RANGE[0], toCm(+h.value) || get().height));
    unit = u.value; localStorage.setItem('vf-unit', unit); setRange(); h.value = toDisp(cm);
  });
  const b = row('Build (slim → broad)', Object.assign(document.createElement('input'), { type: 'range', min: BUILD_RANGE[0], max: BUILD_RANGE[1], step: 0.01 }));
  inputs.height = h; inputs.build = b;
  for (const [k, l] of PROPORTIONS) inputs[k] = row(l, Object.assign(document.createElement('input'), { type: 'range', min: PROPORTION_RANGE[0], max: PROPORTION_RANGE[1], step: 0.01 }));
  for (const [k, l] of FACE_SIZES) inputs[k] = row(l, Object.assign(document.createElement('input'), { type: 'range', min: FACE_SIZE_RANGE[0], max: FACE_SIZE_RANGE[1], step: 0.01 }));
  inputs.eyelidOpenness = row('Eyelids (closed → open)', Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 1, step: 0.05 }));
  for (const [k, l] of COLORS) inputs[k] = row(l, Object.assign(document.createElement('input'), { type: 'color' }));
  for (const [k, l] of SELECTS) {
    const s = document.createElement('select');
    OPTIONS[k].forEach(o => s.add(new Option(cap(o), o)));
    inputs[k] = row(l, s);
  }
  for (const [k, l] of TRAITS) inputs[k] = row(l, Object.assign(document.createElement('input'), { type: 'range', min: TRAIT_RANGE[0], max: TRAIT_RANGE[1], step: 1 }));
  for (const [k, l, opts] of PERSONAL) { const s2 = document.createElement('select'); opts.forEach(o => s2.add(new Option(LANGS[o] || cap(o), o))); inputs[k] = row(l, s2); }
  inputs.backpack = row('Backpack', Object.assign(document.createElement('input'), { type: 'checkbox' }));
  inputs.usePhoto = row('Use photo face', Object.assign(document.createElement('input'), { type: 'checkbox' }));

  const read = () => {
    const a = { ...get() };
    a.height = Math.min(HEIGHT_RANGE[1], Math.max(HEIGHT_RANGE[0], toCm(+h.value) || 175));
    a.build = +b.value;
    for (const [k] of PROPORTIONS) a[k] = +inputs[k].value;
    for (const [k] of FACE_SIZES) a[k] = +inputs[k].value;
    a.eyelidOpenness = +inputs.eyelidOpenness.value;
    for (const [k] of COLORS) a[k] = inputs[k].value;
    for (const [k] of SELECTS) a[k] = inputs[k].value;
    a.backpack = inputs.backpack.checked;
    a.usePhoto = inputs.usePhoto.checked;
    for (const [k] of TRAITS) a[k] = +inputs[k].value;
    for (const [k] of PERSONAL) a[k] = inputs[k].value;
    return a;
  };
  const write = () => {
    const a = get();
    h.value = toDisp(a.height); b.value = a.build;
    for (const [k] of PROPORTIONS) inputs[k].value = a[k];
    for (const [k] of FACE_SIZES) inputs[k].value = a[k];
    inputs.eyelidOpenness.value = a.eyelidOpenness ?? 1;
    for (const [k] of COLORS) inputs[k].value = a[k];
    for (const [k] of SELECTS) inputs[k].value = a[k];
    inputs.backpack.checked = !!a.backpack;
    inputs.usePhoto.checked = a.usePhoto !== false;
    inputs.usePhoto.disabled = !a.face;
    for (const [k] of TRAITS) inputs[k].value = a[k];
    for (const [k] of PERSONAL) inputs[k].value = a[k];
  };

  // live 3-D preview with a person-height reference grid
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setSize(220, 300, false);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 220 / 300, 0.1, 50);
  const eyeReflections = createEyeReflections(renderer, scene);
  cam.position.set(0, 1.3, 6); cam.lookAt(0, 1.05, 0);
  scene.add(new THREE.HemisphereLight('#fff', '#667', 1.2));
  const sun = new THREE.DirectionalLight('#fff', 2); sun.position.set(2, 4, 4); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const ref = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.75, 0.03), new THREE.MeshBasicMaterial({ color: '#ffd23f' })); // 175 cm marker
  ref.position.set(-0.9, 0.875, 0); scene.add(ref);
  let model = null;
  const rebuild = () => {
    if (model) {
      scene.remove(model);
      model.traverse(o => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      });
    }
    model = ['appearance', 'face'].includes(view.value) ? buildAvatar(get(), eyeReflections.texture, getModelDetails()) : buildAnatomy(view.value, get());
    scene.add(model);
  };
  let raf = 0, open = false, lastEyeReflection = -Infinity;
  const loop = t => {
    if (!open) return;
    if (model) {
      model.rotation.y = view.value === 'face' || ['wave', 'nod', 'shakeHead', 'shrug', 'point', 'fist', 'beckon', 'clap', 'gaze'].includes(motion.value) ? 0 : t / 1500;
      if (['appearance', 'face'].includes(view.value)) {
        const a = get(), emote = motion.value === 'greeting' ? a.culture : motion.value === 'idle' ? (a.idleGesture === 'auto' ? IDLE_EMOTE[a.interest] : a.idleGesture) : ['wave', 'nod', 'shakeHead', 'shrug', 'point', 'fist', 'beckon', 'clap'].includes(motion.value) ? motion.value : null;
        const activity = ['kneel', 'crawl', 'climb', 'swim'].includes(motion.value) ? motion.value : '';
        animateAvatar(model, t / 1000, { moving: ['walk', 'run', 'crawl', 'climb', 'swim'].includes(motion.value), sprint: motion.value === 'run', jumping: motion.value === 'jump', activity, mood: a.mood, emote: emote === 'none' ? null : emote, look: motion.value === 'gaze' ? Math.sin(t / 1200) : 0, et: (t / 1000) % 2.5, calm: window.matchMedia('(prefers-reduced-motion: reduce)').matches, hair: { rain: weather.value === 'rain', windX: weather.value === 'dry' ? 0 : 3 } });
      }
    }
    if (view.value === 'face' && model) {
      const body = model.getObjectByName('body'), head = model.getObjectByName('headPivot');
      head.updateWorldMatrix(true, false);
      const center = head.localToWorld(new THREE.Vector3(0, 0.2 * head.children[0].scale.y, 0));
      cam.position.set(0, center.y, 2.2 * body.scale.x * head.children[0].scale.x); cam.lookAt(0, center.y, 0);
    } else if (model && ['crawl', 'swim'].includes(motion.value) && view.value === 'appearance') {
      model.updateWorldMatrix(true, false);
      const heightScale = model.getObjectByName('body').scale.y;
      const center = model.localToWorld(new THREE.Vector3(0, 0, 0.85 * heightScale));
      cam.position.set(center.x, 1.3, center.z + 7.5 * Math.max(1, heightScale)); cam.lookAt(center.x, 0.65, center.z);
    } else { cam.position.set(0, 1.3, 6); cam.lookAt(0, 1.05, 0); }
    if (model && ['appearance', 'face'].includes(view.value) && t - lastEyeReflection >= 3000) { eyeReflections.update(model); lastEyeReflection = t; }
    renderer.render(scene, cam); raf = requestAnimationFrame(loop);
  };

  const onInput = e => { if (e.target !== view && e.target !== motion && e.target !== weather) set(read()); rebuild(); };
  f.addEventListener('input', onInput); f.addEventListener('change', onInput);
  root.querySelector('#randomize').onclick = () => {
    const r = a => a[Math.floor(Math.random() * a.length)], col = () => '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');
    const a = { ...get(), hair: col(), shirt: col(), pants: col(), shoes: col(), accent: col(), skin: r(['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac']) };
    for (const [k] of SELECTS) a[k] = r(OPTIONS[k]);
    if (a.faceFeature === 'beard' && a.beardStyle !== 'none') a.faceFeature = 'none';
    a.backpack = Math.random() < 0.3; set(a); write(); rebuild();
  };
  return {
    show() { write(); rebuild(); open = true; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); },
    hide() { open = false; },
    refresh() { write(); rebuild(); }
  };
}
