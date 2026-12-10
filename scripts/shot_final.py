import asyncio, sys, time
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://xm57ziddeuymy.space.mcode.io"
OUT = "/workspace/screenshots"


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 390, "height": 844})
        page = await ctx.new_page()
        page.set_default_timeout(9000)
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)
        await page.get_by_role("button", name="Đăng ký", exact=True).click()
        await page.wait_for_timeout(700)
        await page.get_by_placeholder("Nguyễn Văn A").fill("Nguyễn Minh Anh")
        await page.get_by_placeholder("ban@example.com").fill(f"fin_{int(time.time())}@t.com")
        await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
        await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
        await page.locator("form").get_by_role("button", name="Tạo tài khoản").click()
        await page.wait_for_timeout(4500)
        await page.screenshot(path=f"{OUT}/32-live-mobile-dashboard.png")
        w = await page.evaluate("document.documentElement.scrollWidth")
        print("MOBILE scrollWidth:", w, "| tran ngang:", w > 390)
        await browser.close()


asyncio.run(main())
