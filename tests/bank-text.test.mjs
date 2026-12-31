// Test đọc tin nhắn ngân hàng / ví điện tử (bản 2.13.0). Chạy: node tests/bank-text.test.mjs
// LƯU Ý: trừ mẫu TPBank (chữ OCR thật từ ảnh chụp màn hình chị Li gửi 1/1, số tài khoản đã che), các mẫu khác là MẪU GIẢ ĐỊNH,
// dựng theo dạng tin phổ biến của từng ngân hàng — cần đối chiếu khi có tin thật.
import assert from 'node:assert/strict';
import { parseBankText, cleanNote, markDuplicates, findDateTime } from '../js/bank-text.js';
import { cleanPixels } from '../js/ocr.js';

const NOW = new Date(2027, 0, 1, 9, 0);
let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log(`  ✓ ${name}`); } catch (e) { fail++; console.log(`✗ ${name}\n   ${String(e.message).split('\n').slice(0, 8).join('\n   ')}`); }
}
const pick = (list) => list.map(({ date, time, amount, type, note }) => ({ date, time, amount, type, note }));
const tx = (date, time, amount, type, note) => ({ date, time, amount, type, note });

// ---------- TPBank: chữ OCR THẬT (tesseract vie+eng, đã lọc nét khoanh đỏ) — PS bị đọc thành "2S", năm "26" đọc thành "28"
const TP_OCR = `05:17 =m 201 5G GD
< ©®
ND: LE THI HONG LIL q yen
SO GD: 000V00000000TES3 TPBank ›
(TPBank): 30/12/26;20:41
1K: xxxx123450z
2S:-380.000VND
SD: C.194.552VND
SD KHA DUNG: 5.000.000VND
ND: Nguyen Van An chuyen tien QR
SO GD: 000V00000000TEST
Yesterday 09:58
(TPBank): 31/12/26;09:58
TK: XXxXx3885uu 1
2§:-271.961VND
Sb. 1814.293VND
SD KHA DUNG: 2.000.000VND
ND: NAP VI DIEN TU SHOPEEPAY -
0900000000 - 000000000testqrn
Yesterday 12:45
(TPBank): 31/12/28:12:45
TK: xxxx1234502
!2S:-310.000VND
Sv: 4.690.000VND
SD KHA DUNG: 4.690.000VND
ND: Nguyen Van An chuyen tien QR
SO GD: 000V00000000TES2
Yesterday 20:25
(TPBank): 31/12/26;20:25
<< xxx
++. 1, ofext Message - SMS
SD: 3.000.000VND`;

