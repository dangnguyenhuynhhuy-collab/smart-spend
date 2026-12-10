"""Kiem tra CSS tranh widget cua nen tang hosting (mo phong hinh dang widget that).

Widget that cua nen tang: cao 40px, cach day 20px, cach phai 20px, z-index 9999.
Ta them mot div giong het de kiem tra xem tab bar / FAB / CTA con bi de hay khong.
"""

import asyncio, sys, time
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173/"

WIDGET_JS = """() => {
  let el = document.querySelector('#minimax-floating-ball');
  if (!el) {
    el = document.createElement('div');
    el.id = 'minimax-floating-ball';
    el.style.cssText = 'position:fixed;bottom:20px;right:20px;width:217px;height:40px;z-index:9999;background:#333;color:#fff;font:12px sans-serif';
    el.textContent = 'Created by MiniMax Code';
    document.body.appendChild(el);
  }
  return true;
}"""


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])

        for name, vp in [("MOBILE", {"width": 390, "height": 844}), ("DESKTOP", {"width": 1440, "height": 950})]:
            ctx = await browser.new_context(viewport=vp)
            page = await ctx.new_page()
            page.set_default_timeout(9000)
            await page.goto(URL, wait_until="networkidle")
            await page.wait_for_timeout(3500)
            await page.evaluate(WIDGET_JS)

            if name == "MOBILE":
                await page.get_by_role("button", name="Đăng ký", exact=True).click()
                await page.wait_for_timeout(700)
                await page.get_by_placeholder("Nguyễn Văn A").fill("Test")
                await page.get_by_placeholder("ban@example.com").fill(f"ov_{int(time.time())}@t.com")
                await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
                await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
                await page.locator("form").get_by_role("button", name="Tạo tài khoản").click()
                await page.wait_for_timeout(4500)
            else:
                await page.get_by_role("button", name="Đăng ký", exact=True).click()
                await page.wait_for_timeout(700)
                await page.get_by_placeholder("Nguyễn Văn A").fill("Test")
                await page.get_by_placeholder("ban@example.com").fill(f"ov_{int(time.time())}@t.com")
                await page.get_by_placeholder("••••••••").nth(0).fill("matkhau123")
                await page.get_by_placeholder("••••••••").nth(1).fill("matkhau123")
                await page.locator("form").get_by_role("button", name="Tạo tài khoản").click()
                await page.wait_for_timeout(4500)

            await page.evaluate(WIDGET_JS)
            await page.wait_for_timeout(600)

            data = await page.evaluate(
                """() => {
                  const r = (sel) => {
                    const el = document.querySelector(sel);
                    if (!el) return null;
                    const b = el.getBoundingClientRect();
                    return {x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height)};
                  };
                  const out = {ball: r('#minimax-floating-ball'), tabbar: r('.app-tabbar'), fab: r('.app-fab'), cta: r('.app-cta'), tabs: []};
                  document.querySelectorAll('.app-tabbar button').forEach((b) => {
                    const bb = b.getBoundingClientRect();
                    out.tabs.push({label: (b.innerText||'').trim().slice(0,10), x: Math.round(bb.x), y: Math.round(bb.y), w: Math.round(bb.width), h: Math.round(bb.height)});
                  });
                  return out;
                }"""
            )
            print(f"===== {name} =====")
            print("WIDGET:", data["ball"])
            print("TABBAR:", data["tabbar"])
            print("FAB   :", data["fab"])
            print("CTA   :", data["cta"])
            ball = data["ball"]
            for t in data["tabs"]:
                ov_x = min(ball["x"] + ball["w"], t["x"] + t["w"]) - max(ball["x"], t["x"])
                ov_y = min(ball["y"] + ball["h"], t["y"] + t["h"]) - max(ball["y"], t["y"])
                bad = ov_x > 0 and ov_y > 0
                print(f"  TAB {t['label']:<10} y={t['y']}..{t['y']+t['h']}  overlap={ov_x}x{ov_y}  {'DE' if bad else 'OK'}")
            for key in ("fab", "cta"):
                el = data[key]
                if not el or el["w"] == 0:
                    continue
                ov_x = min(ball["x"] + ball["w"], el["x"] + el["w"]) - max(ball["x"], el["x"])
                ov_y = min(ball["y"] + ball["h"], el["y"] + el["h"]) - max(ball["y"], el["y"])
                print(f"  {key.upper()} overlap={ov_x}x{ov_y}  {'DE' if ov_x > 0 and ov_y > 0 else 'OK'}")
            await ctx.close()

        await browser.close()


asyncio.run(main())
