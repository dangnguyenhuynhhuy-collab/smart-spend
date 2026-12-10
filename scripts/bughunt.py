
import asyncio, json
from playwright.async_api import async_playwright

URL = "http://127.0.0.1:4173/"

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width":1440,"height":950})
        page = await ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        page.on("console", lambda m: errs.append("CONSOLE: " + m.text) if m.type == "error" else None)
        dlg = page.locator('[role="dialog"]')

        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        # ---- BUG 1: them giao dich roi RELOAD -> du lieu con hay bi ghi de? ----
        await page.get_by_role("button", name="Thêm giao dịch").first.click()
        await page.wait_for_timeout(700)
        await dlg.locator("input[inputmode='numeric']").first.fill("1234567")
        await dlg.get_by_role("button", name="Ăn uống", exact=True).first.click()
        await dlg.get_by_role("button", name="Lưu giao dịch").click()
        await page.wait_for_timeout(1200)

        await page.reload(wait_until="networkidle")
        await page.wait_for_timeout(4000)
        await page.get_by_role("button", name="Giao dịch").first.click()
        await page.wait_for_timeout(1500)
        body = await page.inner_text("body")
        tx_survived = "1.234.567" in body
        # so giao dich thang hien tai tren server/localStorage
        print("BUG1) Giao dich 1.234.567 con sau reload:", "PASS" if tx_survived else "FAIL  <-- DU LIEU BI GHI DE")
        if not tx_survived:
            ls = await page.evaluate("() => localStorage.getItem('smart-spend:v1')")
            print("      localStorage co bao hong:", "co" if ls else "khong")

        # ---- BUG 2: doi nguong canh bao -> reload -> giu nguyen? ----
        await page.get_by_role("button", name="Cài đặt").first.click()
        await page.wait_for_timeout(1000)
        await page.locator("select").first.select_option("0.9")
        await page.wait_for_timeout(800)
        await page.reload(wait_until="networkidle")
        await page.wait_for_timeout(3500)
        await page.get_by_role("button", name="Cài đặt").first.click()
        await page.wait_for_timeout(1200)
        sel = await page.locator("select").first.input_value()
        print("BUG2) Nguong canh bao giu sau reload:", "PASS" if sel == "0.9" else f"FAIL (doc lai: {sel})")

        # ---- BUG 3: xoa mot hang muc CO giao dich ----
        await page.get_by_role("button", name="Cài đặt").first.click()
        await page.wait_for_timeout(1000)
        row = page.locator("div.border-t").filter(has_text="Giải trí").first
        btn = row.locator('button[aria-label="Xoá hạng mục"]')
        if await btn.count() > 0:
            await btn.first.click()
            await page.wait_for_timeout(1200)
            await page.reload(wait_until="networkidle")
            await page.wait_for_timeout(3500)
            await page.get_by_role("button", name="Cài đặt").first.click()
            await page.wait_for_timeout(1200)
            sbody = await page.inner_text("body")
            gone = "Giải trí" not in sbody
            print("BUG3) Xoa hang muc 'Giai tri' -> xoa ca khoi DB:", "PASS" if gone else "FAIL (van con)")
        else:
            print("BUG3) Khong tim thay nut xoa hang muc")

        # ---- BUG 4: thang khong co du lieu ----
        await page.get_by_role("button", name="Dự trù ngân sách").first.click()
        await page.wait_for_timeout(1000)
        for _ in range(3):
            await page.get_by_label("Tháng sau").first.click()
            await page.wait_for_timeout(700)
        bbody = await page.inner_text("body")
        print("BUG4) Mo thang trong tuong lai (khong co du lieu):", "PASS" if "Dự trù" in bbody else "FAIL")
        print("      co loi JS:", "khong" if not errs else errs[:2])

        # ---- BUG 5: xuat / nhap JSON ----
        await page.get_by_role("button", name="Cài đặt").first.click()
        await page.wait_for_timeout(1000)
        async with page.expect_download() as dl:
            await page.get_by_role("button", name="Xuất JSON").click()
        download = await dl.value
        path = await download.path()
        data = json.load(open(path))
        has_state = "state" in data and len(data["state"].get("transactions", [])) > 0
        print("BUG5) Xuat JSON:", "PASS" if has_state else "FAIL", f"({len(data.get('state',{}).get('transactions',[]))} giao dich)")

        # ---- BUG 6: nhap JSON hong -> phai bao loi, khong crash ----
        await page.set_input_files("input[type=file]", {"name":"bad.json","mimeType":"application/json","buffer":b"{ khong phai json"})
        await page.wait_for_timeout(1500)
        bbody2 = await page.inner_text("body")
        crashed = "Không đọc được" in bbody2 or "đúng định dạng" in bbody2
        print("BUG6) Nhap JSON hong -> thong bao loi:", "PASS" if crashed else "FAIL")

        await browser.close()
        print()
        print("LOI JS GHI NHAN:", errs[:6] if errs else "khong co")

asyncio.run(main())
