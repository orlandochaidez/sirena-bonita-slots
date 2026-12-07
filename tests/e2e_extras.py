# Extras: daily bonus tap, settings low-FX, demo mode enter/exit, GRAND preview, landscape + desktop screenshots.
import asyncio, threading, functools, http.server, socketserver, os, json, time
from playwright.async_api import async_playwright
ROOT = os.path.join(os.path.dirname(__file__), '..', 'dist'); PORT = 8767
OUT = os.path.join(os.path.dirname(__file__), '..', 'shots')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve():
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT)) as s: s.serve_forever()
threading.Thread(target=serve, daemon=True).start()
results = []
def ok(name, cond, detail=''):
    results.append((name, bool(cond))); print(('PASS' if cond else 'FAIL'), name, detail, flush=True)
async def tap(pg, gx, gy):
    x, y = await pg.evaluate(f"""(() => {{ const c = document.querySelector('#game canvas').getBoundingClientRect(); const s = c.width / window.__DF_GAME.scale.width; return [c.left + {gx} * s, c.top + {gy} * s]; }})()""")
    await pg.mouse.click(x, y)
async def boot(b, w, h, mob, q='?seed=extras'):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mob, has_touch=mob)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(f'http://127.0.0.1:{PORT}/index.html{q}'); await pg.wait_for_function('window.__DF !== undefined', timeout=30000)
    await pg.wait_for_timeout(1000)
    return ctx, pg, errs
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        ctx, pg, errs = await boot(b, 390, 844, True)
        await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_function('window.__DF !== undefined'); await pg.wait_for_timeout(800)
        topY = await pg.evaluate("window.__DF_GAME.scene.getScene('Game').topG.y")
        # daily bonus via its button
        before = await pg.evaluate('window.__DF.balance')
        await tap(pg, 862, 52 + topY); await pg.wait_for_timeout(1500)
        after = await pg.evaluate('window.__DF.balance')
        ok('daily bonus +5M via button', after == before + 5_000_000, f'{before}->{after}')
        await tap(pg, 862, 52 + topY); await pg.wait_for_timeout(300)
        ok('daily bonus cooldown (no double claim)', await pg.evaluate('window.__DF.balance') == after)
        # menu -> settings -> low effects ON
        await tap(pg, 1010, 52 + topY); await pg.wait_for_timeout(700)
        await pg.screenshot(path=f'{OUT}/m390_menu.png')
        await pg.click('[data-a=settings]'); await pg.wait_for_timeout(300)
        await pg.click('.seg[data-k=lowFx] button[data-v=on]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=f'{OUT}/m390_settings.png')
        low = await pg.evaluate("window.__DF_GAME.scene.getScene('Game').fx.lowFx")
        ok('low-FX toggled from settings', low is True)
        await pg.fill('input[data-k=music]', '20'); await pg.dispatch_event('input[data-k=music]', 'input')
        mv = await pg.evaluate("window.__DF_GAME.scene.getScene('Game').state.data.settings.music")
        ok('music volume slider saved', abs(mv - 0.2) < 1e-6, str(mv))
        await pg.click('.seg[data-k=lowFx] button[data-v=auto]'); await pg.click('#dfui .close')
        # stats / history / achievements open
        for a in ['stats', 'history', 'ach', 'info']:
            await tap(pg, 1010, 52 + topY); await pg.wait_for_timeout(400); await pg.click(f'[data-a={a}]'); await pg.wait_for_timeout(300)
            txt = await pg.inner_text('#dfui .panel'); ok(f'{a} screen opens', len(txt) > 30)
            if a == 'info': ok('info shows disclaimer', 'Play coins only. Not real gambling.' in txt); await pg.screenshot(path=f'{OUT}/m390_info.png')
            await pg.click('#dfui .close')
        # demo mode: plays on a sandbox balance, tap exits, real balance untouched
        real = await pg.evaluate('window.__DF.balance')
        await tap(pg, 1010, 52 + topY); await pg.wait_for_timeout(400); await pg.click('[data-a=demo]')
        await pg.wait_for_timeout(9000)
        spins_demo = await pg.evaluate('window.__DF.stats.spins')  # demo state's own counter (counts started spins)
        await pg.screenshot(path=f'{OUT}/m390_demo.png')
        await tap(pg, 540, 700)
        t = time.time()
        while time.time() - t < 60 and await pg.evaluate("!!window.__DF_GAME.scene.getScene('Game').demo"):
            await tap(pg, 540, 700); await pg.wait_for_timeout(500)
        ok('demo mode auto-played', spins_demo >= 1, f'spins={spins_demo}')
        ok('demo exited by tap, real balance restored', await pg.evaluate('window.__DF.balance') == real)
        await pg.wait_for_timeout(1200)
        bt = await pg.evaluate('window.__DF.balanceText')
        ok('balance display shows the real balance after demo', bt == f'{real:,}', bt)
        # GRAND jackpot presentation (preview hook, no payout)
        bal = await pg.evaluate('window.__DF.balance')
        await pg.evaluate("window.__DF.previewJackpot('GRAND')"); await pg.wait_for_timeout(3200)
        await pg.screenshot(path=f'{OUT}/m390_grand.png')
        t = time.time()
        while time.time() - t < 40 and await pg.evaluate('window.__DF.busy'): await tap(pg, 540, 700); await pg.wait_for_timeout(500)
        ok('GRAND sequence plays and returns', not await pg.evaluate('window.__DF.busy'))
        ok('preview pays nothing', await pg.evaluate('window.__DF.balance') == bal)
        ok('no errors (mobile)', not errs and not await pg.evaluate('window.__DF.errors'), json.dumps(errs[:3]))
        await ctx.close()
        # landscape phone + desktop screenshots
        for name, w, h, mob in [('l844', 844, 390, True), ('d1280', 1280, 800, False), ('m390', 390, 844, True)]:
            ctx, pg, errs = await boot(b, w, h, mob, '?seed=shot')
            await pg.screenshot(path=f'{OUT}/{name}_final.png')
            dims = await pg.evaluate("(() => { const c = document.querySelector('#game canvas').getBoundingClientRect(); return [Math.round(c.left), Math.round(c.top), Math.round(c.width), Math.round(c.height), document.documentElement.scrollHeight <= innerHeight] })()")
            ok(f'{name} canvas fits viewport, no scroll', dims[2] <= w and dims[3] <= h and dims[4], str(dims))
            ok(f'{name} canvas centered', abs(dims[0] - (w - dims[2]) / 2) <= 2 and abs(dims[1] - (h - dims[3]) / 2) <= 2, str(dims))
            ok(f'{name} no errors', not errs, json.dumps(errs[:3]))
            await ctx.close()
        await b.close()
    print('SUMMARY', sum(1 for r in results if r[1]), '/', len(results))
asyncio.run(main())
