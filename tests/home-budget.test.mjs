// Test màn hình chính "mở là thấy" (docs/ba/HOME_DASHBOARD_YCPT.md §6): ngân sách linh hoạt tháng, định mức ngày có trần 1,5×,
// tuần, theo khoản, gợi ý tiết kiệm, khởi tạo giữa tháng, migrate home-budget-1. Chạy: node tests/home-budget.test.mjs
// Fixture "nhà 2 người": tests/fixtures/state-home-budget.json (nền 45tr, cố định 12tr, Quỹ dự phòng 9tr/tháng, 50/30/20, budgetStart 1/11/2026).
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
const P = await import('../js/data/presets.js');
const { flexMonthly } = await import('../js/views/onboarding.js');

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log(`  ✓ ${name}`); } catch (e) { fail++; console.log(`✗ ${name}\n   ${String(e.stack || e.message).split('\n').slice(0, 5).join('\n   ')}`); }
}
const HB = readFileSync(new URL('./fixtures/state-home-budget.json', import.meta.url), 'utf8');
const V2 = readFileSync(new URL('./fixtures/state-income-v2.json', import.meta.url), 'utf8');
const near = (a, b, tol = 1000, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} ≉ ${b} (±${tol})`);
const day = (d, m = 12, y = 2026) => new Date(y, m - 1, d, 9);
const ds = (d, m = 12) => `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const fresh = () => { store.importJSON(HB); };
// Chi linh hoạt chia theo tỷ lệ mẫu "Cân bằng" (FLEX_ENVELOPES_YCPT §5.1: mọi khoản cùng % đã dùng → không khoản nào ≥ 85%; 3% vào "Khác")
const SPLIT = [['an-uong', 0.17], ['cafe', 0.04], ['di-cho', 0.22], ['do-dung', 0.05], ['di-lai', 0.09], ['con-cai', 0.09], ['giai-tri', 0.07], ['mua-sam', 0.08],
  ['linh-tinh', 0.03], ['lam-dep', 0.03], ['suc-khoe', 0.04], ['hieu-hi', 0.06], ['khac-chi', 0.03]];
const spend = (total, from, to) => {
  const days = to - from + 1;
  for (const [cat, w] of SPLIT) {
    const per = Math.round((total * w) / days);
    let left = Math.round(total * w);
    for (let d = from; d <= to; d++) { const a = d === to ? left : per; left -= a; store.addTransaction({ type: 'chi', categoryId: cat, amount: a, date: ds(d), note: 'Chi ' + cat }, { learn: false }); }
  }
};

console.log('Kế hoạch tháng (AC-H1, H17)');
check('AC-H1: fixture → F 24tr, cố định 12tr, để dành 9tr (goals), d ≈ 774.194; bỏ mục tiêu → hũ 20% × 45tr = 9tr (formula), F vẫn 24tr', () => {
  fresh();
  const p = store.budgetPlan('2026-12', { now: day(20) });
  assert.equal(p.flexMonth, 24e6); assert.equal(p.fixed.total, 12e6); assert.equal(p.fixed.items.length, 3);
  assert.equal(p.saving.total, 9e6); assert.equal(p.saving.source, 'goals'); assert.equal(p.incomeBase, 45e6);
  assert.equal(p.dailyNorm, 774194); assert.equal(Math.round(p.dailyNorm / 1000) * 1000, 774000);
  assert.equal(p.status, 'ok'); assert.equal(p.days, 31); assert.equal(p.start, '2026-12-01'); assert.equal(p.daysLeft, 12);
  store.deleteGoal('g-dp');
  const q = store.budgetPlan('2026-12', { now: day(20) });
  assert.equal(q.saving.source, 'formula'); assert.equal(q.saving.total, 9e6); assert.equal(q.flexMonth, 24e6);
});
check('AC-H17: màn "Xong" (onboarding.flexMonthly) và kế hoạch tháng dùng chung flexOf', () => {
  fresh();
  const p = store.budgetPlan('2026-12', { now: day(20) });
  assert.equal(P.flexOf({ income: p.incomeBase, fixed: p.fixed.total, saving: p.saving.total }), p.flexMonth);
  assert.equal(flexMonthly({ income: 45e6, fixedMonthly: 12e6, goalMonthly: 9e6 }), p.flexMonth);
  assert.equal(flexMonthly({ income: 0 }), null); assert.equal(P.flexOf({ income: 10e6, fixed: 12e6 }), 0);
});

