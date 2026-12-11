#!/usr/bin/env python3
"""Kiem chung Supabase cho Smart Spend — tu dong, khong can canh tay.

Lam giup ba phan:
  1. Tao mot hop thu tam (mail.tm) de nhan email xac nhan.
  2. Dang ky mot tai khoan thu tren Supabase, xac nhan qua email, dang nhap.
  3. Kiem tra ghi / doc / xoa tren 6 bang, roi don sach du lieu thu.

Dung:
    python3 scripts/verify_supabase.py --url https://xxx.supabase.co --key sb_publishable_...

Ket qua: in "PASS"/"FAIL" cho tung buoc, xoa sach tai khoan thu o cuoi.
"""

import argparse
import json
import random
import string
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

MAIL_API = "https://api.mail.tm"
TABLES = ["categories", "wallets", "budgets", "transactions", "recurrings", "settings"]
STAMP = str(int(time.time()))


def http(url, data=None, method=None, headers=None, follow=True):
    """Goi HTTP tra ve (status, body_text)."""
    hdr = {"Content-Type": "application/json", "Accept": "application/json"}
    if headers:
        hdr.update(headers)
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, headers=hdr,
                                 method=method or ("POST" if data is not None else "GET"))

    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **kw):
            return None

    opener = urllib.request.build_opener() if follow else urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(req, timeout=45) as resp:
            return resp.status, resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001
        return 0, str(e)


def jload(text):
    try:
        return json.loads(text or "{}")
    except json.JSONDecodeError:
        return {}


def step(ok, label, extra=""):
    print(("PASS" if ok else "FAIL") + " | " + label + ((" :: " + extra) if extra else ""), flush=True)
    return ok


def members_of(payload):
    """mail.tm tra ve hoac danh sach thang, hoac object co 'hydra:member'."""
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        return payload.get("hydra:member", []) or payload.get("member", [])
    return []


def make_mailbox():
    """Tao hop thu tam tren mail.tm (domain nao co MX nen Supabase chap nhan)."""
    dom = jload(http(f"{MAIL_API}/domains")[1])
    members = members_of(dom)
    domain = members[0]["domain"] if members else "euploading.com"
    name = "spendtest" + "".join(random.choices(string.ascii_lowercase + string.digits, k=10))
    address = f"{name}@{domain}"
    password = "Abcd1234!"
    st, _ = http(f"{MAIL_API}/accounts", {"address": address, "password": password})
    if st != 201:
        return None
    for _ in range(6):
        st, body = http(f"{MAIL_API}/token", {"address": address, "password": password})
        if st == 200:
            return {"address": address, "password": password, "token": jload(body).get("token")}
        time.sleep(4)
    return None


