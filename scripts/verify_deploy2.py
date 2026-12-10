import asyncio, sys
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://andxzh0b92k1g.space.mcode.io/"

HIDE = """
() => {
  const el = document.getElementById('minimax-floating-ball')
  if (!el) return 'khong co'
  const r = el.getBoundingClientRect()
  const info = { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y),
                 vw: window.innerWidth, vh: window.innerHeight }
  el.style.pointerEvents = 'none'
  el.style.display = 'none'
  return JSON.stringify(info)
}
"""


async def click(scope, name, exact=False):
    loc = scope.get_by_role("button", name=name, exact=exact)
    for i in range(await loc.count()):
        el = loc.nth(i)
        if await el.is_visible():
            await el.click()
            return
    raise AssertionError(name)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 1440, "height": 950})
        page = await ctx.new_page()
        page.set_default_timeout(12000)
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)[:200]))
        page.on("console", lambda m: errs.append("CONSOLE:" + m.text[:200]) if m.type == "error" else None)

        r = await page.goto(URL, wait_until="networkidle")
        print("HTTP:", r.status if r else None, "| TITLE:", await page.title())
        await page.wait_for_timeout(4000)
        print("Overlay nen tao:", await page.evaluate(HIDE))

        body = await page.inner_text("body")
        print("Du lieu mau:", "OK" if ("Tổng thu" in body and "Tổng chi" in body) else "THIEU")

        await click(page, "Cài đặt")
        await page.wait_for_timeout(1500)
        row = page.locator("div.flex.items-center.gap-3").filter(
            has=page.get_by_text("Ăn uống", exact=True)
        ).first
        await row.locator('button[aria-label="Xoá hạng mục"]').click()
        await page.wait_for_timeout(1200)
        d = page.locator('[role="dialog"]')
        has_dialog = await d.count() > 0
        txt = await d.inner_text() if has_dialog else ""
        print("Hop thoai xac nhan:", "OK" if has_dialog and "Giao dịch" in txt else "LOI")
        if has_dialog:
            await d.screenshot(path="screenshots/15-deploy-xac-nhan.png")
            await click(d, "Huỷ")

        await click(page, "Tổng quan")
        await page.wait_for_timeout(900)
        await click(page, "Thêm giao dịch")
        d = page.locator('[role="dialog"]')
        await d.wait_for(state="visible", timeout=10000)
        await d.locator('button[aria-label="Bàn phím máy tính toán"]').click()
        await page.wait_for_timeout(600)
        await page.keyboard.type("200+10%")
        await page.keyboard.press("Enter")
        await page.wait_for_timeout(800)
        val = await d.locator('input[inputmode="numeric"]').first.input_value()
        print("May tinh 200+10% =", val, "->", "OK" if val == "220" else "LOI")

        sw = await page.evaluate("() => document.documentElement.scrollWidth")
        cw = await page.evaluate("() => document.documentElement.clientWidth")
        print("Tran ngang desktop:", "OK" if sw <= cw + 1 else f"LOI ({sw} > {cw})")

        m = await ctx.new_page()
        await m.set_viewport_size({"width": 390, "height": 844})
        await m.goto(URL, wait_until="networkidle")
        await m.wait_for_timeout(3500)
        await m.evaluate(HIDE)
        msw = await m.evaluate("() => document.documentElement.scrollWidth")
        mcw = await m.evaluate("() => document.documentElement.clientWidth")
        print("Tran ngang mobile 390:", "OK" if msw <= mcw + 1 else f"LOI ({msw} > {mcw})")

        print("LOI JS:", errs if errs else "khong co")
        await b.close()

asyncio.run(main())
