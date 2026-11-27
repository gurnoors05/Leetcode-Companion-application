window.addEventListener('message', (event) => {
  // Verify origin matches our frontend
  const allowedOrigins = ['http://localhost:3000', 'https://leetcode-companion-application.vercel.app'];
  if (!allowedOrigins.includes(event.origin)) return;

  if (event.data?.type === 'LC_AUTH_TOKEN' && event.data?.token) {
    chrome.storage.local.set({ jwt: event.data.token }, () => {
      console.log('LC Companion: Auth token saved to extension storage');
    });
    // The app was just opened (maybe after a review session): bring the due-reviews badge up to date
    chrome.runtime.sendMessage({ type: 'LC_REFRESH_BADGE' }).catch(() => {});
  } else if (event.data?.type === 'LC_AUTH_LOGOUT') {
    chrome.storage.local.remove('jwt', () => {
      console.log('LC Companion: Auth token removed from extension storage');
    });
  }
});