console.log('Mức hôm nay (AC-H2, H3, H4, H8, H11)');
check('AC-H2: 20/12, đã tiêu 1–19 = 12tr → mức hôm nay 1.000.000 (dưới trần), giữ được ≈ 2.709.677, "≤ 700k/ngày thì để dành thêm ~3,6tr"', () => {
  fresh(); spend(12e6, 1, 19);
  assert.equal(store.flexSpent({ from: ds(1), to: ds(19) }), 12e6);
  const g = store.dailyGuide(day(20));
  assert.equal(g.cap, 1e6); assert.equal(g.capped, false); assert.equal(g.leftToday, 1e6); assert.equal(g.remainingStart, 12e6); assert.equal(g.daysLeft, 12);
  near(g.surplus, 2709677, 1); assert.deepEqual(g.projected, { x: 700000, extra: 3.6e6 }); assert.equal(g.level, 'ok');
  const h = store.homeSummary(day(20));
  assert.equal(h.today.cap, 1e6);
  assert.equal(h.tip.text, 'Mỗi ngày chi không quá 700 nghìn thì tới 31/12 nhà mình để dành thêm được khoảng 3,6 triệu.');
});
check('AC-H3: như H2, ghi thêm "ăn trưa 200k" hôm nay → mức hôm nay vẫn 1.000.000, còn 800.000', () => {
  fresh(); spend(12e6, 1, 19);
  store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 200000, date: ds(20), note: 'ăn trưa' });
  const g = store.dailyGuide(day(20));
  assert.equal(g.cap, 1e6); assert.equal(g.spentToday, 200000); assert.equal(g.leftToday, 800000);
});
check('AC-H4: 27/12, đã tiêu 1–26 = 15tr → trần 1.161.000 (capped), gợi ý "dư ~3,2tr"', () => {
  fresh(); spend(15e6, 1, 26);
  const g = store.dailyGuide(day(27));
  assert.equal(g.cap, 1161000); assert.equal(g.capped, true); near(g.capSurplus, 3193548, 1000);
  const tip = store.homeSummary(day(27)).tip;
  assert.equal(tip.key, 'home-tip:capped:2026-12'); assert.match(tip.text, /dư khoảng 3,2 triệu/); assert.equal(tip.action.kind, 'save-surplus');
});
check('AC-H8: 27/12, đã tiêu 1–26 = 25tr → cap 0, vượt tháng 1tr, để dành không tự đổi, gợi ý vượt tháng', () => {
  fresh(); spend(25e6, 1, 26);
  const g = store.dailyGuide(day(27));
  assert.equal(g.cap, 0); assert.equal(g.monthOver, 1e6); assert.equal(g.level, 'over');
  const h = store.homeSummary(day(27));
  assert.equal(h.plan.saving.total, 9e6); assert.equal(h.tip.key, 'home-tip:month-over:2026-12'); assert.match(h.tip.text, /chi quá kế hoạch 1 triệu/);
  assert.equal(store.spendPlan('2026-12', day(27)).over, true);
});
check('Tình huống C: 27/12 đã tiêu 22tr → ~400k/ngày, mức thấp (< 60% d) → level tight', () => {
  fresh(); spend(22e6, 1, 26);
  const g = store.dailyGuide(day(27));
  assert.equal(g.cap, 400000); assert.equal(g.level, 'tight');
});
check('AC-H11: thưởng 25tr ngày 20/12 chưa chia → F 24tr; chia "Để tiêu" 5tr → F 29tr, d không đổi, cap vẫn ≤ trần; ô tháng có boost 5tr', () => {
  fresh(); spend(12e6, 1, 19);
  const t = store.addTransaction({ type: 'thu', categoryId: 'luong', amount: 25e6, note: 'thưởng cuối năm', incomeKindHint: 'thuong-tet', date: ds(20), accountId: 'ngan-hang' });
  assert.equal(store.budgetPlan('2026-12', { now: day(20) }).flexMonth, 24e6);
  store.allocateWindfall(t.id, [{ to: 'spend', amount: 5e6 }, { to: 'account', amount: 20e6 }]);
  const p = store.budgetPlan('2026-12', { now: day(20) });
  assert.equal(p.flexMonth, 29e6); assert.equal(p.dailyNorm, 774194); assert.equal(p.boost, 5e6);
  const g = store.dailyGuide(day(20));
  assert.ok(g.cap <= 1161000); assert.equal(g.cap, 1161000); // (12tr + 5tr) / 12 = 1,42tr → chặn trần
  assert.equal(store.homeSummary(day(20)).month.boost, 5e6);
});
check('trần đổi được: dailyCapMult 2 → trần 2 × d', () => {
  fresh(); spend(15e6, 1, 26);
  store.saveSettings({ dailyCapMult: 2 });
  assert.equal(store.dailyGuide(day(27)).cap, 1548000);
});

