# Đặt ảnh lẻ trên web

## Khách đặt và tải ảnh

Chọn **Đặt ảnh lẻ** trên trang chủ, thêm ảnh và thông tin, chọn một trong bốn mẫu rồi bấm **Tạo ảnh**. Bấm **Đặt ảnh** và xác nhận để gửi bản nháp cho máy chủ. Xem lại tại **Đơn ảnh của tôi**, sau đó thanh toán theo giá máy chủ trả về. Phiên khách bắt đầu với số dư bằng 0. Ảnh gốc chỉ gửi đến dịch vụ sau khi khách xác nhận. Chức năng GPS có thể tra địa chỉ qua OpenStreetMap.

## Cấp mã qua Telegram

Khi nhận thanh toán hợp lệ, service-v2 gửi thông báo đến chat quản trị gồm mã đơn, ngày, giờ, địa chỉ và tọa độ khách xác nhận. Người quản trị được phép trả lời đúng tin đơn bằng 14 chữ cái Latin hoặc chữ số. Dịch vụ đối chiếu chat, người gửi và tin nhắn, in mã vào ảnh và chuyển đơn sang hoàn thành. Khách mở lại trang trên cùng trình duyệt và bấm **Tải ảnh hoàn chỉnh**. Liên kết tải có thời hạn và cần phiên của chủ đơn.

## Vận hành trên máy chủ riêng

GitHub Pages phục vụ giao diện. Máy chủ riêng chạy Node.js, SQLite, Chromium, bot và bộ xử lý ảnh. Không đưa token, cơ sở dữ liệu, ảnh hay ZIP máy chủ vào repo công khai. Không dùng chung webhook, bot đang polling, dữ liệu hoặc tài khoản nhận tiền với dịch vụ mua key cũ.

1. Giải nén Timemark-Dat-Anh-4-Mau.zip trên máy chủ. Dùng Node.js 22.13 trở lên, cài Chromium và chạy `npm ci --omit=dev` trong thư mục service-v2. Giữ nguyên nội dung thư mục này.
2. Dùng mẫu `service-v2/deploy/production.env.example` để tạo tệp cấu hình riêng ngoài web root. Bổ sung `PHOTO_SERVICE_DIR` là đường dẫn tuyệt đối tới service-v2 và `PHOTO_PRICE_VND` là giá duyệt lần đầu. Khai báo thông tin SePay, VietQR, Telegram cùng khóa ký và đường dẫn lưu trữ riêng. Ghi đúng danh sách ID quản trị Telegram. Chọn polling hoặc webhook. Không dùng đồng thời cả hai.
3. Trong repo này, chạy `node --env-file=/etc/timemark/photo.env ops/start-photo-service.mjs --check` để kiểm tra phiên bản và phụ thuộc. Lệnh này chưa kiểm tra bot hoặc tiền thật. Khi đã duyệt triển khai, chạy cùng lệnh bỏ `--check`. Trình khởi động dùng mã service-v2 gốc, chỉ tạo dịch vụ goi-ma-anh khi chưa có và không thay đổi giá đã lưu.
4. Cấu hình HTTPS trên tên miền con riêng cùng site với timemark.id.vn. Nạp `ops/photo-api.conf` trong server block Nginx của API ảnh. Dùng upstream 127.0.0.1 cổng 3100 và TRUST_PROXY=1 khi chỉ có một reverse proxy. Giữ độc lập cấu hình DNS, GitHub Pages, Apps Script và webhook bán key.
5. Trong `dat-anh/config.js`, đặt `photoOrigin` thành origin HTTPS của máy chủ ảnh đã kiểm tra, không kèm đường dẫn hoặc dấu gạch cuối. Mặc định location.origin dành cho môi trường chạy chung trang web và API. Phải kết nối máy chủ ảnh trước khi hợp nhất vào nhánh main trên GitHub Pages. Trang báo lỗi khi chưa có API và không tạo đơn giả.
6. Dùng `node tests/verify-photo-orders.mjs` để kiểm tra giao diện. Trên staging, thử với hai phiên riêng, webhook trùng, mã sai định dạng, sai người trả lời, cấp mã đúng và tải PNG bằng phiên chủ đơn. Kiểm tra sao lưu và khôi phục theo hướng dẫn của service-v2. Chỉ mở bán sau khi luồng thật đã được duyệt.

Để dừng nhận đơn mới, dùng cấu hình orders_enabled của dịch vụ ảnh. Duy trì quyền truy cập của khách cho tới khi xử lý hết các đơn đã nhận.
