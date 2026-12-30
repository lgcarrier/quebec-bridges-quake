"""Bake the Boréal driver's glove. Run with NumPy and SciPy.

Adapted from the driver's subdivision cage in Overcast Rally (cockpit_geo.js).
The right glove is mirrored in the car. Millimetres from the centre of the
grip, with X pointing out, Y along the rim and Z towards the driver.
"""
from math import cos, sin, pi
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

RIM = 179
WRIST = np.array([18, -50, 76])
ARM = np.array([0, -.7, np.sqrt(.51)])
BACK = np.array([0, ARM[2], -ARM[1]])
# Suede, palm, facing, welt, copper tab, side panel.
SUEDE, GRIP, TRIM, THREAD, TAB, SIDE = range(6)
leather = np.array([[156, 146, 132], [61, 56, 52], [80, 71, 61],
                    [219, 189, 145], [178, 92, 47], [130, 121, 107]])
points, faces, seams = [], [], []


def point(x, y, z):
    points.append([x, y, z])
    return len(points)-1


def bridge(a, b, material, digit=0):
    for i, v in enumerate(a):
        j = (i+1) % len(a)
        panel = material(i)
        if panel is not None:
            faces.append(([v, a[j], b[j], b[i]], panel, digit))


def ramp(x):
    t = np.clip(x, 0, 1)
    return t*t*(3-2*t)


# A broad, low knuckle arch tapers into an oblique wrist. Leave an opening
# in the inner wall so the thumb grows out of the palm without a joint seam.
palm = []
for i, (x, y, z, r, w, cant) in enumerate([
    (31, 0, 6, 13, 42, 0), (30, -1, 13, 15, 43, 2), (26, -2, 19, 17, 44, 4),
    (23, -3, 26, 20, 44, 6), (21, -6, 35, 23, 43, 10), (19, -12, 45, 25, 39, 13),
    (17, -22, 56, 27, 36, 16), (17, -33, 65, 28, 29, 19),
    (18, -42, 71, 28, 26, 21), (*WRIST, 28, 22, 22),
]):
    row = []
    for j in range(20):
        if 2 < i < 6 and 6 < j < 12:
            row.append(None)
            continue
        u, t = cos(j*pi/10), sin(j*pi/10)
        slot = [0, .25, .50, .75, .95, 1][5-abs(j % 10-5)] * np.sign(t)
        f = slot + (t-slot)*ramp(i/5)
        arc = (w*f)**2/(2*RIM)*max(0, 1-i/6)
        tendon = max(0, u)*(-1)**(j+1)*max(0, 1-i/7)
        knuckle = max(0, t)**3*max(0, 1-i/8)
        row.append(point(x+r*u-arc+2.5*tendon+knuckle*(u*11-4), y+w*f-2*knuckle, z+cant*f+knuckle*2))
    palm.append(row)

for i in range(len(palm)-1):
    def panel(j):
        if 2 <= i < 6 and 6 <= j < 12:
            return None
        if (7 if i < 6 else 9) <= j < 14:
            return GRIP
        if j < 4:
            return SIDE
        return SUEDE
    bridge(palm[i], palm[i+1], panel)

# Oppose the thumb across the front. Its narrow, flattened tip curls
# just around the inside edge, leaving the wheel controls accessible.
thumb = [palm[2][6:13] + [palm[i][12] for i in (3, 4, 5)] +
         palm[6][12:5:-1] + [palm[i][6] for i in (5, 4, 3)]]
