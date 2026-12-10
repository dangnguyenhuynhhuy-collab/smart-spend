import asyncio, sys
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://dzv95wz37d3u7.space.mcode.io"
errs = []


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)[:300]))
        page.on("console", lambda m: errs.append("CONSOLE[" + m.type + "]: " + m.text[:300]))
        page.on("requestfailed", lambda r: errs.append("REQFAIL: " + r.url[:120] + " " + str(r.failure)[:80]))
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(4000)
        body = await page.inner_text("body")
        print("MAN HINH DANG NHAP:", "Smart Spend" in body and "Đăng ký" in body)
        print("CO NUT KHOI PHUC:", "Khôi phục từ bản sao lưu" in body)

        # Mobile 390px - khong tran ngang
        ctxm = await browser.new_context(viewport={"width": 390, "height": 844})
        pm = await ctxm.new_page()
        await pm.goto(URL, wait_until="networkidle")
        await pm.wait_for_timeout(3500)
        w = await pm.evaluate("document.documentElement.scrollWidth")
        print("MOBILE scrollWidth:", w, "| tran ngang:", w > 390)
        await pm.screenshot(path="/workspace/screenshots/28-deploy-mobile-khoi-phuc.png", full_page=True)

        print("--- LOG (%d) ---" % len(errs))
        for e in errs[:15]:
            print("  ", e)
        await browser.close()


asyncio.run(main())
