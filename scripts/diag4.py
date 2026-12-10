
import asyncio
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        pg = await (await b.new_context(viewport={"width":1440,"height":950})).new_page()
        pg.set_default_timeout(8000)
        errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERROR: "+str(e)[:300]))
        pg.on("console", lambda m: errs.append("CONSOLE-"+m.type+": "+m.text[:300]) if m.type in ("error","warning") else None)
        r = await pg.goto("http://127.0.0.1:4173/", wait_until="networkidle")
        print("STATUS", r.status if r else None)
        await pg.wait_for_timeout(4000)
        print("TITLE", await pg.title())
        body = await pg.inner_text("body")
        print("BODY LEN", len(body))
        print("BODY HEAD:", body[:400].replace("\n"," | "))
        print("BUTTONS:", await pg.locator("button").count())
        print("ARIA CAI DAT:", await pg.locator('button[aria-label="Cài đặt"]').count())
        print("ERR:", errs[:10])
        await b.close()

asyncio.run(main())
