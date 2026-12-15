# IS207-WebApplicationDevelopment-BookingSoccerStadium

Ứng dụng đặt sân PHP MVC, JavaScript thuần và MySQL/MariaDB. Không cần npm hoặc Composer để chạy website.

## Chạy bằng XAMPP

1. Bật **MySQL** và **Apache** trong XAMPP. PHP cần `pdo_mysql`, `mbstring`, `fileinfo` và session; đã kiểm tra bằng PHP 8.2.12 và MariaDB 10.4.32.
2. Nếu chưa có cấu hình, sao chép [.env.example](.env.example) thành `.env`, điền thông tin database. Giữ `APP_DEBUG=false` khi public.
3. **Chỉ với database cài mới, trống:** import [database/schema.sql](database/schema.sql) bằng phpMyAdmin hoặc lệnh sau trong **Command Prompt**:

   ```cmd
   cd /d C:\xampp\htdocs\san-bong-mvc
   C:\xampp\mysql\bin\mysql.exe -u root -p < database\schema.sql
   ```

   Schema cài mới có đủ 21 bảng InnoDB, index/khóa ngoại, 3 procedure, 1 function và dữ liệu demo. Schema chỉ dành cho cài mới; không import lên database đang chứa dữ liệu.
4. Mở `http://localhost/san-bong-mvc/public/`. Apache cần `mod_rewrite` và cho phép `.htaccess`. Khi cấu hình virtual host, trỏ DocumentRoot vào [public/](public/).
5. Tài khoản seed phục vụ demo: `admin@sannha.vn` / `Admin@12345`; `chusan@sannha.vn` và `khach@sannha.vn` / `Demo@12345`. Đổi mật khẩu khi sử dụng ngoài môi trường demo. Chủ sân phải nhập đủ tài khoản ngân hàng để sân xuất hiện; ảnh và địa chỉ do chủ sân nhập.

Có thể chạy PHP server từ thư mục dự án sau khi MySQL đã hoạt động:

```powershell
& C:/xampp/php/php.exe -S 127.0.0.1:8088 -t public public/index.php
```

Mở `http://127.0.0.1:8088/`. PHP server này chỉ dành cho phát triển.

### Nạp dữ liệu demo đầy đủ (tùy chọn, dùng cho trình diễn)

Sau khi đã import `database/schema.sql`, chạy lệnh sau để nạp sẵn bộ dữ liệu mẫu tính theo ngày hiện tại (3 cụm sân, 9 sân kèm ảnh, lịch sử đặt sân, đơn check-in QR hôm nay, doanh thu/KPI, voucher, đánh giá và kèo giao hữu):

```powershell
& C:/xampp/php/php.exe database/seed-demo.php --reset
```

> Lưu ý: cờ `--reset` sẽ thay thế toàn bộ dữ liệu hiện tại trong database đang cấu hình ở `.env`; chỉ dùng trên môi trường local/demo. Xem chi tiết tài khoản và thứ tự trình diễn tại [kịch bản và tài khoản demo](docs/DEMO-SCRIPT.md).

Xem [báo cáo rà soát và checklist demo](docs/PROJECT-REVIEW.md), [kịch bản và tài khoản demo](docs/DEMO-SCRIPT.md), [hướng dẫn kiểm thử độc lập](tests/README.md) và [nguồn/giấy phép hình ảnh](public/assets/ASSET-SOURCES.md).

Đợt bổ sung ngày 13/11/2026: đọc/chưa đọc thông báo, typography/background, xác nhận thanh toán tại sân, hủy đơn 0 đồng, khóa duyệt kèo đồng thời, schema hợp nhất và transaction bao gồm cả thông báo/nhật ký. Xem [kết quả kiểm tra nghiệp vụ/HTTP và phạm vi xác nhận](docs/SYSTEM-VERIFICATION.md), cùng [quy chuẩn code để review](docs/CODING-STANDARDS.md).

## Theo dõi lỗi 500

Lỗi không được xử lý sẽ được ghi vào PHP/Apache error log cùng mã `request_id`,
đường dẫn, loại exception, thông báo, file/dòng và stack trace. Khi gặp 500,
đối chiếu mã `request_id` trong phản hồi với log để tìm nguyên nhân.

