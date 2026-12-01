/**
 * Calls onResize with the element's CSS size whenever it changes.
 *
 * ResizeObserver catches layout changes (mobile URL bar, orientation flips);
 * the window listener catches devicePixelRatio changes (browser zoom, moving
 * the window to another monitor), which don't change the CSS box.
 *
 * @param {HTMLElement} element
 * @param {(size: { width: number, height: number }) => void} onResize
 * @returns {() => void} stop observing
 */
export function observeResize(element, onResize) {
  let lastWidth = 0;
  let lastHeight = 0;
  let lastRatio = 0;

  const check = () => {
    const width = element.clientWidth;
    const height = element.clientHeight;
    const ratio = window.devicePixelRatio || 1;

    // Hidden or not laid out yet: keep the previous size instead of a 0x0 buffer.
    if (width === 0 || height === 0) return;
    if (width === lastWidth && height === lastHeight && ratio === lastRatio) return;

    lastWidth = width;
    lastHeight = height;
    lastRatio = ratio;
    onResize({ width, height });
  };

  const observer = new ResizeObserver(check);
  observer.observe(element);
  window.addEventListener('resize', check);
  check();

  return () => {
    observer.disconnect();
    window.removeEventListener('resize', check);
  };
}
