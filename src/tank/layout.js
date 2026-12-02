/**
 * The aquascape composition. Positions are fractions of the inner tank:
 *   u: -0.5 (left glass) … 0.5 (right glass)
 *   v: -0.5 (back glass) … 0.5 (front glass)
 * Sizes are world units (1 ≈ 10 cm). The seeded RNG only adds jitter and
 * shape variation on top, so the composition stays intentional:
 * main hardscape on the left third, a smaller group on the right third,
 * tall plants framing the back, open water front and center for the fish.
 */
export const layout = {
  rocks: [
    // Main group (left third)
    { u: -0.25, v: -0.2, radius: 1.25, squash: [1.15, 1.0, 0.9] },
    { u: -0.35, v: -0.04, radius: 0.8, squash: [1.1, 0.75, 1.0] },
    { u: -0.14, v: -0.04, radius: 0.55, squash: [1.25, 0.7, 1.0] },
    // Secondary group (right third)
    { u: 0.27, v: -0.26, radius: 0.95, squash: [1.0, 1.2, 0.85] },
    { u: 0.37, v: -0.1, radius: 0.6, squash: [1.25, 0.7, 1.0] },
    // Accent stones
    { u: 0.06, v: 0.24, radius: 0.32, squash: [1.3, 0.6, 1.0] },
    { u: -0.43, v: 0.27, radius: 0.28, squash: [1.2, 0.65, 1.1] },
  ],

  corals: [
    { type: 'brain', u: -0.07, v: -0.16, radius: 0.55, color: '#d58a70' },
    { type: 'brain', u: 0.16, v: -0.06, radius: 0.4, color: '#c37aa6' },
    { type: 'knob', u: 0.3, v: 0.06, radius: 0.5, color: '#e3a24f' },
    { type: 'knob', u: -0.38, v: -0.33, radius: 0.45, color: '#9a7fd6' },
  ],

  seaweed: [
    // Tall background stands
    { u: -0.45, v: -0.38, radius: 0.55, count: 13, height: [3.2, 4.4], palette: 'green' },
    { u: -0.12, v: -0.4, radius: 0.5, count: 9, height: [2.6, 3.8], palette: 'olive' },
    { u: 0.1, v: -0.42, radius: 0.45, count: 8, height: [2.8, 4.0], palette: 'green' },
    { u: 0.44, v: -0.36, radius: 0.55, count: 12, height: [3.0, 4.2], palette: 'green' },
    // Midground accents
    { u: 0.2, v: -0.24, radius: 0.3, count: 6, height: [1.4, 2.3], palette: 'red' },
    { u: -0.24, v: 0.02, radius: 0.25, count: 5, height: [1.0, 1.7], palette: 'olive' },
    // Low clumps near the front corners
    { u: -0.46, v: 0.12, radius: 0.3, count: 6, height: [0.9, 1.6], palette: 'green' },
    { u: 0.46, v: 0.2, radius: 0.28, count: 5, height: [0.8, 1.4], palette: 'red' },
  ],

  pebbles: {
    count: 80,
    nearRocks: 0.65, // share of pebbles scattered around rock bases
  },

  // Air stone tucked behind the right-hand rocks; its bubbles rise over them.
  aerator: { u: 0.33, v: -0.45 },
  // Rocks (indices into `rocks`) that leak a thin trickle of bubbles from the top.
  bubblingRocks: [0, 3],
};
