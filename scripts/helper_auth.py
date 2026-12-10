"""Helper dung chung cho cac script kiem thu Playwright.

Ung dung bay gio co man hinh dang nhhap, nen moi script can goi
`ensure_login(page)` ngay sau khi mo trang.
"""

import time

EMAIL = f"test_{int(time.time() * 1000)}@test.com"
PASSWORD = "matkhau123"


async def ensure_login(page):
    """Dang ky mot tai khoan moi neu man hinh dang nhap dang hien."""
    await page.wait_for_timeout(2500)
    body = await page.inner_text("body")

    # Da vao duoc ung dung roi
    if "Tổng quan" in body:
        return False
    if "Đăng ký" not in body:
        raise AssertionError("Khong tim thay man hinh dang nhap hay ung dung")

    await page.get_by_role("button", name="Đăng ký", exact=True).click()
    await page.wait_for_timeout(600)
    await page.get_by_placeholder("ban@example.com").fill(EMAIL)
    await page.get_by_placeholder("••••••••").nth(0).fill(PASSWORD)
    await page.get_by_placeholder("••••••••").nth(1).fill(PASSWORD)
    await page.locator("form").get_by_role("button", name="Tạo tài khoản").click()
    await page.wait_for_timeout(5000)

    body = await page.inner_text("body")
    if "Tổng quan" not in body:
        raise AssertionError("Dang ky khong thanh cong")
    return True
