import asyncio, sys
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://dzv95wz37d3u7.space.mcode.io"


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 390, "height": 844})
        page = await ctx.new_page()
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        # Cac phan tu khong phai cua app (widget nen tang)
        info = await page.evaluate(
            """() => {
              const out = [];
              document.querySelectorAll('body > *').forEach((el) => {
                const id = el.id || '';
                const cls = (el.className && el.className.toString().slice(0, 60)) || '';
                if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'LINK') return;
                const r = el.getBoundingClientRect();
                out.push({
                  tag: el.tagName, id, cls,
                  x: Math.round(r.x), y: Math.round(r.y),
                  w: Math.round(r.width), h: Math.round(r.height),
                  z: getComputedStyle(el).zIndex,
                });
              });
              return out;
            }"""
        )
        for i in info:
            print(i)
        await browser.close()


asyncio.run(main())
