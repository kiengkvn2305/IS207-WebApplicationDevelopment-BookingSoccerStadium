# Kịch bản & Dữ liệu Demo — Booking Stadium

Tài liệu này hướng dẫn cách nạp nhanh bộ dữ liệu mẫu theo ngày hiện tại (`Asia/Ho_Chi_Minh`) và luồng trình diễn toàn bộ hệ thống trong 5–7 phút.

## 1. Khởi tạo & Reset dữ liệu demo trong 1 lệnh

Mở PowerShell tại thư mục gốc dự án sau khi đã bật MySQL trong XAMPP và import `database/schema.sql`:

```powershell
& C:\xampp\php\php.exe database/seed-demo.php --reset
```

Khởi chạy web server local:

```powershell
& C:\xampp\php\php.exe -S 127.0.0.1:8088 -t public public/index.php
```

Truy cập trình duyệt tại: `http://127.0.0.1:8088/`

> **Mẹo:** Trước khi lên bảo vệ hoặc sau khi tập demo thử nghiệm, chỉ cần chạy lại `seed-demo.php --reset` để đưa toàn bộ lịch sân, QR check-in hôm nay, kèo giao hữu và số liệu KPI về trạng thái chuẩn ban đầu.

---

## 2. Tài khoản & Mã giảm giá mẫu

| Vai trò | Email | Mật khẩu | Ghi chú khi demo |
|---|---|---|---|
| **Khách hàng chính** | `khach@sannha.vn` | `Demo@12345` | Có sẵn lịch sử đủ trạng thái, 1 đơn hôm nay để test QR check-in, 1 đơn ngày mai để test hủy 2 bước, 1 kèo đang chờ duyệt đối thủ/vãng lai. |
| **Chủ sân chính** | `chusan@sannha.vn` | `Demo@12345` | **Cụm sân Thủ Đức Arena** (4 sân, có ảnh thật, đủ VietQR, 10+ đơn doanh thu tháng/năm, 1 đơn chờ hoàn tiền, KPI mục tiêu). |
| **Admin** | `admin@sannha.vn` | `Admin@12345` | Quản trị hệ thống, duyệt chủ sân mới, khóa/mở khóa sân, quản lý voucher & nhật ký. |
| **Chủ sân chờ duyệt** | `chusan.moi@sannha.vn` | `Demo@12345` | Tài khoản `pending` của **Cụm sân Tân Bình Park** để demo Admin duyệt tài khoản. |
| Chủ sân phụ | `chusan2@sannha.vn`, `chusan3@sannha.vn` | `Demo@12345` | **Làng Đại Học Sport** & **Bình Thạnh Turf** giúp danh sách tìm sân có nhiều cụm sân & khu vực khác nhau. |
| Khách hàng phụ | `quan.nguyen@sannha.vn`, `nam.tran@sannha.vn`, `bao.le@sannha.vn` | `Demo@12345` | Tạo sự đa dạng cho bảng đánh giá, lịch sử giao dịch và kèo giao hữu. |

### Mã Voucher có sẵn

| Mã | Loại giảm | Điều kiện | Phạm vi |
|---|---|---|---|
| `CHAOHE20` | Giảm **20%** | Đơn tối thiểu 200.000đ | Toàn hệ thống (Admin) |
| `GIAM50K` | Giảm **50.000đ** | Đơn tối thiểu 300.000đ | Toàn hệ thống (Admin) |
| `THUDUC15` | Giảm **15%** | Đơn tối thiểu 200.000đ | Riêng **Cụm sân Thủ Đức Arena** |
| `HETHAN10` | Giảm 10% | Đã hết hạn | Dùng để demo thông báo từ chối mã hết hạn |

---

## 3. Luồng Demo Gợi Ý (5–7 phút)

### Bước 1: Trải nghiệm Khách hàng & Giao diện (`khach@sannha.vn`)
1. Vào mục **Khám phá**: giới thiệu hero, **Sân được đánh giá cao** và bấm nút đổi giao diện sáng/tối (**Real Madrid · Santiago Bernabéu** ↔ **Manchester United · Old Trafford**).
2. Vào **Đặt sân**: thử tìm kiếm + mở **Bộ lọc nâng cao** (khu vực, khoảng giá, GPS) → chọn **ngày mai** → chọn **Cụm sân Thủ Đức Arena** → chọn giờ trống trên `Sân 5A` → nhập mã `CHAOHE20` để thấy giá giảm → xác nhận đặt sân.
3. Vào **Lịch đặt của tôi**:
   - Lọc theo các chip trạng thái (`Tất cả`, `Đã thanh toán`, `Chưa thanh toán`, `Đã hủy`, `Hết hạn`).
   - Chọn đơn **hôm nay (`DM500001` — Sân 5A)** → bấm **Mã QR check-in** → bấm **Lưu ảnh QR**. *(Giữ tab này mở hoặc mở sang cửa sổ riêng để thấy trạng thái tự động đồng bộ sau bước check-in.)*

### Bước 2: Vận hành Chủ sân & Báo cáo KPI (`chusan@sannha.vn`)
*(Nên mở ở trình duyệt khác hoặc cửa sổ ẩn danh để giữ song song 2 phiên Khách & Chủ sân.)*
1. Vào **Quét mã check-in**: tải ảnh QR vừa lưu → kiểm tra màn hình xem trước → bấm **Đã checkin**. Quan sát tab của khách tự cập nhật sang trạng thái đã check-in.
2. Vào **Lịch đặt** (hoặc **Khung giờ**):
   - Bấm **Thanh toán** đúng đơn vừa check-in → thử nhập số tiền khách đưa để xem tính tiền thừa hoặc xem mã VietQR → xác nhận **Đã thanh toán**.
   - Bấm **Đã hoàn tiền** cho đơn `DM400002` đang chờ hoàn để thấy cập nhật sổ hoàn tiền.
3. Vào **Khung giờ**: chọn nhiều ô giờ trống trên ngày mai → bấm **Khóa giờ đã chọn** để minh họa khóa bảo trì nhiều giờ cùng lúc.
4. Vào **Doanh thu & KPI**:
   - Xem biểu đồ doanh thu tháng hiện tại (cột Thực thu + đường Sau hoàn), chuyển qua **Cả năm** để xem đủ 12 tháng, xem thanh tiến độ KPI.
   - Bấm **Xuất Excel (`.xlsx`)** để tải xuống file báo cáo 5 sheet.

### Bước 3: Cộng đồng kèo giao hữu & Đá vãng lai (`khach@sannha.vn`)
1. Vào **Tìm đối thủ giao hữu**: thấy kèo của **FC Làng Đại Học** (ngày mai) để gửi lời thách đấu; kéo xuống phần quản lý kèo của mình (**FC Thủ Đức United**) để duyệt lời mời từ **FC Linh Trung**.
2. Vào **Đá vãng lai**: duyệt hoặc quản lý yêu cầu tham gia cá nhân từ **Lê Quốc Bảo**.

### Bước 4: Quản trị Admin (`admin@sannha.vn`)
1. Vào **Tổng quan**: xem các thẻ thống kê hệ thống.
2. Vào **Tài khoản**: thấy **Võ Hoàng Long (Cụm sân Tân Bình Park)** ở đầu bảng với trạng thái chờ duyệt → bấm **Duyệt**.
3. Vào **Sân của chủ sân**: minh họa tính năng **Khóa sân** kèm lý do (khóa độc lập với chủ sân, gửi thông báo tự động).
4. Lướt nhanh **Voucher**, **Đánh giá** (ẩn/hiện bình luận) và **Nhật ký hoạt động** (audit log).
