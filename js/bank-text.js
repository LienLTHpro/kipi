// Đọc tin nhắn / thông báo biến động số dư của ngân hàng, ví điện tử (dán vào hoặc chữ đọc từ ảnh chụp màn hình)
// → danh sách giao dịch. Hàm thuần, chạy được trong Node (tests/bank-text.test.mjs) và trình duyệt.
//
// parseBankText(text, { now, ownerNames }) → [{ date, time, amount, type, note, bank, raw, total? }]
//  - Mỗi tin nhắn (bắt đầu bằng "(TPBank):", "Vietcombank", "SD TK…", hoặc ngăn bởi dòng "Yesterday 09:58") → 1 giao dịch:
//    số tiền phát sinh (PS / GD / Số tiền / số có dấu ±), BỎ QUA số dư (SD, SD KHA DUNG, Số dư), số tài khoản, SO GD, số điện thoại.
//  - Ảnh chụp lịch sử giao dịch (không có đầu tin): mỗi số tiền có dấu ± là một giao dịch, ghi chú lấy dòng chữ gần nhất.
//  - Không có mẫu ngân hàng nào: lấy mọi số tiền rõ ràng (có đ/VND hoặc tách nhóm) kèm dòng chữ gần nhất (generic: true).
// markDuplicates(items, transactions) → đánh dấu khoản "có vẻ đã ghi" (cùng số tiền, lệch ≤ 1 ngày).

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Bỏ dấu, viết thường, GIỮ NGUYÊN độ dài (để vị trí trên chuỗi gốc và chuỗi bỏ dấu khớp nhau). */
export function fold(s) {
  let out = '';
  for (const c of String(s ?? '')) {
    if (c === 'đ' || c === 'Đ') { out += 'd'; continue; }
    const b = c.normalize('NFD')[0] || c;
    const l = b.toLowerCase();
    out += l.length === 1 ? l : c;
  }
  return out;
}

