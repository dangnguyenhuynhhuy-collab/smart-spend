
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

        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        # ===== BUG3: xoa hang muc - theo doi tung buoc =====
        await page.get_by_role("button", name="Cài đặt").first.click()
        await page.wait_for_timeout(1200)

        count_before = await page.locator('button[aria-label="Xoá hạng mục"]').count()
        row = page.locator("div.border-t").filter(has_text="Giải trí").first
        row_text = (await row.inner_text())[:60].replace("\n", " | ")
        btn = row.locator('button[aria-label="Xoá hạng mục"]')
        print("So nut xoa hang muc:", count_before)
        print("Dong se bam vao:", repr(row_text))
        await btn.first.click()
        await page.wait_for_timeout(1500)
        after = await page.locator('button[aria-label="Xoá hạng mục"]').count()
        print("So nut xoa sau khi bam:", after, "->", "PASS" if after == count_before - 1 else "FAIL (khong xoa)")
        body_now = await page.inner_text("body")
        print("'Giai tri' con tren man hinh ngay sau khi xoa:", "co (LOI)" if "Giải trí" in body_now else "khong (OK)")

        await page.reload(wait_until="networkidle")
        await page.wait_for_timeout(3800)
        await page.get_by_role("button", name="Cài đặt").first.click()
        await page.wait_for_timeout(1200)
        after_reload = await page.locator('button[aria-label="Xoá hạng mục"]').count()
        body_reload = await page.inner_text("body")
        print("So nut xoa sau reload:", after_reload, "| 'Giai tri' con:", "co" if "Giải trí" in body_reload else "khong")

        # ===== BUG5: dinh dang export + vong tron export -> import =====
        async with page.expect_download() as dl:
            await page.get_by_role("button", name="Xuất JSON").click()
        path = await (await dl.value).path()
        data = json.load(open(path))
        print()
        print("Khoa cua file export:", list(data.keys()))
        print("So giao dich trong export:", len(data.get("transactions", [])))

        # Xoa toan bo du lieu roi nhap lai
        await page.get_by_role("button", name="Cài đặt").first.click()
        await page.wait_for_timeout(1000)
        # nut "Nap lai du lieu mau" -> dung lai se tao lai mau, nen tao file JSON rieng
        # Ghi file export ra dia chi khac de import lai sau khi xoa
        # (dung thu muc goc lam moc thoi)
        print()
        print("--- thu vong tron import ---")
        # nhan file export vua tai
        await page.set_input_files("input[type=file]", path)
        await page.wait_for_timeout(2000)
        msg = await page.inner_text("body")
        ok_msg = "Đã nhập" in msg
        print("Thong bao import:", [l for l in msg.split("\n") if "Đã nhập" in l or "đúng định dạng" in l or "Không đọc" in l][:2])
        print("Import file export -> PASS" if ok_msg else "Import file export -> FAIL")

        print()
        print("LOI JS:", errs[:4] if errs else "khong co")
        await browser.close()

asyncio.run(main())
