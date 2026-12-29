# Les Ponts — Québec Bridges Quake

**▶ Play: https://lgcarrier.github.io/quebec-bridges-quake/**

A browser 3D driving game set on the Pont Pierre-Laporte in Québec City during a **fictional** earthquake, with the Pont de Québec right beside it. Your self-driving car crosses toward Québec at sunset in January. Then the shaking starts, the autopilot gives up, and you have to drive the rest of the way to the north shore yourself.

French (Québec) UI by default, with an English toggle. This is an early prototype.

## How to play

1. Open the game and click **Jouer / Play**.
2. Watch the autopilot for the first few seconds (press **Space** to skip the intro).
3. When you see **"Prends le volant! / Take the wheel!"**, steer around collapsed deck sections, snapped hanger cables and stopped traffic.
4. Reach the north shore before the final aftershock. You lose if the car is wrecked, stuck in a crack, or out of time.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Accelerate | ↑ or W | ⏶ |
| Brake / reverse (hold while stopped) | ↓ or S | ⏷ |
| Steer | ← → or A D | ◀ ▶ |
| Handbrake | Space | — |
| Skip intro | Space | — |
| Change camera (chase, hood, driver, heli) | C | 🎥 button |
| Retry | R | Retry button |
| Sound on/off | M | 🔊 button |

URL options: `?q=1|2|3` quality tier, `?lang=en`, `?camera=hood`.

## Disclaimer

**This is fiction.** The earthquake and all damage shown are imaginary and are not based on any real event or real engineering assessment of either bridge. Nobody gets hurt in the game. Don't try any of this on a real road.

## Credits and inspiration

Inspired by **"San Francisco: The Big One"** by GPT AI Academy (https://gptaiacademy.com/experiments/san-francisco-the-big-one/). No code, assets or text were copied from it. This game was written from scratch with its own simulation, rendering and text.

Built by Louis-Guillaume Carrier-Bédard (@lgcarrier) with AI coding assistance.

## Data and asset attributions

- **Map data © OpenStreetMap contributors**, available under the Open Database License (ODbL) 1.0: https://www.openstreetmap.org/copyright. Buildings, roads, woods, rail lines and bridge axes in `public/data/` are derived from OpenStreetMap. The derived data in `public/data/` is also made available under the ODbL.
- **Elevation: Terrain Tiles on AWS** (Registry of Open Data on AWS, https://registry.opendata.aws/terrain-tiles/), originally produced by Mapzen. They are built from public sources, including the Canadian Digital Elevation Model (© Government of Canada, Natural Resources Canada, Open Government Licence – Canada), SRTM (NASA), GMTED2010 (USGS) and ETOPO1 (NOAA). See the full source list: https://github.com/tilezen/joerd/blob/master/docs/attribution.md
- **Textures and sky: Poly Haven** (https://polyhaven.com), CC0. Used: `asphalt_02`, `concrete_wall_008`, `metal_plate`, `rock_face`, `rustic_stone_wall`, `rusty_painted_metal`, `snow_02` and the HDRI `industrial_sunset_02_puresky`. They were resized and re-encoded for the web.
- **three.js** (MIT) for rendering.

## Development

```bash
npm install
npm run dev            # http://127.0.0.1:8240
npm run build          # static build in dist/
npm run test:sim       # deterministic 120 Hz simulation tests (Node)
npm run test:browser   # headless Chrome smoke test (needs Chrome at /usr/bin/google-chrome)
npm run shots          # screenshots of named poses into qa-out/
```

`tools/` has the Python scripts that downloaded and baked the data. Raw downloads are not in the repository.

## Known limitations

Prototype quality: the vehicles and buildings are simple shapes, the deck collapses are hard to see, distant city lights shimmer, and it has only been tested in headless Chrome with a software renderer (no real phone or GPU testing yet).

## License

Code: MIT (see LICENSE). OpenStreetMap-derived data: ODbL 1.0. Poly Haven assets: CC0.
