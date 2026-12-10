import asyncio, sys, time
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://xm57ziddeuymy.space.mcode.io"

FIND = """() => {
  const found = [];
  const walk = (root, path) => {
    root.querySelectorAll('*').forEach((el) => {
      const cs = getComputedStyle(el);
      const fixed = cs.position === 'fixed' || cs.position === 'sticky';
      if (fixed && el.getBoundingClientRect().width > 0) {
        const r = el.getBoundingClientRect();
        found.push({
          path, tag: el.tagName, id: el.id || '', cls: (el.className||'').toString().slice(0,50),
          x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
          z: cs.zIndex, text: (el.innerText||'').trim().slice(0,30),
        });
      }
      if (el.shadowRoot) walk(el.shadowRoot, path + ' > shadow(' + (el.id||el.tagName) + ')');
    });
  };
  walk(document, 'body');
  return found;
}"""


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 390, "height": 844})
        page = await ctx.new_page()
        page.set_default_timeout(9000)
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(4000)
        print("=== FIXED ELEMENTS (man hinh dang nhap) ===")
        for f in await page.evaluate(FIND):
            print(" ", f)
        await browser.close()


asyncio.run(main())
