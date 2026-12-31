# Timemark · Bot Telegram và API đặt ảnh

Gói dùng Node.js 22.13 trở lên, khuyến nghị Node.js 24, một tiến trình chạy liên tục và ổ lưu trữ bền vững. Có thể dùng Docker hoặc hosting Node.js. Hosting chỉ có PHP hoặc GitHub Pages không chạy được bot này. Không tải mã nguồn, .env hay dữ liệu lên thư mục website công khai.

## 1. Chạy bot

Giải nén vào thư mục ứng dụng riêng. Tệp khởi động là index.js. Nếu dùng Docker, build bằng Dockerfile, gắn volume ghi được cho người dùng node tại /data và khai báo biến môi trường trên host. Với hosting Node.js, mở terminal ở thư mục có package.json.

```sh
npm ci --omit=dev
npm run setup
```

Lệnh setup tạo .env có khóa ký ngẫu nhiên và giữ nguyên tệp cũ nếu có. Có thể dùng bảng Environment Variables thay thế. Không gửi token vào chat hoặc commit .env. Các giá trị trên hosting được ưu tiên hơn .env.

| Biến | Điền gì |
| --- | --- |
| TELEGRAM_BOT_TOKEN | Token bot do BotFather cấp |
| TELEGRAM_ADMIN_CHAT_ID | ID chat nhận đơn, giữ dấu trừ nếu là nhóm |
| TELEGRAM_ADMIN_USER_IDS | ID người được trả lời, cách nhau bằng dấu phẩy |
| DATA_DIR | Thư mục dữ liệu bền vững, ngoài web root. Docker dùng /data |

Giữ PHOTO_ACCEPT_ORDERS=0 để kiểm tra riêng bot. Đặt PORT nếu hosting chỉ định cổng. Ứng dụng cũng nhận SERVER_PORT và mặc định dùng 3100.

```sh
npm run check
npm start
```

Chỉ chạy một bản bot. Nếu bảng điều khiển đã khởi động index.js, không chạy npm start lần hai. Dùng một bot riêng chưa gắn webhook và chưa có tiến trình khác polling. Ứng dụng không tự xóa webhook. Kiểm tra log Telegram polling connected, gửi /menu trong đúng chat bằng đúng tài khoản. GET /healthz báo telegram và photoOrders. Lỗi 409 từ Telegram thường cần kiểm tra tiến trình polling khác hoặc webhook cũ.

## 2. Nối web và nhận đơn

Chế độ chỉ bot không nhận đơn ảnh mới. Để triển khai cả dịch vụ, cần Chromium chạy được ở chế độ headless, thư mục dữ liệu ghi được và một tên miền con HTTPS cùng site với timemark.id.vn. Dùng máy chủ riêng cho dịch vụ ảnh, không thay webhook mua key. Cấu hình reverse proxy cho phép body tới 25 MB, hỗ trợ OPTIONS, thời gian chờ 100 giây và chuyển tiếp tới cổng Node. Nếu chỉ có một proxy tin cậy, đặt TRUST_PROXY=1 và cấu hình proxy ghi đè X-Forwarded-For bằng địa chỉ khách.

- Đặt FRONTEND_ORIGIN=https://timemark.id.vn hoặc origin chính xác của web đã duyệt, không thêm dấu / cuối.
- Đặt PHOTO_PRICE_VND theo giá bán mong muốn trước khi bật. Mẫu đang đặt 20000. Lần đầu chạy sẽ tạo dịch vụ. Lần sau chương trình kiểm tra giá đã lưu để tránh ghi đè ngoài ý muốn.
- Khai báo CHROMIUM_PATH nếu Chromium không nằm ở vị trí mặc định. Dockerfile đã chỉ định /usr/bin/chromium.
- Điền SEPAY_API_KEY, SEPAY_BANK_ACCOUNT, VIETQR_BANK_BIN, VIETQR_ACCOUNT_NAME. Giữ ASSET_SIGNING_SECRET ổn định, ít nhất 32 ký tự ngẫu nhiên. Nếu dùng biến môi trường thay .env, tự tạo khóa bằng trình quản lý bí mật.
- Trên SePay, tạo webhook riêng cho POST /api/webhooks/sepay của tên miền bot. Dùng xác thực API Key đúng với SEPAY_API_KEY. Không đặt webhook Telegram vì bot dùng polling.
- Trong dat-anh/config.js của nhánh preview/dat-anh-le, thay location.origin bằng chuỗi origin HTTPS thực tế của máy chủ ảnh. Không đưa thông tin xác thực vào tệp này. Đảm bảo phía khách dùng đúng origin trong FRONTEND_ORIGIN.
- Đổi PHOTO_ACCEPT_ORDERS=1, chạy npm run check rồi khởi động lại một tiến trình. Kiểm tra /healthz và gửi /menu. Lệnh check kiểm tra cấu hình cùng khả năng mở Chromium khi bật nhận đơn, chưa thực hiện giao dịch hay gửi tin.

## 3. Xử lý đơn

Khách chọn mẫu, bấm Tạo ảnh, Đặt ảnh, xác nhận rồi thanh toán. Sau khi máy chủ xác nhận thanh toán, bot gửi đơn đến chat quản trị. Trả lời đúng tin nhắn của đơn bằng 14 ký tự chữ Latin hoặc số. Hệ thống gắn mã vào đúng ảnh, xuất PNG và cho chủ đơn tải tại Đơn ảnh của tôi trên cùng trình duyệt. Mã này do người vận hành cung cấp, không có bước xác thực bên ngoài.

Các lệnh có sẵn gồm /start, /menu, /waiting, /orders, /data và /don kèm mã đơn. Không chia sẻ ảnh, mã đơn hoặc tọa độ của khách cho người không có quyền. Sao lưu đồng bộ cơ sở dữ liệu và thư mục images trước khi nâng cấp. Không chạy hai tiến trình dùng chung một bot hoặc hai máy chủ có dữ liệu tách rời.

## Thành phần

- index.js khởi động bot, hàng đợi và máy chủ.
- hosting.js giới hạn các đường dẫn API và origin của website.
- src/telegram.js xử lý đơn và phản hồi cấp mã. src/telegram-poll.js nhận cập nhật.
- src/photo-editor.js và photo-engine/ tạo ảnh. src/sepay.js đối soát thanh toán.
- Gói truyền qua máy chủ cục bộ không có token, dữ liệu khách hoặc node_modules. Không cần chạy xem-thu.mjs.