const BANKS = [
  ['TPBank', /\btp\s?bank\b/], ['Vietcombank', /\b(vietcombank|vcb)\b/], ['Techcombank', /\b(techcombank|tcb)\b/],
  ['VPBank', /\b(vp\s?bank|vpb)\b/], ['BIDV', /\bbidv\b/], ['Agribank', /\bagribank\b/], ['ACB', /\bacb\b/],
  ['VietinBank', /\bvietinbank\b/], ['Sacombank', /\bsacombank\b/], ['MB', /\b(mb\s?bank|mbbank)\b|^mb\b|\bmb:/],
  ['MoMo', /\bmomo\b/], ['ZaloPay', /\bzalo\s?pay\b/], ['ShopeePay', /\bshopee\s?pay\b/],
];
const BANK_NAMES = 'tp\\s?bank|vietcombank|vcb|techcombank|tcb|mb\\s?bank|mbbank|mb|vp\\s?bank|vpbank|vpb|bidv|agribank|acb|vietinbank|sacombank|momo|zalo\\s?pay';
// Dòng mở đầu một tin: "(TPBank): 30/12/26;20:41", "Agribank: 20h41p…", "SD TK 0011…", "So du TK VCB…", "Vietcombank" đứng một mình
// + đầu tin bị OCR đọc sai tên ("(TPRB2nk)- 30/12/26;20:41"): "(chữ)" rồi ngày ngay sau; hoặc dòng bắt đầu bằng ngày;giờ của tin
const HEADER_RE = new RegExp(`^\\W{0,3}\\(?\\s*(?:${BANK_NAMES})\\s*\\)?\\s*[:：]|^\\W{0,2}(?:${BANK_NAMES})\\s*$|^(?:so du|sd) tk\\b|^(?:thong bao )?bien dong so du\\b|^\\W{0,2}\\(\\s*[a-z0-9 ]{2,14}\\s*\\)\\s*[:\\-–.;,]?\\s*\\d{1,2}\\s?\\/\\s?\\d{1,2}|^\\d{1,2}\\/\\d{1,2}\\/\\d{2,4}\\s*[;,]\\s*\\d{1,2}:\\d{2}`);
// Dòng giờ của ứng dụng Tin nhắn ngăn các tin: "Yesterday 09:58", "Hôm qua 12:45", "Thứ Ba 20:25", "Today 9:01 AM"
const SEPARATOR_RE = /^(?:yesterday|today|hom qua|hom nay|thu (?:hai|ba|tu|nam|sau|bay)|chu nhat|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)\b[\s,]*(?:\d{1,2}[:.]\d{2}(?:\s?[ap]m)?)?\s*$|^\d{1,2}[:.]\d{2}(?:\s?[ap]m)?\s*$/;
// Nhãn của các trường trong tin (để biết nội dung ND kết thúc ở đâu)
const FIELD_RE = /^\W{0,2}(?:so gd|ma gd|ma giao dich|ref|trace|sd|so du|tk|stk|tai khoan|ps|gd|so tien|thoi gian|ngay|luc|phi|fee|balance|kha dung)\b/;
const CONTENT_RE = /(?:^|[^a-z])(nd|noi dung(?: ck| gd| giao dich| chuyen khoan)?|ndck|dien giai|mo ta|loi nhan|content|description|remark|memo)\s*[:：]\s*/;
const BALANCE_BEFORE_RE = /(?:^|[^a-z])(?:sd|so du|s\.du|balance|kha dung|sdc)(?:\s*(?:tk|cuoi|hien tai|moi|cuoi ky|kha dung|kd))*\s*[:.]?\s*$/;
const CODE_BEFORE_RE = /(?:^|[^a-z])(?:tk|stk|so tk|tai khoan|the|so gd|ma gd|ma giao dich|ref|trace|ft|sdt|dt|hotline|so)\s*[:.#]?\s*$/;
const LABEL_BEFORE_RE = /(?:^|[^a-z])(?:ps|gd|so tien(?: gd| giao dich)?|amount|phat sinh|vua giam|vua tang|bi tru|tru tien|cong tien|giam|tang)\s*[:.]?\s*$/;
const TOTAL_RE = /(?:^|[^a-z])(tong cong|tong tien|thanh tien|tong thanh toan|can thanh toan|total|grand total|tong)(?![a-z])/;
const AMT_RE = /([+\-−–—~])?\s?(\d{1,3}(?:[.,]\d{3})+|\d{4,12})(?:[.,](\d{2}))?(?!\d)(\s*(?:v\s?n\s?[dđ]|đồng|dong|đ|₫|d)(?![a-zà-ỹ]))?/gi;

// ngày "30/12/26", giờ "20:41", "20h41p" (để bỏ khỏi ghi chú); nhóm 1 là ký tự đứng trước
const DT_STRIP_RE = /(^|[^\d])(?:\d{1,2}[/\-.]\d{1,2}(?:[/\-.]\d{2,4})?(?!\d)|\d{1,2}\s?(?::|h)\s?\d{2}(?::\d{2}|p)?(?!\d))/gi;

const DATE_ONLY_RE = /^\W*(?:(?:thứ|thu)\s*\S+,?\s*|ngày\s*)?\d{1,2}[/\-.]\d{1,2}(?:[/\-.]\d{2,4})?\W*$/i;

function toNum(g) { return Number(String(g).replace(/[.,]/g, '')); }

function bankOf(F) {
  for (const [name, re] of BANKS) if (re.test(F)) return name;
  return null;
}

/** Ngày "30/12/26", "30-12-2026", "30/12" và giờ "20:41", "20h41p" trong một đoạn chữ. */
export function findDateTime(text, now = new Date()) {
  let s = String(text || '');
  let date = null, time = null;
  const dm0 = /(^|[^\d.,])(\d{1,2})\s?[/\-.]\s?(\d{1,2})(?:\s?[/\-.]\s?(\d{4}|\d{2}))?(?![\d,]|\.\d{3})/.exec(s);
  const dm = dm0 && [dm0[0].slice(dm0[1].length), dm0[2], dm0[3], dm0[4]];
  if (dm) dm.index = dm0.index + dm0[1].length;
  if (dm) {
    const d = +dm[1], mo = +dm[2];
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && (dm[3] || /[/\-]/.test(dm[0]))) {
      let y = dm[3] ? +dm[3] : null;
      if (y != null && y < 100) y += 2000;
      const limit = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (y == null ? 7 : 2));
      if (y == null || new Date(y, mo - 1, d) > limit || y < now.getFullYear() - 5) {
        // không có năm, hoặc năm đọc sai (OCR "26" → "28"): lấy năm nay, rơi vào tương lai thì năm trước
        y = now.getFullYear();
        if (new Date(y, mo - 1, d) > new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7)) y -= 1;
      }
      if (d <= new Date(y, mo, 0).getDate()) date = `${y}-${pad(mo)}-${pad(d)}`;
      s = s.slice(0, dm.index) + ' '.repeat(dm[0].length) + s.slice(dm.index + dm[0].length);
    }
  }
  const tm = /(^|\D)([01]?\d|2[0-3])\s?(?::|h)\s?([0-5]\d)(?:\s?(?::[0-5]\d|p))?(?!\d)/i.exec(s);
  if (tm) time = `${pad(+tm[2])}:${tm[3]}`;
  return { date, time };
}

