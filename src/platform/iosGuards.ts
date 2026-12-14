/**
 * Stops iPad Safari's page-level gestures (pinch-zoom, rubber-band scroll, long-press
 * magnifier) from fighting the game's own touch controls.
 *
 * Elements (or their ancestors) marked `data-allow-scroll` keep native scrolling, for
 * scrollable UI panels such as the inventory.
 *
 * Returns a function that removes all listeners.
 */
export function installTouchGuards(doc: Document = document): () => void {
  const preventDefault = (e: Event): void => e.preventDefault();

  const onTouchMove = (e: TouchEvent): void => {
    // Pinch (2+ fingers) is always the game's, never the page's.
    if (e.touches.length > 1) {
      e.preventDefault();
      return;
    }
    const target = e.target;
    if (target instanceof Element && target.closest('[data-allow-scroll]')) return;
    e.preventDefault();
  };

  const opts: AddEventListenerOptions = { passive: false };
  // Safari-only gesture events (pinch / rotate).
  doc.addEventListener('gesturestart', preventDefault, opts);
  doc.addEventListener('gesturechange', preventDefault, opts);
  doc.addEventListener('gestureend', preventDefault, opts);
  doc.addEventListener('touchmove', onTouchMove, opts);
  doc.addEventListener('dblclick', preventDefault, opts);
  doc.addEventListener('contextmenu', preventDefault, opts);

  return () => {
    doc.removeEventListener('gesturestart', preventDefault);
    doc.removeEventListener('gesturechange', preventDefault);
    doc.removeEventListener('gestureend', preventDefault);
    doc.removeEventListener('touchmove', onTouchMove);
    doc.removeEventListener('dblclick', preventDefault);
    doc.removeEventListener('contextmenu', preventDefault);
  };
}