console.log('Người mới giữa tháng, kịch bản chị Li (AC-H5, H6)');
const newcomer = ({ incomes = [['luong', 25e6, 5, 'me'], ['luong', 20e6, 10, 'me']], fixed = [['Tiền nhà', 7e6, 5, 'nha-cua'], ['Học phí', 3.5e6, 10, 'con-cai'], ['Điện nước', 1.5e6, 20, 'hoa-don']], goal = 9e6, formula = 'preset-50-30-20' } = {}) => {
  store.resetAll();
  store.saveSettings({ name: 'Li', activeFormulaId: formula });
  incomes.forEach(([k, a, d, m]) => store.saveIncome({ incomeKind: k, amount: a, day: d, memberId: m, startDate: '2026-12-27' }));
  fixed.forEach(([n, a, d, c]) => store.saveRecurring({ name: n, amount: a, day: d, categoryId: c, freq: 'month', startDate: '2026-12-27' }));
  if (goal) store.saveGoal({ type: 'quy-du-phong', title: 'Quỹ dự phòng', monthlyNeed: goal, targetAmount: goal * 12 });
  store.saveSettings({ onboarded: true, budgetStart: '2026-12-27' });
  // 2.10.1 (paycycle-2): có lương ngày 5 thì mặc định kỳ theo ngày lương; các AC-H5/H6 viết cho tháng dương lịch → chọn tay 'calendar'
  store.setPayCycle('calendar');
};
check('AC-H5: khởi tạo 27/12 (2 lương, 3 cố định, mục tiêu 9tr) → kỳ đầu 3.871.000, hôm nay 774.000, tuần 774.000; không có 19,2tr/7,2tr', () => {
  newcomer();
  const h = store.homeSummary(day(27));
  assert.equal(h.status, 'ok'); assert.equal(h.plan.flexMonth, 24e6); assert.equal(h.plan.fixed.total, 12e6); // cố định ngày 5, 10, 20 vẫn tính đủ (N4)
  near(h.plan.flexPeriod, 3871000); assert.equal(h.plan.start, '2026-12-27'); assert.equal(h.plan.daysLeft, 5);
  assert.equal(h.today.cap, 774000); near(h.week.budget, 774000); assert.equal(h.week.from, '2026-12-21'); assert.equal(h.week.to, '2026-12-27');
  near(h.month.budget, 3871000); assert.equal(h.month.spent, 0); assert.equal(h.month.fromStart, true);
  assert.ok(h.categories.length >= 3 && h.categories.every((r) => r.source === 'template'));
  const json = JSON.stringify(h);
  assert.ok(!json.includes('19200000') && !json.includes('7200000'));
  const sp = store.spendPlan('2026-12', day(27));
  assert.equal(sp.perDay, 774000); near(sp.limit, 3871000); assert.equal(sp.source, 'flex');
  // fixed đến hạn trước ngày bắt đầu coi như đã trả ngoài app
  assert.ok(h.plan.fixed.items.every((i) => i.paid)); assert.equal(sp.unpaid, 0);
});
check('khởi tạo xong (saveSettings onboarded) → budgetStart = hôm nay, ghi meta.onboardedAt', () => {
  store.resetAll();
  assert.equal(store.settings().budgetStart, null);
  store.saveSettings({ onboarded: true });
  assert.equal(store.settings().budgetStart, store.todayStr()); assert.ok(store.meta().onboardedAt);
});
check('AC-H6: chị Li (nền 120tr, 6 hũ, 2 cố định 12tr, mới 27/12) → d = (120 − 12 − 24)tr ÷ 31 ≈ 2.710.000, hero < 19tr; chưa khai cố định → d ≈ 3.097.000', () => {
  newcomer({ incomes: [['luong', 70e6, 5, 'me'], ['luong', 50e6, 10, 'me']], fixed: [['Tiền nhà', 8e6, 5, 'nha-cua'], ['Học phí', 4e6, 10, 'con-cai']], goal: 0, formula: 'preset-6-hu' });
  const h = store.homeSummary(day(27));
  assert.equal(h.plan.saving.source, 'formula'); assert.equal(h.plan.saving.total, 24e6);
  near(h.plan.dailyNorm, 2710000); assert.ok(h.today.cap <= 1.5 * h.plan.dailyNorm); assert.ok(h.today.cap < 19e6);
  assert.equal(h.today.cap, 2710000);
  newcomer({ incomes: [['luong', 70e6, 5, 'me'], ['luong', 50e6, 10, 'me']], fixed: [], goal: 0, formula: 'preset-6-hu' });
  const f = store.budgetPlan('2026-12', { now: day(27) });
  assert.equal(f.flexMonth, 96e6); near(f.dailyNorm, 3097000); near(f.flexPeriod, 15.5e6, 50000);
});

