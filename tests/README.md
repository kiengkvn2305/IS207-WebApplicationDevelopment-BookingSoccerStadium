# Kiểm thử độc lập

Các test không đọc `.env` của dự án. Chúng chỉ kết nối **127.0.0.1:3308 / sannha_test / root / mật khẩu trống**. Chỉ dùng MariaDB instance mới, riêng biệt với dữ liệu thật. Fixtures chỉ tồn tại trong database kiểm thử; không thêm vào dữ liệu của website.

Đã chạy với PHP 8.2.12, MariaDB 10.4.32, Node.js và trình duyệt Chromium tích hợp.

## Chuẩn bị instance trống

Tại thư mục gốc dự án, trong PowerShell, chọn một thư mục tạm chưa tồn tại:

```powershell
$qaData = Join-Path $env:TEMP ('sannha-test-' + [guid]::NewGuid().ToString('N'))
& C:/xampp/mysql/bin/mysql_install_db.exe --datadir=$qaData --port=3308 --silent
& C:/xampp/mysql/bin/mysqld.exe --no-defaults --basedir=C:/xampp/mysql --datadir=$qaData --port=3308 --bind-address=127.0.0.1 --console
```

Giữ terminal đó chạy. Trong terminal khác tại thư mục gốc dự án, tạo bản schema chỉ dùng cho test:

```powershell
$qaSchema = Join-Path $env:TEMP 'sannha-test-schema.sql'
$sql = [IO.File]::ReadAllText((Join-Path (Get-Location) 'database/schema.sql')).Replace('san_bong','sannha_test')
[IO.File]::WriteAllText($qaSchema,$sql,(New-Object System.Text.UTF8Encoding($false)))
$qaSchema = $qaSchema.Replace('\','/')
& C:/xampp/mysql/bin/mysql.exe --host=127.0.0.1 --port=3308 --user=root --default-character-set=utf8mb4 "--execute=source $qaSchema"
& C:/xampp/php/php.exe tests/integration.php
```

Kỳ vọng **28 checks passed**: cấu trúc schema, chuẩn hóa voucher, giới hạn giảm, cấu hình lỗi, hết lượt, khóa transaction, giá mới, rollback, chặn giờ, phiên bản hồ sơ, hủy một lần và hai PHP worker cùng đặt một giờ.

Test tích hợp cần database mới cho mỗi lần chạy vì cố ý giữ dữ liệu để kiểm tra kết quả. Tắt instance cũ trước khi khởi tạo instance mới trên cùng cổng.

## Kiểm thử HTTP

Sau khi integration test đạt, có thể chạy thêm các kiểm tra độc lập sau trên cùng instance:

```powershell
& C:/xampp/php/php.exe tests/match-expiry.php
& C:/xampp/php/php.exe tests/workflows.php
& C:/xampp/php/php.exe tests/match-concurrency.php
& C:/xampp/php/php.exe tests/transactions.php
& C:/xampp/php/php.exe tests/http-transactions.php
```

Kỳ vọng lần lượt **22**, **85**, **2**, **26**, **30** kiểm tra đạt. Các file chỉ dùng bootstrap database test cổng 3308; workflow/concurrency fixtures được dọn trong finally.

Sau khi integration test thành công, chạy terminal riêng:

```powershell
& C:/xampp/php/php.exe -S 127.0.0.1:8089 -t public tests/http-router.php
```

Sau đó:

```powershell
node tests/http-smoke.mjs
node tests/http-audit.mjs
```

Kỳ vọng **23 HTTP checks passed**: CSRF, JSON lỗi, xác thực, phân quyền, hồ sơ sau tải lại, giờ sai, API lịch, tạo/trùng voucher, dashboard và webhook chưa cấu hình. Node cần hỗ trợ built-in fetch và Headers.getSetCookie (Node 20+).

HTTP audit hiện kỳ vọng **247 HTTP audit checks passed**: khám phá 58 endpoint có guard, kiểm tra từng vai trò/CSRF, đọc/chưa đọc thông báo và ownership, registration không nâng quyền, ID/giá sai và upload/xóa ảnh. Nó gọi [http-fixtures.php](./http-fixtures.php) bằng PHP CLI để tạo/dọn fixtures; dùng đường dẫn XAMPP PHP trong file test. Xem [báo cáo phạm vi](../docs/SYSTEM-VERIFICATION.md) để phân biệt lượt kiểm tra nền và các chức năng mới.

