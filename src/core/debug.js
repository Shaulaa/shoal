import GUI from 'lil-gui';
import { Box3, Box3Helper, Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three';
// stats.js, as shipped with three (same mrdoob library, ES module build).
import Stats from 'three/addons/libs/stats.module.js';

/** Window for the averaged FPS readout, in milliseconds. */
const FPS_WINDOW_MS = 2000;

/**
 * Debug overlay for `?debug`: stats.js FPS/MS meter plus a lil-gui panel.
 * Loaded through a dynamic import so none of it ships in the normal bundle path.
 *
 * @param {{
 *   renderer: import('three').WebGLRenderer,
 *   scene: import('three').Scene,
 *   loop: ReturnType<typeof import('./loop.js').createLoop>,
 *   cameraRig: ReturnType<typeof import('./camera.js').createCameraRig>,
 *   tank: ReturnType<typeof import('../tank/index.js').createTank>,
 *   fish: ReturnType<typeof import('../fish/index.js').createFish>,
 *   interactions: ReturnType<typeof import('../interact/index.js').createInteractions>,
 *   atmosphere: ReturnType<typeof import('../fx/atmosphere.js').createAtmosphere>,
 *   quality: ReturnType<typeof import('./quality.js').createQuality>,
 *   onboarding: ReturnType<typeof import('../ui/onboarding.js').createOnboarding>,
 *   config: typeof import('../config.js').config,
 *   refreshViewport: () => void,
 * }} deps
 */
export function setupDebug({
  renderer,
  scene,
  loop,
  cameraRig,
  tank,
  fish,
  interactions,
  atmosphere,
  quality,
  onboarding,
  config,
  refreshViewport,
}) {
  const stats = new Stats();
  stats.dom.classList.add('debug-stats');
  document.body.appendChild(stats.dom);
  // Bracket the whole frame so the MS panel shows real CPU time per frame.
  loop.on('frameStart', () => stats.begin());

  const perf = { fps: 0, frameMs: 0, drawCalls: 0, triangles: 0, pixelRatio: 0 };
  let windowStart = performance.now();
  let windowFrames = 0;

  loop.on('frameEnd', () => {
    stats.end();

    const { render } = renderer.info;
    perf.drawCalls = render.calls;
    perf.triangles = render.triangles;
    perf.pixelRatio = Number(renderer.getPixelRatio().toFixed(2));

    windowFrames++;
    const now = performance.now();
    const elapsed = now - windowStart;
    if (elapsed >= FPS_WINDOW_MS) {
      perf.fps = Math.round((windowFrames * 1000) / elapsed);
      perf.frameMs = Number((elapsed / windowFrames).toFixed(2));
      windowStart = now;
      windowFrames = 0;
    }
  });

  const gui = new GUI({ title: 'Shoal debug' });
  // Scroll inside the panel rather than covering the sound button in the corner below it.
  gui.domElement.style.maxHeight = 'calc(100dvh - 84px)';
  gui.domElement.style.overflowY = 'auto';
  // On phones the panel would cover the tank; start collapsed (tap the title to open).
  if (window.matchMedia('(max-width: 600px)').matches) gui.close();

  const perfFolder = gui.addFolder('Performance');
  perfFolder.add(perf, 'fps').name('avg fps (2s)').listen().disable();
  perfFolder.add(perf, 'frameMs').name('avg frame ms').listen().disable();
  perfFolder.add(perf, 'drawCalls').name('draw calls').listen().disable();
  perfFolder.add(perf, 'triangles').listen().disable();
  perfFolder.add(perf, 'pixelRatio').name('pixel ratio').listen().disable();
  perfFolder
    .add(config.renderer, 'maxPixelRatio', 0.5, 3, 0.25)
    .name('max pixel ratio')
    .onChange(refreshViewport);

  // Adaptive quality: what it decided, and a way to pin a level by hand.
  const qualityView = {
    get level() {
      return `${quality.level}${quality.locked ? ' (locked)' : ''}`;
    },
    pin: quality.level,
  };
  perfFolder.add(qualityView, 'level').name('quality level').listen().disable();
  perfFolder.add(config.quality, 'adaptive').name('adaptive quality').listen();
  perfFolder
    .add(qualityView, 'pin', Object.fromEntries(config.quality.levels.map((_, i) => [`${i}`, i])))
    .name('pin level')
    .onChange((index) => quality.force(index));

  const cam = config.camera;
  const camFolder = gui.addFolder('Camera');
  const applyCamera = () => cameraRig.applySettings();
  camFolder.add(cam, 'fov', 20, 80, 1).name('fov (landscape)').onChange(applyCamera);
  camFolder.add(cam, 'portraitFov', 20, 90, 1).name('fov (portrait)').onChange(applyCamera);
  camFolder.add(cam, 'minAzimuth', -180, 0, 1).name('min azimuth°').onChange(applyCamera);
  camFolder.add(cam, 'maxAzimuth', 0, 180, 1).name('max azimuth°').onChange(applyCamera);
  camFolder.add(cam, 'minPolar', 0, 90, 1).name('min polar°').onChange(applyCamera);
  camFolder.add(cam, 'maxPolar', 90, 180, 1).name('max polar°').onChange(applyCamera);
  camFolder.add(cam, 'glassMargin', 0.05, 2, 0.05).name('glass margin').onChange(applyCamera);
  camFolder.add(cam, 'floorMargin', 0, 2, 0.05).name('floor margin').onChange(applyCamera);
  camFolder.add(cam, 'maxDistanceFactor', 1, 3, 0.05).name('max zoom-out').onChange(applyCamera);
  camFolder.add(cam, 'damping', 0.01, 0.3, 0.01).onChange(applyCamera);
  camFolder.add(cam, 'rotateSpeed', 0.1, 2, 0.05).name('rotate speed').onChange(applyCamera);
  camFolder.add(cam, 'zoomSpeed', 0.1, 3, 0.05).name('zoom speed').onChange(applyCamera);
  camFolder.add(cameraRig.controls, 'autoRotate').name('auto rotate');
  camFolder.add({ reset: () => cameraRig.reset() }, 'reset').name('reset camera');

  camFolder.close();

  const apply = tank.applySettings;

  const waterFolder = gui.addFolder('Water');
  waterFolder.addColor(config.water, 'color').name('water color').onChange(apply.water);
  waterFolder.add(config.water, 'density', 0, 0.4, 0.005).name('haze density').onChange(apply.water);
  waterFolder.add(config.water, 'depthDarkening', 0, 0.3, 0.005).name('depth darkening').onChange(apply.water);
  waterFolder.add(config.water, 'rippleStrength', 0, 1, 0.01).name('surface ripples').onChange(apply.water);

  const light = config.lighting;
  const lightFolder = gui.addFolder('Lighting');
  lightFolder.addColor(light, 'lampColor').name('lamp color').onChange(apply.lighting);
  lightFolder.add(light, 'lampIntensity', 0, 8, 0.05).name('lamp intensity').onChange(apply.lighting);
  lightFolder.add(light.lampDirection, '0', -1, 1, 0.01).name('lamp dir x').onChange(apply.lighting);
  lightFolder.add(light.lampDirection, '2', -1, 1, 0.01).name('lamp dir z').onChange(apply.lighting);
  lightFolder.addColor(light, 'ambientSky').name('ambient sky').onChange(apply.lighting);
  lightFolder.addColor(light, 'ambientGround').name('ambient ground').onChange(apply.lighting);
  lightFolder.add(light, 'ambientIntensity', 0, 3, 0.05).name('ambient intensity').onChange(apply.lighting);
  lightFolder
    .add(config.renderer, 'exposure', 0.2, 3, 0.05)
    .onChange((value) => {
      renderer.toneMappingExposure = value;
    });
  lightFolder.close();

  const glassFolder = gui.addFolder('Glass & reflections');
  glassFolder.addColor(config.glass, 'tint').onChange(apply.glass);
  glassFolder.add(config.glass, 'opacity', 0, 0.4, 0.005).onChange(apply.glass);
  glassFolder.add(config.room, 'reflection', 0, 3, 0.05).name('reflection strength').onChange(apply.room);
  glassFolder.addColor(config.room, 'color').name('room color').onChange(apply.room);
  glassFolder.addColor(config.room, 'lightColor').name('room light color').onChange(apply.room);
  glassFolder.close();

  const plantFolder = gui.addFolder('Seaweed');
  plantFolder.add(config.seaweed, 'swayStrength', 0, 0.4, 0.005).name('sway strength').onChange(apply.seaweed);
  plantFolder.add(config.seaweed, 'swaySpeed', 0, 4, 0.05).name('sway speed').onChange(apply.seaweed);
  plantFolder.add(config.seaweed, 'currentAngle', -180, 180, 1).name('current angle°').onChange(apply.seaweed);
  plantFolder.add(config.seaweed, 'translucency', 0, 1.5, 0.01).onChange(apply.seaweed);
  plantFolder.close();

  const sceneFolder = gui.addFolder('Scene');
  sceneFolder.addColor(config.scene, 'background').name('room background').onChange((value) => scene.background.set(value));
  sceneFolder.addColor(config.surroundings, 'backdropTop').name('backdrop top').onChange(apply.surroundings);
  sceneFolder.addColor(config.surroundings, 'backdropBottom').name('backdrop bottom').onChange(apply.surroundings);
  sceneFolder.add(config.sand, 'grain', 0, 0.5, 0.01).name('sand grain').onChange(apply.sand);
  sceneFolder.close();

  addFishFolder(gui, fish, config, scene);
  addInteractionFolder(gui, config, onboarding);
  addAtmosphereFolder(gui, config, atmosphere, tank);

  // Handle for poking at the scene from the browser console (debug mode only).
  window.shoal = { renderer, scene, loop, cameraRig, tank, fish, interactions, atmosphere, quality, onboarding, config };

  return { gui, stats };
}

/** Simulation folder (shared boids settings, helpers) and one folder per species. */
function addFishFolder(gui, fish, config, scene) {
  const sim = gui.addFolder('Simulation');
  sim.add(config.sim, 'timeScale', 0, 3, 0.05).name('time scale (0 = pause)');
  sim.add(config.sim, 'avoidDistance', 0.1, 3, 0.05).name('avoid distance');
  sim.add(config.sim, 'lookAhead', 0, 2, 0.05).name('look ahead (s)');
  sim.add(config.sim, 'avoidWeight', 0, 4, 0.05).name('avoid strength');
  sim.add(config.sim, 'fieldOfView', 90, 360, 5).name('field of view°');
  sim.add(config.sim, 'levelOut', 0, 5, 0.05).name('level out');
  sim.add(config.sim, 'depthPull', 0, 3, 0.05).name('depth pull');

  const helpers = createSimHelpers(fish.space);
  scene.add(helpers.group);
  sim.add(helpers.obstacles, 'visible').name('show obstacles');
  sim.add(helpers.bounds, 'visible').name('show swim bounds');

  sim.add({ get total() { return fish.total; } }, 'total').name('fish in tank').listen().disable();
  sim.close();

  // Ecosystem: hunger and its knobs, with a live average per species.
  const eco = gui.addFolder('Ecosystem');
  eco.add(config.sim, 'hungerScale', 0, 10, 0.1).name('hunger speed ×');
  eco.add(config.sim, 'nutrition', 0, 1, 0.01).name('pellet nutrition');
  eco.add(config.sim, 'fullBelow', 0, 0.5, 0.01).name('full below');
  eco.add(config.sim, 'begLift', 0, 0.8, 0.01).name('begging lift');
  fish.schools.forEach((school) => {
    const avg = {
      get hunger() {
        let sum = 0;
        for (let i = 0; i < school.count; i++) sum += school.state.hunger[i];
        return school.count ? Number((sum / school.count).toFixed(2)) : 0;
      },
    };
    eco.add(avg, 'hunger').name(`${school.species.name} hunger`).listen().disable();
  });
  eco.close();

  for (const school of fish.schools) {
    const { species } = school;
    // Fish counts are changed from the species panel in the page itself.
    const folder = gui.addFolder(species.name);

    // Boids params are read every frame, so no apply step is needed.
    const b = species.boids;
    const boids = folder.addFolder('Boids');
    boids.add(b, 'cruiseSpeed', 0.05, 3, 0.05).name('cruise speed');
    boids.add(b, 'minSpeed', 0, 2, 0.05).name('min speed');
    boids.add(b, 'maxSpeed', 0.1, 5, 0.05).name('max speed');
    boids.add(b, 'maxForce', 0.1, 8, 0.1).name('max force');
    boids.add(b, 'turnRate', 10, 720, 5).name('turn rate°/s');
    boids.add(b, 'perception', 0.1, 4, 0.05);
    boids.add(b, 'separation', 0, 2, 0.01).name('personal space');
    boids.add(b, 'separationWeight', 0, 6, 0.05).name('separation');
    boids.add(b, 'alignmentWeight', 0, 6, 0.05).name('alignment');
    boids.add(b, 'cohesionWeight', 0, 6, 0.05).name('cohesion');
    boids.add(b, 'wanderWeight', 0, 3, 0.05).name('wander');
    boids.add(b.depth, '0', 0, 1, 0.01).name('depth band low');
    boids.add(b.depth, '1', 0, 1, 0.01).name('depth band high');
    boids.add(b, 'bankFactor', 0, 1, 0.01).name('bank factor');
    boids.add(b, 'maxBank', 0, 80, 1).name('max bank°');
    boids.add(b, 'maxPitch', 0, 80, 1).name('max pitch°');
    boids.add(b, 'foodSense', 0, 8, 0.1).name('food sense');
    boids.add(b, 'foodWeight', 0, 6, 0.05).name('food drive');
    boids.add(b, 'skittish', 0, 3, 0.05).name('fear of knocks');
    boids.add(b, 'predatorFear', 0, 3, 0.05).name('fear of predator');
    boids.add(b, 'calmTime', 0.2, 10, 0.1).name('calm down (s)');
    boids.add(b, 'hungerRate', 0, 0.05, 0.0005).name('hunger / s');

    const apply = () => school.applySettings();
    const look = folder.addFolder('Swim & look');
    look.add(species.swim, 'amplitude', 0, 0.3, 0.005).name('wag amplitude').onChange(apply);
    look.add(species.swim, 'waveNumber', 0, 12, 0.1).name('wave number').onChange(apply);
    look.add(species.swim, 'stiffness', 0.5, 5, 0.05).onChange(apply);
    look.add(species.swim, 'baseFrequency', 0, 25, 0.5).name('wag rate (hover)');
    look.add(species.swim, 'speedFrequency', 0, 25, 0.5).name('wag rate (+speed)');
    for (const key of ['back', 'belly', 'accent', 'accent2', 'fin', 'finTip', 'iris']) {
      look.addColor(species.look, key).onChange(apply);
    }
    look.add(species.look, 'glow', 0, 3, 0.05).onChange(apply);
    look.add(species.look, 'roughness', 0, 1, 0.01).onChange(apply);
    look.close();
    folder.close();
  }
}

/** Day/night (with a manual clock for checking both), caustics, rays, dust. */
function addAtmosphereFolder(gui, config, atmosphere, tank) {
  const a = config.atmosphere;
  const folder = gui.addFolder('Atmosphere');
  folder.add(a, 'followClock').name('follow local clock');
  folder.add(a, 'hour', 0, 24, 0.1).name('hour (clock off)');
  folder.add({ get night() { return Number(atmosphere.state.night.toFixed(2)); } }, 'night').name('night (0…1)').listen().disable();
  folder.add(config.water, 'causticStrength', 0, 3, 0.05).name('caustic strength').onChange(tank.applySettings.water);
  folder.add(config.water, 'causticScale', 0.2, 3, 0.05).name('caustic scale').onChange(tank.applySettings.water);
  folder.add(config.water, 'causticSpeed', 0, 3, 0.05).name('caustic speed').onChange(tank.applySettings.water);
  folder.add(a.rays, 'strength', 0, 1.5, 0.01).name('god rays');
  folder.add(a.dust, 'brightness', 0, 3, 0.05).name('dust brightness');
  folder.add(config.sim, 'nightTightness', 0, 2, 0.05).name('night school tightness');
  folder.add(config.audio, 'ambientVolume', 0, 1, 0.05).name('ambient volume');
  folder.close();
}

/** Food, knocks, follow camera, sound and tips. Values are read live where they're used. */
function addInteractionFolder(gui, config, onboarding) {
  const folder = gui.addFolder('Interaction');
  folder.add(onboarding, 'restart').name('replay first-visit tips');
  const food = folder.addFolder('Food');
  food.add(config.food, 'pelletsPerDrop', 1, 20, 1).name('pellets per tap');
  food.add(config.food, 'spread', 0, 1.5, 0.05);
  food.add(config.food, 'floatTime', 0, 3, 0.05).name('float time (s)');
  food.add(config.food, 'sinkSpeed', 0.02, 1, 0.01).name('sink speed');
  food.add(config.food, 'wobble', 0, 0.3, 0.005);
  food.add(config.food, 'wobbleFrequency', 0, 8, 0.1).name('wobble rate');
  food.add(config.food, 'restLifetime', 1, 60, 1).name('lifetime on sand (s)');
  food.add(config.sim, 'biteReach', 0, 0.4, 0.01).name('bite reach');

  const knock = folder.addFolder('Knock on glass');
  knock.add(config.sim, 'startleRadius', 0.5, 8, 0.1).name('scare radius');
  knock.add(config.sim, 'fleeWeight', 0, 8, 0.1).name('flee strength');
  knock.add(config.sim, 'panicSpeed', 0, 4, 0.05).name('panic speed');
  knock.add(config.sim, 'fearContagion', 0, 1, 0.05).name('fear contagion');

  const follow = folder.addFolder('Follow camera');
  follow.add(config.interact, 'followDistance', 1, 10, 0.1).name('distance (body lengths)');
  follow.add(config.interact, 'followMinDistance', 0.5, 5, 0.1).name('min distance');
  follow.add(config.interact, 'followSmoothing', 0.5, 20, 0.5).name('smoothing');
  follow.add(config.interact, 'transition', 0, 3, 0.05).name('transition (s)');

  folder.add(config.audio, 'effects').name('sound effects');
  folder.add(config.audio, 'volume', 0, 1, 0.05);
  folder.close();
}

/** Wireframes of the obstacle spheres and the swim box, hidden by default. */
function createSimHelpers(space) {
  const group = new Group();
  group.name = 'sim-helpers';

  const obstacles = new Group();
  const sphere = new SphereGeometry(1, 16, 10);
  const wire = new MeshBasicMaterial({ color: '#ff7a59', wireframe: true, transparent: true, opacity: 0.5 });
  for (const o of space.obstacles) {
    const mesh = new Mesh(sphere, wire);
    mesh.position.copy(o.center);
    mesh.scale.setScalar(o.radius);
    obstacles.add(mesh);
  }
  obstacles.visible = false;

  const box = new Box3(
    new Vector3(space.minX, space.minY, space.minZ),
    new Vector3(space.maxX, space.maxY, space.maxZ),
  );
  const bounds = new Box3Helper(box, '#7fe0ff');
  bounds.visible = false;

  group.add(obstacles, bounds);
  return { group, obstacles, bounds };
}
