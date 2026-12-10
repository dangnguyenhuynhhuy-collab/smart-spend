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
        await page.get_by_placeholder("ban@example.com").fill(f"tb_{int(time.time())}@t.com")
        await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
        await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
        await page.locator("form").get_by_role("button", name="Tạo tài khoản").click()
        await page.wait_for_timeout(4500)

        rects = await page.evaluate(
            """() => {
              const pick = (sel) => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return { sel, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
              };
              const out = [];
              for (const s of ['.app-tabbar', '#minimax-floating-ball', '.app-fab', '.app-cta', 'nav', 'footer']) {
                const v = pick(s);
                if (v) out.push(v);
              }
              return out;
            }"""
        )
        for r in rects:
            print(r)

        ball = await page.evaluate(
            """() => { const b = document.querySelector('#minimax-floating-ball'); if (!b) return null;
              const r = b.getBoundingClientRect();
              return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)}; }"""
        )
        tab = await page.evaluate(
            """() => { const t = document.querySelector('.app-tabbar'); if (!t) return null;
              const r = t.getBoundingClientRect();
              return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)}; }"""
        )
        if ball and tab:
            overlap_x = min(ball['x'] + ball['w'], tab['x'] + tab['w']) - max(ball['x'], tab['x'])
            overlap_y = min(ball['y'] + ball['h'], tab['y'] + tab['h']) - max(ball['y'], tab['y'])
            print("OVERLAP x,y =", overlap_x, overlap_y)
            print("CHE MOT TAB:", overlap_x > 0 and overlap_y > 0)
        await page.screenshot(path="/workspace/screenshots/31-mobile-tabbar-vs-widget.png")
        await browser.close()


asyncio.run(main())
