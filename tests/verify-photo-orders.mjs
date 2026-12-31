import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(resolve(root, path), 'utf8');
const page = read('dat-anh/index.html');
const checkout = read('dat-anh/checkout.js');
const home = read('index.html');
for (const path of ['editor', 'checkout', 'config', 'photo-order-fields', 'photo-fields']) {
  execFileSync(process.execPath, ['--input-type=module','--check'], {input:read('dat-anh/' + path + '.js')});
}
for (const match of page.matchAll(/(?:href|src)="(\.\.?\/[^"?#]+)(?:\?[^"]*)?"/g)) {
  if (match[1] !== '../') assert(readFileSync(resolve(root,'dat-anh',match[1])).length);
}
const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(ids).size, ids.length);
for (const id of ['wmStyle','imageInput','c','photoOrderConfirmation','photoOrderForm','orders','preview','previewLocal']) assert(ids.includes(id), id);
assert.equal((home.match(/href="dat-anh\/"/g) || []).length, 3);
for (const old of ['app/', 'app/buy.html', 'guide.html', 'guide-page.html']) assert(home.includes('href="' + old + '"'));
assert(home.includes('index,follow,max-image-preview:large'));
assert(!/contactOrder|zalo\.me|manual|order-test|thu-van-hanh|preview-credit|local-preview|script\.google\.com|tm_theme|initialPhotoGuestBalance/.test(page + checkout + read('dat-anh/editor.js')));
assert(checkout.includes("credentials:'include'") && checkout.includes('X-CSRF-Token'));
assert(page.includes('>Tạo ảnh</button>') && page.includes('>Đặt ảnh</button>'));
for (const path of ['/api/photo-session', '/api/photo-drafts', '/api/orders', '/transfer', '/download']) assert(checkout.includes(path));
const load = path => import('data:text/javascript;base64,' + Buffer.from(read(path)).toString('base64'));
const { normalizePhotoOrder, fieldsForPhotoOrder, photoOrderFields } = await load('dat-anh/photo-order-fields.js');
const { styles } = await load('dat-anh/photo-fields.js');
const values = {date:'29/02/2028',time:'08:04',address:'Điểm A',latitude:'10,25',longitude:'106.1'};
const data = normalizePhotoOrder(values);
assert.equal(data.latitude, '10.25');
assert.equal(data.date, '2028-02-29');
for (const bad of [{time:'24:00'}, {date:'29/02/2027'}, {latitude:91}, {longitude:-181}, {address:'  '}]) {
  assert.throws(() => normalizePhotoOrder({ ...values, ...bad }));
}
assert.deepEqual(Object.keys(styles), ['v3','attendance','completion','patrol']);
for (const style of Object.keys(styles)) {
  assert(page.includes('option value="' + style + '"'));
  const fields = fieldsForPhotoOrder(style, data);
  assert.equal(fields[photoOrderFields[style].address], values.address);
  for (const name of Object.keys(fields)) assert(styles[style].text.split(' ').includes(name), name);
}
console.log('PASS: photo links, local assets, IDs, JS syntax, service separation, validation and all four templates.');
