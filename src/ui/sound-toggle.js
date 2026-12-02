const SPEAKER = '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>';
const WAVES = '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';
const MUTED = '<path d="M16.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';

/**
 * Round speaker button for the ambient sound. Off by default.
 *
 * @param {{ onChange: (wanted: boolean) => boolean }} options onChange gets the state the
 *   visitor asked for and returns the state that actually resulted (no Web Audio → false)
 */
export function createSoundToggle({ onChange }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sound-toggle';
  button.setAttribute('aria-label', 'Ambient sound');
  button.title = 'Ambient sound';
  let on = false;

  function render() {
    button.setAttribute('aria-pressed', String(on));
    button.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${SPEAKER}${on ? WAVES : MUTED}</svg>`;
  }

  button.addEventListener('click', () => {
    on = onChange(!on);
    render();
  });

  render();
  document.body.append(button);
  return button;
}
