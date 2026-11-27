const API = import.meta.env.VITE_API_URL;
const APP = new URL(import.meta.env.VITE_LOGIN_URL || 'http://localhost:3000/login').origin;

const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Badge on the extension icon: how many reviews are due today (blank when none, or signed out)
async function refreshBadge() {
  const { jwt } = await chrome.storage.local.get(['jwt']);
  if (!jwt) return chrome.action.setBadgeText({ text: '' });
  try {
    const res = await fetch(`${API}/review/due-count?today=${localDay()}`, { headers: { Authorization: `Bearer ${jwt}` } });
    if (!res.ok) return; // keep the last count rather than flicker on a hiccup
    const { due } = await res.json();
    await chrome.action.setBadgeBackgroundColor({ color: '#B45309' });
    await chrome.action.setBadgeText({ text: due > 0 ? String(due) : '' });
    await chrome.action.setTitle({ title: due > 0 ? `LeetCode Companion: ${due} review${due === 1 ? '' : 's'} due` : 'LeetCode Companion' });
  } catch {
    // offline: try again on the next alarm
  }
}

const startBadge = () => {
  chrome.alarms.create('due-reviews', { periodInMinutes: 30 }); // alarms may not survive a browser restart
  refreshBadge();
};
chrome.runtime.onInstalled.addListener(startBadge);
chrome.runtime.onStartup.addListener(startBadge);
chrome.alarms.onAlarm.addListener((alarm) => alarm.name === 'due-reviews' && refreshBadge());
chrome.storage.onChanged.addListener((changes, area) => area === 'local' && changes.jwt && refreshBadge());
chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: `${APP}/review` }));

// API calls from the popups on leetcode.com go through here. Made from the page, browsers block calls to a
// local server (Local Network Access) and they'd depend on the page's network rules; from the extension they don't.
// Only paths under the configured API are allowed, and the saved token is added here.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message?.type === 'LC_REFRESH_BADGE') {
    refreshBadge();
    return;
  }
  if (message?.type !== 'LC_API') return;
  const { path, method = 'GET', body } = message as { path: string; method?: string; body?: unknown };
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) {
    sendResponse({ ok: false, status: 0, data: { error: 'Invalid API path' } });
    return;
  }

  chrome.storage.local.get(['jwt'], async ({ jwt }) => {
    try {
      const res = await fetch(`${API}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      sendResponse({ ok: res.ok, status: res.status, data: await res.json().catch(() => null) });
      if (res.ok && method !== 'GET') refreshBadge(); // a save can change what's due
    } catch {
      sendResponse({ ok: false, status: 0, data: { error: 'Couldn’t reach LeetCode Companion. Is it running?' } });
    }
  });
  return true; // the response is sent asynchronously
});
