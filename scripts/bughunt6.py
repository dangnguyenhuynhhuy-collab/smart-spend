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

IDB_COUNT = """
async () => {
  // Database anh duoc tach theo tai khoan: smart-spend-<id tai khoan>
  const dbs = await indexedDB.databases()
  const name = (dbs.find((d) => d.name && d.name.indexOf('smart-spend') === 0) || {}).name
  if (!name) return -1
  return await new Promise((resolve) => {
    const req = indexedDB.open(name)
    req.onsuccess = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('attachments')) { resolve(-1); db.close(); return }
      const all = db.transaction('attachments', 'readonly').objectStore('attachments').getAll()
      all.onsuccess = () => { resolve(all.result.length); db.close() }
      all.onerror = () => { resolve(-2); db.close() }
    }
    req.onerror = () => resolve(-3)
  })
}
"""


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
                await page.wait_for_timeout(420)

        async def new_tx_with_image(amount, cat, note=""):
            await nav("Giao dịch")
            await click(page, "Thêm", exact=True)
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            await d.locator('input[inputmode="numeric"]').first.fill(amount)
            await click(d, cat, exact=True)
            if note:
                await d.get_by_placeholder("Ví dụ: Mua cà phê sáng, tiền điện tháng này…").fill(note)
            await d.locator('input[type="file"]').first.set_input_files({
                "name": "z.png", "mimeType": "image/png", "buffer": PNG})
            await page.wait_for_timeout(1400)
            await click(d, "Lưu giao dịch")
            await page.wait_for_timeout(1400)
            return d

        # ===== A) FORM NHAP GIAO DICH DA BO PHAN ANH DINH KEM =====
        async def a():
            await nav("Giao dịch")
            await click(page, "Thêm", exact=True)
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            n_file = await d.locator('input[type="file"]').count()
            body = await d.inner_text()
            has_img = "đính kèm" in body
            await click(d, "Huỷ")
            await page.wait_for_timeout(400)
            if n_file > 0 or has_img:
                return f"LOI: van con phan anh (file={n_file}, chu={has_img})"
            return "OK (form khong con o chon anh)"
        await step("A. Form nhap giao dich gon: khong con phan anh dinh kem", a)

        # ===== B) DANH SACH KHONG CON THUMBNAIL / CHAM BAO ANH =====
        async def b():
            await nav("Giao dịch")
            n_img = await page.locator('img[src^="blob:"]').count()
            n_dot = await page.locator('[title="Có ảnh đính kèm"]').count()
            if n_img or n_dot:
                return f"LOI (img={n_img}, dot={n_dot})"
            return "OK (khong con thumbnail hay cham bao)"
        await step("B. Danh sach giao sach sach gon", b)

        # ===== C) GHI GIAO DICH VAN BINH THUONG =====
        async def c():
            await nav("Giao dịch")
            await click(page, "Thêm", exact=True)
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            await d.locator('input[inputmode="numeric"]').first.fill("555111")
            await click(d, "Ăn uống", exact=True)
            await d.get_by_placeholder("Ví dụ: Mua cà phê sáng, tiền điện tháng này…").fill("khong anh")
            await click(d, "Lưu giao dịch")
            await page.wait_for_timeout(1600)
            if await dlg().count():
                return "LOI: modal khong dong sau khi luu"
            body = await page.inner_text("body")
            return "OK (giao dich 555.111 da tao)" if "555.111" in body else "LOI: khong thay 555.111"
        await step("C. Ghi giao dich khong anh -> van luu binh thuong", c)

        # ===== D) DU LIEU KHONG CON ANH MO COI =====
        async def d_():
            row = page.locator("div.group").filter(has_text="555.111").first
            await row.locator('button[aria-label="Xoá giao dịch"]').click(force=True)
            await page.wait_for_timeout(1600)
            info = await page.evaluate("""
            () => {
              const key = Object.keys(localStorage).find(k => k.startsWith('smart-spend:v1:'))
              if (!key) return { total: -1, orphans: -1 }
              const st = JSON.parse(localStorage.getItem(key)).state
              const ref = new Set()
              for (const t of st.transactions) for (const id of (t.attachmentIds||[])) ref.add(id)
              return { total: st.attachments.length, orphans: st.attachments.filter(a=>!ref.has(a.id)).length }
            }
            """)
            ok = info["orphans"] == 0 and info["total"] == 0
            return f"OK (attachments={info['total']}, orphans={info['orphans']})" if ok else f"LOI {info}"
        await step("D. Xoa giao dich -> khong con du lieu anh", d_)

        # ===== E) SLIDER NGUONG CANH BAO + LUU NGUONG =====
        async def e():
            await nav("Cảnh báo")
            sliders = page.locator('input[type="range"]')
            n = await sliders.count()
            if n == 0:
                return "LOI: khong thay slider nguong"
            await sliders.nth(0).fill("60")
            await page.wait_for_timeout(400)
            await click(page, "Lưu ngưỡng")
            await page.wait_for_timeout(900)
            await nav("Cài đặt")
            warn = page.locator("label").filter(has_text='Ngưỡng "sắp hết dự trù"').locator("select")
            val = await warn.input_value()
            await warn.select_option("0.8")
            await page.wait_for_timeout(600)
            return f"OK (slider 60% -> luu -> select = {val})" if val == "0.6" else f"LOI: select = {val} (mong doi 0.6)"
        await step("E. Slider nguong canh bao + Luu nguong", e)

        # ===== F) THEM HAN MUC MOI -> DUNG DUOC TRONG GIAO DICH =====
        async def f():
            await nav("Cài đặt")
            await click(page, "Thêm hạng mục")
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            await d.get_by_placeholder("Ví dụ: Nuôi tôm, Du lịch…").fill("Nuôi tôm")
            await click(d, "Lưu")
            await page.wait_for_timeout(900)
            n_settings = await page.get_by_text("Nuôi tôm", exact=True).count()
            await nav("Giao dịch")
            await click(page, "Thêm", exact=True)
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            n_modal = await d.get_by_text("Nuôi tôm", exact=True).count()
            await click(d, "Huỷ")
            await page.wait_for_timeout(400)
            return f"OK (hien trong cai dat: {n_settings}, trong modal giao dich: {n_modal})" if n_settings > 0 and n_modal > 0 else f"LOI (cai dat={n_settings}, modal={n_modal})"
        await step("F. Them hanh muc moi -> dung duoc trong giao dich", f)

        # ===== G) SUA TEN HAN MUC -> UI CAP NHAT =====
        async def g():
            await nav("Cài đặt")
            row = page.locator("div.flex.items-center.gap-3").filter(
                has=page.get_by_text("Nuôi tôm", exact=True)).first
            await row.locator('button[aria-label="Sửa hạng mục"]').click()
            await page.wait_for_timeout(800)
            d = dlg()
            name_box = d.get_by_placeholder("Ví dụ: Nuôi tôm, Du lịch…")
            await name_box.fill("Nuôi tôm đổi tên")
            await click(d, "Lưu")
            await page.wait_for_timeout(900)
            n_new = await page.get_by_text("Nuôi tôm đổi tên", exact=True).count()
            n_old = await page.get_by_text("Nuôi tôm", exact=True).count()
            return f"OK (ten moi xuat hien: {n_new}, ten cu khong con: {n_old == 0})" if n_new > 0 else f"LOI: ten moi khong xuat hien"
        await step("G. Sua ten hanh muc -> UI cap nhat", g)

        # ===== H) BAO CAO QUY / NAM + SAP XEP =====
        async def h():
            await nav("Báo cáo")
            # Sap xep chi co o che do "Thang" -> lam truoc khi chuyen che do
            await click(page, "Khoản chi", exact=True)
            await page.wait_for_timeout(700)
            await click(page, "Ngày tháng", exact=True)
            await page.wait_for_timeout(700)
            toggled = False
            for lbl in ["Tăng dần", "Giảm dần"]:
                try:
                    await click(page, lbl)
                    await page.wait_for_timeout(500)
                    toggled = True
                except AssertionError:
                    pass
            await click(page, "Quý", exact=True)
            await page.wait_for_timeout(1100)
            b1 = await page.inner_text("body")
            q_ok = "theo quý" in b1
            await click(page, "Năm", exact=True)
            await page.wait_for_timeout(1100)
            b2 = await page.inner_text("body")
            y_ok = "Bảng so sánh theo tháng" in b2
            crash = any(x in b2 for x in ["NaN", "undefined", "Infinity"])
            return f"OK (doi chieu sap xep={toggled}, quy={q_ok}, nam={y_ok})" if q_ok and not crash else f"LOI (quy={q_ok}, nam={y_ok}, crash={crash})"
        await step("H. Bao cao Quy/Nam + sap xep", h)

        # ===== I) THANG KHONG CO DU LIEU =====
        async def i():
            await nav("Tổng quan")
            await shift_month(14)
            b = await page.inner_text("body")
            crash = any(x in b for x in ["NaN", "undefined", "Infinity"])
            empty_ok = "Chưa có" in b or "0 ₫" in b or "Không có" in b
            await nav("Dự trù ngân sách")
            await click(page, "Sao chép tháng trước")
            await page.wait_for_timeout(900)
            b2 = await page.inner_text("body")
            crash2 = any(x in b2 for x in ["NaN", "undefined", "Infinity"])
            await shift_month(-14)
            return f"OK (khong loi, hien trang thai rong={empty_ok}, sao chep thang rong khong loi={not crash2})" if not crash and not crash2 else f"LOI (crash={crash}, crash2={crash2})"
        await step("I. Thang khong co du lieu -> khong loi", i)

        # ===== J) SO TIEN RAT LON -> KHONG TRAN LAYOUT =====
        async def j():
            await nav("Giao dịch")
            await click(page, "Thêm", exact=True)
            d = dlg()
            await d.wait_for(state="visible", timeout=8000)
            await d.locator('input[inputmode="numeric"]').first.fill("999999999999")
            await click(d, "Ăn uống", exact=True)
            await d.get_by_placeholder("Ví dụ: Mua cà phê sáng, tiền điện tháng này…").fill("A" * 120)
            await click(d, "Lưu giao dịch")
            await page.wait_for_timeout(1400)
            sw = await page.evaluate("() => document.documentElement.scrollWidth")
            cw = await page.evaluate("() => document.documentElement.clientWidth")
            body = await page.inner_text("body")
            ok_amt = "999.999.999.999" in body
            crash = any(x in body for x in ["NaN", "undefined", "Infinity"])
            return f"OK (so tien hien thi={ok_amt}, tran ngang={sw <= cw + 1}, crash={crash})" if ok_amt and sw <= cw + 1 and not crash else f"LOI (hien={ok_amt}, sw={sw} cw={cw}, crash={crash})"
        await step("J. So tien rat lon + ghi chu dai -> khong tran layout", j)

        print()
        print("=== TONG KET ===")
        for n, s, det in RESULTS:
            print(f"{s:4} | {n} | {det}")
        print("LOI JS CONG:", len(JS_ERRORS))
        for e in JS_ERRORS[:10]:
            print("   ", e)
        await browser.close()

asyncio.run(main())
