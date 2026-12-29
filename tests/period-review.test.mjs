// Test tổng kết theo mốc (docs/ba/PERIOD_REVIEW_YCPT.md §7). Chạy: node tests/period-review.test.mjs
import assert from 'node:assert/strict';
import { DEFAULT_CATEGORIES } from '../js/data/presets.js';
import { periodRange, shiftAnchor, periodReview, moneyText, incomeGroupOf } from '../js/analysis.js';

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log(`  ✓ ${name}`); } catch (e) { fail++; console.log(`✗ ${name}\n   ${String(e.stack || e.message).split('\n').slice(0, 5).join('\n   ')}`); }
}
let n = 0;
const tx = (date, amount, categoryId, note = '', type = 'chi', extra = {}) => ({ id: 't' + (++n), type, amount, categoryId, note, date, time: '09:00', createdAt: date + 'T09:00:00Z', ...extra });
const p2 = (x) => String(x).padStart(2, '0');

/** Dữ liệu mẫu: lương 25tr ngày 5 từ 7/2026; tiền nhà 6tr; ăn uống tăng dần; tháng 10 có tivi 12tr (bất thường), tháng 12 thưởng Tết 10tr. */
function sample({ withBalance = false } = {}) {
  const t = [];
  for (let m = 7; m <= 12; m++) {
    const ym = `2026-${p2(m)}`;
    t.push(tx(`${ym}-05`, 25e6, 'luong', 'Lương', 'thu'));
    t.push(tx(`${ym}-06`, 6e6, 'nha-cua', 'Tiền nhà'));
    t.push(tx(`${ym}-10`, 1.2e6, 'hoa-don', 'Điện nước'));
    for (let d = 1; d <= 28; d += 3) t.push(tx(`${ym}-${p2(d)}`, 150000 + (m - 7) * 30000, 'an-uong', 'Ăn trưa'));
    t.push(tx(`${ym}-15`, 2.5e6, 'di-cho', 'Đi chợ'));
    t.push(tx(`${ym}-20`, 1e6, 'mua-sam', 'Quần áo'));
    t.push(tx(`${ym}-25`, 2e6, 'de-danh', 'Góp quỹ du lịch', 'de-danh', { goalId: 'g1' }));
  }
  t.push(tx('2026-10-12', 12e6, 'mua-sam', 'Mua tivi'));
  t.push(tx('2026-11-08', 9e6, 'giai-tri', 'Du lịch Đà Lạt'));
  t.push(tx('2026-12-28', 10e6, 'luong', 'Thưởng Tết', 'thu'));
  t.push(tx('2026-12-20', 500000, 'thu-them', 'Bán đồ cũ', 'thu'));
  // năm 2027 mới có tháng 1
  t.push(tx('2027-01-05', 25e6, 'luong', 'Lương', 'thu'));
  t.push(tx('2027-01-06', 6e6, 'nha-cua', 'Tiền nhà'));
  t.push(tx('2027-01-09', 300000, 'an-uong', 'Ăn tối'));
  // năm 2025 có tháng 12 để so cùng kỳ
  t.push(tx('2025-12-05', 20e6, 'luong', 'Lương', 'thu'));
  t.push(tx('2025-12-06', 5e6, 'nha-cua', 'Tiền nhà'));
  t.push(tx('2025-12-08', 3e6, 'an-uong', 'Ăn uống'));
  if (withBalance) t.push(tx('2026-12-31', 1e6, null, 'Khớp số dư', 'dieu-chinh', { accountId: 'ngan-hang' }));
  return {
    transactions: t.map((x) => ({ accountId: 'ngan-hang', ...x })),
    categories: DEFAULT_CATEGORIES,
    accounts: [{ id: 'ngan-hang', name: 'Ngân hàng', openingBalance: withBalance ? 30e6 : 0, openingDate: '2025-01-01' }],
    goals: [{ id: 'g1', title: 'Du lịch hè', targetAmount: 30e6, status: 'active', priority: 1 }],
    profile: { incomes: [] },
  };
}

