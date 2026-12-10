"""Kiem tra nut nhoi (+) khong con che nut Xoa cua hang 'Chi tieu co dinh hang thang'.

Day la loi goc cua anh chup man hinh: nut "+" (Them giao dich) cua chinh app
fixed o goc phai duoi, no de len nut Xoa cua hang cuoi cung, nen khong bam
duoc. Test nay: do toa do cua ca hai va bam thu nut Xoa that.
"""

import asyncio, os, sys, time
from playwright.async_api import async_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173/"
RESULTS = []
JS_ERRORS = []


async def click(scope, name, exact=False):
    loc = scope.get_by_role("button", name=name, exact=exact)
    n = await loc.count()
    for i in range(n):
        el = loc.nth(i)
        if await el.is_visible():
            await el.click()
            return True
    raise AssertionError(f"Khong tim thay nut: '{name}' (khop {n})")


async def step(name, fn):
    try:
        detail = await fn()
        RESULTS.append((name, "PASS", detail))
        print(f"[PASS] {name} :: {detail}", flush=True)
    except Exception as exc:
        msg = f"{type(exc).__name__}: {str(exc).splitlines()[0][:220]}"
        RESULTS.append((name, "FAIL", msg))
        print(f"[FAIL] {name} :: {msg}", flush=True)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 390, "height": 844})
        page = await ctx.new_page()
        page.set_default_timeout(9000)
        page.on("pageerror", lambda e: JS_ERRORS.append("PAGEERROR: " + str(e)[:200]))
        page.on("console", lambda m: JS_ERRORS.append("CONSOLE: " + m.text[:200]) if m.type == "error" else None)

        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        async def a():
            await click(page, "Đăng ký", exact=True)
            await page.wait_for_timeout(600)
            await page.get_by_placeholder("Nguyễn Văn A").fill("Fab User")
            await page.get_by_placeholder("ban@example.com").fill(f"fab_{int(time.time() * 1000)}@test.com")
            await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
            await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
            await page.locator("form").get_by_role("button", name="Tạo tài khoản").click()
            await page.wait_for_timeout(4500)
            body = await page.inner_text("body")
            return "OK" if "Tổng quan" in body else f"LOI: {body[:120]}"
        await step("A. Dang ky tai khoan", a)

        async def b():
            # Bam tab "Dự trù" trong thanh tab bar (mobile)
            tabs = page.locator("nav.app-tabbar button")
            await tabs.nth(2).click()
            await page.wait_for_timeout(2200)
            # Cuon xuong day trang de hang cuoi cung o vi tri nhu anh chup
            await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
            await page.wait_for_timeout(1200)
            rows = page.locator('button[aria-label="Xoá"]')
            n = await rows.count()
            if n < 1:
                raise AssertionError("khong tim thay nut Xoa nao trong muc chi tieu co dinh")
            return f"OK (tim thay {n} nut Xoa)"
        await step("B. Tim nut Xoa cua chi tieu co dinh", b)

        async def c():
            data = await page.evaluate(
                """() => {
              const btns = [...document.querySelectorAll('button[aria-label="Xoá"]')]
              const fab = document.querySelector('.app-fab')
              const f = fab ? fab.getBoundingClientRect() : null
              const r = (el) => { const b = el.getBoundingClientRect(); return {x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height)} }
              const last = btns[btns.length - 1]
              return {
                fab: f ? {x: Math.round(f.x), y: Math.round(f.y), w: Math.round(f.width), h: Math.round(f.height)} : null,
                xoa: r(last),
                soNutXoa: btns.length,
              }
            }"""
            )
            if not data["fab"]:
                raise AssertionError("khong tim thay nut noi (+)")
            fx, fy, fw, fh = data["fab"]["x"], data["fab"]["y"], data["fab"]["w"], data["fab"]["h"]
            xx, xy, xw, xh = data["xoa"]["x"], data["xoa"]["y"], data["xoa"]["w"], data["xoa"]["h"]
            ov_x = min(fx + fw, xx + xw) - max(fx, xx)
            ov_y = min(fy + fh, xy + xh) - max(fy, xy)
            if ov_x > 0 and ov_y > 0:
                raise AssertionError(f"nut (+) van che nut Xoa (chong lap {ov_x}x{ov_y}px)")
            return f"OK (nut + o y={fy}, nut Xoa o y={xy}, khong chong lap)"
        await step("C. Nut (+) khong con che nut Xoa", c)

        async def d():
            # Bam that nut Xoa cua hang cuoi cung
            before = await page.locator('button[aria-label="Xoá"]').count()
            last = page.locator('button[aria-label="Xoá"]').last
            await last.click(timeout=5000)
            await page.wait_for_timeout(1500)
            after = await page.locator('button[aria-label="Xoá"]').count()
            if after != before - 1:
                raise AssertionError(f"khong xoa duoc hang (truoc={before}, sau={after})")
            return f"OK (bam nut Xoa that, so hang {before} -> {after})"
        await step("D. Bam nut Xoa that -> xoa duoc hang", d)

        async def e():
            w = await page.evaluate("document.documentElement.scrollWidth")
            if w > 390:
                raise AssertionError(f"tran ngang: {w}px")
            return "OK (khong tran ngang)"
        await step("E. Khong tran ngang o 390px", e)

        print()
        print("=== TONG KET ===")
        for n, s_, det in RESULTS:
            print(f"{s_:4} | {n} | {det}")
        print("LOI JS CONG:", len(JS_ERRORS))
        for e in JS_ERRORS[:8]:
            print("   ", e)
        await browser.close()


asyncio.run(main())
