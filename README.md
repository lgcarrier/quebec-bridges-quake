# Les Ponts — Québec Bridges Quake

**▶ Play: https://lgcarrier.github.io/quebec-bridges-quake/**

A browser driving game set on two bridges between Lévis and Québec City during a **fictional** earthquake. Choose the Pont Pierre-Laporte or the Pont de Québec and drive north at sunset in January. Both crossings run at the same time. Traffic on the other bridge can lose the road under its wheels while you drive.

The demo opens in the driver's seat, with Québec French by default and an English toggle. The public build can lag behind this checkout. Run the local build below to inspect the current version.

The Boréal SUV has an animated driver, a live gauge cluster, a schematic route display and functional mirrors. The hands share a sculpted grip mesh with articulated wrists. Steering travel on screen is limited to about 64 degrees on either side of centre so both hands can stay on the rim. The traffic fleet uses three distance levels. Winter maintenance crews and pedestrians move on the protected service walks. The earthquake affects deck height under each tire, the driver's view and the traffic around you.

## How to play

1. Select a bridge, then press **Jouer / Play**. You have control immediately. The car is already moving.
2. Watch brake lights, dust and cracks in the road. Sections of the road also collapse behind you. Waiting in a queue too long can cost you the crossing.
3. Press **Esc** to pause the world and audio. **Indicateurs du tablier / Bridge deck indicators** is off by default. Turning it on shows the distance to damaged pavement and a symbol per lane. A cross warns of a break. An arrow means the slab is intact, but there can still be traffic. Your browser remembers this setting.
4. Reach the north shore before the last aftershock. You lose if the SUV falls, takes too much damage or runs out of time. Use the pause or result menu to change bridges.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Accelerate | ↑ or W | ⏶ |
| Brake / reverse (hold while stopped) | ↓ or S | ⏷ |
| Steer | ← → or A D | ◀ ▶ |
| Handbrake | Space | Ⓟ |
| Skip intro | Space | Ⓟ |
| Change camera (driver, hood, chase, helicopter, train) | C | 🎥 button |
| Look around or orbit the SUV in chase view | Hold and drag | Drag |
| Toggle the freight train camera | T | Cycle cameras |
| Look behind the SUV | Hold B | — |
| Follow traffic on the other bridge | Hold V | — |
| Pause, resume or change settings | Esc | Menu button |
| Hide or restore HUD | H | — |
| Retry immediately | R | Retry on the result screen |
| Watch the opening again | Shift + R | Replay intro on the result screen |
| Sound on/off | M | 🔊 button |

Use `?q=3` for high detail, `?q=2` for the regular desktop setting or `?q=1` for reduced rendering cost. Append `&fixed=1` to disable resolution changes during comparisons. Choose the Pont de Québec with `?bridge=qb`, or watch the optional opening drive with `?intro=1`. Other options include `?lang=en`, `?camera=hood` and `?bot=keys` for a scripted run. Reload without the bot option to drive yourself.

Brake early for stopped traffic. A short press makes a small correction. Hold a direction for about 0.8 seconds at cruising speed to change one lane, then release. The steering assist straightens the SUV through the front tires. It never picks a lane for you. A deliberate handbrake slide, reverse and parking speeds use direct steering. The handbrake locks the rear tires. Crossing the shoulder slush can increase stopping distance. Hold the brake after stopping to engage reverse. The model uses a 120 Hz step, metres and seconds, an automatic six-speed transmission and four contact patches with load-sensitive combined grip. Its parameters are tuned for the game.

### Finding a way through

**Pierre-Laporte** has three northbound lanes. Start in the centre. When the left and centre panels break, move right once traffic permits. Work back toward the left for the next break, then head for the centre at the split. Leave room to brake, especially before the first tower. Broken suspenders snap across the outer lane and recoil toward the shoulder. A low cable can jolt the car briefly.

**Québec** has three road lanes and a single rail track. The left lane is southbound. The overhead signals show traffic direction, even when deck indicators are off. Start on the right, move into the centre as the right lane fails near the train, and watch for oncoming traffic swerving to avoid holes. The freight locomotive derails about 14.5 seconds after control begins. The train camera follows it and the trailing cars into the river. You still have to steer while looking around.

An opening grows as successive panels lose support. Their timing depends on motion and traffic. Dust and fragments come off the broken edges. A shard reaching the glass can leave a permanent chip or spreading crack for the rest of that run. Chips alone do not count as chassis damage. Debris cannot hold the SUV above a hole. A car that loses support tumbles through to the river or the land below.

## Disclaimer

**This is fiction.** The earthquake and all damage shown are imaginary and are not based on any real event or real engineering assessment of either bridge. Nobody gets hurt in the game. Don't try any of this on a real road.

## Credits and inspiration

