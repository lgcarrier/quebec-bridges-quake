"""Bake open data (OSM extracts + AWS Terrain Tiles) into compact runtime packs in public/data.
Run fetch_osm.sh and fetch_dem.py first. Frame: x east, y north (m) around LAT0/LON0; water surface = 0 m."""
import json, math, os, zlib, struct
import numpy as np, cv2
from scipy import ndimage
from geo import enu, LAT0, LON0
HERE = os.path.dirname(os.path.abspath(__file__)); RAW = os.path.join(HERE, 'raw')
OUT = os.path.join(HERE, '..', 'public', 'data'); os.makedirs(OUT, exist_ok=True)
WATER_DEM = 4.0
NEAR = 8192.0; NN = 1025; LM = 2048  # near terrain size (m), samples, landmap px
rng = np.random.default_rng(1907 + 2026)

# ---- bridges (axis from OSM bridge outlines, lengths from published figures) ----
def axis(a, b, shift):
    L = math.hypot(b[0]-a[0], b[1]-a[1]); u = ((b[0]-a[0])/L, (b[1]-a[1])/L)
    c = ((a[0]+b[0])/2 + u[0]*shift, (a[1]+b[1])/2 + u[1]*shift)
    return c, u
PL_C, PL_U = axis((27.7, -506.7), (-398.2, 529.3), 45.0)
QB_C, QB_U = axis((187.0, -376.5), (-188.0, 537.0), 30.0)
def to_su(x, y, c, u):  # along-axis s (north +), lateral t (east +)
    dx, dy = x - c[0], y - c[1]
    return dx*u[0] + dy*u[1], dx*u[1] - dy*u[0]
PL_TOWER = 333.75; PL_ANCH = PL_TOWER + 186.5
def pl_deck(s):
    a = np.abs(s)
    main = 54.0 + 3.0*(1 - (np.minimum(a, PL_TOWER)/PL_TOWER)**2)
    side = 54.0 - 7.0*np.clip((a - PL_TOWER)/186.5, 0, 1)
    y = np.where(a <= PL_TOWER, main, side)
    # approaches beyond anchorages
    north = 47.0 + np.clip(s - (PL_ANCH + 45 - 0), 0, 300)*0.022
    south = 47.0 + np.clip(-(s) - (PL_ANCH + 125), 0, 300)*0.035
    y = np.where(s > PL_ANCH + 45 - 45, np.where(a > PL_ANCH, north, y), y)
    y = np.where(s < -PL_ANCH, south, y)
    return y
QB_DECK = 48.0

# ---- terrain ----
dem = np.load(os.path.join(RAW, 'dem_near.npy')).astype(np.float64)
far = np.load(os.path.join(RAW, 'dem_far.npy')).astype(np.float64)
water = dem <= WATER_DEM + 0.03
lab, n = ndimage.label(water); sizes = ndimage.sum(water, lab, range(1, n+1))
water = lab == (1 + int(np.argmax(sizes)))  # the St. Lawrence only
water = ndimage.binary_opening(water, iterations=1)
dist = ndimage.distance_transform_edt(water) * (NEAR/(NN-1))
h = dem - WATER_DEM
h = np.where(water, -0.6 - np.minimum(dist*0.06, 14.0), np.maximum(h, 0.25))
xs = np.linspace(-NEAR/2, NEAR/2, NN); ys = np.linspace(NEAR/2, -NEAR/2, NN)
X, Y = np.meshgrid(xs, ys)
for (c, u, prof, half, lo, hi) in [(PL_C, PL_U, pl_deck, 17.0, PL_ANCH - 70, 1300), (QB_C, QB_U, lambda s: np.full_like(s, QB_DECK), 13.0, 470, 1300)]:
    S, T = to_su(X, Y, c, u)
    a = np.abs(S)
    road = prof(S) - 0.6
    m = (a > lo) & (a < hi)
    w = np.clip((np.abs(T) - half)/38.0, 0, 1); w = w*w*(3 - 2*w)
    fade = np.clip((hi - a)/150.0, 0, 1)
    target = road*(1 - w) + h*w
    h = np.where(m, h*(1 - fade) + target*fade, h)
    # keep terrain under the suspended/cantilever spans below the deck
    under = (a <= lo) & (np.abs(T) < half + 6)
    h = np.where(under, np.minimum(h, road - 6.0), h)
far_h = far - WATER_DEM
far_h = np.where(far_h < 0.5, -2.0, far_h)

# ---- landmap: opaque R roads, G built-up, B forest/wood ----
def px(x, y):
    return ((x + NEAR/2) / NEAR * LM, (NEAR/2 - y) / NEAR * LM)
def poly_px(geom):
    return np.array([px(*enu(p['lat'], p['lon'])) for p in geom], np.float64)
R = np.zeros((LM, LM), np.uint8); G = np.zeros_like(R); A = np.zeros_like(R)
SH = 4  # cv2 sub-pixel shift
def ipts(p):
    return np.round(p * (1 << SH)).astype(np.int32).reshape(-1, 1, 2)
