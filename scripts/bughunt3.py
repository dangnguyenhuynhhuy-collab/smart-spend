import asyncio, re, sys
from helper_auth import ensure_login
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173/"
RESULTS = []
JS_ERRORS = []


async def click(scope, name, exact=False):
    """Bấm nút theo tên, bỏ qua các bản bị ẩn (vd: nút chỉ hiện trên mobile)."""
    loc = scope.get_by_role("button", name=name, exact=exact)
    n = await loc.count()
    for i in range(n):
        el = loc.nth(i)
        if await el.is_visible():
            await el.click()
            return True
    raise AssertionError(f"Khong tim thay nut hien thi: '{name}' (khop {n})")


async def step(name, fn):
    try:
        detail = await fn()
        RESULTS.append((name, "PASS", detail))
        print(f"[PASS] {name} :: {detail}", flush=True)
    except Exception as exc:
        msg = f"{type(exc).__name__}: {str(exc).splitlines()[0][:200]}"
        RESULTS.append((name, "FAIL", msg))
        print(f"[FAIL] {name} :: {msg}", flush=True)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await ctx.new_page()
        page.set_default_timeout(7000)
        page.set_default_navigation_timeout(25000)
        page.on("pageerror", lambda e: JS_ERRORS.append("PAGEERROR: " + str(e)[:200]))
        page.on("console", lambda m: JS_ERRORS.append("CONSOLE: " + m.text[:200]) if m.type == "error" else None)

        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)
        await ensure_login(page)

        def dlg():
            return page.locator('[role="dialog"]')

        async def reload():
            await page.reload(wait_until="networkidle")
            await page.wait_for_timeout(3000)

        async def nav(name):
            await click(page, name)
            await page.wait_for_timeout(1200)

        async def a():
            await nav("Cài đặt")
            await click(page, "Nạp lại dữ liệu mẫu")
            await page.wait_for_timeout(4500)
            await nav("Tổng quan")
            body = await page.inner_text("body")
            return "co du lieu" if "Tổng thu" in body else "THIEU du lieu"
        await step("A. Nap lai du lieu mau", a)

        async def b():
            await click(page, "Thêm giao dịch")
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            await click(d, "Thu nhập")
            await page.wait_for_timeout(300)
            await d.locator('input[inputmode="numeric"]').first.fill("3000000")
            await click(d, "Lương", exact=True)
            await click(d, "Lưu giao dịch")
            await page.wait_for_timeout(1500)
            d2 = dlg()
            await d2.wait_for(state="visible", timeout=8000)
            txt = await d2.inner_text()
            bad = [x for x in ["NaN", "Infinity", "-₫", "undefined"] if x in txt]
            return "OK khong NaN/Infinity/am" if not bad else f"LOI: {bad}"
        await step("B. Luong 3tr -> goi y phan bo khong NaN/am", b)

        async def c():
            d = dlg()
            if await d.count():
                await click(d, "Huỷ")
                await page.wait_for_timeout(500)
            await click(page, "Thêm giao dịch")
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            await d.locator('input[inputmode="numeric"]').first.fill("0")
            await click(d, "Lưu giao dịch")
            await page.wait_for_timeout(900)
            txt = await d.inner_text()
            ok = "Vui lòng nhập số tiền" in txt
            await click(d, "Huỷ")
            await page.wait_for_timeout(400)
            return "OK bao loi" if ok else "LOI: khong bao loi so tien = 0"
        await step("C. So tien = 0 -> bao loi", c)

        async def d_():
            await nav("Dự trù ngân sách")
            row = page.locator("div.flex.items-center.gap-2\\.5").filter(
                has=page.get_by_text("Ăn uống", exact=True)
            ).first
            btn = row.get_by_role("button", name="+ Thêm")
            if await btn.count() == 0:
                btn = row.locator("button.tnum").first
            await btn.click()
            await page.wait_for_timeout(400)
            inp = row.locator('input[inputmode="numeric"]').first
            await inp.fill("1234567")
            await inp.press("Enter")
            await page.wait_for_timeout(1000)
            body = await page.inner_text("body")
            return "OK luu 1.234.567" if "1.234.567" in body else "LOI: khong thay du tru"
        await step("D. Sua du tru hang muc", d_)

        async def e():
            await nav("Giao dịch")
            await click(page, "Thêm", exact=True)
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            await d.locator('input[inputmode="numeric"]').first.fill("555000")
            await click(d, "Ăn uống", exact=True)
            await click(d, "Lưu giao dịch")
            await page.wait_for_timeout(1200)
            await nav("Giao dịch")
            # Xoá đúng giao dịch 555.000 (tìm theo dòng chứa số tiền)
            tx_row = page.locator("div.group").filter(has_text="555.000").first
            await tx_row.locator('button[aria-label="Xoá giao dịch"]').click(force=True)
            await page.wait_for_timeout(1200)
            await reload()
            await nav("Giao dịch")
            body = await page.inner_text("body")
            return "OK da xoa" if "555.000" not in body else "LOI: van con 555.000"
        await step("E. Xoa giao dich -> reload -> khong con", e)

        async def f():
            await nav("Cài đặt")
            await click(page, "Tối", exact=True)
            await page.wait_for_timeout(1000)
            await reload()
            dark = await page.evaluate("() => document.documentElement.classList.contains('dark')")
            await nav("Cài đặt")
            await click(page, "Sáng", exact=True)
            await page.wait_for_timeout(700)
            return "OK giu che do toi" if dark else "LOI: mat che do toi"
        await step("F. Che do toi giu sau reload", f)

        async def g():
            await nav("Dự trù ngân sách")
            body = await page.inner_text("body")
            return "OK" if "Chi tiêu cố định" in body else "LOI: thieu muc chi tieu co dinh"
        await step("G. Chi tieu co dinh hien thi", g)

        async def h():
            await nav("Cài đặt")
            await page.wait_for_timeout(600)
            row = page.locator("div.flex.items-center.gap-3").filter(
                has=page.get_by_text("Ăn uống", exact=True)
            ).first
            await row.locator('button[aria-label="Xoá hạng mục"]').click()
            await page.wait_for_timeout(1200)
            d = dlg()
            if not await d.count():
                return "LOI: xoa hanh muc KHONG co hop thoi xac nhan"
            txt = await d.inner_text()
            m1 = re.search(r"Giao dịch\s+(\d+)", txt)
            m2 = re.search(r"Dự trù ngân sách\s+(\d+)", txt)
            if not m1 or not m2:
                return f"LOI: hop thoi thieu so lieu (giao dich={m1} du tru={m2})"
            await click(d, "Huỷ")
            await page.wait_for_timeout(700)
            still = await page.get_by_text("Ăn uống", exact=True).count()
            return f"OK co hop thoi xac nhan (giao dich={m1.group(1)}, du tru={m2.group(1)}), Huỷ giu nguyen hanh muc" if still else "LOI: bam Huỷ van xoa hanh muc"
        await step("H. Xoa hanh muc -> co xac nhan + Huỷ giu du lieu", h)

        async def i():
            await nav("Tổng quan")
            await click(page, "Thêm giao dịch")
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            await d.locator('button[aria-label="Bàn phím máy tính toán"]').click()
            await page.wait_for_timeout(500)
            await page.keyboard.type("200+10%")
            await page.wait_for_timeout(400)
            await page.keyboard.press("Enter")
            await page.wait_for_timeout(700)
            val = await d.locator('input[inputmode="numeric"]').first.input_value()
            await click(d, "Huỷ")
            await page.wait_for_timeout(400)
            return f"OK = {val}" if val == "220" else f"LOI: 200+10% ra '{val}' (mong doi 220)"
        await step("I. Ban phim may tinh 200+10% = 220", i)

        async def j():
            await nav("Cài đặt")
            await page.locator('input[aria-label="Nhập tệp JSON"]').set_input_files({
                "name": "bad.json", "mimeType": "application/json", "buffer": b"{ khong phai json ]"
            })
            await page.wait_for_timeout(1500)
            body = await page.inner_text("body")
            ok = ("Đã nhập" not in body) and ("lỗi" in body.lower() or "không" in body.lower())
            return "OK bao loi" if ok else "LOI: khong bao loi khi import JSON hong"
        await step("J. Import JSON hong -> bao loi", j)

        # ============ K) XOÁ HẠNG MỤC -> XÁC NHẬN -> THỰC SỰ XOÁ ============
        async def k():
            await nav("Cài đặt")
            await page.wait_for_timeout(600)
            row = page.locator("div.flex.items-center.gap-3").filter(
                has=page.get_by_text("Mua sắm", exact=True)
            ).first
            await row.locator('button[aria-label="Xoá hạng mục"]').click()
            await page.wait_for_timeout(1000)
            d = dlg()
            await d.wait_for(state="visible", timeout=6000)
            await click(d, "Xoá hạng mục")
            await page.wait_for_timeout(1500)
            body = await page.inner_text("body")
            gone = await page.get_by_text("Mua sắm", exact=True).count() == 0
            return "OK da xoa hanh muc" if gone else "LOI: xac nhan roi nhan muc van con"
        await step("K. Xoa hanh muc -> xac nhan -> thuc su xoa", k)

        print()
        print("=== TONG KET ===")
        for n, s, det in RESULTS:
            print(f"{s:4} | {n} | {det}")
        print("LOI JS CONG:", len(JS_ERRORS))
        for e in JS_ERRORS[:8]:
            print("   ", e)
        await browser.close()

asyncio.run(main())
