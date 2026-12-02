# Progress

Phase log for Shoal. Each phase records the FPS measured in debug mode (`?debug`) when it was closed out.

## Phase 0: Setup (done, 2026-12-01)

- Vite 8 + Three.js r187, vanilla ES modules
- Renderer, camera, animation loop (`THREE.Timer`, clamped delta), resize handling (ResizeObserver + DPR changes)
- Orbit camera that can't pass through the glass or drop below sand level; framing adapts to portrait/landscape
- `?debug`: stats.js FPS/MS meter + lil-gui panel, loaded as a separate chunk
- Tank shown as a wireframe placeholder until Phase 1

**FPS** (empty scene, 4 draw calls, 5 s sample):

| Viewport | Avg FPS | p95 frame | Hardware |
| --- | --- | --- | --- |
| 1280×720 | 60 (vsync) | 17.1 ms | Laptop, AMD Radeon integrated (ANGLE D3D11), DPR 1 |
| 390×844 (emulated) | 60 (vsync) | 17.1 ms | Same laptop, viewport emulation, not a real phone |

## Phase 1: Tank and environment (done, 2026-12-01)

- Rimless glass tank: Fresnel reflections of a fake room (window + overhead lamp), green-tinted edges, silicone seams
- Water: haze based on how much water each view ray crosses (not camera distance), depth darkening, rippled surface, mirror-like underside seen from below
- Sand: noise-displaced bed sloping up to the back with dunes and ripples, color patches, fine grain, visible strata through the glass
- Hardscape from noised icospheres: 7 mossy rocks, 2 brain corals, 2 finger corals, 80 instanced pebbles; obstacle spheres exported for Phase 3
- Seaweed: 8 clumps of ribbon blades, one draw call, sway + flutter in the vertex shader, translucent tips
- Lamp from above with static shadows (rendered once), weak hemisphere ambient, backlit backdrop, cabinet
- Everything generated from one seed (`config.tank.seed`); water color, haze, light, glass, sway editable in `?debug`

**FPS** (13 draw calls, 182k triangles, 5 s sample, GPU time from `EXT_disjoint_timer_query_webgl2`):

| Viewport | Avg FPS | p95 frame | GPU time (median) |
| --- | --- | --- | --- |
| 1920×1080 | 60 (vsync) | 16.8 ms | 5.7 ms |
| 1280×720 | 60 (vsync) | 16.8 ms | 3.2 ms |
| 390×844 (emulated) | 60 (vsync) | 16.8 ms | 1.7 ms |

Same laptop as Phase 0 (AMD Radeon integrated, DPR 1). Phone numbers are viewport emulation, not a real device.

## Phase 2: Procedural fish (done, 2026-12-01)

- Fish built in code: elliptical body rings (laterally compressed, arched back) + tail, dorsal, anal and pectoral fins; normalized model, ~600 triangles
- Swimming in the vertex shader: lateral wave growing towards the tail, normals bent with the body, pectoral fins paddling
- Wag phase integrated per fish on the CPU, so the beat follows speed without jumps (measured: 10.1 / 14.1 / 18.3 rad/s vs. expected 10.0 / 14.1 / 18.2 at speed scale 0 / 1 / 2)
- One InstancedMesh per species; per-instance `aSwim` (phase, intensity) and `aVariant` (hue, lightness, pattern seed); size via the instance matrix
- Fragment patterns: glowing neon stripe, vertical bars, cellular spots; countershading, glossy eyes, fins with rays and tip color
- All species share one compiled shader program; looks and motion live in `src/fish/species.js`
- 3 species: Neon Dart (170), Ember Barb (90), Moon Disc (40) = 300 fish, hovering in place
- `?debug` → Fish: speed scale test, fish shown per species, wag parameters, colors

**FPS** (300 fish wagging, 16 draw calls, 345k triangles, 5 s sample):

| Viewport | Avg FPS | p95 frame | GPU time (median) | Fish update (CPU) |
| --- | --- | --- | --- | --- |
| 1920×1080 | 60 (vsync) | 17.0 ms | 6.8 ms | < 0.1 ms |
| 1280×720 | 60 (vsync) | 17.1 ms | 3.3 ms | < 0.1 ms |
| 390×844 (emulated) | 60 (vsync) | 17.2 ms | 1.6 ms | < 0.1 ms |

