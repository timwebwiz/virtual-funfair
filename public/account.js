import { PARK_AREAS } from './park-passes.js';

export function initAccount({ snapshot, replace, anonymousSave, demoBalanceSave, enterArea, onAccountChange = () => {}, onSouvenirs = () => {} }) {
  const $ = id => document.getElementById(id);
  let email = null, accountLabel = null, revision = 0, pending = null, busy = false, syncing = false, generation = 0;
  const authResult = new URL(location.href).searchParams.get('auth');
  const authNotices = {
    linked: 'Sign-in provider linked to this account.',
    'already-linked': 'That sign-in provider is already linked to this account.',
    'provider-in-use': 'That provider is linked to a different account. Sign in to that account to link it here.',
    'login-required': 'Sign in before linking a provider.',
    'provider-unavailable': 'That sign-in provider is not configured.',
    'rate-limited': 'Too many sign-in attempts. Try again later.',
    cancelled: 'Provider sign-in was cancelled.',
    failed: 'Provider sign-in failed. Try again.'
  };
  let authNotice = authNotices[authResult] || null;
  if (authResult) history.replaceState(null, '', location.pathname + location.hash);
  const status = text => { $('accountStatus').textContent = authNotice || text; authNotice = null; };
  const areaLabel = id => PARK_AREAS.find(area => area.id === id)?.label || id;
  const providerLabels = { microsoft: 'Microsoft', google: 'Google', facebook: 'Facebook', twitch: 'Twitch' };
  const providerArea = document.createElement('div');
  providerArea.hidden = true;
  providerArea.setAttribute('role', 'group');
  providerArea.setAttribute('aria-label', 'Third-party sign-in');
  const providerPrompt = document.createElement('p');
  providerArea.append(providerPrompt);
  const providerLinks = document.createElement('div');
  providerArea.append(providerLinks);
  $('accountForm').after(providerArea);
  const accountUI = () => {
    $('accountForm').hidden = !!email;
    $('accountLogout').hidden = !email;
    $('profileAccountControlsGuest').hidden = !!email;
    $('profileAccountControlsSignedIn').hidden = !email;
    providerPrompt.textContent = email ? 'Link a sign-in provider to this account:' : 'Or sign in with:';
    for (const link of providerLinks.querySelectorAll('a')) {
      link.href = `/auth/${link.dataset.provider}${email ? '/link' : ''}`;
      link.textContent = email ? `Link ${providerLabels[link.dataset.provider]}` : `Continue with ${providerLabels[link.dataset.provider]}`;
    }
    document.querySelectorAll('[data-checkout]').forEach(button => { button.disabled = !email; });
    document.querySelectorAll('[data-pass-buy]').forEach(button => { button.disabled = !email; });
    $('exchangeTokens').disabled = !email;
    if (!email) {
      $('tokenBalance').textContent = 'Sign in to see your token balance.';
      $('ticketBalance').textContent = 'Sign in to see your ticket balance.';
      $('dailyRewardStatus').textContent = 'Sign in to track daily rewards.';
      $('purchaseHistory').textContent = 'Sign in to view account transactions.';
      $('passInventory').textContent = 'Guest inventory: 1 full-day pass and 1 area-day pass.';
      $('passCurrentArea').textContent = 'Guest destinations are available for this visit; sign in to save purchased passes.';
    }
  };
  const showBalances = data => {
    $('tokenBalance').textContent = `${data.balance} virtual tokens`;
    $('ticketBalance').textContent = `${data.ticketBalance} virtual tickets`;
  };
  const showDailyRewards = data => {
    if (!data.dailyRewards) return;
    const rewards = data.dailyRewards;
    const explore = rewards.attractions.awarded
      ? 'Earned 20 tokens for exploring five attractions'
      : `Explore five different attractions: ${rewards.attractions.visited}/${rewards.attractions.required} (20 tokens)`;
    const creative = rewards.creative.awarded
      ? 'Earned 20 tokens for the daily creative activity'
      : 'Use the dance emote for the daily creative activity (20 tokens)';
    $('dailyRewardStatus').textContent = `${explore}. ${creative}.`;
  };
  const showSouvenirs = data => { if (data.souvenirs) onSouvenirs(data.souvenirs); };
  const showPurchases = data => {
    if (!data.purchases) return;
    $('purchaseHistory').textContent = data.purchases.length
      ? data.purchases.map(p => `${new Date(p.created).toLocaleString()}: ${p.operation} ${p.subject} (${p.amount} ${p.currency}${Number.isSafeInteger(p.paidCents) ? `; USD ${(p.paidCents / 100).toFixed(2)} paid` : ''})`).join(' · ')
      : 'No account transactions yet.';
  };
  const showPasses = data => {
    if (!data.passes) return;
    const active = data.passes.active.map(pass => {
      const area = pass.kind === 'full' ? 'all park areas' : areaLabel(pass.area);
      return `${area} until ${new Date(pass.expiresAt).toLocaleString()}`;
    });
    $('passInventory').textContent = `Unused: ${data.passes.full} full-day, ${data.passes.area} area-day. Active: ${active.join('; ') || 'none'}.`;
    $('passCurrentArea').textContent = data.currentArea ? `Current destination: ${areaLabel(data.currentArea)}.` : 'Choose a destination to use a day pass.';
  };
  async function request(url, options = {}) {
    const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
    const data = await response.json();
    if (!response.ok) { const error = new Error(data.error || 'Request failed'); error.status = response.status; error.data = data; throw error; }
    return data;
  }
  function useServer(data) {
    revision = data.revision;
    if (data.state) replace(data.state);
    showBalances(data);
    showSouvenirs(data);
    showPurchases(data);
    showDailyRewards(data);
    showPasses(data);
  }
  async function adopt(data) {
    if (email && email !== data.email) replace(null);
    generation++; pending = null; email = data.email; accountLabel = data.accountLabel; accountUI();
    $('deleteAccountStatus').textContent = '';
    onAccountChange(true);
    if (data.state) useServer(data);
    else {
      revision = 0; showBalances(data); showSouvenirs(data); showPurchases(data); showDailyRewards(data); showPasses(data);
      pending = snapshot(); await flush();
    }
    status(`Signed in as ${accountLabel || email}. Armband sync enabled.`);
  }
  async function flush() {
    if (syncing || !email || !pending) return;
    syncing = true;
    const version = generation;
    while (pending && email && version === generation) {
      const state = pending; pending = null;
      try {
        const data = await request('/api/state', { method: 'PUT', body: JSON.stringify({ state, revision, email }) });
        if (version !== generation) break;
        revision = data.revision;
      } catch (error) {
        if (version !== generation) break;
        if (error.data?.accountChanged) {
          pending = null; generation++; email = null; accountLabel = null; accountUI(); replace(null);
          status('Account changed in another tab. Refreshing account.');
        } else if (error.status === 409) {
          pending = null; revision = error.data.revision; replace(error.data.state);
          status('Another device changed your armband. Its version was loaded; please reapply your edits.');
        } else if (error.status === 401) {
          pending = null; email = null; accountLabel = null; generation++; accountUI(); replace(null); status('Session expired. Sign in again.');
        } else { pending = pending || state; status('Sync failed; will retry.'); }
        break;
      }
    }
    syncing = false;
  }
  async function refresh() {
    if (busy || syncing || pending) { if (pending) flush(); return; }
    const version = generation;
    try {
      const data = await request('/api/me');
      if (version !== generation || busy || syncing || pending) return;
      if (email !== data.email) await adopt(data);
      else if (data.revision !== revision) { useServer(data); status('Armband refreshed from your account.'); }
      else { accountLabel = data.accountLabel; showBalances(data); showSouvenirs(data); showPurchases(data); showDailyRewards(data); showPasses(data); }
    } catch (error) {
      if (version !== generation) return;
      if (!email) onSouvenirs(null);
      if (error.status === 401 && email) { generation++; email = null; accountLabel = null; pending = null; replace(null); accountUI(); status('Session expired. Sign in again.'); }
      else if (!email) status(error.status === 401 ? 'Sign in to sync your armband.' : 'Accounts unavailable. Anonymous play still works.');
    }
  }
  async function authenticate(route) {
    if (busy) return;
    if (!$('accountForm').reportValidity()) return;
    busy = true;
    try {
      await request(`/api/${route}`, { method: 'POST', body: JSON.stringify({ email: $('accountEmail').value, password: $('accountPassword').value }) });
      $('accountPassword').value = '';
      await adopt(await request('/api/me'));
    } catch (error) { status(error.message); }
    finally { busy = false; }
  }
  $('accountForm').onsubmit = event => { event.preventDefault(); authenticate('login'); };
  $('accountRegister').onclick = () => authenticate('register');
  async function loadOAuthProviders() {
    try {
      const { providers } = await request('/api/providers');
      providerLinks.replaceChildren(...providers.filter(provider => providerLabels[provider]).map(provider => {
        const link = document.createElement('a');
        link.dataset.provider = provider;
        link.href = `/auth/${provider}`;
        link.textContent = `Continue with ${providerLabels[provider]}`;
        link.style.marginRight = '0.75em';
        return link;
      }));
      providerArea.hidden = !providerLinks.childElementCount;
      accountUI();
    } catch (error) { status('Sign-in providers are unavailable.'); }
  }
  $('accountLogout').onclick = async () => {
    if (busy) return; busy = true;
    try {
      await request('/api/logout', { method: 'POST' });
      onAccountChange(false);
      generation++; email = null; accountLabel = null; pending = null; accountUI(); replace(null); status('Signed out. Anonymous armband restored.');
      $('deleteAccountStatus').textContent = '';
    } catch (error) { status(error.message); }
    finally { busy = false; }
  };
  $('deleteAccountForm').onsubmit = async event => {
    event.preventDefault();
    if (busy || !email) return;
    busy = true;
    $('deleteAccountStatus').textContent = '';
    try {
      await request('/api/account/delete', { method: 'POST', body: JSON.stringify({ email, confirmation: $('deleteConfirmation').value }) });
      generation++; email = null; accountLabel = null; pending = null;
      onAccountChange(false); accountUI(); replace(null);
      status('Account deleted. Browser-only guest data remains on this device.');
      $('deleteAccountStatus').textContent = 'Account deleted. Browser-only guest data remains on this device.';
    } catch (error) { $('deleteAccountStatus').textContent = error.message; }
    finally { $('deleteConfirmation').value = ''; busy = false; }
  };
  document.querySelectorAll('[data-checkout]').forEach(button => {
    button.onclick = async () => {
      document.querySelectorAll('[data-checkout]').forEach(item => { item.disabled = true; });
      try { const data = await request('/api/checkout', { method: 'POST', body: JSON.stringify({ email, sku: button.dataset.checkout }) }); location.assign(data.url); }
      catch (error) { status(error.message); accountUI(); }
    };
  });
  document.querySelectorAll('[data-pass-buy]').forEach(button => {
    button.onclick = async () => {
      button.disabled = true;
      const version = generation;
      try {
        const [kind, currency] = button.dataset.passBuy.split(':');
        const data = await request('/api/passes/purchase', {
          method: 'POST',
          body: JSON.stringify({ email, kind, currency, area: $('passArea').value })
        });
        if (version !== generation) return;
        showBalances(data); showPurchases(data); showPasses(data);
        $('passStatus').textContent = 'Pass purchased and added to your inventory.';
      } catch (error) { if (version === generation) $('passStatus').textContent = error.message; }
      finally { accountUI(); }
    };
  });
  $('exchangeTokens').onclick = async () => {
    $('exchangeTokens').disabled = true;
    const version = generation;
    try {
      const data = await request('/api/wallet/exchange', {
        method: 'POST',
        body: JSON.stringify({ email, tickets: Number($('exchangeTicketAmount').value) })
      });
      if (version !== generation) return;
      showBalances(data); showPurchases(data); showDailyRewards(data);
      $('exchangeStatus').textContent = 'Tokens exchanged for tickets.';
    } catch (error) { if (version === generation) $('exchangeStatus').textContent = error.message; }
    finally { accountUI(); }
  };
  $('travelParkArea').onclick = async () => {
    $('travelParkArea').disabled = true;
    try {
      if (!email) {
        $('passStatus').textContent = enterArea($('passArea').value) ? 'Traveling to selected area with a guest pass.' : 'The park connection is unavailable.';
        return;
      }
      const data = await request('/api/passes/travel', { method: 'POST', body: JSON.stringify({ email, area: $('passArea').value }) });
      showPasses(data);
      const sent = enterArea(data.area);
      $('passStatus').textContent = sent
        ? `Now visiting ${areaLabel(data.area)}. Pass expires ${new Date(data.pass.expiresAt).toLocaleString()}.`
        : `Pass activated for ${areaLabel(data.area)}. Reconnect to travel there.`;
    } catch (error) { $('passStatus').textContent = error.message; }
    finally { $('travelParkArea').disabled = false; accountUI(); }
  };
  const result = new URL(location.href).searchParams.get('checkout');
  if (result) {
    history.replaceState(null, '', location.pathname + location.hash);
    $('checkoutStatus').textContent = result === 'cancelled' ? 'Checkout cancelled; no purchase was added.' : 'Checkout returned. Your balance updates after Stripe confirms payment; this may take a little time.';
  }
  // Resolves false if the account changed while the purchase was in flight.
  async function buy(item) {
    const version = generation;
    const data = await request('/api/shop/purchase', { method: 'POST', body: JSON.stringify({ email, item }) });
    if (version !== generation) return false;
    showBalances(data); showPurchases(data); showSouvenirs(data);
    return true;
  }
  loadOAuthProviders(); refresh(); setInterval(refresh, 10000);
  return { buy, save() { if (email) { demoBalanceSave(); pending = snapshot(); flush(); } else anonymousSave(); } };
}
