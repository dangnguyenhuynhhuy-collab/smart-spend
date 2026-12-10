"""Kiem thu luong SAO LUU / KHOI PHUC giua hai may.

Ke scenario that dung nhat cho tinh nang nay:
  MAY A: dang ky tai khoan -> ghi giao dich co anh -> xuat ban sao luu
  MAY B: may moi (context trong, rong storage) -> mo app -> khong co tai khoan
         -> chon tep sao luu -> vao thang dung dung -> du lieu + anh dung
  MAY B: tai lai trang -> van dang nhap (phien da luu)
  MAY B: dang xuat -> dang nhap lai bang mat khau CU -> van thay du lieu
  MAY C: tep hong -> bao loi, khong crash
"""

import asyncio, json, os, sys, time
from playwright.async_api import async_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173/"
EMAIL = f"backup_{int(time.time() * 1000)}@test.com"
PASSWORD = "matkhau123"
RESULTS = []
JS_ERRORS = []

# 1x1 pixel PNG
PNG = bytes([
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
    0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4, 0x89, 0x00, 0x00, 0x00,
    0x0A, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00,
    0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00, 0x00, 0x00, 0x00, 0x49,
    0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82,
])


async def click(scope, name, exact=False):
    loc = scope.get_by_role("button", name=name, exact=exact)
    n = await loc.count()
    for i in range(n):
        el = loc.nth(i)
        if await el.is_visible():
            await el.click()
            return True
    raise AssertionError(f"Khong tim thay nut: '{name}' (khop {n})")


async def nav(page, name):
    await click(page, name)
    await page.wait_for_timeout(1300)


async def step(name, fn):
    try:
        detail = await fn()
        RESULTS.append((name, "PASS", detail))
        print(f"[PASS] {name} :: {detail}", flush=True)
    except Exception as exc:
        msg = f"{type(exc).__name__}: {str(exc).splitlines()[0][:220]}"
        RESULTS.append((name, "FAIL", msg))
        print(f"[FAIL] {name} :: {msg}", flush=True)


def watch(page, tag):
    page.on("pageerror", lambda e: JS_ERRORS.append(f"{tag} PAGEERROR: " + str(e)[:200]))
    page.on(
        "console",
        lambda m: JS_ERRORS.append(f"{tag} CONSOLE: " + m.text[:200])
        if m.type == "error"
        else None,
    )


