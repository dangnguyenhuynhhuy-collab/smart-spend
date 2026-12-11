# SUPABASE CHO SMART SPEND — ĐÃ CÀI XONG

> **Trạng thái: đã bật và đã kiểm chứng.**
> Project: `https://vciyfugujvntudyhyzlr.supabase.co`
> Khoá: publishable key (đã nhúng sẵn trong bản build trên GitHub Pages).
> Kiểm chứng trên chính domain thật: **10/10** — đăng ký/đăng nhập, ghi/đọc/xoá
> trên cả 6 bảng, RLS chặn đúng, và đồng bộ nhiều máy (lần đăng nhập thứ hai
> đọc dữ liệu từ Supabase, không seed lại).

---

## 1. Supabase dùng để làm gì

Ứng dụng lưu dữ liệu trên cloud thay vì trong trình duyệt:

- đăng nhập ở máy tính, mở điện thoại là thấy cùng dữ liệu;
- xoá cache / cài lại trình duyệt cũng không mất giao dịch;
- mỗi tài khoản một kho riêng, không lẫn tiền của nhau (Row Level Security).

Nếu không muốn dùng cloud, cứ bỏ trống 2 biến môi trường khi build — app tự
chạy ở chế độ local-first như cũ (dữ liệu nằm trong máy, có nút sao lưu /
khôi phục JSON để chuyển máy).

---

## 2. Cấu trúc project

| Mục | Nội dung |
| --- | --- |
| Project URL | `https://vciyfugujvntudyhyzlr.supabase.co` |
| Publishable key | `sb_publishable_...` (an toàn để đưa vào trình duyệt) |
| Bảng dữ liệu | `categories`, `wallets`, `budgets`, `transactions`, `recurrings`, `settings` |
| Bảo mật | RLS bật trên cả 6 bảng, điều kiện `auth.uid() = user_id` |
| Script tạo bảng | `supabase/schema.sql` (đã chạy xong) |

Mã nguồn phía app: `src/services/supabase.ts` (client PostgREST + GoTrue tự viết,
không thêm thư viện), `src/services/storage.ts` (chọn tầng lưu trữ), `src/services/auth.ts`
(đăng ký / đăng nhập).

---

## 3. Hai điều rất quan trọng về email

### 3.1. Phải TẮT “Confirm email”

Vào **Authentication → Providers → Email** → tắt **Confirm email** → **Save**.

Lý do: dịch vụ SMTP miễn phí của Supabase chỉ gửi được **rất ít email/giờ**
(lỗi `over_email_send_rate_limit`). Nếu để bật xác nhận email thì mỗi lần
đăng ký đều tốn một suất gửi email, và sau vài lượt sẽ bị chặn — người dùng
không đăng ký được nữa.

Tắt đi thì đăng ký xong vào thẳng app, không cần mở hộp thư.

### 3.2. Nếu vẫn muốn bật xác nhận email

App hiển thị: *“Đã tạo tài khoản. Hãy vào email xác nhận rồi quay lại đăng nhập.”*
Nhưng nhớ giới hạn 2 email/giờ nhé.

---

## 4. Build lại bản có Supabase

```bash
cat > .env.local <<'EOF'
VITE_SUPABASE_URL=https://vciyfugujvntudyhyzlr.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
EOF

npm run build
python3 scripts/deploy_pages.py     # đẩy lên nhánh gh-pages
rm -f .env.local
```

`VITE_SUPABASE_ANON_KEY` và `VITE_SUPABASE_PUBLISHABLE_KEY` là hai tên
tương đương — đặt tên nào cũng được.

> ⚠ File `.env.local` đã nằm trong `.gitignore`, khoá **không** được commit
> lên git. Publishable key vốn dành cho trình duyệt nên không sao, nhưng cứ
> để ngoài repo cho gọn.

---

## 5. Kiểm chứng

```bash
# Kiểm tra toàn bộ đường đi dữ liệu (tự tạo hộp thư tạm, đăng ký, xác nhận,
# ghi/đọc/xoá trên 6 bảng, dọn sạch)
python3 scripts/verify_supabase.py --url https://vciyfugujvntudyhyzlr.supabase.co --key sb_publishable_...

# Kiểm thử trên chính domain GitHub Pages
python3 scripts/live_supabase_test.py https://dangnguyenhuynhhuy-collab.github.io/smart-spend/ <email> <matkhau>
```

---

## 6. Chuyển dữ liệu đang có trong máy lên Supabase

1. Trên bản cũ (local-first): **Cài đặt → Dữ liệu → Xuất bản sao lưu đầy đủ**
   → có file JSON.
2. Trên bản mới (đã bật Supabase): màn hình đăng nhập → **Khôi phục từ bản
   sao lưu** → chọn file đó.
3. Dữ liệu được ghi lên Supabase, xem thấy ở mọi thiết bị.

---

## 7. An toàn

| Mã | Mức độ | Dùng ở đâu |
| --- | --- | --- |
| `sb_publishable_...` | **An toàn** để đưa vào trình duyệt | App dùng khoá này |
| `sb_secret_...` / `service_role` | **TUYỆT ĐỐI KHÔNG** đưa vào web | Chỉ dùng ở server |

Mọi bảng đều bật Row Level Security: mỗi tài khoản chỉ đọc/ghi được dòng có
`user_id = auth.uid()`, tức là dữ liệu của chính họ — dù chung khoá công khai
thì cũng không thấy dữ liệu của nhau.

---

## 8. Lưu ý vận hành

- **Project miễn phí bị tạm dừng sau 1 tuần không dùng.** Lần sau mở dashboard
  sẽ có nút **Restore** — bấm một cái là sống lại. Mở app định kỳ vài lần
  trong tuần để không bị treo.
- Gói Free: 500 MB database, 1 GB file, 5 GB egress/tháng — dư sức cho dữ liệu
  chi tiêu cá nhân.
- Muốn xem dữ liệu trực tiếp: dashboard → **Table Editor** hoặc
  **SQL Editor** → `select count(*) from transactions;`
