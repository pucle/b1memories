# Kỷ yếu điện tử của lớp

Frontend: HTML/CSS/JS thuần. Backend: FastAPI. Database: SQLite (file `backend/class.db`, tự tạo).

## Chạy thử (Python 3.11, Windows)

**PowerShell**
```powershell
cd class-web\backend
python -m venv .venv
.venv\Scripts\Activate.ps1      # nếu bị chặn: Set-ExecutionPolicy -Scope Process Bypass
pip install -r requirements.txt
$env:CLASS_ADMIN_PASSWORD = "doi-mat-khau-cua-ban"
uvicorn main:app --port 8000
```
**cmd**
```bat
cd class-web\backend
python -m venv .venv
.venv\Scripts\activate.bat
pip install -r requirements.txt
set CLASS_ADMIN_PASSWORD=doi-mat-khau-cua-ban
uvicorn main:app --port 8000
```
**Git Bash**
```bash
cd class-web/backend
python -m venv .venv
source .venv/Scripts/activate
pip install -r requirements.txt
export CLASS_ADMIN_PASSWORD="doi-mat-khau-cua-ban"
uvicorn main:app --port 8000
```
Mở http://localhost:8000. Đăng nhập bằng nút **Quản trị** ở cuối trang: tài khoản `admin`, mật khẩu là `CLASS_ADMIN_PASSWORD`
(nếu không đặt, mật khẩu ngẫu nhiên được in ra terminal lần chạy đầu).

## Bảo mật đã có
- Mật khẩu băm scrypt + salt; phiên đăng nhập lưu dạng băm SHA-256, cookie HttpOnly + SameSite=Lax
- Chống CSRF bằng header bắt buộc `X-Requested-With`; giới hạn tần suất đăng nhập, lưu bút, thư
- Truy vấn SQL tham số hóa; giao diện chỉ dùng `textContent` (chống XSS); CSP, nosniff, chống nhúng iframe
- Upload ảnh: kiểm tra nội dung thật (JPG/PNG/WebP), tối đa 6 MB, tên file ngẫu nhiên
- Lưu bút phải được duyệt; nội dung thư hộp thời gian không rời server trước ngày mở

## Khi đưa lên mạng
Chạy sau HTTPS (Caddy/Nginx/Cloudflare) và đặt `COOKIE_SECURE=1`. Sao lưu `class.db` và thư mục `uploads/` định kỳ.

## Tính năng bổ sung
- Quản trị > **Thông tin lớp**: tên lớp (hiện trên nhãn vở), câu giới thiệu, ngày ra trường (bộ đếm ở trang đầu), link 2 page Facebook
- **Câu chuyện lớp**: quote kinh điển và câu chuyện, quản lý ở mục Quản trị
- Ảnh đại diện thành viên, chú thích cho ảnh, xem ảnh lớn có nút trước/sau và phím mũi tên
- Nút "Lật ngẫu nhiên một kỷ niệm"; bấm nhãn vở 5 lần để thấy điều bất ngờ
- Database cũ tự nâng cấp khi chạy lại, không mất dữ liệu

## Dùng Neon (Postgres) thay cho SQLite
Backend tự chọn database: **có biến `DATABASE_URL` thì dùng Neon, không có thì dùng SQLite**. Khi dùng Neon, ảnh cũng lưu trong database
(trang quản trị tự thu nhỏ ảnh còn tối đa 1600px trước khi tải lên), nên không cần ổ đĩa của máy chủ.

1. Vào neon.com, tạo project (chọn khu vực Singapore nếu có), copy chuỗi kết nối **pooled** (host có `-pooler`), dạng
   `postgresql://user:pass@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`.
2. Chạy thử trên máy:

**PowerShell**
```powershell
cd class-web\backend
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:DATABASE_URL = "postgresql://...chuoi-ket-noi-neon..."
$env:CLASS_ADMIN_PASSWORD = "mat-khau-cua-ban"
uvicorn main:app --port 8000
```
**cmd**
```bat
cd class-web\backend
.venv\Scripts\activate.bat
pip install -r requirements.txt
set DATABASE_URL=postgresql://...chuoi-ket-noi-neon...
set CLASS_ADMIN_PASSWORD=mat-khau-cua-ban
uvicorn main:app --port 8000
```
**Git Bash**
```bash
cd class-web/backend
source .venv/Scripts/activate
pip install -r requirements.txt
export DATABASE_URL="postgresql://...chuoi-ket-noi-neon..."
export CLASS_ADMIN_PASSWORD="mat-khau-cua-ban"
uvicorn main:app --port 8000
```
3. **Đã có dữ liệu SQLite cũ?** Giữ nguyên `DATABASE_URL` như trên rồi chạy một lần: `python migrate_to_neon.py` (chép bảng và ảnh sang Neon, chạy lại cũng không bị trùng).
4. Muốn quay lại SQLite: bỏ biến `DATABASE_URL`.

Lưu ý: gói Free của Neon có giới hạn dung lượng và thời gian khôi phục (xem trang gói của Neon), database tự ngủ khi vắng truy cập nên lần mở đầu có thể chậm vài giây.
Hãy tự sao lưu định kỳ bằng `pg_dump` với chuỗi kết nối **direct** (không có `-pooler`).

## Đưa lên Render (dùng Neon)
1. Đẩy `class-web` lên GitHub. Render Dashboard > **New > Blueprint** > chọn repo (file `render.yaml`).
2. Khi được hỏi, nhập `DATABASE_URL` (chuỗi Neon pooled) và `CLASS_ADMIN_PASSWORD`.
3. Deploy xong, mở link Render cấp, bấm **Quản trị** ở cuối trang. Giữ 1 instance. Gói Free của Render tự "ngủ" khi vắng khách, lần mở đầu sẽ chậm.

Muốn chạy SQLite trên Render thay vì Neon: dùng `render.disk-sqlite.yaml` (cần gói trả phí vì phải có ổ đĩa bền).

## Giao diện "Analog Summer"
Trang chủ `/` và các trang `/film-roll/`, `/the-cast/`, `/letters/` dùng chung `analog.css` và `analog.js` (HTML/CSS/JS thuần, đọc dữ liệu từ API sẵn có). Bản cũ (vở học trò) vẫn còn ở `/classic/`.
- **Thêm ảnh, thành viên, thông tin lớp:** mở `/classic/#admin` (hoặc nút Quản trị ở chân trang), đăng nhập, dùng các biểu mẫu. Nhóm ảnh nên đặt tên: Everyday, School Days, Events, Friends, Behind the Scenes.
- **Đổi tên lớp, ngày ra trường:** mục "Thông tin lớp" trong Quản trị; niên khóa trên bìa lấy từ năm của ngày ra trường.
- Khi chưa có dữ liệu, trang hiện khung **DEMO** (có nhãn rõ) để thay thế sau.
- Đổi màu/chữ: sửa biến ở đầu `analog.css`.

## Giao diện Next.js (thư mục `web/`)
Giao diện chính dùng **Next.js 14 (App Router) + TypeScript + Tailwind CSS 3 + GSAP (ScrollTrigger)**, lấy dữ liệu từ backend FastAPI qua rewrite (`/api`, `/uploads`, `/classic` đều đi qua Next nên cùng một địa chỉ, cookie đăng nhập hoạt động bình thường).
Các trang: `/`, `/film-roll`, `/chapters`, `/chapters/[slug]`, `/the-cast`, `/letters`. Thư mục `frontend/` cũ vẫn được backend phục vụ như bản dự phòng.

**Chạy local** (cần Node 18.18+ và backend đang chạy ở cổng 8000):