for x, y, z, w, h, roll, skew in [
    (3, 3, 40, 33, 20, .16, -6), (-7, 9, 38, 24, 18, .36, -4),
    (-13, 12, 34, 18, 16, .51, -2), (-18, 13, 28, 15, 14, .74, -1),
    (-23, 15, 21, 14, 13, 1.02, 0), (-27, 15, 14, 13, 12, 1.32, 0),
    (-29, 15, 8, 12, 11, 1.56, 0), (-29, 14, 3, 10, 10, 1.65, 0), (-29, 14, -1, 7, 6, 1.8, 0)
]:
    loop = []
    for j in range(20):
        a = -(j+2)*pi/10
        u, v = cos(a), sin(a)
        loop.append(point(x-sin(roll)*h*v, y+w*u+skew*v, z+cos(roll)*h*v))
    bridge(thumb[-1], loop, lambda j: GRIP if z < 0 or 1 <= j < 13 else SUEDE, 1)
    thumb.append(loop)
faces.append((thumb[-1], GRIP, 1))

# Split one ring into four loops with shared webs. Angle, girth and
# terminal flexion vary from index to little finger. Digit IDs survive
# subdivision so contact can be measured independently for all five pads.
base = palm[0]
web = [base[5], point(31, 21, 5), point(32, 1, 5), point(31, -20, 5), base[15]]
for f, (tip, width, center) in enumerate([(2.20, 11.6, 32), (2.47, 11.7, 11),
                                         (2.31, 11.3, -10), (2.00, 10.1, -30)]):
    j, k = 24-2*f, 6+2*f
    row = [base[j%20], base[(j-1)%20], base[(j-2)%20], web[f+1],
           base[k+2], base[k+1], base[k], web[f]]
    first, last = (4 if f == 3 else 3), (4 if f == 0 else 6)
    for angle, radius, thickness in [
        (-.04, 31, 1), (-.47, 31, 1), (-1.02, 31, .96), (-1.54, 31, .96),
        (-tip+.31, 29, .93), (-tip, 28, .84), (-tip-.15, 27, .55)
    ]:
        loop = []
        for i in range(8):
            a = (1-i)*pi/4
            y = center*(1+angle*.028)+sin(a)*width*thickness
            d = radius+cos(a)*width*thickness
            loop.append(point(d*cos(angle)-y*y/(2*RIM), y, d*sin(angle)))
        bridge(row, loop, lambda j: GRIP if angle < -1.5 or first <= j <= last else SUEDE, 2+f)
        row = loop
    faces.append((row, GRIP, 2+f))

# Gathered leather, narrow bound strap and a short tail under the ribbing.
cuff = [palm[-1]]
for s, width, depth, fold in [
    (5, 29, 30, .75), (11, 29, 29, .8), (17, 28, 28, .7),
    (21, 28, 27, .7), (22, 30, 29, .5), (25, 31, 29, .45),
    (34, 31, 29, .4), (37, 30, 28, .4), (38, 29, 27, .6),
    (43, 30, 26, 1), (51, 30, 25, .4), (62, 29, 24, .2), (67, 26, 20, 0)
]:
    row = []
    for j in range(20):
        a = j*pi/10
        pinch = fold*(sin(2*a+s*.32)+.7*sin(3*a-s*.51))
        length = s + 1.7*sin(a-.6) + fold*cos(a+.2*s)
        p = WRIST + length*ARM + (depth+pinch)*sin(a)*BACK
        row.append(point(p[0]+(width+pinch)*cos(a), p[1], p[2]))

    def binding(j):
        if s == 34 and 3 <= j <= 5:
            return TAB
        if 21 < s <= 38:
            return TRIM
        if 9 <= j < 12 or s > 43:
            return GRIP
        return SIDE if j < 4 else SUEDE
    bridge(cuff[-1], row, binding)
    cuff.append(row)
faces.append((cuff[-1], GRIP, 0))

# Welt paths lie on edges of the cage. Subdivide them with the underlying
# leather, so they stay attached through the wrist bend and thumb saddle.
seams = [
    ([row[4] for row in palm+cuff[1:5]], .49),
    ([row[9] for row in reversed(palm[6:]+cuff[1:5])] + [row[13] for row in thumb[1:-1]], .56),
    ([row[17] for row in palm+cuff[1:5]], .46),
    (cuff[6]+[cuff[6][0]], .38), (cuff[7]+[cuff[7][0]], .38)
]