Router test chỉ dùng cho PHP development server, không triển khai lên hosting. Dừng các PHP server bằng Ctrl+C; tắt MariaDB kiểm thử bằng `C:/xampp/mysql/bin/mysqladmin.exe --host=127.0.0.1 --port=3308 --user=root shutdown`. Không tắt MySQL của dự án ở cổng khác.

## Kiểm tra transaction khi database gặp lỗi

[transactions.php](./transactions.php) kiểm tra schema đầy đủ, InnoDB, commit/rollback/savepoint, trạng thái payment/booking/voucher/slot, webhook retry và tiền hoàn. Trigger SIGNAL cố tình làm thất bại các bước INSERT/DELETE để xác nhận không để lại dữ liệu dở dang.

[http-transactions.php](./http-transactions.php) tự mở một PHP server tại cổng loopback trống và dừng trong finally. Server dùng bootstrap test và secret ngẫu nhiên qua biến môi trường SANNHA_TEST_WEBHOOK_SECRET, không đọc .env. Bộ test gửi HTTP thật qua controller, gồm webhook có chữ ký/timestamp, gây lỗi notification/audit rồi kiểm tra rollback và retry. Secret mặc định trong các bộ HTTP khác vẫn trống, vì vậy smoke test vẫn kiểm tra được webhook chưa cấu hình.

Không chạy các bộ gây lỗi đồng thời với bộ test khác trên cùng database, vì trigger ảnh hưởng mọi session của database test trong thời gian kiểm tra. Tài khoản root ở instance riêng có quyền CREATE/DROP TRIGGER; trigger, dữ liệu và server con được dọn sau lượt chạy.

## Kiểm thử trình duyệt đã thực hiện

### Kiểm thử thu tiền và KPI chủ sân

Sau khi cài schema mới (hoặc áp dụng [bản nâng cấp](../database/upgrade_owner_accounting.sql) trên database test cổng 3308), chạy:

```powershell
& C:/xampp/php/php.exe tests/owner-accounting.php
node tests/owner-accounting-http.mjs
```

Kỳ vọng **26 owner accounting checks passed** và **20 owner accounting HTTP checks passed** (HTTP cần server test cổng 8089): ownership, giá cũ/mới, ghi tiền mặt/tiền thừa, chuyển khoản, chống thu trùng, KPI độc lập tháng/năm, biên năm/tháng và năm nhuận, hoàn nhiều đợt, thống kê vượt giới hạn 50 đơn, XLSX đọc bằng PharData và chống công thức trong tên sân. Fixtures của bộ PHP được rollback toàn bộ; chỉ kết nối database test. Bộ HTTP kiểm tra quyền tải Excel, phạm vi báo cáo và admin không nhận dữ liệu tài chính. Bộ transaction hiện kiểm tra **21 bảng** InnoDB. HTTP audit tự khám phá các API báo cáo mới và kiểm tra phân quyền/CSRF.

Kiểm tra riêng lỗi nhận kèo quá giờ, dùng cùng database test đã chuẩn bị:

```powershell
& C:/xampp/php/php.exe tests/match-expiry.php
```

Kỳ vọng **22 match expiry checks passed**. Test cố định đồng hồ của connection DB, kiểm tra trước giờ/đúng giờ/quá giờ, chặn gửi và duyệt lời mời, ngăn mở lại kèo hết hạn, giữ lịch sử người đã được nhận và giữ nguyên booking. Fixtures riêng được dọn sau test; không đọc `.env`.

Đã kiểm tra thêm timer bằng Chromium với response fixture có thời gian máy chủ ngay trước giờ đá: nút nhận kèo xuất hiện trước giờ, tự biến mất khi đến giờ, danh sách tự tải lại và không hiện nút đăng lại/mở nhận người. Việc từ chối ở backend được kiểm tra độc lập bằng 22 test database ở trên.

