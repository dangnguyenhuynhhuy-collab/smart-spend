import asyncio, sys
from playwright.async_api import async_playwright

URL = sys.argv[1]


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        errs = []

        # ---------- DESKTOP ----------
        ctx = await b.new_context(viewport={"width": 1440, "height": 950})
        page = await ctx.new_page()
        page.set_default_timeout(12000)
        page.on("pageerror", lambda e: errs.append("desktop: " + str(e)[:150]))
        page.on("console", lambda m: errs.append("desktop console: " + m.text[:150]) if m.type == "error" and "CERT_AUTHORITY" not in m.text else None)

        r = await page.goto(URL, wait_until="networkidle")
        print("HTTP:", r.status, "| TITLE:", await page.title())
        await page.wait_for_timeout(4000)
        body = await page.inner_text("body")
        print("Du lieu mau:", "OK" if ("Tổng thu" in body and "Tổng chi" in body) else "THIEU")

        # Hop thoai xac nhan xoa hanh muc
        await page.get_by_role("button", name="Cài đặt").first.click()
        await page.wait_for_timeout(1500)
        row = page.locator("div.flex.items-center.gap-3").filter(
            has=page.get_by_text("Ăn uống", exact=True)
        ).first
        await row.locator('button[aria-label="Xoá hạng mục"]').click()
        await page.wait_for_timeout(1200)
        d = page.locator('[role="dialog"]')
        txt = await d.inner_text()
        print("Hop thoai xac nhan:", "OK" if "Giao dịch" in txt and "Dự trù ngân sách" in txt else "LOI")
        await d.screenshot(path="screenshots/19-final-xac-nhan.png")
        await d.get_by_role("button", name="Huỷ").click()
        await page.wait_for_timeout(600)

        # May tinh %
        await page.get_by_role("button", name="Tổng quan").first.click()
        await page.wait_for_timeout(900)
        await page.get_by_role("button", name="Thêm giao dịch").first.click()
        d = page.locator('[role="dialog"]')
        await d.wait_for(state="visible", timeout=10000)
        await d.locator('button[aria-label="Bàn phím máy tính toán"]').click()
        await page.wait_for_timeout(600)
        await page.keyboard.type("200+10%")
        await page.keyboard.press("Enter")
        await page.wait_for_timeout(800)
        val = await d.locator('input[inputmode="numeric"]').first.input_value()
        print("May tinh 200+10% =", val, "->", "OK" if val == "220" else "LOI")
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(500)

        sw = await page.evaluate("() => document.documentElement.scrollWidth")
        cw = await page.evaluate("() => document.documentElement.clientWidth")
        print("Tran ngang desktop:", "OK" if sw <= cw + 1 else f"LOI ({sw}>{cw})")
        await ctx.close()

        # ---------- MOBILE ----------
        ctx2 = await b.new_context(viewport={"width": 390, "height": 844})
        mp = await ctx2.new_page()
        mp.set_default_timeout(12000)
        mp.on("pageerror", lambda e: errs.append("mobile: " + str(e)[:150]))
        await mp.goto(URL, wait_until="networkidle")
        await mp.wait_for_timeout(4000)

        ball = await mp.evaluate("""() => {
          const b = document.getElementById('minimax-floating-ball')
          if (!b) return null
          const r = b.getBoundingClientRect()
          return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)}
        }""")
        print("Widget nen tang:", ball)

        ok = True
        for tab in ["Tổng quan", "Giao dịch", "Dự trù ngân sách", "Báo cáo", "Cảnh báo"]:
            try:
                await mp.get_by_role("button", name=tab, exact=True).first.click(timeout=5000)
                await mp.wait_for_timeout(500)
                print(f"  TAB '{tab}': OK")
            except Exception as e:
                ok = False
                print(f"  TAB '{tab}': LOI - {str(e).splitlines()[0][:70]}")

        # FAB them giao dich
        try:
            await mp.locator('button[aria-label="Thêm giao dịch"]').first.click(timeout=5000)
            await mp.wait_for_timeout(800)
            dlg = await mp.locator('[role="dialog"]').count()
            print("  FAB 'Them giao dich':", "OK" if dlg else "LOI")
            await mp.screenshot(path="screenshots/20-final-mobile.png")
        except Exception as e:
            ok = False
            print("  FAB: LOI -", str(e).splitlines()[0][:70])

        msw = await mp.evaluate("() => document.documentElement.scrollWidth")
        mcw = await mp.evaluate("() => document.documentElement.clientWidth")
        print("Tran ngang mobile:", "OK" if msw <= mcw + 1 else f"LOI ({msw}>{mcw})")
        print("LOI JS:", errs if errs else "khong co")
        await b.close()

asyncio.run(main())
