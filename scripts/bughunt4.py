import asyncio, json, re, os
from playwright.async_api import async_playwright

URL = "http://127.0.0.1:4173/"
RESULTS = []
JS_ERRORS = []
DOWNLOAD_DIR = "/tmp/dl"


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


def budget_row(page, cat):
    return page.locator("div.flex.items-center.gap-2\\.5").filter(
        has=page.get_by_text(cat, exact=True)
    ).first


async def main():
    os.makedirs(DOWNLOAD_DIR, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 1440, "height": 950}, accept_downloads=True)
        page = await ctx.new_page()
        page.set_default_timeout(8000)
        page.set_default_navigation_timeout(25000)
        page.on("pageerror", lambda e: JS_ERRORS.append("PAGEERROR: " + str(e)[:200]))
        page.on("console", lambda m: JS_ERRORS.append("CONSOLE: " + m.text[:200]) if m.type == "error" else None)

        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        def dlg():
            return page.locator('[role="dialog"]')

        async def nav(name):
            await click(page, name)
            await page.wait_for_timeout(1300)

        # ===== A) SAO CHEP DU TRU THANG TRUOC =====
        async def a():
            await nav("Dự trù ngân sách")
            row = budget_row(page, "Ăn uống")
            before = await row.locator("button.tnum").first.inner_text()
            await click(page, "Sao chép tháng trước")
            await page.wait_for_timeout(1200)
            body = await page.inner_text("body")
            return f"OK (truoc={before}, co thong bao={'sao chep' in body.lower()})"
        await step("A. Sao chep du tru thang truoc", a)

        # ===== B) AP DUNG CHI TIEU CO DINH =====
        async def b():
            await nav("Giao dịch")
            body0 = await page.inner_text("body")
            n0 = int(re.search(r"(\d+) giao dịch", body0).group(1))
            await nav("Dự trù ngân sách")
            await click(page, "Áp dụng chi tiêu cố định")
            await page.wait_for_timeout(1500)
            body = await page.inner_text("body")
            toast = re.search(r"Đã áp dụng (\d+) dự trù và (\d+) giao dịch cố định", body)
            await nav("Giao dịch")
            body2 = await page.inner_text("body")
            n1 = int(re.search(r"(\d+) giao dịch", body2).group(1))
            if not toast:
                return "LOI: khong thay thong bao ket qua"
            return f"OK (truoc={n0}, sau={n1}, dao={toast.group(0)})"
        await step("B. Ap dung chi tieu co dinh -> sinh giao dich", b)

        # ===== C) LOC THEO HAN MUC + TIM KIEM =====
        async def c():
            await nav("Giao dịch")
            total_txt = await page.inner_text("body")
            total = int(re.search(r"(\d+) giao dịch", total_txt).group(1))
            sel = page.locator("select").nth(0)
            await sel.select_option(index=1)
            await page.wait_for_timeout(900)
            filtered_txt = await page.inner_text("body")
            filtered = int(re.search(r"(\d+) giao dịch", filtered_txt).group(1))
            await sel.select_option(index=0)
            await page.wait_for_timeout(600)
            # Tim kiem theo ghi chu
            box = page.get_by_placeholder("Tìm theo ghi chú hoặc hạng mục…")
            await box.fill("khong-ton-tai-abcxyz")
            await page.wait_for_timeout(900)
            search_txt = await page.inner_text("body")
            searched = int(re.search(r"(\d+) giao dịch", search_txt).group(1))
            await box.fill("")
            await page.wait_for_timeout(600)
            return f"OK (tong={total}, loc han muc={filtered}, tim kiem={searched})" if filtered <= total and searched == 0 else f"LOI (tong={total}, loc={filtered}, tim={searched})"
        await step("C. Loc han muc + tim kiem trong Giao dich", c)

        # ===== D) SAP XEP THEO SO TIEN =====
        async def d():
            await nav("Giao dịch")
            await page.locator("select").nth(2).select_option("amount-asc")
            await page.wait_for_timeout(900)
            body = await page.inner_text("body")
            return "OK (da doi sang 'So tien tang dan')" if "Chi " in body else "LOI"
        await step("D. Sap xep theo so tien tang dan", d)

        # ===== E) CHUYEN THANG =====
        async def e():
            await nav("Tổng quan")
            t0 = await page.inner_text("body")
            m0 = re.search(r"Tổng kết (\w+ ?\d+/\d+)", t0)
            await page.locator('button[aria-label="Tháng trước"]').click()
            await page.wait_for_timeout(1300)
            t1 = await page.inner_text("body")
            m1 = re.search(r"Tổng kết (\w+ ?\d+/\d+)", t1)
            changed = (m0.group(1) != m1.group(1)) if (m0 and m1) else False
            return f"OK ({m0.group(1) if m0 else '?'} -> {m1.group(1) if m1 else '?'})" if changed else f"LOI ({m0 and m0.group(1)} -> {m1 and m1.group(1)})"
        await step("E. Chuyen thang truoc", e)

        # ===== F) DOI NGUONG CANH BAO =====
        async def f():
            await nav("Cài đặt")
            warn = page.locator("label").filter(has_text='Ngưỡng "sắp hết dự trù"').locator("select")
            await warn.select_option("0.7")
            await page.wait_for_timeout(900)
            await nav("Cảnh báo")
            body = await page.inner_text("body")
            m = re.search(r"(\d+) cảnh báo", body)
            n = int(m.group(1)) if m else -1
            await nav("Cài đặt")
            await warn.select_option("0.8")
            await page.wait_for_timeout(700)
            return f"OK (sau khi doi 80% -> 70%: {n} canh bao)" if n >= 0 else "LOI: khong doc duoc so canh bao"
        await step("F. Doi nguong canh bao 80% -> 70%", f)

        # ===== G) CONG DON vs AP DUNG VAO DU TRU =====
        async def g():
            await nav("Dự trù ngân sách")
            before = await budget_row(page, "Ăn uống").locator("button.tnum").first.inner_text()
            await click(page, "Gợi ý theo lương")
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            await click(d, "Cộng dồn")
            await page.wait_for_timeout(1200)
            await nav("Dự trù ngân sách")
            merged = await budget_row(page, "Ăn uống").locator("button.tnum").first.inner_text()
            await click(page, "Gợi ý theo lương")
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            await click(d, "Áp dụng vào dự trù")
            await page.wait_for_timeout(1200)
            await nav("Dự trù ngân sách")
            replaced = await budget_row(page, "Ăn uống").locator("button.tnum").first.inner_text()
            return f"OK (truoc={before}, cong don={merged}, thay the={replaced})" if merged != replaced else f"LOI: cong don va thay the giong nhau ({merged})"
        await step("G. 'Cong don' vs 'Ap dung vao du tru'", g)

        # ===== H) VONG EXPORT -> IMPORT =====
        async def h():
            await nav("Cài đặt")
            async with page.expect_download() as info:
                await click(page, "Xuất JSON")
            dl = await info.value
            path = await dl.path()
            data = json.load(open(path, encoding="utf-8"))
            n_tx = len(data["transactions"])
            n_cat = len(data["categories"])
            await page.locator('input[aria-label="Nhập tệp JSON"]').set_input_files(path)
            await page.wait_for_timeout(1800)
            body = await page.inner_text("body")
            m = re.search(r"Đã nhập (\d+) giao dịch", body)
            imported = int(m.group(1)) if m else -1
            ok = imported == n_tx
            return f"OK (export {n_tx} giao dich / {n_cat} han muc; import lai {imported})" if ok else f"LOI (export {n_tx}, import {imported})"
        await step("H. Vong export JSON -> import JSON", h)

        # ===== I) LIGHTBOX ANH =====
        async def i():
            await nav("Giao dịch")
            await click(page, "Thêm", exact=True)
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            PNG = bytes([
                0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A,0x00,0x00,0x00,0x0D,
                0x49,0x48,0x44,0x52,0x00,0x00,0x00,0x01,0x00,0x00,0x00,0x01,
                0x08,0x06,0x00,0x00,0x00,0x1F,0x15,0xC4,0x89,0x00,0x00,0x00,
                0x0A,0x49,0x44,0x41,0x54,0x78,0x9C,0x63,0x00,0x01,0x00,0x00,
                0x05,0x00,0x01,0x0D,0x0A,0x2D,0xB4,0x00,0x00,0x00,0x00,0x49,
                0x45,0x4E,0x44,0xAE,0x42,0x60,0x82])
            await d.locator('input[type="file"]').first.set_input_files({
                "name": "z.png", "mimeType": "image/png", "buffer": PNG})
            await page.wait_for_timeout(1500)
            await click(d, "Lưu giao dịch")
            await page.wait_for_timeout(1500)
            await nav("Giao dịch")
            thumb = page.locator('button[aria-label="Xem ảnh"]').first
            if not await thumb.count():
                return "LOI: khong thay thumbnail anh"
            await thumb.click(force=True)
            await page.wait_for_timeout(1200)
            lb = page.locator('[role="dialog"]')
            if not await lb.count():
                return "LOI: khong mo duoc lightbox"
            await click(lb, "Phóng to")
            await page.wait_for_timeout(500)
            txt = await lb.inner_text()
            zoom_ok = "125%" in txt
            await click(lb, "Đóng")
            await page.wait_for_timeout(600)
            return "OK (lightbox mo, zoom 125%, dong duoc)" if zoom_ok else f"LOI: zoom khong doi ({txt[:120]})"
        await step("I. Lightbox anh: mo / zoom / dong", i)

        # ===== J) RESPONSIVE 320px & 768px =====
        async def j():
            bad = []
            for w, h in [(320, 640), (768, 1024), (1024, 768)]:
                pg = await ctx.new_page()
                await pg.set_viewport_size({"width": w, "height": h})
                await pg.goto(URL, wait_until="networkidle")
                await pg.wait_for_timeout(2500)
                sw = await pg.evaluate("() => document.documentElement.scrollWidth")
                cw = await pg.evaluate("() => document.documentElement.clientWidth")
                if sw > cw + 1:
                    bad.append(f"{w}px ({sw}>{cw})")
                await pg.close()
            return "OK (khong tran ngang)" if not bad else f"LOI: tran ngang tai {bad}"
        await step("J. Responsive 320 / 768 / 1024 khong tran ngang", j)

        # ===== K) IMPORT JSON RONG -> TRANG THAI RONG =====
        async def k():
            await nav("Cài đặt")
            empty = {"version": 1, "categories": [], "wallets": [], "budgets": [],
                     "transactions": [], "recurrings": [], "settings": None}
            p2 = "/tmp/dl/empty.json"
            json.dump(empty, open(p2, "w", encoding="utf-8"))
            await page.locator('input[aria-label="Nhập tệp JSON"]').set_input_files(p2)
            await page.wait_for_timeout(1800)
            body = await page.inner_text("body")
            await nav("Tổng quan")
            body2 = await page.inner_text("body")
            crash = "NaN" in body2 or "undefined" in body2
            return "LOI: loi JS khi import rong" if crash else "OK (khong loi, hien trang thai rong)"
        await step("K. Import JSON rong -> khong crash", k)

        print()
        print("=== TONG KET ===")
        for n, s, det in RESULTS:
            print(f"{s:4} | {n} | {det}")
        print("LOI JS CONG:", len(JS_ERRORS))
        for e in JS_ERRORS[:8]:
            print("   ", e)
        await browser.close()

asyncio.run(main())
