// Test tổng kết kỳ ăn mừng tiết kiệm (docs/ba/SAVINGS_CELEBRATE_YCPT.md §6). Không kiểm nguyên văn câu chữ (bản nháp, UX đang viết lại):
// chỉ kiểm số lượng, bậc, xoay vòng. Chạy: node tests/celebrate.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

class MemStorage {
  constructor() { this.m = new Map(); }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
globalThis.localStorage = new MemStorage();

const { store } = await import('../js/store.js');
const A = await import('../js/analysis.js');
const PR = await import('../js/data/praise.js');
const MD = await import('../js/market-data.js');

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log(`  ✓ ${name}`); } catch (e) { fail++; console.log(`✗ ${name}\n   ${String(e.stack || e.message).split('\n').slice(0, 5).join('\n   ')}`); }
}
const at = (d, m, y = 2027) => new Date(y, m - 1, d, 9);
const ymd = (d, m, y = 2027) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Lương 30tr ngày 1 (lịch dương), tiền nhà 10tr, để dành 5tr → phần linh hoạt 15tr/tháng. */
function family({ start = '2027-01-01', trackFrom = null } = {}) {
  store.resetAll();
  store.saveSettings({ name: 'Li', savingPlan: { mode: 'amount', amount: 5e6 } });
  store.saveIncome({ incomeKind: 'luong', name: 'Lương', amount: 30e6, freq: 'month', day: 1, memberId: 'me', startDate: '2026-11-01' });
  store.saveRecurring({ name: 'Tiền nhà', amount: 10e6, day: 10, freq: 'month', categoryId: 'nha-cua', startDate: '2026-11-01' });
  store.saveSettings({ onboarded: true, budgetStart: start, ...(trackFrom ? { trackFrom } : {}) });
}
/** Chi linh hoạt tổng `total` trải đều trên `days` ngày đầu tháng m. */
function spend(total, { m = 1, y = 2027, days = 12, cat = 'an-uong', from = 1 } = {}) {
  const each = Math.round(total / days);
  for (let i = 0; i < days; i++) {
    const amt = i === days - 1 ? total - each * (days - 1) : each;
    store.addTransaction({ type: 'chi', amount: amt, categoryId: cat, note: 'ăn trưa', date: ymd(from + i, m, y), fixed: false }, { learn: false });
  }
}

console.log('Bậc và xoay vòng lời khen (S1, S2)');
check('S1: biên bậc 999k/1tr/2tr/3tr/5tr/7tr/10tr/20tr', () => {
  const cases = [[0, 0], [-5, 0], [999_000, 1], [999_999, 1], [1e6, 2], [1_999_999, 2], [2e6, 3], [2_999_999, 3], [3e6, 4], [4_999_999, 4], [5e6, 5], [7e6, 6], [9_999_999, 6], [10e6, 7], [19_999_999, 7], [20e6, 8], [5e8, 8]];
  for (const [v, t] of cases) assert.equal(A.tierOf(v), t, `${v}`);
  assert.equal(PR.PRAISE_TIERS.length, 8);
  PR.PRAISE_TIERS.forEach((t, i) => { assert.equal(t.tier, i + 1); assert.ok(t.emoji && t.badge && t.lines.length >= 2); if (i) assert.equal(t.min, PR.PRAISE_TIERS[i - 1].max); });
  assert.ok(PR.NO_SURPLUS_LINES.length >= 1);
});
check('S2: xoay vòng không lặp tới khi hết câu, lần sau không lặp câu vừa dùng', () => {
  for (const tier of [0, 1, 4, 8]) {
    const n = A.praiseLines(tier).length;
    let used = [];
    const seen = [];
    for (let i = 0; i < n; i++) { const r = A.pickPraise(tier, used, () => 0.5); seen.push(r.idx); used = r.used; }
    assert.equal(new Set(seen).size, n, `bậc ${tier} hết câu mới lặp`);
    for (const rv of [0, 0.34, 0.99]) { const r = A.pickPraise(tier, used, () => rv); if (n > 1) assert.notEqual(r.idx, seen[n - 1]); assert.equal(r.used.length, 1); }
  }
  const line = A.fillPraise(A.praiseLines(3)[0], '2,4tr');
  assert.ok(!line.includes('{so}'));
  assert.ok(!A.fillPraise('{so} x', '').includes('{so}'));
});