console.log('Kỳ theo lịch dương (AC3)');
check('Quý hôm 15/2/2027 = 1/1–31/3/2027 "Quý 1/2027"; lùi 1 = "Quý 4/2026"; so cùng kỳ quý 1/2026', () => {
  const R = periodRange('quarter', new Date(2027, 1, 15));
  assert.deepEqual([R.from, R.to, R.label, R.prevFrom, R.prevTo, R.yoyFrom, R.yoyTo], ['2027-01-01', '2027-03-31', 'Quý 1/2027', '2026-10-01', '2026-12-31', '2026-01-01', '2026-03-31']);
  assert.equal(periodRange('quarter', shiftAnchor('quarter', new Date(2027, 1, 15), -1)).label, 'Quý 4/2026');
});
check('6 tháng hôm 15/8/2027 = "6 tháng cuối năm 2027" 1/7–31/12; lùi 1 = "6 tháng đầu năm 2027"', () => {
  const R = periodRange('half', new Date(2027, 7, 15));
  assert.deepEqual([R.from, R.to, R.label], ['2027-07-01', '2027-12-31', '6 tháng cuối năm 2027']);
  assert.equal(periodRange('half', shiftAnchor('half', new Date(2027, 7, 15), -1)).label, '6 tháng đầu năm 2027');
});
check('Năm: "Năm 2027" 1/1–31/12, kỳ trước "năm 2026", không có cùng kỳ năm trước', () => {
  const R = periodRange('year', new Date(2027, 4, 2));
  assert.deepEqual([R.from, R.to, R.label, R.prevLabel, R.yoyFrom], ['2027-01-01', '2027-12-31', 'Năm 2027', 'năm 2026', null]);
  assert.equal(periodRange('year', shiftAnchor('year', new Date(2027, 4, 2), -1)).label, 'Năm 2026');
});

console.log('Khối Tổng kết (AC4–AC6)');
const D = sample();
const NOW = new Date(2027, 0, 10, 21);
check('Tháng 12/2026: thu, chi, để dành được = thu − chi, tỉ lệ; so tháng trước và cùng kỳ năm trước', () => {
  const R = periodRange('month', new Date(2026, 11, 15));
  const r = periodReview({ store: D, R, now: NOW });
  assert.equal(r.income, 35.5e6);
  const food = 10 * (150000 + 5 * 30000);
  assert.equal(r.expense, 6e6 + 1.2e6 + food + 2.5e6 + 1e6);
  assert.equal(r.kept, r.income - r.expense);
  assert.ok(Math.abs(r.rate - r.kept / r.income) < 1e-9);
  assert.equal(r.saved, 2e6);
  assert.ok(r.prev && r.prev.label === 'tháng trước');
  assert.equal(r.prev.expense, 6e6 + 1.2e6 + 10 * 270000 + 2.5e6 + 1e6 + 9e6);
  assert.ok(r.yoy && r.yoy.expense === 8e6, 'so tháng 12/2025');
  assert.equal(r.partial, false);
});
check('3 khoản chi lớn nhất đúng thứ tự; tăng/giảm nhiều nhất so tháng trước', () => {
  const r = periodReview({ store: D, R: periodRange('month', new Date(2026, 11, 15)), now: NOW });
  assert.deepEqual(r.top.map((x) => x.id), ['nha-cua', 'an-uong', 'di-cho']);
  assert.equal(r.down.id, 'giai-tri'); assert.equal(r.down.diff, -9e6);
  assert.equal(r.up.id, 'an-uong'); assert.equal(r.up.diff, 10 * 30000);
});
check('Kỳ trước không có dữ liệu: không so (tháng 7/2026)', () => {
  const r = periodReview({ store: D, R: periodRange('month', new Date(2026, 6, 15)), now: NOW });
  assert.equal(r.prev, null); assert.equal(r.up, null); assert.equal(r.down, null);
});
check('6 tháng cuối năm 2026: tháng chi nhiều nhất là tháng 10 (tivi), 5/6 tháng có dư, tháng 10 hụt', () => {
  const r = periodReview({ store: D, R: periodRange('half', new Date(2026, 9, 1)), now: NOW });
  assert.equal(r.topMonth.ym, '2026-10'); assert.equal(r.dataMonths, 6); assert.equal(r.surplusMonths, 5); assert.equal(r.deficitMonths, 1); assert.equal(r.dataNote, null);
  assert.equal(r.goalContrib, 12e6);
  assert.equal(r.goals[0].title, 'Du lịch hè');
});
check('Quý 3/2026 so với quý 2/2026 (chưa có dữ liệu) → không so', () => {
  const r = periodReview({ store: D, R: periodRange('quarter', new Date(2026, 7, 1)), now: NOW });
  assert.equal(r.prev, null); assert.equal(r.dataMonths, 3);
});

