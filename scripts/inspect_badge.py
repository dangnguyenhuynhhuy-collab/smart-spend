import asyncio
from playwright.async_api import async_playwright

URL = "https://andxzh0b92k1g.space.mcode.io/"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844})
        page = await ctx.new_page()
        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3000)
        info = await page.evaluate("""
        () => {
          const ball = document.getElementById('minimax-floating-ball')
          const cs = getComputedStyle(ball)
          const r = ball.getBoundingClientRect()
          const nav = document.querySelector('nav.fixed')
          const ncs = nav ? getComputedStyle(nav) : null
          const nr = nav ? nav.getBoundingClientRect() : null
          const kids = [...ball.children].map(c => {
            const k = getComputedStyle(c)
            return { tag: c.tagName, cls: (c.className||'').toString().slice(0,60),
                     pos: k.position, z: k.zIndex, bottom: k.bottom, right: k.right,
                     rect: (() => { const q = c.getBoundingClientRect(); return {x:Math.round(q.x),y:Math.round(q.y),w:Math.round(q.width),h:Math.round(q.height)} })() }
          })
          return {
            ball: { pos: cs.position, z: cs.zIndex, bottom: cs.bottom, right: cs.right, left: cs.left,
                    rect: {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)},
                    parent: ball.parentElement ? ball.parentElement.tagName + '.' + (ball.parentElement.className||'').toString().slice(0,50) : null,
                    parentPos: ball.parentElement ? getComputedStyle(ball.parentElement).position : null,
                    parentZ: ball.parentElement ? getComputedStyle(ball.parentElement).zIndex : null },
            nav: nav ? { pos: ncs.position, z: ncs.zIndex, bottom: ncs.bottom,
                         rect: {x:Math.round(nr.x),y:Math.round(nr.y),w:Math.round(nr.width),h:Math.round(nr.height)} } : null,
            kids: kids,
            bodyChildren: [...document.body.children].map(c => c.tagName + '.' + (c.className||'').toString().slice(0,40))
          }
        }
        """)
        import json
        print(json.dumps(info, indent=1, ensure_ascii=False))
        await b.close()

asyncio.run(main())
