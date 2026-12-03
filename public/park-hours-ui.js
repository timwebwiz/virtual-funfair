import { currentParkNotices, formatParkNotice, parkHours } from './park-hours.js';

function updateParkInformation() {
  const now = new Date();
  const status = parkHours(now);
  const summary = status.closure
    ? `Closed for a temporary closure. Regular ${status.weekday} hours: ${status.hours} Mountain Time.`
    : `${status.open ? 'Open' : 'Closed'} · ${status.weekday} hours: ${status.hours} Mountain Time.`;
  document.querySelectorAll('[data-park-hours-status]').forEach(element => { element.textContent = summary; });
  const notices = currentParkNotices(now);
  document.querySelectorAll('[data-park-notices]').forEach(element => {
    element.replaceChildren();
    if (!notices.length) {
      element.textContent = 'No special event or closure notices have been published here.';
      return;
    }
    for (const notice of notices) {
      const item = document.createElement('p');
      item.textContent = formatParkNotice(notice);
      element.appendChild(item);
    }
  });
}

updateParkInformation();
setInterval(updateParkInformation, 15000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateParkInformation();
});
