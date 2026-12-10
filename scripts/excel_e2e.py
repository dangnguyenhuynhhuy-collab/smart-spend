"""Kiem thuer xuat Excel (.xlsx) + PWA tren trinh duyet that.

Excel: bam nut "Tai file .xlsx" o Cai dat, nhan file tai ve, doc bang openpyxl
       de chung minh file .xlsx that su dung duoc (khong phai file rong).
PWA   : manifest hop le, service worker dang ky, cac file icon tra ve dung.
"""

import asyncio, json, os, sys, time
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
        ctx = await browser.new_context(viewport={"width": 1440, "height": 950}, accept_downloads=True)
        page = await ctx.new_page()
        page.set_default_timeout(9000)
        page.on("pageerror", lambda e: JS_ERRORS.append("PAGEERROR: " + str(e)[:200]))
        page.on("console", lambda m: JS_ERRORS.append("CONSOLE: " + m.text[:200]) if m.type == "error" else None)

        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        async def a():
            await click(page, "Đăng ký", exact=True)
            await page.wait_for_timeout(600)
            await page.get_by_placeholder("Nguyễn Văn A").fill("Excel User")
            await page.get_by_placeholder("ban@example.com").fill(f"excel_{int(time.time() * 1000)}@test.com")
            await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
            await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
            await page.locator("form").get_by_role("button", name="Tạo tài khoản").click()
            await page.wait_for_timeout(4500)
            body = await page.inner_text("body")
            return "OK (vao duoc ung dung)" if "Tổng quan" in body else f"LOI: {body[:120]}"
        await step("A. Dang ky tai khoan", a)

        async def b():
            await click(page, "Cài đặt")
            await page.wait_for_timeout(1500)
            body = await page.inner_text("body")
            ok = "Tải file .xlsx" in body and "Theo tháng" in body and "Theo năm" in body
            if not ok:
                raise AssertionError(f"khong thay UI xuat Excel: {body[:200]}")
            return "OK (co nut Tai file .xlsx + bo chon ky)"
        await step("B. Cai dat co UI xuat Excel", b)

        async def c():
            async with page.expect_download() as info:
                await click(page, "Tải file .xlsx")
            dl = await info.value
            path = "/tmp/smart-spend-e2e.xlsx"
            await dl.save_as(path)
            size = os.path.getsize(path)
            if size < 2000:
                raise AssertionError(f"file xlsx qua nho: {size} byte")
            return f"OK (file {size} byte)"
        await step("C. Bam nut -> tai duoc file .xlsx", c)

        async def d():
            import openpyxl
            wb = openpyxl.load_workbook("/tmp/smart-spend-e2e.xlsx")
            names = wb.sheetnames
            if names != ["Tổng quan", "Giao dịch", "Dự trù", "Tổng hợp"]:
                raise AssertionError(f"sheet khong dung: {names}")
            ws = wb["Giao dịch"]
            n_tx = ws.max_row - 1
            if n_tx < 10:
                raise AssertionError(f"so giao dich qua it: {n_tx}")
            # Cot so tien phai la so thuc, khong phai chuoi
            cell = wb["Giao dịch"].cell(row=2, column=6).value
            if not isinstance(cell, (int, float)):
                raise AssertionError(f"o so tien khong phai so: {cell!r}")
            ov = wb["Tổng quan"]
            return f"OK (4 sheet, {n_tx} giao dich, so tien la so thuc)"
        await step("D. File .xlsx doc duoc dung chuan Excel", d)

        async def e():
            await page.locator('select[aria-label="Loại kỳ xuất Excel"]').select_option("year")
            await page.wait_for_timeout(500)
            async with page.expect_download() as info:
                await click(page, "Tải file .xlsx")
            dl = await info.value
            path = "/tmp/smart-spend-e2e-nam.xlsx"
            await dl.save_as(path)
            import openpyxl
            wb = openpyxl.load_workbook(path)
            n_tx = wb["Giao dịch"].max_row - 1
            if n_tx < 100:
                raise AssertionError(f"xuat theo nam phai nhieu hon thang: {n_tx}")
            body = await page.inner_text("body")
            if ".xlsx" not in body:
                raise AssertionError("khong co thong bao da xuat")
            return f"OK (xuat theo nam: {n_tx} giao dich)"
        await step("E. Xuat theo nam -> duoc nhieu hon", e)

        async def f():
            res = await page.request.get(URL.rstrip("/") + "/manifest.webmanifest")
            if res.status != 200:
                raise AssertionError(f"manifest tra ve {res.status}")
            data = await res.json()
            for key in ("name", "short_name", "start_url", "display", "icons"):
                if key not in data:
                    raise AssertionError(f"manifest thieu truong {key}")
            if data["display"] != "standalone":
                raise AssertionError("display phai la standalone")
            icons = data["icons"]
            if not any(i.get("sizes") == "512x512" for i in icons):
                raise AssertionError("manifest thieu icon 512x512")
            for icon in icons:
                # Duong dan tuong doi ("./icon-192.png") phai noi vao duong dan goc
                src = icon["src"]
                if src.startswith("./"):
                    src = URL.rstrip("/") + "/" + src[2:]
                elif not src.startswith("http"):
                    src = URL.rstrip("/") + "/" + src.lstrip("/")
                r = await page.request.get(src)
                if r.status != 200:
                    raise AssertionError(f"icon {icon['src']} tra ve {r.status}")
            return f"OK (manifest hop le, {len(icons)} icon)"
        await step("F. Manifest PWA hop le + icon tai duoc", f)

        async def g():
            r = await page.request.get(URL.rstrip("/") + "/sw.js")
            if r.status != 200:
                raise AssertionError(f"sw.js tra ve {r.status}")
            body = await r.text()
            if "addEventListener" not in body:
                raise AssertionError("sw.js khong phai service worker")
            return "OK (sw.js tra ve dung dinh dang)"
        await step("G. Service worker phuc vu duoc", g)

        async def h():
            await page.wait_for_timeout(2500)
            state = await page.evaluate(
                """async () => {
              if (!('serviceWorker' in navigator)) return 'khong ho tro'
              const regs = await navigator.serviceWorker.getRegistrations()
              return regs.length
            }"""
            )
            if state == 0:
                raise AssertionError("service worker chua duoc dang ky")
            return f"OK ({state} service worker da dang ky)"
        await step("H. Service worker da dang ky trong trinh duyet", h)

        print()
        print("=== TONG KET ===")
        for n, s_, det in RESULTS:
            print(f"{s_:4} | {n} | {det}")
        print("LOI JS CONG:", len(JS_ERRORS))
        for e in JS_ERRORS[:8]:
            print("   ", e)
        await browser.close()


asyncio.run(main())