console.log('TPBank');
check('ảnh 4 tin (1 tin bị che mất số tiền): nhận đủ 3 giao dịch, bỏ số dư/số TK/SO GD/số điện thoại', () => {
  assert.deepEqual(pick(parseBankText(TP_OCR, { now: NOW })), [
    tx('2026-12-30', '20:41', 380000, 'chi', 'Chuyển tiền QR'),
    tx('2026-12-31', '09:58', 271961, 'chi', 'Nạp ví ShopeePay'),
    tx('2026-12-31', '12:45', 310000, 'chi', 'Chuyển tiền QR'),
  ]);
});
check('bank = TPBank', () => assert.ok(parseBankText(TP_OCR, { now: NOW }).every((x) => x.bank === 'TPBank')));
// Chữ OCR THẬT trong Chrome (tesseract.js 5, ocr.js của app) — đầu tin đầu tiên bị đọc thành "(TPRB2nk)-"
const TP_OCR_BROWSER = `05:17 a= so Gl
< 9
ND: LE THỊ HONG LIL 4 yen
SO GD: 000V00000000TES3( TPBank ›
(TPRB2nk)- 30/12/26;20:41
TK: xxxx123450Z
2S:-380.000VND
SD: C.194.552VND
SD KHA DUNG: 5.000.000VND
ND: Nguyen Van An chuyen tien QR
SO GD: 000V00000000TEST
Yesterday 09:58
(TPBank): 31/12/26;09:58
TK: xxxx3885uvui
S:-271.961VND
SU. 1314.293VND
SD KHA DUNG: 2.000.000VND
ND: NAP VI DIEN TU SHOPEEPAY -
1444 - 000000000testqrn
Yesterday 12:45
(TPBank): 31/12/28-12:45
TV: xxxx1234502
!S:-310.000VND
Se: 4184.552VND
SD KHA DUNG: 4.690.000VND
ND: Nguyen Van An chuyen tien QR
SO GD: 000V00000000TES2
Yesterday 20:25
(TPBank): 31/12/26;20:25
LE XX Yas
+ 1 ofext Message - SMS
SD: 3.000.000VND`;
const TP_EXPECT = [
  tx('2026-12-30', '20:41', 380000, 'chi', 'Chuyển tiền QR'),
  tx('2026-12-31', '09:58', 271961, 'chi', 'Nạp ví ShopeePay'),
  tx('2026-12-31', '12:45', 310000, 'chi', 'Chuyển tiền QR'),
];
check('chữ OCR trong Chrome (đầu tin đọc sai, mẩu số điện thoại "1444"): vẫn đủ 3 giao dịch', () => {
  assert.deepEqual(pick(parseBankText(TP_OCR_BROWSER, { now: NOW })), TP_EXPECT);
});
check('đầu tin mất hẳn, không có dòng giờ ngăn cách: 2 số PS trong một đoạn → 2 giao dịch', () => {
  const t = TP_OCR_BROWSER.replace('Yesterday 09:58\n(TPBank): 31/12/26;09:58\n', '');
  const got = pick(parseBankText(t, { now: NOW }));
  assert.deepEqual(got.map((x) => [x.amount, x.note]), [[380000, 'Chuyển tiền QR'], [271961, 'Nạp ví ShopeePay'], [310000, 'Chuyển tiền QR']]);
});
const TP_PASTE = `(TPBank): 30/12/26;20:41
TK: xxxx1234502
PS:-380.000VND
SD: 5.000.000VND
SD KHA DUNG: 5.000.000VND
ND: Nguyen Van An chuyen tien QR
SO GD: 000V00000000TEST
(TPBank): 31/12/26;09:58
TK: xxxx1234501
PS:+5.000.000VND
SD: 2.000.000VND
SD KHA DUNG: 2.000.000VND
ND: NGUYEN VAN AN chuyen tien tra no
SO GD: 000V00000000TES4`;
check('dán nhiều tin TPBank: chi (−) và thu (+); khoản thu giữ tên người chuyển', () => {
  assert.deepEqual(pick(parseBankText(TP_PASTE, { now: NOW })), [
    tx('2026-12-30', '20:41', 380000, 'chi', 'Chuyển tiền QR'),
    tx('2026-12-31', '09:58', 5000000, 'thu', 'NGUYEN VAN AN chuyen tien tra no'),
  ]);
});
check('tên chủ tài khoản (ownerNames) bỏ khỏi ghi chú', () => {
  const l = parseBankText('(TPBank): 30/12/26;20:41\nPS:-55.000VND\nSD: 1.000.000VND\nND: NGUYEN VAN AN thanh toan grabfood', { now: NOW, ownerNames: ['Lê Thị Hồng Liên'] });
  assert.equal(l[0].note, 'Thanh toán GrabFood');
});

