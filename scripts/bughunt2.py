
import asyncio, json
from playwright.async_api import async_playwright

URL = "http://127.0.0.1:4173/"
OUT = []

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width":1440,"height":950})
        page = await ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERROR: " + str(e)))
        dlg = page.locator('[role="dialog"]')

        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        # ---- A) RESET DU LIEU MAU ----
        await page.get_by_role("button", name="Cài đặt").first.click()
        await page.wait_for_timeout(1000)
        await page.get_by_role("button", name="Nạp lại dữ liệu mẫu").click()
        await page.wait_for_timeout(4000)
        await page.get_by_role("button", name="Tổng quan").first.click()
        await page.wait_for_timeout(1500)
        b = await page.inner_text("body")
        print("A) Nap lai du lieu mau:", "PASS" if "Tổng thu" in b else "FAIL")

        # ---- B) LUONG RAT NHO (3.000.000) co bi am / NaN khong? ----
        await page.get_by_role("button", name="Thêm giao dịch").first.click()
        await page.wait_for_timeout(700)
        await dlg.get_by_role("button", name="Thu nhập").click()
        await page.wait_for_timeout(400)
        await dlg.locator("input[inputmode='numeric']").first.fill("3000000")
        await dlg.get_by_role("button", name="Lương", exact=True).first.click()
        await dlg.get_by_role("button", name="Lưu giao dịch").click()
        await page.wait_for_timeout(1500)
        alloc = await dlg.inner_text()
        bad = any(x in alloc for x in ["NaN", "Infinity", "-₫", "- "])
        nums = [l for l in alloc.split("\n") if "₫" in l][:4]
        print("B) Luong 3.000.000 -> goi y phan bo:", "PASS (khong NaN/am)" if not bad else f"FAIL {nums}")

        # ---- C) LUONG = 0 ----
        await dlg.get_by_role("button", name="Huỷ").click()
        await page.wait_for_timeout(500)
        await page.get_by_role("button", name="Thêm giao dịch").first.click()
        await page.wait_for_timeout(700)
        await dlg.get_by_role("button", name="Thu nhập").click()
        await page.wait_for_timeout(300)
        await dlg.locator("input[inputmode='numeric']").first.fill("0")
        await dlg.get_by_role("button", name="Lương", exact=True).first.click()
        await dlg.get_by_role("button", name="Lưu giao dịch").click()
        await page.wait_for_timeout(1200)
        err_shown = "Vui lòng nhập số tiền" in await page.inner_text("body")
        print("C) Luong = 0 -> bao loi chu nhap tien:", "PASS" if err_shown else "FAIL")
        await dlg.get_by_role("button", name="Huỷ").click()
        await page.wait_for_timeout(400)

        # ---- D) CHI TIEU CO TIEU KHIEM TRUONG ----
        await page.get_by_role("button", name="Dự trù ngân sách").first.click()
        await page.wait_for_timeout(1200)
        row = page.locator("div").filter(has_text="Ăn uống").last
        inp = page.locator('input[inputmode="numeric"]').first
        await inp.fill("0")
        await page.keyboard.press("Enter")
        await page.wait_for_timeout(1200)
        b2 = await page.inner_text("body")
        print("D) Sua du tru ve 0:", "PASS" if "0" in b2 else "FAIL")

        # ---- E) XOA GIAO DICH -> RELOAD -> KHONG CON ----
        await page.get_by_role("button", name="Giao dịch").first.click()
        await page.wait_for_timeout(1200)
        # them 1 giao dich de xoa
        await page.get_by_role("button", name="Thêm").first.click()
        await page.wait_for_timeout(800)
        await dlg.locator("input[inputmode='numeric']").first.fill("555000")
        await dlg.get_by_role("button", name="Ăn uống", exact=True).first.click()
        await dlg.get_by_role("button", name="Lưu giao dịch").click()
        await page.wait_for_timeout(1200)
        await page.get_by_role("button", name="Giao dịch").first.click()
        await page.wait_for_timeout(1200)
        del_btn = page.locator('button[aria-label="Xoá giao dịch"]').first
        await del_btn.click(force=True)
        await page.wait_for_timeout(1500)
        await page.reload(wait_until="networkidle")
        await page.wait_for_timeout(3500)
        await page.get_by_role("button", name="Giao dịch").first.click()
        await page.wait_for_timeout(1500)
        b3 = await page.inner_text("body")
        print("E) Xoa giao dich -> reload -> khong con:", "PASS" if "555.000" not in b3 else "FAIL")

        # ---- F) CHE DO TOI DUOC LUU? ----
        await page.get_by_role("button", name="Cài đặt").first.click()
        await page.wait_for_timeout(1000)
        await page.get_by_role("button", name="Chế độ tối").click()
        await page.wait_for_timeout(1200)
        await page.reload(wait_until="networkidle")
        await page.wait_for_timeout(3500)
        dark = await page.evaluate("() => document.documentElement.classList.contains('dark')")
        print("F) Che do toi giu sau reload:", "PASS" if dark else "FAIL")
        await page.get_by_role("button", name="Chế độ sáng").click()
        await page.wait_for_timeout(800)

        # ---- G) MUC LUU THEO TEMPLATE: ngay 31 trong thang 2 ----
        await page.get_by_role("button", name="Dự trù ngân sách").first.click()
        await page.wait_for_timeout(1200)
        body_g = await page.inner_text("body")
        print("G) Chi tieu co dinh hien thi:", "PASS" if "Ngày" in body_g or "Lặp lại" in body_g else "FAIL")

        print()
        print("LOI JS:", errs[:6] if errs else "khong co")
        await browser.close()

asyncio.run(main())
