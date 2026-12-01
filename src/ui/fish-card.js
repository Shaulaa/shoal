import gsap from 'gsap';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The small card shown while the camera follows a fish: its name, species
 * and one line of personality, with a button back to the whole tank.
 *
 * @param {{ onClose: () => void }} options
 */
export function createFishCard({ onClose }) {
  const root = document.createElement('section');
  root.className = 'fish-card';
  root.hidden = true;
  root.setAttribute('aria-label', 'Fish you are following');

  const swatch = document.createElement('span');
  swatch.className = 'fish-card__swatch';
  swatch.setAttribute('aria-hidden', 'true');

  const text = document.createElement('div');
  text.className = 'fish-card__text';
  const species = document.createElement('p');
  species.className = 'fish-card__species';
  const name = document.createElement('p');
  name.className = 'fish-card__name';
  const blurb = document.createElement('p');
  blurb.className = 'fish-card__blurb';
  text.append(species, name, blurb);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'fish-card__close';
  close.setAttribute('aria-label', 'Back to the whole tank');
  close.textContent = '×';
  close.addEventListener('click', onClose);

  // Announced to screen readers when the followed fish changes.
  const live = document.createElement('p');
  live.className = 'visually-hidden';
  live.setAttribute('aria-live', 'polite');

  root.append(swatch, text, close);
  document.body.append(root, live);

  let speciesName = '';

  return {
    /** @param {{ name: string, species: string, blurb: string, color: string, mood: string }} fish */
    show(fish) {
      speciesName = fish.species;
      species.textContent = `${fish.species} · ${fish.mood}`;
      name.textContent = fish.name;
      blurb.textContent = fish.blurb;
      swatch.style.color = fish.color;
      live.textContent = `Following ${fish.name}, a ${fish.species}.`;

      gsap.killTweensOf(root);
      root.hidden = false;
      gsap.fromTo(
        root,
        { y: 18, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: reducedMotion() ? 0 : 0.4, ease: 'power3.out' },
      );
    },

    /** Updates the live mood (hungry, stalking…) of the fish being followed. */
    setMood(mood) {
      const text = `${speciesName} · ${mood}`;
      if (species.textContent !== text) species.textContent = text;
    },

    hide() {
      if (root.hidden) return;
      live.textContent = 'Back to the whole tank.';
      gsap.killTweensOf(root);
      gsap.to(root, {
        y: 12,
        autoAlpha: 0,
        duration: reducedMotion() ? 0 : 0.25,
        ease: 'power2.in',
        onComplete: () => {
          root.hidden = true;
        },
      });
    },
  };
}
