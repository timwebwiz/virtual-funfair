if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/service-worker.js').catch(error => {
    console.error('Unable to register the app service worker:', error);
  });
}