Same laptop as before. 300 fish cost ~1.1 ms of GPU time at 1080p over the empty tank.

## Phase 3: Boids (done, 2026-12-01)

- Separation (across all species), alignment and cohesion (same species), with a blind spot behind each fish
- Avoidance of glass, sand, surface and rocks: steering on the predicted position, sliding sideways around rocks, on its own force budget above flocking
- Hard constraints after integration, so no fish can leave the water or enter a rock whatever the steering does
- Spatial grid rebuilt per frame with a counting sort (no allocations); queries cover only the cells a species' perception reaches
- Speed limits, turn-rate limit, pitch limit; fish face their motion and bank into turns
- One shared state (structure of arrays) for all fish; schools render from views of it
- Per-species boids parameters in `src/fish/species.js`; all of them, plus shared sim settings, editable in `?debug`
- Sand height cached as a height field (bilinear), so hundreds of fish can query it every frame

**Checks** (in the browser, simulating directly):

- 5 simulated minutes, 300 fish: 0 boundary violations (glass, sand, surface, rocks); fish within 2 cm of a hard limit 0.02% of the time
- Facing differs from motion by > 5° in 0.004% of samples (only during wall clamps; corrected within frames)
- Bank in the instance matrices matches the simulated bank exactly; 80 of 81 banked fish lean into their turn
- Polarization (1 = all heading the same way), median over 3 minutes: Neon Dart 0.86–0.95, Ember Barb 0.78–0.88, Moon Disc ~0.3 (varies run to run)
- Neon Dart and Ember Barb schools visit all 12 regions of the tank (6 slices × front/back) within 3 minutes

**FPS** (300 fish simulated and rendered, 6 s sample):

| Viewport | Avg FPS | p95 frame | GPU time (median) | Simulation (CPU, median) |
| --- | --- | --- | --- | --- |
| 1920×1080 | 60 (vsync) | 17.2 ms | 6.1 ms | 1.5 ms |
| 1280×720 | 60 (vsync) | 16.9 ms | 3.7 ms | 1.3 ms |
| 390×844 (emulated) | 60 (vsync) | 17.0 ms | 2.0 ms | 1.4 ms |

Boids alone: ~0.9 ms per step; most of it is the dense Neon Dart school's neighbor loop.

## Phase 4: Interaction (done, 2026-12-01)

- Taps vs. drags: a still, quick press is a tap; drags orbit the camera; a gesture with two pointers (pinch) never counts
- What a tap hits: a fish (screen-space pick with slack, 10 px mouse / 24 px touch), else where the view ray enters the tank: the open top or the glass strip above the waterline is the surface, a wall below it is the glass
- **Feed:** a pinch of 6 pellets floats, sinks with a wobble, settles on sand or rock and fades if uneaten; fish sense pellets (per species), dash in with their mouths, jostle closer than usual, eat on contact
- **Knock on the glass:** ring ripple in the glass shader, synthesized "tok" (Web Audio, no files), nearby fish bolt (per-species skittishness), fear spreads through each school and fades over a few seconds
- **Follow a fish:** camera eases onto it and keeps it centered (orbit and zoom still work, glass constraint still holds), rim light on the fish, card with species, a stable made-up name and a personality line; back to the tank by tapping elsewhere, the ×, or Esc, with a camera flight home
- Default camera raised (polar 78° → 70°): the water surface was a 4 px sliver behind the glass, now ~62 px and tappable
- GSAP added (in the PRD stack) for camera flights and the card

**Checks** (real mouse clicks; synthetic touch pointer events for mobile):

- Feeding, 5 rounds at different spots: all pellets eaten within 1.2–6.3 s (a bug where a crowd pushed itself apart around the last pellet, leaving it uneaten for 12+ s, was fixed)
- Knock: 212 fish scared within 0.3 s, mean speed of scared fish 0.53 → 1.46 at 0.6 s, back to calm (0 scared) by 7 s
- Follow: target stays ~0.1 units from the fish, camera always outside the glass; tap-elsewhere / Esc / × all return, camera lands exactly on the home shot; tapping another fish switches
- Touch (390×844): feed, knock and follow work; a one-finger drag orbits without knocking; a pinch triggers nothing
- Audio: a real click starts one AudioContext (running), knock = 3 voices, plop = 2, muting stops new voices

