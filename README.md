# Les Ponts — Québec Bridges Quake

**[▶ Play in your browser](https://lgcarrier.github.io/quebec-bridges-quake/)** · [Reuse the code with credit (noncommercial only)](#license)

A winter driving game set on eight bridges during a **fictional** earthquake. Choose Québec, Montréal, Trois-Rivières or Prince Edward Island. In Québec City both bridges run at the same time. Traffic on the other bridge can lose the road under its wheels while you drive. The six additional routes each load their own river or strait and both shores.

The game opens with a view of the two bridges at dusk while the scene loads. Québec French is the default, with an English toggle on the bridge selection screen. The public build can lag behind this checkout. Run the local build below to inspect the current version.

The Boréal SUV has an animated driver, a live gauge cluster, a schematic route display and functional mirrors. The driver wears fitted suede gloves. Each grip rolls around the curved rim while the wrist flexes and the elbow moves with the turn. Steering travel on screen is limited to about 64 degrees on either side of centre so both hands can stay on the rim. The traffic fleet uses three distance levels. Winter maintenance crews and pedestrians move on the protected service walks. The earthquake affects deck height under each tire, the driver's view and the traffic around you.

## Crossings

Choose **Explorer les rives / Explore both shores** to see the departure, the main span and the destination in the live scene. Press **Esc** or **Retour / Back** to return to the menu. Use the bridge parameter in a local URL such as `http://127.0.0.1:8240/?bridge=jc`.

| Bridge | Parameter | Driving direction | Look for |
|---|---|---|---|
| Pierre-Laporte | `pl` | Lévis → Québec | Suspension cables, Chaudière valley |
| Québec | `qb` | Lévis → Québec | Cantilever steelwork, freight train |
| Jacques-Cartier | `jc` | Longueuil → Montréal | Île Sainte-Hélène pavilion, Biosphère, La Ronde |
| Samuel-De Champlain | `ch` | Brossard → Montréal | Cable stays, seaway dike, REM, Île des Sœurs |
| Victoria | `vi` | Saint-Lambert → Montréal | Grating, lock, freight yard and silos |
| Honoré-Mercier | `hm` | Kahnawà:ke → LaSalle | Twin spans, adjacent railway lift bridge |
| Laviolette | `lt` | Bécancour → Trois-Rivières | Tied arch, farm silos, Parc Laviolette |
| Confédération | `cf` | Cap-Jourimain → Borden-Carleton | Ice shields, lighthouses, island toll plaza |

Each drive starts on the approach and ends beyond the far abutment. The ramps and adjacent street networks are scenery. The new routes use straight, shortened axes. The modeled bridge sections measure 1,040 m in Montréal and Trois-Rivières and 2,800 m across the strait, plus the approaches. Span counts, lane widths, grades, landmarks and ramp connections are adapted for play. Victoria has a wider escape shoulder and the REM runs beside the continuous highway deck. The deck indicators include usable shoulders. A dash marks a position outside the escape lanes.

## How to play

1. Select a bridge, then press **Jouer / Play**. On your first drive, the car drives itself while you listen to the local traffic station. Take control at **Prends le volant! / Take the wheel!** After that, every bridge offers **Jouer sans l’intro / Skip intro** and **Revoir l’intro / Replay intro**.
2. Watch brake lights, dust and cracks in the road. Sections of the road also collapse behind you. Waiting in a queue too long can cost you the crossing.
3. Press **Esc** to pause the world and audio. **Indicateurs du tablier / Bridge deck indicators** is off by default. Turning it on shows the distance to damaged pavement and a symbol per lane. A cross warns of a break. An arrow means the slab is intact, but there can still be traffic. Your browser remembers this setting.
4. Reach the destination before the last aftershock. You lose if the SUV falls, takes too much damage or runs out of time. Use the pause or result menu to change bridges.

## Graphics

Choose **Moteur graphique / Renderer** on the title screen. The label next to the selector reports the actual renderer. Changing the selection reloads the page with the same bridge, language and quality settings. The browser remembers this choice. A URL parameter overrides it for that visit.

| Mode | URL | Behaviour |
|---|---|---|
| Auto (default) | `?renderer=auto` | Tries hardware WebGPU first, with WebGL 2 as a fallback. |
| WebGPU | `?renderer=webgpu` | Requests native WebGPU. If it cannot start, the menu reports the fallback to WebGL 2. |
| WebGL 2 | `?renderer=webgl` | Uses the original GLSL renderer and skips the WebGPU download. |

Use HTTPS or localhost for WebGPU. A lost GPU during play stops the game and offers a restart in WebGL 2. The restart begins a new run.

Both renderers use the same winter scene. Plowed snow follows the sections of pavement as they break away. Wind carries concrete dust and snow across the roadway. Crashes dent body panels and scatter glass. In the driver's seat, wiper streaks, frost and dust sit on the windshield, with a faint dashboard reflection that shifts with the driver's head. Switch to the train camera to see drifting ice, spray and wave fronts on the river.

Quality levels 2 and 3 combine multisampling with a two-frame temporal filter. The filter uses depth to align the previous view, limits blending on moving objects and discards its history on cuts, restarts and resolution changes. Level 1 skips the filter by default. Add `&taa=0` or `&taa=1` to override it for comparisons.

On the Québec side, the ramps climb past the Aquarium toward Sainte-Foy and boulevard Laurier. In Lévis they meet Route 132 and the Chaudière valley between Saint-Nicolas and Saint-Romuald. Building heights and sign legends are approximate.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Accelerate | ↑ or W | ⏶ |
| Brake / reverse (hold while stopped) | ↓ or S | ⏷ |
| Steer | ← → or A D | ◀ ▶ |
| Handbrake | Space | Ⓟ |
| Skip a replay of the intro | Space | Ⓟ |
| Change camera (driver, hood, chase, helicopter, train) | C | 🎥 button |
| Look around or orbit the SUV in chase view | Hold and drag | Drag |
| Look down at the pedals in driver view | Hold P or drag upward | Drag upward and hold |
| Toggle the freight train camera in Québec or the panorama elsewhere | T | Cycle cameras |
| Look behind the SUV | Hold B | — |
| Follow traffic on the other Québec bridge or see a side view elsewhere | Hold V | — |
| Pause, resume or change settings | Esc | Menu button |
| Hide or restore HUD | H | — |
| Restart (from the opening until the first handoff, then directly at the wheel) | R | Restart in the pause menu or Retry on the result screen |
| Watch the opening again | Shift + R | Replay intro on the result screen |
| Tune the radio | Hold Q, aim with the mouse or use the wheel or arrow keys, then release Q | Tap the radio, then a station |
| Sound on/off | M | 🔊 button |

Release P or let go of the screen to look back at the road. The driver's left boot stays on the footrest. The right boot lifts off the accelerator, moves across and depresses the brake. Once reverse engages, the same key now drives the SUV backward and the foot returns to the accelerator.

Use `?q=3` for high detail, `?q=2` for the regular desktop setting or `?q=1` for reduced rendering cost. Append `&fixed=1` to disable resolution changes during comparisons. Choose the Pont de Québec with `?bridge=qb`. On later visits, `?intro=1` makes Enter replay the opening. Other options include `?lang=en`, `?camera=hood` and `?bot=keys` for a scripted run. Reload without the bot option to drive yourself.

Brake early for stopped traffic. A short press makes a small correction. Hold a direction for about 0.8 seconds at cruising speed to change one lane, then release. The steering assist straightens the SUV through the front tires. It never picks a lane for you. A deliberate handbrake slide, reverse and parking speeds use direct steering. The handbrake locks the rear tires. Crossing the shoulder slush can increase stopping distance. Hold the brake after stopping to engage reverse. The model uses a 120 Hz step, metres and seconds, an automatic six-speed transmission and four contact patches with load-sensitive combined grip. Its parameters are tuned for the game.

### FM radio

The first drive starts with the local news station and unlocks tuning and direct starts when you take the wheel at 21.5 seconds. Leaving earlier keeps the full opening for your next attempt. The browser saves this milestone locally for all bridges. If storage is blocked, it lasts until the page reloads.

The dial follows the selected bridge. A saved news or talk preset tunes to its regional counterpart. Music presets and the off setting carry over unchanged.

| Area | Traffic and news | Second spoken station |
|---|---|---|
| Québec and Lévis | Vigie 91.3 · Marianne Roy | La Jasette 106.5 · Fred in Limoilou |
| Greater Montréal | Métro 92.7 · Nadia | Relais 105.3 · Simon |
| Trois-Rivières and Bécancour | Le Cap 90.9 · Luc | Relais 105.3 · Simon |
| New Brunswick and Prince Edward Island | Marées 89.7 · Élise | Relais 105.3 · Simon |

The local news includes a traffic check for your bridge during the opening drive and a live report when you take control, even on direct starts. The studios react to the quake at 15 seconds and aftershocks at 53 and 79 seconds. Later reports follow the actual deck failures, allowing time for the host to finish a sentence. The Strait has extended coverage through the final aftershock. These French broadcasts and station names are fictional. English captions are on by default in the English interface. The first opening also shows captions if the sound is muted or the signal is unavailable.

The five music stations repeat on long drives.

| FM | Station | Programme |
|---|---|---|
| 93.7 | Roc | Hard rock · Acier trempé |
| 95.5 | Néon | Synthwave · Reflets sur le fleuve |
| 98.1 | Rang | Country · La route des Érables |
| 100.3 | Minuit | Jazz · Sous les remparts |
| 103.9 | Bloc | Hip-hop · Basse-Ville |

Opening the dial pauses the crossing and audio. Press **Esc** or tap **Annuler / Cancel** to keep your station. Tuning in joins the current moment in the programme. Choose the power symbol for engine and road sounds only. The pause menu has independent radio volume and optional radio captions in the interface language. Station, volume and caption settings persist locally.

### Finding a way through

**Pierre-Laporte** has three northbound lanes. Start in the centre. When the left and centre panels break, move right once traffic permits. Work back toward the left for the next break, then head for the centre at the split. Leave room to brake, especially before the first tower. Broken suspenders snap across the outer lane and recoil toward the shoulder. A low cable can jolt the car briefly.

**Québec** has three road lanes and a single rail track. The left lane is southbound. The overhead signals show traffic direction, even when deck indicators are off. Start on the right, move into the centre as the right lane fails near the train, and watch for oncoming traffic swerving to avoid holes. The freight locomotive derails about 14.5 seconds after control begins. The train camera follows it and the trailing cars into the river. You still have to steer while looking around.

**Jacques-Cartier** and **Confédération** have painted centre lines. The SUV can cross them and return. On Jacques-Cartier, two lanes carry oncoming traffic and three lead to Montréal. Confédération has one lane each way and a refuge shoulder. Amber down arrows mark oncoming lanes. On Samuel-De Champlain and Laviolette a concrete median blocks the crossing. Victoria and Honoré-Mercier carry opposing traffic on separate roadways.

An opening grows as successive panels lose support. Their timing depends on motion and traffic. Dust and fragments come off the broken edges. A shard reaching the glass can leave a permanent chip or spreading crack for the rest of that run. Chips alone do not count as chassis damage. Debris cannot hold the SUV above a hole. A car that loses support tumbles through to the river or the land below.

## Disclaimer

**This is fiction.** The earthquake and all damage shown are imaginary and are not based on any real event or real engineering assessment of the bridges. Nobody gets hurt in the game. Don't try any of this on a real road.

## Credits and inspiration

Inspired by **"San Francisco: The Big One"** by GPT AI Academy (https://gptaiacademy.com/experiments/san-francisco-the-big-one/). No code, assets or text were copied from it. This game was written from scratch with its own simulation, rendering and text. The [reference game](https://github.com/diegocp01/experiments_and_benchmarks/tree/main/sf-earthquake-gpt-6.3-astra-persistent) informed the successive deck failures and windshield damage. Its [driving guide](https://github.com/diegocp01/experiments_and_benchmarks/blob/main/sf-earthquake-gpt-6.3-astra-persistent/references/driving.md) informed the timing of steering taps and the emphasis on reading brake lights and openings between vehicles.

Built by Louis-Guillaume Carrier-Bédard (@lgcarrier) with AI coding assistance.

## Data and asset attributions

The regional models draw on descriptions of [Jacques-Cartier](https://www.jacquescartierchamplain.ca/fr/structures/pont-jacques-cartier/a-propos/), [Samuel-De Champlain](https://www.pontsamueldechamplain.ca/a-propos/presentation/), [Victoria](https://www.patrimoine-culturel.gouv.qc.ca/detail.do?id=190922&methode=consulter&type=bien), [Honoré-Mercier](https://www.quebec.ca/transports/infrastructures-projets/projets/projets-routiers/montreal/pont-honore-mercier), [Parc Laviolette](https://www.v3r.net/activites-et-loisirs/parcs/parc-laviolette), [Cape Jourimain](https://www.capejourimain.ca/heritage/lighthouse) and [the Confederation Bridge approaches](https://www.confederationbridge.com/getting-here/).

- **Map data © OpenStreetMap contributors**, available under the Open Database License (ODbL) 1.0: https://www.openstreetmap.org/copyright. Buildings, roads, woods, rail lines and bridge axes in `public/data/` are derived from OpenStreetMap. The derived data in `public/data/` is also made available under the ODbL.
- The OSM-derived coordinates in `src/render/approaches.js`, `chaudiere.js`, `landmarks.js`, `shoreDetails.js` and `pylons.js` are also available under ODbL 1.0. [Québec’s interchange plans](https://www.quebec.ca/transports/infrastructures-projets/projets/projets-routiers/capitale-nationale/echangeurs-nord-ponts-pierre-laporte-quebec-reconstruction-amenagement) and satellite views of [Sainte-Foy](https://www.google.com/maps/@46.7511,-71.2922,621m/data=!3m1!1e3) and [Lévis](https://www.google.com/maps/@46.73964,-71.2867,621m/data=!3m1!1e3) served as visual references. The game contains no satellite tiles.
- **Elevation: Terrain Tiles on AWS** (Registry of Open Data on AWS, https://registry.opendata.aws/terrain-tiles/), originally produced by Mapzen. They are built from public sources, including the Canadian Digital Elevation Model (© Government of Canada, Natural Resources Canada, Open Government Licence – Canada), SRTM (NASA), GMTED2010 (USGS) and ETOPO1 (NOAA). See the full source list: https://github.com/tilezen/joerd/blob/master/docs/attribution.md
- **Textures and sky: Poly Haven** (https://polyhaven.com), CC0. Used: `asphalt_02`, `concrete_wall_008`, `metal_plate`, `rock_face`, `rustic_stone_wall`, `rusty_painted_metal`, `snow_02` and the HDRI `industrial_sunset_02_puresky`. They were resized and re-encoded for the web.
- **Characters and winter trees** use original generated face and foliage textures (`people.jpg`, `spruce.webp`, `hardwoods.webp`) from OpenAI ImageGen. The rigs, clothing, vehicle surfaces and cabin artwork are built locally. Driving behaviour draws on the author's Game Tycoon Auto experiments.
- **Driver** — The glove adapts the subdivision model from Overcast Rally to the Boréal wheel and winter sleeves. The baked mesh in `src/render/grip.bin` includes the five contact regions, panel colours, seams and occlusion. Run `python3 tools/bake_hand.py` with NumPy and SciPy only when changing the sculpt.
- **Sound** — Original sound effects generated with OpenAI Sound. The three engine takes are trimmed, filtered and crossfaded into loops in `public/assets/motor/`. Web Audio mixes them using RPM, pedal load, shift timing and camera position. The horn, broken steel and concrete are spatialized samples in `public/assets/bridge/`. The road, wind, impacts and other cues use Web Audio.
- **three.js** (MIT) for rendering.
- **Radio** — Original instrumental music, fictional hosts and studio effects generated with OpenAI Sound. A single media element streams the selected programme from `public/assets/radio/`. Web Audio decodes the active bridge’s short `traffic-*.mp3` once and switches from studio to reporter through the same volume control. Each report occupies a six-second block. `src/radioTraffic.js` uses the game clock and opening times from the simulation to select a block and its bilingual subtitles in `src/regionalCaptions.js`. The original Québec studio captions are in `src/radioCaptions.js`.

## Development

```bash
npm ci
npm run dev            # http://127.0.0.1:8240
npm run build          # static build in dist/
npm run test:sim       # deterministic 120 Hz simulation tests (Node)
npm run test:regions   # shore data, road clearance, six escapes and six losses
node tests/shores.mjs  # baked land cover, skyline, bridge approaches and scenic traffic
npm run test:renderers # mode selection, actual GPU backend and recovery
npm run test:winter    # winter effects, damage, retries and temporal history on both renderers
npm run test:browser   # smoke test with locally installed Google Chrome
npm run test:radio     # decoded audio, timing, controls, settings and touch
npm run test:radio:regions # eight crossings, local stations, captions and direct starts
npm run test:drive     # both keyboard routes in the packaged game
ROUTES=jc,ch,vi,hm,lt,cf npm run test:drive # regional keyboard replay
npm run test:grip      # ten finger contacts and wrist flexion at 25 wheel angles
npm run test:cabin     # dashboard clearance, screen sightlines and pedal contact (Node)
npm run test:exterior  # fleet LODs, glass seams, wheel clearance and ground contact (Node)
npm run test:bridges   # suspension, truss bearings, clearance, signs, parapets and lamp mounts (Node)
npm run shots          # screenshots of named poses into qa-out/
```

The rendering paths share the same simulation, cameras, geometry and effect clocks. The native path loads `src/render/gpu/` on demand. It uses Three.js node materials, TSL and WGSL and combines the HDR scene, bloom, grading, ACES and grain in a render pipeline. The original path keeps its GLSL shaders and EffectComposer. Check `window.graphicsStatus` for the request, active renderer, readiness, fallback reason and device errors.

The browser checks require a build and a local Chrome installation. Set `CHROME_CHANNEL` to select a different Playwright browser channel. Use `REQUIRE_WEBGPU=1 npm run test:renderers` to require a hardware adapter. Run `RENDERER=webgpu npm run test:drive` or `RENDERER=webgl npm run test:drive` to check both crossings on a specific renderer. The same `RENDERER` option selects a single backend for `test:winter` on machines without access to both.

With `npm run preview` running on port 8241, the commands below capture matching views and measure 30 seconds of driving at fixed and adaptive resolutions. Run measurements one at a time. The comparison scripts reject a fallback when a specific renderer is requested. Substitute `qb` for `pl` to measure the other bridge.

```bash
ARGS='&renderer=webgl' node tests/inspect.mjs qa-out/gl 8241 driver:22,chase:33,drone:38,train:39,driver:46 1280 720 2
ARGS='&renderer=webgpu' node tests/inspect.mjs qa-out/gpu 8241 driver:22,chase:33,drone:38,train:39,driver:46 1280 720 2
node tests/frames.mjs qa-out/perf/pl-gl 8241 1600 900 pl webgl
node tests/frames.mjs qa-out/perf/pl-gpu 8241 1600 900 pl webgpu
npm run shots:regions -- qa-out/regions/gl 8241 webgl
npm run shots:regions -- qa-out/regions/gpu 8241 webgpu
```

The gameplay seed is 1970. Vite simulates the opening 21.5 seconds for each crossing at build time. Play and Retry clone those states. Restart the development server after changing the opening simulation so its cached snapshots refresh. Shift + R plays the entire sequence from the start.

Static views seek via a scripted driver and use a seeded cosmetic random stream. Frame tests use wall-clock animation intervals. The keyboard replay uses controlled browser frame timestamps and normal key events from the opening to the result. It checks the game rules independently of rendering speed.

`tools/` contains the data preparation scripts. Raw downloads are not in the repository. The regional files in `public/data/` are ready to use offline after checkout. Rebuild footprints and roads with `node tools/regional.mjs` and elevation with `node tools/regional.mjs --terrain` (Python 3, NumPy and Pillow). Each bank has its own projection onto the shortened route. The Montréal skyline uses a separate building extract. Where map coverage is sparse, the scenes include inferred heights and residential infill.

The near land map is an opaque RGB data texture. Red stores roads, green stores built areas and blue stores woods. Storing a mask in alpha would erase independent channels during browser premultiplication. After rebaking, check the footprint centres in `src/render/landmarks.js` against the new data. They identify existing structures for added upper floors. The rendering code groups façades and roofs into district meshes, folds static neighbourhood shadows into the terrain sun mask and instances background cars separately from collision traffic.

## Known limitations

The winter light is art-directed. All three mirrors sample different crops of one rear camera, with distant terrain omitted. The navigation display is schematic. The fingers stay curled around the rim throughout the turn. The driver does not release or reposition either hand. Four pedestrian identities repeat with fixed expressions. Distant buildings and traffic interiors use simplified geometry. The suspension, collisions and earthquake are game models. The freight train follows a timed derailment with gravity and individual release points. Under the roadway, bank and pier heights are approximate. The grip and stopping distances have no real-world safety application. Chrome tests cover desktop and an emulated touch viewport. Human difficulty, physical phones and other GPU families remain unverified.

## License

You can use, modify, share and host the original code and documentation **for noncommercial purposes with attribution** under the [project license](LICENSE). For example, you can adapt the driving simulation for a free hobby game or use it in a classroom demo.

**Commercial use requires separate written permission** from [Louis-Guillaume Carrier-Bédard](https://github.com/lgcarrier). This includes paid client work, ad-supported games, subscriptions and business promotions, even when players pay nothing.

### How to give credit

Keep the copyright notice and [license](LICENSE) with your copies. When sharing source code, put the credit in your README or documentation. For a game, app or hosted demo, put it where users can find it, such as the credits or About page. A hosted version can link to the full license there.

Copy this credit into your project.

```text
Les Ponts — Québec Bridges Quake by Louis-Guillaume Carrier-Bédard
https://github.com/lgcarrier/quebec-bridges-quake
```

### What the license covers

The license covers original code and documentation, including portions used in other projects. Artwork, models, audio, map and elevation data, and third-party materials are excluded. See [Data and asset attributions](#data-and-asset-attributions) for separate terms, including ODbL 1.0 for OpenStreetMap-derived data, CC0 for Poly Haven assets and MIT for Three.js.

Earlier copies released under the [MIT License](https://github.com/lgcarrier/quebec-bridges-quake/blob/896d314a682b1c0b79eb68530339529cb2c7176c/LICENSE) retain those permissions, including commercial use.
