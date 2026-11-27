import { createRoot, Root } from 'react-dom/client';
import Popup from './components/Popup';
import FailedPopup from './components/FailedPopup';
import HistoryPopup, { type ProblemHistory } from './components/HistoryPopup';
import { callApi } from './api';
import tailwindCss from './index.css?inline';

let root: Root | null = null;
let shadowMountPoint: HTMLDivElement | null = null;
let verdictShowing = false; // a save/mistake popup is open: history never covers it
let lastSlug = '';

const currentSlug = () => location.pathname.split('/')[2] ?? '';

// Your history with this problem, if it's in your library and you're signed in to the extension
async function showHistory() {
  const slug = currentSlug();
  if (!root || !slug || slug === lastSlug) return;
  lastSlug = slug;
  if (!verdictShowing) root.render(null); // moved to another problem: drop the previous one's toast
  const { jwt } = await chrome.storage.local.get(['jwt']);
  if (!jwt) return;
  const res = await callApi<{ problem: ProblemHistory | null }>(`/problems/by-slug/${encodeURIComponent(slug)}`).catch(() => null);
  const problem = res?.ok ? res.data?.problem : null;
  if (!problem || verdictShowing || currentSlug() !== slug) return;
  root.render(<HistoryPopup problem={problem} onClose={() => !verdictShowing && root?.render(null)} />);
}

// Wait for body to be available to inject shadow root
const interval = setInterval(() => {
  if (document.body) {
    clearInterval(interval);

    // Inject our UI container
    const container = document.createElement('div');
    container.id = 'lc-companion-root';
    // Use fixed positioning so it overlays nicely, or absolute if needed
    container.style.position = 'fixed';
    container.style.top = '0';
    container.style.left = '0';
    container.style.width = '100%';
    container.style.height = '100%';
    container.style.pointerEvents = 'none'; // let clicks pass through the overlay bg initially
    container.style.zIndex = '999999';
    document.body.appendChild(container);

    const shadowRoot = container.attachShadow({ mode: 'open' });

    const styleElement = document.createElement('style');
    styleElement.textContent = tailwindCss;
    shadowRoot.appendChild(styleElement);

    shadowMountPoint = document.createElement('div');
    shadowRoot.appendChild(shadowMountPoint);
    root = createRoot(shadowMountPoint);

    showHistory();
    // LeetCode moves between problems without reloading the page
    setInterval(showHistory, 1500);
  }
}, 100);

// Listen for the accepted and failed events from the main world interceptor
window.addEventListener('message', (event) => {
  if (event.source !== window) return; // only this page (the interceptor), never an embedded frame
  const type = event.data?.type;
  if ((type !== 'LC_COMPANION_ACCEPTED' && type !== 'LC_COMPANION_FAILED') || !root || !shadowMountPoint) return;

  verdictShowing = true;
  const closePopup = () => {
    verdictShowing = false;
    root?.render(null);
  };
  const payload = event.data.payload;
  root.render(type === 'LC_COMPANION_ACCEPTED'
    ? <Popup data={payload} onClose={closePopup} />
    : <FailedPopup data={payload} onClose={closePopup} />);
});
