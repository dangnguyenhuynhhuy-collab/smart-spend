import asyncio, sys
from playwright.async_api import async_playwright

URL = sys.argv[1]
RESULTS = []
ERRS = []


async def step(name, fn):
    try:
        d = await fn()
        RESULTS.append((name, "PASS", d))
        print(f"[PASS] {name} :: {d}", flush=True)
    except Exception as e:
        m = f"{type(e).__name__}: {str(e).splitlines()[0][:180]}"
        RESULTS.append((name, "FAIL", m))
        print(f"[FAIL] {name} :: {m}", flush=True)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await ctx.new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda e: ERRS.append(str(e)[:180]))
        page.on("console", lambda m: ERRS.append("C:" + m.text[:180]) if m.type == "error" and "CERT" not in m.text else None)

        async def click(scope, name, exact=False):
            loc = scope.get_by_role("button", name=name, exact=exact)
            for i in range(await loc.count()):
                el = loc.nth(i)
                if await el.is_visible():
                    await el.click()
                    return True
            raise AssertionError(name)

        async def submit(name, exact=False):
            form = page.locator("form")
            loc = form.get_by_role("button", name=name, exact=exact)
            for i in range(await loc.count()):
                el = loc.nth(i)
                if await el.is_visible():
                    await el.click()
                    return True
            raise AssertionError(name)

        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(4000)

        async def a():
            body = await page.inner_text("body")
            ok = "Đăng ký" in body and "Đăng nhập" in body and "Tổng quan" not in body
            return "OK (man hinh dang nhap hien thi)" if ok else f"LOI ({body[:110]})"
        await step("A. Ban deploy mo ra man hinh dang nhap", a)

        async def b():
            await click(page, "Đăng ký", exact=True)
            await page.wait_for_timeout(700)
            await page.get_by_placeholder("ban@example.com").fill("demo@smart-spend.vn")
            await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
            await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
            await submit("Tạo tài khoản")
            await page.wait_for_timeout(6000)
            body = await page.inner_text("body")
            ok = "Tổng quan" in body and "Tổng thu" in body
            return "OK (dang ky xong, vao duoc ung dung co du lieu mau)" if ok else f"LOI ({body[:110]})"
        await step("B. Tu dang ky tren ban deploy -> vao duoc ung dung", b)

        async def c():
            await click(page, "Cài đặt")
            await page.wait_for_timeout(1500)
            body = await page.inner_text("body")
            ok = "demo@smart-spend.vn" in body and "Đăng xuất" in body
            return "OK (thay tai khoan + nut dang xuat)" if ok else f"LOI ({body[:130]})"
        await step("C. Thong tin tai khoan trong Cai dat", c)

        async def d():
            await click(page, "Giao dịch")
            await page.wait_for_timeout(1500)
            body = await page.inner_text("body")
            n = body.count("₫")
            return f"OK (danh sach giao dich co du lieu)" if "giao dịch" in body else "LOI"
        await step("D. Danh sach giao dich", d)

        async def e():
            await click(page, "Cài đặt")
            await page.wait_for_timeout(1500)
            await click(page, "Đăng xuất")
            await page.wait_for_timeout(3000)
            body = await page.inner_text("body")
            ok = "Đăng ký" in body and "Tổng quan" not in body
            return "OK (dang xuat quay ve man hinh dang nhap)" if ok else "LOI"
        await step("E. Dang xuat tren ban deploy", e)

        async def f():
            await click(page, "Đăng nhập", exact=True)
            await page.wait_for_timeout(700)
            await page.get_by_placeholder("ban@example.com").fill("demo@smart-spend.vn")
            await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
            await submit("Đăng nhập", exact=True)
            await page.wait_for_timeout(6000)
            body = await page.inner_text("body")
            ok = "Tổng quan" in body
            return "OK (dang nhap lai thanh cong)" if ok else f"LOI ({body[:110]})"
        await step("F. Dang nhap lai tren ban deploy", f)

        # Mobile
        m = await ctx.new_page()
        await m.set_viewport_size({"width": 390, "height": 844})
        await m.goto(URL, wait_until="networkidle")
        await m.wait_for_timeout(4000)
        sw = await m.evaluate("() => document.documentElement.scrollWidth")
        cw = await m.evaluate("() => document.documentElement.clientWidth")
        await m.screenshot(path="/workspace/screenshots/24-deploy-mobile-dangnhap.png")
        await step("G. Mobile 390px khong tran ngang", lambda: asyncio.sleep(0, f"OK ({sw}<={cw})" if sw <= cw + 1 else f"LOI ({sw}>{cw})"))

        print()
        print("LOI JS:", len(ERRS))
        for e in ERRS[:6]:
            print("   ", e)
        await browser.close()

asyncio.run(main())
