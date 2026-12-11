
import asyncio, os, sys
from playwright.async_api import async_playwright

OUT = "/workspace/screenshots"
URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173/"

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3200)
        await page.screenshot(path=f"{OUT}/m1-dashboard.png")

        bottom = page.locator("nav").last
        shots = [("Dự trù ngân sách","m2-budget"), ("Báo cáo","m3-reports"), ("Cảnh báo","m6-alerts"), ("Giao dịch","m7-transactions")]
        for label, shot in shots:
            await bottom.locator(f'button[aria-label="{label}"]').click()
            await page.wait_for_timeout(1700)
            await page.screenshot(path=f"{OUT}/{shot}.png")
            sw = await page.evaluate("document.documentElement.scrollWidth")
            print(f"{label}: scrollWidth={sw} (viewport 390)")

        await bottom.locator('button[aria-label="Tổng quan"]').click()
        await page.wait_for_timeout(900)
        await page.locator('button[aria-label="Thêm giao dịch"]:visible').first.click()
        await page.wait_for_timeout(1100)
        await page.screenshot(path=f"{OUT}/m4-transaction-modal.png")
        await page.get_by_label("Bàn phím máy tính toán").first.click()
        await page.wait_for_timeout(700)
        await page.screenshot(path=f"{OUT}/m5-calculator.png")
        await browser.close()
        print("MOBILE_ERRORS:", errors[:6] if errors else "none")

asyncio.run(main())
