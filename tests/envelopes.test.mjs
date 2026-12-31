// Test khoản chi linh hoạt theo nhịp (docs/ba/FLEX_ENVELOPES_YCPT.md §9): mẫu chia, nhịp ngày/tuần/tháng, tiêu dồn, cảnh báo 70/90%/dự báo,
// mua sắm theo tháng, bắt đầu giữa kỳ, tự thiết lập (%/số tiền, bật/tắt, khoản riêng), migrate envelopes-1. Chạy: node tests/envelopes.test.mjs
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

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log(`  ✓ ${name}`); } catch (e) { fail++; console.log(`✗ ${name}\n   ${String(e.stack || e.message).split('\n').slice(0, 5).join('\n   ')}`); }
}
const HB = readFileSync(new URL('./fixtures/state-home-budget.json', import.meta.url), 'utf8');
const near = (a, b, tol = 1000, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} ≉ ${b} (±${tol})`);
const nov = (d) => new Date(2026, 10, d, 20);
const dn = (d) => `2026-11-${String(d).padStart(2, '0')}`;
/** Sổ "linh hoạt kỳ 15tr": tháng 11/2026 (30 ngày, 16/11 là thứ Hai), ngân sách linh hoạt nhập tay 15tr, không cố định, mẫu Nhà bận. */
function flex15(preset = 'ban-ron') {
  const s = JSON.parse(HB);
  s.profile.incomes = []; s.recurrings = []; s.goals = []; s.transactions = [];
  s.budgets = [{ id: 'b-flex', scope: 'total', kind: 'flex', amount: 15e6, period: 'month' }];
  s.settings.budgetStart = '2026-10-01';
  store.importJSON(JSON.stringify(s));
  if (preset) store.setFlexPreset(preset);
}
const add = (categoryId, amount, d) => store.addTransaction({ type: 'chi', categoryId, amount, date: dn(d), note: categoryId }, { learn: false });
const env = (now, id) => store.envelopes(now).rows.find((r) => r.id === id);

console.log('Mẫu chia & nhịp (E3, §3, §5.1)');
check('3 mẫu tổng 100%, đủ 13 khoản, nhịp mặc định: Ăn ngoài/Cafe = ngày; Đi chợ/Đi lại = tuần; còn lại = tháng', () => {
  for (const p of P.FLEX_PRESETS) assert.equal(Object.values(p.pct).reduce((a, b) => a + b, 0), 100, p.id);
  assert.equal(P.FLEX_ENVELOPES.length, 13);
  const cad = Object.fromEntries(P.FLEX_ENVELOPES.map((e) => [e.id, e.cadence]));
  assert.deepEqual([cad['an-uong'], cad.cafe, cad['di-cho'], cad['di-lai'], cad['mua-sam'], cad['do-dung'], cad.khac], ['day', 'day', 'week', 'week', 'month', 'month', 'month']);
});
check('linh hoạt kỳ 15tr, mẫu Nhà bận → Ăn ngoài 4,5tr nhịp ngày (150k/ngày); Σ khoản = 15tr; Cân bằng → Ăn ngoài 2,55tr', () => {
  flex15();
  const p = store.budgetPlan('2026-11', { now: nov(18) });
  assert.equal(p.flexMonth, 15e6); assert.equal(p.days, 30);
  const c = store.categoryPlan('2026-11', { now: nov(18) });
  const au = c.find((r) => r.categoryId === 'an-uong');
  assert.equal(au.budget, 4.5e6); assert.equal(au.cadence, 'day'); assert.equal(au.name, 'Ăn uống'); // 2.10.1: trước là 'Ăn ngoài'
  assert.equal(c.reduce((s, r) => s + r.budget, 0), 15e6);
  assert.equal(c.find((r) => r.categoryId === 'mua-sam').budget, 1.2e6);
  store.setFlexPreset('can-bang');
  assert.equal(store.categoryPlan('2026-11', { now: nov(18) }).find((r) => r.categoryId === 'an-uong').budget, 2.55e6);
});
check('tiêu dồn: thứ Tư 18/11, thứ Hai 0đ, thứ Ba 50k → hôm nay = (1,05tr − 50k) ÷ 5 = 200k; tuần còn 1tr', () => {
  flex15(); add('an-uong', 50000, 17);
  const e = env(nov(18), 'an-uong');
  assert.equal(e.week.budget, 1.05e6); assert.equal(e.week.from, '2026-11-16'); assert.equal(e.week.daysLeft, 5);
  assert.equal(e.today.cap, 200000); assert.equal(e.today.left, 200000); assert.equal(e.week.left, 1e6);
  add('an-uong', 80000, 18);
  const e2 = env(nov(18), 'an-uong');
  assert.equal(e2.today.cap, 200000); assert.equal(e2.today.left, 120000); // mức hôm nay không đổi trong ngày
});
check('trần 1,5×: thứ Bảy chưa tiêu gì → 1,05tr ÷ 2 = 525k nhưng chặn 225k; tiêu nhiều đầu tuần → hôm nay ít lại', () => {
  flex15();
  const e = env(nov(21), 'an-uong');
  assert.equal(e.today.cap, 225000); assert.equal(e.today.capped, true);
  add('an-uong', 600000, 16);
  assert.equal(env(nov(18), 'an-uong').today.cap, 90000); // (1,05tr − 600k) ÷ 5
});
check('khoản nhịp tuần (Đi chợ) và tháng (Mua sắm): số theo nhịp', () => {
  flex15(); add('di-cho', 300000, 16); add('mua-sam', 200000, 3);
  const cho = env(nov(18), 'di-cho');
  assert.equal(cho.cadence, 'week'); assert.equal(cho.today, null); assert.equal(cho.week.budget, 420000); assert.equal(cho.week.left, 120000);
  const ms = env(nov(18), 'mua-sam');
  assert.equal(ms.cadence, 'month'); assert.equal(ms.month.budget, 1.2e6); assert.equal(ms.month.left, 1e6); assert.equal(ms.month.daysLeft, 13);
});

console.log('Cảnh báo sớm (E4, E5, §7)');
check('Ăn ngoài tuần dùng ≥ 70% → alert 70 có "nấu ở nhà" + đi chợ tuần còn; ghi thêm 200k → checkLimit báo 90%; đã hiện thì không báo lại', () => {
  flex15(); add('an-uong', 300000, 16); add('an-uong', 200000, 17); add('an-uong', 250000, 18);
  const e = env(nov(19), 'an-uong');
  assert.equal(e.level, '70'); assert.equal(e.alert.key, 'an-uong:70:2026-11-16');
  assert.match(e.alert.text, /^Tiền ăn uống tuần này chỉ còn 300 nghìn cho 4 ngày\. Nấu ở nhà vài bữa là giữ được trong hạn mức\. Tiền đi chợ tuần này vẫn còn 420 nghìn\.$/);
  const al = store.envelopeAlerts(nov(19));
  assert.equal(al[0].id, 'an-uong'); assert.equal(al[0].level, '70');
  const r = store.checkLimit({ type: 'chi', categoryId: 'an-uong', amount: 200000, date: dn(19) });
  assert.equal(r.env.level, '90'); assert.equal(r.env.alert.level, '90'); assert.match(r.env.alert.text, /còn 100 nghìn cho 4 ngày/);
  store.markEnvAlert(r.env.alert.key, 'shown');
  assert.equal(store.checkLimit({ type: 'chi', categoryId: 'an-uong', amount: 210000, date: dn(19) }).env.alert, null);
  // ghi khoản nhỏ không vượt ngưỡng mới → không báo
  assert.equal(store.checkLimit({ type: 'chi', categoryId: 'an-uong', amount: 10000, date: dn(19) }).env.alert, null);
  // ẩn ở Trang chủ, tắt ở Cài đặt
  store.markEnvAlert('an-uong:70:2026-11-16', 'dismissed');
  assert.ok(!store.envelopeAlerts(nov(19)).some((a) => a.key === 'an-uong:70:2026-11-16'));
  store.saveSettings({ envAlerts: false });
  assert.deepEqual(store.envelopeAlerts(nov(19)), []);
  assert.equal(store.checkLimit({ type: 'chi', categoryId: 'an-uong', amount: 400000, date: dn(19) }).env.alert, null);
});
check('vượt tuần → alert over; theo đà sẽ vượt → pace', () => {
  flex15(); add('an-uong', 1.1e6, 16);
  const e = env(nov(18), 'an-uong');
  assert.equal(e.level, 'over'); assert.match(e.alert.text, /đã vượt 50 nghìn\. Mấy ngày tới mình nấu cơm nhà nhé\./);
  flex15(); add('an-uong', 500000, 17);
  assert.equal(env(nov(18), 'an-uong').level, 'pace'); assert.match(env(nov(18), 'an-uong').alert.text, /đang chi nhanh hơn dự tính/);
});
check('Mua sắm nhịp tháng: còn 300k cho 13 ngày → alert 70 theo kỳ', () => {
  flex15(); add('mua-sam', 900000, 10);
  const e = env(nov(18), 'mua-sam');
  assert.equal(e.level, '70'); assert.equal(e.alert.window, 'period');
  assert.equal(e.alert.text, 'Mua sắm cá nhân tháng này chỉ còn 300 nghìn cho 13 ngày. Món nào chưa gấp thì để sang tháng sau.');
});
check('"Chuyển từ khoản khác" (moveBudget có ngày): khoản nhịp ngày cộng thẳng vào tuần, khoản cho bớt đi', () => {
  flex15(); add('an-uong', 1e6, 16);
  store.moveBudget('2026-11', 'mua-sam', 'an-uong', 300000, { date: dn(18) });
  const e = env(nov(18), 'an-uong');
  assert.equal(e.week.budget, 1.35e6); assert.equal(e.week.left, 350000);
  assert.equal(env(nov(18), 'mua-sam').month.budget, 900000);
  assert.equal(env(nov(25), 'an-uong').week.budget, 1.05e6); // tuần sau trở lại như cũ
});

console.log('Bắt đầu giữa kỳ, 3 ô Trang chủ (E6, §6)');
check('bắt đầu 27/12 (5 ngày cuối tháng): periodBudget = budget × 5/31, Σ ≈ flexPeriod; Tuần (CN) → tuần tới; Để dành bắt đầu kỳ sau', () => {
  const s = JSON.parse(HB); s.settings.budgetStart = '2026-12-27'; store.importJSON(JSON.stringify(s));
  const now = new Date(2026, 11, 27, 21);
  const h = store.homeSummary(now);
  assert.equal(h.plan.flexPeriod, Math.round(24e6 * 5 / 31));
  const rows = store.categoryPlan('2026-12', { now });
  near(rows.reduce((t, r) => t + r.periodBudget, 0), h.plan.flexPeriod, rows.length);
  const au = rows.find((r) => r.categoryId === 'an-uong');
  assert.equal(au.periodBudget, Math.round(au.budget * 5 / 31));
  assert.equal(h.week.daysLeft, 1); assert.equal(h.nextWeek.from, '2026-12-28'); assert.ok(h.nextWeek.budget > 5e6);
  assert.equal(h.saving.fromStart, true); assert.equal(h.saving.nextFrom, '2027-01-01');
  assert.equal(h.month.daysLeft, 5); assert.equal(h.month.fromStart, true);
  // Trang chủ: khoản nhịp ngày lên đầu
  assert.deepEqual(h.categories.slice(0, 2).map((r) => r.categoryId), ['an-uong', 'cafe']);
  const e = h.envelopes.rows.find((r) => r.id === 'an-uong');
  assert.equal(e.week.days, 1); assert.equal(e.today.cap, Math.round(au.budget / 31 / 1000) * 1000);
});

console.log('Tự thiết lập (E7, §5)');
check('saveEnvelope theo % và số tiền; đổi mẫu không đè khoản đặt tay; nhịp riêng; tắt khoản → vào Khác; khoản riêng gộp 2 hạng mục; chia vượt → over', () => {
  flex15();
  store.saveEnvelope({ id: 'an-uong', pct: 20 });
  store.saveEnvelope({ id: 'mua-sam', amount: 2e6, cadence: 'week' });
  let c = store.categoryPlan('2026-11', { now: nov(18) });
  const au = c.find((r) => r.categoryId === 'an-uong');
  assert.equal(au.budget, 3e6); assert.equal(au.source, 'user'); assert.equal(au.mode, 'pct'); assert.equal(au.userPct, 20); assert.equal(au.cadence, 'day');
  assert.equal(c.find((r) => r.categoryId === 'mua-sam').cadence, 'week');
  store.setFlexPreset('nau-nha');
  c = store.categoryPlan('2026-11', { now: nov(18) });
  assert.equal(c.find((r) => r.categoryId === 'an-uong').budget, 3e6); assert.equal(c.find((r) => r.categoryId === 'mua-sam').budget, 2e6);
  near(c.reduce((s, r) => s + r.budget, 0), 15e6, 2);
  store.setEnvelopeCadence('di-cho', 'day');
  assert.equal(store.categoryPlan('2026-11', { now: nov(18) }).find((r) => r.categoryId === 'di-cho').cadence, 'day');
  store.setEnvelopeEnabled('cafe', false);
  add('cafe', 40000, 18);
  c = store.categoryPlan('2026-11', { now: nov(18) });
  assert.ok(!c.some((r) => r.categoryId === 'cafe')); assert.equal(c[c.length - 1].spent, 40000);
  store.setEnvelopeEnabled('cafe', true);
  const b = store.saveEnvelope({ name: 'Tiền ăn cả nhà', icon: '🍲', categoryIds: ['an-uong', 'di-cho'], amount: 5e6, cadence: 'week' });
  assert.ok(b.refId.startsWith('u-')); assert.equal(b.custom, true);
  const E = store.envelopes(nov(18));
  const u = E.rows.find((r) => r.id === b.refId);
  assert.equal(u.cadence, 'week'); assert.deepEqual(u.categoryIds, ['an-uong', 'di-cho']);
  assert.equal(E.over, 0);
  store.saveEnvelope({ id: 'giai-tri', amount: 9e6 });
  assert.ok(store.envelopes(nov(18)).over > 0);
  store.resetEnvelope('giai-tri');
  assert.equal(store.envelopes(nov(18)).over, 0);
});

console.log('Migrate envelopes-1 (E2)');
check('sổ cũ: "Ăn uống" qua envelopes-1 ("Ăn ngoài") rồi envelopes-2 về lại "Ăn uống", gỡ từ khóa cafe khỏi an-uong, có cafe/do-dung/linh-tinh, bỏ hạn mức auto gộp cũ, giữ hạn mức tay và giao dịch', () => {
  const s = JSON.parse(HB);
  s.categories = s.categories.filter((c) => !['cafe', 'do-dung', 'linh-tinh'].includes(c.id)).map((c) => (c.id === 'an-uong' ? { ...c, name: 'Ăn uống', keywords: ['ăn', 'cà phê', 'trà sữa', 'phở'] } : c));
  s.budgets = [
    { id: 'b1', scope: 'category', refId: 'an-uong', categoryIds: ['an-uong', 'di-cho'], name: 'Ăn uống & đi chợ', amount: 9e6, period: 'month', auto: true },
    { id: 'b2', scope: 'category', refId: 'mua-sam', amount: 3e6, period: 'month' },
  ];
  s.formulas = [{ id: 'f1', name: 'Của tôi', buckets: [{ id: 'x', name: 'Sống', mode: 'percent', value: 80, categoryIds: ['an-uong', 'di-cho', 'mua-sam'] }] }];
  s.transactions = [{ id: 't1', type: 'chi', amount: 35000, categoryId: 'an-uong', note: 'Cà phê', date: '2026-12-02', accountId: 'ngan-hang', createdAt: '2026-12-02T00:00:00.000Z' }];
  s.meta = { nudges: {}, catsV21: true, migrations: ['home-budget-1', 'paycycle-1'] };
  store.importJSON(JSON.stringify(s));
  const au = store.category('an-uong');
  // 2.10.1: envelopes-2 đổi "Ăn ngoài" → "Ăn uống" (kỳ vọng cũ 'Ăn ngoài')
  assert.equal(au.name, 'Ăn uống'); assert.ok(!au.keywords.includes('cà phê')); assert.ok(au.keywords.includes('phở'));
  for (const id of ['cafe', 'do-dung', 'linh-tinh']) assert.ok(store.category(id), id);
  assert.deepEqual(store.budgets().map((b) => b.id), ['b2']);
  assert.ok(store.formula('f1').buckets[0].categoryIds.includes('cafe'));
  assert.equal(store.transaction('t1').categoryId, 'an-uong');
  assert.ok(store.meta().migrations.includes('envelopes-1') && store.meta().migrations.includes('envelopes-2'));
  // chạy lại không đổi tên người dùng đã tự đặt (kể cả đặt lại đúng tên cũ "Ăn ngoài")
  // 2.11.0: tự đặt = đổi qua màn Hạng mục (saveCategory ghi meta.catNamed); sửa tay file sao lưu không tính
  store.saveCategory({ ...store.category('an-uong'), name: 'Ăn ngoài' });
  store.importJSON(store.exportJSON());
  assert.equal(store.category('an-uong').name, 'Ăn ngoài');
});

console.log('Tên Ăn uống còn sót "Ăn ngoài" (2.11.0)');
check('sổ đã có envelopes-2 mà hạng mục vẫn "Ăn ngoài" (bản cũ ghi đè) → nạp lại thành "Ăn uống", cả tên trong hạn mức khoản', () => {
  const s = JSON.parse(HB);
  s.categories = s.categories.map((c) => (c.id === 'an-uong' ? { ...c, name: 'Ăn ngoài' } : c));
  s.budgets = [{ id: 'e1', scope: 'category', refId: 'an-uong', name: 'Ăn ngoài', amount: 4e6, period: 'month' }];
  s.meta = { ...(s.meta || {}), migrations: ['home-budget-1', 'paycycle-1', 'paycycle-2', 'envelopes-1', 'envelopes-2'] };
  store.importJSON(JSON.stringify(s));
  assert.equal(store.category('an-uong').name, 'Ăn uống');
  assert.equal(store.budgets().find((b) => b.id === 'e1').name, 'Ăn uống');
});
check('sổ mới qua envelopes-1 không còn đổi "Ăn uống" thành "Ăn ngoài"', () => {
  const s = JSON.parse(HB); s.meta = { nudges: {} };
  store.importJSON(JSON.stringify(s));
  assert.equal(store.category('an-uong').name, 'Ăn uống');
});

console.log('Migrate envelopes-2, tag phụ Ăn uống (2.10.1)');
check('envelopes-2: "Ăn ngoài" → "Ăn uống", "Cafe & đồ uống" → "Cafe" (cả tên trong hạn mức); tên tự đặt giữ nguyên', () => {
  const s = JSON.parse(HB);
  s.categories = s.categories.map((c) => (c.id === 'an-uong' ? { ...c, name: 'Ăn ngoài' } : c.id === 'cafe' ? { ...c, name: 'Cafe & đồ uống' } : c.id === 'di-cho' ? { ...c, name: 'Chợ búa' } : c));
  s.budgets = [{ id: 'b1', scope: 'category', refId: 'an-uong', name: 'Ăn ngoài', amount: 4e6, period: 'month' }, { id: 'b2', scope: 'category', refId: 'cafe', name: 'Cà phê sáng', amount: 5e5, period: 'month' }];
  s.meta = { ...s.meta, migrations: ['income-schedule-1', 'income-v2-cb', 'home-budget-1', 'paycycle-1', 'paycycle-2', 'envelopes-1'] };
  store.importJSON(JSON.stringify(s));
  assert.equal(store.category('an-uong').name, 'Ăn uống'); assert.equal(store.category('cafe').name, 'Cafe'); assert.equal(store.category('di-cho').name, 'Chợ búa');
  assert.equal(store.budgets().find((b) => b.id === 'b1').name, 'Ăn uống'); assert.equal(store.budgets().find((b) => b.id === 'b2').name, 'Cà phê sáng');
  assert.ok(store.meta().migrations.includes('envelopes-2'));
  assert.equal(P.FLEX_ENVELOPES.find((e) => e.id === 'an-uong').name, 'Ăn uống'); assert.equal(P.FLEX_ENVELOPES.find((e) => e.id === 'cafe').name, 'Cafe');
  assert.equal(P.FLEX_PRESETS[0].short, P.FLEX_PRESET_NAMES['ban-ron'].short);
});
check('giao dịch Ăn uống lưu tag with; đổi sang hạng mục khác thì bỏ; giá trị lạ bị bỏ', () => {
  store.importJSON(HB);
  const t = store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 300000, note: 'Đi ăn với bạn', with: 'ban-be' }, { learn: false });
  assert.equal(store.transaction(t.id).with, 'ban-be');
  store.updateTransaction(t.id, { categoryId: 'cafe' });
  assert.equal('with' in store.transaction(t.id), false);
  const u = store.addTransaction({ type: 'chi', categoryId: 'an-uong', amount: 100000, note: 'x', with: 'hang-xom' }, { learn: false });
  assert.equal('with' in store.transaction(u.id), false);
  const v = store.addTransaction({ type: 'chi', categoryId: 'cafe', amount: 50000, note: 'cafe', with: 'ban-be' }, { learn: false });
  assert.equal('with' in store.transaction(v.id), false);
});

check('tháng đầu dùng giữa chừng (từ 20/11): khoản nhịp Tháng vượt hạn mức đã thu nhỏ → KHÔNG cảnh báo; khoản nhịp Ngày vẫn cảnh báo; tháng sau cảnh báo lại', () => {
  flex15();
  store.saveSettings({ budgetStart: '2026-11-20' });
  add('mua-sam', 900000, 21);   // Mua sắm (nhịp Tháng) 1,2tr × 11/30 ≈ 440k → "vượt" chỉ vì tháng bị thu nhỏ
  add('an-uong', 900000, 23);   // Ăn uống (nhịp Ngày) vượt thật
  const e = store.envelopes(nov(23));
  const ms = e.rows.find((r) => r.id === 'mua-sam');
  assert.equal(ms.cadence, 'month'); assert.ok(ms.month.left < 0, 'mua sắm vượt hạn mức đã thu nhỏ');
  assert.equal(ms.alert, null);
  assert.ok(e.rows.find((r) => r.id === 'an-uong').alert, 'khoản nhịp Ngày vẫn có cảnh báo');
  assert.ok(!store.envelopeAlerts(nov(23)).some((a) => a.id === 'mua-sam'));
  // tháng đủ ngày: khoản nhịp Tháng vượt thì cảnh báo như cũ
  add('mua-sam', 1.5e6, 2);
  store.saveSettings({ budgetStart: '2026-10-01' });
  assert.equal(store.envelopes(nov(23)).rows.find((r) => r.id === 'mua-sam').alert?.level, 'over');
});

console.log(`\nenvelopes: ${pass} đạt, ${fail} lỗi`);
if (fail) process.exit(1);