console.log('Chưa có thu nhập, thiếu, hạn mức tổng (AC-H7, §3.5)');
check('AC-H7: chưa có thu nhập, có 2 khoản chi → no-income, không có số "nên tiêu"; nhập linh hoạt 20tr → manual, d ≈ 645.161', () => {
  store.resetAll(); store.saveSettings({ budgetStart: '2026-12-01' });
  store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 50000, date: ds(26), note: 'Phở' });
  store.addTransaction({ type: 'chi', categoryId: 'di-lai', amount: 30000, date: ds(27), note: 'Grab' });
  const h = store.homeSummary(day(27));
  assert.equal(h.status, 'no-income'); assert.equal(h.today.level, 'none'); assert.equal(h.today.cap, 0); assert.equal(h.today.spentToday, 30000);
  assert.equal(h.month.budget, 0); assert.equal(h.month.spent, 80000); assert.deepEqual(h.categories, []);
  assert.equal(h.tip.key, 'home-tip:no-income'); assert.match(h.tip.text, /Nhập thu nhập hằng tháng/);
  store.saveBudget({ scope: 'total', kind: 'flex', amount: 20e6 });
  const p = store.budgetPlan('2026-12', { now: day(27) });
  assert.equal(p.status, 'manual'); near(p.dailyNorm, 645161, 1);
});
check('cố định + để dành > nền → status short, F 0, thiếu bao nhiêu', () => {
  fresh();
  store.saveRecurring({ name: 'Trả góp', amount: 30e6, categoryId: 'tra-no', freq: 'month', day: 25, startDate: '2026-01-25' });
  const p = store.budgetPlan('2026-12', { now: day(20) });
  assert.equal(p.status, 'short'); assert.equal(p.flexMonth, 0); assert.equal(p.shortBy, 6e6);
  assert.equal(store.homeSummary(day(20)).tip.key, 'home-tip:short:2026-12');
});
check('hạn mức tổng người dùng đặt → F = min(F, Cap − cố định)', () => {
  fresh(); store.saveBudget({ scope: 'total', amount: 30e6 });
  assert.equal(store.budgetPlan('2026-12', { now: day(20) }).flexMonth, 18e6);
});

