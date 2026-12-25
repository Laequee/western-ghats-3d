"""Local-script names for places, from Wikidata labels (CC0).
Run from the repo root:  python tools/build_native.py   -> data/native.js
Each place is matched through the English Wikipedia article already cited in data/facts*.js,
then checked by name and by distance, so a parent town never lends its name to a temple or a fall."""
import json, re, subprocess, sys, time, urllib.parse, urllib.request, math, io
UA = {'User-Agent': 'western-ghats-3d-map/1.0 (open source map; github.com/Laequee/western-ghats-3d)'}
LANG = {'Kerala': 'ml', 'Karnataka': 'kn', 'Tamil Nadu': 'ta', 'Maharashtra': 'mr', 'Goa': 'kok', 'Gujarat': 'gu', 'Andhra Pradesh': 'te', 'Telangana': 'te',
        'Odisha': 'or', 'West Bengal': 'bn', 'Assam': 'as', 'Punjab': 'pa', 'Puducherry': 'ta', 'Manipur': 'mni', 'Sikkim': 'ne'}
REGION = {'Nilgiris': 'Tamil Nadu', 'Cardamom Hills': 'Kerala', 'Malabar Coast': 'Kerala', 'Konkan': 'Maharashtra', 'Coromandel Coast': 'Tamil Nadu', 'Nallamala Hills': 'Andhra Pradesh',
          'Mysore Plateau': 'Karnataka', 'Telangana Plateau': 'Telangana', 'Maharashtra Plateau': 'Maharashtra', 'Sahyadri': 'Maharashtra'}
FALL = {'kok': ['mr', 'hi'], 'mni': ['hi'], 'as': ['hi'], 'ne': ['hi']}
def get(url):
    for i in range(7):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r: return json.load(r)
        except Exception as e:
            wait = 5 + 10 * i
            try: wait = max(wait, int(e.headers.get('Retry-After', 0)) + 1)
            except Exception: pass
            print('  waiting', wait, 's:', str(e)[:60], file=sys.stderr); time.sleep(min(wait, 120)); err = e
    raise err
src = subprocess.run(['node', '-e', "global.window={};for(const f of ['places','facts','facts_places','tourist'])require('./data/'+f+'.js');console.log(JSON.stringify({P:window.WG_PLACES.map(p=>({n:p.n,t:p.t,s:p.s||'',alt:p.alt||'',lat:p.lat,lon:p.lon})),F:Object.fromEntries(Object.entries(window.WG_FACTS).map(([k,v])=>[k,v.sources||[]]))}))"], capture_output=True, text=True, encoding='utf-8').stdout
D = json.loads(src); P, F = D['P'], D['F']
def title_of(p):
    for u in F.get(p['n'], []):
        m = re.match(r'https?://en\.wikipedia\.org/wiki/([^#?]+)', u)
        if m: return urllib.parse.unquote(m.group(1)).replace('_', ' ')
    return None
STOP = set('temple falls waterfall waterfalls dam fort beach national park wildlife sanctuary lake hill hills station the of and river reservoir tiger reserve palace caves cave peak ghat pass point view viewpoint sri shri'.split())
def toks(s): return {w for w in re.sub(r'\(.*?\)', ' ', s.lower()).replace('-', ' ').split() if re.sub(r'[^a-z]', '', w) and re.sub(r'[^a-z]', '', w) not in STOP}
def norm(s): return re.sub(r'[^a-z]', '', re.sub(r'\(.*?\)', '', s.lower()))
def same(p, title, label):
    names = [p['n']] + ([p['alt']] if p['alt'] else [])
    a = set().union(*[toks(x) for x in names]); a = {re.sub(r'[^a-z]', '', w) for w in a}
    for cand in (title, label or ''):
        b = {re.sub(r'[^a-z]', '', w) for w in toks(cand)}
        if not b: continue
        if b <= a or a <= b or norm(cand) in [norm(x) for x in names] or any(norm(x) and norm(x) in norm(cand) for x in p['n'].split('(')[:1]): return True
        if any(len(x) > 4 and (x[:5] == y[:5]) for x in a for y in b) and len(a & b) + 1 >= min(len(a), len(b)): return True
    return False
