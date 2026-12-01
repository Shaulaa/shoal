/**
 * Calls `onTap` for quick, still presses (mouse click, finger tap, pen tap)
 * and ignores drags, so camera orbiting never triggers an interaction.
 * A gesture that ever had two pointers down (pinch) never counts as a tap.
 *
 * @param {HTMLElement} element
 * @param {{ tapMaxMove: number, tapMaxDuration: number }} settings
 * @param {(tap: { x: number, y: number, pointerType: string }) => void} onTap
 * @returns {() => void} stop listening
 */
export function listenForTaps(element, settings, onTap) {
  /** @type {Map<number, { x: number, y: number, time: number }>} */
  const down = new Map();
  let multiTouch = false;

  const onDown = (event) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return; // left button only
    down.set(event.pointerId, { x: event.clientX, y: event.clientY, time: performance.now() });
    if (down.size > 1) multiTouch = true;
  };

  const onUp = (event) => {
    const start = down.get(event.pointerId);
    down.delete(event.pointerId);
    const wasMulti = multiTouch;
    if (down.size === 0) multiTouch = false;
    if (!start || wasMulti) return;

    const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    if (moved > settings.tapMaxMove || performance.now() - start.time > settings.tapMaxDuration) return;

    const rect = element.getBoundingClientRect();
    onTap({ x: event.clientX - rect.left, y: event.clientY - rect.top, pointerType: event.pointerType });
  };

  const onCancel = (event) => {
    down.delete(event.pointerId);
    if (down.size === 0) multiTouch = false;
  };

  element.addEventListener('pointerdown', onDown);
  element.addEventListener('pointerup', onUp);
  element.addEventListener('pointercancel', onCancel);
  return () => {
    element.removeEventListener('pointerdown', onDown);
    element.removeEventListener('pointerup', onUp);
    element.removeEventListener('pointercancel', onCancel);
  };
}
