# Booking Stadium — Hệ thống đặt sân bóng đá

<p>
  <strong>Ứng dụng đặt sân bóng đá trực tuyến xây dựng bằng PHP MVC, JavaScript thuần và MariaDB/MySQL — không phụ thuộc npm hay Composer để vận hành.</strong>
</p>

<p>
  <img src="https://img.shields.io/badge/PHP-8.2%2B-777BB4?style=flat-square&logo=php&logoColor=white" alt="PHP 8.2+" />
  <img src="https://img.shields.io/badge/MariaDB-10.4-003545?style=flat-square&logo=mariadb&logoColor=white" alt="MariaDB 10.4" />
  <img src="https://img.shields.io/badge/Dependencies-Zero_(No_npm%2FComposer)-2ea44f?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/Course-IS207_%C2%B7_UIT-1d4e89?style=flat-square" alt="IS207 UIT" />
</p>

<p>
  <a href="#cài-đặt--chạy-nhanh">Cài đặt nhanh</a> ·
  <a href="#tài-khoản-demo--kịch-bản-trình-diễn">Tài khoản Demo</a> ·
  <a href="docs/DEMO-SCRIPT.md">Kịch bản Demo</a> ·
  <a href="tests/README.md">Kiểm thử tự động</a>
</p>

---

## Mục lục