**FPS** (stress: 4 pinches of food + a knock every second, 6 s sample):

| Viewport | Avg FPS | p95 frame | GPU time (median) | Simulation (CPU, median / p95) |
| --- | --- | --- | --- | --- |
| 1920×1080 | 59.8 | 17.0 ms | 6.4 ms | 1.6 / 2.3 ms |
| 1280×720 | 60 (vsync) | 17.2 ms | 3.6 ms | 1.3 / 1.8 ms |
| 390×844 (emulated) | 60 (vsync) | 17.1 ms | 1.8 ms | 1.1 / 1.4 ms |

## Phase 5: Ecosystem (done, 2026-12-02)

- **Hunger** per fish, rising at each species' metabolism (~7–10 min from full to starving) and dropping when it eats. Hungry fish sense food from further, chase harder and faster, are more restless, and beggars drift up towards the surface; fish below "full" ignore food entirely, even pellets drifting past their nose
- **New species**, each with its own behavior episode (a timer-driven state per fish):
  - Sand Sifter: bottom dweller that follows the sand, stops to root around (nose down, tail working) and grazes off hunger, eats only what reaches the bottom
  - Velvet Loner: solitary, territorial spacing, stop-and-hover among the plants
  - Ruby Spark: tiny, the tightest school in the tank
- **Predator** (Shadowfin): big and slow; patrols, now and then stalks a small schooling fish and lunges. Prey fear it by distance, what it's doing (patrol < stalk < lunge) and their species' `predatorFear`; the fear spreads through schools like a knock. It never eats anything
- **Species panel**: per-species counter always visible (top-left), opens into "Add fish" with − / + per species (steps of 10/5/2/1 by species), capped at each species' limit; new fish splash in from the surface; screen-reader announcements
- Fish card shows a live mood (Full / Peckish / Hungry, Sifting the sand, Patrolling / Stalking / Lunging)
- Fish state sized for every species' limit, so adding/removing fish never reallocates
- New fragment patterns: diagonal stripes, red head with banded tail

**Checks** (in the browser, simulating directly):

- 5 unattended minutes: 0 boundary violations; predator lunged 10 times (about every 30 s); more than 30 fish panicking for 31 of 300 s; mean prey hunger 0.37 → 0.87
- Personalities, 5-minute averages:

| Species | Speed | Height (0 sand … 1 surface) | Nearest mate | Signature |
| --- | --- | --- | --- | --- |
| Ruby Spark | 0.87 | 0.54 | 0.16 | polarization 0.99, most frightened (8.6%) |
| Neon Dart | 0.79 | 0.73 | 0.22 | compact school |
| Ember Barb | 0.65 | 0.56 | 0.45 | looser groups |
| Moon Disc | 0.36 | 0.53 | 0.82 | barely schools, ignores the predator (0.2%) |
| Velvet Loner | 0.26 | 0.64 | 2.90 | hovering 34% of the time |
| Sand Sifter | 0.18 | 0.15 | 1.26 | rooting in the sand 31% of the time |

- Hunger vs. feeding (same pellets, same spot): full fish leave all 6 pellets alone; hunger 0.4 → 172 fish converge, eaten in 1.8 s; hunger 0.9 → 276 fish converge at a faster 1.34 units/s, eaten in 1.5 s
- Panel (real clicks): +10 adds fish entering just below the surface; − / + disable at 0 and at the limit; Esc closes

**FPS** (6 s sample):

| Viewport | Fish | Avg FPS | GPU time (median) | Simulation (CPU, median / p95) |
| --- | --- | --- | --- | --- |
| 1920×1080 | 322 (start) | 60 (vsync) | 6.3 ms | 2.0 / 2.8 ms |
| 1920×1080 | 553 (all at limit) | 60 (vsync) | 7.2 ms | 4.0 / 5.5 ms |
| 1280×720 | 322 | 60 (vsync) | 3.6 ms | 1.5 / 2.1 ms |
| 1280×720 | 553 | 60 (vsync) | 4.4 ms | 3.1 / 3.8 ms |
| 390×844 (emulated) | 322 | 60 (vsync) | 1.7 ms | 1.7 / 2.2 ms |
| 390×844 (emulated) | 553 | 60 (vsync) | 2.0 ms | 2.8 / 3.5 ms |

