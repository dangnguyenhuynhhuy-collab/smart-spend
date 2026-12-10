import asyncio, sys, time
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://hywtbguwg69k7.space.mcode.io"
OUT = "/workspace/screenshots"


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])

        # --- MOBILE: trang Dự trù, cuộn tới danh sách chi tiêu cố định ---
        ctx = await browser.new_context(viewport={"width": 390, "height": 844})
        page = await ctx.new_page()
        page.set_default_timeout(9000)
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)
        await page.get_by_role("button", name="Đăng ký", exact=True).click()
        await page.wait_for_timeout(700)
        await page.get_by_placeholder("Nguyễn Văn A").fill("Nguyễn Minh Anh")
        await page.get_by_placeholder("ban@example.com").fill(f"shot_{int(time.time())}@t.com")
        await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
        await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
        await page.locator("form").get_by_role("button", name="Tạo tài khoản").click()
        await page.wait_for_timeout(4500)
        tabs = page.locator("nav.app-tabbar button")
        await tabs.nth(2).click()
        await page.wait_for_timeout(2200)
        await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        await page.wait_for_timeout(1200)
        await page.screenshot(path=f"{OUT}/33-mobile-du-tru-nut-xoa.png")

        # --- DESKTOP: Cài đặt -> thẻ Ứng dụng (PWA) + Xuất Excel ---
        ctxd = await browser.new_context(viewport={"width": 1440, "height": 950})
        pd = await ctxd.new_page()
        pd.set_default_timeout(9000)
        await pd.goto(URL, wait_until="networkidle")
        await pd.wait_for_timeout(3500)
        await pd.get_by_role("button", name="Đăng ký", exact=True).click()
        await pd.wait_for_timeout(700)
        await pd.get_by_placeholder("Nguyễn Văn A").fill("Nguyễn Minh Anh")
        await pd.get_by_placeholder("ban@example.com").fill(f"shotd_{int(time.time())}@t.com")
        await pd.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
        await pd.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
        await pd.locator("form").get_by_role("button", name="Tạo tài khoản").click()
        await pd.wait_for_timeout(4500)
        await pd.get_by_role("button", name="Cài đặt").first.click()
        await pd.wait_for_timeout(1500)
        await pd.locator("text=Ứng dụng").first.scroll_into_view_if_needed()
        await pd.wait_for_timeout(500)
        await pd.screenshot(path=f"{OUT}/34-desktop-cai-dat-pwa.png")
        await pd.locator("text=Xuất Excel:").first.scroll_into_view_if_needed()
        await pd.wait_for_timeout(500)
        await pd.screenshot(path=f"{OUT}/35-desktop-xuat-excel.png")
        print("XONG")
        await browser.close()


asyncio.run(main())