def km(a, b, c, d):
    r = math.radians; x = (r(d) - r(b)) * math.cos(r((a + c) / 2)); y = r(c) - r(a); return 6371 * math.hypot(x, y)
import os
CACHE = '../research/native_cache.json'
cache = json.load(io.open(CACHE, encoding='utf-8')) if os.path.exists(CACHE) else {}
want = {p['n']: title_of(p) for p in P}
titles = sorted({t for t in want.values() if t})
qid = cache.get('qid', {})
for i in range(0, len(titles) if not qid else 0, 45):
    j = get('https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageprops&ppprop=wikibase_item&titles=' + urllib.parse.quote('|'.join(titles[i:i + 45])))['query']
    back = {}
    for k in ('normalized', 'redirects'):
        for x in j.get(k, []): back[x['to']] = back.get(x['from'], x['from'])
    for pg in j['pages'].values():
        q = pg.get('pageprops', {}).get('wikibase_item')
        if q:
            t = pg['title']; qid[t] = q
            while t in back: t = back[t]; qid[t] = q
            for x in j.get('normalized', []) + j.get('redirects', []):
                if x['to'] == pg['title']: qid[x['from']] = q
    time.sleep(0.5)
for t in titles:   # two-step redirect chains
    if t not in qid: print('no item:', t, file=sys.stderr)
ids = sorted(set(qid.values())); ent = cache.get('ent', {}); ids = [q for q in ids if q not in ent]
langs = sorted(set(LANG.values()) | {'hi', 'mr', 'en'})
for i in range(0, len(ids), 25):
    j = get('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels|claims&languages=' + '|'.join(langs) + '&ids=' + '|'.join(ids[i:i + 25]))
    for q, e in j['entities'].items():
        c = None
        try: v = e['claims']['P625'][0]['mainsnak']['datavalue']['value']; c = (v['latitude'], v['longitude'])
        except Exception: pass
        ent[q] = {'l': {k: v['value'] for k, v in e.get('labels', {}).items()}, 'c': c}
    time.sleep(2)
json.dump({'qid': qid, 'ent': ent}, io.open(CACHE, 'w', encoding='utf-8'), ensure_ascii=False)
out, skipped = {}, []
for p in P:
    t = want[p['n']]; q = qid.get(t) if t else None
    if not q: skipped.append((p['n'], 'no article')); continue
    e = ent[q]; big = p['t'] in ('region', 'river')
    if not same(p, t, e['l'].get('en')): skipped.append((p['n'], 'name differs: ' + t)); continue
    if e['c'] and not big and km(p['lat'], p['lon'], *e['c']) > (60 if p['t'] == 'pass' else 25): skipped.append((p['n'], 'too far: ' + t)); continue
    states = [s.strip() for s in re.sub(r'\(.*?\)', '', p['s'] or REGION.get(p['n'], '')).split(',') if s.strip()]
    got = []
    for s in states[:2] or ['']:
        lg = LANG.get(s, 'hi')
        for l in [lg] + FALL.get(lg, []):
            v = e['l'].get(l)
            if v and not re.search(r'[A-Za-z]', v) and all(v != g[0] for g in got): got.append([v, l]); break
    if not states:   # country-scale features: Hindi
        v = e['l'].get('hi')
        if v and not got and not re.search(r'[A-Za-z]', v): got.append([v, 'hi'])
    if p['n'] == 'Konkan' and got: got = [[got[0][0].replace(' विभाग', ''), got[0][1]]]   # the label is for the administrative division
    if got: out[p['n']] = got
    else: skipped.append((p['n'], 'no label'))
io.open('data/native.js', 'w', encoding='utf-8', newline='\n').write('// Local-script names from Wikidata labels (CC0). Built by tools/build_native.py\nwindow.WG_NATIVE=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(out), 'of', len(P), 'named;', len(skipped), 'skipped')
for s in skipped: print('  skip', s[0], '|', s[1])