def subdivide(p, faces, paths):
    """Catmull-Clark, preserving material boundaries and seam paths."""
    centers = np.array([p[ids].mean(axis=0) for ids, _, _ in faces])
    edges, halves, quads = {}, [], []
    sums, counts = np.zeros_like(p), np.zeros((len(p), 1))
    first = len(p)+len(faces)
    for face, (ids, mat, digit) in enumerate(faces):
        loop = []
        for a, b in zip(ids, ids[1:]+ids[:1]):
            key = min(a, b), max(a, b)
            if key not in edges:
                edges[key] = first+len(halves)
                halves.append(.25*(p[a]+p[b]))
            mid = edges[key]
            loop.append(mid)
            halves[mid-first] += .25*centers[face]
            sums[a] += centers[face]+p[a]+p[b]
            counts[a] += 1
        for j, v in enumerate(ids):
            quads.append(([v, loop[j], len(p)+face, loop[j-1]], mat, digit))
    assert len(p)-len(edges)+len(faces) == 2
    updated = p*(1-3/counts)+sums/counts**2
    result = []
    for path, radius in paths:
        row = [path[0]]
        for a, b in zip(path, path[1:]):
            row.extend([edges[min(a,b), max(a,b)], b])
        result.append((row, radius))
    return np.vstack([updated, centers, halves]), quads, result


p, faces, seams = subdivide(np.array(points, dtype=float), faces, seams)
patches = np.array([ids for ids, _, _ in faces])
p, faces, seams = subdivide(p, faces, seams)

# Light tension over the knuckles, diagonal wrinkles at the thumb and
# compression folds beside the strap. Avoid displacing the finger pads.
x, y, z = p.T
tension = ramp((x-12)/19)*ramp((32-abs(z-32))/25)
x += 1.18*tension*np.sin(.285*z+.083*y+1.1*np.sin(.194*y))
# Creases run obliquely from the thumb web across the front panel.
pull = ramp((y+8)/26)*ramp((30-abs(z-36))/16)*ramp((x+18)/25)
fold = (z-.59*x+.32*y-38)/3.3
y += pull*(.85*np.exp(-(fold-1.25)**2)-1.38*np.exp(-fold**2)+.55*np.exp(-(fold+1.42)**2))
d = (p-WRIST)@ARM
across = (p-WRIST)-d[:, None]*ARM
a = np.arctan2(across@BACK, across[:, 0])
pinch = np.sin(.236*d+1.3*np.sin(2*a+.059*d))+.45*np.sin(.435*d+3*a)
weight = ramp((d+39)/30)*ramp((22-d)/10)
p += across*(weight*((.88-.45*np.sin(a))*pinch-.38*np.maximum(0, -pinch)**2)/30)[:, None]

# Compress padding against the actual torus, preserving the silhouette.
rho = np.hypot(x+RIM, y)
dist = np.hypot(rho-RIM, z)
delta = np.clip(18.65+.055*(dist-18.65), 18.25, 19.1)-dist
offset = delta*ramp((26-dist)/4)/dist
x += (x+RIM)*(rho-RIM)*offset/rho
y += y*(rho-RIM)*offset/rho
z += z*offset

# Weld all shading normals before cutting out the coloured panels.
quads = np.array([ids for ids, _, _ in faces])
tri = quads[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)
v0, v1, v2 = p[tri].transpose(1, 0, 2)
cross = np.cross(v1-v0, v2-v0)
norm = np.zeros_like(p)
for i in range(3):
    np.add.at(norm, tri[:, i], cross)


def unit(v):
    return v / np.linalg.norm(v, axis=1)[:, None]


norm = unit(norm)
assert np.all(np.sum(cross*norm[tri].sum(axis=1), axis=1) > 0), 'Folded glove face'

