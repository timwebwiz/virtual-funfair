async function request(action, body) {
  const response = await fetch(`/api/newsletter/${action}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || result.message || 'Request failed.');
  return result.message;
}

document.querySelectorAll('[data-newsletter-form]').forEach(form => {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const status = form.querySelector('[data-newsletter-status]');
    const button = form.querySelector('button');
    button.disabled = true;
    status.textContent = 'Sending confirmation…';
    try {
      status.textContent = await request('subscribe', { email: form.elements.email.value });
    } catch (error) {
      status.textContent = error.message || 'Unable to send confirmation.';
    } finally { button.disabled = false; }
  });
});

const button = document.getElementById('subscriptionAction');
if (button) {
  const params = new URLSearchParams(location.hash.slice(1));
  const action = params.has('confirm') ? 'confirm' : params.has('unsubscribe') ? 'unsubscribe' : null;
  const token = action && params.get(action);
  history.replaceState(null, '', location.pathname);
  const prompt = document.getElementById('subscriptionPrompt');
  const status = document.getElementById('subscriptionStatus');
  if (!action || !token) {
    prompt.textContent = 'This link is invalid. Return to the park to request a new confirmation email.';
  } else {
    prompt.textContent = action === 'confirm' ? 'Confirm your subscription to park updates.' : 'Unsubscribe from park updates.';
    button.textContent = action === 'confirm' ? 'Confirm subscription' : 'Unsubscribe';
    button.hidden = false;
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        status.textContent = await request(action, { token });
        button.hidden = true;
      } catch (error) {
        status.textContent = error.message || 'Request failed.';
        button.disabled = false;
      }
    });
  }
}
