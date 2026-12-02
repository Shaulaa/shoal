import { Color, Scene } from 'three';

import { createAmbience } from './audio/ambience.js';
import { config } from './config.js';
import { createCameraRig } from './core/camera.js';
import { createLoop } from './core/loop.js';
import { applyViewportSize, createRenderer } from './core/renderer.js';
import { observeResize } from './core/resize.js';
import { createFish } from './fish/index.js';
import { createAtmosphere } from './fx/atmosphere.js';
import { createInteractions } from './interact/index.js';
import { createTankBounds } from './tank/bounds.js';
import { createTank } from './tank/index.js';
import { createSoundToggle } from './ui/sound-toggle.js';
import { createSpeciesPanel } from './ui/species-panel.js';
import './styles.css';

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('scene'));

function showFallback() {
  canvas.hidden = true;
  document.getElementById('fallback').hidden = false;
}

function start() {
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

  let viewport = { width: canvas.clientWidth, height: canvas.clientHeight };
  const refreshViewport = () => {
    applyViewportSize(renderer, { ...viewport, maxPixelRatio: config.renderer.maxPixelRatio });
    cameraRig.setAspect(viewport.width / viewport.height);
    atmosphere.resize(renderer.domElement.height, cameraRig.camera.fov);
  };
  observeResize(canvas, (size) => {
    viewport = size;
    refreshViewport();
  });

  loop.start();

  // Debug tooling (lil-gui, stats.js) lives in its own chunk, fetched only with ?debug.
  if (new URLSearchParams(window.location.search).has('debug')) {
    import('./core/debug.js').then(({ setupDebug }) =>
      setupDebug({ renderer, scene, loop, cameraRig, tank, fish, interactions, atmosphere, config, refreshViewport }),
    );
  }
}

start();
