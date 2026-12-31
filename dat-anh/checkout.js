import { photoOrigin } from './config.js';

const manual = photoOrigin === null;
if (!manual) {
  const api = new URL(photoOrigin);
  const local = api.origin === location.origin && ['127.0.0.1', 'localhost'].includes(api.hostname);
  if (api.origin !== photoOrigin || (!local && api.protocol !== 'https:')) throw Error('Địa chỉ dịch vụ không hợp lệ.');
}

import { styles } from './photo-fields.js';
import { displayPhotoDate, fieldsForPhotoOrder, normalizePhotoOrder, photoOrderFields } from './photo-order-fields.js';

const byId = (id) => document.getElementById(id);
const money = new Intl.NumberFormat('vi-VN', { style:'currency', currency:'VND' });
const date = new Intl.DateTimeFormat('vi-VN', { dateStyle:'short', timeStyle:'short' });
const states = { draft:'Chưa thanh toán', waiting:'Chờ cấp mã ảnh', rendering:'Đang in mã lên ảnh',
  done:'Hoàn thành', cancelled:'Đã hủy', refunded:'Đã hoàn tiền', transfer:'Chờ chuyển khoản', review:'Đang đối soát', preparing:'Đang tạo bản xem trước' };
const styleNames = { v3:'Mẫu 1', attendance:'Mẫu 2', completion:'Mẫu 3', patrol:'Mẫu 4 — Tuần tra' };
const orderFilters = {
  all:order => !order.hidden,
  open:order => !order.hidden && ['draft','waiting','rendering'].includes(order.state),
  done:order => !order.hidden && order.state === 'done',
  hidden:order => order.hidden,
};
const emptyMessages = { all:'Chưa có đơn ảnh.', open:'Không có đơn đang chờ.', done:'Chưa có đơn hoàn thành.', hidden:'Chưa có đơn đã ẩn.' };
const filters = byId('photoOrderFilters');
const list = byId('list');
const previewDialog = byId('photoOrderPreview');
const previewImage = byId('photoOrderPreviewImage');
const confirmDialog = byId('photoOrderConfirmation');
const confirmForm = byId('photoOrderForm');
const confirmStatus = byId('photoConfirmStatus');
const confirmButton = confirmForm.querySelector('[type="submit"]');
let previewUrl;
let activeFilter = 'all';
let orderView;
let busy = false;
let watchOrders = false;
let refreshVersion = 0;
let lastView = '';
let confirmImage;
let lastDetails;
let gpsRequest = 0;

function status(message) {
  byId('msg').textContent = message;
}

