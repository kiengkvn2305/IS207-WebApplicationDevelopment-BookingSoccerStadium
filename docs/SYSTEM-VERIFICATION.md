# Rà soát nghiệp vụ và giao diện — 13/11/2026

Đợt này xử lý thông báo đọc/chưa đọc, typography/background, quy chuẩn code và kiểm tra các miền nghiệp vụ hiện có. Kiến trúc PHP MVC và dữ liệu ứng dụng được giữ nguyên. Đây là phần bổ sung cho [báo cáo nền](./PROJECT-REVIEW.md).

## Thay đổi chức năng

| Nhóm | Kết quả |
|---|---|
| Thông báo | Từng thông báo có checkbox: tick là đã đọc, bỏ tick là chưa đọc. Nhãn chuyển thành hành động tương ứng. Nút toàn bộ đổi giữa “đánh dấu tất cả đã đọc/chưa đọc”. |
| Lưu trạng thái | Thêm POST unread và unread-all. Mọi thao tác giới hạn theo user và có guard/CSRF. POST trả danh sách/counter đã lưu; request đọc cũ không được ghi đè mutation mới. Lỗi mạng khôi phục checkbox và hiện lỗi. |
| Thanh toán tại sân | Sửa lỗi chủ sân chỉ xác nhận được đơn pending cũ. Đơn confirmed mới nay có nút xác nhận đã thanh toán và ghi payments đúng một lần, phục vụ lịch sử/doanh thu và hoàn tiền. Không thêm yêu cầu khách trả trước. |
| Hủy đơn miễn phí | Khi voucher giảm 100%, phí hủy là 0 thì hủy trực tiếp; không đưa khách vào trạng thái chờ chuyển khoản 0 đồng. |
| Cạnh tranh duyệt kèo | Test hai PHP process đã tái hiện deadlock khi chọn đối thủ. Sửa thứ tự khóa: khóa kèo chung trước từng lời mời, đọc số người sau khi đã giữ khóa. Hai phiên chỉ nhận một đối thủ hoặc một cầu thủ cho suất cuối. |
| Input API | Từ chối ID dạng array/object/boolean/số lẻ, object bất thường ở field scalar và giá sân thập phân. |
| Voucher | Từ chối thiếu/null active khi bật/tắt; thao tác đặt lại cùng trạng thái hợp lệ không bị coi là lỗi. |

Kèo vẫn tự đóng nhận đối thủ/cầu thủ khi đến giờ bắt đầu, không cho mở lại kèo quá giờ. Những người đã được nhận vẫn được lưu trong lịch sử.

## Typography, background và code style

- Body: **Be Vietnam Pro** 400/500/600/700; heading: **Barlow Condensed** 600/700. Có subset tiếng Việt, font-display swap, WOFF2 local và OFL. Không phụ thuộc Google Fonts khi chạy trang.
- Giữ hero ảnh Old Trafford có nguồn/giấy phép; bổ sung nền SVG đường sân và lưới sân vận động, điểm đỏ trầm và bảng màu thống nhất sáng/tối. Nền trang không thay dữ liệu ảnh sân thật.
- PHP theo PSR-12; JavaScript/CSS/HTML theo Prettier. Thêm EditorConfig, Git attributes và cấu hình formatter. Notification UI tách khỏi tiện ích dùng chung; logic chuyển trạng thái và khóa được gom thành helper nhỏ.
- Chi tiết review và lệnh check nằm tại [CODING-STANDARDS](./CODING-STANDARDS.md).

## Kết quả tự động

Môi trường: PHP 8.2.12, MariaDB 10.4.32 riêng tại 127.0.0.1:3308, database sannha_test; Node.js cho test HTTP. Import schema vào instance trống trước lượt chạy cuối. Không sửa .env hoặc đưa fixtures vào database đang dùng của ứng dụng.

| Bộ kiểm tra | Số kiểm tra đạt | Phạm vi |
|---|---:|---|
| [integration.php](../tests/integration.php) | 28 | Schema, giá mới, voucher, rollback, trùng giờ, khóa giờ, version hồ sơ, hủy/replay token, hai process đặt cùng giờ |
| [match-expiry.php](../tests/match-expiry.php) | 22 | Trước/đúng/quá giờ, đóng lời mời chờ, chặn nhận/mở lại, giữ lịch sử accepted |
| [workflows.php](../tests/workflows.php) | 85 | Tài khoản, hash/rate-limit, duyệt chủ sân, ngân hàng, notification, voucher, thanh toán, hủy/hoàn, ghép đội, đánh giá, tiện ích/ảnh, xử lý webhook ở model |
| [match-concurrency.php](../tests/match-concurrency.php) | 2 | Hai process duyệt đối thủ và cầu thủ cùng lúc, chỉ một người được nhận |
| [http-smoke.mjs](../tests/http-smoke.mjs) | 23 | Login ba vai trò, JSON lỗi, CSRF, giờ sai, API lịch/dashboard, voucher trùng, webhook chưa cấu hình |
| [http-audit.mjs](../tests/http-audit.mjs) | 189 | Guard ẩn danh trên 42 endpoint, ma trận vai trò/CSRF, notification persistence/ownership, ID sai, đăng ký không tự lên admin, owner chờ duyệt, upload ảnh hợp lệ/giả và xóa ảnh |
| [transactions.php](../tests/transactions.php) | 26 | 19 bảng InnoDB/4 routines, savepoint, rollback khi lỗi audit/redemption/payment/slot/notification, retry webhook, cộng dồn hoàn tiền, hết hạn đúng giây |
| [http-transactions.php](../tests/http-transactions.php) | 30 | HTTP thật: gây lỗi DB khi đặt sân/thanh toán/hủy/voucher/profile/register/login/webhook, kiểm tra rollback và retry webhook có chữ ký |
| **Tổng** | **405** | Các assertion nghiệp vụ và HTTP; không tính kiểm tra trình duyệt/formatter bên dưới |

