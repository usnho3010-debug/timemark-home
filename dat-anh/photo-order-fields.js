export const photoOrderFields = {
  v3:{ time:'time', date:'date', weekday:'weekday', address:'address' },
  attendance:{ time:'attendanceTime', date:'attendanceDate', weekday:'attendanceWeekday', address:'attendanceAddress',
    latitude:'attendanceLatitude', longitude:'attendanceLongitude' },
  completion:{ time:'cpTime', date:'cpDate', weekday:'cpWeekday', address:'cpLocation', latitude:'cpLatitude', longitude:'cpLongitude' },
  patrol:{ time:'ptTime', date:'ptDate', weekday:'ptWeekday', address:'ptLocation' },
};

export function asDateInput(value) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const local = String(value || '').trim().match(/^(\d{1,2})(?:\s+tháng\s+|\/)(\d{1,2})(?:,\s*|\/)(\d{4})$/i);
  return local ? `${local[3]}-${local[2].padStart(2, '0')}-${local[1].padStart(2, '0')}` : '';
}

export function displayPhotoDate(value) {
  return asDateInput(value).split('-').reverse().join('/');
}

function coordinate(value, limit, label) {
  const number = String(value ?? '').trim().replace(',', '.');
  if (!/^[+-]?\d{1,3}(?:\.\d{1,12})?$/.test(number) || Math.abs(Number(number)) > limit) {
    throw Error(`${label} phải là số từ −${limit} đến ${limit}.`);
  }
  return number;
}

export function normalizePhotoOrder(input) {
  const date = asDateInput(input?.date);
  const time = typeof input?.time === 'string' ? input.time.trim() : '';
  const stamp = date ? new Date(`${date}T00:00:00Z`) : null;
  if (!stamp || !Number.isFinite(stamp.getTime()) || stamp.toISOString().slice(0, 10) !== date || date.startsWith('0000')) {
    throw Error('Chọn ngày trên ảnh hợp lệ.');
  }
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error('Nhập giờ theo định dạng 24 giờ.');
  const address = typeof input.address === 'string' ? input.address.trim() : '';
  if (!address || address.length > 1000) throw Error('Nhập địa chỉ trong khoảng 1 đến 1.000 ký tự.');
  return { date, time, address, latitude:coordinate(input.latitude, 90, 'Vĩ độ'), longitude:coordinate(input.longitude, 180, 'Kinh độ') };
}

export function fieldsForPhotoOrder(style, details) {
  const stamp = new Date(`${details.date}T00:00:00Z`);
  const weekdays = ['Chủ Nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'];
  const values = { ...details, weekday:weekdays[stamp.getUTCDay()],
    date:`${stamp.getUTCDate()} Tháng ${stamp.getUTCMonth() + 1}, ${stamp.getUTCFullYear()}` };
  return Object.fromEntries(Object.entries(photoOrderFields[style]).map(([key, id]) => [id, values[key]]));
}
