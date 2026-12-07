# Scripted play test on the built game: ~30 spins via real taps on SPIN, ledger checks,
# rapid-tap single-deduction check, forced Hold & Win / Free Spins / jackpot, reload mid-spin.
import asyncio, sys, threading, functools, http.server, socketserver, os, json, time
from playwright.async_api import async_playwright
ROOT = os.path.join(os.path.dirname(__file__), '..', 'dist'); PORT = 8766
OUT = os.path.join(os.path.dirname(__file__), '..', 'shots')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve():
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=ROOT)) as s: s.serve_forever()
threading.Thread(target=serve, daemon=True).start()
results = []
def ok(name, cond, detail=''):
    results.append((name, bool(cond), detail)); print(('PASS' if cond else 'FAIL'), name, detail, flush=True)

async def game_xy(pg, gx, gy):
    return await pg.evaluate(f"""(() => {{ const c = document.querySelector('#game canvas').getBoundingClientRect();
      const g = window.__DF_GAME; const s = c.width / g.scale.width; return [c.left + {gx} * s, c.top + {gy} * s]; }})()""")
async def tap(pg, gx, gy):
    x, y = await game_xy(pg, gx, gy); await pg.mouse.click(x, y)
async def spin_y(pg):
    return await pg.evaluate("(() => { const s = window.__DF_GAME.scene.getScene('Game'); return s.spinBtn.y + s.botG.y; })()")
