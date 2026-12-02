/**
 * Fades out the loading screen (static markup in index.html, so it shows
 * before any script runs) and removes it.
 *
 * @returns {Promise<void>} resolves once it's gone
 */
export function dismissLoader() {
  const loader = document.getElementById('loader');
  if (!loader) return Promise.resolve();

  return new Promise((resolve) => {
    let removed = false;
    const remove = () => {
      if (removed) return;
      removed = true;
      loader.remove();
      resolve();
    };
    loader.addEventListener('transitionend', remove, { once: true });
    // With reduced motion (or no transition support) transitionend never fires.
    const fallback = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1200;
    setTimeout(remove, fallback);
    loader.classList.add('loader--done');
  });
}
