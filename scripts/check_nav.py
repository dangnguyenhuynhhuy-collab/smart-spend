import asyncio
from playwright.async_api import async_playwright

URL = "https://andxzh0b92k1g.space.mcode.io/"

BBOX = """
() => {
  const out = {}
  const ball = document.getElementById('minimax-floating-ball')
  if (ball) {
    const r = ball.getBoundingClientRect()
    out.ball = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
  }
  // Tim thanh dieu huong duoi (tab bar) cua app
  const nav = document.querySelector('nav, [class*="fixed"][class*="bottom"]')
  if (nav) {
    const r = nav.getBoundingClientRect()
    out.nav = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
                cls: (nav.className || '').toString().slice(0, 80) }
  }
  out.vw = window.innerWidth; out.vh = window.innerHeight
  return out
}
"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844})
        page = await ctx.new_page()
        page.set_default_timeout(9000)
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)
        print("BOXES:", await page.evaluate(BBOX))
        await page.screenshot(path="screenshots/17-mobile-dashboard-deploy.png")
        # Bam tab "Giao dich" o thanh dieu huong duoi
        try:
            await page.get_by_role("button", name="Giao dịch").first.click(timeout=5000)
            print("BAM TAB 'Giao dich': OK, noi dung =", "Giao dịch" in await page.inner_text("body"))
        except Exception as e:
            print("BAM TAB 'Giao dich' LOI:", str(e).splitlines()[0][:160])
        await b.close()

asyncio.run(main())
