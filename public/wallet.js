// Armband wallet UI: balances, transfers, receipts, charge queries and balance alerts.
const CURRENCIES = ['tokens', 'tickets'];

export const describeTransaction = p => `${p.receipt} · ${p.operation} ${p.subject} · ${p.amount} ${p.currency}` +
  (Number.isSafeInteger(p.paidCents) ? ` · USD ${(p.paidCents / 100).toFixed(2)} paid` : '');

// Returns the currencies that have newly dropped below their threshold.
export const newlyLow = (previous, low) => low.filter(currency => !previous.includes(currency));

// Works on plain HTTP too, where crypto.randomUUID is unavailable.
const newRequestId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

export function initWallet({ send, onChange = () => {} }) {
  const $ = id => document.getElementById(id);
  let current = null, low = [], pending = null, disputing = null, rendered = '', audio = null, prefsDirty = false, session = 0;
  const unlockAudio = () => {
    if (typeof AudioContext === 'undefined') return;
    audio ||= new AudioContext();
    audio.resume?.().catch(() => {});
  };
  addEventListener('pointerdown', unlockAudio, { once: true });
  addEventListener('keydown', unlockAudio, { once: true });

  function beep(ok) {
    if (audio?.state !== 'running') return false;
    for (const [i, frequency] of (ok ? [660, 880] : [440, 330]).entries()) {
      const oscillator = audio.createOscillator(), gain = audio.createGain(), at = audio.currentTime + i * 0.16;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.12, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.15);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(at); oscillator.stop(at + 0.15);
    }
    return true;
  }
  function notify(text, ok = true) {
    const method = current?.alerts.method || 'both';
    const heard = method !== 'visual' && beep(ok);
    // Sound-only visitors still get the message if the browser has not allowed audio.
    if (method === 'auditory' && heard) { $('walletAnnouncement').textContent = text; return; }
    const toast = document.createElement('div');
    toast.className = ok ? 'wallet-toast' : 'wallet-toast problem';
    toast.textContent = text;
    $('walletToasts').append(toast);
    while ($('walletToasts').childElementCount > 4) $('walletToasts').firstElementChild.remove();
    setTimeout(() => toast.remove(), 8000);
  }

  function renderHistory() {
    const key = JSON.stringify([current.purchases, current.disputes]);
    if (key === rendered) return;
    rendered = key;
    const button = (label, click) => {
      const element = document.createElement('button');
      element.type = 'button'; element.textContent = label; element.onclick = click;
      return element;
    };
    $('purchaseHistory').replaceChildren(...(current.purchases.length ? current.purchases.map(p => {
      const item = document.createElement('li');
      item.append(`${new Date(p.created).toLocaleString()} — ${describeTransaction(p)} `,
        button('Receipt', () => {
          $('walletReceipt').textContent = `Virtual Funfair receipt ${p.receipt}\nDate: ${new Date(p.created).toLocaleString()}\n` +
            `Type: ${p.operation}\nItem: ${p.subject || '—'}\nAmount: ${p.amount} ${p.currency}` +
            (Number.isSafeInteger(p.paidCents) ? `\nPaid: USD ${(p.paidCents / 100).toFixed(2)}` : '');
          $('walletReceipt').hidden = false;
        }),
        button('Query charge', () => {
          disputing = p.receipt;
          $('disputeLabel').textContent = `Query ${p.receipt}`;
          $('disputeForm').hidden = false;
          $('disputeMessage').focus();
        }));
      return item;
    }) : [Object.assign(document.createElement('li'), { textContent: 'No account transactions yet.' })]));
    $('disputeList').replaceChildren(...current.disputes.map(d => Object.assign(document.createElement('li'), {
      textContent: `Query #${d.id} on ${d.receipt}: ${d.status}. ${d.message}${d.response ? ` — Park reply: ${d.response}` : ''}`
    })));
  }

  function renderPrefs() {
    if (prefsDirty) return;
    const prefs = current.alerts;
    $('alertTokens').value = prefs.tokensLow;
    $('alertTickets').value = prefs.ticketsLow;
    $('alertMethod').value = prefs.method;
    $('alertEnabled').checked = prefs.enabled;
  }

  function resetTransfer() {
    pending = null;
    $('transferConfirm').hidden = $('transferCancel').hidden = true;
    $('transferReview').disabled = !current;
  }

  function show(data) {
    if (!data.wallets || !data.alerts) return;
    const first = !current;
    current = data;
    for (const wallet of ['armband', 'account']) {
      for (const currency of CURRENCIES) $(`wallet-${wallet}-${currency}`).textContent = data.wallets[wallet][currency];
    }
    const { armband } = data.wallets;
    $('tokenBalance').textContent = `${armband.tokens} virtual tokens on your armband`;
    $('ticketBalance').textContent = `${armband.tickets} virtual tickets on your armband`;
    $('walletHud').textContent = `⌚ 🪙 ${armband.tokens} · 🎟 ${armband.tickets}`;
    $('walletHud').hidden = false;
    const visual = data.alerts.method !== 'auditory';
    $('walletHud').classList.toggle('low', visual && data.alerts.low.length > 0);
    $('walletLow').textContent = data.alerts.low.length
      ? `Low armband ${data.alerts.low.join(' and ')}. Transfer from your account or buy more below.` : '';
    const fresh = newlyLow(low, data.alerts.low);
    low = data.alerts.low;
    if (fresh.length) notify(`Low balance: ${fresh.map(c => `${armband[c]} ${c}`).join(', ')} left on your armband. Top up in your armband wallet.`, false);
    renderHistory(); renderPrefs();
    if (first) { resetTransfer(); $('disputeSubmit').disabled = $('alertSave').disabled = false; }
    onChange(data);
  }

  function signedOut() {
    session++;
    current = null; low = []; rendered = ''; disputing = null; prefsDirty = false;
    resetTransfer();
    $('disputeSubmit').disabled = $('alertSave').disabled = true;
    for (const id of ['transferStatus', 'walletLow', 'disputeStatus', 'alertStatus', 'walletReceipt']) $(id).textContent = '';
    $('walletReceipt').hidden = $('disputeForm').hidden = $('walletHud').hidden = true;
    for (const id of ['walletToasts', 'disputeList']) $(id).replaceChildren();
    for (const wallet of ['armband', 'account']) for (const currency of CURRENCIES) $(`wallet-${wallet}-${currency}`).textContent = '—';
    $('purchaseHistory').replaceChildren(Object.assign(document.createElement('li'), { textContent: 'Sign in to view account transactions.' }));
    onChange(null);
  }
  $('walletHud').onclick = () => $('armbandButton').click();

  $('transferForm').onsubmit = event => {
    event.preventDefault();
    if (!current) return;
    const from = $('transferFrom').value, to = from === 'account' ? 'armband' : 'account';
    const currency = $('transferCurrency').value, amount = Number($('transferAmount').value);
    const available = current.wallets[from][currency];
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > available) {
      resetTransfer();
      $('transferStatus').textContent = `Enter a whole number from 1 to ${available}; your ${from} holds ${available} ${currency}.`;
      return;
    }
    pending = { currency, amount, from, to, requestId: newRequestId() };
    $('transferStatus').textContent = `Review: move ${amount} ${currency} from ${from} to ${to}. ` +
      `Afterwards ${from} ${available - amount}, ${to} ${current.wallets[to][currency] + amount}.`;
    $('transferConfirm').hidden = $('transferCancel').hidden = false;
    $('transferConfirm').disabled = false;
  };
  for (const id of ['transferFrom', 'transferCurrency', 'transferAmount']) {
    $(id).oninput = () => { resetTransfer(); $('transferStatus').textContent = ''; };
  }
  $('transferCancel').onclick = () => { resetTransfer(); $('transferStatus').textContent = 'Transfer cancelled.'; };
  $('transferConfirm').onclick = async () => {
    if (!pending) return;
    const transfer = pending, started = session;
    $('transferConfirm').disabled = true;
    try {
      const data = await send('/api/wallet/transfer', 'POST', transfer);
      if (started !== session) return;
      const text = `Transfer ${data.receipt} complete: ${transfer.amount} ${transfer.currency} from ${transfer.from} to ${transfer.to}.`;
      resetTransfer(); show(data);
      $('transferStatus').textContent = text;
      notify(text);
    } catch (error) {
      if (started !== session) return;
      // With no server answer, keep the same request so a retry cannot transfer twice.
      if (error.status) resetTransfer(); else $('transferConfirm').disabled = false;
      const text = error.status ? `Transfer failed: ${error.message}` : 'Transfer not confirmed (connection problem). Press Confirm to retry safely.';
      $('transferStatus').textContent = text;
      notify(text, false);
    }
  };
  $('disputeForm').onsubmit = async event => {
    event.preventDefault();
    const started = session;
    try {
      const data = await send('/api/disputes', 'POST', { receipt: disputing, message: $('disputeMessage').value });
      if (started !== session) return;
      $('disputeMessage').value = ''; $('disputeForm').hidden = true;
      show(data);
      $('disputeStatus').textContent = `Query #${data.id} submitted for park review.`;
      notify($('disputeStatus').textContent);
    } catch (error) { if (started === session) { $('disputeStatus').textContent = error.message; notify(error.message, false); } }
  };
  $('alertForm').oninput = () => { prefsDirty = true; };
  $('alertForm').onsubmit = async event => {
    event.preventDefault();
    const started = session;
    try {
      const data = await send('/api/wallet/preferences', 'PUT', {
        tokensLow: Number($('alertTokens').value), ticketsLow: Number($('alertTickets').value),
        method: $('alertMethod').value, enabled: $('alertEnabled').checked
      });
      if (started !== session) return;
      prefsDirty = false; low = [];
      show(data);
      $('alertStatus').textContent = 'Alert preferences saved.';
    } catch (error) { if (started === session) $('alertStatus').textContent = error.message; }
  };

  return { show, signedOut, notify };
}