console.log('Tuần, cố định trả chênh (AC-H9, H10)');
check('AC-H9: 3/12 (thứ Năm), tuần 30/11–6/12 → 800.000 + 6 × 774.194 ≈ 5.445.161; báo tiền nhà 7tr ngày 5/12; không trừ vào chi tuần', () => {
  fresh();
  const w = store.weekPlan(day(3));
  assert.equal(w.from, '2026-11-30'); assert.equal(w.to, '2026-12-06');
  near(w.budget, 5445161, 1);
  const nha = w.fixedDue.find((x) => x.id === 'r-nha');
  assert.ok(nha); assert.equal(nha.due, '2026-12-05'); assert.equal(nha.amount, 7e6); assert.equal(nha.paid, false);
  store.logRecurring('r-nha', { due: '2026-12-05', date: '2026-12-05' });
  store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 150000, date: '2026-12-02', note: 'Bún' });
  const w2 = store.weekPlan(day(3));
  assert.equal(w2.spent, 150000); assert.equal(w2.fixedDue.find((x) => x.id === 'r-nha').paid, true); assert.equal(w2.left, w2.budget - 150000);
});
check('AC-H10: trả điện nước 1,8tr (kế hoạch 1,5tr) → chi linh hoạt tháng +300.000; tiền nhà 7tr (recurringId) không vào', () => {
  fresh();
  const f0 = store.flexSpent({ from: ds(1), to: ds(31) });
  store.logRecurring('r-nha', { due: '2026-12-05', date: '2026-12-05' });
  assert.equal(store.flexSpent({ from: ds(1), to: ds(31) }), f0);
  store.logRecurring('r-dn', { due: '2026-12-20', date: '2026-12-20', amount: 1.8e6 });
  assert.equal(store.flexSpent({ from: ds(1), to: ds(31) }) - f0, 300000);
  assert.equal(store.budgetPlan('2026-12', { now: day(21) }).fixed.total, 12e6); // cố định vẫn theo kế hoạch
});
check('chi chia đều (spreadMonths) chỉ tính phần tháng; để dành không vào chi linh hoạt', () => {
  fresh();
  store.addTransaction({ type: 'chi', categoryId: 'mua-sam', amount: 6e6, date: ds(10), note: 'Tủ lạnh', spreadMonths: 6 });
  store.addTransaction({ type: 'de-danh', amount: 9e6, date: ds(10), note: 'Bỏ heo' });
  assert.equal(store.flexSpent({ from: ds(1), to: ds(31) }), 1e6);
  assert.equal(store.flexSpent({ from: '2027-01-01', to: '2027-01-31' }), 1e6);
  assert.equal(store.homeSummary(day(20)).saving.done, 9e6);
});