PowerShell
```powershell
D:\Downloads\class-web\web
npm install
$env:BACKEND_URL = "http://localhost:8000"   # có thể bỏ qua, đây là giá trị mặc định
npm run dev
```
cmd
```bat
cd class-web\web
npm install
set BACKEND_URL=http://localhost:8000
npm run dev
```
Git Bash
```bash
cd class-web/web
npm install
export BACKEND_URL="http://localhost:8000"
npm run dev
```
Mở http://localhost:3000. Build production: `npm run build` rồi `npm start`.

**Chương (Chapters):** đăng nhập Quản trị (`/classic/#admin` hoặc nút Quản trị ở chân trang) > "Thêm chương" (số, tên, phụ đề, thời gian, giới thiệu, câu trích dẫn) > "Gán ảnh vào chương", hoặc chọn chương ngay khi tải ảnh mới. Ảnh đầu tiên của chương làm ảnh bìa. Chưa có chương nào thì trang hiện 5 chương DEMO.

**Render:** `render.yaml` giờ có 2 service: `class-memories` (backend) và `class-web` (Next.js). Khi tạo Blueprint, nhập `BACKEND_URL` của class-web là địa chỉ `https://...onrender.com` của service backend. Người xem vào địa chỉ của class-web.

## Quản lý nội dung (tóm tắt)
Mọi thao tác nằm ở Quản trị (`/classic/#admin`, đăng nhập `admin`):
- **Ảnh:** tên, nhóm (Everyday, School Days, Events, Friends, Behind the Scenes), năm, ngày chụp, địa điểm, chú thích, chương, đánh dấu "ảnh nổi bật" (hiện ở trang chủ). Ảnh tự thu nhỏ còn 1600px khi tải lên.
- **Chương:** thêm chương rồi gán ảnh; **thành viên:** ảnh, biệt danh, giới thiệu, fun fact, quote (hồ sơ riêng ở `/the-cast/...`).
- **Nhạc:** thêm bài hát kèm file MP3/M4A/OGG (tối đa 12 MB, chỉ dùng nhạc bạn được phép) hoặc chỉ link nghe; nhóm theo chương. Nhạc không bao giờ tự phát.
- **Thông tin lớp:** tên lớp, câu giới thiệu, ngày ra trường, đoạn giới thiệu cho trang About, link Facebook.
- Trang mới: `/yearbook` (sách scrapbook lật trang), `/playlists` (cassette), `/about`.

## Cập nhật giao diện (v3)
- Chữ viết tay dùng **Playwrite VN** (kiểu chữ thảo học sinh Việt Nam, đủ dấu tiếng Việt), dự phòng Patrick Hand.
- Giấy và hạt phim được sinh ngay trên trình duyệt ở độ phân giải thật, không dùng ảnh ngoài. Bìa kỷ yếu bọc vải đỏ, chữ nhũ vàng.
- Thêm Class Stories, Guestbook, tìm tên bạn bè, nút Random Memory; bấm bìa kỷ yếu 5 lần để thấy cánh phượng rơi.

## Giao diện v4
- Màn hình chờ: phòng tối đỏ, tên lớp hiện dần như tráng ảnh, đếm khung 01–36 rồi khẩu độ mở ra (có nút Bỏ qua, chỉ hiện một lần mỗi phiên).
- Menu toàn màn hình kiểu phòng chiếu; nền giấy tông ấm; dải phim chạy nối các phần của trang; bìa có ánh đèn theo chuột, tia nắng, bụi vàng, thị sai khi cuộn.
- Trang `/chapters/` (dòng thời gian) và `/chapter/?s=...` chạy được ngay trong bản backend, không cần Next.js.

## Trang bổ sung trong bản backend
`/yearbook/` (sách scrapbook lật trang), `/playlists/` (cassette, nhạc không tự phát), `/about/`. Quản trị có thêm mục **Sửa ảnh** (đổi tên, chú thích, nhóm, địa điểm, ngày chụp, đánh dấu nổi bật, thứ tự ưu tiên; ô nào để trống thì giữ nguyên).

