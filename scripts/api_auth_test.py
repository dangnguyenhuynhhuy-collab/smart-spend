"""Kiem thu API co xac thuc tren may chu (server/index.js)."""
import json
import urllib.request
import urllib.error
import base64
import time

BASE = "http://127.0.0.1:8787"
RESULTS = []


def call(method, path, body=None, token=None):
    url = BASE + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req) as resp:
            raw = resp.read()
            ctype = resp.headers.get("Content-Type", "")
            if "json" in ctype:
                return resp.status, json.loads(raw.decode())
            return resp.status, raw
    except urllib.error.HTTPError as e:
        raw = e.read()
        ctype = e.headers.get("Content-Type", "") if e.headers else ""
        if "json" in ctype:
            return e.code, json.loads(raw.decode())
        return e.code, raw


def check(label, cond, detail=""):
    RESULTS.append((label, "PASS" if cond else "FAIL", detail))
    print(f"[{'PASS' if cond else 'FAIL'}] {label}" + (f" :: {detail}" if detail else ""), flush=True)


def main():
    stamp = str(int(time.time() * 1000))
    email1 = f"sv1_{stamp}@test.com"
    email2 = f"sv2_{stamp}@test.com"
    pw = "matkhau123"

    # 1. Dang ky
    st, r = call("POST", "/api/auth/register", {"email": email1, "password": pw, "displayName": "SV One"})
    ok = st == 201 and r.get("token") and r.get("user", {}).get("email") == email1
    check("Dang ky tai khoan -> 201 + token", ok, f"{st} {str(r)[:90]}")
    token1 = r.get("token", "") if ok else ""

    # 2. Dang ky trung email
    st, r = call("POST", "/api/auth/register", {"email": email1, "password": pw})
    check("Dang ky trung email -> 409", st == 409, f"{st}")

    # 3. Email sai dinh dang / mat khau ngan
    st, _ = call("POST", "/api/auth/register", {"email": "khong-phai-email", "password": pw})
    check("Email sai dinh dang -> 400", st == 400, f"{st}")
    st, _ = call("POST", "/api/auth/register", {"email": "x@y.com", "password": "123"})
    check("Mat khau qua ngan -> 400", st == 400, f"{st}")

    # 4. Truy cap du lieu khong token
    st, _ = call("GET", "/api/finance-state")
    check("GET du lieu khong token -> 401", st == 401, f"{st}")
    st, _ = call("PUT", "/api/finance-state", {"state": {}})
    check("PUT du lieu khong token -> 401", st == 401, f"{st}")

    # 5. Vong trang thai cho tai khoan 1
    st, r = call("GET", "/api/finance-state", token=token1)
    check("GET du lieu khi moi -> null", st == 200 and r is None, f"{st} {r}")
    payload = {"state": {"version": 1, "categories": [{"id": "c1"}], "transactions": []}, "version": 1}
    st, r = call("PUT", "/api/finance-state", payload, token1)
    check("Ghi du lieu -> ok", st == 200 and r.get("ok"), f"{st}")
    st, r = call("GET", "/api/finance-state", token=token1)
    check("Doc lai du lieu -> dung noi dung",
          st == 200 and isinstance(r, dict) and r.get("state", {}).get("categories", [{}])[0].get("id") == "c1",
          str(r)[:90])

    # 6. Tai khoan 2 khong thay du lieu tai khoan 1
    st, r2 = call("POST", "/api/auth/register", {"email": email2, "password": pw, "displayName": "SV Two"})
    token2 = r2.get("token", "")
    st, r = call("GET", "/api/finance-state", token=token2)
    check("Tai khoan 2 khong thay du lieu tai khoan 1", st == 200 and r is None, f"{st} {r}")

    # 7. Dang nhap
    st, r = call("POST", "/api/auth/login", {"email": email1, "password": pw})
    ok = st == 200 and r.get("token")
    check("Dang nhap dung mat khau -> token moi", ok, f"{st}")
    token1b = r.get("token", "") if ok else ""
    st, r = call("POST", "/api/auth/login", {"email": email1, "password": "SAIMATKHAU"})
    check("Dang nhap sai mat khau -> 401", st == 401, f"{st}")
    st, r = call("POST", "/api/auth/login", {"email": "khongco@test.com", "password": pw})
    check("Dang nhap email khong ton tai -> 401", st == 401, f"{st}")

    # 8. /api/auth/me
    st, r = call("GET", "/api/auth/me", token=token1b)
    check("/api/auth/me -> dung tai khoan", st == 200 and r.get("user", {}).get("email") == email1, f"{st}")
    st, _ = call("GET", "/api/auth/me")
    check("/api/auth/me khong token -> 401", st == 401, f"{st}")
    st, _ = call("GET", "/api/auth/me", token="token-sai")
    check("/api/auth/me token sai -> 401", st == 401, f"{st}")

    # 9. Anh dinh kem tach theo tai khoan
    png = base64.b64encode(bytes([
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
        0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4, 0x89, 0x00, 0x00, 0x00,
        0x0A, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00,
        0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00, 0x00, 0x00, 0x00, 0x49,
        0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82])).decode()
    st, meta = call("POST", "/api/attachments",
                    {"id": "att_test_1", "name": "a.png", "mime": "image/png", "dataBase64": png}, token1b)
    check("Upload anh -> 201", st == 201 and meta.get("id") == "att_test_1", f"{st}")
    st, lst = call("GET", "/api/attachments", token=token1b)
    check("Danh sach anh cua TK1 -> co 1", st == 200 and len(lst) == 1, f"{st} {lst}")
    st, lst2 = call("GET", "/api/attachments", token=token2)
    check("Danh sach anh cua TK2 -> rong", st == 200 and len(lst2) == 0, f"{st} {lst2}")
    st, raw = call("GET", "/api/attachments/att_test_1", token=token1b)
    check("Tai anh cua TK1 -> 200", st == 200, f"{st}")
    st, _ = call("GET", "/api/attachments/att_test_1", token=token2)
    check("Tai anh cua TK2 -> 404 (khong chaym)", st == 404, f"{st}")
    st, _ = call("DELETE", "/api/attachments/att_test_1", token=token1b)
    check("Xoa anh -> ok", st == 200, f"{st}")

    # 10. Dang xuat -> token cu khong con hieu luc
    st, _ = call("POST", "/api/auth/logout", token=token1b)
    check("Dang xuat -> ok", st == 200, f"{st}")
    st, _ = call("GET", "/api/auth/me", token=token1b)
    check("Token sau dang xuat -> 401", st == 401, f"{st}")

    print()
    failed = [r for r in RESULTS if r[1] == "FAIL"]
    print(f"KET QUA: {len(RESULTS) - len(failed)}/{len(RESULTS)} dat")
    if failed:
        sys_exit = 1
        raise SystemExit(sys_exit)


main()
