import express from 'express';
import { resolve, join } from 'node:path';
import { existsSync } from 'node:fs';

export function configure(env, root) {
  const required = name => {
    const val = env[name]?.trim();
    if (!val || val.startsWith('REPLACE_')) throw Error('Thiếu ' + name);
    return val;
  };
  const port = Number(env.PORT || env.SERVER_PORT || 3100);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('PORT không hợp lệ.');
  if (!['0','1'].includes(env.PHOTO_ACCEPT_ORDERS || '0')) throw Error('PHOTO_ACCEPT_ORDERS chỉ nhận 0 hoặc 1.');
  const sales = env.PHOTO_ACCEPT_ORDERS === '1';
  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(required('TELEGRAM_BOT_TOKEN'))) throw Error('Kiểm tra TELEGRAM_BOT_TOKEN.');
  if (!/^-?[1-9]\d*$/.test(required('TELEGRAM_ADMIN_CHAT_ID'))) throw Error('Kiểm tra TELEGRAM_ADMIN_CHAT_ID.');
  if (!required('TELEGRAM_ADMIN_USER_IDS').split(',').every(id => /^[1-9]\d*$/.test(id.trim()))) throw Error('Kiểm tra TELEGRAM_ADMIN_USER_IDS.');
  env.NODE_ENV = 'production';
  env.TELEGRAM_MODE = 'polling';
  env.PHOTO_SOURCE_ROOT = join(root,'photo-engine');
  const storage = resolve(root, env.DATA_DIR || './data');
  env.DATABASE_PATH = join(storage,'orders.sqlite');
  env.PRIVATE_STORAGE_PATH = join(storage,'images');
  const origin = env.FRONTEND_ORIGIN || 'https://timemark.id.vn';
  if (!origin.startsWith('https://') || new URL(origin).origin !== origin) throw Error('FRONTEND_ORIGIN cần origin HTTPS, không có dấu / cuối.');
  const price = Number(env.PHOTO_PRICE_VND);
  if (sales) {
    for (const name of ['SEPAY_API_KEY','SEPAY_BANK_ACCOUNT','VIETQR_BANK_BIN','VIETQR_ACCOUNT_NAME','ASSET_SIGNING_SECRET']) required(name);
    if (env.ASSET_SIGNING_SECRET.length < 32) throw Error('ASSET_SIGNING_SECRET quá ngắn.');
    if (!Number.isSafeInteger(price) || price < 1 || price > 1000000000) throw Error('PHOTO_PRICE_VND không hợp lệ.');
  }
  return {port,host:env.LISTEN_HOST || '0.0.0.0',sales,origin,price};
}

export async function checkBrowser(env) {
  const choices = [env.CHROMIUM_PATH,'/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/google-chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];
  env.CHROMIUM_PATH = choices.find(p => p && existsSync(p)) || '';
  if (!env.CHROMIUM_PATH) throw Error('Không tìm thấy Chromium. Đặt CHROMIUM_PATH.');
  const {chromium} = await import('playwright-core');
  const browser = await chromium.launch({executablePath:env.CHROMIUM_PATH, headless:true, timeout:20000});
  await browser.close();
}

export function gateway(app, config, connected) {
  const web = express();
  web.disable('x-powered-by');
  web.use((req,res,next) => {
    res.set('Cache-Control','no-store');
    if (req.path === '/healthz' && req.method === 'GET') {
      const online = connected();
      return res.status(online ? 200 : 503).json({telegram:online, photoOrders:config.sales});
    }
    if (!config.sales) return res.status(503).json({error:'Dịch vụ ảnh chưa mở.'});
    if (req.path === '/api/webhooks/sepay' && req.method === 'POST') return next();
    if (!/^\/api\/(?:photo-session|photo-drafts(?:\/[A-Za-z0-9_-]+(?:\/(?:preview|visibility|transfer|download))?)?|photo-assets\/[A-Za-z0-9_-]+|orders)$/.test(req.path)) return res.sendStatus(404);
    const origin = req.get('Origin');
    if (origin && origin !== config.origin) return res.sendStatus(403);
    if (!origin && !['GET','HEAD'].includes(req.method)) return res.sendStatus(403);
    res.vary('Origin');
    res.set({'Access-Control-Allow-Origin':config.origin, 'Access-Control-Allow-Credentials':'true',
      'Access-Control-Allow-Headers':'Content-Type, X-CSRF-Token, Prefer',
      'Access-Control-Allow-Methods':'GET, POST, PATCH, DELETE, OPTIONS'});
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    if (!connected() && req.method === 'POST' && (req.path === '/api/orders' || req.path.endsWith('/transfer'))) {
      return res.status(503).json({error:'Bot đang kết nối lại. Vui lòng chờ trước khi thanh toán.'});
    }
    next();
  });
  web.use(app);
  return web;
}
