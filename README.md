# Smart Spend — Ứng dụng quản lý chi tiêu cá nhân thông minh

Ứng dụng web lập dự trù ngân sách theo tháng, gợi ý phân bổ lương, ghi nhận
thu – chi, cảnh báo sắp vượt ngân sách và báo cáo so sánh theo quý / năm. Giao diện đáp ứng, dùng tốt trên cả điện thoại lẫn máy tính.

> **Link chính thức (dùng lâu dài):** https://dangnguyenhuynhhuy-collab.github.io/smart-spend/
>
> Mở link → **tự đăng ký tài khoản** bằng email → dùng ngay.
>
> **Bản live đang chạy ở chế độ Supabase**: dữ liệu lưu trên cloud, đăng nhập ở
> máy này thì máy khác thấy y hệt, không sợ xoá cache trình duyệt mất dữ liệu.
> (Muốn chạy 100% cục bộ thì bỏ trống biến môi trường Supabase khi build —
> xem `supabase/CAU-HUONG.md`.)
>
> Link preview tạm: https://9f5zok8i9vh66.space.mcode.io (đổi URL mỗi lần deploy,
> nên **không** dùng làm link lâu dài).

Chạy được theo **hai chế độ** với cùng một bản build:

| Chế độ | Cách chạy | Dữ liệu lưu ở đâu |
| --- | --- | --- |
| **Local-first** (mặc định) | `npm run dev` / mở bản build tĩnh | LocalStorage + IndexedDB trong máy |
| **Có backend** | `npm run build && npm run server` | SQLite trên server (`server/data/`) |

---

## 1. Chạy dự án

```bash
npm install        # cài thư viện

# --- Chế độ local-first: không cần server ---
npm run dev        # http://localhost:5173

# --- Chế độ có backend thật (Node + SQLite) ---
npm run build      # build giao diện
npm run server     # http://127.0.0.1:8787  (API + giao diện trong 1 tiến trình)

npm test           # 158 unit test cho lớp domain/ (không cần trình duyệt)
npm run test:e2e   # 11 kiểm thử chức năng end-to-end (Playwright)
npm run test:api   # kiểm thử chế độ backend (cần `npm run server`)
npm run test:auth  # kiểm thử API tài khoản (cần `npm run server`)
npm run test:backup # 12 kiểm thử sao lưu / khôi phục giữa hai máy
npm run test:excel # 8 kiểm thử xuất Excel + PWA
```

Lần chạy đầu tiên ứng dụng tự nạp **12 tháng dữ liệu mẫu** để xem ngay mọi
tính năng mà không cần nhập tay.

### Tài khoản người dùng

Ứng dụng **bắt buộc đăng nhập bằng email** trước khi vào. Bạn có thể **tự đăng ký**
ngay trên màn hình đăng nhập — không cần tài khoản App Store / Google Play, không
cần cấu hình gì.

- Mỗi tài khoản có **kho dữ liệu riêng**: LocalStorage (`smart-spend:v1:<id>`)
  và IndexedDB (`smart-spend-<id>`) được tách theo tài khoản, nên hai người dùng
  trên cùng một máy không lẫn tiền của nhau.
- Mật khẩu **không bao giờ lưu dạng rõ**: băm bằng **PBKDF2-SHA256, 150.000 vòng
  lặp** với salt ngẫu nhiên cho mỗi tài khoản.
- Ở chế độ có backend, tài khoản nằm trên server (SQLite) nên **đăng nhập được ở
  mọi thiết bị** và dữ liệu đồng bộ theo tài khoản.
- Ở chế độ local-first (bản deploy tĩnh), tài khoản nằm trên máy người dùng —
  đủ dùng để bảo vệ dữ liệu tài chính, nhưng chưa đồng bộ qua nhiều thiết bị.
  Muốn đồng bộ thì chạy `npm run server` (hoặc deploy server lên host có Node).