console.log('Ngân hàng khác (MẪU GIẢ ĐỊNH)');
const SAMPLES = [
  ['Vietcombank (SMS)', 'Số dư TK VCB 0011004123456 -380,000VND lúc 30-12-2026 20:41:05. Số dư 6,494,552VND. Ref MBVCB.123456789.NGUYEN VAN AN chuyen tien.CT tu 0011004123456',
    [tx('2026-12-30', '20:41', 380000, 'chi', null)]],
  ['Vietcombank (SD TK, ND)', 'SD TK 0451000123456 -55,000VND luc 31-12-2026 12:05:00. SD 9,120,000VND. Ref 123456. ND: GRABFOOD COM TRUA',
    [tx('2026-12-31', '12:05', 55000, 'chi', 'GrabFood com trua')]],
  ['Techcombank', 'Techcombank\nTK 19031234567890\nSo tien GD: -380,000 VND\nSo du: 6,494,552 VND\nThoi gian: 30/12/2026 20:41\nNoi dung: NGUYEN VAN AN chuyen tien',
    [tx('2026-12-30', '20:41', 380000, 'chi', 'Chuyển tiền')]],
  ['MB', 'MB: TK 0123xxx789|GD: -380,000VND 30/12/26 20:41 |SD: 6,494,552VND|ND: THANH TOAN QR SHOPEE - Ma GD ACSP/ab123456',
    [tx('2026-12-30', '20:41', 380000, 'chi', 'Thanh toán QR Shopee')]],
  ['VPBank', 'VPBank: TK 12xxx456 tai VPB -380,000VND luc 30/12 20:41. So du 6,494,552VND. ND: tien dien thang 12',
    [tx('2026-12-30', '20:41', 380000, 'chi', 'Tiền điện thang 12')]],
  ['BIDV', 'BIDV: 20:41 30/12/2026 TK1234567890 GD: -1,250,000VND SD: 6,494,552VND ND: hoc phi tieng anh',
    [tx('2026-12-30', '20:41', 1250000, 'chi', 'Học phí tieng anh')]],
  ['Agribank', 'Agribank: 20h41p 30/12/2026 Tai khoan 1500205123456: -380,000VND. SD: 6,494,552VND. ND: nop tien hoc cho con',
    [tx('2026-12-30', '20:41', 380000, 'chi', 'Nộp tiền hoc cho con')]],
  ['ACB', 'ACB: TK 12345678(VND) +25,000,000 luc 20:41 30/12/2026. So du 31,494,552. GD: LUONG THANG 12',
    [tx('2026-12-30', '20:41', 25000000, 'thu', 'Lương tháng 12')]],
  ['Tài khoản vừa giảm (không dấu ±)', 'Tài khoản 1903xxxx4567 vừa giảm 1.250.000 VND vào 20/12/2026 08:30. Số dư 3.000.000 VND. Nội dung: thanh toan tien dien thang 12',
    [tx('2026-12-20', '08:30', 1250000, 'chi', 'Thanh toán tien dien thang 12')]],
  ['ZaloPay (thông báo)', 'ZaloPay: Thanh toán thành công -150.000đ tại Highlands Coffee lúc 20:41 30/12/2026',
    [tx('2026-12-30', '20:41', 150000, 'chi', 'Thanh toán tại Highlands Coffee')]],
];
for (const [name, text, exp] of SAMPLES) {
  check(name, () => {
    const got = pick(parseBankText(text, { now: NOW }));
    assert.equal(got.length, exp.length, JSON.stringify(got));
    got.forEach((g, i) => {
      const e = exp[i];
      for (const k of ['date', 'time', 'amount', 'type']) assert.equal(g[k], e[k], `${k}: ${JSON.stringify(g)}`);
      if (e.note != null) assert.equal(g.note, e.note);
      assert.ok(!/\d{5,}/.test(g.note), `ghi chú không có số TK/mã: ${g.note}`);
    });
  });
}
check('bank nhận đúng tên', () => {
  const names = SAMPLES.map(([, t]) => parseBankText(t, { now: NOW })[0].bank);
  assert.deepEqual(names, ['Vietcombank', null, 'Techcombank', 'MB', 'VPBank', 'BIDV', 'Agribank', 'ACB', null, 'ZaloPay']);
});

console.log('Ảnh lịch sử giao dịch (MẪU GIẢ ĐỊNH)');
check('MoMo: lịch sử nhiều dòng, mỗi số có dấu là một khoản, ghi chú dòng chữ gần nhất', () => {
  const t = `Lịch sử giao dịch
Chuyển tiền đến NGUYEN VAN A
30/12/2026 20:41
-380.000đ
Thanh toán ShopeeFood
31/12/2026 12:45
-125.000đ
Nhận tiền từ TRAN THI B
31/12/2026 09:00
+500.000đ`;
  assert.deepEqual(pick(parseBankText(t, { now: NOW })), [
    tx('2026-12-30', '20:41', 380000, 'chi', 'Chuyển tiền đến NGUYEN VAN A'),
    tx('2026-12-31', '12:45', 125000, 'chi', 'Thanh toán ShopeeFood'),
    tx('2026-12-31', '09:00', 500000, 'thu', 'Nhận tiền từ TRAN THI B'),
  ]);
});
check('app ngân hàng: ngày làm mốc nhóm, các dòng dưới cùng ngày', () => {
  const t = `30/12/2026
CHUYEN TIEN QR
-380,000 VND
NAP VI DIEN TU SHOPEEPAY
-271,961 VND
31/12/2026
LUONG THANG 12
+25,000,000 VND`;
  assert.deepEqual(pick(parseBankText(t, { now: NOW })), [
    tx('2026-12-30', null, 380000, 'chi', 'Chuyển tiền QR'),
    tx('2026-12-30', null, 271961, 'chi', 'Nạp ví ShopeePay'),
    tx('2026-12-31', null, 25000000, 'thu', 'Lương tháng 12'),
  ]);
});

