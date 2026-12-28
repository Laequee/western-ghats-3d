// Language switch. English is the default; ?lang=ml (or the saved choice) loads data/ml.js before this file and the
// page is shown in Malayalam: place names, notes, fact files, photo captions, the guided flight and the interface.
// The trip planner's tourist stops stay in English. Runs before app.js.
(() => {
  const ON = window.WG_ML_ON && window.WG_ML, M = window.WG_ML || {};
  const go = l => { try { localStorage.setItem('wg-lang', l); } catch (e) { } location.href = location.pathname + '?lang=' + l + location.hash; };
  addEventListener('DOMContentLoaded', () => {   // the switch itself, beside the Story button
    const s = document.getElementById('storyBtn'); if (!s) return; const b = document.createElement('button'); b.id = 'langBtn'; b.lang = ON ? 'en' : 'ml'; b.textContent = ON ? 'English' : 'മലയാളം';
    b.title = ON ? 'Show this page in English' : 'ഈ പേജ് മലയാളത്തിൽ കാണുക'; b.style.cssText = 'flex:none;white-space:nowrap;font-family:"Noto Sans Malayalam","Nirmala UI",system-ui,sans-serif'; b.onclick = () => go(ON ? 'en' : 'ml'); s.after(b);
  });
  if (!ON) return;
  document.documentElement.lang = 'ml';
  const css = document.createElement('style'); css.textContent = '@import url("https://fonts.googleapis.com/css2?family=Noto+Sans+Malayalam:wght@400;500;600;700&family=Noto+Serif+Malayalam:wght@400;500;600&display=swap");' +
    'html[lang=ml]{--fd:"Noto Serif Malayalam","Newsreader",Georgia,serif;--fb:"Noto Sans Malayalam","Hanken Grotesk","Nirmala UI",system-ui,sans-serif;--fm:"Noto Sans Malayalam","Geist Mono",ui-monospace,monospace}' +
    'html[lang=ml] *{letter-spacing:normal!important;text-transform:none!important}html[lang=ml] [role=tab]{font-size:12.5px;padding-left:6px;padding-right:6px}' +
    // Malayalam words run longer than the English they replace: let the card's big figure and its three stats wrap, and keep the search hint inside its box
    'html[lang=ml] #card .lead b{white-space:normal;font-size:24px;line-height:1.3;min-width:0;overflow-wrap:anywhere}' +
    'html[lang=ml] #card .st3{grid-template-columns:repeat(3,minmax(0,1fr))}html[lang=ml] #card .st3 div{min-width:0}html[lang=ml] #card .st3 div+div{padding-left:8px}html[lang=ml] #card .st3 b{white-space:normal;font-size:13px}html[lang=ml] #card .st3 span{font-size:11px;overflow-wrap:anywhere}' +
    'html[lang=ml] #q::placeholder,html[lang=ml] #tq::placeholder{font-size:13px;text-overflow:ellipsis}html[lang=ml] #q,html[lang=ml] #tq{text-overflow:ellipsis}'; document.head.appendChild(css);
  // ---- data: the app keeps its English data (it reads numbers out of it); card text is translated as it is shown, from M.t.
  (window.WG_STORY || []).forEach((c, i) => { if (M.story[i]) { c.h = M.story[i].h; c.p = M.story[i].p; } });
  (window.WG_CHURAM || []).forEach(c => { if (c.ml) M.names[c.n] = c.ml; });
  const NV = window.WG_NATIVE = window.WG_NATIVE || {}; for (const n in M.names) if (!(NV[n] || []).some(x => x[0] === M.names[n])) (NV[n] = NV[n] || []).push([M.names[n], 'ml']);   // so the search box finds Malayalam names
  // ---- interface: every text node and label is looked up as it appears
  const D = Object.assign({}, M.t, M.ui, M.states, M.names), norm = s => s.replace(/\d[\d,.]*\d|\d/g, '#'), DN = {}; for (const k in D) { const n = norm(k); if (n !== k) DN[n] = D[k]; }
  const U = [[/ km²/g, ' ച.കി.മീ'], [/ km\b/g, ' കി.മീ'], [/ mm\b/g, ' മി.മീ'], [/ m\b/g, ' മീ'], [/\bauto\b/g, 'സ്വയം'], [/\bWest\b/g, 'പടിഞ്ഞാറ്'], [/\bEast\b/g, 'കിഴക്ക്']];
  const DIR = { north: 'വടക്ക്', south: 'തെക്ക്', east: 'കിഴക്ക്', west: 'പടിഞ്ഞാറ്', northeast: 'വടക്കുകിഴക്ക്', northwest: 'വടക്കുപടിഞ്ഞാറ്', southeast: 'തെക്കുകിഴക്ക്', southwest: 'തെക്കുപടിഞ്ഞാറ്' };
  const CITY = { 'in the mountains': 'മലനിരകളിലെ', 'on the plateau': 'പീഠഭൂമിയിലെ', 'on the lowland': 'താഴ്ന്ന സമതലത്തിലെ', 'on high ground': 'ഉയർന്ന ഭൂമിയിലെ' };
  const one = t => { if (D[t]) return D[t]; const n = norm(t); if (DN[n]) { const nums = t.match(/\d[\d,.]*\d|\d/g) || []; let i = 0; return DN[n].replace(/\d[\d,.]*\d|\d|#/g, () => nums[i++] || ''); } return null; };
  function tx(t) {
    let r = one(t); if (r) return r; let m;
    if (m = /^(.*)\. Photo:$/.exec(t)) return (D[m[1]] || m[1]) + '. ചിത്രം:';
    if (m = /^Enlarge photo: (.*)$/.exec(t)) return 'ചിത്രം വലുതാക്കുക: ' + (D[m[1]] || m[1]);
    if (m = /^, part of the (.+?)\. (.*)$/.exec(t)) return ', ' + (D[m[1]] || m[1]) + 'യുടെ ഭാഗം. ' + (one(m[2]) || m[2]);
    if ((m = /^\. (.{20,})$/.exec(t)) && one(m[1])) return '. ' + one(m[1]);
    if (m = /^in the (.+?) · ([\d,–]+) m up$/.exec(t)) return (D[m[1]] || D[m[1] + ' Plateau'] || m[1]) + ' · ' + m[2] + ' മീ ഉയരത്തിൽ';
    if ((m = /^· (.+)$/.exec(t)) && !/^· highest/.test(t)) { const r2 = tx(m[1]); return r2 ? '· ' + r2 : null; }
    if (m = /^([\d,]+) km (north|south|east|west|northeast|northwest|southeast|southwest) of (.+)$/.exec(t)) return (D[m[3]] || m[3]) + ' എന്നിടത്തുനിന്ന് ' + m[1] + ' കി.മീ ' + DIR[m[2]];
    if (m = /^A city (in the mountains|at the edge of the (.+?)|on the plateau|on the lowland|on high ground), ([\d,]+) m above today's sea on this terrain model(?: \(([\d,-]+) m above the raised sea\))?\.$/.exec(t))
      return (m[2] ? (D[m[2]] || m[2]) + ' എന്ന മലനിരയുടെ അരികിലുള്ള' : CITY[m[1]]) + ' നഗരം. ഈ ഭൂപ്രകൃതി മാതൃകയിൽ ഇന്നത്തെ സമുദ്രനിരപ്പിൽനിന്ന് ' + m[3] + ' മീ ഉയരത്തിൽ' + (m[4] ? ' (ഉയർത്തിയ കടലിൽനിന്ന് ' + m[4] + ' മീ)' : '') + '.';
    if (m = /^Wikipedia: (.*)$/.exec(t)) return 'വിക്കിപീഡിയ: ' + (D[m[1]] || m[1]);
    if (m = /^Places · (\d+)$/.exec(t)) return 'സ്ഥലങ്ങൾ · ' + m[1];
    if (m = /^Chapter (\d+): (.*)$/.exec(t)) return 'അധ്യായം ' + m[1] + ': ' + ((M.story[m[1] - 1] || {}).h || m[2]);
    if (m = /^Chapter (\d+) of (\d+)$/.exec(t)) return 'അധ്യായം ' + m[1] + ' / ' + m[2];
    if (m = /^summit on this model \(surveyed ([\d,]+) m; the (~[\d.]+) (m|km) grid rounds off peaks\)$/.exec(t)) return 'ഈ മാതൃകയിലെ കൊടുമുടി ഉയരം (സർവേ പ്രകാരം ' + m[1] + ' മീ; ' + m[2] + (m[3] === 'm' ? ' മീ' : ' കി.മീ') + ' ഗ്രിഡ് കൊടുമുടികളെ പരത്തുന്നു)';
    if (m = /^· highest ([\d,]+) m at ([\d,]+) km · total climb ([\d,]+) m$/.exec(t)) return '· ഏറ്റവും ഉയരം ' + m[1] + ' മീ (' + m[2] + ' കി.മീ-ൽ) · ആകെ കയറ്റം ' + m[3] + ' മീ';
    if (m = /^Detail: (\d+) tiles?, ~(\d+) m$/.exec(t)) return 'വിശദാംശം: ' + m[1] + ' ടൈൽ, ~' + m[2] + ' മീ';
    if (/^[\d,.~–\- ]+(m|km|km²|mm)$/.test(t) || /^(West · )?[\d,.]+ km( · East)?$/.test(t) || /^auto [\d.]+×$/.test(t)) { U.forEach(([a, b]) => t = t.replace(a, b)); return t; }
    if (/, | · /.test(t) && t.length < 160) { const parts = t.split(/(, | · )/); let hit = 0; const o = parts.map((p, i) => { if (i % 2) return p; const q = p.replace(/^· /, ''), v = one(q.trim()); if (v) { hit++; return p.replace(q.trim(), v); } return p; }); if (hit && hit >= (parts.length + 1) / 2 - 1) return o.join(''); }
    return null;
  }
  const LAT = /[A-Za-z]{2}|\d ?m\b/, AT = ['title', 'placeholder', 'aria-label', 'alt'];
  const skip = el => el && el.closest && el.closest('script,style,#tlist,#tripList,#langBtn,.nat,[data-noml]');
  function node(n) { const v = n.nodeValue; if (!v || !LAT.test(v) || skip(n.parentElement)) return; const t = v.trim(), r = t && tx(t); if (r && r !== t) n.nodeValue = v.replace(t, r); }
  function attrs(e) { if (skip(e)) return; for (const a of AT) { const v = e.getAttribute && e.getAttribute(a); if (v && LAT.test(v)) { const r = tx(v.trim()); if (r && r !== v) e.setAttribute(a, r); } } }
  function walk(root) { if (root.nodeType === 3) return node(root); if (root.nodeType !== 1) return; attrs(root); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n; while (n = w.nextNode()) n.nodeType === 3 ? node(n) : attrs(n); }
  window.WG_TX = tx;
  const title = () => { const r = tx(document.title.trim()); if (r && r !== document.title) document.title = r; }; title();
  addEventListener('DOMContentLoaded', () => {
    walk(document.body); title();
    for (const [id, en] of [['wayA', 'From'], ['wayB', 'To']]) { const e = document.getElementById(id); if (e && D[en]) e.setAttribute('aria-label', D[en]); }   // inside a data-noml block, so labelled here
  });
  new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') node(m.target); else if (m.type === 'attributes') attrs(m.target); else m.addedNodes.forEach(walk); } })
    .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: AT });
})();