async function request(path, { body, csrf, prefer, method = body ? 'POST' : 'GET' } = {}) {
  if (manual || !path.startsWith('/api/')) throw Error('Chưa kết nối dịch vụ đặt ảnh.');
  const response = await fetch(new URL(path, photoOrigin), {
    credentials:'include', redirect:'error', signal:AbortSignal.timeout(body ? 90000 : 15000),
    method, cache:'no-store',
    headers: { ...(body ? { 'Content-Type':'application/json' } : {}), ...(csrf ? { 'X-CSRF-Token':csrf } : {}),
      ...(prefer ? { Prefer:prefer } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => { throw Error('Không kết nối được dịch vụ đặt ảnh. Hãy làm mới danh sách trước khi gửi lại.'); });
  if (!response.ok) throw Error((await response.json().catch(() => ({}))).error || 'Không kết nối được Timemark.');
  return response;
}

async function session() {
  const existing = await (await request('/api/photo-session')).json();
  if (existing) return existing;
  const open = async () => (await request('/api/photo-session', { body:{} })).json();
  return navigator.locks ? navigator.locks.request('timemark-photo-session', open) : open();
}

function fileData(file, limit) {
  if (!file || file.size > limit || !['image/jpeg','image/png','image/webp'].includes(file.type)) {
    throw Error('Chọn ảnh JPEG, PNG hoặc WebP đúng giới hạn dung lượng.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error('Không đọc được tệp ảnh.'));
    reader.readAsDataURL(file);
  });
}

async function captureDraft() {
  await currentImage;
  await ensureWatermarkFont();
  if (!img.src || !c.width || !c.height) throw Error('Vui lòng chọn ảnh.');
  const style = getWMStyle();
  const spec = styles[style];
  const fields = {};
  const assets = {};
  for (const name of spec.text.split(' ')) fields[name] = byId(name).value;
  for (const name of spec.flags.split(' ')) fields[name] = byId(name).checked;
  for (const name of spec.assets.split(' ')) {
    const file = byId(name).files[0];
    if (file) assets[name] = await fileData(file, 2 * 1024 * 1024);
  }
  return { style, fields, assets, source: await fileData(byId('imageInput').files[0], 8 * 1024 * 1024),
    x: wmX / c.width, y: wmY / c.height, scale: wmScale, logoScale: templateOneLogoScale,
    custom: [...document.querySelectorAll('#cpCustom textarea')].map(field => field.value) };
}

async function act(action) {
  if (busy) return;
  busy = true;
  byId('editor').inert = true;
  try { await action(); }
  catch (error) {
    status(error.message);
    byId('msg').scrollIntoView({ block:'nearest' });
  }
  finally { busy = false; byId('editor').inert = false; }
}

function element(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text || '';
  parent.append(node);
  return node;
}

function button(parent, label, action, variant = '') {
  const node = element(parent, 'button', label);
  node.type = 'button';
  node.className = 'photo-order-button' + (variant ? ' ' + variant : '');
  node.addEventListener('click', () => act(action));
  return node;
}

async function showDraftPreview(order) {
  const response = await request('/api/photo-drafts/' + order.id + '/preview');
  previewUrl = URL.createObjectURL(await response.blob());
  previewImage.src = previewUrl;
  previewDialog.showModal();
}

previewDialog.addEventListener('close', () => {
  previewImage.removeAttribute('src');
  URL.revokeObjectURL(previewUrl);
});

function showTransfer(card, transfer) {
  const panel = element(card, 'section');
  panel.className = 'bank-transfer';
  if (transfer.status === 'review') {
    element(panel, 'p', 'Giữ biên lai để đối chiếu giao dịch ' + transfer.id + '.');
    return;
  }
  if (transfer.simulation) {
    element(panel, 'p', 'Chưa thể nhận chuyển khoản cho đơn này.');
    return;
  }
  if (transfer.qr_url) {
    const qr = element(panel, 'img');
    qr.src = transfer.qr_url;
    qr.alt = 'Mã QR thanh toán ' + money.format(transfer.amount);
    element(panel, 'p', transfer.bank_holder + ' · STK ' + transfer.bank_account + ' · BIN ' + transfer.bank_bin);
  }
  element(panel, 'p', 'Số tiền ' + money.format(transfer.amount));
  element(panel, 'p', 'Nội dung chuyển khoản');
  element(panel, 'code', transfer.transfer_content);
  button(panel, 'Sao chép nội dung', async () => {
    await navigator.clipboard.writeText(transfer.transfer_content);
    status('Đã sao chép nội dung chuyển khoản.');
  });

}

function renderOrders() {
  const { orders, enabled, bank_enabled, account } = orderView;
  filters.hidden = orders.length === 0;
  const shown = orders.filter(orderFilters[activeFilter]);
  for (const tab of filters.querySelectorAll('[data-filter]')) {
    tab.setAttribute('aria-pressed', String(tab.dataset.filter === activeFilter));
  }
  const scrollTop = list.scrollTop;
  list.replaceChildren();
  if (!shown.length) {
    const empty = element(list, 'div');
    empty.className = 'photo-order-empty';
    element(empty, 'p', emptyMessages[activeFilter]);
    if (!orders.length) {
      const create = element(empty, 'a', 'Tạo ảnh');
      create.href = '#photoApp';
    }
  }
  for (const order of shown) {
    const card = element(list, 'article');
    card.className = 'photo-order-card';
    const header = element(card, 'header');
    header.className = 'photo-order-card-heading';
    const title = element(header, 'div');
    element(title, 'h3', order.order_id || styleNames[order.style] || 'Bản nháp');
    if (order.order_id && styleNames[order.style]) element(title, 'p', styleNames[order.style]);
    const state = order.preview_ready === false ? 'preparing' : order.transfer ? (order.transfer.status === 'review' ? 'review' : 'transfer') : order.state;
    const badge = element(header, 'span', states[state] || 'Đang xử lý');
    badge.className = 'photo-order-status';
    badge.dataset.state = state;
    const details = element(card, 'div');
    details.className = 'photo-order-details';
    const created = new Date(order.created_at);
    if (Number.isFinite(created.getTime())) {
      const stamp = element(details, 'time', date.format(created));
      stamp.dateTime = order.created_at;
    }
    element(details, 'strong', money.format(order.amount));
    if (order.image_code) {
      const codePanel = element(card, 'div');
      codePanel.className = 'photo-order-code';
      const code = element(codePanel, 'p', 'Mã ảnh nội bộ ');
      element(code, 'code', order.image_code);
      button(codePanel, 'Sao chép mã ảnh', async () => {
        await navigator.clipboard.writeText(order.image_code);
        status('Đã sao chép mã ảnh.');
      });
    }
    if (order.transfer) showTransfer(card, order.transfer);
    const actions = element(card, 'div');
    actions.className = 'photo-order-actions';
    if (order.state === 'draft' && order.preview_ready !== false && !order.transfer && !order.hidden) {
      if (enabled && account.user.balance >= order.amount) button(actions, 'Thanh toán bằng số dư', async () => {
        if (!window.confirm('Dùng ' + money.format(order.amount) + ' từ số dư để đặt ảnh?')) return;
        const current = await session();
        await request('/api/orders', { csrf:current.csrf, body:{ service_id:'goi-ma-anh',
          request_id:order.id, photo_draft_id:order.id } });
        status('Đã đặt ảnh. Đơn đang chờ cấp mã.');
        await refresh();
      }, 'photo-order-primary');
      if (!enabled || (!bank_enabled && account.user.balance < order.amount)) {
        element(actions, 'p', 'Chưa thể thanh toán trực tuyến. Vui lòng liên hệ Zalo để được hỗ trợ.');
      }
      if (enabled && bank_enabled) {
        button(actions, 'Chuyển khoản ngân hàng', async () => {
          await request('/api/photo-drafts/' + order.id + '/transfer', { csrf:account.csrf, body:{} });
          await refresh();
        });
      }
    }
    if (order.state === 'done') {
      button(actions, 'Tải ảnh hoàn chỉnh', async () => {
        const result = await (await request('/api/photo-drafts/' + order.id + '/download')).json();
        const destination = new URL(result.url, photoOrigin);
        if (destination.origin !== photoOrigin || !/^\/api\/(photo-)?assets\//.test(destination.pathname)) {
          throw Error('Liên kết tải ảnh không hợp lệ.');
        }
        location.assign(destination.href);
      }, 'photo-order-primary');
    }
    if (order.preview_ready !== false) button(actions, 'Xem trước', () => showDraftPreview(order));
    const manage = element(card, 'div');
    manage.className = 'photo-order-manage';
    button(manage, order.hidden ? 'Hiện lại' : 'Ẩn đơn', async () => {
      await request('/api/photo-drafts/' + order.id + '/visibility', {
        method:'PATCH', csrf:account.csrf, body:{ hidden:!order.hidden },
      });
      status(order.hidden ? 'Đã hiện lại đơn trong danh sách.' : 'Đã chuyển đơn vào mục Đã ẩn.');
      await refresh();
    });
    if (!order.order_id && !order.transfer) {
      button(manage, 'Xóa bản nháp', async () => {
        if (!window.confirm('Xóa bản nháp này? Bạn sẽ cần tạo lại ảnh nếu muốn đặt.')) return;
        await request('/api/photo-drafts/' + order.id, { method:'DELETE', csrf:account.csrf });
        status('Đã xóa bản nháp.');
        await refresh();
      }, 'photo-order-danger');
    }
  }
  list.scrollTop = scrollTop;
}

filters.addEventListener('click', event => {
  const tab = event.target.closest('[data-filter]');
  if (!tab || busy || activeFilter === tab.dataset.filter) return;
  activeFilter = tab.dataset.filter;
  list.scrollTop = 0;
  status('');
  renderOrders();
});

async function refresh(automatic = false) {
  const version = ++refreshVersion;
  const account = await session();
  if (version !== refreshVersion) return;
  const data = await (await request('/api/photo-drafts')).json();
  if (version !== refreshVersion || (automatic && busy)) return;
  const { orders, enabled, price, bank_enabled } = data;
  watchOrders = orders.some(order => order.preview_ready === false || order.transfer || ['waiting','rendering'].includes(order.state));
  const view = JSON.stringify([account.user.id, account.user.balance, orders, enabled, price, bank_enabled]);
  if (view === lastView) return;
  lastView = view;
  orderView = { ...data, account };
  byId('photoBalance').hidden = !account.user.balance;
  byId('photoBalance').textContent = 'Số dư ' + money.format(account.user.balance);
  byId('price').textContent = enabled ? 'Giá mỗi ảnh ' + money.format(price) : 'Dịch vụ ảnh đang tạm dừng.';
  byId('preview').disabled = !enabled;
  byId('preview').textContent = enabled ? 'Đặt ảnh' : 'Tạm dừng';
  byId('jumpOrders').textContent = enabled ? money.format(price) + ' / ảnh · Đơn của tôi ↓' : 'Đơn ảnh của tôi ↓';
  byId('photoGuestNote').hidden = !account.guest;
  renderOrders();
}

byId('previewLocal').addEventListener('click', () => act(async () => {
  if (!byId('imageInput').files.length) throw Error('Vui lòng chọn ảnh.');
  await currentImage;
  await ensureWatermarkFont();
  await document.fonts.ready;
  captureGeneratedData();
  generatedData.photoCode = '';
  hasGenerated = true;
  await renderCanvas();
  c.scrollIntoView({ block:'center' });
}));

byId('preview').addEventListener('click', () => act(async () => {
  const file = byId('imageInput').files[0];
  if (!file) throw Error('Vui lòng chọn ảnh.');
  await currentImage;
  if (!img.src || !c.width || !c.height) throw Error('Không đọc được ảnh.');
  await ensureWatermarkFont();
  await document.fonts.ready;
  captureGeneratedData();
  generatedData.photoCode = '';
  hasGenerated = true;
  await renderCanvas();
  const fields = photoOrderFields[getWMStyle()];
  const rawTime = byId(fields.time).value.trim();
  const prior = file === confirmImage ? lastDetails : null;
  confirmForm.elements.date.value = displayPhotoDate(byId(fields.date).value);
  confirmForm.elements.time.value = rawTime.match(/^\d{1,2}:\d{2}$/) ? rawTime.padStart(5, '0') : '';
  confirmForm.elements.address.value = byId(fields.address).value.trim();
  confirmForm.elements.latitude.value = (fields.latitude && byId(fields.latitude).value.trim()) || prior?.latitude || '';
  confirmForm.elements.longitude.value = (fields.longitude && byId(fields.longitude).value.trim()) || prior?.longitude || '';
  confirmStatus.textContent = '';
  confirmDialog.showModal();
}));

byId('photoConfirmCancel').addEventListener('click', () => confirmDialog.close());
confirmForm.addEventListener('input', () => { confirmStatus.textContent = ''; });
confirmDialog.addEventListener('cancel', event => { if (confirmButton.disabled) event.preventDefault(); });
confirmDialog.addEventListener('close', () => { gpsRequest += 1; });
byId('photoUseGps').addEventListener('click', () => {
  if (!navigator.geolocation) {
    confirmStatus.textContent = 'Thiết bị chưa hỗ trợ GPS. Bạn có thể nhập tọa độ thủ công.';
    return;
  }
  const current = ++gpsRequest;
  confirmStatus.textContent = 'Đang lấy tọa độ…';
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    if (current !== gpsRequest || !confirmDialog.open || confirmButton.disabled) return;
    confirmForm.elements.latitude.value = coords.latitude.toFixed(6);
    confirmForm.elements.longitude.value = coords.longitude.toFixed(6);
    confirmStatus.textContent = 'Đã điền tọa độ GPS. Kiểm tra lại địa chỉ trước khi xác nhận.';
  }, () => {
    if (current === gpsRequest && confirmDialog.open && !confirmButton.disabled) {
      confirmStatus.textContent = 'Chưa lấy được GPS. Bạn có thể nhập tọa độ thủ công.';
    }
  }, { timeout:12000 });
});

confirmForm.addEventListener('submit', event => {
  event.preventDefault();
  void act(async () => {
    confirmButton.disabled = true;
    byId('photoConfirmCancel').disabled = true;
    try {
      const details = normalizePhotoOrder(Object.fromEntries(new FormData(confirmForm)));
      if (manual) {
        const style = getWMStyle();
        const fields = fieldsForPhotoOrder(style, details);
        for (const [id, value] of Object.entries(fields)) byId(id).value = value;
        captureGeneratedData();
        generatedData.photoCode = '';
        await renderCanvas();
        const summary = ['Mình muốn đặt một ảnh Timemark.', byId('wmStyle').selectedOptions[0].textContent,
          details.time + ' · ' + displayPhotoDate(details.date), details.address,
          'Tọa độ ' + details.latitude + ', ' + details.longitude];

        const additional = {
          v3:{company:'Công ty',fullname:'Họ tên',extraNote:'Ghi chú'},
          attendance:{attendanceLabel:'Tiêu đề',attendanceTags:'Nhãn'},
          completion:{cpCompany:'Công ty',cpTitle:'Tiêu đề',cpEmployee:'Họ tên',cpNote:'Ghi chú'},
          patrol:{ptTitle:'Tiêu đề',ptSubtitle:'Tiêu đề phụ',ptWork:'Công việc',ptEmployee:'Họ tên'}
        };
        for (const [id,label] of Object.entries(additional[style])) {
          const field = byId(id);
          if (field?.value?.trim() && field.getClientRects().length) summary.push(label + ' ' + field.value.trim());
        }
        byId('contactSummary').value = summary.join('\n');
        byId('copyNotice').textContent = '';
        confirmDialog.close();
        byId('contactOrder').showModal();
        byId('contactSummary').setSelectionRange(0, 0);
        byId('contactSummary').scrollTop = 0;
        return;
      }
      confirmStatus.textContent = 'Đang lưu thông tin ảnh…';
      const account = await session();
      const snapshot = await captureDraft();
      await request('/api/photo-drafts', { csrf:account.csrf, prefer:'respond-async',
        body:{ id:crypto.randomUUID(), snapshot, orderDetails:details } });
      for (const [id, value] of Object.entries(fieldsForPhotoOrder(snapshot.style, details))) byId(id).value = value;
      confirmImage = byId('imageInput').files[0];
      lastDetails = details;
    } catch (error) {
      confirmStatus.textContent = error.message;
      return;
    } finally {
      confirmButton.disabled = false;
      byId('photoConfirmCancel').disabled = false;
    }
    confirmDialog.close();
    status('Đã lưu bản nháp. Ảnh xem trước sẽ xuất hiện trong thẻ đơn.');
    activeFilter = 'all';
    list.scrollTop = 0;
    await refresh();
    byId('orders').scrollIntoView({ block:'start' });
  });
});
byId('reloadOrders').addEventListener('click', () => act(async () => { status(''); await refresh(); }));

const themeButton = byId('themeToggle');
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.textContent = theme === 'light' ? '☀️' : '🌙';
  themeButton.setAttribute('aria-label', theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng');
}
setTheme(document.documentElement.dataset.theme);
themeButton.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  setTheme(theme);
  try { localStorage.setItem('tm_order_theme', theme); } catch { /* Private browsing. */ }
});

