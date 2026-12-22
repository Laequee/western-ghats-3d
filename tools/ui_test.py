"""Clicks through the page in real Chrome and saves screenshots.
Usage: python tools/ui_test.py http://127.0.0.1:8765/repo/index.html OUTDIR"""
import sys, os
from playwright.sync_api import sync_playwright
url, out = sys.argv[1], sys.argv[2]
errs = []
def shot(p, name): p.screenshot(path=os.path.join(out, name)); print('saved', name)
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True, args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    # desktop
    p = b.new_page(viewport={'width': 1400, 'height': 900})
    p.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.text))
    p.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
    p.goto(url, wait_until='commit'); p.wait_for_timeout(9000)
    p.evaluate("document.getElementById('labels').style.visibility='hidden'")   # click the terrain, not a label
    p.mouse.click(560, 520); p.wait_for_timeout(2500)
    p.evaluate("document.getElementById('labels').style.visibility=''")
    print('point card:', p.locator('#card h3').inner_text() if p.locator('#card').is_visible() else 'NOT OPEN')
    shot(p, 't1_point.png')
    p.locator('.lb.peak:visible').first.click(force=True); p.wait_for_timeout(3500)
    print('label card:', p.locator('#card h3').inner_text())
    shot(p, 't2_label.png')
    p.mouse.move(700, 450); 
    for _ in range(6): p.mouse.wheel(0, -300); p.wait_for_timeout(60)
    p.wait_for_timeout(1500); shot(p, 't3_wheel.png')
    p.click('#storyBtn'); p.wait_for_timeout(1500)
    p.evaluate("""() => { const b = document.getElementById('storyBox'), s = document.querySelectorAll('#chapters section')[4]; b.scrollTop = s.offsetTop - b.clientHeight/2 + s.offsetHeight/2; }""")
    p.wait_for_timeout(3500)
    print('story:', p.locator('#storyPos').inner_text(), '| sea slider =', p.locator('#sea').input_value())
    shot(p, 't4_story5.png')
    print('before key scrollTop', p.evaluate("document.getElementById('storyBox').scrollTop"), 'active', p.evaluate("document.activeElement.tagName+'#'+document.activeElement.id"))
    p.keyboard.press('ArrowDown')
    for t in (300, 1500, 4000): p.wait_for_timeout(t); print('  t+', t, p.evaluate("[document.getElementById('storyBox').scrollTop, document.getElementById('storyPos').textContent]"))
    print('after key scrollTop', p.evaluate("document.getElementById('storyBox').scrollTop"))
    print('after ArrowDown:', p.locator('#storyPos').inner_text(), '| sea =', p.locator('#sea').input_value())
    p.click('#storyEnd'); p.wait_for_timeout(500)
    print('after end: sea =', p.locator('#sea').input_value())
    p.click('.tabs button[data-t=pTools]'); p.click('#presets button >> nth=0'); p.wait_for_timeout(3500)
    print('profile:', p.locator('#profHead').inner_text())
    shot(p, 't5_profile.png')
    p.close()
    # phone
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
    m = ctx.new_page(); m.on('pageerror', lambda e: errs.append('PHONE ' + str(e)))
    m.goto(url + '#jog-falls'); m.wait_for_timeout(5000); shot(m, 't6_phone_card.png')
    print('phone scrollWidth', m.evaluate('document.documentElement.scrollWidth'))
    m.goto('about:blank'); m.goto(url + '#story', wait_until='commit'); m.wait_for_timeout(5000); shot(m, 't7_phone_story.png')
    b.close()
print('ERRORS:', errs[:10] if errs else 'none')
