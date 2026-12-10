import asyncio, sys, time
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://dzv95wz37d3u7.space.mcode.io"
OUT = "/workspace/screenshots"


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await ctx.new_page()
        page.set_default_timeout(9000)
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        await page.get_by_role("button", name="Đăng ký", exact=True).click()
        await page.wait_for_timeout(700)
        await page.get_by_placeholder("Nguyễn Văn A").fill("Nguyễn Minh Anh")
        await page.get_by_placeholder("ban@example.com").fill(f"live_{int(time.time())}@test.com")
        await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
        await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
        await page.locator("form").get_by_role("button", name="Tạo tài khoản").click()
        await page.wait_for_timeout(4500)
        await page.screenshot(path=f"{OUT}/29-deploy-dashboard.png")

        await page.get_by_role("button", name="Cài đặt").first.click()
        await page.wait_for_timeout(1500)
        await page.locator("text=Sao lưu & khôi phục").first.scroll_into_view_if_needed()
        await page.wait_for_timeout(600)
        await page.screenshot(path=f"{OUT}/30-deploy-the-sao-luu.png")

        body = await page.inner_text("body")
        print("VAO DUOC APP:", "Tổng quan" in body)
        print("CO THE SAO LUU:", "Xuất bản sao lưu đầy đủ" in body)
        print("CO THE KHOI PHUC:", "Khôi phục từ sao lưu" in body)
        print("CANH BAO GIU TIN:", "giữ kín" in body.lower() or "giữ kín" in body)
        await browser.close()


asyncio.run(main())