async def wait_idle(pg, timeout=120, tap_skip=True):
    t = time.time()
    while time.time() - t < timeout:
        if not await pg.evaluate('window.__DF.busy'): return True
        if tap_skip: await tap(pg, 540, 300)  # tap empty area to skip celebrations
        await pg.wait_for_timeout(400)
    return False

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
        pg = await ctx.new_page(); errs = []
        pg.on('console', lambda m: errs.append(f'{m.type}: {m.text}') if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
        await pg.goto(f'http://127.0.0.1:{PORT}/index.html?seed=e2e-seed-1')
        await pg.wait_for_function('window.__DF !== undefined', timeout=30000)
        await pg.evaluate("localStorage.clear()"); await pg.reload()
        await pg.wait_for_function('window.__DF !== undefined', timeout=30000); await pg.wait_for_timeout(800)
        sy = await spin_y(pg)
        await tap(pg, 880, sy)  # TURBO on (real button) to keep the test quick
        await pg.wait_for_timeout(200)
        ok('turbo toggled by tap', await pg.evaluate("window.__DF_GAME.scene.getScene('Game').turbo"))
        start = await pg.evaluate('window.__DF.balance'); bet = await pg.evaluate('window.__DF.bet')
        ok('start balance 10,000,000', start == 10_000_000, str(start))
        # ---- 30 spins via real taps
        ledger_ok = True; wins = 0
        for i in range(30):
            before = await pg.evaluate('window.__DF.balance')
            await tap(pg, 540, sy)
            await pg.wait_for_timeout(250)
            if i == 0:
                await pg.screenshot(path=f'{OUT}/m390_spinning.png')
                mid = await pg.evaluate('window.__DF.balance')
                ok('bet deducted at spin start', mid == before - bet, f'{before}->{mid}')
            if not await wait_idle(pg): ok(f'spin {i} finished', False); break
            after = await pg.evaluate('window.__DF.balance'); h = await pg.evaluate('window.__DF.lastHistory')
            lvl_bonus = after - (before - bet + h['win'])
            if lvl_bonus != 0 and lvl_bonus % 1_000_000 != 0: ledger_ok = False; print('ledger mismatch', i, before, after, h)
            if h['win'] > 0: wins += 1
            print('spin', i, before, after, h['win'], h['feat'], flush=True)
            if i == 3: await pg.screenshot(path=f'{OUT}/m390_after_spin.png')
        n = await pg.evaluate('window.__DF.spins')
        ok('30 tapped spins completed', n == 30, f'spins={n}, wins={wins}')
        ok('ledger: each spin = -bet once, +win once', ledger_ok)
        await pg.wait_for_timeout(1200)
        bt = await pg.evaluate('window.__DF.balanceText'); bal = await pg.evaluate('window.__DF.balance')
        ok('balance display matches ledger', bt == f'{bal:,}', bt)
        # ---- rapid taps: only one deduction
        before = await pg.evaluate('window.__DF.balance')
        for _ in range(12): await tap(pg, 540, sy); await pg.wait_for_timeout(15)
        mid = await pg.evaluate('window.__DF.balance')
        ok('12 rapid taps deduct once', mid == before - bet, f'{before}->{mid}')
        await wait_idle(pg)
        st = await pg.evaluate('window.__DF.stats'); ok('stats count matches', st['spins'] == 31, str(st['spins']))
        # ---- forced Hold & Win (debug)
        await pg.evaluate("window.__DF.forceNext('holdwin')")
        await tap(pg, 540, sy)
        shots = 0; t = time.time()
        while time.time() - t < 150 and await pg.evaluate('window.__DF.busy'):
            await pg.wait_for_timeout(1500)
            if shots < 6: await pg.screenshot(path=f'{OUT}/m390_holdwin_{shots}.png'); shots += 1
        ok('forced Hold & Win completed', not await pg.evaluate('window.__DF.busy'))
        st = await pg.evaluate('window.__DF.stats'); h = await pg.evaluate('window.__DF.lastHistory')
        ok('Hold & Win recorded + paid', st['holdWins'] >= 1 and 'H&W' in h['feat'] and h['win'] > 0, json.dumps(h))
        # ---- forced free spins
        await pg.evaluate("window.__DF.forceNext('free')"); await tap(pg, 540, sy)
        await pg.wait_for_timeout(5200); await pg.screenshot(path=f'{OUT}/m390_freespins.png')
        ok('forced Free Spins completed', await wait_idle(pg, 240))
        h = await pg.evaluate('window.__DF.lastHistory'); ok('Free spins recorded', 'FS' in h['feat'], json.dumps(h))
        # ---- forced jackpot (shows jackpot sequence)
        await pg.evaluate("window.__DF.forceNext('jackpot')"); await tap(pg, 540, sy)
        t = time.time(); got = False
        while time.time() - t < 150 and await pg.evaluate('window.__DF.busy'):
            await pg.wait_for_timeout(700)
            on = await pg.evaluate("(() => { const s = window.__DF_GAME.scene.getScene('Game'); return s.overlay.list.length > 3; })()")
            if on and not got: await pg.wait_for_timeout(1800); await pg.screenshot(path=f'{OUT}/m390_jackpot.png'); got = True
        ok('forced jackpot completed', await wait_idle(pg, 60))
        h = await pg.evaluate('window.__DF.lastHistory'); ok('jackpot awarded', any(t in h['feat'] for t in ['MINI','MINOR','MAJOR','GRAND']), json.dumps(h))
        # ---- big win celebration
        await pg.evaluate("window.__DF.forceNext('bigwin')"); await tap(pg, 540, sy)
        await pg.wait_for_timeout(4200); await pg.screenshot(path=f'{OUT}/m390_bigwin.png')
        ok('big win completed', await wait_idle(pg, 60))
        # ---- reload mid-spin: decided result is paid exactly once
        before = await pg.evaluate('window.__DF.balance')
        await tap(pg, 540, sy); await pg.wait_for_timeout(200)
        pend = await pg.evaluate('window.__DF.pending')
        await pg.reload(); await pg.wait_for_function('window.__DF !== undefined', timeout=30000); await pg.wait_for_timeout(600)
        after = await pg.evaluate('window.__DF.balance')
        ok('reload mid-spin settles once', pend is not None and (after - (before - pend['bet'] + pend['win'])) % 1_000_000 == 0 and await pg.evaluate('window.__DF.pending') is None, f"{before} bet {pend and pend['bet']} win {pend and pend['win']} -> {after}")
        await pg.reload(); await pg.wait_for_function('window.__DF !== undefined', timeout=30000); await pg.wait_for_timeout(400)
        ok('second reload does not pay again', await pg.evaluate('window.__DF.balance') == after)
        # ---- menus open
        await tap(pg, 1010, 52 + await pg.evaluate("window.__DF_GAME.scene.getScene('Game').topG.y"))
        await pg.wait_for_timeout(400); await pg.screenshot(path=f'{OUT}/m390_menu.png')
        await pg.click('[data-a=paytable]'); await pg.wait_for_timeout(400); await pg.screenshot(path=f'{OUT}/m390_paytable.png')
        txt = await pg.inner_text('#dfui'); ok('paytable shows disclaimer', 'Play coins only. Not real gambling.' in txt)
        await pg.click('#dfui .close'); 
        errs2 = [e for e in errs if 'AudioContext' not in e]
        game_errs = await pg.evaluate('window.__DF.errors')
        ok('no console/page errors', not errs2 and not game_errs, json.dumps(errs2[:5] + game_errs[:3]))
        await b.close()
    print('SUMMARY', sum(1 for r in results if r[1]), '/', len(results))
asyncio.run(main())
