import asyncio, sys
from playwright.async_api import async_playwright

URL = "https://andxzh0b92k1g.space.mcode.io/"

BBOXES = """
() => {
  const out = {}
  const ball = document.getElementById('minimax-floating-ball')
  if (ball) {
    const r = ball.getBoundingClientRect()
    out.ball = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
  }
  const fab = document.querySelector('button[aria-label="Thêm giao dịch"]')
  if (fab) {
    const r = fab.getBoundingClientRect()
    out.fab = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
  }
  out.vw = window.innerWidth; out.vh = window.innerHeight
  return out
}
"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        for label, w, h in [("MOBILE", 390, 844), ("TABLET", 768, 1024)]:
            ctx = await b.new_context(viewport={"width": w, "height": h})
            page = await ctx.new_page()
            page.set_default_timeout(9000)
            await page.goto(URL, wait_until="networkidle")
            await page.wait_for_timeout(3500)
            info = await page.evaluate(BBOXES)
            print(label, info)
            # Thu lai FAB, co bi overlay chan khong?
            try:
                await page.locator('button[aria-label="Thêm giao dịch"]').first.click(timeout=4000)
                print(f"  -> BAM FAB OK, hop thoai mo: {await page.locator('[role=dialog]').count() > 0}")
            except Exception as e:
                print("  -> BAM FAB LOI:", str(e).splitlines()[0][:120])
            await page.screenshot(path=f"screenshots/16-{label.lower()}-deploy.png")
            await ctx.close()
        await b.close()

asyncio.run(main())
