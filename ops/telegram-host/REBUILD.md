# Dựng lại gói Timemark-Telegram-Hosting

Nếu đã tải Timemark-Telegram-Hosting.zip thì dùng trực tiếp gói đó theo [README](README.md).

Thư mục trên GitHub chỉ gồm mã khởi động, cấu hình mẫu và công cụ đóng gói. Mã xử lý bot, API, SePay và render ảnh nằm trong bộ Timemark-Dat-Anh-4-Mau.zip của chủ web. Không tải ZIP gốc lên repo công khai.

Khi cần đóng gói lại, giải nén ZIP gốc trong thư mục riêng trên host. Từ repo nhánh preview/dat-anh-le, chạy lệnh sau bằng Node.js 22.13 trở lên. Đổi các đường dẫn thành đường dẫn thật. Thư mục đích chưa tồn tại và nằm ngoài repo.

```sh
node ops/telegram-host/build.mjs /srv/private/Timemark-App-Hoan-Chinh/service-v2 /srv/private/timemark-bot --check
node ops/telegram-host/build.mjs /srv/private/Timemark-App-Hoan-Chinh/service-v2 /srv/private/timemark-bot
cd /srv/private/timemark-bot
npm ci --omit=dev
npm run setup
```

Điền .env rồi chạy npm run check và npm start. Dùng một tiến trình index.js. Không chạy song song với ops/start-photo-service.mjs hoặc xem-thu.mjs cho cùng bot.