"""World backdrop around the India map: coarse terrain + NASA Blue Marble Next Generation imagery
(public domain, via NASA GIBS) for a wide area, so the curved Earth reaches the horizon.
Usage: python tools/build_world.py <workdir> <data dir>"""
import os, sys, io, json, base64, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image, ImageEnhance
W, E, S, N, ST = 10.0, 150.0, -40.0, 80.0, 0.25
work, od = sys.argv[1], sys.argv[2]; os.makedirs(work, exist_ok=True)
def tx(lon, z): return (np.asarray(lon, float) + 180) / 360 * 2 ** z
def ty(lat, z): r = np.radians(np.asarray(lat, float)); return (1 - np.log(np.tan(r) + 1 / np.cos(r)) / np.pi) / 2 * 2 ** z
def fetch(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 300: return 0
    for _ in range(8):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'terrain-atlas-builder'})
            with urllib.request.urlopen(req, timeout=60) as r: data = r.read()
            open(path + '.part', 'wb').write(data); os.replace(path + '.part', path); return 1
        except Exception: pass
    return -1
Z = 5; folder = os.path.join(work, 'tiles5'); os.makedirs(folder, exist_ok=True)
x0, x1, y0, y1 = int(tx(W, Z)), int(tx(E, Z)), int(ty(N, Z)), int(ty(S, Z))
jobs = [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
with cf.ThreadPoolExecutor(6) as ex:
    res = list(ex.map(lambda j: fetch(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{j[0]}/{j[1]}.png', os.path.join(folder, f'{j[0]}_{j[1]}.png')), jobs))
print('terrain tiles', len(jobs), 'failed', res.count(-1))
big = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
for x, y in jobs:
    a = np.asarray(Image.open(os.path.join(folder, f'{x}_{y}.png')).convert('RGB'), np.float32)
    big[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[:, :, 0] * 256 + a[:, :, 1] + a[:, :, 2] / 256 - 32768
lons = W + np.arange(round((E - W) / ST) + 1) * ST; lats = N - np.arange(round((N - S) / ST) + 1) * ST
PX, PY = np.meshgrid((tx(lons, Z) - x0) * 256 - 0.5, (ty(lats, Z) - y0) * 256 - 0.5)
ix = np.clip(np.floor(PX).astype(int), 0, big.shape[1] - 2); iy = np.clip(np.floor(PY).astype(int), 0, big.shape[0] - 2); fx = PX - ix; fy = PY - iy
zz = (big[iy, ix] * (1 - fx) + big[iy, ix + 1] * fx) * (1 - fy) + (big[iy + 1, ix] * (1 - fx) + big[iy + 1, ix + 1] * fx) * fy
zz = np.clip(np.round(zz), -500, 8800).astype('<i2')
open(os.path.join(od, 'world.js'), 'w').write('window.WG_WORLD=' + json.dumps({'w': len(lons), 'h': len(lats), 'west': W, 'east': E, 'north': N, 'south': S, 'step': ST, 'z': base64.b64encode(zz.tobytes()).decode()}) + ';\n')
print('world grid', zz.shape)
SW, SH = 3584, 3072
bmp = os.path.join(work, 'bm_world.jpg')
r = fetch(f'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=BlueMarble_NextGeneration&STYLES=&CRS=EPSG:4326&BBOX={S},{W},{N},{E}&WIDTH={SW}&HEIGHT={SH}&FORMAT=image/jpeg', bmp)
img = Image.open(bmp).convert('RGB')
img = ImageEnhance.Color(img).enhance(1.08)
bio = io.BytesIO(); img.save(bio, 'JPEG', quality=70, optimize=True)
open(os.path.join(od, 'sat_world.js'), 'w').write('window.WG_SAT_WORLD="data:image/jpeg;base64,' + base64.b64encode(bio.getvalue()).decode() + '";\n')
img.resize((800, 640)).save(os.path.join(work, 'world_preview.jpg'))
print('sat world', img.size, len(bio.getvalue()) // 1024, 'KB')
