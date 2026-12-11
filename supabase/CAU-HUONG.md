# CÀI SUPABASE CHO SMART SPEND — LÀM THEO 4 BƯỚC

Smart Spend đã có sẵn toàn bộ phần kết nối Supabase:
`supabase/schema.sql` (6 bảng + Row Level Security) và
`src/services/supabase.ts` (client PostgREST + GoTrue, không thêm thư viện).

Bạn chỉ cần tạo project miễn phí và gửi lại 2 giá trị, phần còn lại tôi làm.

---

## BƯỚC 1 — Tạo project (khoảng 2 phút)

1. Vào **https://supabase.com/dashboard** → bấm **New project**.
2. Điền:
   - **Organization**: chọn organization có sẵn (hoặc tạo mới, miễn phí).
   - **Name**: `smart-spend`
   - **Database Password**: đặt mật khẩu ngẫu nhiên → **bấm "Generate a password"**
     và lưu lại (chỉ hiện 1 lần).
   - **Region**: chọn gần bạn nhất, ví dụ **Singapore**.
   - **Plan**: **Free**.
3. Bấm **Create new project**, đợi vài phút.

## BƯỚC 2 — Tắt xác nhận email (để đăng ký là vào được ngay)

1. Menu trái → **Authentication** → **Providers** → **Email**.
2. Tắt nút **Confirm email**.
3. Bấm **Save**.

> Bật/tắt này chỉ ảnh hưởng việc đăng ký có phải vào hộp thư hay không.
> Bạn có thể bật lại bất cứ lúc nào.

## BƯỚC 3 — Tạo bảng dữ liệu

1. Menu trái → **SQL Editor** → **New query**.
2. Mở file `supabase/schema.sql` trong mã nguồn, **copy toàn bộ**, **dán** vào ô SQL.
3. Bấm **Run** → phải báo thành công, không có lỗi đỏ.

## BƯỚC 4 — Lấy 2 giá trị và gửi tôi

Có 2 cách lấy, cách nào cũng được:

**Cách 1 — nhanh nhất:** menu trái → **Connect** → hộp thoại hiện ra hiển thị
luôn **Project URL** và **publishable key**, bấm biểu tượng copy ở mỗi ô.

**Cách 2:** menu trái → **Project Settings** (biểu tượng bánh răng) → **API Keys**
→ copy **Project URL** và **publishable key**.

> Lưu ý: giao diện mới **không còn** mục riêng "Settings → API"; khoá nằm ở
> **Settings → API Keys**, và khoá cũ (legacy) nằm ở mục **Legacy API Keys**.

Gửi tôi đúng 2 dòng:

```
https://xxxxxxx.supabase.co
sb_publishable_xxxxxxxxxxxx
```

### Khoá nào là khoá nào?

| Tên hiển thị | Dạng giá trị | Dùng được không |
| --- | --- | --- |
| **publishable key** | `sb_publishable_...` | ✅ dùng cái này |
| **anon public** (legacy) | `eyJhbGciOiJIUzI1NiIs...` | ✅ cũng dùng được |
| **secret key** / **service_role** | `sb_secret_...` / `eyJ...role=service_role` | ❌ **TUYỆT ĐỐI KHÔNG gửi** |

Ứng dụng nhận cả khoá mới lẫn khoá cũ — bạn có khoá nào gửi khoá đó.

---

## Sau khi bạn gửi, tôi làm gì

- đặt vào Secrets của repo GitHub (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`),
- build lại và deploy → bản live sẽ lưu dữ liệu trên Supabase,
- đăng nhập được ở mọi máy, không cần file sao lưu nữa.

---

## Thông tin an toàn

| Mã | Mức độ | Dùng ở đâu |
| --- | --- | --- |
| `publishable` / `anon public` | **An toàn** để đưa vào trình duyệt | App dùng khoá này |
| `secret` / `service_role` | **TUYỆT ĐỐI KHÔNG** gửi cho tôi, không đưa vào web | Chỉ dùng ở server |

Mọi bảng đều bật Row Level Security: người dùng chỉ đọc/ghi được dòng có
`user_id = auth.uid()`, tức là dữ liệu của chính họ — dù chung khoá công khai thì
cũng không thấy dữ liệu của nhau.

## Nếu muốn tự làm luôn (không cần gửi tôi)

Tạo file `.env.local` ở thư mục gốc dự án:

```bash
cat > .env.local <<'EOF'
VITE_SUPABASE_URL=https://xxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_xxxxxxxxxxxx
EOF

npm run build
```

Vite tự đọc `.env.local`, không cần sửa thêm dòng code nào.
File `.env.local` đã nằm trong `.gitignore`.
