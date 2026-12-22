"""Build satellite textures from tools/fetch_sat.py tiles, reprojected to the terrain's lat/lon grid.
Usage: python tools/build_sat.py sat10 data"""
import math, os, sys, io, json, base64, glob
import numpy as np
from PIL import Image, ImageEnhance
Z = 10; W, E, S, N = 72.5, 84.5, 7.8, 22.8
td, od = sys.argv[1], sys.argv[2]
def tx(lon): return (np.asarray(lon, float) + 180) / 360 * 2 ** Z
def ty(lat): r = np.radians(np.asarray(lat, float)); return (1 - np.log(np.tan(r) + 1 / np.cos(r)) / np.pi) / 2 * 2 ** Z
x0, x1 = int(tx(W)), int(tx(E)); y0, y1 = int(ty(N)), int(ty(S))
big = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256, 3), np.uint8)
for x in range(x0, x1 + 1):
    for y in range(y0, y1 + 1):
        a = np.asarray(Image.open(os.path.join(td, f'{x}_{y}.jpg')).convert('RGB'))
        big[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a
def sample(lat_top, lat_bot, lon_l, lon_r, w, h):
    lons = lon_l + (np.arange(w) + 0.5) / w * (lon_r - lon_l)
    lats = lat_top - (np.arange(h) + 0.5) / h * (lat_top - lat_bot)
    px = (tx(lons) - x0) * 256 - 0.5; py = (ty(lats) - y0) * 256 - 0.5
    ix = np.clip(np.floor(px).astype(int), 0, big.shape[1] - 2); fx = np.clip(px - ix, 0, 1)[None, :, None]
    iy = np.clip(np.floor(py).astype(int), 0, big.shape[0] - 2); fy = np.clip(py - iy, 0, 1)[:, None, None]
    b = big.astype(np.float32)
    top = b[iy][:, ix] * (1 - fx) + b[iy][:, ix + 1] * fx
    bot = b[iy + 1][:, ix] * (1 - fx) + b[iy + 1][:, ix + 1] * fx
    img = Image.fromarray(np.clip(top * (1 - fy) + bot * fy, 0, 255).astype(np.uint8))
    img = ImageEnhance.Color(img).enhance(1.12); img = ImageEnhance.Contrast(img).enhance(1.06)
    return img
def durl(img, q):
    bio = io.BytesIO(); img.save(bio, 'JPEG', quality=q, optimize=True, progressive=False)
    return 'data:image/jpeg;base64,' + base64.b64encode(bio.getvalue()).decode()
for f in glob.glob(os.path.join(od, 's_*.js')): os.remove(f)
ov = sample(N, S, W, E, 2400, 3000)
open(os.path.join(od, 'sat_overview.js'), 'w').write('window.WG_SAT_OV="' + durl(ov, 80) + '";\n')
src = open(os.path.join(od, 'overview.js')).read()
chunks = json.loads(src[src.index('{'):src.rindex('}') + 1])['chunks']
for k in chunks:
    la, lo = map(int, k.split('_'))
    img = sample(la + 1, la, lo, lo + 1, 640, 640)
    open(os.path.join(od, f's_{k}.js'), 'w').write(f'WG_SAT("{k}","{durl(img, 78)}");\n')
print('overview', ov.size, 'chunks', len(chunks))
