import asyncio, os, sys, time
from playwright.async_api import async_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
URL = "http://127.0.0.1:4173/"
OUT = "/workspace/screenshots"


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])

        # Desktop - man hinh dang nhap voi nut khoi phuc
        ctx = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await ctx.new_page()
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)
        await page.screenshot(path=f"{OUT}/25-dang-nhap-khoi-phuc-desktop.png", full_page=True)

        # Mobile - man hinh dang nhap
        ctxm = await browser.new_context(viewport={"width": 390, "height": 844})
        pm = await ctxm.new_page()
        await pm.goto(URL, wait_until="networkidle")
        await pm.wait_for_timeout(3500)
        await pm.screenshot(path=f"{OUT}/26-dang-nhap-khoi-phuc-mobile.png", full_page=True)

        # Vao app -> Cai dat -> the sao luu
        await page.get_by_role("button", name="Đăng ký", exact=True).click()
        await page.wait_for_timeout(700)
        await page.get_by_placeholder("Nguyễn Văn A").fill("Nguyễn Minh Anh")
        await page.get_by_placeholder("ban@example.com").fill(f"shot_{int(time.time())}@test.com")
        await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
        await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
        await page.locator("form").get_by_role("button", name="Tạo tài khoản").click()
        await page.wait_for_timeout(4500)
        await page.get_by_role("button", name="Cài đặt").first.click()
        await page.wait_for_timeout(1500)
        card = page.locator("text=Sao lưu & khôi phục").first
        await card.scroll_into_view_if_needed()
        await page.wait_for_timeout(500)
        await page.screenshot(path=f"{OUT}/27-the-sao-luu-khoi-phuc.png", full_page=True)

        await browser.close()
        print("XONG")


asyncio.run(main())