- **Chuyển sang máy khác** mà không cần máy chủ: dùng **Sao lưu & khôi phục**
  (mục 4.8). Ở máy mới, mở trang đăng nhập và chọn **“Khôi phục từ bản sao lưu”**
  là vào thẳng ứng dụng, không cần tạo tài khoản mới.

### Công nghệ

| Lớp | Công nghệ |
| --- | --- |
| Giao diện | React 19 + TypeScript 5.9 |
| Build | Vite 8 |
| Styling | Tailwind CSS 4 (token màu bằng CSS variable, hỗ trợ sáng/tối) |
| State | Zustand 5 + `persist` |
| Biểu đồ | Recharts 3 |
| Icon | react-icons (Font Awesome 6) |
| Server | Node 22 + `node:http` + `node:sqlite` — **không phụ thuộc package ngoài** |

---

## 2. Kiến trúc ứng dụng

```
src/
├── types/index.ts              Kiểu dữ liệu nghiệp vụ (mô hình dùng chung)
├── constants/
│   ├── categories.ts           Danh mục mặc định (12 chi + 5 thu)
│   ├── wallets.ts              Ví / nguồn tiền mặc định
│   ├── recurring.ts            Mẫu chi tiêu cố định hằng tháng
│   └── rules.ts                Bộ quy tắc tài chính cá nhân tham khảo
├── lib/
│   ├── date.ts                 Tiện ích tháng / quý / năm
│   ├── format.ts               Định dạng tiền tệ VNĐ
│   ├── calculator.ts           Bộ đánh giá biểu thức (phân tích cú pháp đệ quy)
│   ├── id.ts, cn.ts            Sinh mã, gộp class CSS
├── domain/                     ★ LOGIC NGHIỆP VỤ THUẦN KHIẾT
│   ├── budget.ts               Tổng thu/chi, trạng thái dự trù từng hạng mục
│   ├── salary.ts               ★ Gợi ý phân bổ lương 5–10% / 30%
│   ├── alerts.ts               ★ Cảnh báo sắp hết / vượt ngân sách
│   ├── report.ts               ★ Sắp xếp báo cáo + tổng hợp quý / năm
│   ├── recurring.ts            Nhân bản chi tiêu cố định sang tháng mới
│   ├── auth.ts                 ★ Kiểm tra email / mật khẩu, băm PBKDF2
│   ├── importState.ts          ★ Chuẩn hoá dữ liệu JSON khi nhập (chống sập app)
│   ├── backup.ts               ★ Định dạng & đọc tệp sao lưu (thuần khiết)
│   ├── xlsx.ts                 ★ Ghi tệp .xlsx theo chuẩn OOXML (thuần khiết)
│   ├── excelReport.ts          ★ Dựng nội dung báo cáo Excel (thuần khiết)
│   └── selectors.ts            Hook gom phép tính cho component
├── services/
│   ├── auth.ts                 ★ Đăng ký / đăng nhập: tài khoản máy ⇄ server ⇄ Supabase
│   ├── backup.ts               ★ Tạo / khôi phục tệp sao lưu (tài khoản + dữ liệu)
│   ├── excelExport.ts          Tải file .xlsx xuống máy
│   ├── supabase.ts             ★ Supabase: Auth (GoTrue) + dữ liệu (PostgREST)
│   ├── session.ts              Lưu token phiên + header Authorization
│   ├── storage.ts              ★ Tầng lưu trữ: Supabase → REST API → LocalStorage
│   ├── attachmentStore.ts      Lưu ảnh: IndexedDB ⇄ API (chỉ còn cho bản sao lưu cũ)
│   └── seed.ts                 ★ Dữ liệu mẫu 12 tháng
├── store/
│   ├── useAppStore.ts          Store trung tâm + persist (tự chọn storage)
│   └── bootstrap.ts            Nạp dữ liệu mẫu lần đầu
├── components/
│   ├── ui/                     Button, Card, Modal, Field, Badge, ProgressBar…
│   ├── layout/AppShell.tsx     Sidebar (desktop) + tab bar (mobile)
│   └── calculator/             Bàn phím máy tính toán
├── lib/
│   ├── zip.ts                  ★ Ghi tệp ZIP (thuần khiết) — nền tảng cho .xlsx
│   └── installPrompt.ts        Hook cài ứng dụng ra màn hình chính (PWA)
└── features/
    ├── auth/                   ★ Màn hình đăng nhập / đăng ký
    ├── dashboard/              Tổng quan
    ├── transactions/           Giao dịch + hộp thoại nhập giao dịch
    ├── budget/                 Dự trù + chi tiêu cố định
    ├── salary/                 Hộp thoại gợi ý phân bổ lương
    ├── alerts/                 Trung tâm cảnh báo
    ├── reports/                Báo cáo tháng / quý / năm
    └── settings/               Cài đặt, quản lý danh mục, xuất – nhập dữ liệu

server/
├── index.js                    REST API + phục vụ bản build (node:http thuần)
├── auth.js                     Băm mật khẩu + phiên (node:crypto)
└── db.js                       Lớp truy cập SQLite (node:sqlite)

supabase/
└── schema.sql                  6 bảng + Row Level Security (chạy trong SQL Editor)

public/
├── manifest.webmanifest        Cấu hình PWA (tên, biểu tượng, lối tắt)
├── sw.js                       Service worker: cache vỏ app, chạy offline
└── icon-*.png, favicon.svg     Biểu tượng 192 / 512 / maskable / apple-touch

scripts/
├── domain.test.ts              158 unit test cho src/domain + src/lib
├── e2e.py                      11 kiểm thử end-to-end (chế độ local)
├── backup_e2e.py               12 kiểm thử sao lưu / khôi phục giữa hai máy
├── excel_e2e.py                8 kiểm thử xuất Excel + PWA
├── fab_clear_test.py           5 kiểm thử nút nổi không che nút Xoá (mobile)
├── api_e2e.py                  Kiểm thử chế độ backend (SQLite) + đăng nhập
├── api_auth_test.py            24 kiểm thử API tài khoản (server)
├── auth_e2e.py                 Kiểm thử luồng đăng ký / đăng nhập / đăng xuất
├── shot3.py, shot_mobile.py    Chụp ảnh giao diện desktop / mobile
└── shot_api.py                 Chụp ảnh chế độ backend
```

