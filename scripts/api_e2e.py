import asyncio, json, time, urllib.request, urllib.error
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8787"
API = BASE + "/api/finance-state"


def api_get(token):
    req = urllib.request.Request(API)
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req) as r:
            t = r.read().decode()
            return json.loads(t) if t and t != "null" else None
    except urllib.error.HTTPError as e:
        return {"__error__": e.code}


async def click(scope, name, exact=False):
    loc = scope.get_by_role("button", name=name, exact=exact)
    for i in range(await loc.count()):
        el = loc.nth(i)
        if await el.is_visible():
            await el.click()
            return True
    raise AssertionError(f"Khong tim thay nut: '{name}'")


async def main():
    stamp = str(int(time.time() * 1000))
    email = f"e2e_{stamp}@test.com"
    pw = "matkhau123"

    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await ctx.new_page()
        page.set_default_timeout(12000)
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))

        async def submit(name, exact=False):
            form = page.locator("form")
            loc = form.get_by_role("button", name=name, exact=exact)
            for i in range(await loc.count()):
                el = loc.nth(i)
                if await el.is_visible():
                    await el.click()
                    return True
            raise AssertionError(f"Khong tim thay nut gui: '{name}'")

        await page.goto(BASE, wait_until="networkidle")
        await page.wait_for_timeout(4000)

        # A) Man hinh dang nhap
        body = await page.inner_text("body")
        print("A) Man hinh dang nhap:", "PASS" if "Đăng ký" in body else "FAIL")

        # B) Dang ky tai khoan
        await click(page, "Đăng ký", exact=True)
        await page.wait_for_timeout(600)
        await page.get_by_placeholder("ban@example.com").fill(email)
        await page.get_by_placeholder("••••••••").nth(0).fill(pw)
        await page.get_by_placeholder("••••••••").nth(1).fill(pw)
        await submit("Tạo tài khoản")
        await page.wait_for_timeout(5000)
        body = await page.inner_text("body")
        in_app = "Tổng quan" in body and "Tổng thu" in body
        print("B) Dang ky -> vao duoc ung dung:", "PASS" if in_app else f"FAIL ({body[:100]})")

        token = await page.evaluate("() => localStorage.getItem('smart-spend:token:v1') || ''")
        print("   Token nhan duoc:", "PASS" if token else "FAIL")

        st = api_get(token)
        tx = st.get("state", {}).get("transactions", []) if isinstance(st, dict) else []
        print("C) Server co du lieu mau:", len(tx), "giao dich")

        # D) Them giao dich
        dlg = page.locator('[role="dialog"]')
        await click(page, "Thêm giao dịch")
        await dlg.wait_for(state="visible", timeout=10000)
        await dlg.locator("input[inputmode='numeric']").first.fill("777000")
        await click(dlg, "Ăn uống", exact=True)
        await click(dlg, "Lưu giao dịch")
        await page.wait_for_timeout(2500)

        st2 = api_get(token)
        tx2 = st2.get("state", {}).get("transactions", []) if isinstance(st2, dict) else []
        has = any(t.get("amount") == 777000 for t in tx2)
        print("D) Server sau khi them:", len(tx2), "giao dich | co 777000:", has)

        # E) Reload -> du lieu van con
        await page.reload(wait_until="networkidle")
        await page.wait_for_timeout(5000)
        st3 = api_get(token)
        tx3 = st3.get("state", {}).get("transactions", []) if isinstance(st3, dict) else []
        still = any(t.get("amount") == 777000 for t in tx3)
        print("E) Server sau reload:", len(tx3), "giao dich | van con 777000:", still)

        body = await page.inner_text("body")
        still_login = "Đăng ký" in body and "Tổng quan" not in body
        print("F) Phien dang nhap giu sau reload:", "FAIL (bi dang xuat)" if still_login else "PASS")

        ls = await page.evaluate("() => localStorage.getItem('smart-spend:v1')")
        print("G) localStorage co du lieu tai chinh khong:", "khong ( dung server )" if not ls else "CO")

        # H) Man hinh Giao dich
        await click(page, "Giao dịch")
        await page.wait_for_timeout(1400)
        body = await page.inner_text("body")
        print("H) Man hinh Giao dich chua '777.000':", "PASS" if "777.000" in body else "FAIL")

        # I) Dashboard
        await click(page, "Tổng quan")
        await page.wait_for_timeout(1400)
        dash = await page.inner_text("body")
        print("I) Dashboard van hien thi du lieu:", "PASS" if ("Tổng kết" in dash or "Còn lại" in dash) else "FAIL")
        await page.screenshot(path="/workspace/screenshots/10-api-mode.png")

        # J) Tai khoan moi tren cung trinh -> du lieu rieng
        await click(page, "Cài đặt")
        await page.wait_for_timeout(1200)
        await click(page, "Đăng xuất")
        await page.wait_for_timeout(2500)
        await click(page, "Đăng ký", exact=True)
        await page.wait_for_timeout(600)
        await page.get_by_placeholder("ban@example.com").fill(f"e2e2_{stamp}@test.com")
        await page.get_by_placeholder("••••••••").nth(0).fill(pw)
        await page.get_by_placeholder("••••••••").nth(1).fill(pw)
        await submit("Tạo tài khoản")
        await page.wait_for_timeout(5000)
        await click(page, "Giao dịch")
        await page.wait_for_timeout(1400)
        body = await page.inner_text("body")
        print("J) Tai khoan 2 khong thay du lieu tai khoan 1:", "FAIL" if "777.000" in body else "PASS")

        await browser.close()
        print("ERRORS:", errs[:5] if errs else "none")


asyncio.run(main())
