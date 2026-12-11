"""Kiem thuc Supabase tren chinh domain GitHub Pages: dang nhap bang tai khoan da
xac nhan, kiem tra app nap du lieu, roi kiem tra du lieu da ghi len Supabase.

    python3 scripts/live_supabase_test.py <URL> <email> <matkhau>
"""

import asyncio
import json
import sys
import urllib.request
import urllib.error

URL = sys.argv[1] if len(sys.argv) > 1 else "https://dangnguyenhuynhhuy-collab.github.io/smart-spend/"
EMAIL = sys.argv[2] if len(sys.argv) > 2 else ""
PASSWORD = sys.argv[3] if len(sys.argv) > 3 else ""
SB = "https://vciyfugujvntudyhyzlr.supabase.co"
SBKEY = "sb_publishable_RK9ZCaNah5sv4_2hVrAshA_TvXkPH-R"

RESULTS = []


def sb(url, data=None, method=None, headers=None):
    h = {"Content-Type": "application/json", "Accept": "application/json"}
    if headers:
        h.update(headers)
    req = urllib.request.Request(
        url,
        data=json.dumps(data).encode() if data is not None else None,
        headers=h,
        method=method or ("POST" if data is not None else "GET"),
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            return resp.status, json.loads(resp.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        return e.code, {}


def check(ok, label, extra=""):
    RESULTS.append(ok)
    print(("PASS" if ok else "FAIL") + " | " + label + ((" :: " + extra) if extra else ""), flush=True)


async def main():
    from playwright.async_api import async_playwright

    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await ctx.new_page()
        page.set_default_timeout(15000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        logs = []
        page.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        page.on("requestfailed", lambda r: logs.append(f"requestfailed: {r.url} {r.failure}"))
        reqs = []
        page.on("request", lambda r: reqs.append(r) if "supabase.co" in r.url else None)
        page.on("response", lambda r: reqs.append(f"RES {r.status} {r.request.method} {r.url}") if "supabase.co" in r.url else None)

        async def on_response(resp):
            if "/rest/v1/" in resp.url and resp.request.method == "POST":
                try:
                    body = await resp.text()
                except Exception:
                    body = "?"
                reqs.append(f"LOI {resp.status} {resp.url.split('/rest/v1/')[-1][:40]} :: {body[:400]}")

        page.on("response", on_response)

        await page.goto(URL, wait_until="networkidle")
        await page.wait_for_timeout(3000)
        body = await page.inner_text("body")
        check("Đăng nhập" in body, "Mo trang thay the", body[:60].replace("\n", " "))

        # --- dang nhap bang tai khoan da xac nhan san ---
        await page.get_by_role("button", name="Đăng nhập", exact=True).first.click()
        await page.wait_for_timeout(600)
        await page.get_by_placeholder("ban@example.com").fill(EMAIL)
        await page.get_by_placeholder("••••••••").nth(0).fill(PASSWORD)
        await page.locator("form").get_by_role("button", name="Đăng nhập").click()
        await page.wait_for_timeout(16000)

        body = await page.inner_text("body")
        check("Tổng quan" in body, "Dang nhap thanh cong, vao duoc app")
        check(not errors, "Khong co loi JS", "; ".join(errors[:2]))
        print("--- CONSOLE ---")
        for line in logs[:40]:
            print("   ", line[:220])
        print("--- HET CONSOLE ---")
        print("--- REQUEST DENOI SUPABASE ---")
        for q in reqs:
            if isinstance(q, str):
                print("   ", q[:200])
            else:
                post = q.post_data or ""
                print("   REQ", q.method, q.url[:150], "| body:", post[:220])
        print("--- HET REQ ---")

        # --- du lieu da ghi len Supabase chua? ---
        st, tok = sb(f"{SB}/auth/v1/token?grant_type=password",
                      {"email": EMAIL, "password": PASSWORD}, headers={"apikey": SBKEY})
        access = tok.get("access_token", "")
        check(st == 200 and bool(access), "Lay duoc token cua tai khoan", str(tok.get("msg", "")))
        if not access:
            return
        auth = {"apikey": SBKEY, "Authorization": "Bearer " + access}
        counts = {}
        for table in ["categories", "wallets", "budgets", "transactions", "recurrings"]:
            st2, rows = sb(f"{SB}/rest/v1/{table}?select=id", None, "GET", auth)
            counts[table] = len(rows) if isinstance(rows, list) else -1
            check(st2 == 200 and counts[table] > 0, f"Bang {table} co du lieu tren Supabase",
                  f"so dong={counts[table]}")
        st3, srow = sb(f"{SB}/rest/v1/settings?select=*", None, "GET", auth)
        check(st3 == 200 and len(srow) == 1, "Bang settings co du lieu", f"so dong={len(srow)}")

        # --- don sach du lieu thu (giu lai tai khoan de lan sau dung) ---
        uid = (tok.get("user") or {}).get("id", "")
        for table in ["categories", "wallets", "budgets", "transactions", "recurrings"]:
            sb(f"{SB}/rest/v1/{table}?user_id=eq.{uid}", None, "DELETE", auth)
        sb(f"{SB}/rest/v1/settings?user_id=eq.{uid}", None, "DELETE", auth)
        print("DA DON SACH DU LIEU THU (tai khoan giu lai)")

        await page.screenshot(path="/workspace/screenshots/37-live-supabase-dashboard.png")
        await browser.close()

    print(f"\nKET QUA: {sum(1 for r in RESULTS if r)}/{len(RESULTS)}")


asyncio.run(main())
