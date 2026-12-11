# DEPLOY SMART SPEND LÊN GITHUB PAGES (MIỄN PHÍ, URL CỐ ĐỊNH)

**Link chính thức:** `https://dangnguyenhuynhhuy-collab.github.io/smart-spend/`

URL này **cố định vĩnh viễn** — không đổi mỗi lần deploy, ai cũng mở được,
không cần đăng nhập GitHub.

---

## Trạng thái hiện tại

| Việc | Trạng thái |
| --- | --- |
| Mã nguồn đầy đủ đẩy lên nhánh `main` | ✅ xong (129 file + workflow) |
| Bản build (HTML/CSS/JS/icon/PWA) đẩy lên nhánh `gh-pages` | ✅ xong |
| File `.nojekyll` để GitHub Pages không chạy Jekyll | ✅ xong |
| Bật Pages | ✅ **đã chạy** — link trả về HTTP 200 |
| Kết nối Supabase (đăng nhập đồng bộ nhiều máy) | ✅ **đã bật** — kiểm chứng 10/10 trên domain thật |
| Kiểm thử trên chính domain Pages | ✅ e2e 11/11 · Excel+PWA 8/8 · nút Xoá 5/5 · sao lưu 12/12 |

Nhánh `main` = mã nguồn. Nhánh `gh-pages` = bản build đang được phục vụ.

> Bản live đã nhúng sẵn **Supabase** (Project URL + publishable key). Mỗi lần
> build lại **phải** khai báo 2 biến môi trường này, nếu không bản mới sẽ quay
> về chế độ local-first:
>
> ```bash
> VITE_SUPABASE_URL=https://vciyfugujvntudyhyzlr.supabase.co \
> VITE_SUPABASE_ANON_KEY=sb_publishable_... \
> npm run build
> ```

---

## CÒN 1 BƯỚC — Bật Pages (bạn làm trong 30 giây)

1. Mở **https://github.com/dangnguyenhuynhhuy-collab/smart-spend/settings/pages**
2. Mục **Build and deployment** → **Source**: chọn **Deploy from a branch**
3. **Branch**: chọn `gh-pages`, thư mục: `/ (root)`
4. Bấm **Save**

Đợi khoảng 1–2 phút rồi mở
👉 **https://dangnguyenhuynhhuy-collab.github.io/smart-spend/**

> Lần đầu GitHub có thể báo 404 trong vài giây — chờ thêm một lát, tải lại trang.

---

## Deploy lại sau này (khi có code mới)

### Cách A — dùng GitHub Actions (khuyến nghị, tự động)

Nhánh `main` đã có sẵn file `.github/workflows/deploy.yml`: mỗi lần push vào
`main` nó sẽ build và deploy tự động.

> **Lưu ý:** file workflow này **chưa** được đẩy lên repo, vì GitHub App đang
> kết nối chưa có quyền `workflows: write` (GitHub chặn ghi file trong
> `.github/workflows/` với quyền hiện tại — lỗi 403, và không cách nào ghi được
> qua app này).
>
> Muốn dùng Actions thì làm 1 trong 2 việc:
>
> 1. **Tự tạo bằng tay (1 phút)**: vào repo → **Add file → Create new file** →
>    đường dẫn `.github/workflows/deploy.yml` → dán nội dung bên dưới →
>    **Commit changes**. Sau đó vào **Settings → Pages → Source: GitHub Actions**
>    để workflow đảm nhiệm việc deploy.
> 2. **Không cần workflow**: dùng **Cách B** bên dưới — 1 lệnh là xong.

<details>
<summary><b>Nội dung file <code>.github/workflows/deploy.yml</code></b></summary>

```yaml
---
name: Deploy len GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    name: Build
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Setup Node 20
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: npm

      - name: Cai dat phu thuoc
        run: npm ci

      - name: Build
        env:
          VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
          VITE_SUPABASE_ANON_KEY: ${{ secrets.VITE_SUPABASE_ANON_KEY }}
        run: npm run build

      - name: Dong goi len GitHub Pages
        uses: actions/upload-pages-artifact@v3
        with:
          path: dist

  deploy:
    name: Deploy
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Deploy len GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

</details>

Sau khi có workflow và bật **Settings → Pages → Source: GitHub Actions**,
mỗi lần push `main` sẽ tự deploy.

### Cách B — 1 lệnh để deploy (không cần workflow)

Repo có sẵn script `scripts/deploy_pages.py`: build xong là đẩy thẳng lên
nhánh `gh-pages` (tự lo file cũ, tự chia lô cho vừa giới hạn payload).

```bash
npm install
npm run build

# Cách 1: có Personal Access Token (scope repo) — nhanh nhất
GITHUB_TOKEN=ghp_xxx python3 scripts/deploy_pages.py

# Cách 2: không có token — dùng GitHub App đang kết nối (chậm hơn một chút)
python3 scripts/deploy_pages.py
```

> Nhớ giữ file `.nojekyll` ở thư mục gốc (có sẵn trong `dist/`).

### Cách C — làm thủ công bằng git

```bash
npm run build
git checkout gh-pages
rm -rf * && cp -r ../dist/* .
git add -A && git commit -m "Deploy Pages" && git push
```

---

## Bật Supabase trên Pages (đăng nhập được ở mọi máy)

Vào **Settings → Secrets and variables → Actions → New repository secret**, tạo:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | https://xxxx.supabase.co |
| `VITE_SUPABASE_ANON_KEY` | eyJhbGciOiJIUzI1NiIs... (anon public) |

Rồi build lại (Cách A: **Actions → Run workflow**; Cách B: build & push lại).

Chi tiết dựng Supabase: xem `supabase/CAU-HUONG.md`.

---

## Xử lý lỗi

| Triệu chứng | Cách sửa |
| --- | --- |
| 404 ngay sau khi bật Pages | Chờ 1–2 phút, tải lại trang (không phải lỗi thật) |
| Trang trắng, console báo 404 asset | Kiểm tra `vite.config.ts` còn dòng `base: './'` |
| Trang mở được nhưng trắng | Thiếu file `.nojekyll` rỗng ở thư mục gốc nhánh `gh-pages` |
| Service worker báo lỗi / bản cũ | Ctrl+Shift+R (xoá cache) rồi tải lại |
| `Get Pages site failed` | Settings → Pages → Source đang chưa chọn đúng `gh-pages` / root |
| Push file trong `.github/workflows/` báo 403 | GitHub App chưa có quyền `workflows: write` — xem Cách A |
| Build Actions lỗi `npm ci` | Xoá `package-lock.json`, push lại (GitHub tự dùng `npm install`) |

---

## SAU KHI DEPLOY XONG — kiểm tra nhanh

1. Mở link → thấy màn hình đăng nhập → **Đăng ký** tài khoản → vào được app.
2. Cài đặt → Dữ liệu → **Tải file .xlsx** → file mở được bằng Excel (4 sheet).
3. Trên điện thoại (Chrome/Samsung Internet) → menu → **Cài ứng dụng** → app có
   biểu tượng trên màn hình chính, mở toàn màn hình.
4. Dự trù → cuộn xuống → nút **Xoá** ở hàng chi tiêu cố định bấm được
   (không bị nút nổi che).