roads = json.load(open(os.path.join(RAW, 'roads.json')))['elements']
RW = {'motorway': 26, 'trunk': 20, 'primary': 15, 'secondary': 12, 'tertiary': 10, 'residential': 7.5, 'unclassified': 7, 'service': 4.5}
lamps = []; road_lines = []
for e in roads:
    hw = e['tags'].get('highway', ''); base = hw.replace('_link', '')
    if 'geometry' not in e: continue
    if e['tags'].get('bridge') in ('yes', 'viaduct') and base in ('motorway', 'trunk'): continue
    p = poly_px(e['geometry']); wm = RW.get(base, 5) * (0.6 if hw.endswith('_link') else 1.0)
    cv2.polylines(R, [ipts(p)], False, 255 if base not in ('service',) else 170, max(1, int(round(wm / (NEAR/LM)))), cv2.LINE_AA, SH)
    if base in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary') or (base == 'residential' and rng.random() < 0.6):
        pts = np.array([enu(q['lat'], q['lon']) for q in e['geometry']])
        seg = np.linalg.norm(np.diff(pts, axis=0), axis=1); cum = np.concatenate([[0], np.cumsum(seg)])
        step = 38.0 if base in ('motorway', 'trunk', 'primary') else 46.0
        off = wm/2 + 1.5
        for d in np.arange(rng.random()*step, cum[-1], step):
            k = min(np.searchsorted(cum, d, side='right') - 1, len(seg) - 1)
            if seg[k] < 1e-3: continue
            f = (d - cum[k]) / seg[k]; q = pts[k] + (pts[k+1] - pts[k]) * f
            dxy = (pts[k+1] - pts[k]) / seg[k]; nrm = np.array([dxy[1], -dxy[0]])
            side = 1 if (len(lamps) % 2 == 0 or base in ('residential', 'tertiary')) else -1
            q2 = q + nrm * off * side
            if abs(q2[0]) < 3900 and abs(q2[1]) < 3900:
                lamps.append((q2[0], q2[1], 1 if base in ('motorway', 'trunk', 'primary') else 0))
green = json.load(open(os.path.join(RAW, 'green.json')))['elements']
def rings(e):
    if e['type'] == 'way' and 'geometry' in e: return [poly_px(e['geometry'])]
    out = []
    for m in e.get('members', []):
        if m.get('role') == 'outer' and 'geometry' in m: out.append(poly_px(m['geometry']))
    return out
for e in green:
    t = e.get('tags', {})
    val = 255 if t.get('landuse') == 'forest' or t.get('natural') == 'wood' else (150 if t.get('natural') == 'scrub' or t.get('leisure') == 'park' else (60 if t.get('landuse') in ('grass', 'meadow') else 0))
    if val == 0: continue
    for r in rings(e):
        if len(r) >= 3: cv2.fillPoly(G, [ipts(r)], val, cv2.LINE_AA, SH)
blds = json.load(open(os.path.join(RAW, 'buildings.json')))['elements']
brecs = []
for e in blds:
    if 'geometry' not in e or e['tags'].get('building') == 'no': continue
    pts = np.array([enu(q['lat'], q['lon']) for q in e['geometry']])
    if len(pts) < 4: continue
    cx, cy = pts[:-1].mean(axis=0)
    if math.hypot(cx, cy) > 3900: continue
    area = 0.5*abs(np.dot(pts[:-1, 0], pts[1:, 1]) - np.dot(pts[1:, 0], pts[:-1, 1]))
    if area < 25: continue
    t = e['tags']; hgt = None
    try:
        if 'height' in t: hgt = float(str(t['height']).split()[0].replace(',', '.'))
        elif 'building:levels' in t: hgt = float(t['building:levels'])*3.1 + 1.2
    except ValueError: hgt = None
    if hgt is None:
        b = t.get('building', 'yes')
        hgt = 3.2 if b in ('garage', 'garages', 'shed', 'carport') else (11.0 if area > 2500 else (7.4 if area > 120 else 5.6))
        hgt *= 0.85 + 0.3*rng.random()
    p = pts[:-1]
    if np.dot(p[:, 0], np.roll(p[:, 1], -1)) - np.dot(np.roll(p[:, 0], -1), p[:, 1]) < 0: p = p[::-1]
    brecs.append((p, min(hgt, 140.0), t.get('building', 'yes')))
    cv2.fillPoly(A, [ipts(poly_px(e['geometry']))], 255, cv2.LINE_AA, SH)
# Keep the masks opaque. Browsers discard RGB values under zero alpha
# during premultiplication. Water already comes from the elevation grid.
A = cv2.dilate(A, np.ones((3, 3), np.uint8))
lm = np.dstack([G, A, R])  # cv2 BGR -> RGB
cv2.imwrite(os.path.join(OUT, 'landmap.png'), lm, [cv2.IMWRITE_PNG_COMPRESSION, 9])

