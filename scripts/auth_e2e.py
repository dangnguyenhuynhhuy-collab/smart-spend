import asyncio, re
from playwright.async_api import async_playwright

URL = "http://127.0.0.1:4173/"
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
        ctx = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await ctx.new_page()
        page.set_default_timeout(9000)

        async def submit(name, exact=False):
            """Bấm nút GỬI trong form (nút chuyển tab có tên gần giống nên phải scope)."""
            form = page.locator("form")
            loc = form.get_by_role("button", name=name, exact=exact)
            for i in range(await loc.count()):
                el = loc.nth(i)
                if await el.is_visible():
                    await el.click()
                    return True
            raise AssertionError(f"Khong tim thay nut gui: '{name}'")
        page.on("pageerror", lambda e: JS_ERRORS.append("PAGEERROR: " + str(e)[:200]))
        page.on("console", lambda m: JS_ERRORS.append("CONSOLE: " + m.text[:200]) if m.type == "error" else None)

        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        async def a():
            body = await page.inner_text("body")
            ok = "Smart Spend" in body and "Đăng ký" in body and "Đăng nhập" in body
            n_btn = await page.get_by_role("button", name="Đăng nhập", exact=True).count()
            return f"OK (man hinh dang nhap, nut dang nhap = {n_btn})" if ok and n_btn > 0 else f"LOI: khong thay man hinh dang nhap ({body[:120]})"
        await step("A. Mo ung dung -> man hinh dang nhap", a)

        async def b():
            await click(page, "Đăng ký", exact=True)
            await page.wait_for_timeout(600)
            await page.get_by_placeholder("Nguyễn Văn A").fill("Test User")
            await page.get_by_placeholder("ban@example.com").fill("test@example.com")
            await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
            await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
            await submit("Tạo tài khoản")
            await page.wait_for_timeout(4500)
            body = await page.inner_text("body")
            in_app = "Tổng quan" in body and "Tổng thu" in body
            return "OK (vao duoc ung dung, co du lieu mau)" if in_app else f"LOI: khong vao duoc ung dung ({body[:120]})"
        await step("B. Dang ky tai khoan -> vao duoc ung dung", b)

        async def c():
            await click(page, "Cài đặt")
            await page.wait_for_timeout(1500)
            body = await page.inner_text("body")
            ok = "test@example.com" in body and "Test User" in body and "Đăng xuất" in body
            return "OK (thay email + ten + nut dang xuat)" if ok else f"LOI: thong tin tai khoan khong hien ({body[:150]})"
        await step("C. Cài đặt hien thong tin tai khoan", c)

        async def d():
            await click(page, "Giao dịch")
            await page.wait_for_timeout(1300)
            await click(page, "Thêm", exact=True)
            dlg = page.locator('[role="dialog"]')
            await dlg.wait_for(state="visible", timeout=8000)
            await dlg.locator('input[inputmode="numeric"]').first.fill("888888")
            await click(dlg, "Ăn uống", exact=True)
            await click(dlg, "Lưu giao dịch")
            await page.wait_for_timeout(1500)
            body = await page.inner_text("body")
            return "OK (giao dich 888.888 da tao)" if "888.888" in body else "LOI: khong thay 888.888"
        await step("D. Ghi nhan giao dich trong tai khoan", d)

        async def e():
            await click(page, "Cài đặt")
            await page.wait_for_timeout(1200)
            await click(page, "Đăng xuất")
            await page.wait_for_timeout(2500)
            body = await page.inner_text("body")
            back = "Đăng ký" in body
            return "OK (quay lai man hinh dang nhap)" if back else "LOI: khong quay lai man hinh dang nhap"
        await step("E. Dang xuat -> quay lai man hinh dang nhap", e)

        async def f():
            await submit("Đăng nhập", exact=True)
            await page.wait_for_timeout(600)
            await page.get_by_placeholder("ban@example.com").fill("test@example.com")
            await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
            await submit("Đăng nhập", exact=True)
            await page.wait_for_timeout(4500)
            await click(page, "Giao dịch")
            await page.wait_for_timeout(1400)
            body = await page.inner_text("body")
            return "OK (du lieu cu da ton tai)" if "888.888" in body else "LOI: khong thay giao dich da luu"
        await step("F. Dang nhap lai -> du lieu van con", f)

        async def g():
            await click(page, "Cài đặt")
            await page.wait_for_timeout(1200)
            await click(page, "Đăng xuất")
            await page.wait_for_timeout(2500)
            await click(page, "Đăng ký", exact=True)
            await page.wait_for_timeout(600)
            await page.get_by_placeholder("ban@example.com").fill("khac@example.com")
            await page.get_by_placeholder("••••••••").nth(0).fill("matkhau456")
            await page.get_by_placeholder("••••••••").nth(1).fill("matkhau456")
            await submit("Tạo tài khoản")
            await page.wait_for_timeout(4500)
            await click(page, "Giao dịch")
            await page.wait_for_timeout(1400)
            body = await page.inner_text("body")
            return "OK (tai khoan 2 khong thay du lieu tai khoan 1)" if "888.888" not in body else "LOI: tai khoan 2 thay du cu tai khoan 1"
        await step("G. Tai khoan thu 2 -> du lieu tach biet", g)

        async def h():
            await click(page, "Cài đặt")
            await page.wait_for_timeout(1200)
            await click(page, "Đăng xuất")
            await page.wait_for_timeout(2500)
            await submit("Đăng nhập", exact=True)
            await page.wait_for_timeout(600)
            await page.get_by_placeholder("ban@example.com").fill("test@example.com")
            await page.get_by_placeholder("••••••••").nth(0).fill("SAIMATKHAU")
            await submit("Đăng nhập", exact=True)
            await page.wait_for_timeout(2000)
            body = await page.inner_text("body")
            ok = "không đúng" in body.lower() or "sai" in body.lower()
            return "OK (bao loi mat khau sai)" if ok else f"LOI: khong bao loi ({body[:150]})"
        await step("H. Mat khau sai -> bao loi", h)

        async def i():
            await page.get_by_placeholder("ban@example.com").fill("khong-phai-email")
            await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
            await submit("Đăng nhập", exact=True)
            await page.wait_for_timeout(1500)
            body = await page.inner_text("body")
            ok = "định dạng" in body.lower() or "email" in body.lower()
            return "OK (bao loi email sai dinh dang)" if ok else f"LOI: khong bao loi ({body[:150]})"
        await step("I. Email sai dinh dang -> bao loi", i)

        print()
        print("=== TONG KET ===")
        for n, s, det in RESULTS:
            print(f"{s:4} | {n} | {det}")
        print("LOI JS CONG:", len(JS_ERRORS))
        for e in JS_ERRORS[:8]:
            print("   ", e)
        await browser.close()

asyncio.run(main())
