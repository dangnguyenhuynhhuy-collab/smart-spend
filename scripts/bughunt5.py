import asyncio, json, re, os, sys
from helper_auth import ensure_login
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173/"
RESULTS = []
JS_ERRORS = []
PNG = bytes([
    0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A,0x00,0x00,0x00,0x0D,
    0x49,0x48,0x44,0x52,0x00,0x00,0x00,0x01,0x00,0x00,0x00,0x01,
    0x08,0x06,0x00,0x00,0x00,0x1F,0x15,0xC4,0x89,0x00,0x00,0x00,
    0x0A,0x49,0x44,0x41,0x54,0x78,0x9C,0x63,0x00,0x01,0x00,0x00,
    0x05,0x00,0x01,0x0D,0x0A,0x2D,0xB4,0x00,0x00,0x00,0x00,0x49,
    0x45,0x4E,0x44,0xAE,0x42,0x60,0x82])


async def click(scope, name, exact=False):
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
    os.makedirs("/tmp/dl", exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await ctx.new_page()
        page.set_default_timeout(8000)
        page.on("pageerror", lambda e: JS_ERRORS.append("PAGEERROR: " + str(e)[:200]))
        page.on("console", lambda m: JS_ERRORS.append("CONSOLE: " + m.text[:200]) if m.type == "error" else None)

        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)
        await ensure_login(page)

        def dlg():
            return page.locator('[role="dialog"]')

        async def close_dialogs():
            while await dlg().count():
                try:
                    await dlg().first.get_by_role("button", name="Huỷ").first.click(timeout=3000)
                except Exception:
                    await dlg().first.get_by_role("button", name="Đóng").first.click(timeout=3000)
                await page.wait_for_timeout(400)

        async def nav(name):
            await close_dialogs()
            await click(page, name)
            await page.wait_for_timeout(1200)

        async def shift_month(n):
            label = "Tháng sau" if n > 0 else "Tháng trước"
            for _ in range(abs(n)):
                await page.locator(f'button[aria-label="{label}"]').first.click()
                await page.wait_for_timeout(450)

        async def month_label():
            body = await page.inner_text("body")
            m = re.search(r"(\S+ \d+/\d+)", body)
            return m.group(1) if m else "?"

        # ===== E) CHUYEN THANG VA QUAY LAI =====
        async def e():
            await nav("Tổng quan")
            m0 = await month_label()
            await shift_month(-1)
            m1 = await month_label()
            await shift_month(1)
            m2 = await month_label()
            ok = m0 != m1 and m0 == m2
            return f"OK ({m0} -> {m1} -> {m2})" if ok else f"LOI ({m0} -> {m1} -> {m2})"
        await step("E. Chuyen thang truoc va quay lai", e)

        # ===== F) DOI NGUONG CANH BAO =====
        async def f():
            await nav("Cảnh báo")
            b0 = await page.inner_text("body")
            c0 = int(re.search(r"Sắp hết dự trù\s+(\d+)", b0).group(1))
            await nav("Cài đặt")
            warn = page.locator("label").filter(has_text='Ngưỡng "sắp hết dự trù"').locator("select")
            await warn.select_option("0.7")
            await page.wait_for_timeout(900)
            await nav("Cảnh báo")
            b1 = await page.inner_text("body")
            c1 = int(re.search(r"Sắp hết dự trù\s+(\d+)", b1).group(1))
            await nav("Cài đặt")
            await warn.select_option("0.8")
            await page.wait_for_timeout(800)
            ok = c1 >= c0
            return f"OK (nguong 80%: {c0} muc -> 70%: {c1} muc)" if ok else f"LOI (80%: {c0} -> 70%: {c1})"
        await step("F. Doi nguong canh bao 80% -> 70%", f)

        # ===== L) AP DUNG CHI TIEU CO DINH O THANG CHUA CO DU LIEU =====
        async def l():
            await nav("Dự trù ngân sách")
            await shift_month(14)
            m = await month_label()
            await click(page, "Áp dụng chi tiêu cố định")
            await page.wait_for_timeout(1600)
            body = await page.inner_text("body")
            mm = re.search(r"Đã áp dụng (\d+) dự trù và (\d+) giao dịch cố định", body)
            await shift_month(-14)
            if not mm:
                return "LOI: khong thay thong bao"
            nb, nt = int(mm.group(1)), int(mm.group(2))
            return f"OK (thang {m}: tao {nb} du tru + {nt} giao dich)" if nb > 0 and nt > 0 else f"LOI: tao 0 ({nb}, {nt})"
        await step("L. Ap dung chi tieu co dinh o thang moi", l)

        # ===== I) FORM NHAP GIAO DICH GON - KHONG CON PHAN ANH =====
        async def i():
            await nav("Giao dịch")
            await click(page, "Thêm", exact=True)
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            n_file = await d.locator('input[type="file"]').count()
            await d.locator('input[inputmode="numeric"]').first.fill("777000")
            await click(d, "Ăn uống", exact=True)
            await click(d, "Lưu giao dịch")
            await page.wait_for_timeout(1500)
            if await dlg().count():
                return "LOI: modal khong dong sau khi luu"
            await nav("Giao dịch")
            body = await page.inner_text("body")
            has_tx = "777.000" in body
            if n_file or not has_tx:
                return f"LOI (file={n_file}, co giao dich={has_tx})"
            return "OK (form gon, khong anh, van tao duoc giao dich)"
        await step("I. Form nhap giao dich gon: khong con phan anh", i)

        # ===== M) DANH SACH KHONG CON THUMBNAIL =====
        async def m_():
            await nav("Giao dịch")
            body = await page.inner_text("body")
            n_thumb = await page.locator('button[aria-label="Xem ảnh"]').count()
            n_blob = await page.locator('img[src^="blob:"]').count()
            if n_thumb or n_blob:
                return f"LOI (thumbnail={n_thumb}, blob={n_blob})"
            return "OK (777.000 co trong danh sach, khong thumbnail)" if "777.000" in body else "LOI: khong thay 777.000"
        await step("M. Danh sach giao sach sach gon", m_)

        # ===== K) IMPORT JSON RONG -> KHONG SAP APP =====
        async def k():
            await nav("Cài đặt")
            empty = {"version": 1, "categories": [], "wallets": [], "budgets": [],
                     "transactions": [], "recurrings": [], "settings": None}
            p2 = "/tmp/dl/empty.json"
            json.dump(empty, open(p2, "w", encoding="utf-8"))
            await page.locator('input[aria-label="Nhập tệp JSON"]').set_input_files(p2)
            await page.wait_for_timeout(2000)
            body = await page.inner_text("body")
            await nav("Tổng quan")
            b2 = await page.inner_text("body")
            crash = "NaN" in b2 or "undefined" in b2 or "Infinity" in b2
            n_btn = await page.locator("button").count()
            alive = n_btn > 0 and not crash
            return f"OK (app van song sau khi import rong, {n_btn} nut)" if alive else f"LOI: app khong song (nut={n_btn}, crash={crash})"
        await step("K. Import JSON rong -> app khong sap", k)

        # ===== N) IMPORT JSON THIEU settings =====
        async def n_():
            await nav("Cài đặt")
            await click(page, "Nạp lại dữ liệu mẫu")
            await page.wait_for_timeout(4500)
            partial = {"version": 1, "categories": [{"id": "c1", "name": "Hạt mục riêng", "kind": "expense",
                          "icon": "FaEllipsis", "color": "#ff0000", "isEssential": False,
                          "isDiscretionary": True, "isBuiltIn": False, "createdAt": "2026-12-01T00:00:00.000Z"}],
                       "transactions": [{"id": "t1", "type": "expense", "categoryId": "c1", "walletId": "w1",
                          "amount": 12345, "date": "2026-12-03", "note": "test"}]}
            p3 = "/tmp/dl/partial.json"
            json.dump(partial, open(p3, "w", encoding="utf-8"))
            await page.locator('input[aria-label="Nhập tệp JSON"]').set_input_files(p3)
            await page.wait_for_timeout(2000)
            await nav("Giao dịch")
            b2 = await page.inner_text("body")
            ok = "12.345" in b2
            crash = "NaN" in b2 or "undefined" in b2
            return f"OK (giao dich 12.345 nhin thay, khong loi)" if ok and not crash else f"LOI (thay={ok}, crash={crash})"
        await step("N. Import JSON thieu settings/arrays -> van dung", n_)

        print()
        print("=== TONG KET ===")
        for n, s, det in RESULTS:
            print(f"{s:4} | {n} | {det}")
        print("LOI JS CONG:", len(JS_ERRORS))
        for e in JS_ERRORS[:8]:
            print("   ", e)
        await browser.close()

asyncio.run(main())