/** Các số tiền trong một dòng kèm phân loại. */
function amountsIn(line, F) {
  const out = [];
  AMT_RE.lastIndex = 0;
  let m;
  while ((m = AMT_RE.exec(line))) {
    const sign = m[1] || '';
    const numS = m.index + m[0].indexOf(m[2]);
    const numE = numS + m[2].length + (m[3] ? 3 : 0);
    const before = F.slice(0, sign ? m.index : numS);
    const chB = line[numS - 1] || ' ';
    const after = line[numE] || ' ';
    const cur = !!m[4];
    const grouped = /[.,]/.test(m[2]);
    const v = toNum(m[2]);
    // giờ, ngày, số dính chữ (xxxx1234502, 000V000…, 000000000testqrn), số điện thoại, số tài khoản dài
    if (/[/:]/.test(chB) && !sign) continue;
    if (/[/:]/.test(after) || (/[a-zà-ỹ]/i.test(after) && !cur)) continue;
    if (/[a-z*x]$/i.test(line.slice(0, numS).replace(/\s?[+\-−–—~]$/, '')) && !sign && !/[:\s]$/.test(line.slice(0, numS))) continue;
    if (!grouped && (m[2].length >= 9 || m[2][0] === '0')) continue;
    if (CODE_BEFORE_RE.test(before) && !cur) continue;
    if (!v || v < 1000 || v > 50_000_000_000) continue;
    const balance = BALANCE_BEFORE_RE.test(before);
    const label = LABEL_BEFORE_RE.test(before);
    const sg = sign === '+' ? '+' : sign ? '-' : '';
    const signed = !!sg && (cur || grouped);
    out.push({ v, sign: sg, signed, cur, grouped, balance, label, s: sign ? m.index : numS, e: m.index + m[0].length });
  }
  return out;
}

const SURNAMES = new Set(['nguyen', 'tran', 'le', 'pham', 'hoang', 'huynh', 'phan', 'vu', 'vo', 'dang', 'bui', 'do', 'ho', 'ngo', 'duong', 'ly', 'dinh',
  'mai', 'trinh', 'truong', 'lam', 'luong', 'cao', 'ta', 'dao', 'doan', 'kieu', 'ha', 'quach', 'chu', 'lai', 'thai', 'ton', 'tang', 'luu', 'vuong', 'nghiem', 'trieu', 'khuc', 'giang', 'au', 'la', 'phung', 'tong', 'lu', 'thach', 'mac']);