console.log('Không có mẫu ngân hàng');
check('hoá đơn: nhận mọi số tiền rõ ràng kèm dòng chữ; dòng Tổng cộng đánh dấu total', () => {
  const l = parseBankText('Phở Thìn Lò Đúc\nPhở bò tái 65.000đ\nTrà đá 5.000đ\nTổng cộng 70.000đ\nHotline 0912345678', { now: NOW });
  assert.deepEqual(l.map((x) => [x.note, x.amount, !!x.total, !!x.generic]), [['Phở bò tái', 65000, false, true], ['Trà đá', 5000, false, true], ['Tổng cộng', 70000, true, true]]);
});
check('chữ thường không có số tiền → []', () => assert.deepEqual(parseBankText('hôm nay trời đẹp', { now: NOW }), []));
check('chỉ có số dư → []', () => assert.deepEqual(parseBankText('SD: 5.000.000VND\nSD KHA DUNG: 5.000.000VND', { now: NOW }), []));

console.log('Làm gọn ghi chú');
for (const [raw, out, sign] of [
  ['Nguyen Van An chuyen tien QR', 'Chuyển tiền QR'], ['NAP VI DIEN TU SHOPEEPAY - 0900000000 - 000000000testqrn', 'Nạp ví ShopeePay'],
  ['NAP TIEN VI MOMO 0912345678', 'Nạp ví MoMo'], ['TRAN VAN BINH chuyen khoan tien nha T12', 'Chuyển khoản tien nha T12'],
  ['THANH TOAN QR SHOPEE FT25364123456', 'Thanh toán QR Shopee'], ['NGUYEN VAN AN chuyen tien', 'NGUYEN VAN AN chuyen tien', '+'],
  ['', ''],
]) check(`cleanNote("${raw}") → "${out}"`, () => assert.equal(cleanNote(raw, { sign: sign || '-' }), out));

console.log('Ngày giờ');
check('"30/12/26;20:41" → 2026-12-30 20:41; năm đọc sai "31/12/28" → 2026-12-31; "30/12" không năm → năm gần nhất', () => {
  assert.deepEqual(findDateTime('(TPBank): 30/12/26;20:41', NOW), { date: '2026-12-30', time: '20:41' });
  assert.deepEqual(findDateTime('(TPBank): 31/12/28:12:45', NOW), { date: '2026-12-31', time: '12:45' });
  assert.deepEqual(findDateTime('luc 30/12 20:41', NOW), { date: '2026-12-30', time: '20:41' });
  assert.deepEqual(findDateTime('20h41p 30/12/2026', NOW), { date: '2026-12-30', time: '20:41' });
});

console.log('Có vẻ đã ghi');
check('380.000 ngày 30/12 đã ghi "Ăn tối" → đánh dấu; khác số tiền hoặc lệch > 1 ngày → không', () => {
  const items = parseBankText(TP_OCR, { now: NOW });
  const txs = [
    { id: 't1', amount: 380000, date: '2026-12-30', note: 'Ăn tối', type: 'chi' },
    { id: 't2', amount: 310000, date: '2026-12-27', note: 'Mua quà', type: 'chi' },
    { id: 't3', amount: 272000, date: '2026-12-31', note: 'Nạp ShopeePay', type: 'chi' },
  ];
  const m = markDuplicates(items, txs);
  assert.deepEqual(m.map((x) => x.dup?.id || null), ['t1', null, null]);
  assert.equal(m[0].dup.note, 'Ăn tối');
});
check('một giao dịch cũ chỉ khớp một khoản; lệch 1 ngày vẫn tính', () => {
  const m = markDuplicates([{ amount: 50000, date: '2026-12-30', type: 'chi' }, { amount: 50000, date: '2026-12-30', type: 'chi' }],
    [{ id: 'a', amount: 50000, date: '2026-12-31', type: 'chi' }]);
  assert.deepEqual(m.map((x) => x.dup?.id || null), ['a', null]);
});

console.log('Tiền xử lý ảnh (nét khoanh đỏ)');
check('nền tối + chữ trắng + nét đỏ: nét đỏ thành màu nền, chữ thành đen trên nền trắng', () => {
  const w = 12, h = 4, d = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) { d.set([28, 28, 30, 255], p * 4); }       // nền tối kiểu Tin nhắn iOS
  for (const p of [13, 14, 15]) d.set([250, 250, 250, 255], p * 4);         // chữ trắng
  for (const p of [40, 41, 42, 43]) d.set([235, 64, 40, 255], p * 4);       // nét khoanh đỏ (hàng cuối)
  const r = cleanPixels(d, w, h);
  assert.equal(r.red, 4); assert.equal(r.invert, true);
  assert.equal(d[14 * 4], 0, 'chữ → đen');
  assert.equal(d[41 * 4], 255, 'nét đỏ → nền trắng');
  assert.equal(d[0], 255, 'nền → trắng');
});

console.log(`\nbank-text: ${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