Đếm số kiểm tra không đồng nghĩa mọi tổ hợp đầu vào đã được chứng minh đúng. Các test giữ phạm vi cụ thể, không sử dụng dữ liệu thật để tạo giao dịch giả.

## Kiểm tra trình duyệt và bản XAMPP

- Chromium xác nhận tick/bỏ tick đổi label và read_at/counter; bulk read/unread hoạt động. Khi POST bị giả lập lỗi 503, checkbox khôi phục và hiện lỗi, không báo thành công giả.
- Font tiếng Việt tải từ asset local và được document.fonts xác nhận đã load. Trang đặt sân/hộp thông báo không tràn ngang, panel nằm trong viewport ở 1920, 1440, 1366, 768, 430 và 375px.
- Đã kiểm tra các API công khai của bản XAMPP tại localhost/san-bong-mvc/public: me, slots, top-rated, matches đều trả kết quả bình thường. Không đăng ký tài khoản hoặc tạo đặt sân giả trên database này.
- Các lần trước đã kiểm tra browser tạo voucher, đặt sân, cập nhật profile sau tải lại và tự hết hạn kèo. Các test mới tập trung thêm vào notification, typography và lỗi cạnh tranh được phát hiện.

## Hợp nhất schema và rà soát transaction

- [database/schema.sql](../database/schema.sql) là nguồn cấu trúc duy nhất. Đã đối chiếu toàn bộ 9 migration trước khi xóa: thông tin pitch/khóa giờ, địa điểm/ảnh/đánh giá/tiện ích, voucher/redemption, cancellation/refund, cầu thủ vãng lai, notification, optimistic version và SePay/routines. Import một file vào database trống tạo đủ 19 bảng InnoDB, khóa/index, 3 procedure và 1 function; dữ liệu mẫu chỉ được thêm sau phần cấu trúc.
- [Database::transaction](../app/core/Database.php) quản lý scope ngoài và SAVEPOINT lồng nhau. Commit của model con chỉ release savepoint. Exception hoặc lỗi HTTP rollback trước khi router tạo response; không thoát bằng exit giữa transaction.
- Controller bao chung các thay đổi đặt/hủy/thanh toán/hoàn tiền, kèo/cầu thủ, đánh giá, duyệt/khóa tài khoản, hồ sơ/ngân hàng, khóa giờ, voucher và ảnh/tiện ích với notification/audit liên quan. Đăng ký ghi audit trước commit; đăng nhập chỉ tạo session sau khi dọn login attempts và ghi audit thành công.
- Webhook giữ event idempotency, payment, trạng thái booking, notification và audit trong cùng transaction. Nếu notification thất bại, event cũng rollback để lần gửi lại xử lý được. Webhook ký đúng giao thức HMAC/timestamp hiện tại của ứng dụng đã được kiểm tra qua HTTP riêng; chưa xác nhận giao thức này với SePay thật.
- Sửa lỗi đếm người trong snapshot cũ khi duyệt kèo bên trong transaction của controller: locking read lấy trạng thái accepted mới nhất sau khi khóa kèo. Test hai process nay mô phỏng thêm context read của controller trước khi duyệt.
- Sửa rollback lặp ở tiện ích khi không có owner profile; token/slot/payment/voucher được giữ nhất quán trong các ca gây lỗi. Đơn pending hết hạn ở đúng giây expires_at được nhả sân. Nhiều khoản phí hủy đến sau khi chủ sân hủy sẽ cộng vào tiền chờ hoàn; khoản đến sau khi hoàn xong chỉ tạo nghĩa vụ hoàn cho khoản mới.
- File trên ổ đĩa không tham gia transaction InnoDB: upload mới được dọn bù nếu ghi metadata/audit lỗi; xóa ảnh chỉ unlink sau khi metadata/audit commit, unlink lỗi được ghi log để dọn lại. Chưa có tác vụ tự dọn file mồ côi hoặc xử lý process chết giữa hai thao tác.