### Luồng dữ liệu

```
Giao diện (features/)  ──►  store/useAppStore  ──►  persist  ──┬─► LocalStorage
       │                       (hành động nghiệp vụ)              ├─► REST API
       └──►  domain/*  (hàm thuần khiết: budget, salary, alerts,       └─► Supabase
                    │           report, xlsx, excelReport)                 (PostgREST)
                    └──►  services/excelExport  ──► tệp .xlsx tải xuống máy
```

Mọi phép tính nghiệp vụ nằm trong `domain/` dưới dạng **hàm thuần khiết**
(không đọc store, không phụ thuộc DOM) nên có thể kiểm thử bằng unit test hoặc
chuyển lên server mà không phải viết lại.

---

## 3. Backend (Node + SQLite)

### 3.1 Cơ chế chuyển chế độ

Ứng dụng dùng **một** store zustand, chỉ khác nhau ở tầng lưu trữ:

```ts
storage: createJSONStorage(() =>
  API_ENABLED ? createApiStorage(API_BASE_URL) : localStorage
)
```

- `API_ENABLED = true` khi có biến `VITE_API_URL` **hoặc** khi server tự chèn
  `window.__SMART_SPEND_API__ = ""` vào `index.html`.
- Vì vậy **một bản build duy nhất** chạy được cả hai chế độ:
  mở trực tiếp (local-first) hoặc phục vụ qua `npm run server` (có SQLite).
- Logic nghiệp vụ **không đổi một dòng** khi chuyển chế độ.

### 3.2 REST API

