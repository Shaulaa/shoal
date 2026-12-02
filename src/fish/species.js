/**
 * Species data: everything that makes one kind of fish look and move unlike
 * another lives here (PRD §7: tweakable values stay out of the code).
 *
 * Shape values are relative to the fish's total length (nose to tail tip = 1).
 * `size` is that total length in world units (1 ≈ 10 cm).
 *
 * @typedef {'stripe' | 'bars' | 'spots' | 'diagonal' | 'nose'} PatternType
 *
 * @typedef {object} FinSpec
 * @property {number} start   where the fin base begins, 0 nose … 1 tail end of the body
 * @property {number} end     where the fin base ends
 * @property {number} height  fin height
 * @property {number} sweep   how far back the fin tip trails
 * @property {number} peak    where along its base the fin is tallest (0…1)
 *
 * @typedef {object} Behavior  a recurring episode on top of flocking (see sim/boids.js)
 * @property {'forage' | 'hover' | 'stalk'} type
 * @property {[number, number]} every     seconds between episodes
 * @property {[number, number]} duration  seconds an episode lasts
 *
 * @typedef {object} Species
 * @property {string} id
 * @property {string} name     shown to visitors
 * @property {string} blurb    one line of personality, shown on the fish card
 * @property {'prey' | 'predator'} role
 * @property {number} count    fish in the tank at start
 * @property {number} limit    most fish of this species the tank will hold
 * @property {number} addStep  fish added or removed per press in the panel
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
    role: 'prey',
    count: 130,
    limit: 200,
    addStep: 10,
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
      nightGlow: 1.6, // extra glow at night: the stripe stands out in the dark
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
      foodSense: 3.5, // how far away a pellet gets noticed (when hungry)
      foodWeight: 2.5, // how hard it goes for it
      skittish: 1.2, // fear from a knock on the glass, relative to other species
      predatorFear: 1, // fear of the predator
      calmTime: 2.5, // seconds for fear to fade to about a third
      hungerRate: 1 / 420, // hunger gained per second (0 full … 1 starving): ~7 min from full to starving
      begs: true, // hungry fish drift up towards the surface, where food lands
    },
    spawn: { groups: 3, radius: 1.0 },
  },
  {
    id: 'ember-barb',
    name: 'Ember Barb',
    blurb: 'Always first to the food.',
    role: 'prey',
    count: 70,
    limit: 120,
    addStep: 5,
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
    // Looser groups in mid-water, steady swimmers, greedy.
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
      foodSense: 4.5, // notices food from far and races for it
      foodWeight: 3.2,
      skittish: 0.9,
      predatorFear: 0.8,
      calmTime: 2,
      hungerRate: 1 / 480,
      begs: true,
    },
    spawn: { groups: 3, radius: 1.5 },
  },
  {
    id: 'moon-disc',
    name: 'Moon Disc',
    blurb: 'Takes its time, every time.',
    role: 'prey',
    count: 30,
    limit: 50,
    addStep: 2,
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
      predatorFear: 0.3, // too big to worry much
      calmTime: 3.5,
      hungerRate: 1 / 600,
      begs: true,
    },
    spawn: { groups: 0, radius: 0 },
  },
  {
    id: 'sand-sifter',
    name: 'Sand Sifter',
    blurb: 'Combs the sand for crumbs.',
    role: 'prey',
    count: 8,
    limit: 16,
    addStep: 1,
    size: [0.7, 0.9],
    shape: {
      bodyLength: 0.8,
      height: 0.2,
      width: 0.2, // as wide as tall: a flat-bellied bottom dweller
      maxAt: 0.3,
      nose: 0.5,
      peduncle: 0.28,
      arch: 0.5,
      stations: 18,
      radialSegments: 12,
      tail: { spread: 0.14, fork: 0.35 },
      dorsal: { start: 0.22, end: 0.4, height: 0.16, sweep: 0.08, peak: 0.25 },
      anal: { start: 0.65, end: 0.78, height: 0.06, sweep: 0.03, peak: 0.3 },
      pectoral: { at: 0.22, size: 0.12 },
      eye: { at: 0.1, y: 0.55, size: 0.035 },
    },
    look: {
      pattern: 'spots',
      // Big, soft mottles: camouflage against the sand.
      patternParams: [12, 0.28, 0.12, 0],
      back: '#8a7656',
      belly: '#e3d6b8',
      accent: '#4a3b28',
      accent2: '#4a3b28',
      fin: '#9c8a68',
      finTip: '#d9cba8',
      iris: '#d9c27a',
      signature: '#c9a66b',
      glow: 0,
      finGlow: 0.15,
      roughness: 0.6,
    },
    swim: {
      amplitude: 0.07,
      waveNumber: 3.5,
      stiffness: 1.6,
      baseFrequency: 5,
      speedFrequency: 5,
      pectoralFlap: 0.04,
    },
    variation: { hue: 0.02, lightness: 0.12 },
    // Bottom dweller: follows the sand, stops to root around, eats what sinks.
    boids: {
      cruiseSpeed: 0.35,
      minSpeed: 0.05,
      maxSpeed: 1.2,
      maxForce: 1.6,
      turnRate: 120,
      perception: 1.4,
      separation: 0.6,
      separationWeight: 2,
      alignmentWeight: 0.3,
      cohesionWeight: 0.25,
      wanderWeight: 0.7,
      depth: [0, 0.08],
      bankFactor: 0.15,
      maxBank: 15,
      maxPitch: 22,
      foodSense: 3,
      foodWeight: 2.2,
      foodAt: 'bottom', // only goes for pellets that reach the sand
      skittish: 0.5,
      predatorFear: 0.3, // stays flat on the bottom instead
      calmTime: 2.5,
      hungerRate: 1 / 500,
      begs: false,
      hugsFloor: 0.12, // swims this far above the sand
      graze: 1 / 90, // hunger it works off per second while rooting in the sand
      behavior: { type: 'forage', every: [3, 8], duration: [1.5, 3.5] },
    },
    spawn: { groups: 2, radius: 1.0 },
  },
  {
    id: 'velvet-loner',
    name: 'Velvet Loner',
    blurb: 'Keeps to itself, thank you.',
    role: 'prey',
    count: 3,
    limit: 6,
    addStep: 1,
    size: [0.9, 1.05],
    shape: {
      bodyLength: 0.74,
      height: 0.44,
      width: 0.14,
      maxAt: 0.42,
      nose: 0.75,
      peduncle: 0.2,
      arch: 0.2,
      stations: 20,
      radialSegments: 12,
      tail: { spread: 0.17, fork: -0.2 },
      dorsal: { start: 0.42, end: 0.72, height: 0.12, sweep: 0.12, peak: 0.5 },
      anal: { start: 0.3, end: 0.78, height: 0.14, sweep: 0.12, peak: 0.3 },
      pectoral: { at: 0.3, size: 0.1 },
      eye: { at: 0.14, y: 0.3, size: 0.04 },
    },
    look: {
      pattern: 'diagonal',
      // diagonal: [stripes per body length, half width (of one period), softness, slant]
      patternParams: [6, 0.14, 0.05, 0.8],
      back: '#2c3f8f',
      belly: '#7b8fd4',
      accent: '#e2573c',
      accent2: '#e2573c',
      fin: '#3b4fa8',
      finTip: '#e2573c',
      iris: '#f0c75e',
      signature: '#6f8cff',
      glow: 0,
      finGlow: 0.25,
      roughness: 0.25,
    },
    swim: {
      amplitude: 0.07,
      waveNumber: 3.2,
      stiffness: 2.4,
      baseFrequency: 4,
      speedFrequency: 4,
      pectoralFlap: 0.05, // fans its fins while hovering
    },
    variation: { hue: 0.03, lightness: 0.1 },
    // Solitary: no schooling, wide personal space, stop-and-hover among the plants.
    boids: {
      cruiseSpeed: 0.3,
      minSpeed: 0.02,
      maxSpeed: 1.1,
      maxForce: 1.3,
      turnRate: 110,
      perception: 2.5,
      separation: 2.2, // a territory, really
      separationWeight: 1.6,
      alignmentWeight: 0,
      cohesionWeight: 0,
      wanderWeight: 0.9,
      depth: [0.35, 0.75],
      bankFactor: 0.25,
      maxBank: 20,
      maxPitch: 20,
      foodSense: 3,
      foodWeight: 1.8,
      skittish: 0.7,
      predatorFear: 0.5,
      calmTime: 3,
      hungerRate: 1 / 540,
      begs: false,
      behavior: { type: 'hover', every: [4, 9], duration: [2, 5] },
    },
    spawn: { groups: 0, radius: 0 },
  },
  {
    id: 'ruby-spark',
    name: 'Ruby Spark',
    blurb: 'Many fish, one mind.',
    role: 'prey',
    count: 80,
    limit: 160,
    addStep: 10,
    size: [0.22, 0.28],
    shape: {
      bodyLength: 0.8,
      height: 0.2,
      width: 0.11,
      maxAt: 0.36,
      nose: 0.75,
      peduncle: 0.24,
      arch: 0.1,
      stations: 12,
      radialSegments: 8,
      tail: { spread: 0.12, fork: 0.6 },
      dorsal: { start: 0.46, end: 0.58, height: 0.07, sweep: 0.05, peak: 0.3 },
      anal: { start: 0.6, end: 0.76, height: 0.05, sweep: 0.03, peak: 0.25 },
      pectoral: { at: 0.27, size: 0.07 },
      eye: { at: 0.12, y: 0.25, size: 0.05 },
    },
    look: {
      pattern: 'nose',
      // nose: [how far back the red head reaches, tail band count, band softness, unused]
      patternParams: [0.24, 3, 0.08, 0],
      back: '#b9c4b0',
      belly: '#eef2ec',
      accent: '#e3342f', // red head
      accent2: '#141414', // tail bands
      fin: '#dfe6e0',
      finTip: '#f7f7f2',
      iris: '#e3342f',
      signature: '#ff5a4f',
      glow: 0,
      nightGlow: 0.8, // the red head glows after dark
      finGlow: 0.2,
      roughness: 0.3,
    },
    swim: {
      amplitude: 0.09,
      waveNumber: 6,
      stiffness: 2,
      baseFrequency: 13,
      speedFrequency: 9,
      pectoralFlap: 0.02,
    },
    variation: { hue: 0.015, lightness: 0.1 },
    // The tightest school in the tank: almost no personal space, all turning together.
    boids: {
      cruiseSpeed: 1.0,
      minSpeed: 0.35,
      maxSpeed: 2.4,
      maxForce: 3.6,
      turnRate: 300,
      perception: 0.75,
      separation: 0.16,
      separationWeight: 2.6,
      alignmentWeight: 2,
      cohesionWeight: 1.8,
      wanderWeight: 0.15,
      depth: [0.3, 0.7],
      bankFactor: 0.12,
      maxBank: 35,
      maxPitch: 30,
      foodSense: 3.5,
      foodWeight: 2.6,
      skittish: 1.4,
      predatorFear: 1.3, // the smallest, the most nervous
      calmTime: 2,
      hungerRate: 1 / 400,
      begs: true,
    },
    spawn: { groups: 1, radius: 0.9 },
  },
  {
    id: 'shadowfin',
    name: 'Shadowfin',
    blurb: 'All bark, no bite. Really.',
    role: 'predator',
    count: 1,
    limit: 1,
    addStep: 1,
    size: [1.9, 2.0],
    shape: {
      bodyLength: 0.82,
      height: 0.2,
      width: 0.13,
      maxAt: 0.4,
      nose: 1.3, // long pointed snout
      peduncle: 0.3,
      arch: 0.15,
      stations: 22,
      radialSegments: 14,
      tail: { spread: 0.13, fork: 0.25 },
      // Fins set far back, pike-style.
      dorsal: { start: 0.62, end: 0.78, height: 0.08, sweep: 0.06, peak: 0.4 },
      anal: { start: 0.64, end: 0.8, height: 0.07, sweep: 0.05, peak: 0.35 },
      pectoral: { at: 0.25, size: 0.07 },
      eye: { at: 0.08, y: 0.35, size: 0.022 },
    },
    look: {
      pattern: 'spots',
      patternParams: [17, 0.2, 0.22, 0], // small, soft mottling rather than polka dots
      back: '#2e3a33',
      belly: '#9fa89a',
      accent: '#1b231e',
      accent2: '#1b231e',
      fin: '#3d4a40',
      finTip: '#6f7d6c',
      iris: '#e8b030',
      signature: '#8fae95',
      glow: 0,
      finGlow: 0.1,
      roughness: 0.35,
    },
    swim: {
      amplitude: 0.05,
      waveNumber: 3,
      stiffness: 2.2,
      baseFrequency: 3,
      speedFrequency: 6,
      pectoralFlap: 0.015,
    },
    variation: { hue: 0.01, lightness: 0.05 },
    // Patrols slowly, now and then stalks a fish and lunges. Never catches anything.
    boids: {
      cruiseSpeed: 0.4,
      minSpeed: 0.15,
      maxSpeed: 1.5,
      maxForce: 1.4,
      turnRate: 55,
      perception: 1.5,
      separation: 0.5,
      separationWeight: 0.8,
      alignmentWeight: 0,
      cohesionWeight: 0,
      wanderWeight: 0.5,
      depth: [0.25, 0.7],
      bankFactor: 0.3,
      maxBank: 25,
      maxPitch: 15,
      foodSense: 0, // ignores pellets
      foodWeight: 0,
      skittish: 0, // fearless
      predatorFear: 0,
      calmTime: 1,
      hungerRate: 0,
      begs: false,
      scareRadius: 3.2, // small fish this close start to worry
      // How alarming it is while patrolling / stalking / lunging. Stalking stays
      // low-key so it can get close enough for the lunge.
      menace: [0.5, 0.65, 1.4],
      behavior: {
        type: 'stalk',
        every: [10, 18],
        duration: [6, 9],
        stalkSpeed: 2.2, // × cruise speed while closing in
        lungeRange: 2.6, // lunges once its mark is this close
        lungeTime: 1.3,
      },
    },
    spawn: { groups: 0, radius: 0 },
  },
];

/** Pattern names → shader switch value. */
export const PATTERN_IDS = { stripe: 0, bars: 1, spots: 2, diagonal: 3, nose: 4 };