console.log('Năm và Bức tranh tài chính năm (AC7, AC8)');
check('Năm 2027 mới có 1 tháng: "Mới có dữ liệu 1 tháng", vẫn có số liệu và bức tranh năm', () => {
  const r = periodReview({ store: D, R: periodRange('year', NOW), now: NOW });
  assert.match(r.dataNote, /^Mới có dữ liệu 1 tháng \(từ tháng 1\/2027\)/);
  assert.equal(r.income, 25e6); assert.ok(r.year); assert.equal(r.partial, true); assert.match(r.untilText, /10\/1/);
});
check('Năm 2026: thu nhập tách Lương/Thưởng/Thu khác; cố định + trong tháng + bất thường = tổng chi; khoản bất thường là tivi và du lịch', () => {
  const r = periodReview({ store: D, R: periodRange('year', new Date(2026, 5, 1)), now: NOW });
  const y = r.year;
  assert.deepEqual(y.income, { luong: 150e6, thuong: 10e6, khac: 0.5e6 });
  assert.equal(y.fixed + y.flex + y.big, r.expense);
  assert.equal(y.bigCount, 2); assert.deepEqual(y.bigList.map((x) => x.name), ['Mua tivi', 'Du lịch Đà Lạt']);
  assert.equal(r.dataMonths, 6); assert.match(r.dataNote, /Mới có dữ liệu 6 tháng/);
  assert.equal(y.netWorth, null, 'không có số dư ví thì không có dòng tài sản ròng');
});
check('3 điều làm tốt, 3 điều nên chú ý: có câu, câu tự nhiên, không khuyên đầu tư', () => {
  const y = periodReview({ store: D, R: periodRange('year', new Date(2026, 5, 1)), now: NOW }).year;
  assert.ok(y.good.length >= 2 && y.good.length <= 3, y.good.join(' | '));
  assert.ok(y.watch.length >= 1 && y.watch.length <= 3, y.watch.join(' | '));
  for (const s of [...y.good, ...y.watch]) {
    assert.ok(!/đầu tư|cổ phiếu|chứng khoán|nên mua|crypto/i.test(s), s);
    assert.ok(/[.!]$/.test(s) && s.length > 25, 'câu đủ ý: ' + s);
    assert.ok(!/\d(tr|k)\b/.test(s), 'câu văn viết "triệu", "nghìn": ' + s);
  }
});
check('Có số dư ví → dòng tài sản ròng đầu năm → cuối năm', () => {
  const r = periodReview({ store: sample({ withBalance: true }), R: periodRange('year', new Date(2026, 5, 1)), now: NOW });
  const nw = r.year.netWorth;
  assert.ok(nw); assert.equal(nw.diff, nw.end - nw.start); assert.equal(nw.diff, r.kept - 12e6 + 1e6 + 0); // để dành chuyển ra khỏi ví ngân hàng (không có ví đích)
});

console.log('Hàm phụ');
check('moneyText: "2,4 triệu", "850 nghìn", "1,2 tỷ"', () => {
  assert.equal(moneyText(2.4e6), '2,4 triệu'); assert.equal(moneyText(850000), '850 nghìn'); assert.equal(moneyText(1.2e9), '1,2 tỷ');
});
check('incomeGroupOf: nguồn nhóm Thưởng, ghi chú "thưởng", lương 13, lương', () => {
  assert.equal(incomeGroupOf({ categoryId: 'luong', incomeId: 'i1' }, [{ id: 'i1', incomeKind: 'thuong-tet' }]), 'thuong');
  assert.equal(incomeGroupOf({ categoryId: 'luong', note: 'Lương tháng 13' }), 'thuong');
  assert.equal(incomeGroupOf({ categoryId: 'luong', note: 'Lương' }), 'luong');
  assert.equal(incomeGroupOf({ categoryId: 'thu-them', note: 'Bán đồ cũ' }), 'khac');
});

console.log(`\n${pass} đạt, ${fail} lỗi`);
if (fail) process.exit(1);
