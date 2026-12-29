"""Download CC0 assets from Poly Haven (https://polyhaven.com) into tools/raw/ph and bake game copies into public/assets."""
import json, os, urllib.request
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'raw', 'ph'); os.makedirs(RAW, exist_ok=True)
OUT = os.path.join(HERE, '..', 'public', 'assets'); os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'quebec-bridges-game'}
def get(url, path):
    if not os.path.exists(path):
        open(path, 'wb').write(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300).read())
    return path
def files(aid):
    return json.loads(urllib.request.urlopen(urllib.request.Request('https://api.polyhaven.com/files/' + aid, headers=UA)).read())
TEX = {  # asset id: (resolution, maps)
    'asphalt_02': ('2k', ['Diffuse', 'nor_gl', 'Rough']),
    'snow_02': ('1k', ['Diffuse', 'nor_gl', 'Rough']),
    'rock_face': ('1k', ['Diffuse', 'nor_gl', 'Rough']),
    'rusty_painted_metal': ('1k', ['Diffuse', 'nor_gl', 'Rough']),
    'metal_plate': ('1k', ['Diffuse', 'nor_gl', 'Rough']),
    'rustic_stone_wall': ('1k', ['Diffuse', 'nor_gl', 'Rough']),
    'concrete_wall_008': ('1k', ['Diffuse', 'nor_gl', 'Rough']),
}
SHORT = {'Diffuse': 'diff', 'nor_gl': 'nor', 'Rough': 'rough'}
for aid, (res, maps) in TEX.items():
    f = files(aid)
    for m in maps:
        src = get(f[m][res]['jpg']['url'], os.path.join(RAW, f'{aid}_{SHORT[m]}_{res}.jpg'))
        img = cv2.imread(src, cv2.IMREAD_COLOR)
        q = 84 if m == 'Diffuse' else 80
        if m == 'Rough':
            img = cv2.resize(img, (img.shape[1] // 2, img.shape[0] // 2), interpolation=cv2.INTER_AREA)
        cv2.imwrite(os.path.join(OUT, f'{aid}_{SHORT[m]}.jpg'), img, [cv2.IMWRITE_JPEG_QUALITY, q, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
        print(aid, m, img.shape)
# Sky: 8k HDR -> (a) 1k RGBE .hdr for image-based lighting, (b) upper-hemisphere LDR-encoded background in two JPEGs
HID = 'industrial_sunset_02_puresky'
f = files(HID)
src = get(f['hdri']['8k']['hdr']['url'], os.path.join(RAW, HID + '_8k.hdr'))
hdr = cv2.imread(src, cv2.IMREAD_ANYDEPTH | cv2.IMREAD_COLOR)  # BGR float32
print('hdr', hdr.shape, hdr.max())
env = cv2.resize(hdr, (1024, 512), interpolation=cv2.INTER_AREA)
cv2.imwrite(os.path.join(OUT, 'sky_env_1k.hdr'), env)
# Find sun: brightest region
lum = env[..., 0] * 0.07 + env[..., 1] * 0.72 + env[..., 2] * 0.21
y, x = np.unravel_index(np.argmax(cv2.GaussianBlur(lum, (9, 9), 0)), lum.shape)
info = {'sunU': float((x + 0.5) / 1024), 'sunV': float((y + 0.5) / 512)}
# Background: upper hemisphere (+ 6 deg below horizon), log-encoded so highlights survive 8-bit: v = log2(1+c*K)/log2(1+M*K)
H = hdr.shape[0]
top = hdr[: int(H * (0.5 + 6 / 180))]
top = cv2.resize(top, (6144, int(6144 * top.shape[0] / top.shape[1])), interpolation=cv2.INTER_AREA)
M = float(np.percentile(top, 99.995)); K = 16.0
enc = np.log2(1 + np.clip(top, 0, M) * K) / np.log2(1 + M * K)
cv2.imwrite(os.path.join(OUT, 'sky_bg.jpg'), np.clip(enc * 255 + 0.5, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 90, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
info.update({'bgMax': M, 'bgK': K, 'bgBelowDeg': 6, 'bgSize': [top.shape[1], top.shape[0]]})
json.dump(info, open(os.path.join(OUT, 'sky.json'), 'w'))
print(info)
