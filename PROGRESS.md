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
