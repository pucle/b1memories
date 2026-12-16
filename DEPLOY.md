# Triển khai: Supabase (Postgres) + Render (API) + Firebase (web) + Backblaze (tệp)

Làm theo đúng thứ tự. Tên gọi dùng xuyên suốt: **API** = service `kyyeu-api` trên Render, **Web** = site trên Firebase Hosting.

## 1. Database (Supabase Postgres)
1. Tạo project trên supabase.com. Trên Windows (không có IPv6 ổn định) dùng **connection pooler** IPv4, cổng 6543, user `postgres.PROJECT_REF`, thêm `?sslmode=require`.
   Ví dụ: `postgresql://postgres.xxxx:MAT_KHAU@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres?sslmode=require`.
   Trong mật khẩu, ký tự `@` phải viết `%40`. Host `db.xxxx.supabase.co` thường chỉ có IPv6 nên máy Windows hay lỗi DNS.
2. Chuyển dữ liệu từ Neon (giữ nguyên ID): trên máy, trong `backend/`:

```
set SOURCE_DATABASE_URL=postgresql://...neon.tech/neondb?sslmode=require
set DATABASE_URL=postgresql://postgres.xxxx:MAT_KHAU@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres?sslmode=require
python migrate_pg.py
```

## 1b. Lưu tệp trên Backblaze B2 (khuyến nghị)
Postgres giữ **bảng và ID**. Backblaze B2 giữ **ảnh/video/nhạc**. Ảnh công khai: trình duyệt tải thẳng từ B2.

Bucket mặc định: `b1memories` (private). Trên Render thêm: `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET=b1memories`. Deploy xong, vào Quản trị > Tệp & dung lượng > **Chuyển tệp Neon → Backblaze**.

## 2. API (Render)
1. Đẩy toàn bộ thư mục dự án lên GitHub.
2. Render > **New > Blueprint** > chọn repo. Render đọc `render.yaml` và tạo MỘT service tên `kyyeu-api`.
3. Điền các biến Render hỏi: `DATABASE_URL` (chuỗi Supabase, có `sslmode=require`), `CLASS_ADMIN_PASSWORD` (mật khẩu quản trị), `ALLOWED_ORIGINS` và `WEB_URL` (điền sau bước 3 cũng được, xem dưới).
4. Deploy xong, mở địa chỉ `https://kyyeu-api-xxxx.onrender.com`. Bạn sẽ thấy một trang ngắn "Máy chủ API của Kỷ yếu điện tử". Đó là đúng, API không có trang chủ.
5. Kiểm tra `https://kyyeu-api-xxxx.onrender.com/healthz` trả `{"ok": true}`.

## 3. Web (Firebase Hosting)
1. Mở `frontend/config.js`, sửa thành địa chỉ API ở bước 2:
   `window.API_BASE='https://kyyeu-api-xxxx.onrender.com';`
   **Quên bước này thì web chạy nhưng không có dữ liệu.**
2. Cài Firebase CLI, `firebase login`, rồi `firebase init hosting` nếu chưa có dự án (chọn dự án của bạn, giữ nguyên `firebase.json` sẵn có).
3. Chạy `firebase deploy --only hosting`. Lấy địa chỉ web, ví dụ `https://ten-du-an.web.app`.
4. Quay lại Render > `kyyeu-api` > Environment, điền:
   - `ALLOWED_ORIGINS` = `https://ten-du-an.web.app,https://ten-du-an.firebaseapp.com`
   - `WEB_URL` = `https://ten-du-an.web.app`
   rồi để Render deploy lại.

## 4. Dùng thử
- Mở Web, mở `/admin/`, đăng nhập `admin` với `CLASS_ADMIN_PASSWORD`. Việc nên làm đầu tiên nằm trong `docs/ADMIN.md`.
- Cập nhật giao diện về sau: sửa mã trong `frontend/` rồi `firebase deploy --only hosting`. Cập nhật backend: đẩy mã lên GitHub, Render tự deploy.

## Lỗi thường gặp
| Hiện tượng | Nguyên nhân |
|---|---|
| Web hiện nội dung mẫu "DEMO", admin báo lỗi mạng | `frontend/config.js` chưa trỏ tới địa chỉ API, hoặc `ALLOWED_ORIGINS` chưa khớp địa chỉ web |
| Mở địa chỉ Render thấy "Máy chủ API" thay vì trang chủ | Đúng thiết kế. Trang chủ nằm ở địa chỉ Firebase |
| Lần đầu mở sau lúc vắng khách rất chậm | Gói Free của Render có thể tự ngủ, vài giây đầu sẽ chậm |
| Đăng nhập admin sai dù đúng mật khẩu | Mật khẩu đang dùng được lưu trong bảng `users`; `CLASS_ADMIN_PASSWORD` chỉ tạo mật khẩu khi bảng chưa có admin. Sau khi chuyển sang Supabase, kiểm tra Render đang dùng đúng `DATABASE_URL` và mật khẩu `CLASS_ADMIN_PASSWORD` đã nhập có trùng với mật khẩu ban đầu trên database. Nếu cần đặt lại, dùng SQL Editor của **Supabase**: `DELETE FROM users;` rồi khởi động lại service để tạo admin mới từ `CLASS_ADMIN_PASSWORD`. Thao tác này xóa các phiên đăng nhập hiện có. |
| Ảnh xem trước khi chia sẻ link lên Facebook chỉ là thẻ chung | Trang tĩnh trên Firebase không chèn được ảnh theo từng trang. Muốn có, chạy một máy chủ duy nhất với `SERVE_WEB=1` (xem `deploy-alternatives/`) |

## Chỉ có một máy chủ (không dùng Firebase)
Đặt `SERVE_WEB=1` trên Render, để trống `frontend/config.js`, bỏ `CROSS_SITE` và `ALLOWED_ORIGINS`. Khi đó địa chỉ Render là cả web lẫn API, có ảnh xem trước khi chia sẻ link.
