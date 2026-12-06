"""Test de diseño adaptable de MONWORLD (modo demo, sin red).
Uso: python3 test/layout_test.py  (sirve la carpeta en :8765)"""
import http.server, threading, functools, os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WIDTHS = [(360, 740), (390, 844), (768, 1024), (1024, 768), (1440, 900)]
TABS = ['hoy', 'calendario', 'cal:dia', 'cal:mes', 'proyectos', 'proyecto/p_bingo_despins', 'proyecto/p_admin_dic',
        'bandeja', 'bandeja/proximo', 'bandeja/cuando', 'bandeja/algun', 'bandeja/registro', 'revision', 'modal:capture', 'modal:task']

CHECK_JS = r"""
() => {
  const vw = document.documentElement.clientWidth, bad = [];
  if (document.documentElement.scrollWidth > vw + 1) bad.push('scroll horizontal en la página');
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[hidden]')) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (el.closest('.scroll-x')) continue;              // carriles con scroll intencionado
    if (r.right > vw + 1 || r.left < -1) bad.push('se sale: ' + desc(el));
    const clips = cs.overflow === 'hidden' || cs.overflowX === 'hidden';
    const ellipsis = cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none';
    if (clips && !ellipsis && el.scrollWidth > el.clientWidth + 1 && el.children.length === 0)
      bad.push('texto cortado: ' + desc(el));
  }
  return bad.slice(0, 15);
  function desc(e){ return e.tagName.toLowerCase() + (e.className ? '.'+String(e.className).split(' ')[0] : '') + ' «' + (e.textContent||'').trim().slice(0,30) + '»'; }
}
"""

NAV_JS = r"""
() => {
  const vis = s => { const e = document.querySelector(s); if (!e) return false; const cs = getComputedStyle(e); return cs.display !== 'none' && e.getBoundingClientRect().width > 0; };
  return { bottom: vis('.nav-bottom'), side: vis('.nav-side'), wide: document.body.dataset.layout };
}
"""

TOUCH_JS = r"""
() => [...document.querySelectorAll('button, a, [role=button], input[type=checkbox]')]
  .filter(e => { const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).display !== 'none' && !e.closest('[hidden]'); })
  .filter(e => !e.matches('.blk-check'))  /* zona táctil ampliada con ::after (44px) */
  .filter(e => { const r = e.getBoundingClientRect(); return r.height < 44 && r.width < 44; })
  .map(e => (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 30)).slice(0, 10)
"""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    h = functools.partial(Quiet, directory=ROOT)
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s

def main():
    srv = serve(); fails = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w, h in WIDTHS:
            pg = b.new_page(viewport={'width': w, 'height': h}, has_touch=w < 768)
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto('http://127.0.0.1:8765/index.html?demo=1')
            pg.wait_for_selector('[data-ready]', timeout=5000)
            nav = pg.evaluate(NAV_JS)
            for lbl in pg.evaluate("""() => [...document.querySelectorAll('.nav-lbl, .seg-btn, .btn, .chip, .tag')]
                .filter(e => e.getBoundingClientRect().width && getComputedStyle(e).display !== 'none')
                .filter(e => { const lh = parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.45;
                               const r = document.createRange(); r.selectNodeContents(e); return e.children.length === 0 && r.getClientRects().length > 1 && !e.textContent.trim().includes(' '); })
                .map(e => e.textContent.trim())"""):
                fails.append(f'{w}px: palabra partida «{lbl}»')
            if not pg.evaluate("() => { const a = document.querySelector('.ahora'); return !a || a.classList.contains('empty') || getComputedStyle(a).getPropertyValue('--area').trim(); }"):
                fails.append(f'{w}px: color de área no aplicado')
            expect_bottom = w < 768
            if nav['bottom'] != expect_bottom: fails.append(f'{w}px barra inferior={nav["bottom"]}')
            if nav['side'] == expect_bottom: fails.append(f'{w}px barra lateral={nav["side"]}')
            for tab in TABS:
                pg.keyboard.press('Escape')
                if tab.startswith('cal:'):
                    pg.evaluate("location.hash = '#calendario'"); pg.wait_for_timeout(120)
                    pg.click(f".seg-btn:text-is('{ {'dia':'Día','mes':'Mes'}[tab[4:]] }')"); pg.wait_for_timeout(150)
                elif tab == 'modal:capture':
                    pg.evaluate("location.hash = '#hoy'"); pg.wait_for_timeout(120)
                    pg.click('.bottom-cap' if w < 768 else '.cap-btn'); pg.wait_for_timeout(100)
                    pg.keyboard.type('Llamar a ASICS mañana 17:30 1h #bingo !alta'); pg.wait_for_timeout(120)
                elif tab == 'modal:task':
                    pg.evaluate("location.hash = '#proyecto/p_admin_dic'"); pg.wait_for_timeout(150)
                    pg.click('.trow-main >> nth=0'); pg.wait_for_timeout(200)
                else:
                    pg.evaluate(f"location.hash = '#{tab}'"); pg.wait_for_timeout(150)
                for msg in pg.evaluate(CHECK_JS): fails.append(f'{w}px #{tab}: {msg}')
                if w < 768:
                    for t in pg.evaluate(TOUCH_JS): fails.append(f'{w}px #{tab}: botón pequeño «{t}»')
                pg.screenshot(path=f"/tmp/mw_{w}_{tab.replace('/','_').replace(':','_')}.png", full_page=False)
            fails += [f'{w}px error JS: {e}' for e in errs]
            pg.close()
        b.close()
    srv.shutdown()
    print('\n'.join(fails) if fails else 'OK: sin desbordes, textos completos, navegación correcta en 5 anchos')
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    main()