const PRETTY = [
  [/^nap (?:tien )?(?:vao )?vi dien tu shopee ?pay\b/, 'Nạp ví ShopeePay'], [/^nap (?:tien )?(?:vao )?vi (?:dien tu )?momo\b/, 'Nạp ví MoMo'],
  [/^nap (?:tien )?(?:vao )?vi (?:dien tu )?zalo ?pay\b/, 'Nạp ví ZaloPay'], [/^nap (?:tien )?(?:vao )?vi (?:dien tu )?shopee ?pay\b/, 'Nạp ví ShopeePay'],
  [/^nap (?:tien )?(?:vao )?vi dien tu\b/, 'Nạp ví điện tử'], [/^nap (?:tien )?dien thoai\b/, 'Nạp tiền điện thoại'], [/^nap tien\b/, 'Nạp tiền'],
  [/^chuyen tien qr\b/, 'Chuyển tiền QR'], [/^thanh toan qr\b/, 'Thanh toán QR'], [/^chuyen tien den\b/, 'Chuyển tiền đến'], [/^chuyen tien\b/, 'Chuyển tiền'],
  [/^chuyen khoan\b/, 'Chuyển khoản'], [/^thanh toan thanh cong\b/, 'Thanh toán'], [/^thanh toan\b/, 'Thanh toán'], [/^tra tien\b/, 'Trả tiền'],
  [/^rut tien\b/, 'Rút tiền'], [/^hoan tien\b/, 'Hoàn tiền'], [/^nhan tien tu\b/, 'Nhận tiền từ'], [/^nhan tien\b/, 'Nhận tiền'],
  [/^luong thang\b/, 'Lương tháng'], [/^luong\b/, 'Lương'], [/^tien dien\b/, 'Tiền điện'], [/^tien nuoc\b/, 'Tiền nước'], [/^tien nha\b/, 'Tiền nhà'],
  [/^tien hoc\b/, 'Tiền học'], [/^hoc phi\b/, 'Học phí'], [/^mua hang\b/, 'Mua hàng'], [/^nop tien\b/, 'Nộp tiền'], [/^phi\b/, 'Phí'],
];
const BRANDS = { shopeepay: 'ShopeePay', momo: 'MoMo', zalopay: 'ZaloPay', vnpay: 'VNPay', qr: 'QR', grab: 'Grab', grabfood: 'GrabFood', shopee: 'Shopee',
  shopeefood: 'ShopeeFood', tiki: 'Tiki', lazada: 'Lazada', be: 'Be', evn: 'EVN', fpt: 'FPT', viettel: 'Viettel', vnpt: 'VNPT', highlands: 'Highlands', atm: 'ATM' };

/**
 * Làm gọn nội dung chuyển khoản: bỏ tên chủ tài khoản lặp lại, số điện thoại, mã giao dịch, số tài khoản; viết lại cụm quen.
 * "Nguyen Van An chuyen tien QR" → "Chuyển tiền QR"; "NAP VI DIEN TU SHOPEEPAY - 0900000000 - 000000000testqrn" → "Nạp ví ShopeePay".
 */
