import asyncio
from playwright.async_api import async_playwright

URL = "http://127.0.0.1:4173/"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])

        # Desktop
        ctx = await b.new_context(viewport={"width": 1440, "height": 950}, device_scale_factor=2)
        page = await ctx.new_page()
        page.set_default_timeout(10000)
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)
        await page.screenshot(path="screenshots/21-dang-nhap-desktop.png")
        # Che do dang ky
        await page.get_by_role("button", name="Đăng ký", exact=True).click()
        await page.wait_for_timeout(700)
        await page.screenshot(path="screenshots/22-dang-ky-desktop.png")
        await ctx.close()

        # Mobile
        ctx2 = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        m = await ctx2.new_page()
        m.set_default_timeout(10000)
        await m.goto(URL, wait_until="networkidle")
        await m.wait_for_timeout(3500)
        await m.screenshot(path="screenshots/23-dang-nhap-mobile.png")
        sw = await m.evaluate("() => document.documentElement.scrollWidth")
        cw = await m.evaluate("() => document.documentElement.clientWidth")
        print("Tran ngang mobile:", "OK" if sw <= cw + 1 else f"LOI ({sw} > {cw})")
        await b.close()


asyncio.run(main())
