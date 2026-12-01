/**
 * Species data: everything that makes one kind of fish look and move unlike
 * another lives here (PRD §7: tweakable values stay out of the code).
 *
 * Shape values are relative to the fish's total length (nose to tail tip = 1).
 * `size` is that total length in world units (1 ≈ 10 cm).
 *
 * @typedef {'stripe' | 'bars' | 'spots'} PatternType
 *
 * @typedef {object} FinSpec
 * @property {number} start   where the fin base begins, 0 nose … 1 tail end of the body
 * @property {number} end     where the fin base ends
 * @property {number} height  fin height
 * @property {number} sweep   how far back the fin tip trails
 * @property {number} peak    where along its base the fin is tallest (0…1)
 *
 * @typedef {object} Species
 * @property {string} id
 * @property {string} name     shown to visitors
 * @property {string} blurb    one line of personality, shown on the fish card
 * @property {number} count    fish in the tank at start
 * @property {[number, number]} size   total length range
 * @property {object} shape
 * @property {object} look
 * @property {object} swim
 * @property {object} boids  flocking personality (see sim/boids.js)
 * @property {{ groups: number, radius: number }} spawn  initial clusters (0 = scattered)
 */

/** @type {Species[]} */
export const species = [
  {
    id: 'neon-dart',
    name: 'Neon Dart',
    blurb: 'Never far from its school.',
    count: 170,
    size: [0.35, 0.45],
    shape: {
      bodyLength: 0.8, // body share of total length; the tail fin fills the rest
      height: 0.21,
      width: 0.12,
      maxAt: 0.36, // where the body is thickest (0 nose … 1 tail end)
      nose: 0.7, // < 1 rounds the head, > 1 points it
      peduncle: 0.24, // thickness where the tail fin attaches, relative to the max
      arch: 0.12, // back more curved than the belly
      stations: 16,
      radialSegments: 10,
      tail: { spread: 0.12, fork: 0.55 },
      dorsal: { start: 0.46, end: 0.6, height: 0.07, sweep: 0.05, peak: 0.3 },
      anal: { start: 0.6, end: 0.78, height: 0.05, sweep: 0.03, peak: 0.25 },
      pectoral: { at: 0.27, size: 0.08 },
      eye: { at: 0.12, y: 0.25, size: 0.04 },
    },
    look: {
      pattern: 'stripe',
      // stripe: [height on the flank (-1 belly … 1 back), half width, softness, where the warm rear half starts]
      patternParams: [0.2, 0.1, 0.06, 0.44],
      back: '#33506e',
      belly: '#e4ecf0',
      accent: '#3fe6ff', // the neon stripe
      accent2: '#ff3d3d', // lower rear half
      fin: '#b9c7cd',
      finTip: '#eef6f8',
      iris: '#d8e3e6',
      signature: '#3fe6ff', // the species' color in the UI (fish card, panels)
      glow: 0.9, // the stripe emits light
      finGlow: 0.2,
      roughness: 0.35,
    },
    swim: {
      amplitude: 0.08, // tail sweep, in body lengths
      waveNumber: 5.5, // how much of a wave fits along the body
      stiffness: 2, // higher keeps the front rigid, only the rear moves
      baseFrequency: 10, // wag rate when hovering, radians per second
      speedFrequency: 8, // extra wag rate at full speed
      pectoralFlap: 0.025,
    },
    variation: { hue: 0.02, lightness: 0.12 },
    // Tight, synchronized school high in the water; quick and twitchy.
    boids: {
      cruiseSpeed: 0.9, // world units per second (1 ≈ 10 cm)
      minSpeed: 0.3,
      maxSpeed: 2.2,
      maxForce: 3, // steering acceleration budget
      turnRate: 240, // degrees per second
      perception: 1.0, // how far a fish sees its neighbors
      separation: 0.28, // personal space
      separationWeight: 2.5,
      alignmentWeight: 1.25,
      cohesionWeight: 1.2,
      wanderWeight: 0.45,
      depth: [0.45, 0.85], // preferred band, 0 = sand … 1 = surface
      bankFactor: 0.15, // roll per unit of yaw rate
      maxBank: 35, // degrees
      maxPitch: 30, // degrees
      foodSense: 3.5, // how far away a pellet gets noticed
      foodWeight: 2.5, // how hard it goes for it
      skittish: 1.2, // fear from a knock on the glass, relative to other species
      calmTime: 2.5, // seconds for fear to fade to about a third
    },
    spawn: { groups: 3, radius: 1.0 },
  },
  {
    id: 'ember-barb',
    name: 'Ember Barb',
    blurb: 'Always first to the food.',
    count: 90,
    size: [0.55, 0.75],
    shape: {
      bodyLength: 0.78,
      height: 0.36,
      width: 0.16,
      maxAt: 0.4,
      nose: 0.6,
      peduncle: 0.24,
      arch: 0.28,
      stations: 18,
      radialSegments: 12,
      tail: { spread: 0.17, fork: 0.4 },
      dorsal: { start: 0.34, end: 0.56, height: 0.14, sweep: 0.06, peak: 0.25 },
      anal: { start: 0.6, end: 0.77, height: 0.08, sweep: 0.04, peak: 0.3 },
      pectoral: { at: 0.3, size: 0.09 },
      eye: { at: 0.13, y: 0.28, size: 0.045 },
    },
    look: {
      pattern: 'bars',
      // bars: [bars per body length, half width (of one period), softness, offset]
      patternParams: [4.2, 0.11, 0.04, 0.2],
      back: '#c56d22',
      belly: '#f5d98b',
      accent: '#1d1612',
      accent2: '#e2401f',
      fin: '#e8a23a',
      finTip: '#e2401f',
      iris: '#e9c46a',
      signature: '#ef8a2c',
      glow: 0,
      finGlow: 0.25,
      roughness: 0.45,
    },
    swim: {
      amplitude: 0.1,
      waveNumber: 4.5,
      stiffness: 1.8,
      baseFrequency: 7,
      speedFrequency: 6,
      pectoralFlap: 0.03,
    },
    variation: { hue: 0.025, lightness: 0.14 },
    // Looser groups in mid-water, steady swimmers.
    boids: {
      cruiseSpeed: 0.75,
      minSpeed: 0.25,
      maxSpeed: 1.8,
      maxForce: 2.4,
      turnRate: 200,
      perception: 1.3,
      separation: 0.5,
      separationWeight: 2.2,
      alignmentWeight: 1.1,
      cohesionWeight: 0.8,
      wanderWeight: 0.4,
      depth: [0.25, 0.65],
      bankFactor: 0.2,
      maxBank: 35,
      maxPitch: 30,
      foodSense: 4.5, // greedy: notices food from far and races for it
      foodWeight: 3.2,
      skittish: 0.9,
      calmTime: 2,
    },
    spawn: { groups: 3, radius: 1.5 },
  },
  {
    id: 'moon-disc',
    name: 'Moon Disc',
    blurb: 'Takes its time, every time.',
    count: 40,
    size: [0.75, 1.0],
    shape: {
      bodyLength: 0.7,
      height: 0.5,
      width: 0.1,
      maxAt: 0.38,
      nose: 0.9,
      peduncle: 0.14,
      arch: 0.1,
      stations: 20,
      radialSegments: 12,
      tail: { spread: 0.18, fork: -0.15 },
      // Long sails, tallest near the front, trailing far back like scythes.
      dorsal: { start: 0.28, end: 0.8, height: 0.32, sweep: 0.42, peak: 0.18 },
      anal: { start: 0.36, end: 0.82, height: 0.28, sweep: 0.4, peak: 0.2 },
      pectoral: { at: 0.32, size: 0.08 },
      eye: { at: 0.15, y: 0.3, size: 0.04 },
    },
    look: {
      pattern: 'spots',
      // spots: [cells per body length, spot radius (cell units), softness, unused]
      patternParams: [16, 0.2, 0.06, 0],
      back: '#8d93b8',
      belly: '#eef0f8',
      accent: '#2b2546',
      accent2: '#2b2546',
      fin: '#b3acd9',
      finTip: '#f3f1ff',
      iris: '#c94a3a',
      signature: '#b9b2e6',
      glow: 0,
      finGlow: 0.3,
      roughness: 0.3,
    },
    swim: {
      amplitude: 0.06,
      waveNumber: 3,
      stiffness: 2.8,
      baseFrequency: 4,
      speedFrequency: 3,
      pectoralFlap: 0.02,
    },
    variation: { hue: 0.03, lightness: 0.1 },
    // Slow and stately, barely schooling, wide lazy turns low in the tank.
    boids: {
      cruiseSpeed: 0.4,
      minSpeed: 0.12,
      maxSpeed: 1.0,
      maxForce: 1.2,
      turnRate: 90,
      perception: 1.8,
      separation: 1.0,
      separationWeight: 2,
      alignmentWeight: 0.5,
      cohesionWeight: 0.25,
      wanderWeight: 0.6,
      depth: [0.15, 0.6],
      bankFactor: 0.35,
      maxBank: 25,
      maxPitch: 20,
      foodSense: 3,
      foodWeight: 1.6,
      skittish: 0.6, // unflappable
      calmTime: 3.5,
    },
    spawn: { groups: 0, radius: 0 },
  },
];

/** Pattern names → shader switch value. */
export const PATTERN_IDS = { stripe: 0, bars: 1, spots: 2 };