Trong môi trường phát triển, đặt `APP_DEBUG=true` trong `.env` để API trả thêm
thông tin exception (loại, thông báo, file, dòng và stack trace). Đặt lại
`APP_DEBUG=false` trên môi trường public vì thông tin lỗi có thể tiết lộ cấu
trúc ứng dụng hoặc dữ liệu nội bộ. Với XAMPP, kiểm tra `C:\xampp\apache\logs\error.log`
hoặc đường dẫn được cấu hình bởi `error_log` trong PHP.

## Quản lý database và transaction

[database/schema.sql](database/schema.sql) là cấu trúc cài mới hoàn chỉnh. Cấu trúc được sắp theo phụ thuộc khóa ngoại; các routine nằm sau phần bảng và dữ liệu demo nằm cuối trong một transaction riêng. Các thay đổi từ 9 migration cũ đã được hợp nhất vào định nghĩa cuối cùng và các file cũ đã được xóa.

## Giá sân, thu tiền và báo cáo riêng của chủ sân

Database đã có dữ liệu: chạy nâng cấp bổ sung cột/bảng, không import lại schema cài mới:

```powershell
& C:/xampp/php/php.exe database/upgrade-owner-accounting.php
```

[Bản nâng cấp](database/upgrade_owner_accounting.sql) có thể chạy lại trên MariaDB 10.4. Không xóa đơn đặt, không đổi giá hay tạo phiếu thu cho dữ liệu cũ.

- Chủ sân → **Sân của tôi → Chỉnh sửa sân**: sửa tên, loại sân, giá thường/cao điểm; giữ/xóa ảnh hiện tại hoặc dùng nút thêm/thay ảnh. Giá mới áp dụng cho đơn mới; đơn đã đặt giữ số tiền đã chốt.
- **Khung giờ**: chọn sân/ngày, bấm **Thanh toán** đúng đơn. Hoặc thanh toán ở **Lịch đặt**. Tiền mặt nhập tiền khách đưa, tự tính tiền trả lại; chuyển khoản hiện VietQR đúng tài khoản chủ sân và cần đối soát tiền thực nhận trước khi xác nhận.
- **Doanh thu & KPI**: chọn tháng để xem theo ngày hoặc cả năm để xem 12 tháng; lưu mục tiêu độc lập theo tháng/năm. Có phân tách tiền mặt, chuyển khoản, giao dịch cũ, tiền hoàn, khoản còn phải thu và bảng đối soát từng sân. **Xuất Excel** tạo file `.xlsx` thật với 5 sheet, không cần npm/Composer/Zip extension.
- Doanh thu tính theo ngày thu/hoàn, không theo ngày đá. Tiền khách đưa/tiền thừa không cộng vào doanh thu. Sổ hoàn tiền lưu riêng từng lần hoàn; khoản hoàn lịch sử chưa rõ ngày được ghi riêng, không tự gán vào kỳ hiện tại. Thống kê không phải báo cáo lợi nhuận (chưa trừ chi phí vận hành).
- Admin chỉ nhận thông tin vận hành, không có số tiền đơn, tiền giảm trên đơn hay doanh thu từng chủ sân trong API. API báo cáo/Excel/thu tiền chỉ cho chính chủ sân.
- Thanh công cụ của admin/chủ sân/khách chỉ hiển thị mục đang chọn.

Ứng dụng gọi 3 procedure `sannha_tx_begin`, `sannha_tx_commit`, `sannha_tx_rollback` và function `sannha_cancel_fee` thông qua [Database](app/core/Database.php). Function chỉ tính phí hủy 70% theo quy tắc làm tròn; transaction nhiều bảng và notification/audit được bao bằng `Database::transaction(callable)`. Scope lồng nhau dùng SAVEPOINT và chỉ commit khi scope ngoài cùng thành công.

Bản này đã kiểm tra trên MariaDB 10.4.32 đi kèm XAMPP; chưa xác nhận MySQL 5.7/8.0. Tài khoản import schema cần quyền tạo database/bảng, procedure và function. Với database hiện hữu, giữ bản sao lưu và đối chiếu cấu trúc riêng trước khi nâng cấp; không chạy file cài mới lên dữ liệu đang dùng.

Để kiểm tra trên database riêng, làm theo [tests/README](tests/README.md). Báo cáo ranh giới transaction, kiểm thử gây lỗi và những giới hạn còn lại nằm trong [SYSTEM-VERIFICATION](docs/SYSTEM-VERIFICATION.md).