## Phòng kín, video, sửa nội dung, màu chủ đạo
- **Phòng kín (`/secret/`):** quản trị đặt **mã lớp** (Quản trị > Mã lớp). Ảnh hoặc câu chuyện đánh dấu "Bí mật" chỉ hiện trong Phòng kín cho người nhập đúng mã (nhập sai quá 6 lần trong 5 phút sẽ bị chặn tạm). File ảnh/video bí mật cũng không tải được nếu chưa nhập mã. Để trống mã = tắt Phòng kín. Đây là mã dùng chung cho cả lớp, không phải tài khoản riêng từng người.
- **Video ngắn:** khi tải ảnh có thể kèm video MP4/WebM (tối đa 15 MB); nếu không chọn ảnh thì ảnh bìa tự lấy từ khung hình của video. Khung phim hiện nút play, bấm để xem trong khung xem lớn.
- **Sửa nội dung:** Quản trị có thêm mục sửa chương, thành viên, bài hát, ảnh (ô nào để trống thì giữ nguyên).
- **Màu chủ đạo:** Quản trị > Thông tin lớp > "Màu chủ đạo" (ví dụ `#C0392B`) để khớp màu logo lớp. Toàn bộ tông đỏ (bìa kỷ yếu, nhấn, sáp niêm phong) đổi theo.
- **Yearbook:** kéo thả được các tấm polaroid trên trang; bấm vẫn mở ảnh lớn.

## Sao lưu và hiệu năng
- **Sao lưu:** Quản trị > Sao lưu > "Tải bản sao lưu (.zip)" gồm toàn bộ dữ liệu, ảnh, video, nhạc và mã lớp (giữ file này ở nơi an toàn, nên tải định kỳ). Khôi phục vào SQLite hoặc Neon: `python restore_backup.py class-backup-AAAA-MM-DD.zip` trong thư mục `backend` (đặt `DATABASE_URL` nếu khôi phục vào Neon).
- **Ảnh thu nhỏ:** ảnh tải lên từ giờ có thêm bản 640px dùng cho lưới ảnh, cuộn phim, kỷ yếu (nhanh hơn nhiều khi lớp có hàng trăm ảnh); ảnh lớn chỉ tải khi mở xem hoặc ở ảnh bìa chương. Ảnh đã tải trước đây vẫn dùng bình thường, muốn nhanh hơn thì tải lại.
- Đã kiểm tra tràn ngang trên điện thoại cho toàn bộ trang (390px) và sửa các chỗ bị tràn (trang chủ, Yearbook, About).

## Chia sẻ link, ảnh cũ, Yearbook
- **Ảnh xem trước khi chia sẻ link (Facebook, Zalo…):** bản backend tự chèn tiêu đề và ảnh (ảnh nổi bật, hoặc ảnh bìa chương với trang chương) vào từng trang. Ảnh bí mật không bao giờ được dùng. Bản Next.js: đặt biến môi trường `PUBLIC_URL` là địa chỉ web thật (ví dụ `https://lop12a1.onrender.com`).
- **Ảnh cũ chưa có bản thu nhỏ:** Quản trị > "Ảnh thu nhỏ cho ảnh cũ" > bấm "Tạo ảnh thu nhỏ" (xử lý ngay trong trình duyệt, vài giây mỗi chục ảnh).
- **Yearbook:** vị trí polaroid bạn kéo được nhớ lại trên trình duyệt này; nút RESET đưa về vị trí gốc.

