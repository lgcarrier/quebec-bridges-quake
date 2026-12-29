"""Fetch AWS Terrain Tiles (Terrarium encoding; sources incl. CDEM / SRTM / GMTED) and resample into the
game's local ENU grid. Writes tools/raw/dem_near.npy and dem_far.npy (float32, meters, row 0 = north)."""
import math, os, io, urllib.request
import numpy as np
from PIL import Image
from geo import LAT0, LON0, KX, KY
RAW = os.path.join(os.path.dirname(__file__), 'raw')
CACHE = os.path.join(RAW, 'tiles'); os.makedirs(CACHE, exist_ok=True)
def tile_xy(lat, lon, z):
    n = 2**z
    x = (lon + 180) / 360 * n
    y = (1 - np.log(np.tan(np.radians(lat)) + 1/np.cos(np.radians(lat))) / math.pi) / 2 * n
    return x, y
def get_tile(z, x, y):
    p = os.path.join(CACHE, f'{z}_{x}_{y}.png')
    if not os.path.exists(p):
        url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
        req = urllib.request.Request(url, headers={'User-Agent': 'quebec-bridges-game'})
        open(p, 'wb').write(urllib.request.urlopen(req, timeout=60).read())
    a = np.asarray(Image.open(p).convert('RGB')).astype(np.float64)
    return (a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256) - 32768
def sample_grid(z, size_m, n):
    # grid of n x n samples covering [-size/2, size/2] in x (east) and y (north); row 0 = north
    half = size_m / 2
    xs = np.linspace(-half, half, n); ys = np.linspace(half, -half, n)
    X, Y = np.meshgrid(xs, ys)
    lon = LON0 + X / KX; lat = LAT0 + Y / KY
    tx, ty = tile_xy(lat, lon, z)
    x0, x1 = int(tx.min()), int(tx.max()); y0, y1 = int(ty.min()), int(ty.max())
    mosaic = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))
    for ty_ in range(y0, y1 + 1):
        for tx_ in range(x0, x1 + 1):
            mosaic[(ty_ - y0) * 256:(ty_ - y0 + 1) * 256, (tx_ - x0) * 256:(tx_ - x0 + 1) * 256] = get_tile(z, tx_, ty_)
    px = (tx - x0) * 256 - 0.5; py = (ty - y0) * 256 - 0.5
    ix = np.clip(np.floor(px).astype(int), 0, mosaic.shape[1] - 2); iy = np.clip(np.floor(py).astype(int), 0, mosaic.shape[0] - 2)
    fx = px - ix; fy = py - iy
    h = (mosaic[iy, ix] * (1 - fx) * (1 - fy) + mosaic[iy, ix + 1] * fx * (1 - fy) + mosaic[iy + 1, ix] * (1 - fx) * fy + mosaic[iy + 1, ix + 1] * fx * fy)
    print('z', z, 'tiles', (x1 - x0 + 1) * (y1 - y0 + 1), 'range', h.min(), h.max())
    return h.astype(np.float32)
if __name__ == '__main__':
    np.save(os.path.join(RAW, 'dem_near.npy'), sample_grid(15, 8192, 1025))
    np.save(os.path.join(RAW, 'dem_far.npy'), sample_grid(10, 98304, 513))