console.log('Theo khoản, chuyển hạn mức (AC-H12, §3.4, §3.5)');
// FLEX_ENVELOPES_YCPT: mẫu chi tiết "Cân bằng" thay mẫu gộp cũ (Ăn uống & đi chợ 40%) → Ăn ngoài 17% = 4,08tr, nhịp ngày
check('AC-H12: người mới → mẫu, Σ = F, Ăn ngoài 4,08tr (17%, nhịp ngày); hạn mức mua sắm 3tr → user, mẫu co lại, Σ vẫn 24tr; chi 3,1tr → vượt 100k, đứng đầu', () => {
  fresh();
  const c = store.categoryPlan('2026-12', { now: day(20) });
  assert.equal(c.reduce((s, r) => s + r.budget, 0), 24e6);
  const au = c.find((r) => r.categoryId === 'an-uong');
  assert.equal(au.budget, 4.08e6); assert.equal(au.name, 'Ăn uống'); // 2.10.1: trước là 'Ăn ngoài' assert.equal(au.source, 'template'); assert.deepEqual(au.categoryIds, ['an-uong']); assert.equal(au.cadence, 'day');
  assert.equal(c.find((r) => r.categoryId === 'di-cho').budget, 5.28e6); assert.equal(c.find((r) => r.categoryId === 'di-cho').cadence, 'week');
  assert.equal(c[c.length - 1].categoryId, 'khac');
  store.saveBudget({ scope: 'category', refId: 'mua-sam', amount: 3e6, period: 'month' });
  const c2 = store.categoryPlan('2026-12', { now: day(20) });
  const ms = c2.find((r) => r.categoryId === 'mua-sam');
  assert.equal(ms.source, 'user'); assert.equal(ms.budget, 3e6);
  near(c2.reduce((s, r) => s + r.budget, 0), 24e6, 5);
  assert.ok(c2.find((r) => r.categoryId === 'an-uong').budget < 4.08e6);
  store.addTransaction({ type: 'chi', categoryId: 'mua-sam', amount: 3.1e6, date: ds(15), note: 'Áo khoác' });
  const c3 = store.categoryPlan('2026-12', { now: day(20) });
  assert.equal(c3[0].categoryId, 'mua-sam'); assert.equal(c3[0].over, true); assert.equal(c3[0].left, -100000); assert.equal(Math.round(c3[0].pct * 100), 103);
  const h = store.homeSummary(day(20));
  assert.equal(h.categories.length, 5); assert.equal(h.categoriesTotal, c3.length);
  assert.equal(h.tip.key, 'home-tip:cat-over:2026-12:mua-sam'); assert.equal(h.tip.action.kind, 'move-budget'); assert.equal(h.tip.action.amount, 100000);
});
check('perDayLeft = còn lại ÷ ngày còn lại; ≥ 85% xếp trước; gợi ý khoản ≥ 85%', () => {
  fresh();
  store.addTransaction({ type: 'chi', categoryId: 'di-lai', amount: 1.89e6, date: ds(12), note: 'Xăng, sửa xe' }); // 1,89 / 2,16tr (9%) = 87,5%
  const c = store.categoryPlan('2026-12', { now: day(20) });
  const dl = c[0];
  assert.equal(dl.categoryId, 'di-lai'); assert.equal(dl.pct, 0.875); assert.equal(dl.perDayLeft, 22500); // 270k / 12 ngày
  assert.equal(store.homeSummary(day(20)).tip.key, 'home-tip:cat-hot:2026-12:di-lai');
});
check('moveBudget: lấy 220k từ Giải trí sang Mua sắm (budgetMoves[ym]); acceptCategoryPlan lưu gợi ý thành hạn mức auto, tổng không đổi', () => {
  fresh();
  store.moveBudget('2026-12', 'giai-tri', 'mua-sam', 220000);
  const c = store.categoryPlan('2026-12', { now: day(20) });
  assert.equal(c.find((r) => r.categoryId === 'mua-sam').budget, 1.92e6 + 220000);
  assert.equal(c.find((r) => r.categoryId === 'giai-tri').budget, 1.68e6 - 220000);
  assert.equal(store.budgets().length, 0); // gợi ý không ghi vào budgets
  const saved = store.acceptCategoryPlan('2026-12', { now: day(20) });
  assert.ok(saved.length >= 5 && saved.every((b) => b.auto === true));
  const c2 = store.categoryPlan('2026-12', { now: day(20) });
  assert.ok(c2.filter((r) => r.categoryId !== 'khac').every((r) => r.source === 'user'));
  assert.equal(c2.find((r) => r.categoryId === 'mua-sam').budget, 1.92e6 + 220000);
  near(c2.reduce((s, r) => s + r.budget, 0), 24e6, 5);
});
check('có ≥ 30 ngày dữ liệu → nguồn history (trung bình 3 tháng, co lại cho vừa F)', () => {
  fresh();
  for (const m of [9, 10, 11]) {
    store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 8e6, date: `2026-${String(m).padStart(2, '0')}-10`, note: 'Ăn' });
    store.addTransaction({ type: 'chi', categoryId: 'mua-sam', amount: 4e6, date: `2026-${String(m).padStart(2, '0')}-12`, note: 'Mua' });
  }
  const bl = A.categoryBaseline({ store, now: day(20), months: 3 });
  assert.equal(bl.enough, true); assert.ok(bl.byCategory['an-uong'] > 7e6);
  const c = store.categoryPlan('2026-12', { now: day(20) });
  assert.equal(c.find((r) => r.categoryId === 'an-uong').source, 'history');
  near(c.reduce((s, r) => s + r.budget, 0), 24e6, 5);
});
check('monthSummary.byBucket.limit tính từ categoryPlan + cố định (không còn 50% × nền)', () => {
  fresh();
  const s = store.monthSummary('2026-12');
  assert.notEqual(s.byBucket.needs.limit, 22.5e6);
  assert.equal(s.byBucket.save.limit, 9e6);
  assert.equal(s.byBucket.needs.limit + s.byBucket.wants.limit, 24e6 + 12e6);
});