console.log('Phần dư của kỳ (S3, S4)');
check('S3: linh hoạt 15tr, chi 12tr → dư 3tr, bậc 4, khoản giỏi nhất', () => {
  family();
  const F = store.budgetPlan('2027-01', { now: at(2, 2) }).flexMonth;
  assert.equal(F, 15e6);
  spend(9e6); spend(3e6, { cat: 'di-cho' });
  const s = store.periodSavings('2027-01', { now: at(2, 2) });
  assert.equal(s.status, 'ok'); assert.equal(s.flexBudget, 15e6); assert.equal(s.flexSpent, 12e6);
  assert.equal(s.surplus, 3e6); assert.equal(s.tier, 4); assert.equal(s.overs.length, 1, 'ăn ngoài vượt phần của khoản');
  assert.ok(s.best && s.best.diff >= 50000 && s.best.id === 'di-cho' && s.best.spent > 0, 'khoản giỏi nhất phải là khoản có tiêu');
  assert.equal(store.periodSavings('2027-02', { now: at(2, 2) }).status, 'running');
});
check('S3: chi 16tr → không dư, có khoản vượt', () => {
  family(); spend(16e6, { cat: 'mua-sam' });
  const s = store.periodSavings('2027-01', { now: at(2, 2) });
  assert.equal(s.status, 'ok'); assert.equal(s.surplus, 0); assert.equal(s.tier, 0); assert.equal(s.overBy, 1e6);
  assert.equal(s.overs[0].id, 'mua-sam'); assert.ok(s.overs[0].over > 0);
});
check('S3: để dành thêm 4tr từ thưởng khi còn 1tr → dư 4tr (không cộng hai lần)', () => {
  family(); spend(14e6);
  store.addTransaction({ type: 'de-danh', categoryId: 'tiet-kiem', amount: 9e6, note: 'gửi tiết kiệm', date: '2027-01-20' }, { learn: false });
  const s = store.periodSavings('2027-01', { now: at(2, 2) });
  assert.equal(s.kept, 1e6); assert.equal(s.extraSaving, 4e6); assert.equal(s.surplus, 4e6);
});
check('S4: kỳ chạy thử bị loại; giữa chừng tính theo phần; quá ngắn; ghi thưa', () => {
  family({ start: '2026-12-01', trackFrom: '2027-01-01' }); spend(5e6, { m: 12, y: 2026 }); spend(10e6);
  assert.equal(store.periodSavings('2026-12', { now: at(2, 2) }).status, 'trial');
  assert.equal(store.periodSavings('2027-01', { now: at(2, 2) }).status, 'ok');
  family({ start: '2027-01-20' }); spend(3e6, { from: 20, days: 10 });
  let s = store.periodSavings('2027-01', { now: at(2, 2) });
  assert.equal(s.effDays, 12); assert.equal(s.flexBudget, Math.round(15e6 * 12 / 31)); assert.equal(s.surplus, s.flexBudget - 3e6);
  family({ start: '2027-01-28' }); spend(1e6, { from: 28, days: 4 });
  assert.equal(store.periodSavings('2027-01', { now: at(2, 2) }).status, 'short');
  family(); spend(1e6, { days: 1 });
  s = store.periodSavings('2027-01', { now: at(2, 2) });
  assert.equal(s.status, 'sparse');
});

console.log('Tự mở, lời khen lưu theo kỳ (S5)');
check('S5: pendingCelebration → kỳ trước; đã xem → null; trial không tự mở', () => {
  family(); spend(12e6);
  assert.equal(store.pendingCelebration(at(20, 1)), null, 'kỳ chưa hết');
  assert.equal(store.pendingCelebration(at(2, 2)), '2027-01');
  store.markCelebrationSeen('2027-01');
  assert.equal(store.pendingCelebration(at(2, 2)), null);
  family({ start: '2026-12-01', trackFrom: '2027-01-01' }); spend(5e6, { m: 12, y: 2026 });
  assert.equal(store.pendingCelebration(at(3, 1)), null);
});
check('S5: savingsReview giữ nguyên câu khen khi xem lại; so kỳ trước', () => {
  family({ start: '2026-12-01' }); spend(13e6, { m: 12, y: 2026 }); spend(12e6);
  const r1 = store.savingsReview('2027-01', { now: at(2, 2) });
  const r2 = store.savingsReview('2027-01', { now: at(3, 2) });
  assert.equal(r1.praise.idx, r2.praise.idx); assert.equal(r1.praise.tier, 4);
  assert.equal(r1.prev.surplus, 2e6); assert.equal(r1.delta, 1e6); assert.equal(r1.streak, 2);
  assert.ok(r1.tierInfo && r1.tierInfo.tier === 4);
});

