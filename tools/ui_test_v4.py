"""Satellite, keyboard flying and scroll-scrubbed story checks. Usage: python tools/ui_test_v4.py URL OUTDIR"""
import sys, os
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]; errs = []
view = "(() => { const v = window.__view && window.__view(); return v; })()"
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True, args=['--enable-unsafe-swiftshader'])
    p = b.new_page(viewport={'width': 1400, 'height': 900}); p.set_default_timeout(30000)
    p.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
    p.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    p.goto(url, wait_until='commit'); p.wait_for_timeout(6000)
    p.screenshot(path=os.path.join(out, 'u1_sat_home.png')); print('home shot')
    p.goto(url + '#mahabaleshwar', wait_until='commit'); p.wait_for_timeout(16000)
    p.screenshot(path=os.path.join(out, 'u2_sat_detail.png')); print('detail shot', p.locator('#status').inner_text())
    p.click('#cardX'); p.mouse.move(700, 500)
    for k in 'wwwwqq': p.keyboard.press(k); p.wait_for_timeout(150)
    p.wait_for_timeout(3000); p.screenshot(path=os.path.join(out, 'u3_keys.png')); print('keys shot')
    p.click('#storyBtn'); p.wait_for_timeout(3000)
    for frac, name in [(5.45, 'u4_story_mid.png'), (6.0, 'u5_story_monsoon.png')]:
        p.evaluate(f"""() => {{ const b = document.getElementById('storyBox'), s = [...document.querySelectorAll('#chapters section')];
          const i = Math.floor({frac}), f = {frac} - i, c = x => x.offsetTop + x.offsetHeight / 2;
          const mid = c(s[i]) + (c(s[i+1]) - c(s[i])) * f; b.scrollTop = mid - b.clientHeight / 2; }}""")
        p.wait_for_timeout(7000); p.screenshot(path=os.path.join(out, name))
        print(name, p.locator('#storyPos').inner_text(), 'sea', p.locator('#sea').input_value(), 'progress', p.evaluate("document.getElementById('storyProg').style.width"))
    b.close()
print('ERRORS:', [e for e in errs if 'GL Driver' not in e][:8] or 'none')
