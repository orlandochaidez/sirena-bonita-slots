# Loads the built game headless, screenshots viewports, reports console errors.
import asyncio, sys, threading, functools, http.server, socketserver, os, json
from playwright.async_api import async_playwright
ROOT = os.path.join(os.path.dirname(__file__), '..', 'dist')
PORT = int(os.environ.get('PORT', '8765'))
OUT = os.path.join(os.path.dirname(__file__), '..', 'shots')
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    h.log_message = lambda *a: None
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(('127.0.0.1', PORT), h) as s: s.serve_forever()
threading.Thread(target=serve, daemon=True).start()
VIEWS = [('se375', 375, 548, 2, True), ('se375full', 375, 667, 2, True), ('m390', 390, 844, 3, True), ('d1280', 1280, 800, 1, False)]
async def main(query=''):
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
        for name, w, h, dpr, mob in VIEWS:
            ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, is_mobile=mob, has_touch=mob)
            pg = await ctx.new_page(); errs = []
            pg.on('console', lambda m: errs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
            pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
            await pg.goto(f'http://127.0.0.1:{PORT}/index.html{query}')
            await pg.wait_for_function('window.__DF !== undefined', timeout=30000)
            await pg.wait_for_timeout(1500)
            r = await pg.evaluate('({type: window.__DF_GAME.renderer.type, w: window.__DF_GAME.scale.width, h: window.__DF_GAME.scale.height})')
            await pg.screenshot(path=f'{OUT}/{name}_idle.png')
            print(name, r, 'errors:', errs)
            await ctx.close()
        await b.close()
asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else ''))
