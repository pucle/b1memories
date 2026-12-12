# Kỷ yếu điện tử

Dự án gồm **ba phần tách bạch**, mỗi phần chạy ở một nơi và chỉ có MỘT trang chủ:

| Phần | Thư mục | Chạy ở đâu | Vai trò |
|---|---|---|---|
| **Web** (trang chủ, các trang, `/admin/`) | `frontend/` | Firebase Hosting | Giao diện người xem và trang quản trị |
| **API** (dữ liệu, ảnh, đăng nhập) | `backend/` | Render, service tên `kyyeu-api` | Không có trang chủ; trang `/` của nó chỉ báo "máy chủ API đang chạy" |
| **Database** | (dịch vụ ngoài) | Neon | Lưu mọi dữ liệu và ảnh |

Hai thư mục khác **không dùng khi triển khai**: `experimental/` (bản Next.js thử nghiệm, chưa kiểm thử) và `deploy-alternatives/` (cấu hình phụ).

## Đọc gì tiếp
- Triển khai từng bước: **`DEPLOY.md`**
- Cách dùng trang quản trị và các tính năng: **`docs/ADMIN.md`**

## Chạy thử trên máy (tất cả trong một)
Chế độ này cho backend phục vụ luôn giao diện web để bạn xem thử, không dùng khi triển khai thật. Cần Python 3.11.

PowerShell
```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:SERVE_WEB = "1"
$env:CLASS_ADMIN_PASSWORD = "doi-mat-khau-cua-ban"
uvicorn main:app --port 8000
```
cmd
```bat
cd backend
python -m venv .venv
.venv\Scripts\activate.bat
pip install -r requirements.txt
set SERVE_WEB=1
set CLASS_ADMIN_PASSWORD=doi-mat-khau-cua-ban
uvicorn main:app --port 8000
```
Git Bash
```bash
cd backend
python -m venv .venv
source .venv/Scripts/activate
pip install -r requirements.txt
export SERVE_WEB=1
export CLASS_ADMIN_PASSWORD="doi-mat-khau-cua-ban"
uvicorn main:app --port 8000
```
Mở http://localhost:8000 (web) và http://localhost:8000/admin/ (quản trị). Không đặt `DATABASE_URL` thì dùng SQLite tại `backend/class.db`.

## Biến môi trường của API (backend)
| Biến | Ý nghĩa |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối Neon. Bỏ trống = dùng SQLite trên máy |
| `CLASS_ADMIN_PASSWORD` | Mật khẩu quản trị cho lần chạy đầu tiên (đổi về sau trong trang quản trị) |
| `ALLOWED_ORIGINS` | Địa chỉ web được phép gọi API, ví dụ `https://ten-du-an.web.app` |
| `CROSS_SITE` | `1` khi web và API khác địa chỉ (Firebase + Render) |
| `COOKIE_SECURE` | `1` khi chạy qua HTTPS |
| `WEB_URL` | Địa chỉ trang web chính, chỉ để trang `/` của API chỉ đường |
| `SERVE_WEB` | `1` = backend phục vụ luôn giao diện (chỉ dùng khi chạy thử hoặc chỉ có một máy chủ) |

## Sao lưu và khôi phục
Quản trị > Sao lưu tải về file `.zip`. Khôi phục: trong thư mục `backend` chạy `python restore_backup.py class-backup-AAAA-MM-DD.zip` (đặt `DATABASE_URL` nếu khôi phục vào Neon). Chuyển từ SQLite cũ sang Neon: `python migrate_to_neon.py`.
