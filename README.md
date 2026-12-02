# Shoal

[![Demo: dropping food into the tank, knocking on the glass, then following one fish](docs/demo.gif)](https://shoal-reef.vercel.app)

A living aquarium in the browser. Hundreds of procedural fish school with boids, and every species has its own personality: tight schools, a loner that keeps to itself, a bottom dweller that combs the sand, and a big, slow predator that sends the small fish into a panic (it never actually eats anyone). Feed them, knock on the glass, or follow one fish around. Left alone, the tank keeps going like a screensaver.

Everything is made in code: no 3D models, no textures, no sound files. Built with Three.js, GSAP, and Vite, no UI framework.

### [▶ Live demo: shoal-reef.vercel.app](https://shoal-reef.vercel.app)

> Add `?debug` to the address for an FPS meter and a panel with every simulation, shader, and species setting.

## Features

- **Procedural fish.** Seven species built from code: an elliptical body made of rings, a tail fin (forked, straight, or rounded), dorsal, anal, and pectoral fins, and patterns drawn in the fragment shader (stripes, bars, spots, diagonal bands, a red head). A vertex shader sends a swimming wave from head to tail and bends the normals with it, so the light follows the body. Each species is one InstancedMesh, and all seven share a single compiled shader program
- **Boids with personality.** Separation, alignment, and cohesion with a field of view, steering around the glass, sand, surface, and rocks, speed and turn limits, and banking into turns. Each species has its own numbers and habits: Neon Darts and Ruby Sparks school tightly, Ember Barbs are always first to the food, Moon Discs barely school, the Velvet Loner keeps its distance and hovers, and Sand Sifters root through the sand
- **A predator that's all bark.** The Shadowfin patrols, stalks, and lunges. Small fish bolt and the fear spreads through their school, but nobody gets eaten
- **Ecosystem.** Hunger rises slowly. Hungry fish chase food harder (the schooling species even drift up to the surface to beg), full fish ignore it. The fish card shows a live mood (Full, Peckish, Hungry, Sifting the sand, Stalking, Lunging)
- **Feed, knock, follow.** Tap the water's surface to drop food that floats for a moment, sinks with a wobble, and settles on the sand. Tap the glass to knock: a ripple, a "tok", and nearby fish dash away before calming down. Tap a fish and the camera follows it, with a card showing its name, species, and mood. Mouse and touch work the same way
- **Add fish.** A counter per species that opens into a panel with + and − buttons, each species capped at its own limit (322 fish at the start, up to 553)
- **Water and light.** Haze that depends on how much water each view ray actually crosses, caustics on everything the lamp lights (the fish included), god rays, bubbles from an air stone and two rocks, drifting specks, a rippled surface, and glass that reflects a fake room with Fresnel falloff
- **Day and night from your clock.** The tank follows the visitor's local time. At night the light turns moonlit blue, schools huddle closer and slow down, and the stripes of the Neon Darts and the heads of the Ruby Sparks glow
- **Ambient sound.** Water, the fizz of the air stone, and random bubble blips, synthesized with the Web Audio API. Off until you turn it on, and paused while the tab is hidden
- **First-visit tips.** Three short tips (feed, knock, follow), each with a ring marking where to tap. A tip moves on as soon as you do what it says, they can be skipped, and they only show once
- **Adaptive quality.** If the frame rate stays under 45, the tank steps down one level at a time: resolution first, then dust and bubbles, then the number of fish (they leave gradually, not all at once). It climbs back when the device keeps up again
- **Mobile friendly.** On portrait screens the camera frames the middle of the tank large instead of shrinking it to a thin strip (orbit to see the sides), fish get more slack around them for a finger than for a mouse, the controls keep clear of each other on narrow screens, and the tips say "Tap" or "Click" depending on what you use
- **Accessible.** Every button has a label, the panel and fish card work from the keyboard (`Esc` closes them), changes in the panel and the followed fish are announced to screen readers, and with the system's reduce motion setting on, the loading screen, panels, and tips appear without animation
- **Loading screen and fallbacks.** A short loading screen while the shaders compile, and clear messages when WebGL or JavaScript is unavailable

## Screenshots

| | |
|---|---|
| ![The whole tank](docs/overview.jpg) | ![Fish rushing to food at the surface](docs/feeding.jpg) |
| ![A knock on the glass and the ripple it leaves](docs/knock.jpg) | ![Following the Shadowfin, with its card](docs/follow.jpg) |
| ![The tank at night, with glowing Neon Darts and Ruby Sparks](docs/night.jpg) | ![The tank from the side](docs/angle.jpg) |
| ![The add fish panel](docs/species-panel.jpg) | ![First-visit tip with the ring marking where to tap](docs/tips.jpg) |
| ![Mobile version: first tip and following a Moon Disc](docs/mobile.jpg) | |

## Running locally

Requires Node.js 20.19 or newer (Vite 8).

```bash
npm install
npm run dev
```

Open the address printed in the terminal (usually http://localhost:5173). Add `?debug` for the FPS meter and the settings panel.

Production build

```bash
npm run build     # output goes to dist/
npm run preview   # serve the build locally
```

## Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Feed the fish | Click / tap the water's surface (or the glass just above the waterline) | |
| Knock on the glass | Click / tap the glass below the waterline | |
| Follow a fish | Click / tap the fish | |
| Switch to another fish | Click / tap it while following | |
| Back to the whole tank | Click / tap anywhere else, or the × on the fish card | `Esc` |
| Orbit the camera | Drag / one finger | |
| Zoom | Scroll / pinch | |
| Add or remove fish | Fish counter (top left), then + / − | `Esc` closes the panel |
| Ambient sound | Speaker button (bottom right) | |
| Skip the tips | Skip button | |
| Debug panel and FPS meter | Add `?debug` to the address | |

## Technical notes

The parts most worth reading in the code

- **Boids over one shared state** ([boids.js](src/sim/boids.js), [grid.js](src/sim/grid.js), [state.js](src/fish/state.js)). Every fish lives in one structure-of-arrays state made of typed arrays, sized for every species' limit, so adding and removing fish never allocates. Neighbors come from a uniform grid rebuilt every frame with a counting sort. Each frame runs in two passes: every fish picks a steering acceleration from the same snapshot, then all of them integrate. Avoiding the glass, sand, surface, and rocks has its own force budget on top of the flocking forces, and hard clamps after integration make sure no fish ever leaves the water (0 boundary violations over 5 unattended minutes)
- **Swimming in the vertex shader** ([fish-swim.glsl](src/shaders/fish-swim.glsl), [geometry.js](src/fish/geometry.js), [school.js](src/fish/school.js)). A lateral wave travels from head to tail, growing towards the back so the head stays steady while the tail sweeps. The wag phase is integrated per fish on the CPU (phase += frequency × dt) and handed over as an instance attribute, so a fish that speeds up or slows down changes its beat smoothly instead of jumping
- **Water fog by ray length** ([water.glsl](src/shaders/water.glsl), [water.js](src/tank/water.js)). The camera sits outside the glass, so ordinary distance fog would haze the glass and change with zoom. The haze follows how much water each view ray crosses instead (a slab test against the water box). It's injected into three's built-in materials with `onBeforeCompile`, so their lighting and shadows still work
- **Caustics inside three's light loop** ([caustics.js](src/fx/caustics.js), [caustics-map.frag](src/shaders/caustics-map.frag), [caustics.glsl](src/shaders/caustics.glsl)). Two layers of tileable Voronoi are drawn into a 512 px mipmapped texture every frame, projected down from the surface along the lamp direction, and multiplied into the lamp's light inside three's directional light loop. Shadows and N·L apply for free, and deeper surfaces read a blurrier mip. Computing the pattern per pixel instead cost about 7 ms of GPU time at 1080p
- **Picking small fish** ([picker.js](src/interact/picker.js), [tap.js](src/interact/tap.js)). Fish are picked in screen space with some slack (10 px for a mouse, 24 px for a finger). Otherwise the view ray's entry into the tank decides: through the open top or the strip of glass above the waterline it's the surface, through a wall it's a knock. Taps are told apart from drags by distance and duration
- **A camera that can't go through the glass** ([camera.js](src/core/camera.js)). OrbitControls with constraints applied after every update, damping and zoom momentum included: the lens stays outside the glass box plus a margin and above sand level. The framing fits the whole tank on landscape screens and part of its width on phones. Following a fish smooths the target exponentially every frame and uses GSAP for the flights in and out
- **Adaptive quality** ([quality.js](src/core/quality.js)). The frame rate is averaged over 2 second windows and the tank steps down a level (pixel ratio, share of particles drawn, fish cap) when it stays low. After 20 seconds of smooth frames it tries the level above again, and a level that failed once isn't retried. A step down that doesn't raise the frame rate means the device is capped (battery savers lock browsers at 30 fps), so after two of those in a row the steps are undone and adapting stops
- **Day and night** ([atmosphere.js](src/fx/atmosphere.js), [daylight.js](src/fx/daylight.js)). Daytime values come from the regular config, night values from their own section, and everything is blended every frame from the local hour. The fish read the same night value to huddle and glow
- **One place for every knob** ([config.js](src/config.js), [species.js](src/fish/species.js)). Simulation, water, light, and camera settings live in the config, and each species' look, swim, and boids personality live in its data entry. The `?debug` panel edits them live
- **Performance.** 60 fps at 1920×1080 with all 553 fish on a laptop with integrated AMD graphics (about 7 ms of CPU and 9 ms of GPU per frame). One draw call per species, a static shadow map rendered only when something changes, shaders compiled up front with `compileAsync`, and three.js in its own chunk (146 kB gzipped) so it stays cached across deploys

## Deployment

The live version is hosted on Vercel (Vite preset). The Vercel project is connected to this repository, so every push to `main` deploys to production. To deploy manually from the project folder

```bash
vercel deploy --prod
```

[vercel.json](vercel.json) marks the hashed files in `/assets/` as immutable, so browsers cache them for good.

Link previews need absolute URLs, so the canonical link, `og:url`, and `og:image` in [index.html](index.html) hold a `__SITE_URL__` placeholder that [vite.config.js](vite.config.js) fills at build time: from the `SITE_URL` environment variable if set (it is, in the Vercel project), otherwise from Vercel's `VERCEL_PROJECT_PRODUCTION_URL`. Local builds fall back to relative paths.

## Project structure

```
index.html               loading screen, meta and Open Graph tags, WebGL and JavaScript fallbacks
vite.config.js           site URL for link previews, three.js in its own chunk
public/                  favicon, Apple touch icon, link preview image
src/
├── main.js              wires everything together: renderer, tank, fish, camera, UI, quality, loading screen
├── config.js            every setting that gets tweaked often (simulation, water, light, camera, quality)
├── styles.css
├── core/
│   ├── renderer.js      WebGL renderer, tone mapping, shadows, viewport size
│   ├── camera.js        orbit camera that stays outside the glass, follow mode, flights
│   ├── loop.js          animation loop with frame start / update / frame end hooks
│   ├── resize.js        ResizeObserver and pixel ratio changes
│   ├── quality.js       adaptive quality from the measured frame rate
│   └── debug.js         stats.js and lil-gui panel (only with ?debug, loaded as its own chunk)
├── tank/
│   ├── index.js         builds the tank and exposes its parts
│   ├── bounds.js        tank, water, and sand volumes
│   ├── layout.js        where the rocks, corals, plants, and air stone sit
│   ├── water.js         water fog for every material, water volume and surface, caustics hook
│   ├── glass.js         walls with Fresnel reflections, tinted edges, silicone seams, knock ripples
│   ├── room.js          the fake room reflected in the glass and the surface
│   ├── sand.js          noise-shaped sand bed and the layers seen through the glass
│   ├── rocks.js         rocks, brain and finger corals, pebbles
│   ├── seaweed.js       swaying seaweed blades
│   ├── aerator.js       air stone and airline
│   ├── lighting.js      lamp and ambient light
│   ├── surroundings.js  backdrop and cabinet
│   └── grain.js         fine grain on the sand, rocks, and air stone
├── fish/
│   ├── species.js       the seven species: look, swim, boids personality, spawn
│   ├── geometry.js      procedural fish body and fins
│   ├── material.js      swim and pattern shaders hooked into a standard material
│   ├── school.js        one InstancedMesh per species, adding and removing fish
│   ├── state.js         shared structure-of-arrays fish state
│   └── index.js         all fish together, population budget, fish cards' data
├── sim/
│   ├── boids.js         flocking, avoidance, hunger, fear, predator, behavior episodes
│   ├── grid.js          spatial grid for neighbor queries
│   ├── space.js         where fish may swim (sand height, rocks, margins)
│   └── food.js          food pellets: float, sink, settle, get eaten
├── interact/
│   ├── index.js         feed, knock, follow, hover cursor
│   ├── picker.js        what a tap is aimed at: fish, surface, or glass
│   ├── tap.js           tells taps apart from camera drags
│   └── hint-targets.js  where the first-visit tips point
├── fx/
│   ├── atmosphere.js    day and night blend, god rays, bubbles, dust
│   ├── daylight.js      how much daylight there is at a given hour
│   ├── caustics.js      tileable caustic texture redrawn every frame
│   ├── godrays.js       light shafts from the surface
│   ├── bubbles.js       bubble streams
│   ├── dust.js          drifting specks
│   └── ripples.js       ring ripples on the glass and the surface
├── ui/
│   ├── loader.js        fades out the loading screen
│   ├── onboarding.js    first-visit tips with a ring marking where to tap
│   ├── species-panel.js fish counter and add fish panel
│   ├── fish-card.js     card for the fish being followed
│   ├── sound-toggle.js  ambient sound button
│   └── names.js         fish names
├── audio/
│   ├── context.js       shared AudioContext and noise buffers
│   ├── sounds.js        knock and plop
│   └── ambience.js      synthesized water and bubble ambience
├── shaders/             GLSL for water, glass, caustics, fish, seaweed, bubbles, dust, god rays (imported with ?raw)
└── utils/
    ├── noise.js         seeded 3D simplex noise for geometry
    └── random.js        seeded random numbers, so the same seed builds the same tank
```

## Credits

- GLSL simplex noise by Ian McEwan and Stefan Gustavson ([webgl-noise](https://github.com/stegu/webgl-noise), MIT License)
- CPU simplex noise ported from Stefan Gustavson's public domain reference implementation
- Built with [Three.js](https://threejs.org), [GSAP](https://gsap.com), [lil-gui](https://lil-gui.georgealways.com) (debug panel only), and [Vite](https://vite.dev)