def occlusion():
    """Integrate nearby facing patches over the outward hemisphere.

    Sample the coarser subdivision for area, retaining the final vertex
    normals so the valleys between fingers and the thumb web read in shade.
    """
    quads = p[patches]
    center = quads.mean(axis=1)
    area = .5*np.cross(quads[:, 2]-quads[:, 0], quads[:, 3]-quads[:, 1])
    result = np.empty(len(p))
    for start in range(0, len(p), 128):
        rows = slice(start, start+128)
        r = center[None, :, :]-p[rows, None, :]
        d2 = np.einsum('ijk,ijk->ij', r, r)
        outgoing = np.maximum(0, np.einsum('ijk,ik->ij', r, norm[rows]))
        facing = np.maximum(0, -np.einsum('ijk,jk->ij', r, area))
        distance = np.maximum(0, 1-d2/32**2)
        result[rows] = np.sum(outgoing*facing*distance/(d2+2)**2, axis=1)/pi
    return np.minimum(result, .8)


# Darken the grip bed, joint valleys, the turned welt and the cuff overlap.
ao = 1-.57*ramp((28-dist)/9)-.42*ramp((d-36)/11)
ao *= 1-.91*occlusion()
ao *= 1-.14*pull*np.exp(-fold**2)
ao *= 1-.12*weight*np.maximum(0, -pinch)
line_distance = cKDTree(p[np.concatenate([path for path, _ in seams])]).query(p)[0]
ao *= 1-.34*np.exp(-(line_distance/1.82)**2)
panel_ids = np.array([mat for _, mat, _ in faces])
digits = np.zeros(len(p), 'u1')
for ids, _, digit in faces:
    if digit:
        digits[ids] = digit
# A suede swatch projected along the main normal of each quad avoids
# stretching the grain into streaks down the sides of the fingers.
axis = abs(norm[quads].sum(axis=1)).argmax(axis=1)
keys, idx = np.unique(quads+len(p)*(3*panel_ids+axis)[:, None], return_inverse=True)
idx = idx.reshape(-1, 4)[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)
panel_axis, source = np.divmod(keys, len(p))
panel_ids, axis = np.divmod(panel_axis, 3)
colors = leather[panel_ids]*np.sqrt(ao[source, None])
verts = p[source]
normals = norm[source]
tags = digits[source] + (axis.astype("u1") << 3)

# Model the rolled edges as narrow raised welts, using the surface
# normal at each sample to keep them flush along the compound curves.
for path, radius in seams:
    line, up = p[path], norm[path]
    across = unit(np.cross(np.gradient(line, axis=0), up))
    phase = np.arange(6)[None, :, None]*pi/3
    radial = across[:, None, :]*np.sin(phase)+up[:, None, :]*np.cos(phase)
    pipe = (line+.10*up)[:, None, :]+radius*radial
    a = np.arange((len(path)-1)*6)
    b = a//6*6+(a+1)%6
    stitches = np.stack([a, b, a+6, b, b+6, a+6], axis=1).reshape(-1, 3)
    idx = np.vstack([idx, len(verts)+stitches])
    verts = np.vstack([verts, pipe.reshape(-1, 3)])
    normals = np.vstack([normals, radial.reshape(-1, 3)])
    colors = np.vstack([colors, np.repeat(leather[THREAD][None], pipe.size//3, axis=0)])
    tags = np.concatenate([tags, np.zeros(pipe.size//3, 'u1')])

assert len(verts) < 65536
dest = Path(__file__).resolve().parents[1]/'src'/'render'/'grip.bin'
with dest.open('wb') as out:
    np.array([len(verts), idx.size], '<u4').tofile(out)
    np.rint(verts*100).astype('<i2').tofile(out)
    np.rint(normals*127).astype('i1').tofile(out)
    np.rint(colors).astype('u1').tofile(out)
    idx.astype('<u2').tofile(out)
    tags.tofile(out)
print(f'{len(verts)} vertices, {len(idx)} triangles, {dest.stat().st_size} bytes')