## QR check-in, khóa sân và voucher của chủ sân

Với database hiện hữu, sau bản nâng cấp kế toán ở trên, chạy bản bổ sung không xóa dữ liệu:

```powershell
& C:/xampp/php/php.exe database/upgrade-operations.php
```

[Bản nâng cấp vận hành](database/upgrade_operations.sql) có thể chạy lại trên MariaDB 10.4. Cài mới đã có các cột này trong schema.

- **Khung giờ**: chọn nhiều giờ trống, bấm **Khóa giờ đã chọn**, nhập lý do rồi xác nhận. Nếu một giờ vừa có người đặt, toàn bộ lần khóa bị từ chối, không khóa dở dang.
- Khách → **Lịch đặt của tôi → Mã QR check-in**: xem/lưu mã riêng từng đơn. Chủ sân → **Quét mã check-in**: dùng camera, tải ảnh QR hoặc máy quét nhập nội dung mã. Xem trước thông tin rồi xác nhận **Đã checkin**; chỉ chủ sân sở hữu sân được xác nhận, đúng ngày đá và trước khi hết giờ đặt. Quét lại không tạo lần check-in trùng.
- Sau khi chủ sân xác nhận check-in, trang khách tự tải lại trong khoảng 1 giây khi đang hiển thị, kể cả đang mở QR. Tab đang ẩn kiểm tra ngay khi khách quay lại; không reload lặp cho đơn đã check-in từ trước.
- Chỉ thu tiền trực tiếp sau check-in; thanh toán chuyển sang **Đã thanh toán** và vẫn giữ thời gian check-in. Khách không tự hủy đơn sau khi đã được xác nhận đến sân. QR check-in không phải QR chuyển khoản.
- Camera yêu cầu HTTPS hoặc localhost và quyền camera. Tải ảnh QR không yêu cầu camera. Thư viện tạo/đọc mã phục vụ từ asset local, không gửi token QR tới dịch vụ tạo mã bên ngoài; nguồn và giấy phép tại [vendor](public/assets/js/vendor/README.md).
- Chủ sân → **Voucher của tôi**: tạo/bật/tắt mã chỉ dùng tại cụm sân của chính mình. Admin chỉ quản lý voucher toàn hệ thống, không nhận số lượt dùng của voucher riêng chủ sân.
- Admin → **Sân của chủ sân**: tra chủ sân/cụm sân, khóa từng sân với lý do hoặc gỡ khóa. Khóa admin độc lập với tạm ngưng của chủ sân, không thể bị chủ sân tự mở lại. Không xóa lịch đã đặt; gửi lý do cho chủ sân và khách có lịch sắp tới để phối hợp xử lý.
- Cả ba vai trò có thông báo và nút xóa từng thông báo của chính mình. Admin nhận thông báo chủ sân mới chờ duyệt.
- **Tìm đối thủ giao hữu** và **Đá vãng lai** là hai mục riêng trên thanh công cụ. Đăng nhập từ đặt sân/tham gia kèo sẽ quay lại đúng lựa chọn trước đó (với tài khoản khách hàng), kiểm tra lại tình trạng giờ/kèo và không tự tạo đơn hay gửi lời mời.

## Giao diện 2 chủ đề CLB & Phòng chống spam / phá hoại

- **Thương hiệu & giao diện:** **Booking Stadium** hỗ trợ chuyển nhanh giữa **nền sáng (Real Madrid · Santiago Bernabéu)** và **nền tối (Manchester United · Old Trafford)** với nền sân vận động mờ dịu mắt và lớp kính mờ, áp dụng tức thì qua `theme-boot.js` không chớp màn hình.
- **Chống spam đăng nhập & DoS:** [RateLimit](app/core/RateLimit.php) chặn flood ở tầng file trước khi chạm DB/bcrypt (`429` + `Retry-After`); bảng `login_attempts` tách 3 ngưỡng độc lập (5 lần sai/cặp `email+ip`, 15 lần sai/IP, 20 lần sai/email) chống khóa oan quản trị viên và tự dọn bản ghi cũ >24h; giới hạn payload JSON ≤64 KB (`413`), giới hạn ảnh ≤8000×8000 px, giới hạn tối đa 10 lịch đặt chưa thanh toán đang hoạt động mỗi khách, và `innodb_lock_wait_timeout = 10` (trả `503` khi tranh chấp khóa).
