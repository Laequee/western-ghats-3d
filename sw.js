// Western Ghats 3D: offline support. Plain file, no build step, no list of site files to keep in step with a deploy.
//
// What it does
//   pages, app.js, i18n.js, data/*.js, css   network first: the server's copy wins whenever it answers within NET_WAIT;
//                                            the saved copy is used only when it does not. A git push is therefore live
//                                            on the next load, and nobody is held on an old app.
//   terrain and satellite tiles, photos,     cache first: once seen, they are shown from the device. A copy older than
//   three.js and fonts from the CDNs         REFRESH is checked again in the background. Each store has a size cap and
//                                            drops its oldest entries first.
//   everything else (road routing, links)    not touched: this worker never answers for it and never stores it.
//
// The film (origin/) is shown by the map in a sandboxed frame. Browsers keep service workers out of such a frame, so the
// film is not saved when played from the map; app.js says so when it is opened offline. Opened as its own page, it is saved.
//
// To switch all of this off for every visitor, replace this file with the kill switch in research/round4/offline.md.
'use strict';

const V = 1;                                   // raise to throw away every saved file on the next visit
const SHELL = `wg-shell-v${V}`, PAGES = `wg-pages-v${V}`, TILES = `wg-tiles-v${V}`, IMG = `wg-img-v${V}`, CDN = `wg-cdn-v${V}`;
const CAP = { [PAGES]: 150, [TILES]: 220, [IMG]: 160, [CDN]: 60 };   // entries; a tile pair is about 0.25 MB, a photo about 0.08 MB
const NET_WAIT = 4000;                         // ms to wait for the server before showing the saved copy
const REFRESH = 24 * 3600 * 1000;              // cache-first files are checked again after this long
const BASE = new URL('./', self.location).href;
const CDN_HOSTS = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];   // all send Access-Control-Allow-Origin: *