- [Tính năng chính](#tính-năng-chính)
- [Kiến trúc & Cấu trúc dự án](#kiến-trúc--cấu-trúc-dự-án)
- [Cài đặt & Chạy nhanh](#cài-đặt--chạy-nhanh)
- [Tài khoản Demo & Kịch bản trình diễn](#tài-khoản-demo--kịch-bản-trình-diễn)
- [Cơ sở dữ liệu, Bảo mật & Kiểm thử](#cơ-sở-dữ-liệu-bảo-mật--kiểm-thử)
- [Nâng cấp CSDL & Xử lý lỗi 500](#nâng-cấp-csdl--xử-lý-lỗi-500)
- [Tài liệu tham khảo](#tài-liệu-tham-khảo)

---

## Tính năng chính

### Khách hàng (Người đặt sân)
- **Khám phá & Tìm sân thông minh:** Xem cụm sân đánh giá cao, lọc theo tên, khu vực, loại sân (5/7/11 người), khung giờ trống, khoảng giá và khoảng cách GPS; chọn ngày qua thanh cuộn 14 ngày hoặc Custom Calendar Popover.
- **Đặt sân & Áp dụng Voucher:** Giữ chỗ theo giờ liên tiếp, hỗ trợ mã giảm giá toàn hệ thống hoặc riêng cụm sân, thanh toán trực tiếp tại sân (không cần trả trước).
- **QR Check-in đồng bộ tức thì:** Tạo mã QR riêng cho từng đơn; khi chủ sân xác nhận check-in, trang khách tự đồng bộ trạng thái trong ~1 giây khi đang mở (hoặc ngay khi quay lại tab). Chặn tự hủy đơn sau khi đã đến sân.
- **Hủy đơn 2 bước & Theo dõi lịch sử:** Xác nhận token + mật khẩu khi hủy, tính phí hủy 70% nếu sát giờ; lọc lịch đặt theo trạng thái và khoảng ngày.
- **Cộng đồng bóng đá:** Tách riêng **Tìm đối thủ giao hữu** và **Đá vãng lai**, khóa duyệt đồng thời chống nhận vượt suất, tự đóng kèo khi đến giờ đá; quay lại đúng thao tác đã chọn sau khi đăng nhập.

### Chủ sân
- **Quản lý cụm sân & khung giờ:** Cập nhật địa chỉ, tọa độ GPS, tài khoản ngân hàng VietQR, thư viện ảnh (tối đa 8 ảnh), tiện ích, giá thường / cao điểm (từ 17:00) và khóa nhiều khung giờ bảo trì trong một giao dịch.
- **Quét QR Check-in & Thu tiền tại sân:** Quét bằng camera (HTTPS/`localhost`), tải ảnh QR hoặc nhập từ máy quét (thư viện tạo/đọc QR chạy hoàn toàn local); chỉ thu tiền sau check-in bằng tiền mặt (tự tính tiền trả lại) hoặc chuyển khoản VietQR (có đối soát), đồng bộ lịch đặt & sổ hoàn tiền.
- **Voucher riêng & Cảnh báo kèo:** Tạo/bật/tắt voucher chỉ áp dụng tại cụm sân của mình; nhận cảnh báo các kèo sắp đá còn ≤ 2 giờ chưa có đối thủ.
- **Doanh thu, KPI & Xuất Excel:** Thống kê theo ngày trong tháng hoặc 12 tháng trong năm (tính theo ngày thu/hoàn, tách tiền mặt/chuyển khoản/hoàn tiền), đặt mục tiêu KPI độc lập theo tháng/năm và **xuất file `.xlsx` thật gồm 5 sheet** không cần thư viện ngoài.

### Quản trị viên (Admin)
- **Điều hành & Duyệt tài khoản:** Theo dõi tổng quan vận hành, nhận cảnh báo và phê duyệt chủ sân mới, khóa/mở khóa tài khoản, quản lý hiển thị đánh giá và tra cứu nhật ký hoạt động (`audit_logs`).
- **Khóa sân độc lập & Voucher toàn hệ thống:** Khóa từng sân kèm lý do (độc lập với trạng thái tạm ngưng của chủ sân, không xóa lịch cũ và tự gửi thông báo đến chủ sân + khách sắp đá); quản lý voucher toàn hệ thống.
- **Tách bạch quyền tài chính:** API Admin chỉ trả thông tin vận hành, không lộ doanh thu, số tiền đơn hay số lượt dùng voucher riêng của từng chủ sân.

### Giao diện & Trải nghiệm
- **2 chủ đề CLB (Real Madrid / Manchester United):** Chuyển đổi tức thì giữa nền sáng **Santiago Bernabéu** và nền tối **Old Trafford** qua `theme-boot.js` không chớp màn hình, sử dụng font tiếng Việt local (`Be Vietnam Pro` + `Barlow Condensed`), bộ SVG icon đồng nhất, skeleton loading và skip-link hỗ trợ bàn phím.

---

## Kiến trúc & Cấu trúc dự án

```mermaid
flowchart LR
    Browser["Trình duyệt (HTML / Vanilla JS)"] --> Entry["public/index.php"]
    Entry --> Router["app/routes.php & Router"]
    Router --> Guard["Auth / CSRF / RateLimit"]
    Guard --> Ctrl["app/controllers/"]
    Ctrl --> Model["app/models/"]
    Model --> DB["Database::transaction() + InnoDB / Stored Routines"]
```

```text
IS207-WebApplicationDevelopment-BookingSoccerStadium/
├── app/
│   ├── controllers/     # Xử lý request theo vai trò (Auth, Booking, Checkin, Owner*, Admin*)
│   ├── core/            # Database, Auth, Router, RateLimit, Spreadsheet (.xlsx), Http*
│   ├── models/          # Nghiệp vụ & truy vấn PDO prepared statements
│   ├── views/           # Giao diện HTML tĩnh (booking, login, owner, admin)
│   ├── bootstrap.php    # Khởi tạo môi trường, autoload & session
│   ├── config.php       # Hằng số nghiệp vụ & danh sách ngân hàng VietQR
│   └── routes.php       # Bảng định tuyến trang và REST API
├── database/
│   ├── schema.sql       # Schema cài mới hoàn chỉnh (21 bảng InnoDB, 3 procedure, 1 function)
│   ├── seed-demo.php    # Script nạp dữ liệu demo động theo ngày hiện tại (--reset)
│   └── upgrade_*.sql    # Script nâng cấp không xóa dữ liệu cho DB cũ
├── docs/                # Tài liệu review, kiểm thử, quy chuẩn code & kịch bản demo
├── public/
│   ├── index.php        # Front controller
│   ├── assets/          # CSS, JS thuần, font local, vendor QR & hình nền
│   └── uploads/         # Ảnh cụm sân & sân bóng
└── tests/               # Bộ test độc lập PHP CLI, HTTP & Node.js
```

---

## Cài đặt & Chạy nhanh

### Yêu cầu môi trường
- **XAMPP** gồm **MariaDB 10.4+** / MySQL và **PHP 8.2+** bật các extension: `pdo_mysql`, `mbstring`, `fileinfo`, `session`.
- Apache cần bật `mod_rewrite` và `AllowOverride` cho `.htaccess` (hoặc chạy trực tiếp bằng PHP built-in server khi phát triển).

### Các bước cài đặt

1. **Cấu hình biến môi trường:**
   Sao chép [.env.example](.env.example) thành `.env` tại thư mục gốc dự án và điền thông tin kết nối DB:

   | Biến | Mặc định | Mô tả |
   |---|---|---|
   | `DB_HOST` / `DB_PORT` | `127.0.0.1` / `3306` | Địa chỉ và cổng MySQL/MariaDB |
   | `DB_NAME` / `DB_USER` / `DB_PASS` | `san_bong` / `root` / *(trống)* | Tên database và tài khoản kết nối |
   | `APP_DEBUG` | `false` | Đặt `true` khi dev để xem chi tiết exception; giữ `false` khi public |
   | `SEPAY_WEBHOOK_SECRET` | *(trống)* | HMAC secret nếu tích hợp webhook SePay |

2. **Import CSDL cài mới (database trống):**
   Bật **MySQL** trong XAMPP rồi chạy trong Command Prompt (hoặc import qua phpMyAdmin):

   ```cmd
   C:\xampp\mysql\bin\mysql.exe -u root -p < database\schema.sql
   ```

   > `schema.sql` dành cho cài mới hoàn toàn (gồm 21 bảng InnoDB, index/khóa ngoại, 3 procedure, 1 function và 3 tài khoản seed cơ bản). **Không** import file này lên database đang có dữ liệu thật.

3. **Nạp dữ liệu demo đầy đủ *(khuyến nghị khi trình diễn)*:**
   Chạy script dưới đây để tạo sẵn 3 cụm sân hoạt động, 9 sân kèm ảnh, lịch sử đặt sân nhiều tháng, đơn QR check-in đúng ngày hôm nay, doanh thu/KPI, voucher, đánh giá và kèo giao hữu:

   ```powershell
   & C:/xampp/php/php.exe database/seed-demo.php --reset
   ```

   > Cờ `--reset` sẽ xóa sạch dữ liệu hiện có trong database cấu hình ở `.env` trước khi nạp lại; chỉ dùng trên môi trường local/demo.

4. **Khởi chạy website:**
   - **Cách nhanh (PHP built-in server, chỉ dùng khi dev):**

     ```powershell
     & C:/xampp/php/php.exe -S 127.0.0.1:8088 -t public public/index.php
     ```

     Mở trình duyệt tại `http://127.0.0.1:8088/`.
   - **Qua Apache XAMPP:** Đặt mã nguồn trong `htdocs` (hoặc cấu hình VirtualHost trỏ `DocumentRoot` vào [public/](public/)) và truy cập `http://localhost/san-bong-mvc/public/`.

---

## Tài khoản Demo & Kịch bản trình diễn

> Đổi mật khẩu ngay nếu triển khai ngoài môi trường demo.

| Vai trò | Email | Mật khẩu | Ghi chú (sau khi chạy `seed-demo.php`) |
|---|---|---|---|
| **Quản trị viên** | `admin@sannha.vn` | `Admin@12345` | Quản lý hệ thống, duyệt chủ sân mới, khóa sân, nhật ký |
| **Chủ sân chính** | `chusan@sannha.vn` | `Demo@12345` | Cụm sân Thủ Đức Arena (4 sân, VietQR, số liệu doanh thu & KPI) |
| **Khách hàng chính** | `khach@sannha.vn` | `Demo@12345` | Có lịch sử đủ trạng thái, đơn QR check-in hôm nay & kèo chờ duyệt |
| **Chủ sân chờ duyệt** | `chusan.moi@sannha.vn` | `Demo@12345` | Tài khoản `pending` để demo luồng Admin phê duyệt |

Lưu ý: Nếu chỉ import `database/schema.sql` (không chạy `seed-demo.php`), chỉ có 3 tài khoản cơ bản (`admin@sannha.vn`, `chusan@sannha.vn`, `khach@sannha.vn`), và chủ sân cần tự nhập tài khoản ngân hàng để sân hiển thị trên trang đặt. Xem hướng dẫn luồng trình diễn 5–7 phút tại [docs/DEMO-SCRIPT.md](docs/DEMO-SCRIPT.md).

---

## Cơ sở dữ liệu, Bảo mật & Kiểm thử

- **Quản lý Transaction & Concurrency:** [Database](app/core/Database.php) điều phối transaction gốc qua 3 stored procedure (`sannha_tx_begin`, `sannha_tx_commit`, `sannha_tx_rollback`), lồng scope bằng `SAVEPOINT`, và tính phí hủy 70% qua function `sannha_cancel_fee`. Khóa chính `(pitch_id, date, hour)` trên `booking_slots` cùng locking read (`FOR UPDATE`) ngăn đặt trùng giờ và nhận vượt suất kèo. *(Đã kiểm chứng trên MariaDB 10.4.32; chưa xác nhận MySQL 5.7/8.0.)*
- **Bảo vệ & Chống DoS:** [RateLimit](app/core/RateLimit.php) chặn flood ở tầng file (`429` + `Retry-After`) trước khi chạm DB/bcrypt; bảng `login_attempts` tách 3 ngưỡng độc lập (5 lần/cặp `email+ip`, 15 lần/IP, 20 lần/email) tránh khóa oan quản trị viên và tự dọn bản ghi > 24h; giới hạn payload JSON ≤ 64 KB (`413`), ảnh ≤ 8000×8000 px, tối đa 10 lịch đặt chưa thanh toán đang hoạt động mỗi khách, và `innodb_lock_wait_timeout = 10` (`503` khi tranh chấp khóa).
- **Kiểm thử độc lập:** Thực hiện trên database test riêng theo [tests/README.md](tests/README.md). Báo cáo phạm vi kiểm thử, ranh giới transaction và kiểm thử gây lỗi xem tại [docs/SYSTEM-VERIFICATION.md](docs/SYSTEM-VERIFICATION.md).

---

## Nâng cấp CSDL & Xử lý lỗi 500

<details>
<summary>Nâng cấp database hiện hữu (đã có dữ liệu, không import lại schema.sql)</summary>

1. Sao lưu database hiện tại trước khi nâng cấp.
2. Chạy bản nâng cấp kế toán/giá sân của chủ sân ([upgrade_owner_accounting.sql](database/upgrade_owner_accounting.sql) — an toàn chạy lại trên MariaDB 10.4, không xóa đơn cũ):

   ```powershell
   & C:/xampp/php/php.exe database/upgrade-owner-accounting.php
   ```

3. Sau đó chạy bản bổ sung QR check-in, khóa sân và voucher chủ sân ([upgrade_operations.sql](database/upgrade_operations.sql)):

   ```powershell
   & C:/xampp/php/php.exe database/upgrade-operations.php
   ```

</details>

<details>
<summary>Theo dõi & gỡ lỗi HTTP 500</summary>

- Mọi exception chưa xử lý đều được ghi vào PHP/Apache error log kèm mã `request_id`, đường dẫn, loại exception, thông báo, file/dòng và stack trace. Khi gặp lỗi 500, đối chiếu `request_id` trong response với log (XAMPP mặc định tại `C:\xampp\apache\logs\error.log`).
- Đặt `APP_DEBUG=true` trong `.env` khi phát triển để API trả thêm chi tiết lỗi; luôn đặt lại `APP_DEBUG=false` khi public.

</details>

---

## Tài liệu tham khảo

| Tài liệu | Nội dung |
|---|---|
| [docs/DEMO-SCRIPT.md](docs/DEMO-SCRIPT.md) | Tài khoản, mã voucher và kịch bản demo 5–7 phút |
| [docs/PROJECT-REVIEW.md](docs/PROJECT-REVIEW.md) | Báo cáo rà soát kiến trúc, lỗi đã sửa & checklist demo |
| [docs/SYSTEM-VERIFICATION.md](docs/SYSTEM-VERIFICATION.md) | Kết quả kiểm thử nghiệp vụ/HTTP, transaction & phạm vi xác nhận |
| [docs/CODING-STANDARDS.md](docs/CODING-STANDARDS.md) | Quy chuẩn code PSR-12 / Prettier để review |
| [tests/README.md](tests/README.md) | Hướng dẫn dựng MariaDB test riêng & chạy bộ test tự động |
| [public/assets/ASSET-SOURCES.md](public/assets/ASSET-SOURCES.md) | Nguồn và giấy phép hình ảnh, font chữ |
| [public/assets/js/vendor/README.md](public/assets/js/vendor/README.md) | Nguồn và giấy phép thư viện QR (`qrcode`, `jsQR`) |

> **Lưu ý:** Đây là dự án phục vụ mục đích học tập (môn Phát triển Ứng dụng Web — IS207). Giao diện sử dụng hai chủ đề lấy cảm hứng từ Real Madrid và Manchester United và không đại diện hay được bảo trợ bởi các câu lạc bộ này.