def wait_confirm_link(mailbox, project_ref, timeout=240):
    """Cho mail xac nhan ve, tra ve link xac nhan (neu co)."""
    deadline = time.time() + timeout
    while time.time() < deadline:
        st, body = http(f"{MAIL_API}/messages", None, "GET",
                        {"Authorization": "Bearer " + mailbox["token"]})
        msgs = members_of(jload(body))
        for m in msgs:
            st2, full = http(f"{MAIL_API}/messages/{m['id']}", None, "GET",
                              {"Authorization": "Bearer " + mailbox["token"]})
            text = jload(full)
            blob = json.dumps(text)
            marker = f"https://{project_ref}.supabase.co/auth/v1/verify?"
            idx = blob.find(marker)
            if idx >= 0:
                link = blob[idx:].split('"')[0].split("\\\\")[0].replace("\\u0026", "&")
                link = link.rstrip(".,)\\\"").replace("\\u003d", "=")
                return link
        time.sleep(6)
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", required=True)
    ap.add_argument("--key", required=True)
    ap.add_argument("--keep", action="store_true", help="Giu lai tai khoan thu")
    args = ap.parse_args()

    base = args.url.rstrip("/")
    ref = base.split("//")[-1].split(".")[0]
    api = {"apikey": args.key}
    results = []

    mailbox = make_mailbox()
    results.append(step(mailbox is not None, "Tao hop thu tam de nhan email xac nhan",
                        mailbox["address"] if mailbox else "khong tao duoc"))
    if not mailbox:
        return 1

    email = mailbox["address"]
    pwd = "Abcd1234!"

    # Đăng ký có thể bị chặn tạm thời bởi giới hạn gửi email của Supabase
    # (mặc định rất ít email/giờ). Thử lại cho tới khi được.
    st, body, d = 0, "", {}
    for attempt in range(40):
        st, body = http(f"{base}/auth/v1/signup",
                        {"email": email, "password": pwd, "data": {"display_name": "Kiem tra"}},
                        headers=api)
        d = jload(body)
        if st == 200:
            break
        msg = str(d.get("msg") or d.get("error_description") or "")
        print(f"      ... thu lai lan {attempt + 1}: {msg or ('HTTP ' + str(st))}", flush=True)
        if "rate limit" not in msg.lower():
            break
        time.sleep(45)
    if st == 200 and d.get("access_token"):
        results.append(step(True, "Dang ky (tu dong xac nhan)", "da co token"))
        token = d["access_token"]
        uid = d.get("id", "")
    else:
        results.append(step(st == 200, "Dang ky duoc", d.get("msg") or d.get("error_description") or f"HTTP {st}"))
        link = wait_confirm_link(mailbox, ref)
        results.append(step(link is not None, "Nhan duoc email xac nhan"))
        if not link:
            return 1
        st2, _ = http(link, None, "GET", api, follow=False)
        results.append(step(200 <= st2 < 400, "Xac nhan email", f"HTTP {st2}"))
        st3, body3 = http(f"{base}/auth/v1/token?grant_type=password",
                          {"email": email, "password": pwd}, headers=api)
        d3 = jload(body3)
        token = d3.get("access_token", "")
        uid = (d3.get("user") or {}).get("id", "")
        results.append(step(bool(token), "Dang nhap duoc", d3.get("msg") or d3.get("error_description") or ""))
        if not token:
            return 1

    auth = {"apikey": args.key, "Authorization": "Bearer " + token}

    rows = {
        "categories": {"id": "cat_" + STAMP, "name": "Kiem tra", "kind": "expense"},
        "wallets": {"id": "wal_" + STAMP, "name": "Kiem tra", "type": "cash"},
        "budgets": {"id": "bud_" + STAMP, "month": "2026-12", "category_id": "cat_" + STAMP, "amount": 1000},
        "transactions": {"id": "tx_" + STAMP, "type": "expense", "category_id": "cat_" + STAMP,
                         "wallet_id": "wal_" + STAMP, "amount": 1000, "date": "2026-12-01", "note": "k"},
        "recurrings": {"id": "rec_" + STAMP, "name": "Kiem tra", "category_id": "cat_" + STAMP,
                       "wallet_id": "wal_" + STAMP, "amount": 1000, "day_of_month": 1},
    }
    for table, payload in rows.items():
        st, body = http(f"{base}/rest/v1/{table}", payload, headers=auth)
        ok = st in (200, 201)
        results.append(step(ok, f"Ghi vao bang {table}", jload(body).get("message") or f"HTTP {st}"))
        st, body = http(f"{base}/rest/v1/{table}?select=*&id=eq.{payload['id']}", None, "GET", auth)
        got = jload(body)
        results.append(step(st == 200 and len(got) == 1, f"Doc lai bang {table}", f"HTTP {st}"))
        st, body = http(f"{base}/rest/v1/{table}?id=eq.{payload['id']}", None, "DELETE", auth)
        results.append(step(st in (200, 204), f"Xoa dong trong bang {table}", f"HTTP {st}"))

    st, body = http(f"{base}/rest/v1/settings", {"user_id": uid, "settings": {"currency": "VND"}},
                    headers={**auth, "Prefer": "resolution=merge-duplicates"})
    results.append(step(st in (200, 201), "Ghi vao bang settings", f"HTTP {st}"))
    st, body = http(f"{base}/rest/v1/settings?select=*", None, "GET", auth)
    results.append(step(st == 200 and len(jload(body)) == 1, "Doc lai bang settings", f"HTTP {st}"))

    st, body = http(f"{base}/rest/v1/categories?select=id", None, "GET", {"apikey": args.key})
    results.append(step(st == 401 or st == 403, "RLS chan nguoi la (khong co token)",
                        f"HTTP {st} (mong doi la 401/403)"))

    if not args.keep:
        st, _ = http(f"{base}/auth/v1/user", None, "DELETE", auth)
        results.append(step(st in (200, 204), "Xoa tai khoan thu", f"HTTP {st}"))
        http(f"{MAIL_API}/accounts/{mailbox['address']}", None, "DELETE",
             {"Authorization": "Bearer " + mailbox["token"]})

    passed = sum(1 for r in results if r)
    print(f"\nKET QUA: {passed}/{len(results)}")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
