import asyncio
from playwright.async_api import async_playwright

URL = "https://andxzh0b92k1g.space.mcode.io/"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844})
        page = await ctx.new_page()
        page.set_default_timeout(9000)
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)
        ball = page.locator("#minimax-floating-ball")
        print("Badge ton tai:", await ball.count())
        # Tim nut dong (x) trong badge
        btns = await ball.locator("button").count()
        print("So nut trong badge:", btns)
        for i in range(btns):
            el = ball.locator("button").nth(i)
            txt = (await el.inner_text()).strip()
            aria = await el.get_attribute("aria-label")
            print(f"  nut {i}: text='{txt}' aria='{aria}'")
        # Bam nut dong
        try:
            await ball.locator("button").last.click(timeout=4000)
            await page.wait_for_timeout(1200)
            still = await page.locator("#minimax-floating-ball").count()
            print("Sau khi dong badge, con ton tai:", still)
        except Exception as e:
            print("Dong badge loi:", str(e).splitlines()[0][:120])
        # Kiem tra cac tab duoi co bam duoc khong
        for tab in ["Tổng quan", "Giao dịch", "Dự trù", "Báo cáo", "Cảnh báo"]:
            try:
                await page.get_by_role("button", name=tab, exact=True).first.click(timeout=4000)
                await page.wait_for_timeout(500)
                print(f"  TAB '{tab}': OK")
            except Exception as e:
                print(f"  TAB '{tab}': LOI - {str(e).splitlines()[0][:80]}")
        await b.close()

asyncio.run(main())
