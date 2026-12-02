import { Color, Scene } from 'three';

import { createAmbience } from './audio/ambience.js';
import { config } from './config.js';
import { createCameraRig } from './core/camera.js';
import { createLoop } from './core/loop.js';
import { createQuality } from './core/quality.js';
import { applyViewportSize, createRenderer } from './core/renderer.js';
import { observeResize } from './core/resize.js';
import { createFish } from './fish/index.js';
import { createAtmosphere } from './fx/atmosphere.js';
import { createHintTargets } from './interact/hint-targets.js';
import { createInteractions } from './interact/index.js';
import { createTankBounds } from './tank/bounds.js';
import { createTank } from './tank/index.js';
import { dismissLoader } from './ui/loader.js';
import { createOnboarding } from './ui/onboarding.js';
import { createSoundToggle } from './ui/sound-toggle.js';
import { createSpeciesPanel } from './ui/species-panel.js';
import './styles.css';

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('scene'));

function showFallback() {
  canvas.hidden = true;
  document.getElementById('fallback').hidden = false;
  dismissLoader();
}

async function start() {
  let renderer;
  try {
    renderer = createRenderer(canvas, {
      exposure: config.renderer.exposure,
      shadows: config.lighting.shadows,
    });
  } catch (error) {
    console.error('Shoal: WebGL is unavailable.', error);
    showFallback();
    return;
  }

  const scene = new Scene();
  scene.background = new Color(config.scene.background);

  const bounds = createTankBounds(config.tank);
  const tank = createTank({
    config,
    bounds,
    onShadowsDirty: () => {
      renderer.shadowMap.needsUpdate = true;
    },
  });
  scene.add(tank.group);

  const fish = createFish({ config, bounds, tank });
  scene.add(fish.group);

  const cameraRig = createCameraRig({ domElement: canvas, bounds, settings: config.camera });

  const loop = createLoop({ renderer, scene, camera: cameraRig.camera });
  loop.on('update', (dt) => cameraRig.update(dt));
  loop.on('update', (dt, elapsed) => {
    tank.update(dt, elapsed);
    tank.water.renderCaustics(renderer);
  });
  loop.on('update', (dt) => fish.update(dt));

  const atmosphere = createAtmosphere({ config, bounds, tank, fish });
  scene.add(atmosphere.group);
  loop.on('update', () => atmosphere.update());

  const interactions = createInteractions({ canvas, cameraRig, bounds, tank, fish, config });
  loop.on('update', (dt) => interactions.update(dt));

  const ambience = createAmbience(config.audio);
  createSoundToggle({
    onChange(wanted) {
      if (wanted) return ambience.start();
      ambience.stop();
      return false;
    },
  });

  const panel = createSpeciesPanel({
    species: fish.species,
    countOf: fish.countOf,
    limitOf: fish.limitOf,
    onAdd(s, n) {
      const entries = fish.add(s, n);
      interactions.splashIn(entries);
      panel.refresh();
      const { name } = fish.species[s];
      panel.announce(`${entries.length} ${name}${entries.length === 1 ? '' : 's'} added. ${fish.countOf(s)} in the tank.`);
    },
    onRemove(s, n) {
      const removed = fish.remove(s, n);
      interactions.forget(removed);
      panel.refresh();
      const { name } = fish.species[s];
      panel.announce(`${removed.length} ${name}${removed.length === 1 ? '' : 's'} removed. ${fish.countOf(s)} in the tank.`);
    },
  });

  // First-visit tips, each with a ring marking where to tap.
  const hintTargets = createHintTargets({ bounds, tank, fish, camera: cameraRig.camera });
  const onboarding = createOnboarding({
    camera: cameraRig.camera,
    canvas,
    settings: config.onboarding,
    steps: [
      { id: 'feed', text: (verb) => `${verb} the water's surface to feed the fish`, target: hintTargets.feed },
      { id: 'knock', text: (verb) => `${verb} the glass and watch them scatter`, target: hintTargets.knock },
      { id: 'follow', text: (verb) => `${verb} a fish to follow it around`, target: hintTargets.follow },
    ],
  });
  interactions.onAction((action) => onboarding.complete(action));
  loop.on('update', (dt) => onboarding.update(dt, interactions.following || panel.open));

  // Adaptive quality: slow devices trade resolution, then particles and fish, for frame rate.
  let qualityLevel = config.quality.levels[0];
  let viewport = { width: canvas.clientWidth, height: canvas.clientHeight };
  const refreshViewport = () => {
    const maxPixelRatio = Math.min(config.renderer.maxPixelRatio, qualityLevel.pixelRatio);
    applyViewportSize(renderer, { ...viewport, maxPixelRatio });
    cameraRig.setAspect(viewport.width / viewport.height);
    atmosphere.resize(renderer.domElement.height, cameraRig.camera.fov);
  };
  observeResize(canvas, (size) => {
    viewport = size;
    refreshViewport();
  });

  const quality = createQuality({
    settings: config.quality,
    onChange(level) {
      qualityLevel = level;
      refreshViewport();
      atmosphere.setDetail(level.particles);
      fish.setBudget(level.fish);
    },
  });
  loop.on('frameEnd', () => quality.sample());
  // The budget trims (or regrows) schools gradually; keep the panel and the follow camera in step.
  fish.onCountsChange((removed) => {
    interactions.forget(removed);
    panel.refresh();
  });

  // Compile every shader up front (in parallel where the browser supports it)
  // so the tank doesn't open on a frozen frame.
  try {
    await renderer.compileAsync(scene, cameraRig.camera);
  } catch (error) {
    console.warn('Shoal: shaders will compile on first use instead.', error);
  }

  const offFirstFrame = loop.on('frameEnd', () => {
    offFirstFrame();
    quality.start();
    dismissLoader().then(() => onboarding.start());
  });
  loop.start();

  // Debug tooling (lil-gui, stats.js) lives in its own chunk, fetched only with ?debug.
  if (new URLSearchParams(window.location.search).has('debug')) {
    import('./core/debug.js').then(({ setupDebug }) =>
      setupDebug({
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
      }),
    );
  }
}

start().catch((error) => {
  console.error('Shoal: the aquarium failed to start.', error);
  showFallback();
});
