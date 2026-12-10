import asyncio
from playwright.async_api import async_playwright

URL = "http://127.0.0.1:4173/"


async def click(scope, name, exact=False):
    loc = scope.get_by_role("button", name=name, exact=exact)
    for i in range(await loc.count()):
        el = loc.nth(i)
        if await el.is_visible():
            await el.click()
            return True
    raise AssertionError(name)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 1440, "height": 950})
        page = await ctx.new_page()
        page.set_default_timeout(10000)
        msgs = []
        page.on("pageerror", lambda e: msgs.append("PAGEERROR: " + str(e)[:300]))
        page.on("console", lambda m: msgs.append(m.type.upper() + ": " + m.text[:300]))
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        await click(page, "Tạo tài khoản")
        await page.wait_for_timeout(600)
        await page.get_by_placeholder("Nguyễn Văn A").fill("Test User")
        await page.get_by_placeholder("ban@example.com").fill("test@example.com")
        await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
        await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")

        # Do thoi gian bam
        t0 = asyncio.get_event_loop().time()
        await click(page, "Tạo tài khoản")
        print("click xong sau", round(asyncio.get_event_loop().time() - t0, 2), "s")

        for i in range(12):
            await page.wait_for_timeout(1000)
            body = await page.inner_text("body")
            in_app = "Tổng quan" in body
            err = ""
            for line in body.split("\n"):
                if "đúng" in line.lower() or "lỗi" in line.lower() or "không" in line.lower():
                    err = line.strip()
                    break
            print(f"  t+{i+1}s: vao_app={in_app} | text={err[:90]!r}")
            if in_app:
                break

        st = await page.evaluate("""() => ({
          accounts: (localStorage.getItem('smart-spend:accounts:v1') || '').slice(0, 120),
          session: (localStorage.getItem('smart-spend:session:v1') || '').slice(0, 120),
          keys: Object.keys(localStorage),
        })""")
        print("LOCALSTORAGE:", st)
        print("MSGS:", msgs[:12])
        await b.close()

asyncio.run(main())