## Nâng cấp trải nghiệm (bản backend)
- **Tìm kiếm toàn trang:** nút kính lúp ở đầu trang, phím `/` hoặc `Ctrl/Cmd + K`. Gõ tên bạn (không cần dấu) để xem hồ sơ và mọi kỷ niệm có mặt bạn đó; cũng tìm theo địa điểm, chương, câu chuyện.
- **Gắn người vào ảnh:** Quản trị > chọn "Ai có mặt trong ảnh" khi tải ảnh hoặc ở mục Sửa ảnh. Hồ sơ mỗi người hiện tất cả ảnh có mặt họ; khung xem ảnh lớn hiện "CÓ MẶT: …" bấm vào để mở hồ sơ.
- **Chiếu phim:** nút CHIẾU PHIM ở trang chủ và Film Roll: toàn màn hình, thẻ tựa đề và "Fin.", phụ đề đánh máy, hạt phim, nhấp nháy, nhạc nền (nếu có bài có file nhạc). Phím: Space tạm dừng, ←/→ chuyển ảnh, Esc thoát.
- **Kỷ niệm hôm nay:** thẻ ghi chú ở trang chủ ("ngày này năm xưa" nếu có ảnh cùng ngày, không thì một kỷ niệm ngẫu nhiên), có nút KHÁC.
- **Credits cuối trang chủ:** bộ đếm và danh sách tên chạy như cuối phim.
- **Con trỏ ống ngắm** (chỉ máy có chuột), **tiếng màn trập và lật trang** (mặc định tắt, bật bằng nút SOUND), **cài được như ứng dụng** trên điện thoại (manifest và biểu tượng).
- **Easter egg:** bấm bìa kỷ yếu 5 lần (cánh phượng rơi); gõ ↑ ↑ ↓ ↓ ← → ← → B A (tua phim).

## Trang quản trị mới (`/admin/`)
Đăng nhập bằng tài khoản `admin` (mật khẩu là `CLASS_ADMIN_PASSWORD`, đổi được trong Cài đặt). Gồm:
- **Tổng quan:** số liệu, việc cần làm (lưu bút, đóng góp chờ duyệt, chưa đặt mã lớp, ảnh chưa có bản thu nhỏ), dung lượng, sao lưu.
- **Ảnh & video:** tải lên nhiều tệp cùng lúc (kéo thả, có tiến độ), lọc và tìm kiếm, chọn nhiều ảnh để làm hàng loạt (nổi bật, Phòng kín, gán chương, đổi nhóm, gắn người, xóa), kéo thả sắp xếp thứ tự, sửa từng ảnh.
- **Thành viên, Chương, Nhạc:** thêm, sửa, xóa; tải ảnh đại diện, file nhạc.
- **Nội dung & duyệt:** duyệt ảnh và câu chuyện do thành viên gửi (trang `/contribute/`, cần mã lớp), duyệt lưu bút, quản lý câu chuyện và thư trong hộp thời gian.
- **Tệp & dung lượng:** mọi tệp đang lưu, dung lượng từng tệp, tệp nào đang được dùng; dọn tệp thừa; tạo ảnh thu nhỏ cho ảnh cũ.
- **Cài đặt:** thông tin lớp, màu chủ đạo, mã lớp, đổi mật khẩu, sao lưu.
Trang quản trị cũ vẫn còn ở `/classic/` nhưng không cần dùng nữa.

## Triển khai tách đôi: web ở Firebase Hosting, backend ở Render
1. Sửa `frontend/config.js`: `window.API_BASE='https://ten-app.onrender.com';` (địa chỉ backend trên Render).
2. Trên Render đặt biến môi trường: `ALLOWED_ORIGINS=https://ten-du-an.web.app,https://ten-du-an.firebaseapp.com` và `CROSS_SITE=1`.
3. Ở thư mục dự án chạy `firebase deploy --only hosting` (file `firebase.json` đã trỏ vào thư mục `frontend`).
Khi tách đôi, quản trị đăng nhập bằng token (không phụ thuộc cookie bên thứ ba), Phòng kín dùng token của thành viên. Lưu ý: ảnh xem trước khi chia sẻ link (Open Graph) chỉ có khi trang được phục vụ từ backend, còn trang tĩnh trên Firebase thì Facebook hiện thẻ chung. Nếu muốn có ảnh xem trước theo từng trang, hãy để Render phục vụ luôn cả web (bỏ `config.js`) và dùng tên miền riêng.
Đã kiểm thử bằng cách chạy web ở một cổng và backend ở cổng khác: dữ liệu công khai, Phòng kín, quản trị và ảnh bí mật đều hoạt động.
