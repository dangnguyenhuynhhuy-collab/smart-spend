"""Chụp màn hình dashboard trên điện thoại từ link đang chạy."""
import asyncio, os, sys, time
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173/"
OUT = "/workspace/screenshots"


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(
            viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True
        )
        page = await ctx.new_page()
        page.set_default_timeout(12000)
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(2500)
        await page.get_by_role("button", name="Đăng ký", exact=True).click()
        await page.wait_for_timeout(700)
        await page.get_by_placeholder("Nguyễn Văn A").fill("Nguyễn Minh Anh")
        await page.get_by_placeholder("ban@example.com").fill(f"mob_{int(time.time())}@test.com")
        pwd = page.get_by_placeholder("••••••••")
        await pwd.nth(0).fill("Abcd1234")
        await pwd.nth(1).fill("Abcd1234")
        await page.get_by_role("button", name="Tạo tài khoản").click()
        await page.wait_for_timeout(3500)
        await page.screenshot(path=f"{OUT}/36-mobile-dashboard-live.png")
        print("DAU BANG:", await page.title())
        print("SHOT:", f"{OUT}/36-mobile-dashboard-live.png")
        await browser.close()


asyncio.run(main())
