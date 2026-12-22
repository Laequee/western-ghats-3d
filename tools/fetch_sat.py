"""Download Sentinel-2 cloudless 2016 (EOX, CC BY 4.0) web-mercator tiles at zoom 10.
Attribution: Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)
Usage: python tools/fetch_sat.py sat10"""
import math, os, sys, urllib.request, concurrent.futures as cf
Z = 10; W, E, S, N = 72.5, 84.5, 7.8, 22.8
td = sys.argv[1]; os.makedirs(td, exist_ok=True)
def tx(lon): return (lon + 180) / 360 * 2 ** Z
def ty(lat): r = math.radians(lat); return (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2 ** Z
jobs = [(x, y) for x in range(int(tx(W)), int(tx(E)) + 1) for y in range(int(ty(N)), int(ty(S)) + 1)]
def get(j):
    x, y = j; p = os.path.join(td, f'{x}_{y}.jpg')
    if os.path.exists(p) and os.path.getsize(p) > 500: return 0
    for a in range(8):
        try:
            req = urllib.request.Request(f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{Z}/{y}/{x}.jpg', headers={'User-Agent': 'terrain-atlas-builder'})
            with urllib.request.urlopen(req, timeout=40) as r: data = r.read()
            open(p + '.part', 'wb').write(data); os.replace(p + '.part', p); return 1
        except Exception: pass
    return -1
with cf.ThreadPoolExecutor(6) as ex: r = list(ex.map(get, jobs))
print(len(jobs), 'tiles; new', r.count(1), 'failed', r.count(-1))
