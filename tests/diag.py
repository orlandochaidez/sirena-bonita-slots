import asyncio, threading, functools, http.server, socketserver, time, sys
from playwright.async_api import async_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve():
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(('127.0.0.1', 8770), functools.partial(Q, directory='dist')) as s: s.serve_forever()
threading.Thread(target=serve, daemon=True).start()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=float(sys.argv[1]) if len(sys.argv)>1 else 2, is_mobile=True, has_touch=True)
        pg = await ctx.new_page(); errs=[]
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8770/index.html?seed=diag')
        await pg.wait_for_function('window.__DF !== undefined', timeout=30000)
        await pg.wait_for_timeout(1500)
        print('fps', await pg.evaluate('window.__DF_GAME.loop.actualFps'), flush=True)
        t=time.time(); await pg.evaluate("window.__DF.spin()")
        for i in range(60):
            await pg.wait_for_timeout(500)
            busy=await pg.evaluate('window.__DF.busy')
            if not busy: break
        print('spin took', time.time()-t, 'busy', busy, 'fps', await pg.evaluate('window.__DF_GAME.loop.actualFps'), flush=True)
        print('errs', errs[:5], await pg.evaluate('window.__DF.errors'))
        print(await pg.evaluate('JSON.stringify(window.__DF.lastHistory)'))
        await pg.screenshot(path='shots/diag.png')
        await b.close()
asyncio.run(main())
