"""All-India context layer: a light terrain + satellite map of the whole country around the
detailed peninsula, plus rivers, state lines and the national outline for the full extent.
Run after build_data.py. Usage: python tools/build_context.py <workdir> <data dir> <natural-earth dir>
  workdir gets tiles7/ (AWS Terrain Tiles) and sat7/ (Sentinel-2 cloudless 2016, EOX, CC BY 4.0).
  natural-earth dir needs ne_10m_rivers_lake_centerlines, ne_10m_admin_1_states_provinces_lines,
  ne_10m_lakes and ne_10m_admin_0_countries_ind (India's official point of view) as .geojson."""
import math, os, sys, io, json, base64, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance
W, E, S, N, ST = 66.0, 99.0, 5.5, 38.0, 0.05             # context box and grid step
MW, ME, MS, MN = 72.5, 84.5, 7.8, 22.8                   # detailed box (build_data.py)
work, od, ned = sys.argv[1], sys.argv[2], sys.argv[3]
def tx(lon, z): return (np.asarray(lon, float) + 180) / 360 * 2 ** z
def ty(lat, z): r = np.radians(np.asarray(lat, float)); return (1 - np.log(np.tan(r) + 1 / np.cos(r)) / np.pi) / 2 * 2 ** z
def fetch(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 300: return 0
    for _ in range(8):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'terrain-atlas-builder'})
            with urllib.request.urlopen(req, timeout=40) as r: data = r.read()
            open(path + '.part', 'wb').write(data); os.replace(path + '.part', path); return 1
        except Exception: pass
    return -1
