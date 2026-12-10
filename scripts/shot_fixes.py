import asyncio
from playwright.async_api import async_playwright

URL = "http://127.0.0.1:4173/"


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
        ctx = await b.new_context(viewport={"width": 1440, "height": 950}, device_scale_factor=2)
        page = await ctx.new_page()
        page.set_default_timeout(9000)
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        # 1) Hop thoai xac nhan xoa hanh muc
        await click(page, "Cài đặt")
        await page.wait_for_timeout(1500)
        row = page.locator("div.flex.items-center.gap-3").filter(
            has=page.get_by_text("Ăn uống", exact=True)
        ).first
        await row.locator('button[aria-label="Xoá hạng mục"]').click()
        await page.wait_for_timeout(1200)
        await page.screenshot(path="screenshots/13-xac-nhan-xoa-hanh-muc.png")
        d = page.locator('[role="dialog"]')
        await click(d, "Huỷ")
        await page.wait_for_timeout(600)

        # 2) Ban phim may tinh: 200+10% = 220
        await click(page, "Tổng quan")
        await page.wait_for_timeout(900)
        await click(page, "Thêm giao dịch")
        d = page.locator('[role="dialog"]')
        await d.wait_for(state="visible", timeout=8000)
        await d.locator('button[aria-label="Bàn phím máy tính toán"]').click()
        await page.wait_for_timeout(600)
        await page.keyboard.type("200+10%")
        await page.wait_for_timeout(600)
        await page.screenshot(path="screenshots/14-ban-phim-may-tinh.png")
        await page.keyboard.press("Enter")
        await page.wait_for_timeout(800)
        val = await d.locator('input[inputmode="numeric"]').first.input_value()
        print("Ket qua 200+10% =", val)
        await b.close()

asyncio.run(main())