Hai bộ mới dùng trigger SIGNAL để cố tình gây lỗi ở từng bước ghi, quan sát dữ liệu bằng connection riêng và gỡ trigger/fixture trong finally. Bộ HTTP tự chạy một PHP server trên cổng loopback trống, dùng secret kiểm thử riêng, không đọc hoặc sửa .env. Database ứng dụng ở cổng 3306 không được dùng để tạo giao dịch giả.

## Phạm vi chưa xác nhận

- Chưa chuyển khoản hoặc nhận webhook từ ngân hàng/SePay thật. Test model kiểm tra xử lý số tiền, loại giao dịch và idempotency; nó không xác nhận hợp đồng chữ ký, tài khoản nhận tiền, hoặc hạ tầng của nhà cung cấp.
- Chưa load test hoặc kiểm thử mọi tổ hợp chạy đồng thời giữa hủy/duyệt/thanh toán; chưa kiểm tra tất cả trình duyệt/thiết bị và lỗi mất kết nối database ngay giữa commit.
- Notification/audit cùng database nay nằm trong transaction nghiệp vụ. Chưa mô phỏng mất kết nối ở đúng thời điểm COMMIT (kết quả commit có thể không xác định từ client), hoặc giao nhận tới dịch vụ ngoài. Không coi các kiểm tra là chứng nhận production hay audit bảo mật độc lập.
- Schema hợp nhất chỉ dành cho database cài mới, trống. Không nâng cấp hoặc thay đổi cấu trúc database hiện hữu trong đợt này; chưa xác nhận MySQL 5.7/8.0. Routines được kiểm tra trên MariaDB 10.4.32.
- Hero JPEG 4K còn khoảng 3,95 MB; có thể bổ sung phiên bản AVIF/WebP/srcset ở bước tối ưu ảnh riêng. Logo MU vẫn cần quyền sử dụng phù hợp trước khi thương mại hóa.

## Chạy lại

Làm theo [tests/README](../tests/README.md) để tạo database độc lập rồi chạy các bộ test theo thứ tự trong bảng. Hai bộ transaction bổ sung tự dọn fixture và trigger. Không chạy integration test vào database đã chứa fixtures từ lượt trước. Test workflows/match-expiry/match-concurrency tự dọn dữ liệu riêng; test HTTP smoke có để lại một voucher test trên database kiểm thử.

## Bổ sung quản lý sân, kế toán và check-in — lượt kiểm tra tiếp theo

Các con số 405 phía trên là lượt nền trước tính năng kế toán/check-in. Lượt bổ sung đã chạy lại workflows **85**, transactions **26**, HTTP transactions **30**, match expiry **22**, match concurrency **2**, HTTP smoke **23**, HTTP audit **247** (58 API có guard), owner accounting **26**, owner accounting HTTP **20**, operations **55** và QR roundtrip **25**: tổng **561** kiểm tra đạt. Không cộng lại 28 integration của lượt nền vì database test hiện tại không còn là schema trống.

- [operations.php](../tests/operations.php) kiểm tra các API/model mới, ownership/CSRF được bổ sung vào audit, QR sai/ngày sai/sân sai, preview không ghi nhận đến sân, check-in idempotent và rollback nếu notification lỗi, chỉ thu tiền sau check-in, chặn khách hủy sau check-in, voucher đúng chủ sân, admin không có dữ liệu tài chính, khóa nhiều giờ không dở dang và xóa thông báo chỉ của mình.
- [qr-roundtrip.cjs](../tests/qr-roundtrip.cjs) dùng thư viện tạo/đọc QR vendored thật, kiểm tra token ngẫu nhiên, nhiều kích thước, xoay ảnh và ảnh trắng. Browser xác nhận QR khách tạo được đọc bằng chức năng tải ảnh phía chủ sân. Chưa kiểm thử camera vật lý; chưa có giao dịch ngân hàng thật.
- Browser xác nhận luồng trở lại sân/giờ và form tham gia kèo sau đăng nhập; tách kèo/vãng lai; sửa sân/voucher/khóa nhiều giờ; check-in → thu tiền mặt; admin khóa/gỡ khóa và xóa thông báo. QR dialog không tràn viewport 375px.
- Đã chạy [nâng cấp bổ sung](../database/upgrade_operations.sql) trên database ứng dụng, không import lại schema và giữ nguyên **18 đơn đặt**. Không tạo đơn, thu tiền hoặc khóa sân giả trên database ứng dụng. CLI và test dùng đường dẫn riêng; test không đọc `.env`.
- Xóa ảnh khỏi sân là gỡ liên kết ảnh, không xóa file ảnh cũ khỏi ổ đĩa. Chưa có tác vụ dọn file ảnh sân mồ côi. Khóa admin không tự hủy lịch hiện hữu; chủ sân/khách nhận thông báo để liên hệ xử lý.