Inspired by **"San Francisco: The Big One"** by GPT AI Academy (https://gptaiacademy.com/experiments/san-francisco-the-big-one/). No code, assets or text were copied from it. This game was written from scratch with its own simulation, rendering and text. The [reference game](https://github.com/diegocp01/experiments_and_benchmarks/tree/main/sf-earthquake-gpt-6.3-astra-persistent) informed the successive deck failures and windshield damage. Its [driving guide](https://github.com/diegocp01/experiments_and_benchmarks/blob/main/sf-earthquake-gpt-6.3-astra-persistent/references/driving.md) informed the timing of steering taps and the emphasis on reading brake lights and openings between vehicles.

Built by Louis-Guillaume Carrier-Bédard (@lgcarrier) with AI coding assistance.

## Data and asset attributions

- **Map data © OpenStreetMap contributors**, available under the Open Database License (ODbL) 1.0: https://www.openstreetmap.org/copyright. Buildings, roads, woods, rail lines and bridge axes in `public/data/` are derived from OpenStreetMap. The derived data in `public/data/` is also made available under the ODbL.
- **Elevation: Terrain Tiles on AWS** (Registry of Open Data on AWS, https://registry.opendata.aws/terrain-tiles/), originally produced by Mapzen. They are built from public sources, including the Canadian Digital Elevation Model (© Government of Canada, Natural Resources Canada, Open Government Licence – Canada), SRTM (NASA), GMTED2010 (USGS) and ETOPO1 (NOAA). See the full source list: https://github.com/tilezen/joerd/blob/master/docs/attribution.md
- **Textures and sky: Poly Haven** (https://polyhaven.com), CC0. Used: `asphalt_02`, `concrete_wall_008`, `metal_plate`, `rock_face`, `rustic_stone_wall`, `rusty_painted_metal`, `snow_02` and the HDRI `industrial_sunset_02_puresky`. They were resized and re-encoded for the web.
- **Characters and winter trees** use original generated face and foliage textures (`people.jpg`, `spruce.webp`, `hardwoods.webp`) from OpenAI ImageGen. The rigs, clothing, vehicle surfaces and cabin artwork are built locally. Driving behaviour draws on the author's Game Tycoon Auto experiments.
- **Driver** — The hand mesh in `src/render/grip.bin` is built by `python3 tools/bake_hand.py` with NumPy and SciPy. The file is included in the game. This step is only needed when changing the sculpt.
- **Sound** — Original sound effects generated with OpenAI Sound. The three engine takes are trimmed, filtered and crossfaded into loops in `public/assets/motor/`. Web Audio mixes them using RPM, pedal load, shift timing and camera position. The horn, broken steel and concrete are spatialized samples in `public/assets/bridge/`. The road, wind, impacts and other cues use Web Audio.
- **three.js** (MIT) for rendering.

## Development

```bash
npm ci
npm run dev            # http://127.0.0.1:8240
npm run build          # static build in dist/
npm run test:sim       # deterministic 120 Hz simulation tests (Node)
npm run test:browser   # smoke test with locally installed Google Chrome
npm run test:drive     # both keyboard routes in the packaged game
npm run shots          # screenshots of named poses into qa-out/
```

The browser checks require a build and a local Chrome installation. Set `CHROME_CHANNEL` to select a different Playwright browser channel. With the preview server running on port 8241, these capture a static comparison and two 30-second frame samples.

```bash
node tests/inspect.mjs qa-out/after 8241 driver:9,chase:9,hood:20,driver:24 1600 900 2
node tests/frames.mjs qa-out/perf/pl 8241 1600 900 pl
node tests/frames.mjs qa-out/perf/qb 8241 1600 900 qb
```

The gameplay seed is 1970. Vite simulates the opening 21.5 seconds for each crossing at build time. Play and Retry clone those states. Restart the development server after changing the opening simulation so its cached snapshots refresh. Shift + R plays the entire sequence from the start.

Static views seek via a scripted driver and use a seeded cosmetic random stream. Frame tests use wall-clock animation intervals. The keyboard replay uses controlled browser frame timestamps and normal key events from the opening to the result. It checks the game rules independently of rendering speed.

`tools/` has the Python scripts that downloaded and baked the data. Raw downloads are not in the repository.

## Known limitations

The winter light is art-directed. All three mirrors sample different crops of one rear camera, with distant terrain omitted. The navigation display is schematic. The fingers keep a fixed grip as the wrists move. Four pedestrian identities repeat with fixed expressions. Distant buildings and traffic interiors use simplified geometry. The suspension, collisions and earthquake are game models. The freight train follows a timed derailment with gravity and individual release points. Under the roadway, bank and pier heights are approximate. The grip and stopping distances have no real-world safety application. Chrome tests cover desktop and an emulated touch viewport. Human difficulty, physical phones and other GPU families remain unverified.

## License

Code: MIT (see LICENSE). OpenStreetMap-derived data: ODbL 1.0. Poly Haven assets: CC0.
