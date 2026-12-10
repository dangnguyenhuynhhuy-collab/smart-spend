import asyncio, sys, time
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173/"


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 390, "height": 844})
        page = await ctx.new_page()
        page.set_default_timeout(9000)
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)
        await page.get_by_role("button", name="Đăng ký", exact=True).click()
        await page.wait_for_timeout(600)
        await page.get_by_placeholder("Nguyễn Văn A").fill("Dbg")
        await page.get_by_placeholder("ban@example.com").fill(f"dbg_{int(time.time())}@t.com")
        await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
        await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
        await page.locator("form").get_by_role("button", name="Tạo tài khoản").click()
        await page.wait_for_timeout(4500)

        # Bam tab "Dự trù" cua tab bar (mobile)
        tabs = page.locator("nav.app-tabbar button")
        print("SO TAB:", await tabs.count())
        for i in range(await tabs.count()):
            print("   TAB", i, repr((await tabs.nth(i).inner_text()).strip()))
        await tabs.nth(2).click()
        await page.wait_for_timeout(2000)
        body = await page.inner_text("body")
        print("CO 'Chi tieu co dinh hang thang':", "Chi tiêu cố định hằng tháng" in body)
        print("CO 'Goi tap gym':", "Gội tập gym" in body or "Goi tap gym" in body)
        print("SO nut aria-label Xoa:", await page.locator('button[aria-label="Xoa"], button[aria-label="Xoá"]').count())
        all_labels = await page.evaluate("""() => [...document.querySelectorAll('button[aria-label]')].map(b => b.getAttribute('aria-label'))""")
        print("TAT CA ARIA-LABEL:", all_labels)
        st = await page.evaluate("""() => {
          const key = Object.keys(localStorage).find(k => k.startsWith('smart-spend:v1:'))
          if (!key) return 'khong co key'
          const s = JSON.parse(localStorage.getItem(key)).state
          return { recurrings: s.recurrings.length, tx: s.transactions.length, cats: s.categories.length }
        }""")
        print("STATE:", st)
        await browser.close()


asyncio.run(main())
