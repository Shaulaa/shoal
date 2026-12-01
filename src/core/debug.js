import GUI from 'lil-gui';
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
 *   config: typeof import('../config.js').config,
 *   refreshViewport: () => void,
 * }} deps
 */
export function setupDebug({ renderer, scene, loop, cameraRig, tank, fish, config, refreshViewport }) {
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

  addFishFolder(gui, fish, config);

  // Handle for poking at the scene from the browser console (debug mode only).
  window.shoal = { renderer, scene, cameraRig, tank, fish, config };

  return { gui, stats };
}

/** Fish folder: global speed test, then one subfolder per species. */
function addFishFolder(gui, fish, config) {
  const folder = gui.addFolder('Fish');
  folder.add(config.fish, 'speedScale', 0, 3, 0.05).name('speed scale (test)');

  const totals = { visible: 0 };
  const recount = () => {
    totals.visible = fish.schools.reduce((sum, school) => sum + school.mesh.count, 0);
  };
  recount();
  folder.add(totals, 'visible').name('fish shown').listen().disable();

  for (const school of fish.schools) {
    const { species } = school;
    const sub = folder.addFolder(species.name);
    const shown = { count: school.count };
    sub
      .add(shown, 'count', 0, school.count, 1)
      .name('shown')
      .onChange((n) => {
        school.setVisibleCount(n);
        recount();
      });

    const apply = () => school.applySettings();
    sub.add(species.swim, 'amplitude', 0, 0.3, 0.005).name('wag amplitude').onChange(apply);
    sub.add(species.swim, 'waveNumber', 0, 12, 0.1).name('wave number').onChange(apply);
    sub.add(species.swim, 'stiffness', 0.5, 5, 0.05).onChange(apply);
    sub.add(species.swim, 'baseFrequency', 0, 25, 0.5).name('wag rate (hover)');
    sub.add(species.swim, 'speedFrequency', 0, 25, 0.5).name('wag rate (+speed)');
    for (const key of ['back', 'belly', 'accent', 'accent2', 'fin', 'finTip', 'iris']) {
      sub.addColor(species.look, key).onChange(apply);
    }
    sub.add(species.look, 'glow', 0, 3, 0.05).onChange(apply);
    sub.add(species.look, 'roughness', 0, 1, 0.01).onChange(apply);
    sub.close();
  }
  folder.close();
}