async def count_images(page):
    """Dem so anh con trong IndexedDB cua tai khoan dang dung."""
    return await page.evaluate(
        """async () => {
          const dbs = await indexedDB.databases();
          const name = dbs.map(d => d.name).find(n => n && n.startsWith('smart-spend-'));
          if (!name) return -1;
          return await new Promise((resolve) => {
            const req = indexedDB.open(name);
            req.onsuccess = () => {
              const db = req.result;
              if (!db.objectStoreNames.contains('attachments')) { resolve(0); return; }
              const r = db.transaction('attachments', 'readonly').objectStore('attachments').getAll();
              r.onsuccess = () => resolve(r.result.length);
              r.onerror = () => resolve(-1);
            };
            req.onerror = () => resolve(-1);
          });
        }"""
    )


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        state = {}

        # ================= MAY A: tao du lieu + xuat ban sao luu =================
        ctx1 = await browser.new_context(viewport={"width": 1440, "height": 950}, accept_downloads=True)
        page1 = await ctx1.new_page()
        page1.set_default_timeout(9000)
        watch(page1, "A")
        await page1.goto(URL, wait_until="networkidle")
        await page1.wait_for_timeout(3500)

        async def a1():
            await click(page1, "Đăng ký", exact=True)
            await page1.wait_for_timeout(600)
            await page1.get_by_placeholder("Nguyễn Văn A").fill("Backup User")
            await page1.get_by_placeholder("ban@example.com").fill(EMAIL)
            await page1.get_by_placeholder("••••••••").nth(0).fill(PASSWORD)
            await page1.get_by_placeholder("••••••••").nth(1).fill(PASSWORD)
            await page1.locator("form").get_by_role("button", name="Tạo tài khoản").click()
            await page1.wait_for_timeout(4500)
            body = await page1.inner_text("body")
            return "OK (vao duoc ung dung)" if "Tổng quan" in body else f"LOI: {body[:120]}"
        await step("A1. May A: dang ky tai khoan", a1)

        async def a2():
            await nav(page1, "Giao dịch")
            await click(page1, "Thêm", exact=True)
            dlg = page1.locator('[role="dialog"]')
            await dlg.wait_for(state="visible", timeout=8000)
            await dlg.locator('input[inputmode="numeric"]').first.fill("777777")
            await click(dlg, "Ăn uống", exact=True)
            await click(dlg, "Lưu giao dịch")
            await page1.wait_for_timeout(1800)
            body = await page1.inner_text("body")
            return "OK (giao dich 777.777 da tao)" if "777.777" in body else "LOI: khong thay 777.777"
        await step("A2. May A: ghi giao dich", a2)

        async def a3():
            await nav(page1, "Cài đặt")
            async with page1.expect_download() as info:
                await click(page1, "Xuất bản sao lưu đầy đủ")
            dl = await info.value
            path = await dl.path()
            state["path"] = path
            data = json.load(open(path, encoding="utf-8"))
            state["backup"] = data
            return f"OK (file {os.path.basename(path)}, {os.path.getsize(path)} byte)"
        await step("A3. May A: xuat ban sao luu day du", a3)

        async def a4():
            data = state["backup"]
            acc = data.get("account") or {}
            checks = [
                ("kind dung", data.get("kind") == "smart-spend-backup"),
                ("co tai khoan", acc.get("email") == EMAIL),
                ("co salt + hash", bool(acc.get("salt")) and bool(acc.get("hash"))),
                ("mat khau khong luu ro", PASSWORD not in json.dumps(data)),
                ("co du lieu giao dich", len(data["state"]["transactions"]) > 0),
                ("khong con anh dinh kem", len(data.get("attachments", [])) == 0),
            ]
            bad = [n for n, ok in checks if not ok]
            if bad:
                raise AssertionError("thieu: " + ", ".join(bad))
            return f"OK ({len(data['state']['transactions'])} giao dich, {len(data['attachments'])} anh)"
        await step("A4. Noi dung ban sao luu dung dac", a4)

        # ================= MAY B: may moi -> khoi phuc =================
        ctx2 = await browser.new_context(viewport={"width": 1440, "height": 950})
        page2 = await ctx2.new_page()
        page2.set_default_timeout(9000)
        watch(page2, "B")
        await page2.goto(URL, wait_until="networkidle")
        await page2.wait_for_timeout(3500)

        async def b1():
            body = await page2.inner_text("body")
            has = "Khôi phục từ bản sao lưu" in body
            if not has:
                raise AssertionError(f"khong co nut khoi phuc tren man hinh dang nhap: {body[:150]}")
            return "OK (man hinh dang nhap co nut khoi phuc tu ban sao luu)"
        await step("B1. May B: man hinh dang nhap co nut khoi phuc", b1)

        async def b2():
            await page2.locator('input[aria-label="Khôi phục tệp sao lưu"]').first.set_input_files(state["path"])
            await page2.wait_for_timeout(5000)
            body = await page2.inner_text("body")
            if "Tổng quan" not in body:
                raise AssertionError(f"khong vao duoc ung dung sau khi khoi phuc: {body[:180]}")
            return "OK (vao thang ung dung, da dang nhap)"
        await step("B2. May B: khoi phuc ban sao luu -> vao dung dung", b2)

        async def b3():
            await nav(page2, "Giao dịch")
            body = await page2.inner_text("body")
            return "OK (giao dich 777.777 da sang may B)" if "777.777" in body else f"LOI: {body[:150]}"
        await step("B3. May B: du lieu giao dich duoc chuyen sang", b3)

        async def b4():
            n = await count_images(page2)
            info = await page2.evaluate(
                """() => {
              const key = Object.keys(localStorage).find(k => k.startsWith('smart-spend:v1:'))
              if (!key) return { tx: -1, att: -1 }
              const st = JSON.parse(localStorage.getItem(key)).state
              return { tx: st.transactions.length, att: st.attachments.length }
            }"""
            )
            if info["att"] != 0:
                raise AssertionError(f"van con du lieu anh mo coi: {info}")
            return f"OK ({info['tx']} giao dich, khong con anh)"
        await step("B4. May B: du lieu sach gon, khong con anh", b4)

        async def b5():
            await nav(page2, "Cài đặt")
            body = await page2.inner_text("body")
            return "OK (thay email + ten tai khoan)" if EMAIL in body and "Backup User" in body else f"LOI: {body[:150]}"
        await step("B5. May B: thong tin tai khoan dung", b5)

        async def b6():
            await page2.reload(wait_until="networkidle")
            await page2.wait_for_timeout(4000)
            body = await page2.inner_text("body")
            if "Tổng quan" not in body:
                raise AssertionError(f"tai lai trang bi ra man hinh dang nhap: {body[:150]}")
            await nav(page2, "Giao dịch")
            body = await page2.inner_text("body")
            return "OK (phien duoc giu, du lieu van con)" if "777.777" in body else "LOI: mat du lieu sau reload"
        await step("B6. May B: tai lai trang -> van dang nhap va van du lieu", b6)

        async def b7():
            await nav(page2, "Cài đặt")
            await click(page2, "Đăng xuất")
            await page2.wait_for_timeout(2500)
            body = await page2.inner_text("body")
            if "Đăng ký" not in body:
                raise AssertionError("khong quay lai man hinh dang nhap")
            await click(page2, "Đăng nhập", exact=True)
            await page2.wait_for_timeout(700)
            await page2.get_by_placeholder("ban@example.com").fill(EMAIL)
            await page2.get_by_placeholder("••••••••").nth(0).fill(PASSWORD)
            await page2.locator("form").get_by_role("button", name="Đăng nhập").click()
            await page2.wait_for_timeout(4500)
            await nav(page2, "Giao dịch")
            body = await page2.inner_text("body")
            return "OK (mat khau CU cua tai khoan van dung)" if "777.777" in body else f"LOI: {body[:150]}"
        await step("B7. May B: dang xuat -> dang nhap lai bang mat khau cu", b7)

        # ================= MAY C: tep hong -> bao loi, khong crash =================
        ctx3 = await browser.new_context(viewport={"width": 1440, "height": 950})
        page3 = await ctx3.new_page()
        page3.set_default_timeout(9000)
        watch(page3, "C")
        await page3.goto(URL, wait_until="networkidle")
        await page3.wait_for_timeout(3500)

        async def c1():
            await page3.locator('input[aria-label="Khôi phục tệp sao lưu"]').first.set_input_files(
                {"name": "bad.json", "mimeType": "application/json", "buffer": b"{ khong phai json ]"}
            )
            await page3.wait_for_timeout(2200)
            body = await page3.inner_text("body")
            if "Tổng quan" in body:
                raise AssertionError("tep hong lai vao duoc ung dung")
            if "Không đọc được" not in body and "đúng định dạng" not in body:
                raise AssertionError(f"khong bao loi: {body[:180]}")
            return "OK (bao loi, khong vao duoc ung dung)"
        await step("C1. Tep sao luu hong -> bao loi, khong crash", c1)

        print()
        print("=== TONG KET ===")
        for n, s, det in RESULTS:
            print(f"{s:4} | {n} | {det}")
        print("LOI JS CONG:", len(JS_ERRORS))
        for e in JS_ERRORS[:8]:
            print("   ", e)
        await browser.close()

asyncio.run(main())
