"""Project AWS Terrain Tiles onto each local bridge frame. Requires numpy and Pillow."""
import json, math, sys, zlib
from pathlib import Path

import numpy as np

from fetch_dem import get_tile, tile_xy


def tile_grid(x, y, z):
    out = np.zeros_like(x)
    for i in range(int(x.min()), int(x.max())+1):
        for j in range(int(y.min()), int(y.max())+1):
            use = (x >= i) & (x < i+1) & (y >= j) & (y < j+1)
            if not np.any(use):
                continue
            img = get_tile(z, i, j)
            out[use] = img[((y[use]-j)*256).astype(int), ((x[use]-i)*256).astype(int)]
    return out


def bake(key, points):
    (a, b), (c, d) = points
    ky = 111132
    kx = 111320*math.cos(math.radians((a+c)/2))
    dx, dy = (d-b)*kx, (c-a)*ky
    length = math.hypot(dx, dy)
    ux, uy = dx/length, dy/length
    half = 1400 if key == 'cf' else 520
    data = bytearray()
    for size, n, z in [(8192, 257, 12), (98304, 257, 9)]:
        # Real metres on land. Only the river section is compressed.
        axis = np.linspace(-size/2, size/2, n)
        x, s = np.meshgrid(axis, axis[::-1])
        offset = np.clip(s/half, -1, 1)
        s = s+length/2+offset*(length/2-half)
        tx, ty = tile_xy(a+(s*uy-x*ux)/ky, b+(s*ux+x*uy)/kx, z)
        h = tile_grid(tx, ty, z)
        print(key, z, h.min(), h.max(), np.sort(np.unique(h, return_counts=True)[0])[:12])
        data += np.rint(h*2).astype('<i2').tobytes()
    out = Path(__file__).resolve().parent.parent/'public'/'data'/f'regional-{key}-height.bin'
    out.write_bytes(zlib.compress(data, 9))


if __name__ == '__main__':
    for name, ends in json.load(sys.stdin).items():
        bake(name, ends)