| Method | Đường dẫn | Ý nghĩa |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Tạo tài khoản mới → trả `{ user, token }` |
| `POST` | `/api/auth/login` | Đăng nhập → trả `{ user, token }` |
| `POST` | `/api/auth/logout` | Huỷ phiên hiện tại |
| `GET` | `/api/auth/me` | Thông tin tài khoản đang đăng nhập |
| `GET` | `/api/finance-state` | Đọc toàn bộ trạng thái |
| `PUT` | `/api/finance-state` | Ghi toàn bộ trạng thái |
| `DELETE` | `/api/finance-state` | Xoá trạng thái |
| `GET` | `/api/attachments` | Danh sách ảnh (metadata) |
| `POST` | `/api/attachments` | Upload ảnh (JSON + base64) |
| `GET` | `/api/attachments/:id` | Tải ảnh (binary) |
| `DELETE` | `/api/attachments/:id` | Xoá ảnh |
| `GET` | `/api/health` | Kiểm tra server |

### 3.3 Supabase (đồng bộ nhiều máy, không cần tự làm server)

Ngoài chế độ server Node, ứng dụng còn nối được thẳng với **Supabase** — bảng
dữ liệu do Supabase quản lý, đăng nhập bằng Supabase Auth.

```bash
# 1. Tạo project miễn phí tại https://supabase.com
# 2. SQL Editor → New query → dán supabase/schema.sql → Run
# 3. Tạo file .env.local ở thư mục gốc:
cat > .env.local <<'EOF'
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
EOF

# 4. Build lại (Vite tự đọc .env.local)
npm run build
```

- Script tạo bảng: **`supabase/schema.sql`** — gồm 6 bảng (`categories`,
  `wallets`, `budgets`, `transactions`, `recurrings`, `settings`) + **Row Level
  Security**: mỗi người dùng chỉ đọc/ghi được dòng có `user_id = auth.uid()`.
- Client nằm ở `src/services/supabase.ts` — gọi **PostgREST + GoTrue** bằng
  `fetch`, **không thêm thư viện** nào.
- Thứ tự ưu tiên tầng lưu trữ: **Supabase → REST API → LocalStorage**.
- Chỉ dùng **anon key** ở phía trình duyệt, tuyệt đối không dùng
  `service_role` key (key này bypass mọi chính sách bảo mật).

### 3.5 Deploy cố định lên GitHub Pages

Mã nguồn đã sẵn sàng để deploy lên GitHub Pages (miễn phí, URL cố định
vĩnh viễn, ví dụ `https://<tên-bạn>.github.io/smart-spend/`).

- **Workflow sẵn có**: `.github/workflows/deploy.yml` — GitHub Actions build
  rồi đẩy `dist/` lên Pages, tự chạy mỗi lần push vào nhánh `main`.
- **Chạy được ở thư mục con**: `vite.config.ts` dùng `base: './'` nên
  tài nguyên, manifest, service worker đều dùng đường dẫn tương đối — cùng
  một bản build chạy được ở gốc tên miền lẫn ở `/<tên-repo>/`.
- **Bật Supabase trên Pages (tuỳ chọn)**: tạo 2 Secret trong
  *Settings → Secrets and variables → Actions*:
  `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`. Workflow sẽ tự đưa chúng
  vào lúc build. Không tạo thì app vẫn chạy bình thường ở chế độ local-first.
- **Cài đặt Pages**: vào *Settings → Pages → Build and deployment →
  Source → **GitHub Actions*** (thường workflow tự bật, nếu không thì bấm
  chọn một lần).

### 3.4 Lưu ý kỹ thuật

- Ghi xuống server được **gộp lại 300ms** để không gửi quá nhiều request khi
  người dùng thao tác liên tục; khi đóng tab sẽ ghi ngay (sự kiện `pagehide`).
- Chế độ API hydrate **bất đồng bộ**, nên `bootstrapApp()` phải chờ
  `whenHydrated()` trước khi quyết định nạp dữ liệu mẫu — nếu không sẽ ghi đè
  mất dữ liệu đang có trên server.
