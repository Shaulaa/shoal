import gsap from 'gsap';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** "Neon Dart" → "Neon Darts" (all current names pluralize with an s). */
const plural = (name, n) => (n === 1 ? name : `${name}s`);

/**
 * Fish counter and "add fish" panel. Collapsed, it's a strip of per-species
 * counts; open, each species gets a row with − / + buttons, capped at its limit.
 *
 * @param {{
 *   species: import('../fish/species.js').Species[],
 *   countOf: (s: number) => number,
 *   limitOf: (s: number) => number,
 *   onAdd: (s: number, n: number) => void,
 *   onRemove: (s: number, n: number) => void,
 * }} options
 */
export function createSpeciesPanel({ species, countOf, limitOf, onAdd, onRemove }) {
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const root = el('aside', 'species-panel');
  root.setAttribute('aria-label', 'Fish in the tank');

  // --- Collapsed: one chip per species ---------------------------------------
  const toggle = el('button', 'species-panel__toggle');
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'species-panel-body');
  const chips = species.map((s) => {
    const chip = el('span', 'species-chip');
    chip.style.color = s.look.signature;
    const dot = el('span', 'species-chip__dot');
    const count = el('span', 'species-chip__count');
    chip.append(dot, count);
    chip.title = s.name;
    return { chip, count };
  });
  const chipRow = el('span', 'species-panel__chips');
  chipRow.setAttribute('aria-hidden', 'true');
  chips.forEach(({ chip }) => chipRow.append(chip));
  const plus = el('span', 'species-panel__plus', '+');
  plus.setAttribute('aria-hidden', 'true');
  const toggleLabel = el('span', 'visually-hidden');
  toggle.append(chipRow, plus, toggleLabel);

  // --- Open: a row per species -------------------------------------------------
  const body = el('div', 'species-panel__body');
  body.id = 'species-panel-body';
  body.hidden = true;
  const header = el('div', 'species-panel__header');
  const title = el('h2', 'species-panel__title', 'Add fish');
  const total = el('span', 'species-panel__total');
  header.append(title, total);
  const list = el('ul', 'species-panel__list');

  const rows = species.map((s, index) => {
    const step = s.addStep;
    const row = el('li', 'species-row');
    row.style.color = s.look.signature;
    const swatch = el('span', 'species-row__swatch');
    swatch.setAttribute('aria-hidden', 'true');
    const text = el('span', 'species-row__text');
    text.append(el('span', 'species-row__name', s.name), el('span', 'species-row__blurb', s.blurb));
    const count = el('span', 'species-row__count');
    const current = el('strong');
    const cap = el('span', 'species-row__limit');
    count.append(current, cap);

    const minus = el('button', 'species-row__button', '−');
    minus.type = 'button';
    minus.setAttribute('aria-label', `Remove ${step} ${plural(s.name, step)}`);
    minus.addEventListener('click', () => onRemove(index, step));
    const add = el('button', 'species-row__button species-row__button--add', step > 1 ? `+${step}` : '+');
    add.type = 'button';
    add.setAttribute('aria-label', `Add ${step} ${plural(s.name, step)}`);
    add.addEventListener('click', () => onAdd(index, step));

    row.append(swatch, text, count, minus, add);
    list.append(row);
    return { current, cap, minus, add };
  });

  body.append(header, list);
  root.append(toggle, body);

  const live = el('p', 'visually-hidden');
  live.setAttribute('aria-live', 'polite');
  root.append(live);
  document.body.append(root);

  function setOpen(open) {
    if (open === !body.hidden) return;
    toggle.setAttribute('aria-expanded', String(open));
    gsap.killTweensOf(body);
    if (open) {
      body.hidden = false;
      gsap.fromTo(body, { y: -8, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: reducedMotion() ? 0 : 0.25, ease: 'power2.out' });
    } else {
      gsap.to(body, {
        y: -6,
        autoAlpha: 0,
        duration: reducedMotion() ? 0 : 0.18,
        ease: 'power2.in',
        onComplete: () => {
          body.hidden = true;
        },
      });
    }
  }

  toggle.addEventListener('click', () => setOpen(body.hidden));
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !body.hidden) setOpen(false);
  });

  /** Re-reads every count. */
  function refresh() {
    let sum = 0;
    species.forEach((s, i) => {
      const n = countOf(i);
      const limit = limitOf(i);
      sum += n;
      chips[i].count.textContent = String(n);
      rows[i].current.textContent = String(n);
      rows[i].cap.textContent = ` / ${limit}`;
      rows[i].minus.disabled = n === 0;
      rows[i].add.disabled = n >= limit;
    });
    total.textContent = `${sum} fish`;
    toggleLabel.textContent = `${sum} fish in the tank. Open the panel to add or remove fish.`;
  }

  refresh();

  return {
    refresh,
    /** Tells screen readers what just changed. */
    announce(message) {
      live.textContent = message;
    },
    close: () => setOpen(false),
    get open() {
      return !body.hidden;
    },
  };
}