Simulation cost grows faster than linearly when every species is at its limit (denser schools); Phase 7's adaptive mode should trim fish on slow phones.

## Phase 6: Atmosphere (done, 2026-12-02)

- **Caustics** on everything lit (sand, rocks, corals, plants, fish): a tileable Voronoi pattern rendered each frame into a 512² mipmapped texture, projected from the surface along the lamp direction and applied as a multiplier on the lamp's light inside three's directional-light loop, so shadows, N·L and night dimming apply for free; deeper surfaces read a blurrier mip
- **God rays**: 9 additive billboard shafts hanging from the surface along the light, swaying and flickering, faded by water haze and when seen end-on
- **Bubbles** from an air stone (with an airline tube up the back glass) and thin trickles from two rocks; **dust**: 450 drifting specks. Both move entirely in the vertex shader (no CPU state)
- **Day/night** following the visitor's local clock (dawn 5:30–7:30, dusk 18:00–20:30): moonlit lamp, darker bluer water and backdrop, dimmed room reflections, glass and fin translucency; schools huddle closer and slow down; Neon Dart stripes and Ruby Spark heads glow
- **Ambient sound** (synthesized: water wash, air-stone fizz, random bubble blips), off by default, speaker button bottom-right; pauses in background tabs

**Performance fix along the way:** computing caustics per pixel (two Voronoi layers on every lit fragment, fish overlaps included) took the 1080p scene from 6.3 to 14.4 ms of GPU and dipped below 60 fps. Rendering the pattern once into a small tileable texture brought it back to ~9 ms with 553 fish.

**Checks:**

- Clock: browser at 04:xx → cycle 4.49 h, night 1.0
- Night huddling (60 s each, no predator): nearest mate Neon 0.225 → 0.200, Barb 0.425 → 0.365, Spark 0.134 → 0.113; slower cruising
- Sound: no AudioContext before the first click; on → running context, wash + fizz loops and bubble blips, `aria-pressed` true; off → loops faded and stopped, no new voices
- No WebGL errors (draw calls wrapped with `getError()` from page load on, day and night)
- Screenshots reviewed from the front, above, below, the side and close-up, day, dusk and night, desktop and phone

**FPS** (1920×1080, debug overlays hidden, daytime = heaviest, 5 s):

| Fish | Avg FPS | Frames > 20 ms | CPU per frame (median / p95) | Simulation | GPU, main scene |
| --- | --- | --- | --- | --- | --- |
| 322 | 60 (vsync) | 0 of 299 | 4.8 / 6.2 ms | 3.1 ms | not measured separately |
| 553 | 60 (vsync) | 0 of 299 | 7.1 / 8.5 ms | 5.5 ms | 9.2 ms |

1280×720 and 390×844 (emulated) also hold 60. Note: the lil-gui panel's live readouts cost a few ms per frame on their own; earlier phases measured with it open, so those numbers are slightly pessimistic.

## Phase 7: Polish and release (done, 2026-12-02)

**Live: https://shoal-reef.vercel.app** (Vercel project `shoal`, linked to GitHub: every push to `main` deploys to production; the `SITE_URL` project variable sets the origin used in canonical and Open Graph tags)

