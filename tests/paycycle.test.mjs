// Test kỳ lương, sinh hoạt phí, lịch chi trả, giai đoạn học thói quen (docs/ba/PAYCYCLE_YCPT.md §6).
// Ví dụ chủ sản phẩm: lương 45tr ngày 5; cố định: tiền nhà 7tr ngày 10, học phí kỳ 18tr ngày 15 (tháng 1, 7), sinh hoạt phí 5tr ngày 6,
// bảo hiểm 3tr ngày 20; để dành 5tr/tháng. Chạy: node tests/paycycle.test.mjs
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
const P = await import('../js/data/presets.js');
const { parseEntry } = await import('../js/parser.js');

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log(`  ✓ ${name}`); } catch (e) { fail++; console.log(`✗ ${name}\n   ${String(e.stack || e.message).split('\n').slice(0, 5).join('\n   ')}`); }
}
const near = (a, b, tol = 1000, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} ≉ ${b} (±${tol})`);
const at = (d, m, y = 2027) => new Date(y, m - 1, d, 9);
const HB = readFileSync(new URL('./fixtures/state-home-budget.json', import.meta.url), 'utf8');

/** Nhà chị Li: lương 45tr ngày 5, 4 khoản cố định, để dành 5tr, bắt đầu dùng 27/12/2026. */
function family({ payday = true } = {}) {
  store.resetAll();
  store.saveSettings({ name: 'Li', savingPlan: { mode: 'amount', amount: 5e6 } });
  store.saveIncome({ incomeKind: 'luong', name: 'Lương của tôi', amount: 45e6, freq: 'month', day: 5, memberId: 'me', startDate: '2026-12-01' });
  store.saveRecurring({ name: 'Tiền nhà', amount: 7e6, day: 10, freq: 'month', categoryId: 'nha-cua', startDate: '2026-12-01' });
  store.saveRecurring({ name: 'Học phí Uyên', amount: 18e6, day: 15, freq: 'month', interval: 6, month: 1, categoryId: 'con-cai', startDate: '2026-12-01' });
  store.saveRecurring({ name: 'Sinh hoạt phí – Cho con học xa', amount: 5e6, day: 6, freq: 'month', categoryId: 'sinh-hoat-phi', templateId: 'sinh-hoat-phi', livingMode: 'transfer', startDate: '2026-12-01' });
  store.saveRecurring({ name: 'Bảo hiểm', amount: 3e6, day: 20, freq: 'month', categoryId: 'bao-hiem', startDate: '2026-12-01' });
  store.saveSettings({ onboarded: true, budgetStart: '2026-12-27' });
  // 2.10.1: không cần bật — có lương ngày 5 thì kỳ tự theo ngày lương ('auto'); payday:false = chọn tay lịch dương
  if (!payday) store.setPayCycle('calendar');
}

console.log('Sinh hoạt phí (AC-P1, P2)');
check('AC-P1: hạng mục Sinh hoạt phí + parser', () => {
  family();
  const c = store.category('sinh-hoat-phi');
  assert.ok(c && c.kind === 'chi' && c.name === 'Sinh hoạt phí');
  for (const [t, amt] of [['gửi tiền sinh hoạt cho con 3tr', 3e6], ['sinh hoạt phí tháng 1 5tr', 5e6], ['chu cấp 2tr', 2e6]]) {
    const r = parseEntry(t, { now: at(2, 1) });
    assert.equal(r.categoryId, 'sinh-hoat-phi', t); assert.equal(r.amount, amt, t);
  }
});
check('AC-P2: COMMON_FIXED có Sinh hoạt phí (multi, ngày 6, người nhận) trong 8 gợi ý đầu; công thức mẫu xếp vào hũ thiết yếu', () => {
  const i = P.COMMON_FIXED.findIndex((x) => x.id === 'sinh-hoat-phi');
  assert.ok(i >= 0 && i < 8);
  const x = P.COMMON_FIXED[i];
  assert.equal(x.multi, true); assert.equal(x.defaultDay, 6); assert.equal(x.categoryId, 'sinh-hoat-phi'); assert.deepEqual(x.recipients, ['Cho gia đình', 'Cho con học xa', 'Gửi bố mẹ']);
  assert.ok(P.PRESET_FORMULAS.every((f) => f.buckets.some((b) => b.categoryIds.includes('sinh-hoat-phi'))));
});
check('AC-P2: sinh hoạt phí "chuyển cho người khác" là cố định; "ngân sách nhà mình" là hạn mức ăn uống, không trừ thêm', () => {
  family();
  const p = store.budgetPlan('2027-01', { now: at(10, 1) });
  assert.ok(p.fixed.items.some((i) => i.name.startsWith('Sinh hoạt phí') && i.amount === 5e6));
  // phương án 2: không có khoản cố định, chỉ có hạn mức theo khoản → cố định giảm đúng 5tr, F tăng 5tr, dòng Ăn uống & đi chợ = 5tr
  const shp = store.recurrings().find((r) => r.templateId === 'sinh-hoat-phi');
  store.deleteRecurring(shp.id);
  store.saveBudget({ scope: 'category', refId: 'an-uong', categoryIds: ['an-uong', 'di-cho'], name: 'Sinh hoạt (ăn uống, đi chợ)', amount: 5e6, period: 'month' });
  const q = store.budgetPlan('2027-01', { now: at(10, 1) });
  assert.equal(q.fixed.total, p.fixed.total - 5e6); assert.equal(q.flexMonth, p.flexMonth + 5e6);
  const row = store.categoryPlan('2027-01', { now: at(10, 1) }).find((r) => r.categoryId === 'an-uong');
  assert.equal(row.budget, 5e6); assert.equal(row.source, 'user');
});

console.log('Chu kỳ lương (AC-P3 → P6)');
check('AC-P3: kỳ lương 5/1–4/2 (31 ngày); 3/1 thuộc kỳ 5/12–4/1; lịch dương khi tắt', () => {
  family();
  assert.equal(store.payCycleDay(), 5);
  const k = store.budgetPeriod('2027-01');
  assert.equal(k.from, '2027-01-05'); assert.equal(k.to, '2027-02-04'); assert.equal(k.days, 31); assert.equal(k.label, 'Tháng chi tiêu 5/1–4/2');
  assert.equal(store.periodKeyOf('2027-01-03'), '2026-12'); assert.equal(store.periodKeyOf('2027-01-05'), '2027-01'); assert.equal(store.periodKeyOf('2027-02-04'), '2027-01');
  assert.equal(store.budgetPeriod('2027-02').days, 28);
  store.setPayCycle('calendar');
  assert.equal(store.payCycleDay(), 0);
  const c = store.budgetPeriod('2027-01'); assert.equal(c.from, '2027-01-01'); assert.equal(c.to, '2027-01-31'); assert.equal(c.label, 'Tháng 1/2027');
});
check('AC-P4: cố định kỳ 5/1–4/2 = SHP 5tr + nhà 7tr + bảo hiểm 3tr + trích quỹ học phí 3tr = 18tr; F = 45 − 18 − 5 = 22tr; d = F ÷ 31', () => {
  family();
  const p = store.budgetPlan('2027-01', { now: at(10, 1) });
  assert.equal(p.from, '2027-01-05'); assert.equal(p.to, '2027-02-04'); assert.equal(p.days, 31); assert.equal(p.label, 'Tháng chi tiêu 5/1–4/2');
  assert.equal(p.incomeBase, 45e6); assert.equal(p.fixed.monthly, 15e6); assert.equal(p.fixed.fund, 3e6); assert.equal(p.fixed.total, 18e6);
  assert.equal(p.saving.total, 5e6); assert.equal(p.flexMonth, 22e6); assert.equal(p.dailyNorm, Math.round(22e6 / 31));
  assert.equal(p.start, '2027-01-05'); assert.equal(p.daysLeft, 26);
});
check('AC-P5: dailyGuide, weekPlan (vắt 2 kỳ), categoryPlan, homeSummary dùng cùng kỳ', () => {
  family();
  const g = store.dailyGuide(at(10, 1));
  assert.equal(g.cap, Math.round(22e6 / 26 / 1000) * 1000); // 846.000 < trần 1,5 × 709.677
  const w = store.weekPlan(at(2, 2));
  assert.equal(w.from, '2027-02-01'); assert.equal(w.to, '2027-02-07');
  near(w.budget, 4 * (22e6 / 31) + 3 * (22e6 / 28), 2);
  const rows = store.categoryPlan(undefined, { now: at(10, 1) });
  near(rows.reduce((s, r) => s + r.budget, 0), 22e6, 5);
  const h = store.homeSummary(at(10, 1));
  assert.equal(h.plan.ym, '2027-01'); assert.equal(h.month.label, 'Tháng chi tiêu 5/1–4/2'); assert.equal(h.month.budget, 22e6); assert.equal(h.month.fromStart, false);
  // ngày 3/1 (trước ngày lương) vẫn thuộc kỳ tháng 12 (bắt đầu 27/12)
  const h2 = store.homeSummary(at(3, 1));
  assert.equal(h2.plan.ym, '2026-12'); assert.equal(h2.plan.start, '2026-12-27'); assert.equal(h2.plan.to, '2027-01-04');
  // chi tiêu ngày 4/1 tính vào kỳ tháng 12, ngày 5/1 vào kỳ tháng 1
  store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 300000, date: '2027-01-04', note: 'Ăn' }, { learn: false });
  store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 200000, date: '2027-01-05', note: 'Ăn' }, { learn: false });
  assert.equal(store.homeSummary(at(4, 1)).month.spent, 300000);
  assert.equal(store.homeSummary(at(6, 1)).month.spent, 200000);
  assert.equal(store.spendPlan(undefined, at(6, 1)).spent, 200000);
});
check('AC-P6 (2.10.1, thay kỳ vọng cũ "fixture cũ → lịch dương, mời bật"): fixture đã chọn tay lịch dương thì giữ; không còn lời mời', () => {
  store.importJSON(HB); // fixture có meta.payCycleChosen = true, payCycle 'calendar'
  assert.equal(store.settings().payCycle, 'calendar'); assert.equal(store.payCycleDay(), 0);
  assert.equal(store.budgetPlan('2026-12', { now: at(20, 12, 2026) }).days, 31);
  assert.equal(store.payCycleSuggest(), null);
  // người mới: 'auto', chưa có lương → mùng 1
  store.resetAll(); assert.equal(store.settings().payCycle, 'auto'); assert.equal(store.payCycleDay(), 0);
  assert.equal(store.payCycleMode().mode, 'auto'); assert.equal(store.payCycleMode().effective, 'calendar');
});

console.log('Migrate paycycle-2: tháng chi tiêu bắt đầu từ ngày nhận lương (PAYCYCLE_YCPT §3.1)');
/** Sổ cũ đã chạy paycycle-1 (lịch dương, chưa chọn tay), có/không lương ngày 5. */
function oldBook({ salary = true, chosen = null, kind = 'luong' } = {}) {
  const s = JSON.parse(HB);
  s.settings.payCycle = chosen || 'calendar';
  s.meta = { ...s.meta, migrations: ['income-schedule-1', 'income-v2-cb', 'home-budget-1', 'paycycle-1', 'envelopes-1'] };
  if (chosen) s.meta.payCycleChosen = true; else delete s.meta.payCycleChosen;
  s.profile.incomes = (s.profile.incomes || []).filter((x) => !['luong', 'luong-huu'].includes(x.incomeKind));
  if (salary) s.profile.incomes.push({ id: 'i-luong', name: 'Lương', incomeKind: kind, amount: 45e6, freq: 'month', interval: 1, day: 5, memberId: 'me', startDate: '2026-01-01', certainty: 'chac-chan', variable: false, accountId: 'ngan-hang' });
  store.importJSON(JSON.stringify(s));
}
check('sổ cũ có lương ngày 5, chưa chọn tay → tự theo ngày lương; 27/12 thuộc kỳ 5/12–4/1', () => {
  oldBook();
  assert.ok(store.meta().migrations.includes('paycycle-2'));
  assert.equal(store.settings().payCycle, 'auto'); assert.equal(store.meta().payCycleChosen, false);
  assert.equal(store.payCycleDay(), 5);
  const k = store.currentPeriod(at(27, 12, 2026));
  assert.equal(k.from, '2026-12-05'); assert.equal(k.to, '2027-01-04'); assert.equal(k.label, 'Tháng chi tiêu 5/12–4/1');
  assert.equal(store.homeSummary(at(27, 12, 2026)).plan.label, 'Tháng chi tiêu 5/12–4/1');
});
check('lương hưu nhận hằng tháng ngày cố định cũng tính là lương', () => {
  oldBook({ kind: 'luong-huu' });
  const m = store.payCycleMode(); assert.equal(m.mode, 'auto'); assert.equal(m.effective, 'payday'); assert.equal(m.day, 5);
});
check('sổ cũ không có lương (chỉ thu nhập chung) → từ mùng 1', () => {
  oldBook({ salary: false });
  store.saveIncome({ incomeKind: 'lam-them', name: 'Bán hàng online', amount: 15e6, freq: 'month', day: 12, memberId: 'me', startDate: '2026-01-01' });
  assert.equal(store.settings().payCycle, 'auto'); assert.equal(store.payCycleDay(), 0);
  assert.equal(store.currentPeriod(at(27, 12, 2026)).label, 'Tháng 12/2026');
});
check('đã chọn tay lịch dương → giữ, dù có lương ngày 5; chọn tay theo lương cũng giữ', () => {
  oldBook({ chosen: 'calendar' });
  assert.equal(store.settings().payCycle, 'calendar'); assert.equal(store.meta().payCycleChosen, true); assert.equal(store.payCycleDay(), 0);
  oldBook({ chosen: 'payday', salary: true });
  assert.equal(store.settings().payCycle, 'payday'); assert.equal(store.payCycleDay(), 5);
});
check('migrate chỉ chạy 1 lần: sau đó chọn tay lịch dương, xuất/nhập lại vẫn lịch dương', () => {
  oldBook();
  store.setPayCycle('calendar');
  store.importJSON(store.exportJSON());
  assert.equal(store.payCycleDay(), 0); assert.equal(store.payCycleMode().chosen, true);
  store.setPayCycle('auto');
  assert.equal(store.payCycleMode().chosen, false); assert.equal(store.payCycleDay(), 5);
});
check('chưa chọn tay: thêm / sửa ngày / xoá lương → kỳ tự đổi theo', () => {
  store.resetAll();
  assert.equal(store.payCycleDay(), 0);
  const inc = store.saveIncome({ incomeKind: 'luong', name: 'Lương', amount: 30e6, freq: 'month', day: 5, memberId: 'me', startDate: '2026-12-01' });
  assert.equal(store.payCycleDay(), 5); assert.equal(store.currentPeriod(at(27, 12, 2026)).label, 'Tháng chi tiêu 5/12–4/1');
  store.saveIncome({ ...inc, day: 10 });
  assert.equal(store.payCycleDay(), 10); assert.equal(store.currentPeriod(at(27, 12, 2026)).label, 'Tháng chi tiêu 10/12–9/1');
  store.saveIncome({ ...store.profile().incomes.find((x) => x.id === inc.id), day: 1 });
  assert.equal(store.payCycleDay(), 0); // lương mùng 1 = lịch dương
  store.deleteIncome(inc.id);
  assert.equal(store.payCycleDay(), 0); assert.equal(store.currentPeriod(at(27, 12, 2026)).label, 'Tháng 12/2026');
});
check('đã chọn tay lịch dương: thêm lương không làm đổi kỳ; saveSettings({ payCycle }) cũng là chọn tay', () => {
  store.resetAll();
  store.setPayCycle('calendar');
  store.saveIncome({ incomeKind: 'luong', name: 'Lương', amount: 30e6, freq: 'month', day: 5, memberId: 'me', startDate: '2026-12-01' });
  assert.equal(store.payCycleDay(), 0);
  store.saveSettings({ payCycle: 'auto' }); assert.equal(store.payCycleDay(), 5); assert.equal(store.meta().payCycleChosen, false);
  store.saveSettings({ payCycle: 'calendar' }); assert.equal(store.meta().payCycleChosen, true); assert.equal(store.payCycleDay(), 0);
});

console.log('Lịch chi trả tới kỳ lương sau (AC-P7, P8)');
check('AC-P7: 1/1 chưa có số dư → cửa sổ 1/1→5/1, mốc lương 5/1 (không cộng lại), gợi ý để riêng 33tr cho 4 khoản kỳ 5/1–4/2', () => {
  family();
  const tl = store.payTimeline({ now: at(1, 1) });
  assert.equal(tl.basis, 'period'); assert.equal(tl.to, '2027-01-05');
  assert.ok(tl.nextPay && tl.nextPay.date === '2027-01-05' && tl.nextPay.amount === 45e6);
  const pay = tl.items.find((i) => i.kind === 'in');
  assert.ok(pay && pay.date === '2027-01-05' && pay.counted === false && pay.main === true);
  assert.ok(tl.items.every((i) => i.date >= '2027-01-01' && i.date <= '2027-01-05'));
  assert.equal(tl.firstShort, null);
  assert.equal(tl.reserve.date, '2027-01-05'); assert.equal(tl.reserve.count, 4); assert.equal(tl.reserve.amount, 5e6 + 7e6 + 18e6 + 3e6);
  assert.deepEqual(tl.reserve.items.map((x) => x.date), ['2027-01-06', '2027-01-10', '2027-01-15', '2027-01-20']);
});
check('AC-P7: ngày 6/1 → mốc SHP hôm nay (nhắc), nhà 10/1, học phí 15/1, bảo hiểm 20/1, lương 5/2; số dư theo tiền của kỳ không âm', () => {
  family();
  const tl = store.payTimeline({ now: at(6, 1) });
  assert.equal(tl.to, '2027-02-05');
  const outs = tl.items.filter((i) => i.kind === 'out').map((i) => [i.date, i.amount]);
  assert.deepEqual(outs, [['2027-01-06', 5e6], ['2027-01-10', 7e6], ['2027-01-15', 18e6], ['2027-01-20', 3e6]]);
  assert.equal(tl.items[0].remind, true);
  assert.ok(tl.items.every((i) => i.balance >= 0)); assert.equal(tl.firstShort, null);
});
check('AC-P8: có số dư ví 10tr ngày 6/1 → số dư giảm dần, mốc thiếu đầu tiên là tiền nhà 10/1', () => {
  family();
  store.saveAccount({ id: 'ngan-hang', openingBalance: 10e6, openingDate: '2026-12-01' });
  const tl = store.payTimeline({ now: at(6, 1) });
  assert.equal(tl.basis, 'wallets'); assert.equal(tl.startBalance, 10e6);
  assert.equal(tl.items[0].balance, 5e6);
  assert.equal(tl.firstShort.name, 'Tiền nhà'); assert.ok(tl.firstShort.balance < 0);
  const pay = tl.items.find((i) => i.kind === 'in' && i.date === '2027-02-05');
  assert.ok(pay && pay.counted === true);
});

console.log('Giai đoạn học thói quen (AC-P9, P10)');
check('AC-P9: theo dõi từ 1/1/2027 → ngày 15/1 đang học (15/63); đủ 2 kỳ trọn (5/3) → ready, categoryPlan mới dùng thói quen', () => {
  family();
  store.saveSettings({ trackFrom: '2027-01-01' });
  for (let d = 1; d <= 60; d++) {
    const dt = new Date(2027, 0, d); const ds = store.todayStr(dt);
    store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 250000, date: ds, note: 'Ăn' }, { learn: false });
    if (d % 3 === 0) store.addTransaction({ type: 'chi', categoryId: 'mua-sam', amount: 300000, date: ds, note: 'Mua' }, { learn: false });
  }
  const a = store.habitStatus(at(15, 1));
  assert.equal(a.start, '2027-01-01'); assert.equal(a.learning, true); assert.equal(a.ready, false); assert.equal(a.day, 15); assert.equal(a.total, 63);
  assert.ok(store.categoryPlan(undefined, { now: at(20, 2) }).every((r) => r.source !== 'history'));
  assert.equal(store.habitProposal(undefined, { now: at(20, 2) }).ready, false);
  const b = store.habitStatus(at(10, 3));
  assert.equal(b.ready, true); assert.equal(b.fullPeriods, 2); assert.equal(b.learning, false);
  const rows = store.categoryPlan(undefined, { now: at(10, 3) });
  assert.equal(rows.find((r) => r.categoryId === 'an-uong').source, 'history');
  const pr = store.habitProposal(undefined, { now: at(10, 3) });
  assert.ok(pr.rows.length >= 2 && pr.rows.find((r) => r.categoryId === 'an-uong').proposed > 0);
  const saved = store.applyHabitProposal(undefined, { now: at(10, 3) });
  assert.equal(saved.length, pr.rows.length); assert.ok(saved.every((b) => b.auto && b.basis === 'habit'));
  assert.equal(store.meta().habitProposalSeen, true);
});
check('AC-P10: dữ liệu chạy thử trước 1/1/2027 không vào thói quen; bật lại được; xoá đúng số khoản', () => {
  family();
  store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 100000, date: '2026-12-28', note: 'Thử' }, { learn: false });
  store.addTransaction({ type: 'chi', categoryId: 'di-lai', amount: 50000, date: '2026-12-30', note: 'Thử' }, { learn: false });
  store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 80000, date: '2027-01-02', note: 'Thật' }, { learn: false });
  store.saveSettings({ trackFrom: '2027-01-01' });
  assert.equal(store.trialTransactions().length, 2); assert.equal(store.habitSince(), '2027-01-01');
  assert.equal(store.habitStatus(at(3, 1)).start, '2027-01-01'); assert.equal(store.habitStatus(at(3, 1)).trialCount, 2);
  store.saveSettings({ includeTrial: true });
  assert.equal(store.habitSince(), null); assert.equal(store.habitStatus(at(3, 1)).start, '2026-12-28');
  store.saveSettings({ includeTrial: false });
  assert.equal(store.deleteTrialData(), 2);
  assert.equal(store.transactions().length, 1); assert.equal(store.trialTransactions().length, 0);
});

check('góp dần khi nhận lương = phần trích của MỘT tháng: khoản năm 24tr (tháng 7) góp 2tr; khoản tới hạn trong tháng không góp thêm; khoản chưa bắt đầu (2028) không góp', () => {
  family();
  store.saveRecurring({ name: 'Bảo hiểm xe', amount: 24e6, day: 20, freq: 'year', month: 7, categoryId: 'bao-hiem', startDate: '2026-12-01' });
  store.saveRecurring({ name: 'Quỹ du học', amount: 300e6, day: 1, freq: 'year', month: 8, categoryId: 'con-cai', startDate: '2028-08-01' });
  const tl = store.payTimeline({ now: at(1, 1) });
  // Học phí Uyên (6 tháng/lần, tới hạn 15/1) đã nằm đủ trong amount; chỉ Bảo hiểm xe góp 24tr ÷ 12
  assert.equal(tl.reserve.fund, 2e6);
  assert.equal(tl.reserve.amount, 5e6 + 7e6 + 18e6 + 3e6);
  // khớp phần góp dần của sheet Cách tính cho các khoản không tới hạn trong tháng
  const p = store.budgetPlan(store.periodKeyOf('2027-01-05'), { now: at(6, 1) });
  const fundItems = p.fixed.items.filter((x) => x.kind === 'fund' && !x.dues.length);
  assert.equal(fundItems.reduce((s, x) => s + x.amount, 0), tl.reserve.fund);
});

console.log(`\npaycycle: ${pass} đạt, ${fail} lỗi`);
if (fail) process.exit(1);
