/**
 * On Netlify's free plan every page gets a "Powered by Netlify" badge, an
 * iframe fixed to the bottom-right corner that the page's CSS can't move.
 * While it's there, `html.nl-badge` sets --badge-clear in style.css so the
 * controls that would sit underneath it move up. No badge, no change.
 */
export function watchNetlifyBadge(): void {
  const update = () =>
    document.documentElement.classList.toggle("nl-badge", document.getElementById("nl-badge-frame") !== null);
  new MutationObserver(update).observe(document.body, { childList: true });
  update();
}