- Database: `server/data/smart-spend.db` (SQLite, chế độ WAL).
- Mọi endpoint dữ liệu đều **yêu cầu phiên đăng nhập** (header
  `Authorization: Bearer <token>`); không có token thì trả `401`.
- Dữ liệu và ảnh được tách theo `user_id`, nên hai tài khoản trên cùng máy chủ
  không nhìn thấy dữ liệu của nhau.

---

## 4. Tính năng chính

### 4.1 Dự trù ngân sách theo tháng
- Tạo / sửa / xoá dự trù của từng hạng mục trong từng tháng (sửa nhanh ngay trên danh sách).
- Bộ danh mục mặc định dùng được ngay: Ăn uống, Di chuyển, Tiền nhà & Điện nước, Mua sắm,
  Sức khỏe, Giải trí, Tiết kiệm, Học tập, Làm đẹp, Gia đình, Du lịch, Khác + 5 hạng mục thu.
- Thêm / sửa / xoá hạng mục tuỳ ý (chọn màu, biểu tượng, đánh dấu "cần thiết").
- Sao chép nguyên dự trù từ tháng trước.

### 4.2 Chi tiêu cố định hằng tháng
- Mẫu sẵn: tiền thuê nhà, điện, nước, internet, trả góp, bảo hiểm, gym, cưới điện thoại.
- Bật **"Tự động lặp lại"** để hệ thống tự sinh dự trù + giao dịch cho các tháng sau.
- Nút **"Áp dụng chi tiêu cố định"** nhân bản toàn bộ mẫu vào tháng đang chọn.

### 4.3 Gợi ý phân bổ theo lương
- Ghi nhận khoản thu thuộc hạng mục **Lương** → ứng dụng tự mở hộp thoại gợi ý.
- Tiết kiệm **5% – 10%** (chọn nhanh 5% / 7,5% / 10% hoặc tự chỉnh bằng thanh trượt).
- Chi tiêu cần thiết **30%** (tự chỉnh được).
- Phần còn lại cho chi tiêu linh hoạt — phân bổ theo tỷ lệ dự trù sẵn có, nếu chưa có thì chia đều.
- Bảng tham khảo các quy tắc quản lý tài chính cá nhân (50/30/20, 70/20/10, 60/20/20, 40/20/40).
- Áp dụng vào dự trù theo chế độ **ghi đè** hoặc **cộng dồn**.

### 4.4 Ghi nhận Thu – Chi
- Chọn loại (Chi / Thu), hạng mục, ví, ngày, ghi chú.
- **Bàn phím máy tính toán** tích hợp ngay trong ô nhập tiền: `+`, `−`, `×`, `÷`, `%`,
  ngoặc, xoá số, áp dụng kết quả — hỗ trợ thêm bàn phím vật lý trên desktop.
- Form gọn: **không còn bước đính kèm ảnh hoá đơn** — chỉ cần số tiền, hạng mục,
  ví và ngày là xong. (Dữ liệu ảnh cũ vẫn còn trong kho, không bị mất.)

### 4.5 Cảnh báo ngân sách
- Theo dõi tỷ lệ đã chi / dự trù của từng hạng mục trong tháng.
- Ngưỡng cảnh báo tuỳ chỉnh được (mặc định cảnh báo ở 80%, vượt ở 100%).
- Biểu hiện đầy đủ: banner nổi bật trên Tổng quan, huy hiện cảnh báo tại hạng mục,
  và Trung tâm cảnh báo riêng.

### 4.7 Tài khoản & đồng bộ dữ liệu
- **Bắt buộc đăng nhập** bằng email + mật khẩu; có thể **tự đăng ký** ngay trên màn hình.
- Mật khẩu băm **PBKDF2-SHA256 / 150.000 vòng lặp** với salt riêng cho từng tài khoản,
  dùng so sánh thời gian hằng số; không bao giờ lưu dạng rõ.
- Mỗi tài khoản một kho dữ liệu riêng (LocalStorage + IndexedDB tách theo id).
- Ở chế độ có backend: tài khoản nằm trên SQLite, **đăng nhập ở mọi thiết bị**,
  dữ liệu đồng bộ theo tài khoản; phiên đăng nhập có hạn 30 ngày.

