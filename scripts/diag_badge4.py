import asyncio, sys, time
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://dzv95wz37d3u7.space.mcode.io"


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
        await page.get_by_placeholder("Nguyễn Văn A").fill("Test")
        await page.get_by_placeholder("ban@example.com").fill(f"tb2_{int(time.time())}@t.com")
        await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
        await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
        await page.locator("form").get_by_role("button", name="Tạo tài khoản").click()
        await page.wait_for_timeout(4500)

        data = await page.evaluate(
            """() => {
              const out = {ball: null, tabs: []};
              const b = document.querySelector('#minimax-floating-ball');
              if (b) { const r = b.getBoundingClientRect();
                out.ball = {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)}; }
              document.querySelectorAll('.app-tabbar button').forEach((btn) => {
                const r = btn.getBoundingClientRect();
                out.tabs.push({label: (btn.innerText||'').trim().slice(0,12),
                  x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)});
              });
              const tb = document.querySelector('.app-tabbar');
              const tr = tb.getBoundingClientRect();
              out.tabbar = {x: Math.round(tr.x), y: Math.round(tr.y), w: Math.round(tr.width), h: Math.round(tr.height)};
              return out;
            }"""
        )
        print("WIDGET:", data["ball"])
        print("TABBAR:", data["tabbar"])
        for t in data["tabs"]:
            print("  TAB", t)
        await browser.close()


asyncio.run(main())