console.log('Chuỗi ngày, checkLimit, khuôn homeSummary (AC-H13, §5.1)');
check('AC-H13: 7 ngày liền ≤ 774k, có giao dịch ≥ 3/7 ngày → { days: 7, shown: true }; chỉ 2 ngày có giao dịch → shown false', () => {
  fresh();
  store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 2e6, date: ds(12), note: 'Liên hoan' }); // ngày 12 vượt định mức → chuỗi dừng
  for (const d of [13, 15, 17, 19]) store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 300000, date: ds(d), note: 'Ăn' });
  assert.deepEqual(store.streak(day(20)), { days: 7, shown: true });
  fresh();
  store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 2e6, date: ds(12), note: 'Liên hoan' });
  for (const d of [14, 18]) store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 300000, date: ds(d), note: 'Ăn' });
  assert.deepEqual(store.streak(day(20)), { days: 7, shown: false });
});
check('checkLimit trả thêm flexLeftToday, catLeft ("Còn 654k hôm nay · Ăn uống còn …")', () => {
  fresh(); spend(12e6, 1, 19);
  const r = store.checkLimit({ type: 'chi', categoryId: 'an-uong', amount: 120000, date: ds(20) });
  assert.equal(r.flexLeftToday, 880000); assert.equal(r.catLeft, 4.08e6 - 2.04e6 - 120000); assert.equal(r.catName, 'Ăn uống');
  assert.equal(r.env.id, 'an-uong'); assert.equal(r.env.cadence, 'day'); assert.ok(r.env.today && r.env.week);
});
check('homeSummary: đúng khuôn §5.1 (trang chủ chỉ gọi hàm này)', () => {
  fresh();
  const h = store.homeSummary(day(20));
  for (const k of ['status', 'plan', 'today', 'week', 'month', 'saving', 'categories', 'categoriesTotal', 'tip', 'streak']) assert.ok(k in h, k);
  for (const k of ['ym', 'days', 'start', 'daysLeft', 'incomeBase', 'fixed', 'saving', 'boost', 'cap', 'flexMonth', 'flexPeriod', 'dailyNorm', 'status', 'shortBy']) assert.ok(k in h.plan, 'plan.' + k);
  for (const k of ['total', 'monthly', 'fund', 'items']) assert.ok(k in h.plan.fixed, 'fixed.' + k);
  for (const k of ['id', 'name', 'due', 'amount', 'paid', 'paidAmount']) assert.ok(k in h.plan.fixed.items[0], 'fixed.items.' + k);
  for (const k of ['norm', 'capMult', 'cap', 'capped', 'spentToday', 'leftToday', 'remainingStart', 'daysLeft', 'level', 'surplus', 'projected', 'monthOver']) assert.ok(k in h.today, 'today.' + k);
  for (const k of ['from', 'to', 'budget', 'spent', 'left', 'fixedDue']) assert.ok(k in h.week, 'week.' + k);
  for (const k of ['budget', 'spent', 'left', 'boost']) assert.ok(k in h.month, 'month.' + k);
  for (const k of ['done', 'planned', 'fromStart', 'nextFrom', 'plannedPeriod']) assert.ok(k in h.saving, 'saving.' + k);
  for (const k of ['categoryId', 'name', 'icon', 'budget', 'spent', 'left', 'pct', 'perDayLeft', 'source', 'auto']) assert.ok(k in h.categories[0], 'categories.' + k);
  assert.ok(h.tip && h.tip.key && h.tip.icon && h.tip.text);
  assert.deepEqual(Object.keys(h.streak).sort(), ['days', 'shown']);
  assert.equal(typeof A.homeTip({ store, now: day(20) }).text, 'string');
});