### 4.9 Xuất Excel (.xlsx)
- Ở **Cài đặt → Dữ liệu**, chọn kỳ (**Theo tháng** / **Theo năm**) rồi bấm
  **Tải file .xlsx**.
- File xuất ra có **4 sheet**: *Tổng quan* (thu / chi / còn lại), *Giao dịch*,
  *Dự trù* (dự trù vs thực chi) và *Tổng hợp* theo hạng mục.
- Số tiền ghi dạng **số thật** (có dấu `−` cho khoản chi) nên cộng / vẽ biểu đồ
  ngay trong Excel, Google Sheets hay LibreOffice.
- Không dùng thư viện: bộ ghi tệp **ZIP** và định dạng **OOXML** được viết tay
  (`src/lib/zip.ts` + `src/domain/xlsx.ts`), hàm thuần khiết nên unit test được.

### 4.10 Cài ứng dụng ra màn hình chính (PWA)
- Có **manifest** + **service worker** → ứng dụng cài được như app thật trên
  Android / Chrome, mở toàn màn hình, có biểu tượng riêng.
- Vẫn dùng được khi **mạng yếu / mất mạng** (service worker cache sẵn vỏ app).
- Nút **Cài ứng dụng** nằm ở Cài đặt → Ứng dụng; iOS hiện hướng dẫn
  “Chia sẻ → Thêm vào Màn hình chính”.
- Có **lối tắt** khi bấm giữ biểu tượng: Giao dịch mới / Dự trù / Báo cáo.

### 4.8 Sao lưu & khôi phục (chuyển sang máy khác)
- **Xuất bản sao lưu đầy đủ** (Cài đặt → Sao lưu & khôi phục): một tệp JSON chứa
  **tài khoản** (email + salt + hash mật khẩu) và **toàn bộ dữ liệu tài chính**
  (kèm ảnh đính kèm còn sót lại trong kho, mã hoá base64).
- **Khôi phục** được thực hiện ngay trên **màn hình đăng nhập** — đúng tình huống
  khi bạn vừa mở ứng dụng trên máy mới và chưa có tài khoản nào ở đó.
  Khôi phục xong là vào thẳng ứng dụng, **không cần biết mật khẩu cũ**.
- Tệp sao lưu chứa thông tin đăng nhập nên **phải giữ kín** — ai có tệp là đăng
  nhập được vào tài khoản đó (giao diện có cảnh báo ngay dưới nút bấm).
- Ở chế độ có backend, tệp sao lưu kèm luôn token phiên nên khôi phục xong đăng
  nhập lại được ngay trên máy mới.

### 4.6 Báo cáo
- **Tháng**: tổng thu, tổng chi, tiết kiệm thực tế, chênh lệch so với dự trù;
  sắp xếp danh sách theo **Khoản chi (hạng mục)** hoặc **Ngày tháng**, tăng / giảm dần.
- **Quý**: bảng và biểu đồ so sánh Q1 – Q4.
- **Năm**: bảng và biểu đồ so sánh 12 tháng.

---

## 5. Ghi chú kỹ thuật

- Mọi chú thích trong mã viết bằng **tiếng Việt**.
- Nút nổi “Thêm giao dịch” (mobile) và “Thêm giao dịch” (desktop) đều là
  `position: fixed` ở góc phải dưới — lề dưới của vùng nội dung được nới rộng
  theo chiều cao nút nổi để **không bao giờ che nút Sửa / Xoá** ở hàng cuối.
- Các hàng / cột dùng flex đều có `min-w-0` để không tràn ngang trên mobile
  (viewport 390px không bị tràn).
- Biểu đồ Recharts dùng màu theo CSS variable nên tự đổi theo chế độ sáng / tối.
- Phép tính phần trăm theo đúng quy ước máy tính iOS / Android / Excel:
  `200 + 10%` = **220** (10% của 200), không phải 200,1.
