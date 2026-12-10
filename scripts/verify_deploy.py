
import asyncio
from playwright.async_api import async_playwright

URL = "https://uiu1tkv50rdim.space.mcode.io"

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width":1440,"height":950})
        page = await ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        failed = []
        page.on("requestfailed", lambda r: failed.append(r.url))

        resp = await page.goto(URL, wait_until="networkidle", timeout=60000)
        print("HTTP status:", resp.status)
        await page.wait_for_timeout(4000)

        body = await page.inner_text("body")
        print("Co 'Tong quan' / 'Tong ket':", "PASS" if ("Tổng quan" in body or "Tổng kết" in body) else "FAIL")
        print("Co du lieu mau (17 danh muc / thang):", "PASS" if "Ăn uống" in body or "Tổng thu" in body else "FAIL")
        print("So giao dich render:", body.count("₫"))
        await page.screenshot(path="/workspace/screenshots/11-ban-deploy.png")

        # mobile
        m = await browser.new_context(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True)
        mp = await m.new_page()
        await mp.goto(URL, wait_until="networkidle", timeout=60000)
        await mp.wait_for_timeout(3500)
        sw = await mp.evaluate("document.documentElement.scrollWidth")
        print("Mobile scrollWidth:", sw, "(viewport 390) ->", "PASS" if sw == 390 else "FAIL")
        await mp.screenshot(path="/workspace/screenshots/12-mobile-deploy.png")

        print("Console errors:", errs[:4] if errs else "none")
        print("Failed requests:", failed[:4] if failed else "none")
        await browser.close()

asyncio.run(main())
