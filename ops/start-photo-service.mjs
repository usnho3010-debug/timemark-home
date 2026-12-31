// Run on the private photo host, never inside a GitHub Pages build.
// The backend is the service-v2 folder shipped in Timemark-Dat-Anh-4-Mau.zip.
import { resolve, join, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { access, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';

const env = process.env;
if (!env.PHOTO_SERVICE_DIR || !isAbsolute(env.PHOTO_SERVICE_DIR)) {
  throw Error('PHOTO_SERVICE_DIR phải là đường dẫn tuyệt đối tới service-v2.');
}
const dir = resolve(env.PHOTO_SERVICE_DIR);
const moduleURL = name => pathToFileURL(join(dir, 'src', name)).href;
const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'));
if (pkg.name !== 'timemark-service-v2' || pkg.version !== '1.0.0') {
  throw Error('Cần đúng bộ Timemark Service V2 đi kèm ứng dụng 4 mẫu.');
}
for (const name of ['src/server.js','src/telegram.js','src/telegram-poll.js','src/sepay.js',
  'src/photo-editor.js','photo-engine/app/index.html','photo-engine/app/order.html',
  'photo-engine/renderer/server.mjs','migrations/011_photo_notification_details.sql']) {
  await access(join(dir, name), constants.R_OK);
}
env.NODE_ENV = 'production';
env.LISTEN_HOST = '127.0.0.1';
env.PHOTO_SOURCE_ROOT = join(dir, 'photo-engine');
env.PORT ||= '3100';
env.TELEGRAM_MODE ||= 'polling';
if (!['polling','webhook'].includes(env.TELEGRAM_MODE)) throw Error('Chọn polling hoặc webhook.');
const { createApp } = await import(moduleURL('app.js'));
const { addService, photoCodeServiceId } = await import(moduleURL('business.js'));
const { openDatabase } = await import(moduleURL('db.js'));
if (typeof createApp !== 'function' || photoCodeServiceId !== 'goi-ma-anh') throw Error('API ảnh không tương thích.');

if (process.argv.includes('--check')) {
  console.log('OK: service-v2, API ảnh, Telegram, SePay và bộ tạo ảnh. Chưa mở cổng hoặc kết nối bot.');
} else {
  const required = ['APP_URL','DATABASE_PATH','PRIVATE_STORAGE_PATH','CHROMIUM_PATH',
    'ADMIN_API_TOKEN','ASSET_SIGNING_SECRET','TELEGRAM_BOT_TOKEN','TELEGRAM_ADMIN_CHAT_ID',
    'TELEGRAM_ADMIN_USER_IDS','SEPAY_API_KEY','SEPAY_BANK_ACCOUNT','VIETQR_BANK_BIN','VIETQR_ACCOUNT_NAME'];
  if (env.TELEGRAM_MODE === 'webhook') required.push('TELEGRAM_WEBHOOK_SECRET');
  const missing = required.filter(k => !env[k]?.trim() || env[k].startsWith('REPLACE_'));
  if (missing.length) throw Error('Thiếu cấu hình riêng cho dịch vụ ảnh — ' + missing.join(', '));
  if (new URL(env.APP_URL).protocol !== 'https:') throw Error('APP_URL phải dùng HTTPS.');
  if (![env.DATABASE_PATH, env.PRIVATE_STORAGE_PATH, env.CHROMIUM_PATH].every(isAbsolute)) {
    throw Error('Kiểm tra đường dẫn cơ sở dữ liệu, thư mục ảnh và Chromium.');
  }
  await access(env.CHROMIUM_PATH, constants.X_OK);
  const db = openDatabase();
  try {
    const existing = db.prepare('SELECT category,delivery FROM services WHERE id=?').get(photoCodeServiceId);
    if (!existing) {
      const price = Number(env.PHOTO_PRICE_VND);
      if (!Number.isSafeInteger(price) || price < 1 || price > 1_000_000_000) {
        throw Error('Cần PHOTO_PRICE_VND hợp lệ để tạo dịch vụ lần đầu.');
      }
      addService(db, { id:photoCodeServiceId, name:'Đặt ảnh Timemark', category:'image', delivery:'manual', price }, 'photo-setup');
    } else if (existing.category !== 'image' || existing.delivery !== 'manual') {
      throw Error('Mã dịch vụ đã có cấu hình khác. Không ghi đè.');
    }
  } finally {
    db.close();
  }
  // Use the original worker for payment reconciliation, bot replies, rendering and private downloads.
  await import(moduleURL('server.js'));
}
