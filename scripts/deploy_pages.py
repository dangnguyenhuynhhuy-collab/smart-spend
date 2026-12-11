#!/usr/bin/env python3
"""Deploy bản build của Smart Spend lên nhánh `gh-pages` (GitHub Pages).

Cách dùng
---------
    npm run build
    GITHUB_TOKEN=ghp_xxx python3 scripts/deploy_pages.py

Có 2 chế độ, tự chọn theo môi trường:

1. **REST API** (khuyến nghị) — cần biến môi trường `GITHUB_TOKEN` hoặc
   `GH_TOKEN` (Personal Access Token có scope `repo`). Nhanh, 1 request mỗi file.

2. **GitHub App qua MCode** — dùng khi không có token: tự gọi
   `mcode-tools connector call connector__github__push_files`.
   Chế độ này chậm hơn (giới hạn kích thước payload ~500 KB mỗi lần gọi) và
   file cũ không tự xoá được nên phải xoá tay.

Script tự:
  * gom file `dist/` thành các lô vừa giới hạn payload,
  * tạo tree mới (không kế thừa file cũ) nên file thừa tự biến mất,
  * commit lên nhánh `gh-pages`.
"""

import base64
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request

OWNER = os.environ.get("GH_OWNER", "dangnguyenhuynhhuy-collab")
REPO = os.environ.get("GH_REPO", "smart-spend")
BRANCH = os.environ.get("GH_BRANCH", "gh-pages")
DIST = os.environ.get("DIST_DIR", "dist")
API = "https://api.github.com"

# Giới hạn payload của connector (đo được: 500 KB OK, 600 KB bị từ chối).
MAX_BATCH = 380_000

TEXT_EXT = {".css", ".html", ".js", ".json", ".map", ".md", ".svg", ".txt", ".webmanifest", ".yml", ".yaml"}
BIN_EXT = {".png", ".jpg", ".jpeg", ".gif", ".ico", ".webp", ".woff", ".woff2", ".zip"}


def log(msg):
    print(msg, flush=True)


def collect_files(dist_dir):
    """Trả về danh sách (path, bytes) của toàn bộ file trong dist/."""
    out = []
    for root, dirs, files in os.walk(dist_dir):
        dirs[:] = [d for d in dirs if d != "__pycache__"]
        for name in sorted(files):
            full = os.path.join(root, name)
            rel = os.path.relpath(full, dist_dir).replace(os.sep, "/")
            with open(full, "rb") as f:
                out.append((rel, f.read()))
    return out


def is_binary(rel, data):
    ext = os.path.splitext(rel)[1].lower()
    if ext in TEXT_EXT:
        return False
    if ext in BIN_EXT:
        return True
    try:
        data.decode("utf-8")
        return False
    except UnicodeDecodeError:
        return True


# --------------------------------------------------------------------------
# Chế độ 1: REST API
# --------------------------------------------------------------------------
def rest_request(method, path, token, payload=None):
    url = path if path.startswith("http") else f"{API}{path}"
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", f"Bearer {token}")
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("X-GitHub-Api-Version", "2022-11-28")
    if data:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            raw = resp.read().decode()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        detail = e.read().decode()[:400]
        raise SystemExit(f"GitHub API loi {e.code}: {detail}")


def deploy_rest(files, token):
    log(f"[REST] Tao blob cho {len(files)} file...")
    entries = []
    for rel, data in files:
        blob = rest_request(
            "POST",
            f"/repos/{OWNER}/{REPO}/git/blobs",
            token,
            {"content": base64.b64encode(data).decode(), "encoding": "base64"},
        )
        entries.append({"path": rel, "mode": "100644", "type": "blob", "sha": blob["sha"]})

    # Khong dung base_tree -> tree moi chi chua dung file trong dist/
    tree = rest_request(
        "POST",
        f"/repos/{OWNER}/{REPO}/git/trees",
        token,
        {"tree": entries},
    )
    parent = rest_request(
        "GET", f"/repos/{OWNER}/{REPO}/git/ref/heads/{BRANCH}", token
    )
    commit = rest_request(
        "POST",
        f"/repos/{OWNER}/{REPO}/git/commits",
        token,
        {
            "message": "Deploy Pages: ban build moi",
            "tree": tree["sha"],
            "parents": [parent["object"]["sha"]],
        },
    )
    rest_request(
        "PATCH",
        f"/repos/{OWNER}/{REPO}/git/refs/heads/{BRANCH}",
        token,
        {"sha": commit["sha"], "force": False},
    )
    log(f"[REST] Xong. Commit: {commit['sha'][:12]}")


# --------------------------------------------------------------------------
# Chế độ 2: GitHub App qua mcode-tools connector
# --------------------------------------------------------------------------
def connector_call(tool, args):
    # args co the rat lon (hundreds KB) -> dung --args-file de khong vuot gioi han
    # do dai cua dong lenh (argv).
    import tempfile

    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
        json.dump(args, f, ensure_ascii=False)
        args_file = f.name
    try:
        proc = subprocess.run(
            ["mcode-tools", "connector", "call", tool, "--args-file", args_file],
            capture_output=True,
            text=True,
            timeout=300,
        )
    finally:
        try:
            os.unlink(args_file)
        except OSError:
            pass
    out = (proc.stdout or "") + (proc.stderr or "")
    if "error" in out.lower() and proc.returncode != 0:
        raise SystemExit(f"Connector loi: {out[:400]}")
    return out


def deploy_connector(files):
    batches, cur, size = [], [], 0
    for rel, data in files:
        text = data.decode("utf-8", "replace")
        payload = text if not is_binary(rel, data) else base64.b64encode(data).decode()
        item = {"path": rel, "content": payload}
        est = len(payload) + 200
        if cur and size + est > MAX_BATCH:
            batches.append(cur)
            cur, size = [], 0
        cur.append(item)
        size += est
    if cur:
        batches.append(cur)

    log(f"[Connector] {len(files)} file -> {len(batches)} lo")
    for i, batch in enumerate(batches, 1):
        connector_call(
            "connector__github__push_files",
            {
                "owner": OWNER,
                "repo": REPO,
                "branch": BRANCH,
                "files": batch,
                "message": f"Deploy Pages ({i}/{len(batches)})",
            },
        )
        log(f"[Connector] Lo {i}/{len(batches)} xong")
    log("[Connector] Xong.")


def main():
    if not os.path.isdir(DIST):
        raise SystemExit(f"Khong thay thu muc '{DIST}'. Hay chay: npm run build")
    files = collect_files(DIST)
    if not files:
        raise SystemExit(f"'{DIST}' rong - hay chay: npm run build")
    log(f"Tim thay {len(files)} file trong {DIST}/")

    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if token:
        deploy_rest(files, token)
    elif shutil_which("mcode-tools"):
        deploy_connector(files)
    else:
        raise SystemExit(
            "Khong tim thay cach xac thuc. Dat GITHUB_TOKEN=<token> hoac dam bao 'mcode-tools' co tren PATH."
        )


def shutil_which(cmd):
    from shutil import which

    return which(cmd)


if __name__ == "__main__":
    main()
