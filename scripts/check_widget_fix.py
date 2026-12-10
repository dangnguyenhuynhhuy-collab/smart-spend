import asyncio
from playwright.async_api import async_playwright

URL = "http://127.0.0.1:4173/"

INJECT = """
() => {
  if (document.getElementById('minimax-floating-ball')) return 'da co'
  const el = document.createElement('div')
  el.id = 'minimax-floating-ball'
  el.style.cssText = 'position:fixed;bottom:20px;right:20px;width:217px;height:40px;z-index:9999;background:rgba(0,0,0,.8);color:#fff;border-radius:20px;'
  el.textContent = 'Created by MiniMax Code'
  document.body.appendChild(el)
  return 'da inject'
}
"""

MEASURE = """
() => {
  const ballEl = document.getElementById('minimax-floating-ball')
  const ball = ballEl ? ballEl.getBoundingClientRect() : null
  const nav = document.querySelector('.app-tabbar')
  const nr = nav.getBoundingClientRect()
  const btns = [...nav.querySelectorAll('button')].map(b => {
    const r = b.getBoundingClientRect()
    return { label: b.getAttribute('aria-label'), x: Math.round(r.x), y: Math.round(r.y),
             w: Math.round(r.width), h: Math.round(r.height) }
  })
  const fab = document.querySelector('.app-fab')
  const fr = fab ? fab.getBoundingClientRect() : null
  return {
    ball: ball ? { x: Math.round(ball.x), y: Math.round(ball.y), w: Math.round(ball.width), h: Math.round(ball.height) } : null,
    nav: { y: Math.round(nr.y), h: Math.round(nr.height) },
    fab: fr ? { y: Math.round(fr.y), h: Math.round(fr.height) } : null,
    btns: btns,
    vh: window.innerHeight,
  }
}
"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844})
        page = await ctx.new_page()
        page.set_default_timeout(9000)
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3500)

        print("=== KHONG co widget ===")
        m1 = await page.evaluate(MEASURE)
        print("nav:", m1["nav"], "| vh:", m1["vh"])

        print("=== CO widget (nhu nen tang hosting) ===")
        print(await page.evaluate(INJECT))
        await page.wait_for_timeout(700)
        m2 = await page.evaluate(MEASURE)
        print("ball:", m2["ball"])
        print("nav:", m2["nav"], "| fab:", m2["fab"])

        # Moi nut dieu huong deu phai nam tren ball (khong bi che)
        ok = True
        for btn in m2["btns"]:
            cx = btn["x"] + btn["w"] / 2
            cy = btn["y"] + btn["h"] / 2
            overlap = (cx > m2["ball"]["x"] and cx < m2["ball"]["x"] + m2["ball"]["w"]
                       and cy > m2["ball"]["y"] and cy < m2["ball"]["y"] + m2["ball"]["h"])
            print(f"  tab {btn['label']:14} center=({cx:.0f},{cy:.0f}) che={overlap}")
            if overlap:
                ok = False

        # Bam thu tat ca tab
        for tab in ["Tổng quan", "Giao dịch", "Dự trù ngân sách", "Báo cáo", "Cảnh báo"]:
            try:
                await page.get_by_role("button", name=tab, exact=True).first.click(timeout=4000)
                await page.wait_for_timeout(400)
                print(f"  BAM '{tab}': OK")
            except Exception as e:
                ok = False
                print(f"  BAM '{tab}': LOI - {str(e).splitlines()[0][:70]}")

        # Hop thoai phai nam tren widget
        await page.get_by_role("button", name="Tổng quan", exact=True).first.click()
        await page.wait_for_timeout(600)
        await page.get_by_role("button", name="Thêm giao dịch").first.click()
        d = page.locator('[role="dialog"]')
        await d.wait_for(state="visible", timeout=8000)
        await page.wait_for_timeout(500)
        zinfo = await page.evaluate("""
        () => {
          const dlg = document.querySelector('[role=dialog]')
          const ball = document.getElementById('minimax-floating-ball')
          const r = dlg.getBoundingClientRect()
          const br = ball.getBoundingClientRect()
          return { dlgZ: getComputedStyle(dlg.parentElement).zIndex,
                   dlgBottom: Math.round(r.bottom), ballTop: Math.round(br.y),
                   overlap: r.bottom > br.y && br.x < r.right }
        }
        """)
        print("Hop thoai vs widget:", zinfo)
        if zinfo["overlap"] and int(zinfo["dlgZ"]) < 9999:
            ok = False
        await page.screenshot(path="screenshots/18-mobile-voi-widget.png")

        print("KET QUA:", "PASS" if ok else "FAIL")
        await b.close()

asyncio.run(main())