self.addEventListener('install', () => self.skipWaiting());
// This worker holds no file list of its own, so a new one taking over at once cannot pair old files with new ones:
// it reads the same stores under the same rules, and stores from an older V are deleted here before it answers anything.
self.addEventListener('activate', e => e.waitUntil((async () => {
  const keep = [SHELL, PAGES, TILES, IMG, CDN];
  for (const k of await caches.keys()) if (k.startsWith('wg-') && !keep.includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));

// ---- which rule a URL falls under: [rule, store], or null to leave the request alone ----
function classify(url, nav) {
  if (url.origin !== self.location.origin) return CDN_HOSTS.includes(url.hostname) ? ['kept', CDN] : null;
  if (!url.href.startsWith(BASE)) return null;
  const p = url.pathname.slice(new URL(BASE).pathname.length);
  if (p === 'sw.js') return null;
  if (nav || p === '' || p.endsWith('/') || p.endsWith('.html')) return ['page', p === '' || p === 'index.html' ? SHELL : PAGES];
  if (/^data\/[ts]_\d+_\d+\.js$/.test(p)) return ['kept', TILES];
  if (/\.(jpe?g|png|webp|gif|svg|ico)$/i.test(p)) return ['kept', IMG];
  return ['fresh', /^(app\.js|i18n\.js|manifest\.webmanifest|data\/|origin\/)/.test(p) ? SHELL : PAGES];
}
// A page is saved under one name whatever its query (?lang=ml, ?v=...) and with or without index.html.
const pageKey = url => { const u = new URL(url); u.search = ''; u.hash = ''; if (u.pathname.endsWith('/')) u.pathname += 'index.html'; return u.href; };
const good = r => r && r.status === 200 && (r.type === 'basic' || r.type === 'cors' || r.type === 'default');

// ---- is the server answering? pages are told when this changes, for the "Offline" note ----
let down = false;
function net(ok) {
  if (down === !ok) return; down = !ok;
  self.clients.matchAll({ includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage({ wgNet: ok })));
}

// ---- storing ----
async function trim(name, cap) {
  cap = cap || CAP[name]; if (!cap) return;
  const c = await caches.open(name), keys = await c.keys();
  for (let i = 0; i < keys.length - cap; i++) await c.delete(keys[i]);   // keys come back oldest first
}
async function store(name, key, resp) {
  try {
    const h = new Headers(resp.headers); h.set('x-wg-at', String(Date.now()));
    const copy = new Response(await resp.blob(), { status: 200, headers: h });   // a plain copy: stamped with the time, and never marked "redirected"
    const c = await caches.open(name);
    if (CAP[name]) await c.delete(key);        // so a refreshed entry counts as new for oldest-first trimming
    await c.put(key, copy); await trim(name);
  } catch (err) {                              // out of room: give back the bulky stores first, keep the app itself
    if (err && err.name === 'QuotaExceededError') { await trim(TILES, CAP[TILES] >> 1); await trim(IMG, CAP[IMG] >> 1); }
  }
}
// The map page is saved only after the versioned scripts it names (app.js?v=N, i18n.js?v=N) are saved, so the saved
// page and the saved scripts always belong together. data/ml.js is fetched here only on a device that already has one.
async function storeShell(key, resp) {
  const c = await caches.open(SHELL), text = await resp.clone().text(), keys = await c.keys(), old = [];
  for (const m of new Set([...text.matchAll(/["']([\w./-]+\.js\?v=\d+)["']/g)].map(m => new URL(m[1], key).href))) {
    const path = m.split('?')[0], prev = keys.filter(k => k.url.split('?')[0] === path && k.url !== m);
    old.push(...prev);
    if (await c.match(m) || (/\/ml\.js$/.test(path) && !prev.length)) continue;
    const r = await fetch(m, { cache: 'no-cache' }); if (!good(r)) return;
    await store(SHELL, m, r);
  }
  await store(SHELL, key, resp);
  for (const k of old) await c.delete(k);
}
const keep = (name, key, resp) => name === SHELL && key === BASE + 'index.html' ? storeShell(key, resp) : store(name, key, resp);

const offlinePage = () => new Response('<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>'
  + '<body style="font:16px/1.5 system-ui,sans-serif;max-width:30em;margin:18vh auto;padding:0 20px;background:#0c1411;color:#e8efe9">'
  + '<h1 style="font-size:20px">This page is not saved on this device</h1><p>There is no connection, and this page has not been opened here before. Pages you have already opened still work.</p>'
  + '<p lang="ml">കണക്ഷൻ ഇല്ല. ഈ പേജ് ഈ ഉപകരണത്തിൽ മുമ്പ് തുറന്നിട്ടില്ല. മുമ്പ് തുറന്ന പേജുകൾ ഇപ്പോഴും കാണാം.</p>'
  + `<p><a style="color:#ff9a78" href="${BASE}">Open the map / ഭൂപടം തുറക്കുക</a></p>`, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

// ---- network first ----
async function fresh(e, req, name, nav) {
  const key = nav ? pageKey(req.url) : req.url, cache = await caches.open(name), saved = await cache.match(key);
  // a page request is passed on as it is (its redirects are the browser's to follow); a file is checked against the server every time
  const got = (nav ? fetch(req) : fetch(req.url, { cache: 'no-cache' })).then(r => { net(true); if (good(r)) e.waitUntil(keep(name, key, r.clone())); return r; });
  const usable = r => r && (r.type === 'opaqueredirect' || r.status < 500);
  if (!saved) {
    try { return await got; } catch (err) { net(false); if (nav) return offlinePage(); throw err; }
  }
  let t; const r = await Promise.race([got.catch(() => null), new Promise(res => { t = setTimeout(res, NET_WAIT, null); })]); clearTimeout(t);
  if (usable(r)) return r;
  net(false); e.waitUntil(got.catch(() => { }));   // a slow answer is still saved for next time
  return saved;
}
// ---- cache first ----
async function kept(e, req, name) {
  const cross = name === CDN, get = () => cross ? fetch(req.url, { mode: 'cors', credentials: 'omit' }) : fetch(req.url);
  const cache = await caches.open(name), saved = await cache.match(req.url);
  if (saved) {
    if (Date.now() - (+saved.headers.get('x-wg-at') || 0) > REFRESH && !down)
      e.waitUntil(get().then(r => { if (good(r)) return store(name, req.url, r); }).catch(() => { }));
    return saved;
  }
  let r;
  try { r = await get(); } catch (err) { if (!cross) net(false); throw err; }
  if (!cross) net(true);
  if (good(r)) e.waitUntil(store(name, req.url, r.clone()));
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range') || (req.cache === 'only-if-cached' && req.mode !== 'same-origin')) return;
  const nav = req.mode === 'navigate', k = classify(new URL(req.url), nav); if (!k) return;
  e.respondWith(k[0] === 'kept' ? kept(e, req, k[1]) : fresh(e, req, k[1], k[0] === 'page'));
});

// ---- messages from the map page ----
// { wg: 'status' }       answer with whether the server is reachable, as far as this worker knows
// { wg: 'save', urls }   the first visit loads before this worker is in charge; the page sends what it loaded so that
//                        visit is saved too (the browser's own HTTP cache answers most of these, so little is downloaded twice)
async function save(urls) {
  for (const u of [...new Set(urls)].slice(0, 400)) {
    let url; try { url = new URL(u); } catch (err) { continue; }
    const k = classify(url, false); if (!k) continue;
    const key = k[0] === 'page' ? pageKey(u) : u;
    try {
      if (await (await caches.open(k[1])).match(key)) continue;
      const r = await (k[1] === CDN ? fetch(u, { mode: 'cors', credentials: 'omit' }) : fetch(key));
      if (good(r)) await keep(k[1], key, r);
    } catch (err) { }
  }
}
self.addEventListener('message', e => {
  const d = e.data || {};
  if (d.wg === 'status' && e.source) e.source.postMessage({ wgNet: !down });
  else if (d.wg === 'save' && Array.isArray(d.urls)) e.waitUntil(save(d.urls));
});
