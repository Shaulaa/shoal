/**
 * Central home for values that get tweaked often (PRD §7: don't hardcode).
 * The debug panel (?debug) edits this object live.
 *
 * Units: 1 world unit ≈ 10 cm. The tank stands on y = 0, centered on x/z,
 * with its front glass facing +z (towards the default camera).
 * Angles are in degrees here for readability; code converts them.
 */
export const config = {
  tank: {
    width: 12, // x, ~120 cm
    height: 6, // y, ~60 cm
    depth: 5, // z, ~50 cm
    glassThickness: 0.08,
    sandDepth: 0.8, // average sand height above the glass floor
    waterGap: 0.4, // distance from the water surface down from the top rim
    seed: 20261201, // same seed, same aquascape
  },

  scene: {
    background: '#040a0d', // the dark room around the tank
  },

  renderer: {
    // Upper bound for devicePixelRatio; the adaptive quality levels below may cap it lower.
    maxPixelRatio: 2,
    exposure: 1,
  },

  // Adaptive quality (core/quality.js). When the frame rate stays low, the
  // tank steps down one level at a time. Each level caps the pixel ratio, the
  // share of dust and bubbles drawn, and the fish population as a share of
  // each species' starting count (1 = the panel's full limits).
  quality: {
    adaptive: true,
    minFps: 45, // average below this sheds detail…
    climbFps: 57, // …and this high for `climbAfter` seconds tries the level above again
    climbAfter: 20,
    sampleSeconds: 2, // frame rate is averaged over windows this long
    settleSeconds: 2.5, // ignored after the start, a level change or a return to the tab
    minGain: 2, // fps a step down must win; two futile steps in a row are undone (battery-saver caps)
    levels: [
      { pixelRatio: 2, particles: 1, fish: 1 },
      { pixelRatio: 1.5, particles: 1, fish: 1 },
      { pixelRatio: 1.25, particles: 0.6, fish: 0.8 },
      { pixelRatio: 1, particles: 0.4, fish: 0.6 },
      { pixelRatio: 0.8, particles: 0.25, fish: 0.4 },
    ],
  },

  water: {
    color: '#1f7d8c', // haze color, the main "water color" knob
    density: 0.1, // haze per unit of water crossed
    depthDarkening: 0.07, // light falloff per unit below the surface
    rippleStrength: 0.35,
    causticStrength: 0.9, // extra lamp light in the brightest caustic lines (1 = double)
    causticScale: 0.85, // caustic cells per world unit
    causticSpeed: 0.6,
    causticResolution: 512, // px of the tileable caustic texture redrawn each frame
  },

  glass: {
    tint: '#2e5a4f',
    opacity: 0.04, // how much the glass dims the view looking straight through
    edgeColor: '#8fd0b8',
    edgeOpacity: 0.75,
  },

  // The room reflected in the glass and the water surface.
  room: {
    color: '#1a2327',
    lightColor: '#d9eef0',
    reflection: 1,
  },

  lighting: {
    lampColor: '#fff3dd',
    lampIntensity: 2.6,
    lampDirection: [0.25, 1, 0.35], // towards the lamp, from the tank center
    ambientSky: '#7cc6d4',
    ambientGround: '#3b3122',
    ambientIntensity: 0.55,
    shadows: true,
    shadowMapSize: 2048,
  },

  sand: {
    colorLight: '#e6d3a8',
    colorDark: '#a68a5f',
    slope: 0.5, // how much higher the back is than the front
    duneHeight: 0.22,
    rippleHeight: 0.03,
    segmentsPerUnit: 16,
    grain: 0.16,
    grainFrequency: 22,
  },

  hardscape: {
    rockDark: '#4b4741',
    rockLight: '#8c867b',
    moss: '#4f6b2c',
    mossAmount: 0.7,
    rockDetail: 14, // icosahedron subdivisions per rock
    coralDetail: 44,
    pebbleColors: ['#8a8378', '#b5aa96', '#5e5a52', '#d8d0c0', '#7a6650'],
  },

  seaweed: {
    swayStrength: 0.12, // tip displacement per unit of blade height
    swaySpeed: 1,
    currentAngle: 20, // direction of the slow current, degrees around y
    translucency: 0.45, // lamp light glowing through the blades
    // [root color, tip color]
    palettes: {
      green: ['#1f5221', '#9ad24f'],
      olive: ['#334018', '#c2c25c'],
      red: ['#561c16', '#e0673f'],
    },
  },

  // Global fish settings; per-species looks and motion live in fish/species.js.
  fish: {
    wallMargin: 0.25, // open water keeps this far from glass, sand and surface
  },

  // Simulation settings shared by all species; flocking personality per
  // species lives in fish/species.js (boids).
  sim: {
    timeScale: 1, // 0 pauses the fish
    avoidDistance: 0.9, // start steering away this far from glass, sand, surface and rocks
    lookAhead: 0.7, // seconds ahead a fish checks where it's heading
    avoidWeight: 1.2, // avoidance strength, in units of the species' max force
    fieldOfView: 300, // degrees; neighbors in the blind spot behind are ignored
    levelOut: 1.2, // pull towards swimming level
    depthPull: 0.6, // pull back into the species' preferred depth band
    biteReach: 0.08, // extra reach of a fish's mouth when grabbing a pellet
    startleRadius: 3.5, // fish within this distance of a knock get scared
    fleeWeight: 2.5, // strength of the dash away, in units of max force
    panicSpeed: 1.2, // extra cruise speed at full fear (1.2 = +120%)
    fearContagion: 0.6, // share of a scared mate's fear a fish picks up
    hungerScale: 1, // speeds up or slows down every species' hunger
    nutrition: 0.35, // hunger one pellet takes away
    fullBelow: 0.12, // fish this full ignore food
    begLift: 0.25, // how far up a starving fish's depth band moves (share of the water column)
    nightTightness: 0.7, // extra alignment and cohesion at full night (0.7 = +70%)
    nightCalm: 0.25, // slower cruising at full night
  },

  // Light shafts, bubbles, specks and the day/night cycle (fx/atmosphere.js).
  // Daytime looks come from the sections above; `night` holds what they fade to.
  atmosphere: {
    followClock: true, // use the visitor's local time of day
    hour: 12, // time of day used when followClock is off (debug)
    dawn: [5.5, 7.5], // hours: night → day
    dusk: [18, 20.5], // hours: day → night
    rays: { count: 9, strength: 0.32, moonStrength: 0.05, color: '#cfe9e6' },
    bubbles: { streamCount: 60, trickleCount: 9 },
    dust: { count: 450, size: [0.012, 0.028], brightness: 0.9, color: '#d8efe9' },
    night: {
      lampColor: '#8aa6e0', // moonlight
      lampIntensity: 0.4,
      ambientSky: '#29466f',
      ambientIntensity: 0.2,
      waterColor: '#0a2c40',
      backdropTop: '#123a57',
      backdropBottom: '#030f18',
      roomLight: 0.12, // reflections of the room's lights, relative to day
      glassTint: 0.25, // glass edge tint, relative to day
      seaweedTranslucency: 0.1,
      dustBrightness: 0.35,
      bubbleBrightness: 0.55,
    },
  },

  food: {
    pelletsPerDrop: 6,
    spread: 0.3, // pinch radius on the surface
    pelletRadius: 0.05,
    floatTime: 0.7, // seconds afloat before sinking (randomized per pellet)
    sinkSpeed: 0.22, // units per second
    wobble: 0.07, // sideways sway while sinking
    wobbleFrequency: 2.3, // radians per second
    restLifetime: 25, // seconds an uneaten pellet stays on the bottom
    maxPellets: 90,
    color: '#c27a35',
  },

  interact: {
    tapMaxMove: 8, // px a pointer may move and still count as a tap (not a drag)
    tapMaxDuration: 450, // ms
    fishPickRadius: { mouse: 10, touch: 24 }, // px of slack around a fish when tapping it
    followDistance: 3.2, // camera distance from a followed fish, in body lengths…
    followMinDistance: 1.6, // …but never closer than this
    followSmoothing: 5, // how quickly the camera catches up with the fish (per second)
    transition: 1.1, // seconds for camera moves into and out of follow mode
  },

  // First-visit tips (ui/onboarding.js): feed, knock, follow. Shown once per browser.
  onboarding: {
    enabled: true,
    delay: 1.2, // seconds after the tank appears before the first tip
    stepSeconds: 10, // a tip nobody acts on moves on by itself after this long
    gap: 0.8, // seconds between tips
  },

  audio: {
    effects: true, // knock and plop sounds on interaction
    volume: 0.5,
    ambientVolume: 0.4, // water and bubbles; off until the visitor turns it on
  },

  surroundings: {
    backdropTop: '#3a9db3',
    backdropBottom: '#0a2b3d',
    cabinetColor: '#17120e',
  },

  camera: {
    fov: 40, // vertical FOV on landscape screens
    portraitFov: 58, // vertical FOV blended in on tall (portrait) screens
    near: 0.1,
    far: 200,

    // Default framing
    // 90 = level with the tank center, smaller = looking down. 70 keeps the lens
    // above the rim so the water surface is a real tap target for feeding.
    homePolar: 70,
    homeAzimuth: 0, // 0 = straight at the front glass
    fitPadding: 1.08, // breathing room around the tank when framing it
    // On portrait screens frame only this fraction of the tank width; fitting all
    // of it leaves a thin strip on phones. The sides are an orbit away.
    portraitWidthFit: 0.6,
    maxDistanceFactor: 1.6, // how far past the framing distance the user may zoom out

    // Orbit limits
    minAzimuth: -75,
    maxAzimuth: 75,
    minPolar: 8,
    maxPolar: 115, // hard cap; the sand-level clamp usually kicks in before this
    glassMargin: 0.35, // closest the lens may get to the outside of the glass
    floorMargin: 0.15, // the camera never drops below sand level + this

    // Feel
    damping: 0.08,
    rotateSpeed: 0.6,
    zoomSpeed: 0.8,
  },
};
