// Armband inventory: lists what the player holds. The rules live in inventory.as.
import createRuntime from './angelscript-runtime.mjs';
import { shopItem } from './shop-catalog.js';
import { PARK_AREAS } from './park-passes.js';

export const CATEGORIES = ['Tokens & tickets', 'Day passes', 'Souvenirs', 'Trophies', 'Rewards'];
export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic'];
export const USAGES = ['Spend', 'Wear', 'Park entry', 'Collection'];
export const SORTS = ['Type', 'Rarity', 'Usage', 'Name'];
// Order matches the item types in inventory.as.
const TYPES = ['tokens', 'tickets', 'pass-full', 'pass-area', 'pass-active', 'poster', 'shirt', 'trophy-explorer', 'reward-attractions', 'reward-creative', 'reward-welcome'];
const GUEST = { passes: { full: 1, area: 1, active: [] } };

// holdings is null for guests; otherwise { wallets, passes, souvenirs, rewards } from the server.
export function inventoryEntries(holdings, { explorer = false, now = Date.now() } = {}) {
  const { wallets, passes, souvenirs = {}, rewards = {} } = holdings || GUEST;
  const entries = [];
  const add = (type, name, quantity, extra) => {
    if (quantity > 0) entries.push({ type, name, quantity, ...extra });
  };
  for (const [wallet, label] of [['armband', 'Armband'], ['account', 'Account']]) {
    for (const currency of ['tokens', 'tickets']) add(currency, `${label} ${currency}`, wallets?.[wallet]?.[currency]);
  }
  add('pass-full', 'Full-day pass', passes?.full);
  add('pass-area', 'Area-day pass', passes?.area);
  for (const pass of passes?.active || []) {
    if (pass.expiresAt <= now) continue;
    const area = pass.kind === 'full' ? 'all areas' : PARK_AREAS.find(item => item.id === pass.area)?.label || pass.area;
    add('pass-active', `Active pass: ${area}`, 1, { detail: `Until ${new Date(pass.expiresAt).toLocaleString()}` });
  }
  for (const [id, quantity] of Object.entries(souvenirs)) {
    const item = shopItem(id);
    if (item?.keep) add(item.design ? 'shirt' : id, item.label, quantity, { item: id });
  }
  add('trophy-explorer', 'Explorer trophy', explorer ? 1 : 0, { detail: 'Collected every scavenger hunt stamp' });
  add('reward-welcome', 'Welcome gift', rewards.welcome, { detail: 'Starter tokens and tickets' });
  add('reward-attractions', 'Daily explorer reward', rewards.attractions, { detail: '20 tokens each' });
  add('reward-creative', 'Daily creative reward', rewards.creative, { detail: '20 tokens each' });
  return entries;
}

export function createInventoryModel(runtime, script) {
  return function query(entries, { category = -1, rarity = -1, usage = -1, sort = 0 } = {}) {
    const names = entries.map(entry => entry.name).sort((a, b) => a.localeCompare(b));
    const lookup = (name, values) =>
      `int ${name}(int i) { ${values.map((value, i) => `if (i == ${i}) return ${value}; `).join('')}return 0; }\n`;
    const source = Object.entries({ COUNT: entries.length, FILTER_CATEGORY: category, FILTER_RARITY: rarity, FILTER_USAGE: usage, SORT: sort })
      .map(([name, value]) => `const int ${name} = ${Math.trunc(Number(value))};\n`).join('')
      + lookup('itemType', entries.map(entry => TYPES.indexOf(entry.type)))
      + lookup('nameRank', entries.map(entry => names.indexOf(entry.name)))
      + script;
    if (!runtime.ccall('build_model', 'number', ['string', 'number'], [source, 0])) {
      throw new Error(runtime.UTF8ToString(runtime._model_error()) || 'AngelScript inventory failed');
    }
    const count = runtime._model_part_count();
    const offset = runtime._model_parts() / Float32Array.BYTES_PER_ELEMENT;
    const result = [];
    for (let i = 0; i < count; i++) {
      const [index, group, position, rank, use] = runtime.HEAPF32.subarray(offset + i * 9, offset + i * 9 + 5);
      result[position] = { ...entries[index], category: group, rarity: rank, usage: use };
    }
    return result;
  };
}

async function loadInventoryModel() {
  const [runtime, response] = await Promise.all([createRuntime(), fetch(new URL('./inventory.as', import.meta.url))]);
  if (!response.ok) throw new Error(`Inventory rules: HTTP ${response.status}`);
  return createInventoryModel(runtime, await response.text());
}

export function initInventory({ worn, wear, view }) {
  const $ = id => document.getElementById(id);
  let holdings = null, explorer = false, model = null, loading = false, rendered = '';
  const status = text => { $('itemsStatus').textContent = text; };
  const selects = { category: CATEGORIES, rarity: RARITIES, usage: USAGES, sort: SORTS };
  for (const [key, labels] of Object.entries(selects)) {
    const select = $(`items-${key}`);
    if (key !== 'sort') select.add(new Option('All', '-1'));
    labels.forEach((label, i) => select.add(new Option(label, String(i))));
    select.onchange = () => render();
  }

  const button = (label, onclick) => {
    const element = document.createElement('button');
    element.type = 'button'; element.textContent = label; element.onclick = onclick;
    return element;
  };
  const goTo = id => $(id).scrollIntoView({ block: 'start', behavior: 'smooth' });

  function actions(entry) {
    if (entry.type === 'tokens' || entry.type === 'tickets') return [button('Manage wallet', () => goTo('inventorySection'))];
    if (entry.type.startsWith('pass-')) return [button('Use pass', () => goTo('passesSection'))];
    const item = entry.item && shopItem(entry.item);
    if (!item) return [];
    if (item.design) {
      const on = worn() === item.design;
      return [button(on ? 'Take off' : 'Wear', () => { wear(on ? '' : item.design); render(); })];
    }
    return [button('View', () => { view(item); goTo('shopSection'); })];
  }

  function render() {
    const entries = inventoryEntries(holdings, { explorer });
    $('profileItems').textContent = `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`;
    if (!model) { load(); return; }
    const query = Object.fromEntries(Object.keys(selects).map(key => [key, Number($(`items-${key}`).value)]));
    // Skip unchanged redraws so periodic refreshes do not steal keyboard focus.
    const signature = JSON.stringify([entries, query, worn()]);
    if (signature === rendered) return;
    const rows = model(entries, query).map(entry => {
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = `${entry.name} ×${entry.quantity} · ${CATEGORIES[entry.category]} · ${RARITIES[entry.rarity]} · ${USAGES[entry.usage]}${entry.detail ? ` · ${entry.detail}` : ''} `;
      row.append(label, ...actions(entry));
      return row;
    });
    if (!rows.length) rows.push(Object.assign(document.createElement('li'), { textContent: 'No items match these filters.' }));
    $('itemsList').replaceChildren(...rows);
    $('itemsSignIn').textContent = holdings ? '' : 'Guest inventory. Sign in to keep purchases, tokens and rewards.';
    rendered = signature;
  }

  async function load() {
    if (loading) return;
    loading = true;
    try {
      model = await loadInventoryModel();
      status('');
      render();
    } catch (error) {
      console.error(error);
      status('Inventory could not load. Reopen the armband to retry.');
    } finally { loading = false; }
  }

  return {
    render,
    setHoldings(next) { holdings = next; if (!next) status(''); render(); },
    setExplorer(next) { if (next !== explorer) { explorer = next; render(); } }
  };
}
