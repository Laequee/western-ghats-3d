# Build data/photos.js, data/facts_places.js and img/ from the research JSON (out_*.json, tout_*.json).
import json, sys, os, re, time, io, glob, urllib.request, urllib.parse
from PIL import Image
import socket
_gai = socket.getaddrinfo
socket.getaddrinfo = lambda h, *a, **k: [r for r in _gai(h, *a, **k) if r[0] == socket.AF_INET] or _gai(h, *a, **k)   # Wikimedia rate-limits this machine's IPv6 address; IPv4 works
RES, REPO = sys.argv[1], sys.argv[2]
UA = {'User-Agent': 'wg3d-build/1.0 (educational map)'}
OK = re.compile(r'^(cc0|cc[ -]by(-sa)?( \d\.\d)?|public domain|pd.*)', re.I)
def get(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r: return r.read()
        except Exception as e:
            if i == tries - 1: raise
            time.sleep((8 if '429' in str(e) else 2) * (i + 1))
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
strip = lambda h: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', h or '')).strip()
os.makedirs(os.path.join(REPO, 'img'), exist_ok=True)
photos, facts, bad, done = {}, {}, [], set()
CP = os.path.join(RES, 'meta_cache.json'); cache = json.load(open(CP, encoding='utf-8')) if os.path.exists(CP) else {}
for f in sorted(glob.glob(os.path.join(RES, 'out_*.json'))) + sorted(glob.glob(os.path.join(RES, 'tout_*.json'))):   # landform places, then tourist places
    for e in json.load(open(f, encoding='utf-8')):
        n = e['n']
        if n in done: continue   # the same place from two research files: keep the first
        done.add(n); fx = {k: v for k, v in (e.get('facts') or {}).items() if isinstance(v, str) and v.strip()}
        if fx or e.get('sources'): facts[n] = {**fx, **({'est': True} if e.get('est') else {}), 'sources': e.get('sources', [])[:4]}
        for i, im in enumerate((e.get('images') or [])[:2]):
            t = im['file'] if im['file'].startswith('File:') else 'File:' + im['file']
            out = os.path.join(REPO, 'img', f'{slug(n)}-{i + 1}.jpg')
            try:
                if t not in cache:
                    q = json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'titles': t, 'prop': 'imageinfo', 'iiprop': 'url|extmetadata|size|mime', 'iiurlwidth': 1000, 'format': 'json'})))
                    ii = next(iter(q['query']['pages'].values()))['imageinfo'][0]
                    cache[t] = {k: ii[k] for k in ('thumburl', 'descriptionurl', 'mime')} | {'extmetadata': {k: ii['extmetadata'].get(k, {}) for k in ('LicenseShortName', 'Artist')}}
                    json.dump(cache, open(CP, 'w', encoding='utf-8')); time.sleep(1)
                ii = cache[t]; md = ii['extmetadata']
                lic = md.get('LicenseShortName', {}).get('value', '')
                if not OK.match(lic.strip()) or ii['mime'] not in ('image/jpeg', 'image/png'): bad.append((n, t, lic)); continue
                author = strip(md.get('Artist', {}).get('value', '')) or 'Unknown'
                if len(author) > 60: author = author[:57] + '…'
                if not os.path.exists(out):
                    img = Image.open(io.BytesIO(get(re.sub(r'/1000px-', '/960px-', ii['thumburl'])))).convert('RGB'); img.thumbnail((800, 800)); img.save(out, 'JPEG', quality=74, optimize=True, progressive=True)
                    time.sleep(0.3)
                im0 = Image.open(out); w, h = im0.size
                if w > 800 or h > 800: im0 = im0.convert('RGB'); im0.thumbnail((800, 800)); im0.save(out, 'JPEG', quality=74, optimize=True, progressive=True); w, h = im0.size
                photos.setdefault(n, []).append({'src': f'img/{slug(n)}-{i + 1}.jpg', 'w': w, 'h': h, 'cap': im.get('caption', n).rstrip('.'), 'author': author, 'license': lic, 'page': ii['descriptionurl']})
            except Exception as ex: bad.append((n, t, repr(ex)[:80]))
open(os.path.join(REPO, 'data', 'photos.js'), 'w', encoding='utf-8').write('// Photos for the place cards, from Wikimedia Commons (free licences; author and licence on each). Built by tools_build_photos.py.\nwindow.WG_PHOTOS = ' + json.dumps(photos, ensure_ascii=False, indent=0) + ';\n')
open(os.path.join(REPO, 'data', 'facts_places.js'), 'w', encoding='utf-8').write(
  '// Fact files for every place, researched from the sources listed on each. Merged into WG_FACTS: hand-written entries keep their fields.\n(() => { const add = ' + json.dumps(facts, ensure_ascii=False, indent=0) + ';\n'
  '  const F = window.WG_FACTS = window.WG_FACTS || {};\n  for (const n in add) { const a = add[n], f = F[n]; if (!f) { F[n] = a; continue; } for (const k in a) if (k === \'sources\') f.sources = [...new Set([...(f.sources || []), ...a.sources])].slice(0, 4); else if (!(k in f)) f[k] = a[k]; } })();\n')
print('places with photos', len(photos), 'photos', sum(map(len, photos.values())), 'facts', len(facts)); print('rejected', len(bad)); [print(' ', *b) for b in bad]
