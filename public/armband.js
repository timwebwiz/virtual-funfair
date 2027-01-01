import { FACILITIES, RIDES } from './activities.js';
import { LEVELS } from './playerstate.js';
import { initAccount } from './account.js';

export const PLACES = [
  ...Object.entries(RIDES).map(([id, ride]) => ({ id, ...ride })),
  ...FACILITIES
];
export const HUNT = ['wheel', 'carousel', 'game'];
const ITEMS = { snack: { label: 'Pretend snack', cost: 3 }, drink: { label: 'Pretend drink', cost: 2 } };
const MOODS = ['neutral', 'happy', 'excited', 'surprised', 'sad', 'angry', 'tired', 'nervous'];
const place = id => PLACES.find(p => p.id === id);
const CATEGORIES = ['itinerary', 'feedback', 'park', 'wellness'];
const PRIORITIES = ['low', 'normal', 'high'];
const PROFILE_BACKGROUNDS = ['fireworks', 'sunset', 'garden', 'starlight'];
const WELLNESS_DEFAULTS = { steps: 5000, calories: 200, activeMinutes: 30 };
const WELLNESS_LIMITS = { steps: [100, 100000], calories: [10, 5000], activeMinutes: [1, 1440] };
const minutes = time => {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
};
const clock = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
const cleanActivity = item => {
  if (!item || typeof item !== 'object') return null;
  const title = typeof item.title === 'string' ? item.title.trim().slice(0, 60) : '';
  const start = typeof item.start === 'string' ? minutes(item.start) : null;
  const duration = Number(item.duration);
  if (!title || start === null || !Number.isInteger(duration) || duration < 1 || start + duration > 1440) return null;
  return { id: String(item.id).slice(0, 40), title, start: item.start, duration, shared: item.shared === true,
    feedback: Array.isArray(item.feedback) ? item.feedback.filter(f => f && typeof f.member === 'string' && typeof f.text === 'string').map(f => ({ member: f.member.slice(0, 20), text: f.text.slice(0, 120) })).slice(0, 30) : [] };
};
const count = n => Number.isSafeInteger(n) && n >= 0 ? Math.min(n, 1000000) : 0;
const dayKey = now => new Date(now).toISOString().slice(0, 10);
const wellnessValue = (value, key) => {
  const [min, max] = WELLNESS_LIMITS[key];
  return Number.isInteger(value) && value >= min && value <= max ? value : WELLNESS_DEFAULTS[key];
};