# ---- trees: jittered samples in wooded areas near the bridges ----
Gf = G.astype(np.float32)/255; Rf = R.astype(np.float32)/255; Af = A.astype(np.float32)/255
gx, gy = np.meshgrid(np.arange(-2600, 2600, 11.0), np.arange(-2600, 2600, 11.0))
tx = (gx + rng.uniform(-5, 5, gx.shape)).ravel(); ty = (gy + rng.uniform(-5, 5, gy.shape)).ravel()
pi_ = ((tx + NEAR/2)/NEAR*LM).astype(int); pj = ((NEAR/2 - ty)/NEAR*LM).astype(int)
fg = Gf[pj, pi_]; rd = Rf[pj, pi_]; bt = Af[pj, pi_]
hi_ = ((ty*-1 + NEAR/2)/NEAR*(NN-1)).astype(int); hj = ((tx + NEAR/2)/NEAR*(NN-1)).astype(int)
hh = h[hi_, hj]
dens = np.where(fg > 0.9, 0.92, np.where(fg > 0.5, 0.45, 0.06)) * (rd < 0.15) * (bt < 0.1) * (hh > 1.5)
# keep clear of the bridge corridors
for c, u in [(PL_C, PL_U), (QB_C, QB_U)]:
    S, T = to_su(tx, ty, c, u); dens *= ~((np.abs(T) < 26) & (np.abs(S) < 1300))
keep = rng.random(tx.shape) < dens
tx, ty = tx[keep], ty[keep]
kind = (rng.random(tx.shape) < 0.42).astype(np.uint8)  # 0 conifer, 1 bare deciduous
scale = np.clip(rng.normal(1.0, 0.22, tx.shape), 0.55, 1.6)
trees = np.zeros(len(tx), dtype=[('x', '<i2'), ('y', '<i2'), ('k', 'u1'), ('s', 'u1')])
trees['x'] = np.round(tx*4); trees['y'] = np.round(ty*4); trees['k'] = kind; trees['s'] = np.round(scale*100)

# ---- tall buildings (skyline) + landmarks ----
tall = json.load(open(os.path.join(RAW, 'tall.json')))['elements']
trecs = []
for e in tall:
    geom = e.get('geometry') or (next((m['geometry'] for m in e.get('members', []) if m.get('role') == 'outer' and 'geometry' in m), None))
    if not geom: continue
    pts = np.array([enu(q['lat'], q['lon']) for q in geom]); cx, cy = pts.mean(axis=0)
    if math.hypot(cx, cy) <= 3900: continue
    t = e['tags']
    try: hgt = float(str(t.get('height', '')).split()[0]) if t.get('height') else float(t.get('building:levels'))*3.2 + 2
    except (ValueError, TypeError): continue
    p = pts[:-1] if np.allclose(pts[0], pts[-1]) else pts
    if np.dot(p[:, 0], np.roll(p[:, 1], -1)) - np.dot(np.roll(p[:, 0], -1), p[:, 1]) < 0: p = p[::-1]
    trecs.append((p, hgt, 'tall'))

# ---- write packs ----
def pack_buildings(recs, scale):
    out = bytearray(struct.pack('<I', len(recs)))
    for p, hgt, b in recs:
        out += struct.pack('<HH', len(p), int(round(hgt*10)))
        out += np.round(p*scale).astype('<i2' if scale <= 4 else '<i4').tobytes()
    return bytes(out)
def wdef(name, data):
    open(os.path.join(OUT, name), 'wb').write(zlib.compress(data, 9))
near_q = np.round(h*10).astype('<i2'); far_q = np.round(np.clip(far_h, -50, 2000)).astype('<i2')
wdef('terrain.bin', near_q.tobytes() + far_q.tobytes())
wdef('buildings.bin', pack_buildings(brecs, 4))
wdef('skyline.bin', pack_buildings(trecs, 1))
wdef('trees.bin', trees.tobytes())
lamps_a = np.array(lamps, np.float32) if lamps else np.zeros((0, 3), np.float32)
wdef('lamps.bin', lamps_a.astype('<f4').tobytes())
rail = json.load(open(os.path.join(RAW, 'rail.json')))['elements']
rail_lines = [[list(map(lambda v: round(v, 1), enu(q['lat'], q['lon']))) for q in e['geometry']] for e in rail if 'geometry' in e]
world = {
    'origin': {'lat': LAT0, 'lon': LON0}, 'waterDem': WATER_DEM,
    'near': {'size': NEAR, 'n': NN, 'scale': 0.1}, 'far': {'size': 98304.0, 'n': far_q.shape[0], 'scale': 1.0}, 'landmap': {'size': NEAR, 'px': LM},
    'pl': {'c': PL_C, 'u': PL_U, 'tower': PL_TOWER, 'anch': PL_ANCH},
    'qb': {'c': QB_C, 'u': QB_U, 'deck': QB_DECK},
    'counts': {'buildings': len(brecs), 'skyline': len(trecs), 'trees': int(len(trees)), 'lamps': len(lamps)},
    'rail': rail_lines,
}
json.dump(world, open(os.path.join(OUT, 'world.json'), 'w'), separators=(',', ':'))
print(json.dumps(world['counts']), 'PL', PL_C, PL_U, 'QB', QB_C)
for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(os.path.join(OUT, f)))
