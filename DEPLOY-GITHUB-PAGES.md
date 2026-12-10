# DEPLOY SMART SPEND LÊN GITHUB PAGES (MIỄN PHÍ, URL CỐ ĐỊNH)

Mọi thứ đã chuẩn bị sẵn: workflow GitHub Actions, đường dẫn tương đối để chạy
được ở thư mục con, đã kiểm thử thật (11/11 e2e, 8/8 Excel + PWA, 5/5 nút Xoá)
tại đường dẫn dạng `/smart-spend/`.

Kết quả: `https://<tên-bạn>.github.io/smart-spend/` — URL này **cố định vĩnh viễn**,
không đổi mỗi lần deploy, và ai cũng mở được.

---

## CÁCH 1 — Tự làm trên web GitHub (không cần token, ~5 phút)

### Bước 1. Tạo repository

1. Vào **https://github.com/new**
2. **Owner**: chọn tài khoản của bạn.
3. **Repository name**: `smart-spend`
4. **Public** (quan trọng — xem ghi chú cuối).
5. **KHÔNG** tick "Add a README file", **KHÔNG** tick "Add .gitignore", **KHÔNG** chọn license.
6. Bấm **Create repository**.

### Bước 2. Đẩy mã nguồn lên

1. Giải nén file `smart-sượu-source.zip`…

   > Chính xác là `smart-spend-source.zip` (file đính kèm cùng tin nhắn này).

2. Mở trang repo vừa tạo → bấm nút **uploading your files** (khu vực kéo thả).
3. **Kéo thả toàn bộ thư mục vừa giải nén** (chứa `src/`, `server/`, `scripts/`,
   `public/`, `supabase/`, `.github/`, `index.html`, `package.json`…) vào đó.
4. Chờ upload xong → bấm **Commit changes**.

> ⚠ Trình duyệt web đôi khi bỏ sót thư mục bắt đầu bằng dấu chấm (như `.github/`).
> Nếu vậy làm tiếp Bước 2b.

### Bước 2b. (Nếu thiếu thư mục `.github`) — tạo file workflow bằng tay

1. Trong repo bấm **Add file → Create new file**.
2. Gõ đường dẫn: `.github/workflows/deploy.yml`
3. Dán toàn bộ nội dung sau vào:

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

4. Bấm **Commit changes**.

### Bước 3. Bật Pages

1. Trong repo → tab **Settings** → menu trái **Pages**.
2. Mục **Build and deployment** → **Source**: chọn **GitHub Actions**.
3. Bấm **Save**.

### Bước 4. Chờ deploy

1. Vào tab **Actions** → workflow **Deploy len GitHub Pages** đang chạy (khoảng 2–3 phút).
2. Xanh là xong. Link sẽ hiện ở cuối trang workflow:
   `https://<tên-bạn>.github.io/smart-spend/`

### Bước 5. (Tuỳ chọn) Bật Supabase trên Pages

Vào **Settings → Secrets and variables → Actions → New repository secret**, tạo 2 secret:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | https://xxxx.supabase.co |
| `VITE_SUPABASE_ANON_KEY` | eyJhbGciOiJIUzI1NiIs... (anon public) |

Xong thì vào tab **Actions** bấm **Run workflow** để build lại — dữ liệu sẽ lưu
trên Supabase và đăng nhập được ở mọi máy.

---

## CÁCH 2 — Để tôi làm hết (cần 1 token)

Nếu bạn muốn tôi tự tạo repo, push code và bật Pages thì cần **Personal Access Token
(classic)**:

1. Vào **https://github.com/settings/tokens/new**
2. **Note**: `smart-spend-deploy`
3. **Expiration**: 30 days (hoặc 90).
4. **Scopes** → tick:
   - `repo` (full control of private repositories — cần cho push)
   - `workflow` (để workflow Actions chạy được)
5. Bấm **Generate token** → copy chuỗi `ghp_...`.
6. Gửi tôi chuỗi đó trong tin nhắn.

Tôi sẽ tạo repo `smart-spend` (public), push toàn bộ mã nguồn, bật Pages và
báo lại link cố định. **Không cần gửi `service_role` key** của Supabase.

> Token này chỉ dùng để push code. Bạn có thể thu hồi (revoke) ngay sau khi
> deploy xong trong Settings → Developer settings → Personal access tokens.

---

## GHI CHÚ QUAN TRỌNG

### Repo nên để **Public**

GitHub Pages **miễn phí** với repo công khai, mọi tài khoản đều dùng được.
Repo **riêng tư** thì Pages chỉ hoạt động với tài khoản **GitHub Pro / Team**.
Mã nguồn của Smart Spend không chứa bí mật nào (khoá anon key của Supabase để
trong *Secrets* của repo, không commit lên code), nên để public là an toàn.

### Không dùng nhánh `gh-pages` thủ công

Workflow `.github/workflows/deploy.yml` đã lo phần build + deploy. Chỉ cần
push vào nhánh `main`, không cần `git add dist`.

### Nếu workflow báo lỗi

| Lỗi | Cách sửa |
| --- | --- |
| `Get Pages site failed` / `Pages not enabled` | Vào Settings → Pages → Source → **GitHub Actions** → Save, rồi chạy lại workflow |
| `npm ci` lỗi | Xóa `package-lock.json` khỏi repo, push lại (GitHub sẽ tự dùng `npm install`) |
| Trang trắng, console báo 404 asset | Kiểm tra `vite.config.ts` còn dòng `base: './'` |
| Service worker báo lỗi | Bấm Ctrl+Shift+R (xóa cache) rồi tải lại |
| Trang mở được nhưng trắng | Thêm file `.nojekyll` rỗng ở thư mục gốc repo |

### Link preview hiện tại vẫn chạy song song

`https://9f5zok8i9vh66.space.mcode.io` — dùng trong lúc bạn setup Pages.
Lưu ý mỗi lần deploy lại trên nền tảng preview sẽ sinh URL mới, nên **link GitHub
Pages mới là link dùng lâu dài**.

---

## SAU KHI DEPLOY XONG

Kiểm tra nhanh trên link của bạn:

1. Mở link → thấy màn hình đăng nhập → đăng ký tài khoản → vào được app.
2. Cài đặt → Dữ liệu → **Tải file .xlsx** → file mở được bằng Excel.
3. Trên điện thoại (Chrome/Samsung Internet) → menu → **Cài ứng dụng** → app có
   biểu tượng trên màn hình chính, mở toàn màn hình.
4. Dự trù → cuộn xuống → nút **Xoá** ở hàng chi tiêu cố định bấm được (không bị
   nút nổi che).
