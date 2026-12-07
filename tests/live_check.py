import asyncio, sys
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'https://orlandochaidez.com/arcade/sirena-bonita-slots/'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(URL); await pg.wait_for_function('window.__DF !== undefined', timeout=45000); await pg.wait_for_timeout(1200)
        await pg.evaluate('window.__DF.spin()'); await pg.wait_for_timeout(600)
        for _ in range(40):
            if not await pg.evaluate('window.__DF.busy'): break
            await pg.wait_for_timeout(500)
        print('url', pg.url, 'spins', await pg.evaluate('window.__DF.spins'), 'balance', await pg.evaluate('window.__DF.balance'), 'errors', errs)
        await pg.screenshot(path=sys.argv[2] if len(sys.argv) > 2 else 'shots/live_390.png')
        await b.close()
asyncio.run(main())
