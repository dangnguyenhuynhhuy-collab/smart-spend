
import asyncio
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width":1440,"height":950})
        page = await ctx.new_page()
        await page.goto("http://127.0.0.1:8787/", wait_until="networkidle")
        await page.wait_for_timeout(4000)
        await page.screenshot(path="/workspace/screenshots/10-che-do-backend.png")
        print("da chup")
        await browser.close()

asyncio.run(main())