def mosaic(z, folder, url, ext):
    os.makedirs(folder, exist_ok=True)
    x0, x1, y0, y1 = int(tx(W, z)), int(tx(E, z)), int(ty(N, z)), int(ty(S, z))
    jobs = [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
    with cf.ThreadPoolExecutor(6) as ex:
        res = list(ex.map(lambda j: fetch(url.format(z=z, x=j[0], y=j[1]), os.path.join(folder, f'{j[0]}_{j[1]}.{ext}')), jobs))
    print(folder, len(jobs), 'tiles, failed', res.count(-1))
    big = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256, 3), np.float32)
    for x, y in jobs:
        big[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = np.asarray(Image.open(os.path.join(folder, f'{x}_{y}.{ext}')).convert('RGB'), np.float32)
    def sample(lats, lons):
        px = (tx(lons, z) - x0) * 256 - 0.5; py = (ty(lats, z) - y0) * 256 - 0.5
        ix = np.clip(np.floor(px).astype(int), 0, big.shape[1] - 2); fx = np.clip(px - ix, 0, 1)[None, :, None]
        iy = np.clip(np.floor(py).astype(int), 0, big.shape[0] - 2); fy = np.clip(py - iy, 0, 1)[:, None, None]
        top = big[iy][:, ix] * (1 - fx) + big[iy][:, ix + 1] * fx; bot = big[iy + 1][:, ix] * (1 - fx) + big[iy + 1][:, ix + 1] * fx
        return top * (1 - fy) + bot * fy
    return sample
lons = W + np.arange(round((E - W) / ST) + 1) * ST; lats = N - np.arange(round((N - S) / ST) + 1) * ST
# terrain
dem = mosaic(7, os.path.join(work, 'tiles7'), 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', 'png')
a = dem(lats, lons); zz = np.clip(np.round(a[:, :, 0] * 256 + a[:, :, 1] + a[:, :, 2] / 256 - 32768), -500, 8800).astype('<i2')
# India mask (official Indian point of view)
# 0 = sea, 1 = India, 2 = another country (only foreign land is greyed out on the map)
feats = json.load(open(os.path.join(ned, 'ne_10m_admin_0_countries_ind.geojson'), encoding='utf-8'))['features']
im = Image.new('L', (len(lons), len(lats)), 0); dr = ImageDraw.Draw(im)
P = lambda ring: [((x - W) / ST, (N - y) / ST) for x, y in ring]
for f in sorted(feats, key=lambda f: f['properties'].get('ADM0_A3') == 'IND'):   # India last, so it wins on shared edges
    g = f['geometry']; v = 1 if f['properties'].get('ADM0_A3') == 'IND' else 2
    if not g: continue
    for poly in (g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]):
        dr.polygon(P(poly[0]), fill=v)
        for hole in poly[1:]: dr.polygon(P(hole), fill=0)
mask = np.asarray(im, np.uint8)
b64 = lambda g: base64.b64encode(np.ascontiguousarray(g).tobytes()).decode()
open(os.path.join(od, 'context.js'), 'w').write('window.WG_CONTEXT=' + json.dumps({'w': len(lons), 'h': len(lats), 'west': W, 'east': E, 'north': N, 'south': S, 'step': ST, 'z': b64(zz), 'mask': b64(mask)}) + ';\n')
print('context grid', zz.shape, 'max', int(zz.max()), 'india cells', int((mask == 1).sum()), 'foreign', int((mask == 2).sum()))
# satellite
sat = mosaic(7, os.path.join(work, 'sat7'), 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg', 'jpg')
SW, SH = 2048, 2016
sv = sat(N - (np.arange(SH) + .5) / SH * (N - S), W + (np.arange(SW) + .5) / SW * (E - W))
# The 2016 mosaic has haze seams between scenes over the northern plains. Take the broad colour
# from NASA Blue Marble Next Generation (public domain, seamless) and keep Sentinel's fine detail.
# Only north of the peninsula box, so the detailed area is untouched.
bmp = os.path.join(work, 'bluemarble.jpg')
fetch(f'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=BlueMarble_NextGeneration&STYLES=&CRS=EPSG:4326&BBOX={S},{W},{N},{E}&WIDTH={SW}&HEIGHT={SH}&FORMAT=image/jpeg', bmp)
from PIL import ImageFilter
blur = lambda arr: np.asarray(Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7)), np.float32) + 4
bm = np.asarray(Image.open(bmp).convert('RGB').resize((SW, SH)), np.float32)
gain = blur(bm) / blur(sv)
rows = N - (np.arange(SH) + .5) / SH * (N - S)
ref = gain[(rows > 19) & (rows < 22.5)][:, int((MW - W) / (E - W) * SW):int((ME - W) / (E - W) * SW)]
gain /= np.median(ref.reshape(-1, 3), axis=0)
gL = gain.mean(axis=2, keepdims=True); gain = gL * (gain / gL) ** 0.25   # mostly brightness, a little colour
t = np.clip((rows - 23.0) / 1.5, 0, 1); wgt = (t * t * (3 - 2 * t))[:, None, None]
sv = sv * (1 + (np.clip(gain, 0.4, 2.5) - 1) * wgt)
img = Image.fromarray(np.clip(sv, 0, 255).astype(np.uint8))
img = ImageEnhance.Color(img).enhance(1.12); img = ImageEnhance.Contrast(img).enhance(1.06)
bio = io.BytesIO(); img.save(bio, 'JPEG', quality=72, optimize=True)
open(os.path.join(od, 'sat_context.js'), 'w').write('window.WG_SAT_CTX="data:image/jpeg;base64,' + base64.b64encode(bio.getvalue()).decode() + '";\n')
print('sat context', len(bio.getvalue()) // 1024, 'KB')
img.resize((660, 650)).save(os.path.join(work, 'sat_context_preview.jpg'))
# overlays for the whole extent: full detail inside the peninsula box, lighter outside
inMain = lambda c: MW - 0.2 <= c[0] <= ME + 0.2 and MS - 0.2 <= c[1] <= MN + 0.2
inCtx = lambda c: W <= c[0] <= E and S <= c[1] <= N
def simplify(line):
    out = [line[0]]
    for c in line[1:]:
        tol = 0.006 if inMain(c) else 0.03
        if abs(c[0] - out[-1][0]) + abs(c[1] - out[-1][1]) >= tol: out.append(c)
    if out[-1] != line[-1]: out.append(line[-1])
    return [[round(c[0], 4), round(c[1], 4)] for c in out]
def lines_of(g):
    t, c = g['type'], g['coordinates']
    return [c] if t == 'LineString' else c if t in ('MultiLineString', 'Polygon') else [r for p in c for r in p] if t == 'MultiPolygon' else []
def clip(lines, keep=inCtx):
    res = []
    for l in lines:
        seg = []
        for c in l:
            if keep(c): seg.append(c)
            else:
                if len(seg) > 1: res.append(seg)
                seg = []
        if len(seg) > 1: res.append(seg)
    return [simplify(s) for s in res]
load = lambda n: json.load(open(os.path.join(ned, n), encoding='utf-8'))['features']
rivers = {}
for f in load('ne_10m_rivers_lake_centerlines.geojson'):
    p = f['properties']; nm = (p.get('name_en') or p.get('name') or '').replace('\u0101', 'a').replace('\u012b', 'i')
    big = (p.get('scalerank') or 9) <= 6
    segs = clip(lines_of(f['geometry']), (lambda c: inCtx(c)) if big else inMain)
    if segs: rivers.setdefault(nm, {'n': nm, 'r': p.get('scalerank', 9), 'l': []})['l'] += segs
states = []
for f in load('ne_10m_admin_1_states_provinces_lines.geojson'):
    if f['properties'].get('ADM0_A3') == 'IND': states += clip(lines_of(f['geometry']))
lakes = []
for f in load('ne_10m_lakes.geojson'):
    segs = clip(lines_of(f['geometry']))
    if segs: lakes.append({'n': f['properties'].get('name') or '', 'l': segs})
ig = [f for f in feats if f['properties'].get('ADM0_A3') == 'IND'][0]['geometry']
polys = ig['coordinates'] if ig['type'] == 'MultiPolygon' else [ig['coordinates']]
india = []
for poly in polys:
    ring = poly[0]
    if len(ring) > 30: india += clip([ring])
open(os.path.join(od, 'overlay.js'), 'w').write('window.WG_OVERLAY=' + json.dumps({'rivers': list(rivers.values()), 'states': states, 'lakes': lakes, 'india': india}, separators=(',', ':')) + ';\n')
print('rivers', len(rivers), 'state segs', len(states), 'india rings', len(india), 'overlay KB', os.path.getsize(os.path.join(od, 'overlay.js')) // 1024)