- Đăng nhập admin, tạo voucher qua form và thấy voucher mới trong bảng.
- Đăng nhập chủ sân, tải lịch và bảng sân từ database.
- Đăng nhập khách, chọn ngày/cụm sân/giờ, xác nhận và nhận mã đơn.
- Tải lại trang, mở hồ sơ phiên bản 2, lưu thành công lên phiên bản 3.
- Kiểm tra tràn ngang của trang đặt sân, admin và chủ sân tại 1920, 1440, 1366, 768, 430 và 375px; không thấy tràn ngang ở các trạng thái đã kiểm tra.

Đây không phải kiểm thử đầy đủ mọi nhánh nghiệp vụ hoặc mọi thiết bị. Giao dịch ngân hàng/SePay thật và database hiện hữu chưa được kiểm thử trong đợt này.

## Kiểm thử quản lý sân, QR check-in và voucher riêng

Schema cài mới đã có cột mới. Nếu tái sử dụng database test cũ, import [upgrade_operations.sql](../database/upgrade_operations.sql) vào đúng database test (không chạy CLI đọc `.env` cho test).

Với HTTP server test cổng 8089 đang chạy:

```powershell
& C:/xampp/php/php.exe tests/operations.php
node tests/qr-roundtrip.cjs
```

Kỳ vọng **55 operations HTTP/database checks passed** và **25 QR roundtrip checks passed**. Test kiểm tra quyền sửa tên/loại/giá/giữ/xóa ảnh, phiên bản stale, khóa nhiều giờ nguyên tử, voucher riêng và ẩn khỏi admin, mã riêng từng khách, sai ngày/token/chủ sân, rollback khi notification lỗi, check-in một lần, chặn hủy sau check-in, thu tiền trước/sau check-in, admin khóa sân không thể bị chủ sân bypass, xóa thông báo đúng người. QR được mã hóa/giải mã bằng đúng hai thư viện browser ở ba kích thước và khi xoay 90 độ; ảnh trắng không bị nhận nhầm.

Không chạy các test gây lỗi notification song song trên cùng database. Fixtures riêng được dọn trong finally. Có thể tạo dữ liệu thao tác browser rồi dọn sau:

```powershell
& C:/xampp/php/php.exe tests/operations-fixtures.php seed
# Đăng nhập ops-browser-owner@example.test hoặc ops-browser-customer@example.test / Test@12345
& C:/xampp/php/php.exe tests/operations-fixtures.php cleanup
```

Đã thử trên browser: chọn giờ → đăng nhập → trở lại đúng sân/giờ và hộp xác nhận; đăng nhập từ đá vãng lai → đúng đội và form; hai mục kèo/vãng lai có hành động riêng; QR từ lịch khách được đọc từ ảnh phía chủ sân, preview rồi check-in; thu 150.000đ từ 200.000đ, trả 50.000đ; sửa tên/loại/giá, tạo voucher; chọn hai giờ rồi mới mở hộp lý do khóa; admin tra sân, khóa/lý do/gỡ khóa và xóa thông báo. QR dialog nằm trong viewport 375px (canvas hiển thị khoảng 274px).

Chưa dùng camera vật lý, kiểm tra mọi điện thoại hoặc thực hiện chuyển khoản thật. Mã QR không được gửi ra dịch vụ ngoài. Truy cập camera cần HTTPS/localhost và quyền người dùng.

### Tự tải lại trang khách sau check-in

Chạy `node tests/booking-checkin-sync.cjs`: **13 checks passed** cho phát hiện check-in mới, không reload lặp với đơn đã check-in, dừng khi tab ẩn, kiểm tra ngay khi quay lại tab, retry khi mất mạng và khôi phục sau back-forward cache. API snapshot chỉ đọc ID/thời gian check-in của 30 đơn gần nhất của chính khách, không có token QR hay dữ liệu khách khác.

Bộ operations hiện đạt **58** kiểm tra (thêm snapshot trước/sau check-in và cách ly khách hàng); HTTP audit hiện đạt **250**, khám phá **59** API có guard. Các con số ở phần trước ghi nhận lượt kiểm tra trước bổ sung snapshot.

Browser đã xác nhận: mở lịch khách ở tab đang hiển thị, check-in fixture bằng `operations-fixtures.php checkin`, trang tự thực hiện navigation loại `reload` và hiện “Đã checkin” mà không bấm tải lại. Trang kiểm tra mỗi giây khi đang hiển thị, không chờ chu kỳ cập nhật thông báo. Không cần migration database mới.
