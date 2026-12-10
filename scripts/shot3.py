
import asyncio, os
from playwright.async_api import async_playwright

OUT = "/workspace/screenshots"
URL = "http://127.0.0.1:4173/"

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width":1440,"height":950})
        page = await ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3200)
        await page.screenshot(path=f"{OUT}/01-dashboard.png")

        await page.get_by_role("button", name="Dự trù ngân sách").first.click()
        await page.wait_for_timeout(800)
        await page.screenshot(path=f"{OUT}/02-dieu-tru.png")

        await page.get_by_role("button", name="Báo cáo").first.click()
        await page.wait_for_timeout(1300)
        await page.screenshot(path=f"{OUT}/03-bao-cao-thang.png")
        await page.get_by_role("button", name="Quý", exact=True).click()
        await page.wait_for_timeout(1600)
        await page.screenshot(path=f"{OUT}/04-bao-cao-quy.png")
        await page.get_by_role("button", name="Năm", exact=True).click()
        await page.wait_for_timeout(1600)
        await page.screenshot(path=f"{OUT}/05-bao-cao-nam.png")

        await page.get_by_role("button", name="Cảnh báo").first.click()
        await page.wait_for_timeout(900)
        await page.screenshot(path=f"{OUT}/06-canh-bao.png")

        await page.get_by_role("button", name="Tổng quan").first.click()
        await page.wait_for_timeout(700)
        await page.get_by_role("button", name="Áp dụng").first.click()
        await page.wait_for_timeout(1400)
        await page.screenshot(path=f"{OUT}/07-goi-y-phan-bo.png")
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(500)

        dlg = page.locator('[role="dialog"]')
        await page.get_by_role("button", name="Thêm giao dịch").first.click()
        await page.wait_for_timeout(900)
        await page.screenshot(path=f"{OUT}/08-nhap-giao-dich.png")
        await dlg.get_by_label("Bàn phím máy tính toán").first.click()
        await page.wait_for_timeout(500)
        for k in ["1","2","5","0","0","0","×","3","0","0"]:
            await dlg.get_by_role("button", name=k, exact=True).first.click()
        await page.wait_for_timeout(600)
        await page.screenshot(path=f"{OUT}/09-ban-phim-may-tinh.png")
        await browser.close()
        print("ERRORS:", errs[:5] if errs else "none")

asyncio.run(main())