console.log('Lãi suất & khoản dư đi đâu (S6, S7)');
const weekly = JSON.parse(readFileSync(new URL('./fixtures/market/weekly.json', import.meta.url), 'utf8'));
const market = MD.normalize({ indicators: [{ id: 'lai-suat-12t', name: 'Lãi suất 12 tháng', value: null, unit: '%/năm', banks: weekly.rates.banks, asOf: weekly.rates.asOf, source: weekly.rates.source }] });
check('S6: top 3 lãi suất 12 tháng giảm dần, có nguồn và ngày; không có bảng → []', () => {
  const r = A.topRates(market, 3);
  assert.equal(r.length, 3);
  assert.deepEqual(r.map((x) => x.rate), [...weekly.rates.banks.map((b) => b.term12)].sort((a, b) => b - a).slice(0, 3));
  assert.ok(r.source?.name && r.asOf);
  const latest = MD.normalize(JSON.parse(readFileSync(new URL('../data/market/latest.json', import.meta.url), 'utf8')));
  if (!latest.indicators.find((i) => i.id === 'lai-suat-12t')?.banks.length) assert.equal(A.topRates(latest, 3).length, 0);
  assert.equal(A.topRates(null).length, 0);
});
check('S7: thứ tự dự phòng → mục tiêu → lãi suất; dài hạn chỉ khi dư ≥ 5tr và dự phòng đủ; luôn có miễn trừ', () => {
  family(); spend(12e6);
  store.saveGoal({ type: 'du-hoc', title: 'Du học', targetAmount: 500e6, startAmount: 0 });
  store.saveGoal({ type: 'quy-du-phong', title: 'Quỹ dự phòng', targetAmount: 100e6, startAmount: 20e6 });
  let t = store.surplusTargets(3e6, { now: at(2, 2), market });
  assert.deepEqual(t.items.map((x) => x.key), ['emergency', 'goal', 'rates']);
  assert.equal(t.items[0].amount, 3e6); assert.equal(t.items[2].rates.length, 3);
  assert.ok(t.disclaimer && t.disclaimer.length > 10);
  const eg = store.goals().find((g) => g.type === 'quy-du-phong');
  store.saveGoal({ ...eg, startAmount: 100e6 });
  t = store.surplusTargets(6e6, { now: at(2, 2), market: null });
  assert.deepEqual(t.items.map((x) => x.key), ['goal', 'rates', 'long']);
  assert.ok(t.items.find((x) => x.key === 'rates').empty);
  assert.ok(!store.surplusTargets(3e6, { now: at(2, 2) }).items.some((x) => x.key === 'long'));
});
check('S7: góp nhanh tạo để dành gắn mục tiêu, kỳ sau không tính là để dành vượt', () => {
  family({ start: '2027-01-01' }); spend(12e6); spend(13e6, { m: 2 });
  const g = store.saveGoal({ type: 'du-hoc', title: 'Du học', targetAmount: 500e6 });
  const before = store.goalSaved(g.id);
  const tx = store.contributeGoal(g.id, 3e6, { ym: '2027-01', date: '2027-02-02' });
  assert.equal(tx.type, 'de-danh'); assert.equal(tx.goalId, g.id);
  assert.equal(store.goalSaved(g.id) - before, 3e6);
  const feb = store.periodSavings('2027-02', { now: at(2, 3) });
  assert.equal(feb.savingDone, 0); assert.equal(feb.surplus, 2e6);
});

console.log('Huy hiệu & dự báo (S8, S9)');
check('S8: 3 kỳ dư liên tiếp → huy hiệu chuỗi 3; đếm số lần theo bậc', () => {
  family({ start: '2027-01-01' }); spend(12e6); spend(14.5e6, { m: 2 }); spend(13e6, { m: 3 });
  const c = store.badgeCollection(at(2, 4));
  assert.equal(c.periods, 3); assert.equal(c.streak.best, 3);
  assert.ok(c.streaks.find((x) => x.n === 3).got); assert.ok(!c.streaks.find((x) => x.n === 6).got);
  assert.equal(c.tiers.find((x) => x.tier === 4).count, 1); assert.equal(c.tiers.find((x) => x.tier === 1).count, 1); assert.equal(c.tiers.find((x) => x.tier === 3).count, 1);
  assert.equal(c.tiers.length, 8);
});
check('S9: dự báo dư > 0 giữa kỳ; ẩn tới hết kỳ; tiêu nhanh → null', () => {
  family(); spend(4e6, { days: 10 });
  const f = store.savingsForecast(at(15, 1));
  assert.ok(f && f.surplus > 0 && f.tier >= 1 && f.surplus % 100000 === 0);
  assert.equal(f.dismissed, false);
  store.dismissSavingsNudge('2027-01');
  assert.equal(store.savingsForecast(at(15, 1)).dismissed, true);
  family(); spend(12e6, { days: 10 });
  assert.equal(store.savingsForecast(at(12, 1)), null);
});

console.log(`celebrate: ${pass} đạt, ${fail} lỗi`);
if (fail) process.exit(1);
