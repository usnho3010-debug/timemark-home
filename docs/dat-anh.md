# Đặt ảnh lẻ

Trang `dat-anh/` chạy độc lập trên GitHub Pages. Chỉ thêm liên kết vào trang chủ. Không thay đổi đường dẫn mua key, sự kiện đăng nhập, bảng giá key, Apps Script hoặc webhook đang chạy.

## Luồng khách hàng

Khách vào **Đặt ảnh lẻ**, chọn mẫu, thêm ảnh và bấm **Tạo ảnh**. Đến lúc khách xác nhận **Đặt ảnh**, ảnh và thông tin mới được gửi sang dịch vụ để lưu bản nháp. Trình duyệt lấy phiên khách qua cookie HttpOnly. Giá, trạng thái, thông tin thanh toán và liên kết tải do máy chủ trả về. Không phát số dư tự động. Không chuyển khách qua Zalo. Khi chưa có API, phần xem trước trên trình duyệt vẫn dùng được và trang báo trạng thái mất kết nối.

## Kết nối đơn trực tuyến

1. Dùng máy chủ riêng cho bản `service-v2` đi kèm Timemark-App-Hoan-Chinh. Giữ máy chủ, kho ảnh, DB, khóa và file cấu hình ngoài repo công khai. Theo hướng dẫn `deploy/VAN-HANH.md` của dịch vụ. Chạy `npm ci --omit=dev` và `npm start` trong thư mục service-v2. Không dùng trình chạy xem-thu.mjs.
2. Đặt `NODE_ENV=production`, `LISTEN_HOST=127.0.0.1`, `PORT=3100`, `PHOTO_SOURCE_ROOT` là đường dẫn tuyệt đối tới thư mục photo-engine. Dùng Chromium với `CHROMIUM_PATH`. Nếu chỉ có một Nginx ở trước Node, đặt `TRUST_PROXY=1`. Không dùng chung webhook, bot đang polling, dữ liệu hoặc tài khoản thanh toán nhận key. Dùng dịch vụ riêng và cấu hình đầy đủ SePay, VietQR, Telegram cùng khóa ký tải ảnh.
3. Qua giao diện quản trị riêng của service-v2 hoặc API nội bộ có xác thực, tạo dịch vụ `goi-ma-anh` với `category=image`, `delivery=manual`, `active=true` và giá VND do chủ web duyệt. Không công khai API quản trị. Khách không được cấp tiền khi mở phiên.
4. Dùng tên miền con HTTPS cùng site với trang chính để cookie phiên khách hoạt động. Dùng cấu hình Nginx trong `ops/photo-api.conf` bên trong server block TLS riêng chỉ phục vụ API ảnh. Giữ nguyên domain GitHub Pages hiện tại. Nếu API chạy trên tên miền con, đổi `photoOrigin` trong `dat-anh/config.js` thành origin HTTPS đã kiểm tra, không thêm đường dẫn hay dấu gạch cuối. Nếu API lỗi, giao diện báo lỗi và giữ nút đặt ảnh tắt cho đến khi kết nối được. Với GitHub Pages, cần đặt origin HTTPS của máy chủ ảnh trước khi hợp nhất. Giá trị mặc định location.origin dành cho máy chủ có cả web và API.
5. Trước khi mở bán, kiểm tra trên staging riêng. Tạo đơn, xác nhận giá và QR, đối chiếu webhook thanh toán, cấp mã qua Telegram, kiểm tra tệp trả về với đúng phiên, từ chối phiên khác và thử hoàn tiền. Xác nhận lịch sao lưu và thời gian lưu ảnh. Không công khai mã truy cập hay thông tin khách hàng.

## Kiểm tra và gỡ tích hợp

Chạy `node tests/verify-photo-orders.mjs` với Node.js 22.13 trở lên. Trên giao diện, thử cả 4 mẫu ở màn hình hẹp và rộng. Kiểm tra nút Đóng, Zalo, Mua key và Mở app trên trang chủ. Khi chưa phát hành, chỉ cần giữ nguyên main. Khi cần tạm dừng đơn mới sau phát hành, dùng cài đặt orders_enabled trên máy chủ riêng để khách vẫn xem được đơn cũ. Trước khi gỡ trang, xử lý các đơn và quyền tải tệp còn hiệu lực.