- **Loading screen**: static markup and inline styles in `index.html`, so it shows before any script loads (a small school of fish drifting over "Shoal · Filling the tank…"). Every shader is compiled up front with `renderer.compileAsync` (parallel where the browser supports it); the screen fades out after the first drawn frame. About 1.9 s from reload to gone on this laptop. If WebGL or start-up fails it gives way to the fallback message; without JavaScript a `<noscript>` message shows instead
- **First-visit tips**: three in a row (feed, knock on the glass, follow a fish), each with a pulsing ring over the spot to tap: a point on the water surface, a point low on the front glass, and the fish that looks biggest on screen (tracked as it swims). A tip moves on when the visitor does it, in any order, or by itself after 10 s; tips pause while a fish is followed or the species panel is open. "Click" or "Tap" follows the pointer actually used. Skippable; shown once per browser (`localStorage`); replayable from the debug panel
- **Adaptive quality** (`core/quality.js`, levels in `config.quality`): frame rate averaged over 2 s windows; below 45 fps for two windows (one if under 30) it steps down a level: pixel ratio 2 → 1.5 → 1.25 → 1 → 0.8, dust and bubbles 100 → 60 → 40 → 25 %, fish capped at 100 → 80 → 60 → 40 % of each species' starting count. Fish over the cap leave over about a second and return if the cap rises; the panel's limits follow the cap. After 20 s at 57+ fps it tries the level above again; a level that fails once isn't retried. Two step-downs in a row that don't raise the frame rate (a 30 fps battery-saver cap) are undone and adapting stops
- **Meta**: description, canonical, Open Graph and Twitter card tags; `og:image` and `og:url` become absolute at build time from Vercel's `VERCEL_PROJECT_PRODUCTION_URL` (`vite.config.js`). Favicon (SVG + 16/32 px ICO, a fish with the Neon Dart stripe), 180 px Apple touch icon, 1200×630 Open Graph image (116 KB JPEG) captured from the tank itself
- **Build**: three.js split into its own chunk (589 kB, 146 kB gzipped) so it stays cached across deploys; app chunk 191 kB (73 kB gzipped); debug chunk still loads only with `?debug`. `vercel.json` marks hashed `/assets/*` as immutable

**Checks:**

- Tips with real clicks at each ring: the picker reads surface → glass → fish at the ring centers, each action advances the tip; following a fish during tip 1 marks tip 3 done and hides the tips until back at the tank; Skip and finishing both persist across reloads
- Touch (emulated phone, DPR 3, `hasTouch`): tips say "Tap", a finger tap on the surface ring drops 6 pellets, drawing buffer capped at 2× (780×1690); tips sit left of the sound button on narrow screens
- Quality governor fed synthetic frame times (the real module): steady 60 → never changes; slow device (28/36/44/52/58 fps per level) → settles at level 3; level 2 holds 60 but level 1 only 42 → climbs once, drops back, never retries; constant 30 fps cap → two futile steps undone, back to level 0 and locked; 6 s slowdown at start → level 1, back to 0 after ~23 s; adapting switched off 30 s and on again → no false step
- In the browser with CPU throttled 8× (DevTools): 60 → 30 fps; steps down to level 4 (129 fish, 113 dust specks, pixel ratio 0.8) and recovers to 46–47 fps; unthrottled, it climbs back one level about every 24 s
- Tips hold while the species panel is open (12 s open, longer than a tip's 10 s: hidden, clock stopped; the same tip returns on close)
- WebGL unavailable (`getContext` stubbed to null): loading screen removed, fallback message shown. JavaScript off: the `<noscript>` message shows and the loading screen stays hidden
- No console errors or warnings in the production preview

**FPS** (production build, debug overlays hidden, daytime, 5 s):

| Viewport | Fish | Avg FPS | Frames > 20 ms | CPU per frame (median / p95) | Quality level |
| --- | --- | --- | --- | --- | --- |
| 1920×1080 | 322 | 60 (vsync) | 0 of 299 | 4.4 / 6.0 ms | 0 |
| 1920×1080 | 553 | 60 (vsync) | 0 of 299 | 6.6–7.7 / 8.3–10 ms | 0 |
| 390×844 @2× (emulated) | 322 | 60 (vsync) | 0 of 299 | not measured | 0 |
| 390×844 @2× (emulated) | 553 | 60 (vsync) | 0 of 299 | not measured | 0 |

**Deploy checks** (production, fresh browser contexts): page public (200) with absolute `og:url`/`og:image` on the production domain; hashed `/assets/*` served `immutable`, icons and the preview image revalidated; loading screen gone in 3.0 s (desktop 1440×900) and 2.5 s (emulated phone), tips start ("Click" / "Tap"), no console errors or failed requests.

Right after 231 fish are added at once, they crowd the surface for a few seconds (57 fps, 30 slow frames in the first 5 s); measured again once they spread out. Not yet checked on a real phone.