const menu = byId('tmFabMenu');
const menuButton = byId('tmFabBtn');
menuButton.setAttribute('aria-controls', menu.id);
menuButton.setAttribute('aria-label', 'Menu Timemark');
function showMenu(open) {
  menu.classList.toggle('show', open);
  menu.inert = !open;
  menuButton.setAttribute('aria-expanded', String(open));
}
showMenu(false);
menuButton.addEventListener('click', () => showMenu(menu.inert));
menu.addEventListener('click', () => showMenu(false));

if (manual) {
  byId('jumpOrders').textContent = 'Cách đặt ảnh ↓';
  byId('photoOrdersLink').textContent = 'Cách đặt ảnh';
  byId('photoOrdersTitle').textContent = 'Đặt ảnh qua Zalo';
  byId('price').textContent = 'Xem trước bố cục trên máy, bấm Đặt ảnh rồi gửi thông tin và ảnh gốc qua Zalo để nhận báo giá.';
  byId('reloadOrders').hidden = true;
  byId('list').hidden = true;
  byId('confirmHint').textContent = 'Kiểm tra thông tin để soạn yêu cầu. Bạn quyết định nội dung gửi qua Zalo.';
  confirmButton.textContent = 'Soạn yêu cầu';
  byId('preview').disabled = false;
  byId('copyOrder').addEventListener('click', async () => {
    const field = byId('contactSummary');
    try {
      await navigator.clipboard.writeText(field.value);
      byId('copyNotice').textContent = 'Đã sao chép. Dán nội dung vào Zalo và đính kèm ảnh gốc.';
    } catch {
      field.focus();
      field.select();
      byId('copyNotice').textContent = 'Hãy sao chép phần nội dung đang được chọn.';
    }
  });
} else {
  byId('confirmHint').textContent = 'Xác nhận để gửi ảnh và thông tin lên máy chủ và lưu bản nháp. Bạn chỉ thanh toán sau khi xem lại đơn.';
  void act(refresh);
}
let polling = false;
async function pollOrders() {
  if (busy || polling || !watchOrders || document.hidden) return;
  polling = true;
  try { await refresh(true); }
  catch { /* A temporary network failure leaves the last receipt visible until the next poll. */ }
  finally { polling = false; }
}
setInterval(pollOrders, 4000);
document.addEventListener('visibilitychange', pollOrders);
