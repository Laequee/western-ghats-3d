# Build data/tourist.js (tourist places for the trip planner) from the research JSON (tout_*.json).
import json, sys, os, re, glob
RES, REPO = sys.argv[1], sys.argv[2]
CATS = {'beach', 'hillstation', 'waterfall', 'lake', 'wildlife', 'temple', 'fort', 'heritage', 'viewpoint', 'nature'}
norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
ex = {norm(p['n']) for p in json.load(open(os.path.join(RES, 'existing.json'), encoding='utf-8'))}
out, seen, skip = [], set(), []
for f in sorted(glob.glob(os.path.join(RES, 'tout_*.json'))):
    for e in json.load(open(f, encoding='utf-8')):
        n, k = e['n'].strip(), norm(e['n'])
        lat, lon = float(e['lat']), float(e['lon'])
        if k in ex or k in seen: skip.append((n, 'duplicate')); continue
        if not (6 <= lat <= 21.5 and 72 <= lon <= 85): skip.append((n, 'outside south India')); continue
        cat = e.get('cat') if e.get('cat') in CATS else 'nature'
        seen.add(k)
        p = {'t': 'spot', 'cat': cat, 'n': n, 'lat': round(lat, 4), 'lon': round(lon, 4), 's': e.get('s', '')}
        if e.get('h'): p['h'] = e['h']
        if e.get('note'): p['note'] = e['note'].strip()
        out.append(p)
EX = ['Kozhikode', 'Lokanarkavu Temple', 'Palakkad Fort', 'Nelliampathy', 'Athirappilly Falls', 'Munnar', 'Top Station', 'Gap Road (Munnar–Devikulam)', 'Thekkady', 'Vagamon', 'Fort Kochi', 'Alappuzha Beach', 'Varkala Beach', 'Ponmudi', 'Kovalam Beach', 'Padmanabhapuram Palace', 'Kanyakumari']
names = {p['n'] for p in out} | {p['n'] for p in json.load(open(os.path.join(RES, 'existing.json'), encoding='utf-8'))}
EX = [n for n in EX if n in names]
with open(os.path.join(REPO, 'data', 'tourist.js'), 'w', encoding='utf-8') as fh:
    fh.write('// Tourist places for the trip planner, researched from the sources on each fact file. Built by tools/build_tourist.py.\n')
    fh.write('window.WG_PLACES.push(...' + json.dumps(out, ensure_ascii=False, indent=0) + ');\n')
    fh.write('window.WG_TRIP_EXAMPLE = ' + json.dumps(EX, ensure_ascii=False) + ';   // the Kerala hills and coast ride, route only\n')
print('tourist places', len(out), 'example stops', len(EX), EX); print('skipped', skip)