export function cleanNote(raw, { ownerNames = [], sign = '-' } = {}) {
  let s = String(raw || '').normalize('NFC');
  s = s.replace(/\b(?:so gd|ma gd|ma giao dich|ref|trace|ft)\b\s*[:.#]?\s*\S*.*$/i, ' ');      // từ mã giao dịch trở đi
  // nội dung chia trường bằng " - " (TPBank: "NAP VI … - 0900000000 - 000000000testqrn"): bỏ các trường chỉ là số/mã
  const fields = s.split(/\s+[-–—]\s+|\s+[-–—]\s*$|^\s*[-–—]\s+/);
  if (fields.length > 1) s = fields.filter((f) => f.split(/\s+/).some((w) => /^[^\d\s]{2,}$/.test(w.replace(/[.,;:()]/g, '')))).join(' ');
  s = s.replace(/\b(?:\+?84|0)\d{8,10}\b/g, ' ')                                                // số điện thoại
    .replace(/\S*\d{5,}\S*/g, ' ')                                                               // số tài khoản, mã dài, chữ+số
    .replace(/(^|\s)\d{4}(?=\s|$)/g, ' ')                                                        // mẩu số điện thoại/mã bị cắt
    .replace(/\S*[a-z]\S*\d{3,}\S*|\S*\d{3,}[a-z]\S*/gi, ' ')
    .replace(/\b[A-Z]{2,}\.\S+/g, ' ')                                                           // MBVCB.123…
    .replace(/[|•·]+/g, ' ');
  // tên người: chủ tài khoản (ownerNames) hoặc "<Họ Tên> chuyen tien…" ở đầu nội dung của khoản chi
  const F = () => fold(s).replace(/\s+/g, ' ').trim();
  for (const n of ownerNames || []) {
    const fn = fold(n).replace(/\s+/g, ' ').trim();
    if (fn.split(' ').length < 2) continue;
    const idx = fold(s).indexOf(fn);
    if (idx >= 0) s = s.slice(0, idx) + ' ' + s.slice(idx + fn.length);
  }
  {
    const words = s.trim().split(/\s+/);
    const fw = words.map((w) => fold(w));
    const verbAt = fw.findIndex((w, i) => i >= 2 && i <= 5 && /^(chuyen|ck|tra|thanh|nap|gui|chuyen khoan)$/.test(w));
    if (verbAt > 0 && SURNAMES.has(fw[0]) && fw.slice(0, verbAt).every((w) => /^[a-z]+$/.test(w)) && sign !== '+') s = words.slice(verbAt).join(' ');
  }
  s = s.replace(/\s*[-–—_]+\s*/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,.;:]+|[\s,.;:]+$/g, '').trim();
  if (!s) return '';
  const fs = F();
  let head = '', rest = s;
  for (const [re, out] of PRETTY) {
    const m = re.exec(fs);
    if (m) { head = out; rest = s.slice(m[0].length); break; }
  }
  const allCaps = !/[a-zà-ỹ]/.test(s);
  rest = rest.trim();
  if (allCaps) rest = rest.toLowerCase();
  rest = rest.split(/\s+/).filter(Boolean).map((w) => BRANDS[fold(w)] || (/^t\d{1,2}$/i.test(w) ? w.toUpperCase() : w)).join(' ');
  let note = head ? `${head}${rest ? ' ' + rest : ''}` : rest;
  // nhắc lại thương hiệu đã có trong cụm viết lại ("Nạp ví ShopeePay shopeepay") → bỏ
  note = note.replace(/\b(\S+)\s+\1\b/gi, '$1');
  if (note) note = note[0].toUpperCase() + note.slice(1);
  return note.slice(0, 80);
}

function isTexty(line) {
  const F = fold(line);
  if (SEPARATOR_RE.test(F) || BALANCE_BEFORE_RE.test(F.replace(/[\d.,\s]+(?:vnd|d)?\s*$/, ' '))) return false;
  const letters = F.replace(/\b(?:vnd|vnđ|d|dong)\b/g, '').match(/[a-z]{2,}/g) || [];
  return letters.length >= 1 && letters.join('').length >= 3;
}

/** Ghi chú cho một dòng có số tiền trong danh sách: dòng chữ gần nhất (ưu tiên phía trên, trong vùng của khoản đó). */
function nearestText(lines, idx, lo, hi, amt) {
  const self = lines[idx].slice(0, amt.s) + ' ' + lines[idx].slice(amt.e);
  const selfClean = self.replace(DT_STRIP_RE, '$1 ');
  if (isTexty(selfClean) && fold(selfClean).replace(/[^a-z]/g, '').length >= 4) return selfClean;
  for (let k = idx - 1; k >= lo; k--) if (isTexty(lines[k]) && !amountsIn(lines[k], fold(lines[k])).some((a) => a.signed)) return lines[k];
  for (let k = idx + 1; k <= hi; k++) if (isTexty(lines[k]) && !amountsIn(lines[k], fold(lines[k])).length) return lines[k];
  return '';
}

/**
 * Đọc chữ của tin nhắn/ảnh ngân hàng thành danh sách giao dịch.
 * opts.now: ngày hiện tại (đoán năm); opts.ownerNames: tên chủ tài khoản (bỏ khỏi ghi chú).
 */
export function parseBankText(text, { now = new Date(), ownerNames = [] } = {}) {
  const lines = String(text || '').normalize('NFC').split(/\r?\n|\s\|\s?|\|/).map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
  if (!lines.length) return [];
  const FL = lines.map(fold);
  // tên ngân hàng: chỉ tìm ngoài phần nội dung ND (nội dung "NAP VI SHOPEEPAY" không phải tên ngân hàng)
  const noContent = (fl) => fl.map((l) => { const c = CONTENT_RE.exec(l); return c ? l.slice(0, c.index) : l; }).join('\n');
  const bankAll = bankOf(noContent(FL));

  // ---- chia đoạn theo đầu tin / dòng giờ ngăn cách
  const segs = [];
  let cur = null;
  lines.forEach((l, i) => {
    if (HEADER_RE.test(FL[i])) { cur = { from: i, to: i, header: true }; segs.push(cur); return; }
    if (SEPARATOR_RE.test(FL[i])) { cur = null; return; }
    if (!cur) { cur = { from: i, to: i, header: false }; segs.push(cur); }
    cur.to = i;
  });

  // đầu tin bị OCR làm mất hẳn mà không có dòng giờ ngăn cách: một đoạn có đầu tin chứa ≥ 2 số phát sinh có dấu
  // → cắt trước số thứ hai, tại dòng "TK:" hoặc dòng có ngày giờ gần nhất phía trên nó
  for (let n = 0; n < segs.length; n++) {
    const sg = segs[n];
    if (!sg.header) continue;
    const signedLines = [];
    for (let i = sg.from; i <= sg.to; i++) if (amountsIn(lines[i], FL[i]).some((a) => a.signed && !a.balance)) signedLines.push(i);
    if (signedLines.length < 2) continue;
    const second = signedLines[1];
    let cut = second;
    for (let i = second - 1; i > signedLines[0]; i--) {
      if (/^\W{0,2}(?:tk|stk|tai khoan)\b/.test(FL[i]) || /\d{1,2}\/\d{1,2}\/\d{2,4}/.test(FL[i])) { cut = i; break; }
      if (CONTENT_RE.test(FL[i]) || /^\W{0,2}(?:so gd|ma gd|ref)\b/.test(FL[i])) { cut = i + 1; break; }
    }
    segs.splice(n + 1, 0, { from: cut, to: sg.to, header: true });
    sg.to = cut - 1;
  }

  const items = [];
  const push = (it) => { if (it.amount) items.push(it); };
  for (const sg of segs) {
    const segLines = lines.slice(sg.from, sg.to + 1);
    const segF = FL.slice(sg.from, sg.to + 1);
    const segText = segLines.join('\n');
    const bank = bankOf(noContent(segF)) || bankAll;
    const found = [];
    segLines.forEach((l, k) => amountsIn(l, segF[k]).forEach((a) => found.push({ ...a, line: k })));
    const primary = found.filter((a) => !a.balance && (a.signed || (a.label && (a.cur || a.grouped))));
    if (!primary.length) continue;
    const ownerOpt = { ownerNames };
    if (sg.header || primary.length === 1) {
      // một tin = một giao dịch: ưu tiên số có nhãn PS/GD/Số tiền, rồi số có dấu
      const a = primary.find((x) => x.label && x.signed) || primary.find((x) => x.signed) || primary[0];
      // ngày giờ: ưu tiên dòng đầu tin ("(TPBank): 30/12/26;20:41"), thiếu thì tìm trong cả tin
      const dtHead = sg.header ? findDateTime(segLines[0], now) : { date: null, time: null };
      const dtAll = findDateTime(segText, now);
      const date = dtHead.date || dtAll.date, time = dtHead.time || dtAll.time;
      let type = a.sign === '+' ? 'thu' : a.sign === '-' ? 'chi' : null;
      if (!type) {
        const f = segF.join(' ');
        if (/(vua giam|giam|bi tru|tru tien|ghi no|bao no)/.test(f)) type = 'chi';
        else if (/(vua tang|tang|cong tien|ghi co|bao co|nhan tien)/.test(f)) type = 'thu';
      }
      // nội dung: sau "ND:" tới hết dòng và các dòng nối tiếp (chưa gặp nhãn trường khác)
      let content = '';
      for (let k = 0; k < segLines.length; k++) {
        const cm = CONTENT_RE.exec(segF[k]) || (/(?:^|[^a-z])gd\s*[:：]\s*(?=[a-z])/.exec(segF[k]));
        if (!cm) continue;
        const startAt = cm.index + cm[0].length;
        content = segLines[k].slice(startAt);
        const stop = fold(content).search(/\s(?:so gd|ma gd|ref|sd|so du|trace)\b/);
        if (stop >= 0) content = content.slice(0, stop);
        else for (let j = k + 1; j < segLines.length && !FIELD_RE.test(segF[j]) && !CONTENT_RE.test(segF[j]); j++) content += ' ' + segLines[j];
        break;
      }
      if (!content) {
        // không có nhãn nội dung (ZaloPay, MoMo…): phần chữ còn lại của tin, bỏ đầu tin, số tiền, ngày giờ, số dư
        content = segLines.map((l, k) => (k === a.line ? l.slice(0, a.s) + ' ' + l.slice(a.e) : l))
          .filter((l, k) => !FIELD_RE.test(segF[k]) || k === a.line)
          .join(' ')
          .replace(new RegExp(`^\\W{0,3}\\(?\\s*(?:${BANK_NAMES})\\s*\\)?\\s*[:：]?`, 'i'), ' ')
          .replace(DT_STRIP_RE, '$1 ')
          .replace(/\b(?:lúc|luc|vào|vao|ngày|ngay)\b/gi, ' ')
          .replace(/\b(?:thành công|thanh cong|giao dịch|giao dich|số tiền|so tien|tài khoản|tai khoan|tk)\b\s*:?/gi, ' ');
        if (!isTexty(content)) content = '';
      }
      push({ date, time, amount: a.v, type, note: cleanNote(content, { ...ownerOpt, sign: a.sign }), bank, raw: segText });
      continue;
    }
    // danh sách (ảnh lịch sử giao dịch): mỗi số có dấu là một giao dịch
    const prim = primary.filter((x) => x.signed || x.label);
    let lastDate = null;
    prim.forEach((a, n) => {
      const prevLine = n ? prim[n - 1].line + 1 : 0;
      const nextLine = n < prim.length - 1 ? prim[n + 1].line - 1 : segLines.length - 1;
      // ngày/giờ: trên chính dòng đó, rồi các dòng gần nhất trong vùng của khoản; ngày còn lấy theo mốc ngày gần nhất phía trên
      let date = null, time = null;
      const order = [a.line];
      for (let d = 1; d < segLines.length; d++) { if (a.line - d >= prevLine) order.push(a.line - d); if (a.line + d <= nextLine) order.push(a.line + d); }
      for (const k of order) {
        // dòng chỉ có ngày (mốc nhóm "30/12/2026") áp cho các khoản BÊN DƯỚI nó, không áp ngược lên khoản phía trên
        if (k > a.line && DATE_ONLY_RE.test(segLines[k])) continue;
        const dt = findDateTime(k === a.line ? segLines[k].slice(0, a.s) + ' ' + segLines[k].slice(a.e) : segLines[k], now);
        if (!date && dt.date) date = dt.date;
        if (!time && dt.time) time = dt.time;
      }
      for (let k = a.line; k >= 0 && !date; k--) { const dt = findDateTime(segLines[k], now); if (dt.date) date = dt.date; }
      date = date || lastDate; lastDate = date;
      const note = nearestText(segLines, a.line, prevLine, nextLine, a);
      push({ date, time, amount: a.v, type: a.sign === '+' ? 'thu' : 'chi', note: cleanNote(note, { ...ownerOpt, sign: a.sign }), bank, raw: segLines.slice(prevLine, nextLine + 1).join('\n') });
    });
  }
  if (items.length) return items;
  return genericAmounts(lines, FL, now, ownerNames);
}

/** Không có mẫu ngân hàng: mọi số tiền rõ ràng kèm dòng chữ gần nhất. Có dòng "Tổng cộng" thì đánh dấu total (chỉ tick khoản đó). */
function genericAmounts(lines, FL, now, ownerNames) {
  const out = [];
  const { date, time } = findDateTime(lines.join('\n'), now);
  lines.forEach((l, i) => {
    for (const a of amountsIn(l, FL[i])) {
      if (a.balance || !(a.cur || a.grouped)) continue;
      const note = nearestText(lines, i, Math.max(0, i - 2), Math.min(lines.length - 1, i + 1), a);
      out.push({ date, time, amount: a.v, type: a.sign === '+' ? 'thu' : 'chi', note: cleanNote(note, { ownerNames, sign: a.sign }), bank: null, raw: l, generic: true, total: TOTAL_RE.test(FL[i]) });
    }
  });
  return out;
}

const dayDiff = (a, b) => Math.round((new Date(`${a}T00:00:00`) - new Date(`${b}T00:00:00`)) / 864e5);

/**
 * Đánh dấu khoản "có vẻ đã ghi": đã có giao dịch cùng số tiền trong ±days ngày (mỗi giao dịch cũ chỉ khớp một khoản).
 * items: [{ amount, date }]; txs: [{ id, amount, date, note, type }]. Trả bản sao items có thêm dup: { id, note, date } | null.
 */
export function markDuplicates(items, txs, { days = 1, today = ymd(new Date()) } = {}) {
  const used = new Set();
  return (items || []).map((it) => {
    const d = it.date || today;
    const hit = (txs || []).find((t) => t && !used.has(t.id) && Number(t.amount) === Number(it.amount) &&
      (!it.type || !t.type || t.type === it.type || (it.type === 'chi' && t.type === 'de-danh')) && Math.abs(dayDiff(t.date, d)) <= days);
    if (hit) used.add(hit.id);
    return { ...it, dup: hit ? { id: hit.id, note: hit.note || '', date: hit.date } : null };
  });
}

export default { parseBankText, cleanNote, markDuplicates, findDateTime, fold };