export class ArmbandState {
  constructor(saved = {}) {
    saved = saved && typeof saved === 'object' ? saved : {};
    this.balance = Number.isInteger(saved.balance) && saved.balance >= 0 && saved.balance <= 20 ? saved.balance : 20;
    this.favorite = place(saved.favorite) ? saved.favorite : 'wheel';
    this.avatarMood = MOODS.includes(saved.avatarMood) ? saved.avatarMood : 'happy';
    this.stamps = Array.isArray(saved.stamps) ? [...new Set(saved.stamps.filter(id => HUNT.includes(id)))] : [];
    this.history = Array.isArray(saved.history) ? saved.history.filter(x => typeof x === 'string').slice(0, 10) : [];
    this.group = Array.isArray(saved.group) ? [...new Set(saved.group.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 20)))].slice(0, 8) : [];
    this.note = typeof saved.note === 'string' ? saved.note.slice(0, 80) : '';
    this.itinerary = Array.isArray(saved.itinerary) ? saved.itinerary.map(cleanActivity).filter(x => x && x.id && x.id !== 'undefined').slice(0, 50) : [];
    const prefs = saved.notificationPrefs || {};
    this.notificationPrefs = {
      categories: Object.fromEntries(CATEGORIES.map(c => [c, prefs.categories?.[c] !== false])),
      priority: PRIORITIES.includes(prefs.priority) ? prefs.priority : 'low',
      destination: ['armband', 'mobile-app'].includes(prefs.destination) ? prefs.destination : 'armband',
      muted: prefs.muted === true,
      snoozeUntil: Number.isFinite(prefs.snoozeUntil) ? prefs.snoozeUntil : 0,
      limit: Number.isInteger(prefs.limit) && prefs.limit >= 1 && prefs.limit <= 20 ? prefs.limit : 5,
      context: prefs.context === 'quiet' ? 'quiet' : 'normal'
    };
    const stats = saved.notificationStats || {};
    this.notificationStats = Object.fromEntries(['standard', 'A', 'B'].map(v => [v, { delivered: count(stats[v]?.delivered), opened: count(stats[v]?.opened), suppressed: count(stats[v]?.suppressed) }]));
    this.notificationDay = typeof saved.notificationDay === 'string' ? saved.notificationDay : '';
    this.notificationCount = count(saved.notificationCount);
    this.experiment = saved.experiment === true;
    this.notificationSequence = count(saved.notificationSequence);
    this.inbox = Array.isArray(saved.inbox) ? saved.inbox.filter(n => n && ['standard', 'A', 'B'].includes(n.variant) && typeof n.text === 'string' && ['armband', 'mobile-app'].includes(n.destination)).slice(0, 20).map(n => ({ variant: n.variant, text: n.text.slice(0, 160), destination: n.destination, opened: n.opened === true })) : [];
    const wellness = saved.wellness && typeof saved.wellness === 'object' ? saved.wellness : {};
    const today = dayKey(Date.now()), sameDay = wellness.day === today;
    this.wellness = {
      enabled: wellness.enabled === true,
      day: today,
      steps: sameDay ? count(wellness.steps) : 0,
      activeSeconds: sameDay && Number.isFinite(wellness.activeSeconds) && wellness.activeSeconds >= 0 ? Math.min(86400, wellness.activeSeconds) : 0,
      stepRemainder: sameDay && Number.isFinite(wellness.stepRemainder) ? Math.max(0, Math.min(0.999, wellness.stepRemainder)) : 0,
      goals: Object.fromEntries(Object.keys(WELLNESS_DEFAULTS).map(key => [key, wellnessValue(wellness.goals?.[key], key)])),
      completedGoals: sameDay && Array.isArray(wellness.completedGoals) ? [...new Set(wellness.completedGoals.filter(key => Object.hasOwn(WELLNESS_DEFAULTS, key)))] : []
    };
  }
  record(text) { this.history.unshift(text); this.history.length = Math.min(this.history.length, 10); }
  buy(id) {
    const item = Object.hasOwn(ITEMS, id) && ITEMS[id];
    if (!item) return 'Unknown item.';
    if (this.balance < item.cost) return 'Not enough demo credits.';
    this.balance -= item.cost;
    this.record(`${item.label} purchased (${item.cost} demo credits)`);
    return `${item.label} purchased with demo credits.`;
  }
  visit(position) {
    let changed = false;
    for (const id of HUNT) {
      const p = place(id);
      if (!this.stamps.includes(id) && Math.hypot(position.x - p.x, position.z - p.z) <= 3) {
        this.stamps.push(id); this.record(`Hunt stamp: ${p.label}`); changed = true;
      }
    }
    return changed;
  }
  addMember(name) {
    name = String(name).trim().slice(0, 20);
    if (!name || this.group.includes(name) || this.group.length >= 8) return false;
    this.group.push(name); return true;
  }
  saveActivity(input, id) {
    const existing = this.itinerary.find(item => item.id === id);
    if (id && !existing) return false;
    if (!existing && this.itinerary.length >= 50) return false;
    const item = cleanActivity({ ...input, id: existing?.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`, shared: existing?.shared, feedback: existing?.feedback });
    if (!item) return false;
    if (existing) Object.assign(existing, item);
    else this.itinerary.push(item);
    return true;
  }
  moveActivity(id, direction) {
    const index = this.itinerary.findIndex(item => item.id === id), target = index + direction;
    if (index < 0 || ![-1, 1].includes(direction) || target < 0 || target >= this.itinerary.length) return false;
    [this.itinerary[index], this.itinerary[target]] = [this.itinerary[target], this.itinerary[index]];
    return true;
  }
  conflicts(id, sharedOnly = false) {
    const item = this.itinerary.find(x => x.id === id);
    if (!item) return [];
    const start = minutes(item.start);
    return this.itinerary.filter(x => x !== item && (!sharedOnly || x.shared) && start < minutes(x.start) + x.duration && minutes(x.start) < start + item.duration);
  }
  alternatives(id, sharedOnly = false) {
    const item = this.itinerary.find(x => x.id === id);
    if (!item) return [];
    const original = minutes(item.start);
    return Array.from({ length: 96 }, (_, i) => i * 15)
      .filter(start => start !== original && start + item.duration <= 1440 && this.itinerary.every(x => x === item || (sharedOnly && !x.shared) || start >= minutes(x.start) + x.duration || minutes(x.start) >= start + item.duration))
      .sort((a, b) => Math.abs(a - original) - Math.abs(b - original) || a - b).slice(0, 3).map(clock);
  }
  feedback(id, member, message) {
    const item = this.itinerary.find(x => x.id === id && x.shared);
    const text = String(message).trim().slice(0, 120);
    if (!item || !this.group.includes(member) || !text || item.feedback.length >= 30) return false;
    item.feedback.push({ member, text }); return true;
  }
  notify(category, priority, message, now = Date.now()) {
    if (!CATEGORIES.includes(category) || !PRIORITIES.includes(priority)) return false;
    const prefs = this.notificationPrefs, day = new Date(now).toISOString().slice(0, 10);
    if (this.notificationDay !== day) { this.notificationDay = day; this.notificationCount = 0; }
    const variant = this.experiment ? (this.notificationSequence++ % 2 ? 'B' : 'A') : 'standard';
    const stats = this.notificationStats[variant];
    if (!prefs.categories[category] || PRIORITIES.indexOf(priority) < PRIORITIES.indexOf(prefs.priority) || prefs.muted || now < prefs.snoozeUntil || this.notificationCount >= prefs.limit || (prefs.context === 'quiet' && priority !== 'high')) {
      stats.suppressed++; return false;
    }
    this.notificationCount++; stats.delivered++;
    this.inbox.unshift({ variant, destination: prefs.destination, text: `${variant === 'B' ? 'Heads up: ' : ''}${String(message).slice(0, 140)}`, opened: false });
    this.inbox.length = Math.min(this.inbox.length, 20);
    return true;
  }
  openNotification(index) {
    const item = this.inbox[index];
    if (!item || item.opened) return false;
    item.opened = true; this.notificationStats[item.variant].opened++; return true;
  }
  setWellnessEnabled(enabled) {
    this.wellness.enabled = enabled === true;
  }
  setWellnessGoal(metric, value) {
    if (!Object.hasOwn(WELLNESS_DEFAULTS, metric) || !Number.isInteger(value)) return false;
    const [min, max] = WELLNESS_LIMITS[metric];
    if (value < min || value > max) return false;
    this.wellness.goals[metric] = value;
    const current = metric === 'steps' ? this.wellness.steps
      : metric === 'calories' ? Math.round(this.wellness.steps * 0.04)
        : Math.floor(this.wellness.activeSeconds / 60);
    this.wellness.completedGoals = this.wellness.completedGoals.filter(key => key !== metric);
    if (current >= value) this.wellness.completedGoals.push(metric);
    return true;
  }
  recordWellnessMovement(distance, elapsedSeconds, now = Date.now()) {
    if (!this.wellness.enabled || !Number.isFinite(distance) || !Number.isFinite(elapsedSeconds)
      || !Number.isFinite(now) || distance < 0 || elapsedSeconds <= 0 || elapsedSeconds > 10 || distance > elapsedSeconds * 15 + 1) return null;
    const today = dayKey(now);
    if (this.wellness.day !== today) {
      this.wellness.day = today; this.wellness.steps = 0; this.wellness.activeSeconds = 0;
      this.wellness.stepRemainder = 0; this.wellness.completedGoals = [];
    }
    const previous = {
      steps: this.wellness.steps,
      calories: Math.round(this.wellness.steps * 0.04),
      activeMinutes: Math.floor(this.wellness.activeSeconds / 60)
    };
    const exactSteps = this.wellness.stepRemainder + distance / 0.75;
    const addedSteps = Math.floor(exactSteps);
    this.wellness.stepRemainder = exactSteps - addedSteps;
    this.wellness.steps = Math.min(1000000, this.wellness.steps + addedSteps);
    if (distance / elapsedSeconds >= 0.8) this.wellness.activeSeconds = Math.min(86400, this.wellness.activeSeconds + elapsedSeconds);
    const current = {
      steps: this.wellness.steps,
      calories: Math.round(this.wellness.steps * 0.04),
      activeMinutes: Math.floor(this.wellness.activeSeconds / 60)
    };
    const completed = [];
    for (const metric of Object.keys(WELLNESS_DEFAULTS)) {
      if (previous[metric] < this.wellness.goals[metric] && current[metric] >= this.wellness.goals[metric]
        && !this.wellness.completedGoals.includes(metric)) {
        this.wellness.completedGoals.push(metric); completed.push(metric);
      }
    }
    return completed;
  }
}

export function demoPulseFor(speed) {
  return speed >= 3.5 ? 132 : speed >= 1.5 ? 112 : speed >= 0.3 ? 92 : 72;
}

export function wellnessRecommendation({ water, rest, activeMinutes }) {
  if (water < 40) return "Your avatar's water meter is low. Consider a virtual drink break.";
  if (rest < 30) return "Your avatar's rest meter is low. Consider sitting or resting in-game.";
  if (activeMinutes >= 30) return 'Your avatar has been active for a while. A virtual rest break is available.';
  return 'Keep enjoying the park at a pace that feels right for your avatar.';
}

export function recommendation({ needs, interest, faults, favorite }) {
  if (needs.water < 40) return 'Thirsty? Visit Drinks.';
  if (needs.food < 40) return 'Hungry? Visit Food.';
  if (needs.rest < 30) return 'Low on rest? Use Activities to sit or sleep.';
  if (interest === 'games') return 'Try the Target game or Ball game.';
  if (interest === 'food') return 'Visit the Food facility.';
  if (interest === 'relaxing') return 'Try resting or exploring the plaza.';
  const keys = Object.keys(RIDES), favoriteIndex = keys.indexOf(favorite);
  if (favorite && (favoriteIndex < 0 || !faults[favoriteIndex])) return `Your favorite: ${place(favorite)?.label || 'park plaza'}.`;
  const open = keys.find((key, index) => !faults[index]);
  return open ? `Try the open ${RIDES[open].label}.` : 'All rides are closed; try a plaza game.';
}

export function initArmband({ getState, support, emergency, chat, onOpen, setMood, emote, action, activity, travelArea, customize, onAccountChange, createShop }) {
  const $ = id => document.getElementById(id);
  let saved;
  try { saved = JSON.parse(localStorage.getItem('vf-armband') || '{}'); } catch { saved = {}; }
  const state = new ArmbandState(saved);
  state.avatarMood = getState().mood || state.avatarMood;
  $('wellnessGoalSteps').value = state.wellness.goals.steps;
  $('wellnessGoalCalories').value = state.wellness.goals.calories;
  $('wellnessGoalActive').value = state.wellness.goals.activeMinutes;
  const anonymousSave = () => { try { localStorage.setItem('vf-armband', JSON.stringify(state)); } catch {} };
  let account;
  const save = () => account ? account.save() : anonymousSave();
  const text = (id, value) => { $(id).textContent = value; };
  const panel = $('armband');
  let theme = 'dark', profileBackground = 'fireworks';
  try {
    if (['dark', 'light'].includes(localStorage.getItem('vf-theme'))) theme = localStorage.getItem('vf-theme');
    if (PROFILE_BACKGROUNDS.includes(localStorage.getItem('vf-profile-background'))) profileBackground = localStorage.getItem('vf-profile-background');
  } catch {}
  const applyTheme = () => {
    document.documentElement.dataset.theme = theme;
    $('themeToggle').textContent = `Use ${theme === 'dark' ? 'light' : 'dark'} mode`;
    $('themeToggle').setAttribute('aria-pressed', String(theme === 'light'));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'light' ? '#fffaf0' : '#171316';
  };
  $('profileBackground').value = profileBackground;
  $('profileHome').dataset.profileBackground = profileBackground;
  applyTheme();
  $('profileBackground').onchange = event => {
    profileBackground = PROFILE_BACKGROUNDS.includes(event.target.value) ? event.target.value : 'fireworks';
    $('profileHome').dataset.profileBackground = profileBackground;
    try { localStorage.setItem('vf-profile-background', profileBackground); } catch {}
  };
  $('themeToggle').onclick = () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    try { localStorage.setItem('vf-theme', theme); } catch {}
  };
  $('profileCustomize').onclick = () => customize?.();
  panel.querySelectorAll('[data-profile-target]').forEach(button => {
    button.onclick = () => document.getElementById(button.dataset.profileTarget)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  let lastPosition = null, lastWellnessAt = performance.now(), demoPulse = 72, lastWellnessAdvice = '', moodSelectionDirty = false;
  for (const p of PLACES) {
    const option = document.createElement('option'); option.value = p.id; option.textContent = p.label;
    $('armbandFavorite').append(option);
  }
  $('armbandFavorite').value = state.favorite;
  $('armbandFavorite').onchange = e => { state.favorite = e.target.value; save(); render(); };
  const drawMap = position => {
    const svg = $('armbandMap'); svg.replaceChildren();
    const dot = (p, color, label) => {
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', Math.max(5, Math.min(195, 100 + p.x * 2)));
      circle.setAttribute('cy', Math.max(5, Math.min(195, 100 + p.z * 2)));
      circle.setAttribute('r', 4); circle.setAttribute('fill', color);
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title'); title.textContent = label;
      circle.append(title); svg.append(circle);
    };
    PLACES.forEach(p => dot(p, p.id === state.favorite ? '#ffd23f' : '#9bcfff', p.label));
    dot(position, '#ff7eb3', 'Your avatar');
  };
  const renderGroup = () => {
    const group = $('armbandGroup'); group.replaceChildren();
    if (!state.group.length) group.textContent = 'No local group members.';
    state.group.forEach(member => {
      const row = document.createElement('div'), label = document.createElement('span'), remove = document.createElement('button');
      label.textContent = member; remove.textContent = 'Remove'; remove.setAttribute('aria-label', `Remove ${member}`);
      remove.onclick = () => { state.group = state.group.filter(name => name !== member); save(); renderGroup(); renderPlans(); };
      row.append(label, remove); group.append(row);
    });
  };
  let editing = null;
  const resetEditor = () => {
    editing = null; $('planTitle').value = ''; $('planStart').value = ''; $('planDuration').value = '30';
    $('planSave').textContent = 'Add activity'; $('planCancel').hidden = true;
  };
  const makeButton = (label, action) => {
    const button = document.createElement('button'); button.textContent = label; button.onclick = action; return button;
  };
  const notify = (category, priority, message) => {
    const delivered = state.notify(category, priority, message);
    text('notificationStatus', delivered ? 'Simulated notification added to the local inbox.' : 'Simulated notification suppressed by preferences.');
    save(); renderNotifications();
  };
  const renderPlans = () => {
    const viewer = $('planViewer'), previous = viewer.value;
    viewer.replaceChildren(new Option('Organizer', ''));
    state.group.forEach(member => viewer.add(new Option(member, member)));
    viewer.value = state.group.includes(previous) ? previous : '';
    $('planEditor').hidden = !!viewer.value;
    const list = $('planList'); list.replaceChildren();
    const visible = state.itinerary.filter(item => !viewer.value || item.shared);
    if (!visible.length) list.textContent = viewer.value ? 'No activities shared with this local member.' : 'No planned activities.';
    visible.forEach(item => {
      const row = document.createElement('div'); row.className = 'arm-row';
      const heading = document.createElement('strong');
      heading.textContent = `${item.title} · ${item.start} · ${item.duration} min · ${item.shared ? 'Shared locally' : 'Private draft'}`;
      row.append(heading);
      const conflicts = state.conflicts(item.id, !!viewer.value);
      if (conflicts.length) {
        const warning = document.createElement('p'); warning.className = 'notice';
        warning.textContent = `Schedule conflict with ${conflicts.map(x => x.title).join(', ')}.`;
        row.append(warning);
        const alternatives = state.alternatives(item.id, !!viewer.value);
        const suggestion = document.createElement('p');
        suggestion.textContent = alternatives.length ? `Available alternatives: ${alternatives.join(', ')} (same day).` : 'No 15-minute-grid alternative fits this day; shorten or move another activity.';
        row.append(suggestion);
        if (!viewer.value) alternatives.forEach(time => row.append(makeButton(`Move to ${time}`, () => {
          item.start = time; save(); renderPlans();
          if (item.shared) notify('itinerary', 'normal', `Updated shared activity: ${item.title}.`);
        })));
      }
      if (!viewer.value) {
        row.append(makeButton('Edit', () => {
          editing = item.id; $('planTitle').value = item.title; $('planStart').value = item.start; $('planDuration').value = item.duration;
          $('planSave').textContent = 'Save changes'; $('planCancel').hidden = false; $('planTitle').focus();
        }));
        row.append(makeButton('Move up', () => { state.moveActivity(item.id, -1); save(); renderPlans(); }));
        row.append(makeButton('Move down', () => { state.moveActivity(item.id, 1); save(); renderPlans(); }));
        row.append(makeButton(item.shared ? 'Unshare' : 'Share locally', () => {
          item.shared = !item.shared; save(); renderPlans();
          if (item.shared) notify('itinerary', 'normal', `Shared activity: ${item.title}.`);
        }));
        row.append(makeButton('Remove activity', () => {
          state.itinerary = state.itinerary.filter(x => x !== item); if (editing === item.id) resetEditor(); save(); renderPlans();
          if (item.shared) notify('itinerary', 'normal', `Removed shared activity: ${item.title}.`);
        }));
      }
      if (item.feedback.length) {
        const feedback = document.createElement('ul');
        item.feedback.forEach(entry => { const li = document.createElement('li'); li.textContent = `${entry.member}: ${entry.text}`; feedback.append(li); });
        row.append(feedback);
      }
      if (viewer.value) {
        const label = document.createElement('label'), input = document.createElement('input');
        label.textContent = 'Feedback or suggestion '; input.maxLength = 120; label.append(input); row.append(label);
        row.append(makeButton('Add feedback', () => {
          if (!state.feedback(item.id, viewer.value, input.value)) { text('planStatus', 'Enter feedback (maximum 30 comments per activity).'); return; }
          text('planStatus', 'Feedback saved to your armband.'); save(); renderPlans(); notify('feedback', 'normal', `Feedback on ${item.title}.`);
        }));
      }
      list.append(row);
    });
  };
  const renderNotifications = () => {
    const prefs = state.notificationPrefs;
    panel.querySelectorAll('[data-notification-category]').forEach(input => { input.checked = prefs.categories[input.dataset.notificationCategory]; });
    $('notificationPriority').value = prefs.priority; $('notificationDestination').value = prefs.destination;
    $('notificationLimit').value = prefs.limit; $('notificationContext').value = prefs.context;
    $('notificationMute').checked = prefs.muted; $('notificationExperiment').checked = state.experiment;
    text('notificationSnoozeStatus', prefs.snoozeUntil > Date.now() ? `Snoozed until ${new Date(prefs.snoozeUntil).toLocaleString()}.` : 'Not snoozed.');
    text('notificationReport', ['standard', 'A', 'B'].map(v => {
      const s = state.notificationStats[v];
      return `${v === 'standard' ? 'Outside experiment' : `Variant ${v}`}: ${s.delivered} delivered, ${s.opened} opened, ${s.suppressed} suppressed${s.delivered ? ` (${Math.round(s.opened / s.delivered * 100)}% opened)` : ''}`;
    }).join(' · ') + '. Counts are simulated, not real engagement.');
    const inbox = $('notificationInbox'); inbox.replaceChildren();
    if (!state.inbox.length) inbox.textContent = 'No simulated notifications.';
    state.inbox.forEach((item, index) => {
      const row = document.createElement('div'); row.className = 'arm-row';
      const label = document.createElement('span'); label.textContent = `${item.destination === 'armband' ? 'Armband' : 'Mobile app'} · ${item.variant} · ${item.text} · ${item.opened ? 'Opened' : 'Unread'}`;
      row.append(label);
      if (!item.opened) row.append(makeButton('Mark opened', () => { state.openNotification(index); save(); renderNotifications(); }));
      inbox.append(row);
    });
  };
  const renderWellness = s => {
    const wellness = state.wellness;
    const calories = Math.round(wellness.steps * 0.04), activeMinutes = Math.floor(wellness.activeSeconds / 60);
    text('wellnessSummary', wellness.enabled
      ? `${wellness.steps.toLocaleString()} estimated steps · ${calories} illustrative calories · ${activeMinutes} active minutes · demo pulse ${demoPulse} bpm`
      : 'Tracking is off. Enable local demo estimates to begin.');
    text('wellnessAdvice', wellness.enabled
      ? wellnessRecommendation({ water: s.needs.water, rest: s.needs.rest, activeMinutes })
      : 'Tracking is opt-in and uses only your avatar’s in-game movement and needs.');
    for (const metric of Object.keys(WELLNESS_DEFAULTS)) {
      const current = metric === 'steps' ? wellness.steps : metric === 'calories' ? calories : activeMinutes;
      const progress = $('wellnessProgress' + metric);
      progress.value = Math.min(current, wellness.goals[metric]);
      progress.max = wellness.goals[metric];
      text('wellnessValue' + metric, `${current.toLocaleString()} / ${wellness.goals[metric].toLocaleString()}${wellness.completedGoals.includes(metric) ? ' · goal reached!' : ''}`);
    }
    $('wellnessEnabled').checked = wellness.enabled;
  };
  $('wellnessEnabled').onchange = e => {
    state.setWellnessEnabled(e.target.checked); lastWellnessAdvice = ''; save(); renderWellness(getState());
    text('wellnessStatus', e.target.checked ? 'Local demo tracking enabled.' : 'Local demo tracking paused.');
  };
  $('wellnessSaveGoals').onclick = () => {
    const goals = {
      steps: Number($('wellnessGoalSteps').value),
      calories: Number($('wellnessGoalCalories').value),
      activeMinutes: Number($('wellnessGoalActive').value)
    };
    if (!Object.entries(goals).every(([metric, value]) => Number.isInteger(value)
      && value >= WELLNESS_LIMITS[metric][0] && value <= WELLNESS_LIMITS[metric][1])) {
      text('wellnessStatus', 'Choose valid whole-number goals within the displayed limits.'); return;
    }
    Object.entries(goals).forEach(([metric, value]) => state.setWellnessGoal(metric, value));
    save(); renderWellness(getState()); text('wellnessStatus', 'Wellness goals saved to your armband.');
  };
  const updateWellness = s => {
    const now = performance.now(), elapsed = Math.min(10, Math.max(0, (now - lastWellnessAt) / 1000));
    let distance = 0;
    if (lastPosition) distance = Math.hypot(s.position.x - lastPosition.x, s.position.z - lastPosition.z);
    const plausible = elapsed > 0 && distance <= elapsed * 15 + 1;
    demoPulse = demoPulseFor(plausible ? distance / elapsed : 0);
    if (state.wellness.enabled && plausible && distance > 0) {
      const completed = state.recordWellnessMovement(distance, elapsed);
      if (completed !== null) {
        save();
        completed.forEach(metric => notify('wellness', 'normal', `Wellness goal reached: ${metric === 'activeMinutes' ? 'active minutes' : metric}.`));
      }
      const advice = wellnessRecommendation({
        water: s.needs.water, rest: s.needs.rest, activeMinutes: Math.floor(state.wellness.activeSeconds / 60)
      });
      if (advice !== lastWellnessAdvice) {
        lastWellnessAdvice = advice;
        if (advice.includes('meter is low') || advice.includes('active for a while')) notify('wellness', 'normal', advice);
      }
    }
    lastPosition = { x: s.position.x, z: s.position.z };
    lastWellnessAt = now;
  };
  $('planViewer').onchange = () => { resetEditor(); text('planStatus', ''); renderPlans(); };
  $('planCancel').onclick = resetEditor;
  $('planSave').onclick = () => {
    const previous = state.itinerary.find(x => x.id === editing);
    const shared = previous?.shared;
    if (!state.saveActivity({ title: $('planTitle').value, start: $('planStart').value, duration: $('planDuration').value }, editing)) {
      text('planStatus', 'Enter a title, valid start and duration that ends by midnight (maximum 50 activities).'); return;
    }
    const title = $('planTitle').value.trim().slice(0, 60);
    resetEditor(); text('planStatus', 'Activity saved to your armband.'); save(); renderPlans();
    if (shared) notify('itinerary', 'normal', `Updated shared activity: ${title}.`);
  };
  panel.querySelectorAll('[data-notification-category]').forEach(input => input.onchange = () => { state.notificationPrefs.categories[input.dataset.notificationCategory] = input.checked; save(); });
  for (const [id, key] of [['notificationPriority', 'priority'], ['notificationDestination', 'destination'], ['notificationContext', 'context']]) {
    $(id).onchange = e => { state.notificationPrefs[key] = e.target.value; save(); };
  }
  $('notificationLimit').onchange = e => { const value = Number(e.target.value); if (Number.isInteger(value) && value >= 1 && value <= 20) state.notificationPrefs.limit = value; save(); renderNotifications(); };
  $('notificationMute').onchange = e => { state.notificationPrefs.muted = e.target.checked; save(); };
  $('notificationExperiment').onchange = e => { state.experiment = e.target.checked; save(); };
  $('notificationSnooze').onclick = () => { state.notificationPrefs.snoozeUntil = Date.now() + 3600000; save(); renderNotifications(); };
  $('notificationUnsnooze').onclick = () => { state.notificationPrefs.snoozeUntil = 0; save(); renderNotifications(); };
  $('notificationTest').onclick = () => notify($('notificationTestCategory').value, $('notificationTestPriority').value, 'This is a simulated notification.');
  $('notificationReset').onclick = () => {
    state.notificationStats = Object.fromEntries(['standard', 'A', 'B'].map(v => [v, { delivered: 0, opened: 0, suppressed: 0 }]));
    state.inbox = []; state.notificationSequence = 0; save(); renderNotifications(); text('notificationStatus', 'Report and inbox cleared; daily delivery limit remains in effect.');
  };
  const render = () => {
    const s = getState();
    const playerAvatar = s.avatar || {};
    text('profileName', s.name || 'Guest');
    text('profileLevel', `${LEVELS[playerAvatar.level] || 'Novice'} · ${playerAvatar.mood || 'neutral'}`);
    text('profileStatus', `${s.connected ? 'Connected to the park' : 'Park connection unavailable'} · ${s.activity ? s.activity[0].toUpperCase() + s.activity.slice(1) : 'Exploring'}`);
    $('profilePortrait').style.setProperty('--portrait-skin', playerAvatar.skin || '#d49a73');
    $('profilePortrait').style.setProperty('--portrait-shirt', playerAvatar.shirt || '#76233b');
    text('profileXp', `${Math.floor(s.xp)} XP`);
    text('profileAchievement', `${state.stamps.length} / ${HUNT.length}${state.stamps.length === HUNT.length ? ' · Explorer!' : ''}`);
    text('profileRecent', state.history[0] || 'No recent activity');
    if (!moodSelectionDirty) $('armbandMood').value = state.avatarMood;
    text('armbandRides', Object.entries(RIDES).map(([id, p], i) => `${p.label}: ${s.connected ? (s.faults[i] ? 'Closed' : 'Open') : 'Status unavailable'} · wait: not simulated`).join(' | '));
    text('armbandRecommend', `Recommendation: ${recommendation({ ...s, favorite: state.favorite })}`);
    drawMap(s.position);
    text('armbandPlaces', `Pink: you · yellow: favorite · blue: places. Distances in game units: ${PLACES.map(p => `${p.label} ${Math.round(Math.hypot(s.position.x - p.x, s.position.z - p.z))}`).join(' · ')}.`);
    text('armbandBalance', `Balance: ${state.balance} demo credits`);
    text('armbandHunt', HUNT.map(id => `${state.stamps.includes(id) ? '✓' : '○'} ${place(id).label}`).join(' · '));
    text('armbandStats', `${state.stamps.length === HUNT.length ? '🏆 Explorer achievement unlocked!' : `${state.stamps.length}/${HUNT.length} hunt stamps`} · ${Math.floor(s.xp)} XP`);
    text('armbandHistory', state.history.length ? `Recent: ${state.history.join(' · ')}` : 'No activity recorded yet.');
    text('armbandAlerts', s.connected ? `Game weather: ${s.weather}. ${s.faults.some(Boolean) ? 'A ride is closed for simulated repairs.' : 'No ride closure reported.'}` : 'Park connection unavailable; game status may be stale.');
    text('armbandPlayers', `Other players in park: ${s.players.length ? s.players.join(', ') : 'None in this session'}.`);
    text('armbandNotice', state.note ? `Local group note (not sent): ${state.note}` : 'No local group note.');
    renderWellness(s);
  };
  $('armbandMood').onchange = () => { moodSelectionDirty = true; };
  $('armbandMoodApply').onclick = () => {
    const mood = $('armbandMood').value;
    const changed = setMood(mood);
    moodSelectionDirty = false;
    if (changed) { state.avatarMood = mood; state.record(`Mood set to ${mood}`); save(); }
    text('armbandMoodStatus', changed ? `Avatar mood set to ${mood}.` : 'Mood could not be changed.');
    render();
  };
  $('armbandEmoteApply').onclick = () => {
    const selected = $('armbandEmote').value;
    const played = emote(selected);
    if (played) { state.record(`Emote: ${selected}`); save(); }
    text('armbandActionStatus', played ? 'Emote played in the park simulation.' : 'Emote unavailable while your avatar is down or in an activity.');
  };
  $('armbandActivityApply').onclick = () => {
    const selected = $('armbandActivity').value;
    state.record(`Activity: ${selected}`); save();
    $('armband').classList.remove('open'); $('armbandButton').focus();
    activity(selected);
  };
  $('armbandActionApply').onclick = () => {
    const selected = $('armbandAction').value, label = $('armbandAction').selectedOptions[0].textContent;
    const performed = action(selected);
    if (performed) { state.record(`Action: ${label}`); save(); }
    text('armbandActionStatus', performed ? 'Action sent to the park simulation.' : 'Action unavailable while disconnected.');
  };
  renderGroup(); renderPlans(); renderNotifications();
  $('armbandButton').style.display = 'block';
  $('armbandButton').onclick = () => { onOpen(); panel.classList.add('open'); render(); shop?.render(); $('armbandClose').focus(); };
  $('armbandClose').onclick = () => { panel.classList.remove('open'); $('armbandButton').focus(); };
  panel.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') $('armbandClose').click(); });
  panel.querySelectorAll('[data-buy]').forEach(button => button.onclick = () => { text('armbandPurchase', state.buy(button.dataset.buy)); save(); render(); });
  $('armbandAdd').onclick = () => {
    const input = $('armbandMember');
    const added = state.addMember(input.value);
    input.value = ''; save(); renderGroup(); renderPlans(); render();
    text('armbandNotice', added ? 'Member added locally.' : 'Enter a new name (maximum 8 members).');
  };
  $('armbandNotify').onclick = () => { state.note = $('armbandNote').value.trim().slice(0, 80); $('armbandNote').value = ''; save(); render(); };
  $('armbandSupport').onclick = () => text('armbandSupportStatus', support());
  $('armbandEmergency').onclick = () => text('armbandSupportStatus', emergency());
  $('armbandChat').onclick = () => { panel.classList.remove('open'); chat(); };
  const shop = createShop?.(item => account.buy(item));
  account = initAccount({
    onAccountChange,
    onSouvenirs: owned => shop?.setOwned(owned),
    snapshot: () => JSON.parse(JSON.stringify(state)),
    anonymousSave,
    enterArea: travelArea,
    demoBalanceSave: () => {
      try {
        const anonymous = JSON.parse(localStorage.getItem('vf-armband') || '{}');
        anonymous.balance = state.balance;
        localStorage.setItem('vf-armband', JSON.stringify(anonymous));
      } catch {}
    },
    replace: serverState => {
      let source = serverState;
      if (!source) { try { source = JSON.parse(localStorage.getItem('vf-armband') || '{}'); } catch { source = {}; } }
      const demoBalance = serverState ? state.balance : undefined;
      Object.assign(state, new ArmbandState(source));
      if (serverState) {
        state.balance = demoBalance;
        if (!Object.hasOwn(serverState, 'avatarMood')) state.avatarMood = getState().mood;
        setMood(state.avatarMood);
      } else if (!Object.hasOwn(source, 'avatarMood')) state.avatarMood = getState().mood;
      $('armbandFavorite').value = state.favorite;
      $('wellnessGoalSteps').value = state.wellness.goals.steps;
      $('wellnessGoalCalories').value = state.wellness.goals.calories;
      $('wellnessGoalActive').value = state.wellness.goals.activeMinutes;
      resetEditor(); renderGroup(); renderPlans(); renderNotifications(); render();
    }
  });
  return {
    isOpen: () => panel.classList.contains('open'),
    update: () => {
      const s = getState(); updateWellness(s);
      if (state.visit(s.position)) save();
      if (panel.classList.contains('open')) render();
    },
    record: message => { state.record(message); save(); if (panel.classList.contains('open')) render(); }
  };
}
