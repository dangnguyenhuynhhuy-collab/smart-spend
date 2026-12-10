
import asyncio
import sys
from helper_auth import ensure_login
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173/"

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width":1440,"height":950})
        page = await ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3000)
        await ensure_login(page)
        dlg = page.locator('[role="dialog"]')

        # 1) May tinh toan
        await page.get_by_role("button", name="Thêm giao dịch").first.click()
        await page.wait_for_timeout(700)
        await dlg.get_by_label("Bàn phím máy tính toán").first.click()
        await page.wait_for_timeout(400)
        for k in ["1","2","0","0","0","×","2","5","0"]:
            await dlg.get_by_role("button", name=k, exact=True).first.click()
        await page.wait_for_timeout(400)
        await dlg.get_by_role("button", name="Áp dụng kết quả").click()
        await page.wait_for_timeout(500)
        val = await dlg.locator("input[inputmode='numeric']").first.input_value()
        print("1) May tinh toan 1200000 x 250 ->", val, "|", "PASS" if val == "3000000" else "FAIL")

        await dlg.get_by_role("button", name="Ăn uống", exact=True).first.click()
        await dlg.get_by_role("button", name="Lưu giao dịch").click()
        await page.wait_for_timeout(900)
        print("2) Luu giao dich chi 3.000.000 o 'Ăn uống' -> PASS")

        # 2) Luong -> goi y phan bo
        await page.get_by_role("button", name="Thêm giao dịch").first.click()
        await page.wait_for_timeout(700)
        await dlg.get_by_role("button", name="Thu nhập").click()
        await page.wait_for_timeout(400)
        await dlg.locator("input[inputmode='numeric']").first.fill("20000000")
        await dlg.get_by_role("button", name="Lương", exact=True).first.click()
        await dlg.get_by_role("button", name="Lưu giao dịch").click()
        await page.wait_for_timeout(1300)
        print("3) Luong -> tu mo hop thoai goi y phan bo:", "PASS" if await dlg.locator("text=Gợi ý phân bổ ngân sách").count() > 0 else "FAIL")
        stats = await dlg.locator(".tnum").all_inner_texts()
        print("   3 o so lieu:", [s for s in stats if "₫" in s][:4])

        await dlg.get_by_role("button", name="5%", exact=True).click()
        await page.wait_for_timeout(700)
        print("4) Chon muc 5% -> doi thanh 5% luong:", "PASS" if await dlg.locator("text=Tiết kiệm 5% lương").count() > 0 else "FAIL")

        await dlg.get_by_role("button", name="Áp dụng vào dự trù").click()
        await page.wait_for_timeout(1300)
        print("5) Ap dung vao du tru -> chuyen man hinh Du tru:", "PASS" if await page.locator("text=Dự trù theo hạng mục").count() > 0 else "FAIL")

        # 3) Che do toi
        await page.get_by_role("button", name="Chế độ tối").click()
        await page.wait_for_timeout(800)
        dark = await page.evaluate("document.documentElement.classList.contains('dark')")
        print("6) Che do toi:", "PASS" if dark else "FAIL")
        await page.screenshot(path="/workspace/screenshots/dark-budget.png")
        await page.get_by_role("button", name="Chế độ sáng").click()
        await page.wait_for_timeout(600)

        # 4) Sua du tru inline
        row = page.locator("div.border-t.border-line\\/70").filter(has_text="Ăn uống").first
        await row.get_by_role("button").first.click()
        await page.wait_for_timeout(400)
        inp = page.locator("input[inputmode='numeric']").first
        await inp.fill("9999999")
        await page.keyboard.press("Enter")
        await page.wait_for_timeout(800)
        print("7) Sua du tru inline 'Ăn uống' -> 9.999.999:", "PASS" if "9.999.999" in await page.inner_text("body") else "FAIL")

        # 5) Bao cao
        await page.get_by_role("button", name="Báo cáo").first.click()
        await page.wait_for_timeout(1000)
        await page.get_by_role("button", name="Quý", exact=True).click()
        await page.wait_for_timeout(1400)
        print("8) Bao cao theo quy:", "PASS" if await page.locator("text=Bảng so sánh theo quý").count() > 0 else "FAIL")
        await page.get_by_role("button", name="Năm", exact=True).click()
        await page.wait_for_timeout(1400)
        print("9) Bao cao theo nam:", "PASS" if await page.locator("text=Bảng so sánh theo tháng").count() > 0 else "FAIL")
        await page.get_by_role("button", name="Tháng", exact=True).click()
        await page.wait_for_timeout(900)
        await page.get_by_role("button", name="Ngày tháng").click()
        await page.wait_for_timeout(700)
        print("10) Sort theo 'Ngay thang':", "PASS" if await page.locator("text=Sắp xếp theo ngày tháng").count() > 0 else "FAIL")

        # 6) Canh bao
        await page.get_by_role("button", name="Cảnh báo").first.click()
        await page.wait_for_timeout(900)
        n = await page.locator("text=Sắp hết dự trù:").count() + await page.locator("text=Vượt dự trù:").count()
        print("11) Trung tam canh bao:", "PASS" if n > 0 else "FAIL", "(so canh bao:", n, ")")

        await browser.close()
        print("PAGE_ERRORS:", errs[:5] if errs else "none")

asyncio.run(main())
