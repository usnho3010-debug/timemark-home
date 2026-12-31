import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { configure, gateway, checkBrowser } from './hosting.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const envFile = resolve(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const env = process.env;
const config = configure(env, root);
// Management is via Telegram only. No admin HTTP endpoints are exposed.
env.ADMIN_API_TOKEN = randomBytes(32).toString('hex');
const { createApp } = await import('./src/app.js');
const { openDatabase } = await import('./src/db.js');
const { addService, photoCodeServiceId } = await import('./src/business.js');
const { flushOutbox } = await import('./src/telegram.js');
const { startTelegramPolling } = await import('./src/telegram-poll.js');

if (config.sales) await checkBrowser(env);
if (process.argv.includes('--check')) {
  console.log('OK cấu hình và phụ thuộc. Chế độ ' + (config.sales ? 'đơn ảnh' : 'chỉ bot') + '. Chưa kiểm tra kết nối Telegram hoặc SePay.');
  process.exit(0);
}
const db = openDatabase();
const app = createApp(db);
if (!app.locals.photoEditor) throw Error('Thiếu photo-engine. Kiểm tra gói cài đặt.');
if (config.sales) {
  const service = db.prepare('SELECT * FROM services WHERE id=?').get(photoCodeServiceId);
  if (!service) addService(db, { id:photoCodeServiceId, name:'Đặt ảnh Timemark', category:'image',
    delivery:'manual', price:config.price }, 'photo-setup');
  else if (service.category !== 'image' || service.delivery !== 'manual' || !service.active ||
    (service.sale_price ?? service.price) !== config.price) {
    throw Error('Giá hoặc loại dịch vụ đã lưu khác cấu hình. Kiểm tra dữ liệu trước khi mở bán.');
  }
}
let polling, closing = false, outboxJob, photoJob, timer;
const api = gateway(app, config, () => Boolean(polling?.status().connected));
const server = api.listen(config.port, config.host, () => {
  console.log('Timemark Telegram · port ' + config.port + ' · ' + (config.sales ? 'checkout' : 'bot only'));
  polling = startTelegramPolling(db);
  app.locals.telegramPolling = polling;
  const tick = () => {
    if (closing) return;
    outboxJob ??= flushOutbox(db).catch(() => console.error('Không gửi được hàng đợi Telegram.')).finally(() => { outboxJob = null; });
    if (config.sales) photoJob ??= app.locals.photoEditor.processNext()
      .catch(() => console.error('Có lỗi trong hàng đợi ảnh.')).finally(() => { photoJob = null; });
  };
  timer = setInterval(tick, 1800);
  tick();
});
async function close() {
  if (closing) return;
  closing = true;
  clearInterval(timer);
  const stop = new Promise(done => server.close(done));
  await Promise.allSettled([stop, polling?.close(), outboxJob, photoJob]);
  await app.locals.photoEditor.close();
  db.close();
}
for (const signal of ['SIGTERM','SIGINT']) process.once(signal, () => close().catch(() => process.exit(1)));