console.log('Thu nhập nền theo tháng, migrate (AC-H16, §5.4)');
check('AC-H16: V2 (mọi nguồn bắt đầu 1/1/2027) → nền tháng 12/2026 = 0 (no-income); 26/1/2027 vẫn 45tr', () => {
  store.importJSON(V2);
  assert.equal(store.incomeBase({ now: day(27), ym: '2026-12' }), 0);
  assert.equal(store.budgetPlan('2026-12', { now: day(27) }).incomeBase, 0);
  assert.equal(store.budgetPlan('2026-12', { now: day(27) }).status, 'manual'); // fixture có hạn mức tổng 30tr → dùng làm ngân sách nhập tay
  store.deleteBudget('b-total');
  assert.equal(store.budgetPlan('2026-12', { now: day(27) }).status, 'no-income');
  assert.equal(store.incomeBase({ now: new Date(2027, 0, 26), ym: '2027-01' }), 45e6);
  assert.equal(store.budgetPlan('2027-01', { now: new Date(2027, 0, 26) }).incomeBase, 45e6);
  assert.equal(store.incomeBase(), 45e6); // không truyền ym = nền "ổn định" (Hồ sơ, hũ %)
});
check('migrate home-budget-1: budgetStart = ngày giao dịch cũ nhất, trần 1,5, savingPlan auto, chạy 2 lần không đổi; không tạo hạn mức', () => {
  const old = JSON.parse(HB);
  delete old.settings.budgetStart; delete old.settings.dailyCapMult; delete old.settings.savingPlan; delete old.budgetMoves;
  old.meta = { nudges: {} };
  old.transactions = [{ id: 'x1', type: 'chi', amount: 50000, categoryId: 'an-uong', note: 'Phở', date: '2026-10-03', accountId: 'ngan-hang', createdAt: '2026-10-03T00:00:00.000Z' }];
  store.importJSON(JSON.stringify(old));
  assert.equal(store.settings().budgetStart, '2026-10-03'); assert.equal(store.settings().dailyCapMult, 1.5);
  assert.deepEqual(store.settings().savingPlan, { mode: 'auto' }); assert.ok(store.meta().migrations.includes('home-budget-1'));
  assert.equal(store.budgets().length, 0);
  const again = JSON.parse(store.exportJSON());
  again.settings.budgetStart = '2026-11-15';
  store.importJSON(JSON.stringify(again));
  assert.equal(store.settings().budgetStart, '2026-11-15');
  const none = JSON.parse(HB); delete none.settings.budgetStart; none.meta = { nudges: {} };
  store.importJSON(JSON.stringify(none));
  assert.equal(store.settings().budgetStart, store.todayStr());
});

console.log(`\nhome-budget: ${pass} đạt, ${fail} lỗi`);
if (fail) process.exit(1);
