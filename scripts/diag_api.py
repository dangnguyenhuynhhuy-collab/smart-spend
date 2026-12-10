
import asyncio, json, urllib.request
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width":1440,"height":950})
        page = await ctx.new_page()
        logs = []
        page.on("console", lambda m: logs.append(m.type + ": " + m.text))
        page.on("pageerror", lambda e: logs.append("PAGEERROR: " + str(e)))
        page.on("requestfailed", lambda r: logs.append("REQFAIL: " + r.url + " " + str(r.failure)))
        page.on("response", lambda r: logs.append("RESP " + str(r.status) + " " + r.url) if "/api/" in r.url else None)

        await page.goto("http://127.0.0.1:8787/", wait_until="networkidle")
        await page.wait_for_timeout(6000)

        flag = await page.evaluate("() => window.__SMART_SPEND_API__")
        print("window.__SMART_SPEND_API__ =", repr(flag))
        print("localStorage:", repr(await page.evaluate("() => localStorage.getItem('smart-spend:v1')")))
        print("--- log ---")
        for l in logs[:25]: print("  ", l[:160])
        await browser.close()

asyncio.run(main())
