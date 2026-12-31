// Prepare a private Node.js hosting directory from the original, extracted service-v2.
// Never place this directory inside the public website.
import { access, mkdir, copyFile, readdir, readFile, writeFile, realpath } from 'node:fs/promises';
import { dirname, join, resolve, relative, sep, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { constants } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const [from, output] = process.argv.slice(2);
if (!from || !output) throw Error('node build.mjs <thư mục service-v2> <thư mục mới ngoài website>');
const source = await realpath(from);
const dest = join(await realpath(dirname(resolve(output))), resolve(output).split(sep).pop());
function within(root, file) {
  const r = relative(root, file);
  return !isAbsolute(r) && r !== '..' && !r.startsWith('..' + sep);
}
if (within(repo, dest) || within(source, dest)) throw Error('Chọn thư mục đích mới ở ngoài website và service-v2.');
const pkg = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'));
if (pkg.name !== 'timemark-service-v2' || pkg.version !== '1.0.0') throw Error('Sai phiên bản service-v2.');
const files = [
  'package-lock.json','public/photo-order-fields.js','photo-engine/package.json',
  'photo-engine/theme-shared.css','photo-engine/renderer/server.mjs','photo-engine/renderer/bridge.js',
  'photo-engine/pilot/photo-snapshot.js','reference/timemark-home/theme-app.css','reference/timemark-home/theme-shared.css',
  'scripts/backup.mjs','scripts/restore.mjs'
];
for (const [folder,allowed] of [
  ['src',/^(app|bank-transfer|business|db|photo-editor|photo-notification|reports|sepay|telegram|telegram-poll|utils)\.js$/],
  ['migrations',/^0(0[1-9]|10|11)_[a-z_]+\.sql$/],
  ['photo-engine/app',/^(index\.html|order\.html|photo-fields\.js|reference-clock\.ttf|Social Gothic Soft\.otf|(attendance-template|completion-app|patrol-template|responsive-ui|theme-app)\.css)$/],
  ['photo-engine/app/attendance-assets',/^(OFL-(Oswald|RobotoCondensed)\.txt|(Oswald|RobotoCondensed)\.ttf)$/]
]) {
  for (const f of await readdir(join(source,folder), {withFileTypes:true})) {
    if (f.isFile() && allowed.test(f.name)) files.push(folder+'/'+f.name);
  }
}
const bundle = ['index.js','hosting.js','setup.mjs','README.md','config.env.example','Dockerfile','.dockerignore','.gitignore'];
if (files.length + bundle.length + 1 !== 56) throw Error('Bộ file nguồn thiếu hoặc khác phiên bản.');
const inputs = [];
for (const [root, names] of [[here,bundle],[source,files]]) {
  for (const name of names) {
    const path = await realpath(join(root, name));
    if (!within(root,path)) throw Error('Đường dẫn ngoài thư mục nguồn.');
    await access(path, constants.R_OK);
    inputs.push([name,path]);
  }
}
if (process.argv.includes('--check')) {
  console.log('OK: 56 tệp. Chưa ghi dữ liệu.');
} else {
  await mkdir(dest, { mode:0o700 });
  for (const [name,path] of inputs) {
    const out = join(dest,name);
    await mkdir(dirname(out), {recursive:true});
    await copyFile(path,out,constants.COPYFILE_EXCL);
  }
  pkg.scripts = { start:'node index.js', setup:'node setup.mjs', check:'node index.js --check' };
  pkg.main = 'index.js';
  await writeFile(join(dest,'package.json'), JSON.stringify(pkg,null,2)+'\n', {flag:'wx'});
  console.log('Đã tạo thư mục hosting. Đọc README.md trước khi chạy.');
}
