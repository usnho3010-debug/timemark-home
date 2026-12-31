import { readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
const target = new URL('.env', import.meta.url);
const sample = await readFile(new URL('config.env.example', import.meta.url), 'utf8');
try {
  await writeFile(target, sample.replace(/^ASSET_SIGNING_SECRET=$/m, 'ASSET_SIGNING_SECRET=' + randomBytes(32).toString('hex')),
    { flag:'wx', mode:0o600 });
  console.log('Đã tạo .env và khóa ký tải ảnh. Điền thông tin riêng trước khi chạy.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Giữ nguyên .env hiện tại. Không tạo khóa mới.');
}
