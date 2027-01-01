// Trang chủ tối giản (bản 2.14 — docs/DESIGN.md §7.1): "Trang chủ = nhập + tuần/tháng đã tiêu + % hạn mức".
// Trang chủ: lời chào (+ chuông Gợi ý, cài đặt) → MỘT thẻ Tháng/Tuần đã tiêu + % hạn mức → (chỉ khi gấp) MỘT dòng → khu NHẬP (mic lớn + Gõ/Ảnh/Dán).
// Trang "Tháng này" (#/month, renderMonth, js/views/month.js): Hôm nay (Cách tính) → Cần xác nhận → Theo khoản (đủ, nhịp, chuyển tiền) → Sắp tới → Để dành → Gần đây.
// Số liệu chỉ lấy từ store.homeSummary() (Gói Lõi). Store cũ chưa có thì dùng bản dự phòng tại chỗ theo đúng công thức YCPT §3.
import { money, moneyShort, moneyText, dateLabel, greeting, monthLabel, escapeHTML } from '../format.js';
import { upcomingOf, monthPlanOf, warningText, cautiousOf, inSplit, isBaseSrc } from './reports.js';
import * as SCH from '../schedule.js';
import { incomeBaseOf } from '../data/presets.js';
import { COPY as PRAISE_COPY, NUDGE_LINES, fill as fillCopy, CELEBRATE_ENABLED } from '../data/praise.js';
import { nudgeLine } from '../analysis.js';

const WD = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const has = (store, fn) => typeof store?.[fn] === 'function';
const INCOME_ICON = { luong: '💼', thuong: '🎁', 'luong-13': '🧧', 'phu-cap': '🍱', 'lam-them': '✨', 'kinh-doanh': '🏪', 'cho-thue': '🏠', 'lai-co-tuc': '📈', 'luong-huu': '👵', 'duoc-cho': '💝', khac: '🪙' };
let lastHero = null;     // để số tiền "đếm" nhẹ khi đổi
let bootDone = false;    // chạy tự ghi định kỳ / chụp tháng 1 lần mỗi phiên (dự phòng nếu app.js chưa gọi)

// ================================================================ Dự phòng số liệu (YCPT §3, §5.1) khi store chưa có homeSummary
const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, k) => { const d = toDate(s); d.setDate(d.getDate() + k); return ymd(d); };
const dayDiff = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const dimOf = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const r1k = (n) => Math.round((Number(n) || 0) / 1000) * 1000;
const dm = (s) => `${Number(s.slice(8, 10))}/${Number(s.slice(5, 7))}`;
const ymAdd = (ym, k) => { const [y, m] = ym.split('-').map(Number); const i = y * 12 + (m - 1) + k; return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`; };
const FIXED_CATS = ['nha-cua', 'hoa-don', 'bao-hiem', 'tra-no'];
/** Mẫu gia đình Việt (YCPT §3.4) cho người mới: tỷ lệ trên ngân sách linh hoạt tháng. Phần dư vào "Khác". */
const FLEX_SPLIT = [
  { id: 'an-uong', name: 'Ăn uống & đi chợ', icon: '🍚', cats: ['an-uong', 'di-cho'], pct: 40 },
  { id: 'mua-sam', name: 'Mua sắm', icon: '🛍️', cats: ['mua-sam', 'lam-dep'], pct: 12 },
  { id: 'di-lai', name: 'Đi lại, xăng xe', icon: '🛵', cats: ['di-lai'], pct: 10 },
  { id: 'con-cai', name: 'Con cái', icon: '🧒', cats: ['con-cai', 'hoc-tap'], pct: 10 },
  { id: 'hieu-hi', name: 'Hiếu hỉ, biếu tặng', icon: '🎁', cats: ['hieu-hi', 'phung-duong', 'tho-cung', 'tu-thien'], pct: 8 },
  { id: 'giai-tri', name: 'Đi chơi, giải trí', icon: '🎬', cats: ['giai-tri'], pct: 8 },
  { id: 'suc-khoe', name: 'Sức khỏe', icon: '💊', cats: ['suc-khoe'], pct: 5 },
];
const KHAC_PCT = 7;

function eff(store, t) { return has(store, 'effectiveAmount') ? Number(store.effectiveAmount(t)) || 0 : Number(t.amount) || 0; }
function budgetStartOf(store, now) {
  const s = store.settings();
  if (s.budgetStart) return s.budgetStart;
  const txs = store.transactions();
  if (txs.length) return txs.reduce((a, t) => (t.date < a ? t.date : a), txs[0].date);
  const on = has(store, 'meta') ? store.meta()?.onboardedAt : null;
  return on ? String(on).slice(0, 10) : ymd(now);
}
/** L(a,b): chi linh hoạt (bỏ khoản cố định/định kỳ, bỏ phần trả từ thưởng đã chia) + phần trả chênh của khoản cố định. */
function flexSpentFb(store, from, to, cats = null) {
  if (!from || !to || to < from) return 0;
  const recs = has(store, 'recurrings') ? store.recurrings() : [];
  let sum = 0;
  for (const t of store.transactions({ from, to })) {
    if (t.type !== 'chi' || t.categoryId === 'tiet-kiem') continue;
    if (t.fromTxId && t.input === 'allocation') continue;
    if (cats && !cats(t.categoryId)) continue;
    const n = Number(t.spreadMonths);
    const a = eff(store, t) / (Number.isInteger(n) && n >= 2 ? n : 1);
    if (t.recurringId || t.fixed) {
      const r = t.recurringId ? recs.find((x) => x.id === t.recurringId) : null;
      if (r && Number(r.amount) > 0) sum += Math.max(0, a - Number(r.amount));
      continue;
    }
    sum += a;
  }
  return Math.round(sum);
}
function incomesOf(store) {
  try { return has(store, 'incomes') ? store.incomes() : (store.profile?.().incomes || []); } catch { return []; }
}
export function budgetPlanFb(store, ym, now = new Date()) {
  const s = store.settings();
  const today = ymd(now);
  const days = dimOf(ym), first = `${ym}-01`, last = `${ym}-${pad(days)}`;
  const bs = budgetStartOf(store, now);
  const start = bs > first ? bs : first;
  // B: nguồn nền có hiệu lực trong tháng (startDate ≤ cuối tháng) — sửa N6
  const incs = incomesOf(store);
  const ref = today < first ? first : today > last ? last : today;
  const ib = incs.length ? incomeBaseOf(incs.filter((x) => !x.startDate || x.startDate <= last), { today: ref }) : Number(s.monthlyIncome) || 0;
  let logged = 0, boost = 0;
  if (has(store, 'spendPlan')) { try { const sp = store.spendPlan(ym, now); logged = (Number(sp.incomeLogged) || 0) - (Number(sp.extraLogged) || 0); boost = Number(sp.boost) || 0; } catch { /* bỏ qua */ } }
  const incomeBase = Math.max(ib, logged);
  // Fx: khoản hằng tháng theo lịch + phần trích quỹ của khoản theo kỳ, trừ cả tháng
  const recs = has(store, 'recurrings') ? store.recurrings({ active: true }) : [];
  const items = [];
  for (const r of recs) {
    if (r.type === 'thu' || r.categoryId === 'tiet-kiem' || !(Number(r.amount) > 0)) continue;
    if (r.endDate && r.endDate < first) continue;
    if (r.startDate && r.startDate > last) continue;
    const amount = Math.round(SCH.perMonth({ ...r, endDate: null }, { today: first }));
    if (!amount) continue;
    let due = null;
    try { due = SCH.dueDates({ ...r, startDate: null }, first, last)[0] || null; } catch { /* bỏ qua */ }
    const paidTx = store.transactions({ from: first, to: last, recurringId: r.id });
    const paidAmount = Math.round(paidTx.reduce((a, t) => a + eff(store, t), 0));
    items.push({ id: r.id, name: r.name, due, amount, paid: paidTx.length > 0 || (due && start > due), paidAmount, monthly: SCH.isMonthly(r), categoryId: r.categoryId });
  }
  const fixedTotal = items.reduce((a, x) => a + x.amount, 0);
  // Sv: mục tiêu đang chạy → hũ tiết kiệm của công thức (trừ trả nợ đã nằm trong cố định) → 0
  const goals = has(store, 'goals') ? store.goals({ status: 'active' }) : [];
  let saving = { total: 0, source: 'none', items: [] };
  const gi = goals.filter((g) => Number(g.monthlyNeed) > 0).map((g) => ({ id: g.id, name: g.title, amount: Math.round(Number(g.monthlyNeed)) }));
  if (gi.length) saving = { total: gi.reduce((a, x) => a + x.amount, 0), source: 'goals', items: gi };
  else if (incomeBase > 0) {
    const f = store.activeFormula?.();
    const jars = (f?.buckets || []).filter((b) => (has(store, 'isSavingBucket') && store.isSavingBucket(b)) || (b.categoryIds || []).includes('tiet-kiem'));
    let tot = 0; const its = [];
    for (const b of jars) {
      let v = has(store, 'budgetFor') ? Number(store.budgetFor(b, incomeBase)) || 0 : 0;
      if ((b.categoryIds || []).includes('tra-no')) v = Math.max(0, v - items.filter((x) => x.categoryId === 'tra-no').reduce((a, x) => a + x.amount, 0));
      if (v > 0) { tot += v; its.push({ id: b.id, name: b.name, amount: Math.round(v) }); }
    }
    if (tot > 0) saving = { total: Math.round(tot), source: 'formula', items: its };
  }
  const capB = (has(store, 'budgets') ? store.budgets() : []).find((b) => b.scope === 'total' && b.period !== 'event' && Number(b.amount) > 0);
  let status = 'ok', flex0 = 0, shortBy = 0;
  if (incomeBase <= 0) {
    if (capB) { status = 'manual'; flex0 = Number(capB.amount); } else status = 'no-income';
  } else {
    const raw = incomeBase - fixedTotal - saving.total;
    flex0 = Math.max(0, raw);
    if (raw <= 0) { status = 'short'; shortBy = -raw; }
    if (capB) flex0 = Math.min(flex0, Math.max(0, Number(capB.amount) - (capB.kind === 'flex' ? 0 : fixedTotal)));
  }
  const startDay = start <= last ? Number(start.slice(8)) : days + 1;
  const flexPeriod = Math.round(flex0 * Math.max(0, days - startDay + 1) / days) + boost;
  return {
    ym, days, start, daysLeft: today.slice(0, 7) === ym ? days - now.getDate() + 1 : today < first ? days : 0,
    incomeBase, fixed: { total: fixedTotal, monthly: items.filter((x) => x.monthly).reduce((a, x) => a + x.amount, 0), fund: items.filter((x) => !x.monthly).reduce((a, x) => a + x.amount, 0), items },
    saving, boost, cap: capB ? Number(capB.amount) : null, flexMonth: flex0 + boost, flexPeriod, dailyNorm: flex0 / days, status, shortBy, _fb: true,
  };
}
function dailyGuideFb(store, plan, now) {
  const s = store.settings();
  const today = ymd(now);
  const capMult = Number(s.dailyCapMult) === 2 ? 2 : 1.5;
  const d = plan.dailyNorm;
  const L0 = today > plan.start ? flexSpentFb(store, plan.start, addDays(today, -1)) : 0;
  const R0 = plan.flexPeriod - L0;
  const n = Math.max(1, plan.days - now.getDate() + 1);
  const rawCap = R0 / n;
  const capped = d > 0 && rawCap > capMult * d;
  const cap = r1k(Math.max(0, Math.min(rawCap, capMult * d)));
  const spentToday = flexSpentFb(store, today, today);
  const leftToday = cap - spentToday;
  const passed = Math.max(0, dayDiff(plan.start, today));
  const surplus = Math.round(d * passed - L0);
  const x = Math.round((0.9 * d) / 50000) * 50000;
  const extra = Math.round(R0 - x * n);
  const monthOver = R0 < 0 ? Math.round(-R0) : 0;
  const level = plan.status === 'no-income' ? 'none' : monthOver ? 'over' : leftToday < 0 || cap < 0.6 * d ? 'tight' : 'ok';
  return { norm: d, capMult, cap, capped, capSurplus: capped ? Math.round(R0 - n * cap) : 0, spentToday, leftToday, remainingStart: Math.round(R0), daysLeft: n, level, surplus,
    projected: x > 0 && extra >= 100000 ? { x, extra } : null, monthOver };
}
function weekPlanFb(store, plan, now) {
  const today = ymd(now);
  const mon = addDays(today, -((now.getDay() + 6) % 7));
  const sun = addDays(mon, 6);
  const from = mon > plan.start ? mon : plan.start;
  const norms = { [plan.ym]: plan.dailyNorm };
  let budget = 0;
  for (let dd = from; dd <= sun; dd = addDays(dd, 1)) {
    const ym = dd.slice(0, 7);
    if (norms[ym] == null) { try { norms[ym] = budgetPlanFb(store, ym, now).dailyNorm; } catch { norms[ym] = plan.dailyNorm; } }
    budget += norms[ym];
  }
  const spent = flexSpentFb(store, from, sun);
  const fixedDue = [];
  for (const r of has(store, 'recurrings') ? store.recurrings({ active: true }) : []) {
    if (r.type === 'thu' || r.categoryId === 'tiet-kiem' || !(Number(r.amount) > 0)) continue;
    let ds = []; try { ds = store.dueDates(r, mon, sun); } catch { /* bỏ qua */ }
    ds.forEach((due) => fixedDue.push({ id: r.id, name: r.name, due, amount: Number(r.amount) }));
  }
  return { from: mon, to: sun, start: from, budget: Math.round(budget), spent, left: Math.round(budget - spent), fixedDue: fixedDue.sort((a, b) => (a.due < b.due ? -1 : 1)) };
}
/** Chia F cho hạng mục (YCPT §3.4): hạn mức người dùng → trung bình 3 tháng (co cho vừa F) → mẫu gia đình Việt; dư vào "Khác". */
export function categoryPlanFb(store, plan, now = new Date()) {
  const F = plan.flexMonth;
  const today = ymd(now);
  const first = `${plan.ym}-01`;
  const last = `${plan.ym}-${pad(plan.days)}`;
  const to = today < last ? today : last;
  const groupOf = (cid) => FLEX_SPLIT.find((g) => g.cats.includes(cid))?.id || 'khac';
  const user = {};
  for (const b of has(store, 'budgets') ? store.budgets() : []) {
    if (b.scope !== 'category' || b.period === 'event' || !(Number(b.amount) > 0)) continue;
    const g = groupOf(b.refId); user[g] = (user[g] || 0) + Number(b.amount);
  }
  // trung bình thực tế 3 tháng khi đã có ≥ 30 ngày dữ liệu chi
  let hist = null;
  const chi = store.transactions({ type: 'chi' });
  if (chi.length) {
    const oldest = chi.reduce((a, t) => (t.date < a ? t.date : a), chi[0].date);
    const span = dayDiff(oldest, today);
    if (span >= 30) {
      const days = Math.min(90, span);
      const h = {}; let tot = 0;
      for (const t of store.transactions({ type: 'chi', from: addDays(today, -days), to: addDays(today, -1) })) {
        if (t.categoryId === 'tiet-kiem' || t.recurringId || (t.fromTxId && t.input === 'allocation')) continue;
        const g = groupOf(t.categoryId); const a = eff(store, t); h[g] = (h[g] || 0) + a; tot += a;
      }
      if (tot > 0) { hist = {}; for (const k of Object.keys(h)) hist[k] = (h[k] / days) * plan.days; }
    }
  }
  const defs = [...FLEX_SPLIT, { id: 'khac', name: 'Khác', icon: '📦', cats: null, pct: KHAC_PCT }];
  const userTot = Object.values(user).reduce((a, v) => a + v, 0);
  const rest = Math.max(0, F - userTot);
  const free = defs.filter((g) => !user[g.id]);
  const weight = (g) => (hist ? hist[g.id] || 0 : g.pct);
  const wSum = free.reduce((a, g) => a + weight(g), 0) || 1;
  const n = Math.max(1, plan.days - now.getDate() + 1);
  const rows = defs.map((g) => {
    const src = user[g.id] ? 'user' : hist ? 'history' : 'template';
    const budget = Math.round(user[g.id] || (rest * weight(g)) / wSum);
    const inG = g.cats ? (c) => g.cats.includes(c) : (c) => groupOf(c) === 'khac';
    const spent = flexSpentFb(store, first, to, inG);
    const left = budget - spent;
    return { categoryId: g.id, name: g.name, icon: g.icon, budget, spent, left, pct: budget ? spent / budget : spent ? 2 : 0, perDayLeft: left > 0 ? left / n : 0, source: src, auto: false, cats: g.cats };
  });
  // làm tròn: dồn phần lệch vào "Khác" để Σ budget = F
  if (!userTot || userTot <= F) { const diff = F - rows.reduce((a, r) => a + r.budget, 0); const k = rows[rows.length - 1]; k.budget += diff; k.left += diff; k.pct = k.budget ? k.spent / k.budget : 0; k.perDayLeft = k.left > 0 ? k.left / n : 0; }
  return rows.filter((r) => r.budget > 0 || r.spent > 0);
}
function streakFb(store, plan, now) {
  const today = ymd(now);
  const d = plan.dailyNorm;
  if (!(d > 0)) return { days: 0, shown: false };
  let days = 0;
  for (let k = 1; k <= 62; k++) {
    const day = addDays(today, -k);
    if (day < plan.start) break;
    if (flexSpentFb(store, day, day) > d) break;
    days++;
  }
  const from7 = addDays(today, -7);
  const active = new Set(store.transactions({ from: from7, to: addDays(today, -1) }).map((t) => t.date)).size;
  return { days, shown: days >= 3 && active >= 3 };
}
const sortCats = (rows) => [...rows].sort((a, b) => {
  const ka = a.left < 0 ? 0 : a.pct >= 0.85 ? 1 : 2, kb = b.left < 0 ? 0 : b.pct >= 0.85 ? 1 : 2;
  if (ka !== kb) return ka - kb;
  if (ka === 0) return a.left - b.left;
  if ((a.categoryId === 'khac') !== (b.categoryId === 'khac')) return a.categoryId === 'khac' ? 1 : -1;
  return b.budget - a.budget;
});
function tipFb(store, sum, now) {
  const { today: g, plan } = sum;
  if (plan.status === 'no-income' || plan.status === 'short') return null;
  const end = `${dm(`${plan.ym}-${pad(plan.days)}`)}`;
  if (g.monthOver) return { key: 'flex-over', icon: '🧭', text: `Tháng này nhà mình đã chi quá kế hoạch ${moneyText(g.monthOver)}. Từ nay tới ${end}, mình ưu tiên những khoản thật cần.` };
  const cats = sortCats(sum.categoriesAll || sum.categories || []);
  const over = cats.find((c) => c.left < 0);
  if (over) {
    const donor = cats.filter((c) => c !== over && c.left >= -over.left && c.categoryId !== 'khac').sort((a, b) => b.left - a.left)[0];
    if (donor) return { key: `cat-over:${over.categoryId}`, icon: '🔁', text: `${over.name} tháng này đã vượt ${moneyText(-over.left)}. Chuyển ${moneyText(-over.left)} từ ${donor.name} sang không? ${donor.name} đang còn ${moneyText(donor.left)}.`, action: { kind: 'move-budget', label: 'Chuyển hạn mức', from: donor.categoryId, to: over.categoryId, amount: -over.left } };
    return { key: `cat-over:${over.categoryId}`, icon: '🔁', text: `${over.name} tháng này đã vượt ${moneyText(-over.left)}. Mấy ngày tới nhà mình chi ít lại khoản này một chút.` };
  }
  const warm = cats.find((c) => c.pct >= 0.85 && c.left > 0);
  if (warm) return { key: `cat-warn:${warm.categoryId}`, icon: '🟠', text: `${warm.name} còn ${moneyText(warm.left)} cho ${g.daysLeft} ngày, tức khoảng ${moneyText(r1k(warm.perDayLeft))} mỗi ngày.` };
  if (g.capped && g.capSurplus >= 100000) return { key: 'capped', icon: '🐷', text: `Nếu giữ đúng mức mỗi ngày, cuối tháng nhà mình có thể dư khoảng ${moneyText(g.capSurplus)}. Chuyển trước phần này sang để dành không?`, action: { kind: 'save-surplus', label: 'Chuyển để dành', amount: g.capSurplus } };
  if (g.projected) {
    const isNewStart = plan.start.slice(0, 7) === plan.ym && plan.start > `${plan.ym}-01` && dayDiff(plan.start, ymd(now)) < 7;
    return { key: 'projected', icon: '💡', text: isNewStart
      ? `Mỗi ngày chi không quá ${moneyText(g.projected.x)} thì tới ${end} nhà mình để dành thêm được khoảng ${moneyText(g.projected.extra)}.`
      : `Mỗi ngày chi không quá ${moneyText(g.projected.x)} thì cuối tháng nhà mình để dành thêm được khoảng ${moneyText(g.projected.extra)}.` };
  }
  if (g.surplus < -100000) return { key: 'pace', icon: '🌱', text: `Tháng này đang chi nhanh hơn kế hoạch ${moneyText(-g.surplus)}. Mấy ngày tới, mỗi ngày bớt khoảng ${moneyText(r1k(-g.surplus / Math.max(1, g.daysLeft)))} là cân lại được.` };
  return null;
}
/** Khuôn homeSummary (YCPT §5.1) tính tại chỗ. */
export function homeSummaryFb(store, now = new Date()) {
  const ym = ymd(now).slice(0, 7);
  const plan = budgetPlanFb(store, ym, now);
  const today = dailyGuideFb(store, plan, now);
  const week = weekPlanFb(store, plan, now);
  const first = `${ym}-01`;
  const monthSpent = flexSpentFb(store, plan.start > first ? plan.start : first, ymd(now));
  const all = categoryPlanFb(store, plan, now);
  let done = 0;
  try { done = Number(store.monthSummary(ym).saved) || 0; } catch { /* bỏ qua */ }
  const sum = {
    status: plan.status, plan, today, week,
    month: { budget: plan.flexPeriod, spent: monthSpent, left: plan.flexPeriod - monthSpent, boost: plan.boost },
    saving: { planned: plan.saving.total, done },
    categories: sortCats(all).slice(0, 5), categoriesAll: all, categoriesTotal: all.length,
    streak: streakFb(store, plan, now), _fb: true,
  };
  sum.tip = tipFb(store, sum, now);
  return sum;
}
/** Trang chủ chỉ gọi hàm này: store.homeSummary (Gói Lõi) hoặc bản dự phòng. */
export function homeSummaryOf(store, now = new Date()) {
  if (has(store, 'homeSummary')) {
    try { const s = store.homeSummary(now); if (s && s.plan) return s; } catch (e) { console.warn('homeSummary', e); }
  }
  return homeSummaryFb(store, now);
}
/** Danh sách khoản đầy đủ (dùng cho #/budgets). */
export function categoryPlanOf(store, ym, now = new Date()) {
  if (has(store, 'categoryPlan')) { try { const r = store.categoryPlan(ym, { now }); if (Array.isArray(r)) return r; } catch (e) { console.warn('categoryPlan', e); } }
  const plan = has(store, 'budgetPlan') ? (() => { try { return store.budgetPlan(ym, { now }); } catch { return null; } })() || budgetPlanFb(store, ym, now) : budgetPlanFb(store, ym, now);
  return categoryPlanFb(store, plan, now);
}
export function budgetPlanOf(store, ym, now = new Date()) {
  if (has(store, 'budgetPlan')) { try { const p = store.budgetPlan(ym, { now }); if (p) return p; } catch (e) { console.warn('budgetPlan', e); } }
  return budgetPlanFb(store, ym, now);
}
export { sortCats };

// ================================================================ Màn hình
// Bản 2.14 (tối giản): Trang chủ = nhập + tuần/tháng đã tiêu + % hạn mức. Mọi khối chi tiết chuyển sang #/month ("Tháng này").
/** Trang chủ. */
export function render(root, ctx) { return renderDash(root, ctx, 'home'); }
/** Trang "Tháng này" (#/month): Hôm nay · Theo khoản · Cần xác nhận · Sắp tới · Để dành · Gần đây. */
export function renderMonth(root, ctx) { return renderDash(root, ctx, 'month'); }

function renderDash(root, ctx, MODE) {
  const { store, ui } = ctx;
  const IS_HOME = MODE === 'home';
  root.classList.add('home', IS_HOME ? 'home--min' : 'mo');
  // tải sẵn luồng ghi nhận để mở nhanh (giữ được "cú chạm" cho mic trên Safari)
  import('./capture.js').catch(() => {});

  if (!bootDone) {
    bootDone = true;
    try { if (has(store, 'runAutoLog')) store.runAutoLog(); } catch (e) { console.warn('runAutoLog', e); }
    try {
      if (has(store, 'snapshotMonth') && has(store, 'snapshots')) {
        const d = new Date(); const prev = new Date(d.getFullYear(), d.getMonth() - 1, 1);
        const key = `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}`;
        if (!store.snapshots()[key] && store.transactions({ to: ymd(new Date(d.getFullYear(), d.getMonth(), 0)) }).length) store.snapshotMonth(key);
      }
    } catch (e) { console.warn('snapshot', e); }
  }

  let H = null;   // homeSummary của lần vẽ gần nhất (sheet Kế hoạch tháng dùng lại)
  let TL = null;  // payTimeline của lần vẽ gần nhất (sheet "Từ nay tới kỳ lương sau")

  // ---------------------------------------------------------------- gợi ý phụ khi không có gợi ý số (tổng kết, dọn sổ, hồ sơ, sao lưu)
  function pickTip(now) {
    const s = store.settings();
    const snoozed = (k) => (has(store, 'isSnoozed') ? store.isSnoozed(k, now) : false);
    if (s.reports?.monthly && now.getDate() <= 3) {
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const key = `home-tip:month:${prev.getFullYear()}-${pad(prev.getMonth() + 1)}`;
      if (!snoozed(key) && store.transactions({ from: ymd(prev), to: ymd(new Date(now.getFullYear(), now.getMonth(), 0)) }).length) {
        return { key, icon: '🗓️', text: `Tổng kết ${monthLabel(ymd(prev).slice(0, 7)).toLowerCase()} đã sẵn sàng.`, action: { label: 'Xem', href: '#/reports?period=month&offset=-1' } };
      }
    }
    if (s.reports?.weekly && now.getDay() === 1) {
      const key = `home-tip:week:${ymd(now)}`;
      if (!snoozed(key) && store.transactions({ from: ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7)) }).length >= 3) {
        return { key, icon: '📊', text: 'Đã có tổng kết tuần trước. Xem qua để tuần này chi tiêu chủ động hơn.', action: { label: 'Xem', href: '#/reports?period=week&offset=-1' } };
      }
    }
    const miss = store.transactions({ from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), missing: 'necessity' }).filter((t) => t.categoryId !== 'tiet-kiem').length;
    if (miss >= 5 && !snoozed('home-tip:review')) return { key: 'home-tip:review', icon: '🧹', text: `Có ${miss} khoản chi chưa đánh dấu mức độ cần thiết. Bổ sung để báo cáo sát hơn.`, action: { label: 'Bổ sung', href: '#/history?review=1&missing=necessity' } };
    if (has(store, 'profileCompletion')) {
      const pc = store.profileCompletion();
      if (pc.pct < 80) {
        const item = pc.items.filter((i) => !i.done && !snoozed(i.key)).sort((a, b) => b.weight - a.weight)[0];
        if (item) return { key: item.key, icon: '🧩', text: `Hoàn thiện hồ sơ ${pc.pct}%: ${item.why}`, action: { label: 'Thêm', href: item.route } };
      }
    }
    const every = Number(s.reminders?.backupEveryDays) || 30;
    const last = has(store, 'meta') ? store.meta().lastBackupAt : null;
    const first = store.transactions().slice(-1)[0]?.date;
    const since = last ? (now - new Date(last)) / 86400000 : first ? (now - new Date(first)) / 86400000 : 0;
    if (since >= every && !snoozed('home-tip:backup')) return { key: 'home-tip:backup', icon: '💾', text: last ? `Đã ${Math.floor(since)} ngày chưa sao lưu dữ liệu.` : 'Dữ liệu chỉ nằm trên máy này. Sao lưu lần đầu nhé.', action: { label: 'Sao lưu', href: '#/settings' } };
    return null;
  }

  // ---------------------------------------------------------------- vẽ
  // Màn đầu (không cuộn): lời chào · thẻ Hôm nay · 3 ô · tối đa 1 dòng thông báo · khu ghi. Cuộn: Theo khoản · Sắp tới · Gần đây · Thị trường.
  let NOTES = [];  // mọi thông báo của lần vẽ gần nhất (nút chuông "Gợi ý" mở sheet)
  function draw() {
    const now = new Date();
    const ym = ymd(now).slice(0, 7);
    const s = store.settings();
    const name = (s.name || '').trim();
    const allTx = store.transactions();
    const noTx = !allTx.length;
    let h;
    try { h = homeSummaryOf(store, now); } catch (e) { console.error('homeSummary', e); h = null; }
    H = h;
    const status = h?.status || 'no-income';
    const blank = noTx && status === 'no-income';   // chưa giao dịch + chưa thu nhập: chỉ dạy ghi và mời nhập thu nhập

    // Việc cần bấm (quá hạn, hôm nay, thu trễ, đáo hạn)
    const daysBefore = Number(s.reminders?.daysBefore ?? 2);
    let upcoming = [];
    try { upcoming = upcomingOf(store, { days: daysBefore, now }); } catch (e) { console.warn(e); }
    const extraDue = [...overdueIncomeRows(now), ...maturityRows(now)];
    upcoming = [...extraDue, ...upcoming.filter((u) => !extraDue.some((x) => x.kind === 'late-in' && x.source.id === u.source.id && x.due === u.due))];
    const overdue = upcoming.filter((u) => u.status === 'qua-han' || u.status === 'tre').length;
    // PAYCYCLE_YCPT §4: "Sắp tới" (dòng thời gian tới ngày nhận lương); khi có thì "Cần xác nhận" chỉ giữ việc cần bấm
    let tl = null;
    try { tl = has(store, 'payTimeline') ? store.payTimeline({ now }) : null; } catch (e) { console.warn('payTimeline', e); }
    const showTl = !!tl && (tl.items.length > 0 || !!tl.reserve);
    TL = tl;
    if (showTl) upcoming = upcoming.filter((u) => u.kind === 'late-in' || u.kind === 'maturity' || u.daysLeft <= 0);
    const wfs = noTx ? [] : windfallsOf(ym, now);
    try { if ('setAppBadge' in navigator) { if (overdue) navigator.setAppBadge(overdue); else navigator.clearAppBadge?.(); } } catch { /* bỏ qua */ }

    NOTES = blank ? [] : collectNotes(h, now, { tl, wfs, noTx, upcoming });
    const recent = allTx.slice(0, 3);
    const demo = has(store, 'isDemo') && store.isDemo();

    const pieces = IS_HOME ? homeHTML() : monthHTML();
    function homeHTML() {
      // Trang chủ tối giản: đầu trang · MỘT thẻ tháng/tuần · (tuỳ chọn) MỘT dòng gấp · khu NHẬP
      const urgent = blank ? null : urgentOf(h, now, { tl, upcoming });
      return `
      ${demo ? `<div class="banner banner--brand home-strip" role="status"><span class="banner__msg">Đang xem dữ liệu mẫu</span><button type="button" class="banner__action" data-exit-demo>Thoát</button></div>` : ''}
      ${storageStripHTML()}
      <header class="home-head">
        <div class="home-head__text">
          <p class="home-hello">${escapeHTML(greeting(now))}${name ? `, <b>${escapeHTML(name)}</b>` : ''}</p>
          <p class="home-date">${WD[now.getDay()]}, ${pad(now.getDate())}/${pad(now.getMonth() + 1)}</p>
        </div>
        ${blank ? '' : `<button type="button" class="icon-btn home-bell" data-notes aria-label="Gợi ý${NOTES.length ? ` (${NOTES.length})` : ''}">${ui.icon('bell', 22)}${NOTES.length ? `<span class="home-bell__n" aria-hidden="true">${NOTES.length > 9 ? '9+' : NOTES.length}</span>` : ''}</button>`}
        <a class="icon-btn" href="#/settings" aria-label="Cài đặt">${ui.icon('settings', 22)}</a>
      </header>
      ${sumCardHTML(h, now, allTx)}
      ${urgent ? urgentHTML(urgent) : ''}
      ${bigCaptureHTML(noTx)}`;
    }
    function monthHTML() {
      const p = h?.plan;
      const range = p && p.payday && p.from && p.to ? `${dm(p.from)}–${dm(p.to)}` : monthLabel(ym);
      const dl = Number(h?.month?.daysLeft ?? h?.today?.daysLeft ?? 0);
      return `
      <header class="page-head mo-head">
        <a class="icon-btn" href="#/home" aria-label="Về Trang chủ">${ui.icon('back', 20)}</a>
        <div class="mo-head__t"><h1>Tháng này</h1><p class="mo-head__sub">${escapeHTML(range)}${dl > 0 && status !== 'no-income' ? ` · còn ${dl} ngày` : ''}</p></div>
        ${blank ? '' : `<button type="button" class="icon-btn home-bell" data-notes aria-label="Gợi ý${NOTES.length ? ` (${NOTES.length})` : ''}">${ui.icon('bell', 22)}${NOTES.length ? `<span class="home-bell__n" aria-hidden="true">${NOTES.length > 9 ? '9+' : NOTES.length}</span>` : ''}</button>`}
      </header>
      <h2 class="section-title mo-sec">Hôm nay</h2>
      ${blank ? blankHTML() : heroHTML(h, now)}
      ${upcoming.length ? `
      <section class="home-sec-wrap" id="mo-due" aria-label="Cần xác nhận">
        <div class="home-sec"><h2 class="section-title">Cần xác nhận</h2>
          ${upcoming.length >= 3 ? `<a class="home-link" href="#/recurring">Xem tất cả (${upcoming.length}) ${ui.icon('chevron', 14)}</a>` : ''}</div>
        <div class="card card--flush home-due"><ul class="list">${upcoming.slice(0, 4).map((u) => (u.kind === 'late-in' ? lateHTML(u) : u.kind === 'maturity' ? maturityHTML(u) : dueHTML(u))).join('')}</ul></div>
      </section>` : ''}
      ${!blank && status !== 'no-income' ? catsHTML(h, { all: true }) : ''}
      ${showTl ? timelineHTML(tl) : ''}
      ${!blank && h ? saveHTML(h) : ''}
      ${recent.length ? `
      <section aria-label="Gần đây">
        <div class="home-sec"><h2 class="section-title">Gần đây</h2>
          <a class="home-link" href="#/history">Lịch sử ${ui.icon('chevron', 14)}</a></div>
        <div class="card card--flush home-recent"><ul class="list">${recent.map(rowHTML).join('')}</ul></div>
      </section>` : ''}
      <a class="mo-foot" href="#/reports">Xem báo cáo tháng ${ui.icon('chevron', 14)}</a>`;
    }
    root.innerHTML = pieces;

    // ---- sự kiện
    root.querySelectorAll('[data-cap]').forEach((b) => b.addEventListener('click', () => { ui.vibrate(8); ui.emit('capture:open', b.dataset.cap); }));
    root.querySelectorAll('[data-tx]').forEach((b) => b.addEventListener('click', async () => {
      const tx = has(store, 'transaction') ? store.transaction(b.dataset.tx) : store.transactions().find((t) => t.id === b.dataset.tx);
      if (!tx) return;
      try { (await import('./capture.js')).openEditor(ctx, tx); } catch (e) { console.error(e); ui.toast('Chưa mở được khoản này', { type: 'err' }); }
    }));
    const hero = root.querySelector('[data-hero]');
    hero?.addEventListener('click', (e) => { if (!e.target.closest('a')) openPlan(); });
    hero?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPlan(); } });
    root.querySelector('[data-plan]')?.addEventListener('click', (e) => { e.preventDefault(); openPlan(); });
    root.querySelector('[data-manual]')?.addEventListener('click', manualBudget);
    root.querySelectorAll('[data-tl-all]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); openTimeline(); }));
    root.querySelectorAll('[data-paid]').forEach((b) => b.addEventListener('click', () => (b.dataset.in ? markReceived(b.dataset.paid, b.dataset.due) : markPaid(b.dataset.paid, b.dataset.due))));
    root.querySelectorAll('[data-more]').forEach((b) => b.addEventListener('click', () => (b.dataset.in ? incomeMenu(b.dataset.more, b.dataset.due) : dueMenu(b.dataset.more, b.dataset.due))));
    root.querySelectorAll('[data-late]').forEach((b) => b.addEventListener('click', () => lateAction(b.dataset.late, b.dataset.id, b.dataset.due)));
    root.querySelectorAll('[data-mature]').forEach((b) => b.addEventListener('click', async () => {
      try { (await import('./capture.js')).openMaturity(ctx, b.dataset.mature); } catch (e) { console.error(e); }
    }));
    root.querySelectorAll('[data-notes], [data-note-open]').forEach((b) => b.addEventListener('click', () => openNotes()));
    const sumCard = root.querySelector('[data-sum]');
    sumCard?.addEventListener('click', (e) => { if (!e.target.closest('a, button')) ctx.navigate('month'); });
    sumCard?.addEventListener('keydown', (e) => { if (e.target === sumCard && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ctx.navigate('month'); } });
    root.querySelector('[data-setup]')?.addEventListener('click', setupLimit);
    root.querySelector('[data-urgent]')?.addEventListener('click', (e) => { e.preventDefault(); urgentRun?.(); });
    root.querySelector('[data-env-move]')?.addEventListener('click', () => pickEnvMove(H));
    root.querySelector('[data-exit-demo]')?.addEventListener('click', () => {
      try { store.exitDemo(); ui.toast('Đã thoát dữ liệu mẫu'); ctx.navigate(store.settings().onboarded ? 'home' : 'onboarding'); } catch (e) { console.warn(e); }
    });

    const heroEl = root.querySelector('[data-hero-amt]');
    if (heroEl) { const v = Number(heroEl.dataset.v); countUp(heroEl, lastHero, v, heroEl.dataset.prefix || ''); lastHero = v; }
  }

  // ---------------------------------------------------------------- Thông báo: gom một chỗ, Trang chủ chỉ hiện 1 dòng (cái quan trọng nhất)
  /** → [{ key, rank, tone: 'over'|'warn'|'info', icon, short (≤ 1 dòng), text (đầy đủ, trong sheet), acts: [{ label, run, primary }], dismiss?, dismissLabel? }] */
  function collectNotes(h, now, { tl, wfs, noTx, upcoming = [] }) {
    const out = [];
    // 0) khoản cần xác nhận (quá hạn, hôm nay, thu trễ, đáo hạn): danh sách đầy đủ ở trang Tháng này
    const dueNow = upcoming.filter(isDueNow);
    if (dueNow.length) {
      const one = dueNow.length === 1 ? dueName(dueNow[0]) : '';
      out.push({ key: 'due-now', rank: 95, tone: 'warn', icon: '🔔', short: one ? `${one} cần xác nhận hôm nay` : `${dueNow.length} khoản cần xác nhận`,
        text: one ? `${one} cần xác nhận hôm nay. Bấm "Đã trả" hoặc "Đã nhận" để sổ khớp với thực tế.` : `Có ${dueNow.length} khoản định kỳ cần xác nhận (đến hạn hoặc quá hạn). Bấm "Đã trả" hoặc "Đã nhận" để sổ khớp với thực tế.`,
        acts: [{ label: 'Xem', primary: true, run: () => ctx.navigate('month?focus=due') }] });
    }
    const status = h?.status || 'no-income';
    // 1) sắp thiếu tiền trả khoản cố định
    if (tl?.firstShort) {
      const f = tl.firstShort, gap = r1k(-f.balance) || 1000;
      out.push({ key: 'tl-short', rank: 100, tone: 'warn', icon: '⚠️', short: `Ngày ${dm(f.date)} có thể thiếu ${moneyShort(gap)} để trả ${f.name}`,
        text: `Ngày ${dm(f.date)} có thể thiếu khoảng ${moneyText(gap)} để trả ${f.name}. Nên để riêng từ bây giờ, hoặc dời những khoản chưa gấp sang sau.`,
        acts: [{ label: 'Xem lịch chi', run: openTimeline, primary: true }] });
    }
    // 2) cảnh báo theo khoản (FLEX_ENVELOPES_YCPT §7)
    const a = status !== 'no-income' ? h?.envAlert : null;
    if (a) {
      const unit = a.window === 'period' ? 'tháng này' : 'tuần này';
      const nm = a.name || 'Khoản này';
      const short = a.level === 'over' ? `${nm} ${unit} đã vượt ${moneyShort(a.over)}`
        : a.level === 'pace' ? `${nm} đang chi nhanh hơn dự tính` : `${nm} ${unit} chỉ còn ${moneyShort(Math.max(0, a.left))}`;
      out.push({ key: `env:${a.key}`, rank: { over: 90, 90: 80, 70: 40, pace: 30 }[a.level] || 30, tone: a.level === 'over' ? 'over' : 'warn', icon: a.icon || '⚠️', short, text: a.text,
        acts: [{ label: 'Chuyển từ khoản khác', primary: true, run: async () => { try { (await import('./budgets.js')).openEnvMove(ctx, a.id); } catch (err) { console.error(err); } } }],
        dismiss: () => { if (has(store, 'markEnvAlert')) store.markEnvAlert(a.key, 'dismissed'); }, dismissLabel: 'Ẩn' });
    }
    // 3) thu thêm chưa chia (INCOME_V2_CB_SPEC §2.4)
    if (wfs.length) {
      const w = wfs[0];
      const parts = (w.suggested || []).filter((p) => p.amount > 0);
      out.push({ key: 'wf', rank: 70, tone: 'info', icon: '🎁', short: `Vừa nhận ${wfName(w)} ${moneyShort(w.amount)}, chia thế nào?`,
        text: `Vừa nhận ${wfName(w)} ${moneyShort(w.amount)}.${parts.length ? ` Gợi ý: ${parts.map((p) => `${partLabel(p)} ${moneyShort(p.amount)}`).join(' · ')}.` : ''}${wfs.length > 1 ? ` Còn ${wfs.length - 1} khoản thu thêm khác chưa chia.` : ''}`,
        acts: [{ label: 'Chia như gợi ý', primary: true, run: () => allocate(w, w.suggested) }, { label: 'Sửa', run: () => editAllocation(w) }],
        dismiss: () => deferWf(w), dismissLabel: 'Để sau' });
    }
    // 4) gợi ý có số của store (homeTip) → gợi ý phụ (tổng kết, dọn sổ, hồ sơ, sao lưu)
    let tip = h?.tip || null;
    const tipKey = (k) => (String(k).startsWith('home-tip:') ? k : `home-tip:${k}`);
    if (tip && has(store, 'isSnoozed') && store.isSnoozed(tipKey(tip.key), now)) tip = null;
    if (tip && /^home-tip:(no-income|short)/.test(tipKey(tip.key))) tip = null;            // thẻ Hôm nay đã nói
    if (tip && a && /:cat-(over|hot|warn):/.test(`${tipKey(tip.key)}:`)) tip = null;        // đã có cảnh báo theo khoản
    let tipRank = 35;
    if (tip) { const k = tipKey(tip.key); tipRank = /flex-over/.test(k) ? 85 : /cat-over/.test(k) ? 60 : /cat-warn/.test(k) ? 45 : 35; }
    if (!tip && !noTx) { tip = pickTip(now); tipRank = 20; }
    if (tip) {
      const t = tip, text = t.text || t.title || '';
      const act = t.action;
      const kinds = ['move', 'move-budget', 'save-surplus', 'reduce-saving'];
      const acts = !act ? [] : act.href ? [{ label: act.label || 'Xem', primary: true, run: () => { location.hash = act.href; } }]
        : kinds.includes(act.kind) && (!act.kind.startsWith('move') || has(store, 'moveBudget')) ? [{ label: act.label || 'Làm ngay', primary: true, run: () => tipAction(act) }] : [];
      out.push({ key: tipKey(t.key), rank: tipRank, tone: tipRank >= 60 ? 'warn' : 'info', icon: t.icon || '💡', short: firstSentence(text), text, acts,
        dismiss: () => { if (has(store, 'snooze')) store.snooze(tipKey(t.key), 7); ui.toast('Đã ẩn gợi ý này 7 ngày'); }, dismissLabel: 'Ẩn 7 ngày' });
    }
    // 5) dòng động lực tiết kiệm (SAVINGS_CELEBRATE_YCPT §4)
    const nd = nudgeNote(now);
    if (nd) out.push(nd);
    return out.sort((x, y) => y.rank - x.rank);
  }
  const firstSentence = (t) => { const m = String(t).match(/^.*?[.?!](?=\s|$)/); return (m ? m[0] : String(t)).replace(/[.]$/, ''); };
  function nudgeNote(now) {
    if (!CELEBRATE_ENABLED) return null;
    if (store.settings().savingsNudge === false || !has(store, 'savingsForecast')) return null;
    let f = null; try { f = store.savingsForecast(now); } catch (e) { console.warn('savingsForecast', e); }
    if (!f || f.dismissed || !f.info) return null;
    const nl = nudgeLine(f, now);
    if (!nl) return null;
    const text = fillCopy(NUDGE_LINES[nl.idx] || '', nl.vars);
    return { key: `nudge:${f.ym}`, rank: 25, tone: 'info', icon: f.info.emoji || '🐷', short: firstSentence(text), text, acts: [],
      dismiss: () => { if (has(store, 'dismissSavingsNudge')) store.dismissSavingsNudge(f.ym); }, dismissLabel: PRAISE_COPY.nudgeHide || 'Ẩn' };
  }
  function openNotes() {
    const box = document.createElement('div');
    box.className = 'home-notes';
    box.innerHTML = NOTES.length ? `<ul class="home-notes__list">${NOTES.map((n, i) => `<li class="home-notes__item is-${n.tone}">
        <span class="home-notes__ic" aria-hidden="true">${escapeHTML(n.icon)}</span>
        <div class="home-notes__main"><p class="home-notes__t">${escapeHTML(n.text || n.short)}</p>
          ${n.acts.length || n.dismiss ? `<div class="home-notes__acts">${n.acts.map((x, j) => `<button type="button" class="btn ${x.primary ? 'btn--soft' : 'btn--outline'} btn--sm" data-na="${i}:${j}">${escapeHTML(x.label)}</button>`).join('')}
            ${n.dismiss ? `<button type="button" class="btn btn--ghost btn--sm" data-nd="${i}">${escapeHTML(n.dismissLabel || 'Ẩn')}</button>` : ''}</div>` : ''}</div>
      </li>`).join('')}</ul>` : '<p class="home-notes__empty">Chưa có gợi ý nào. Kipi sẽ báo ở đây khi có điều cần chú ý.</p>';
    const sh = ui.sheet({ title: NOTES.length ? `Gợi ý (${NOTES.length})` : 'Gợi ý', content: box });
    box.querySelectorAll('[data-na]').forEach((b) => b.addEventListener('click', () => {
      const [i, j] = b.dataset.na.split(':').map(Number);
      sh.close(); NOTES[i]?.acts[j]?.run();
    }));
    box.querySelectorAll('[data-nd]').forEach((b) => b.addEventListener('click', () => { const n = NOTES[Number(b.dataset.nd)]; sh.close(); n?.dismiss?.(); }));
  }

  // ---------------------------------------------------------------- Trang chủ tối giản (2.14)
  /** Mức trạng thái theo % đã dùng: xanh < 85% · vàng 85–100% · đỏ > 100%. */
  const lvlOf = (spent, budget) => (!(budget > 0) ? '' : spent > budget ? 'is-over' : spent / budget >= 0.85 ? 'is-warn' : 'is-ok');
  const pctOf = (spent, budget) => (budget > 0 ? Math.round((spent / budget) * 100) : 0);
  /** MỘT thẻ: "Tháng này đã tiêu" số to · "/ hạn mức · %" · thanh; dưới là "Tuần này" một dòng có thanh mảnh. Chạm → #/month. */
  function sumCardHTML(h, now, allTx) {
    const st = h?.status || 'no-income';
    const p = h?.plan || {};
    const range = p.payday && p.from && p.to ? `${dm(p.from)}–${dm(p.to)}` : '';
    const mSpent = Math.round(Number(h?.month?.spent) || 0);
    const mBud = Math.round(Number(h?.month?.budget) || 0);
    const chev = `<span class="hm-sum__go" aria-hidden="true">${range ? `<span>${range}</span>` : ''}${ui.icon('chevron', 16)}</span>`;
    const head = `<div class="hm-sum__top"><p class="hm-sum__label">Tháng này đã tiêu</p>${chev}</div>`;
    // Chưa có thu nhập / hạn mức (hoặc thu nhập chưa đủ cho khoản cố định): chỉ số đã tiêu + nút thiết lập
    if (st === 'no-income' || !(mBud > 0)) {
      const short = st === 'short';
      return `<section class="card card--hero hm-sum hm-sum--setup" data-sum role="link" tabindex="0" aria-label="Tháng này đã tiêu ${moneyShort(mSpent)}. Chạm để xem chi tiết tháng">
        ${head}
        <p class="hm-sum__amt money">${moneyShort(mSpent)}</p>
        ${short ? `<p class="hm-sum__note">Thu nhập tháng này chưa đủ cho khoản cố định và để dành, còn thiếu ${moneyShort(p.shortBy)}</p>` : ''}
        <button type="button" class="btn btn--sm hm-sum__setup" data-setup>${short ? 'Xem lại hạn mức' : 'Thiết lập hạn mức'}</button>
      </section>`;
    }
    const mPct = pctOf(mSpent, mBud);
    const mLvl = lvlOf(mSpent, mBud);
    const w = h.week || {};
    const wSpent = Math.round(Number(w.spent) || 0), wBud = Math.round(Number(w.budget) || 0);
    const wPct = pctOf(wSpent, wBud);
    const wLvl = lvlOf(wSpent, wBud);
    const bar = (pct, lvl, cls, label) => `<div class="${cls} ${lvl}" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, pct)}"><span style="width:${Math.min(100, Math.max(pct > 0 ? 2 : 0, pct))}%"></span></div>`;
    const lvlWord = (l) => (l === 'is-over' ? ', đã vượt hạn mức' : l === 'is-warn' ? ', sắp chạm hạn mức' : '');
    const aria = `Tháng này đã tiêu ${moneyShort(mSpent)} trên ${moneyShort(mBud)}, ${mPct}%${lvlWord(mLvl)}. Tuần này ${moneyShort(wSpent)}${wBud > 0 ? `, ${wPct}%${lvlWord(wLvl)}` : ''}. Chạm để xem chi tiết tháng`;
    return `<section class="card card--hero hm-sum ${mLvl}" data-sum role="link" tabindex="0" aria-label="${escapeHTML(aria)}">
      ${head}
      <p class="hm-sum__amt money" aria-hidden="true"><b>${moneyShort(mSpent)}</b><span class="hm-sum__of">/ ${moneyShort(mBud)} · <span class="hm-sum__pct">${mPct}%</span></span></p>
      ${bar(mPct, mLvl, 'hm-sum__bar', 'Phần trăm hạn mức tháng đã dùng')}
      ${wBud > 0 || wSpent > 0 ? `<div class="hm-sum__wk ${wLvl}" aria-hidden="true">
        <span class="hm-sum__wkl">Tuần này</span>
        <span class="hm-sum__wkv money"><b>${moneyShort(wSpent)}</b>${wBud > 0 ? ` · <span class="hm-sum__pct">${wPct}%</span>` : ''}</span>
        ${wBud > 0 ? bar(wPct, wLvl, 'hm-sum__wkbar', 'Phần trăm hạn mức tuần đã dùng') : ''}
      </div>` : ''}
    </section>`;
  }
  /** Khu NHẬP ở giữa màn: nút mic lớn + 3 nút nhỏ Gõ · Ảnh · Dán. */
  function bigCaptureHTML(noTx) {
    const b = (cap, icon, label, aria) => `<button type="button" class="hm-cap__alt" data-cap="${cap}" aria-label="${aria}"><span aria-hidden="true">${ui.icon(icon, 18)}</span>${label}</button>`;
    return `<section class="hm-cap" aria-label="Ghi khoản chi">
      <button type="button" class="hm-cap__mic" data-cap="voice">
        <span class="hm-cap__ring" aria-hidden="true"></span>
        <span class="hm-cap__core" aria-hidden="true">${ui.icon('mic', 34)}</span>
        <span class="hm-cap__t">Chạm để nói khoản chi</span>
        <span class="hm-cap__s">${noTx ? 'Thử nói “Ăn phở 45k”' : 'Nói liền nhiều khoản cũng được'}</span>
      </button>
      <div class="hm-cap__alts">${b('text', 'keyboard', 'Gõ', 'Gõ khoản chi')}${b('photo', 'image', 'Ảnh', 'Ảnh hoá đơn')}${b('paste', 'paste', 'Dán', 'Dán tin nhắn')}</div>
    </section>`;
  }
  /** MỘT dòng gấp (chỉ khi có): sắp thiếu tiền trả khoản cố định > khoản cần xác nhận hôm nay/quá hạn. Còn lại vào chuông. */
  let urgentRun = null;
  function isDueNow(u) { return u.kind === 'late-in' || u.status === 'qua-han' || u.status === 'tre' || (u.kind === 'maturity' ? u.daysLeft <= 0 : Number(u.daysLeft) <= 0); }
  function dueName(u) { return u.kind === 'maturity' ? (u.source?.name || 'Sổ tiết kiệm') : (u.source?.name || (u.kind === 'in' || u.kind === 'late-in' ? 'Khoản thu' : 'Khoản chi')); }
  function urgentOf(h, now, { tl, upcoming }) {
    urgentRun = null;
    if (tl?.firstShort) {
      const f = tl.firstShort, gap = r1k(-f.balance) || 1000;
      urgentRun = openTimeline;
      return { tone: 'warn', icon: '⚠️', text: `Ngày ${dm(f.date)} có thể thiếu ${moneyShort(gap)} để trả ${f.name}` };
    }
    const dueNow = upcoming.filter(isDueNow);
    if (dueNow.length) {
      urgentRun = () => ctx.navigate('month?focus=due');
      const late = dueNow.some((u) => u.status === 'qua-han' || u.status === 'tre' || u.kind === 'late-in' || u.daysLeft < 0);
      return { tone: late ? 'warn' : 'info', icon: '🔔', text: dueNow.length === 1 ? `${dueName(dueNow[0])} cần xác nhận${late ? '' : ' hôm nay'}` : `${dueNow.length} khoản cần xác nhận` };
    }
    return null;
  }
  function urgentHTML(u) {
    return `<button type="button" class="hm-urgent is-${u.tone}" data-urgent>
      <span class="hm-urgent__ic" aria-hidden="true">${escapeHTML(u.icon)}</span><span class="hm-urgent__t">${escapeHTML(u.text)}</span>${ui.icon('chevron', 14)}</button>`;
  }
  /** Chưa có thu nhập/hạn mức: chọn cách đặt hạn mức tháng. */
  function setupLimit() {
    if (H?.status === 'short') { openPlan(); return; }
    const s = ui.sheet({ title: 'Thiết lập hạn mức', content: `<p class="hm-setup__lead">Kipi cần biết tháng này nhà mình tiêu được bao nhiêu để tính % hạn mức.</p>
      <div class="sheet__actions">
        <a class="btn btn--primary btn--block" href="#/profile?section=incomes" data-go>Nhập thu nhập hằng tháng</a>
        <button type="button" class="btn btn--outline btn--block" data-manual2>Nhập thẳng ngân sách tháng</button>
      </div>
      <p class="hint hm-setup__hint">Nhập thu nhập: Kipi trừ khoản cố định và để dành, phần còn lại là tiền tiêu trong tháng.</p>` });
    s.body.querySelector('[data-go]').addEventListener('click', () => s.close());
    s.body.querySelector('[data-manual2]').addEventListener('click', () => { s.close(); manualBudget(); });
  }
  /** Trang Tháng này: "Để dành tháng này" (chuyển từ ô Để dành của Trang chủ cũ). */
  function saveHTML(h) {
    const saving = h.saving || {};
    const planned = Number(saving.planned) || 0, done = Number(saving.done) || 0;
    if (!planned && !done) return `<section class="home-sec-wrap" aria-label="Để dành tháng này">
      <div class="home-sec"><h2 class="section-title">Để dành tháng này</h2></div>
      <a class="card mo-save" href="#/goals"><span class="mo-save__t">Chưa đặt mục tiêu để dành</span><span class="mo-save__go">Đặt mục tiêu ${ui.icon('chevron', 14)}</span></a></section>`;
    let val, of, pct = null, later = false;
    if (saving.fromStart && planned > 0 && done <= 0 && saving.nextFrom) { val = moneyShort(planned); of = `từ ${dm(saving.nextFrom)}`; later = true; }
    else {
      const goal = saving.fromStart && saving.plannedPeriod ? saving.plannedPeriod : planned;
      val = `${moneyShort(done)}${goal > 0 && done >= goal ? ' ✓' : ''}`; of = goal ? `/ ${moneyShort(goal)}` : ''; pct = goal ? Math.min(100, (done / goal) * 100) : null;
    }
    return `<section class="home-sec-wrap" aria-label="Để dành tháng này">
      <div class="home-sec"><h2 class="section-title">Để dành tháng này</h2><a class="home-link" href="#/goals">Mục tiêu ${ui.icon('chevron', 14)}</a></div>
      <a class="card mo-save" href="#/goals" aria-label="${escapeHTML(later ? `Để dành ${val} mỗi tháng, bắt đầu ${of}` : `Để dành ${val} ${of}`)}">
        <span class="mo-save__v money"><b>${val}</b> <small>${of}</small></span>
        ${later ? '<span class="mo-save__s">Tháng này bắt đầu giữa chừng nên để dành tính từ tháng sau</span>' : ''}
        ${pct != null ? `<span class="mo-save__bar" aria-hidden="true"><span style="width:${pct}%"></span></span>` : ''}
      </a></section>`;
  }
  /** "Chuyển tiền giữa khoản": chọn khoản nhận rồi mở sheet chuyển (budgets.openEnvMove). */
  function pickEnvMove(h) {
    const rows = (h?.envelopes?.rows || h?.categoriesAll || []).filter((r) => r.enabled !== false && (r.budget > 0 || r.spent > 0));
    if (!rows.length) return;
    const box = document.createElement('div');
    box.innerHTML = `<p class="hm-setup__lead">Chuyển tiền vào khoản nào?</p><ul class="list mo-pick">${sortCats(rows).map((r) => {
      const v = envNow(r);
      return `<li><button type="button" class="row row--tap" data-to="${escapeHTML(r.categoryId)}"><span class="row__icon" aria-hidden="true">${escapeHTML(r.icon || '•')}</span>
        <span class="row__main"><span class="row__title">${escapeHTML(r.name)}</span><span class="row__sub">${v.left < 0 ? `vượt ${moneyShort(-v.left)}` : `còn ${moneyShort(v.left)}`} ${v.unit}</span></span></button></li>`;
    }).join('')}</ul>`;
    const sh = ui.sheet({ title: 'Chuyển tiền giữa khoản', content: box });
    box.querySelectorAll('[data-to]').forEach((b) => b.addEventListener('click', async () => {
      sh.close();
      try { (await import('./budgets.js')).openEnvMove(ctx, b.dataset.to); } catch (e) { console.error(e); }
    }));
  }

  // ---------------------------------------------------------------- khối 1: Hôm nay (MỘT con số + MỘT dòng phụ; trạng thái bằng màu và thanh)
  function heroHTML(h, now) {
    const { plan, today: g, month } = h;
    const st = h.status;
    const more = `<span class="home-hero__more" aria-hidden="true">Cách tính ${ui.icon('chevron', 14)}</span>`;
    if (st === 'no-income') {
      const spent = Number(g?.spentToday) || 0;
      return `<section class="card card--hero home-hero" aria-label="Hôm nay đã tiêu">
        <p class="home-hero__label">Hôm nay đã tiêu</p>
        <p class="home-hero__amt money" data-hero-amt data-v="${Math.round(spent)}">${money(Math.round(spent))}</p>
        <div class="home-hero__setup-row">
          <a class="home-hero__setup" href="#/profile?section=incomes">Nhập thu nhập để Kipi tính mức mỗi ngày ${ui.icon('chevron', 16)}</a>
          <button type="button" class="home-hero__alt" data-manual>Hoặc nhập ngân sách tháng</button>
        </div>
      </section>`;
    }
    if (st === 'short') {
      return `<section class="card card--hero home-hero is-warn" data-hero role="button" tabindex="0" aria-label="Thu nhập tháng này chưa đủ cho các khoản cố định và phần để dành, còn thiếu ${moneyShort(plan.shortBy)}. Chạm để xem cách tính">
        <div class="home-hero__top"><p class="home-hero__label">Thu nhập tháng này chưa đủ</p>${more}</div>
        <p class="home-hero__amt money" data-hero-amt data-v="${Math.round(plan.shortBy)}">${money(Math.round(plan.shortBy))}</p>
        <p class="home-hero__meta">Thiếu cho cố định ${moneyShort(plan.fixed.total)} và để dành ${moneyShort(plan.saving.total)}</p>
      </section>`;
    }
    const over = g.monthOver > 0;
    const overToday = !over && g.leftToday < 0;
    const amt = over ? g.monthOver : overToday ? -g.leftToday : Math.max(0, g.leftToday);
    const pct = g.cap > 0 ? Math.min(100, (g.spentToday / g.cap) * 100) : g.spentToday > 0 ? 100 : 0;
    const level = over || overToday ? 'is-over' : g.level === 'tight' ? 'is-warn' : '';
    const label = over ? 'Tháng này đã chi quá kế hoạch' : overToday ? 'Hôm nay đã vượt mức' : 'Hôm nay còn tiêu được';
    const sub = over ? `Mức mỗi ngày ${moneyShort(r1k(g.norm))} · ưu tiên khoản thật cần`
      : `Đã tiêu <b>${moneyShort(g.spentToday)}</b> / ${moneyShort(g.cap)} hôm nay`;
    const aria = over ? `Tháng này đã chi quá kế hoạch ${moneyShort(g.monthOver)}` : overToday ? `Hôm nay đã vượt mức ${moneyShort(amt)}` : `Hôm nay còn tiêu được ${money(amt)}`;
    return `<section class="card card--hero home-hero ${level}" data-hero role="button" tabindex="0" aria-label="${escapeHTML(aria)}. Chạm để xem cách tính">
      <div class="home-hero__top"><p class="home-hero__label">${label}</p>${more}</div>
      <p class="home-hero__amt money" data-hero-amt data-v="${Math.round(amt)}">${money(Math.round(amt))}</p>
      <div class="home-hero__bar" role="progressbar" aria-label="Hôm nay đã tiêu so với mức trong ngày" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><span style="width:${pct}%"></span></div>
      <p class="home-hero__meta">${sub}</p>
    </section>`;
  }

  /** Chưa có giao dịch, chưa có thu nhập: không hiện số "nên tiêu" nào (YCPT §3.5). */
  function blankHTML() {
    return `<section class="card home-start" aria-label="Bắt đầu">
      <p class="home-start__t">Nhập thu nhập hằng tháng để Kipi tính mỗi ngày tiêu được bao nhiêu</p>
      <p class="home-start__s">Mất khoảng 30 giây. Chỉ cần lương và các khoản thu đều đặn.</p>
      <div class="home-start__acts">
        <a class="btn btn--soft btn--sm" href="#/profile?section=incomes">Nhập thu nhập</a>
        <button type="button" class="btn btn--ghost btn--sm" data-manual>Nhập ngân sách tháng</button>
      </div>
    </section>`;
  }

  // ---------------------------------------------------------------- khối 3: Theo khoản — 3–4 khoản quan trọng nhất, mỗi khoản 1 dòng
  /** Số của một khoản theo nhịp: Ngày → hôm nay · Tuần → tuần này · Tháng → tháng này. */
  function envNow(c) {
    const cad = c.cadence || 'month';
    if (cad === 'day' && c.today) return { spent: c.today.spent, budget: c.today.cap, left: c.today.left, unit: 'hôm nay' };
    if ((cad === 'week' || cad === 'day') && c.week) return { spent: c.week.spent, budget: c.week.budget, left: c.week.left, unit: 'tuần này' };
    const budget = c.month?.budget ?? c.periodBudget ?? c.budget;
    const spent = c.month?.spent ?? c.spent;
    return { spent, budget, left: budget - spent, unit: 'tháng này' };
  }
  function topEnvelopes(h, n = 4) {
    const rows = (h.envelopes?.rows || h.categoriesAll || h.categories || []).filter((r) => r.enabled !== false && (r.budget > 0 || r.spent > 0));
    const p = h.plan;
    const partial = p.start > (p.from || `${p.ym}-01`);
    const score = (r) => {
      const v = envNow(r);
      const ratio = v.budget > 0 ? v.spent / v.budget : v.spent > 0 ? 2 : 0;
      const quiet = partial && (r.cadence || 'month') === 'month';   // tháng đầu dùng giữa chừng: khoản nhịp Tháng không tính là "gần vượt"
      return (r.alert ? 100 + (r.alert.rank || 0) : 0) + (r.cadence === 'day' ? 50 : 0) + (!quiet && ratio >= 0.85 ? 30 : 0)
        + (r.cadence === 'week' ? 10 : 0) + Math.min(1, ratio) * 5 - (r.categoryId === 'khac' ? 40 : 0);
    };
    return { list: rows.map((r) => [r, score(r)]).sort((a, b) => b[1] - a[1]).slice(0, n).map(([r]) => r), total: h.categoriesTotal || rows.length };
  }
  function catsHTML(h, { all = false } = {}) {
    const { list, total } = topEnvelopes(h, all ? 99 : 4);
    if (!list.length) return '';
    return `<section class="home-cats-wrap" aria-label="Ngân sách theo khoản">
      <div class="home-sec"><h2 class="section-title">Theo khoản</h2>
        <a class="home-link" href="#/budgets">${all ? 'Chỉnh hạn mức' : `Xem tất cả${total > list.length ? ` (${total})` : ''}`} ${ui.icon('chevron', 14)}</a></div>
      <div class="card card--flush home-envs"><ul class="list">${list.map(envRowHTML).join('')}</ul></div>
      ${all && has(store, 'envelopes') ? `<button type="button" class="btn btn--outline btn--block mo-move" data-env-move>Chuyển tiền giữa khoản</button>` : ''}
    </section>`;
  }
  function envRowHTML(c) {
    const v = envNow(c);
    const right = v.left < 0 ? `vượt ${moneyShort(r1k(-v.left) || 1000)}` : v.left < 1000 ? 'vừa hết' : `còn ${moneyShort(r1k(v.left))}`;
    const ratio = v.budget > 0 ? v.spent / v.budget : v.spent > 0 ? 2 : 0;
    const cls = v.left < 0 ? 'is-over' : ratio >= 0.85 ? 'is-warn' : '';
    const cat = store.category?.(c.categoryId);
    const icon = c.icon || cat?.icon || '•';
    const nm = c.name || cat?.name || c.categoryId;
    return `<li><a class="home-env ${cls}" href="#/budgets?cat=${encodeURIComponent(c.categoryId)}" aria-label="${escapeHTML(`${nm}: ${v.unit} ${right}, đã tiêu ${moneyShort(v.spent)} trên ${moneyShort(v.budget)}`)}">
      <span class="home-env__ic" aria-hidden="true">${escapeHTML(icon)}</span>
      <span class="home-env__name">${escapeHTML(nm)}${IS_HOME ? '' : `<small class="home-env__cad">Theo ${(CAD_NAME[c.cadence] || 'Tháng').toLowerCase()}</small>`}</span>
      <span class="home-env__bar" aria-hidden="true"><span style="width:${Math.min(100, ratio * 100)}%"></span></span>
      <span class="home-env__left money">${right}</span>
    </a></li>`;
  }

  // ---------------------------------------------------------------- Nút của gợi ý
  /** Nút của gợi ý: chuyển hạn mức giữa khoản · chuyển phần dư sang để dành (giao dịch de-danh, có hoàn tác) · giảm để dành → sheet Cách tính. */
  function tipAction(a) {
    if (!a) return;
    if (a.kind === 'move' || a.kind === 'move-budget') {
      if (!has(store, 'moveBudget')) return;
      try { store.moveBudget(a.ym || ymd(new Date()).slice(0, 7), a.from, a.to, a.amount); ui.toast(`Đã chuyển ${moneyShort(a.amount)} hạn mức tháng này`, { type: 'ok' }); } catch (e) { console.warn(e); ui.toast('Chưa chuyển được', { type: 'err' }); }
      return;
    }
    if (a.kind === 'save-surplus') {
      const g = (has(store, 'goals') ? store.goals({ status: 'active' }) : [])[0];
      const amount = Math.round(Number(a.amount) / 1000) * 1000;
      if (!(amount > 0)) return;
      try {
        const tx = store.addTransaction({ type: 'de-danh', amount, goalId: g?.id || null, note: 'Để dành phần còn dư của tháng', date: ymd(new Date()), time: null, input: 'text', raw: '' }, { learn: false });
        ui.vibrate(15);
        ui.toast(`Đã để dành ${moneyShort(amount)}${g ? ` vào ${g.title}` : ''}`, { type: 'ok', action: 'Hoàn tác', duration: 5000, onAction: () => store.deleteTransaction(tx.id) });
      } catch (e) { console.warn(e); ui.toast('Chưa ghi được', { type: 'err' }); }
      return;
    }
    if (a.kind === 'reduce-saving') openPlan();
  }
  // ---------------------------------------------------------------- sheet "Cách tính" (FLEX_ENVELOPES_YCPT §2; thay "Kế hoạch tháng" YCPT §4.3)
  const CAD_NAME = { day: 'Ngày', week: 'Tuần', month: 'Tháng' };
  function openPlan() {
    const now = new Date();
    const h = H || homeSummaryOf(store, now);
    const p = h.plan;
    const s = store.settings();
    const mult = Number(s.dailyCapMult) === 2 ? 2 : 1.5;
    const pFrom = p.from || `${p.ym}-01`;
    const pTo = p.to || `${p.ym}-${pad(p.days)}`;
    const fromStart = p.start > pFrom;
    const kName = 'tháng';
    const kFull = p.payday ? `tháng ${dm(pFrom)}–${dm(pTo)}` : `tháng ${Number(p.ym.slice(5))}`;
    const pDays = fromStart ? dayDiff(p.start, pTo) + 1 : p.days;
    const flex0 = (p.flexMonth || 0) - (p.boost || 0);
    const step = (sign, label, val, { why = '', cls = '', href = '', extra = '' } = {}) => `<li class="home-calc__row ${cls}">
      <span class="home-calc__sign" aria-hidden="true">${sign}</span>
      <div class="home-calc__k">${label}${why ? `<small>${why}</small>` : ''}${extra}</div>
      <span class="home-calc__v money">${money(Math.round(val))}</span>
      ${href ? `<a class="home-plan__go" href="${href}" aria-label="Sửa ${escapeHTML(label)}">${ui.icon('chevron', 14)}</a>` : '<span class="home-plan__go" aria-hidden="true"></span>'}
    </li>`;
    const fxItems = (p.fixed.items || []);
    const fxNames = fxItems.slice(0, 3).map((x) => x.name).join(', ') + (fxItems.length > 3 ? '…' : '');
    const svName = p.saving.source === 'goals' ? (p.saving.items.map((x) => x.name).join(', ') || 'mục tiêu') : p.saving.source === 'formula' ? 'phần để dành của công thức chia hũ' : p.saving.total > 0 ? 'số tiền để dành mỗi tháng bạn đặt' : 'chưa đặt mục tiêu để dành';
    const fixedList = fxItems.length ? `<details class="home-plan__fx"><summary>Xem ${fxItems.length} khoản cố định</summary><ul>
      ${fxItems.map((x) => `<li><span>${escapeHTML(x.name)}${x.due ? ` · ${dm(x.due)}` : x.monthly ? '' : ' · góp dần'}</span><span class="money">${moneyShort(x.amount)}</span><span class="home-plan__st ${x.paid ? 'is-paid' : ''}">${x.paid ? 'đã trả' : 'chưa trả'}</span></li>`).join('')}</ul></details>` : '';
    const noInc = h.status === 'no-income';
    // bảng phân bổ cho từng khoản
    let E = h.envelopes;
    if (!E && has(store, 'envelopes')) { try { E = store.envelopes(now); } catch { E = null; } }
    const CR = { day: 0, week: 1, month: 2 };
    const rows = (E?.rows || h.allCategories || h.categoriesAll || []).filter((r) => r.budget > 0 || r.spent > 0)
      .sort((a, b) => (a.categoryId === 'khac') - (b.categoryId === 'khac') || (CR[a.cadence] ?? 2) - (CR[b.cadence] ?? 2) || b.budget - a.budget);
    const presetName = (() => { try { const id = E?.preset; return id === 'habit' ? 'theo thói quen' : `mẫu “${(store.flexPresets?.() || []).find((x) => x.id === id)?.name || 'Lúc cơm nhà, lúc ăn ngoài'}”`; } catch { return 'mẫu gợi ý'; } })();
    const tbl = rows.length ? `<section class="home-calc__alloc" aria-label="Chia tiền tiêu trong tháng cho từng khoản">
      <h3 class="home-calc__h">Chia ${moneyShort(flex0)} cho từng khoản <small>${escapeHTML(presetName)}</small></h3>
      <table class="home-calc__tbl"><thead><tr><th scope="col">Khoản</th><th scope="col">Nhịp</th><th scope="col">%</th><th scope="col">${fromStart ? 'Tháng này' : `Cả ${kName}`}</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td><span aria-hidden="true">${escapeHTML(r.icon || '•')}</span> ${escapeHTML(r.name)}${r.source === 'user' ? ' <small>tự đặt</small>' : ''}</td>
        <td>${CAD_NAME[r.cadence] || 'Tháng'}</td><td class="num">${flex0 > 0 ? Math.round(((r.baseBudget ?? r.budget) / flex0) * 100) : 0}</td>
        <td class="num money">${moneyShort(fromStart ? (r.periodBudget ?? r.budget) : r.budget)}</td></tr>`).join('')}</tbody></table>
      <p class="home-calc__note">Khoản tính theo <b>ngày</b> (ăn uống, cafe): hôm nào tiêu ít, phần còn lại được cộng cho những ngày sau trong tuần. Khoản tính theo <b>tuần</b> bắt đầu lại mỗi thứ Hai. Khoản tính theo <b>tháng</b> tiêu lúc nào cũng được, miễn không vượt hạn mức của tháng.</p>
      <a class="btn btn--outline btn--block" href="#/budgets" data-close>Chia lại theo ý mình</a>
    </section>` : '';
    // PAYCYCLE_YCPT §3.1, §5: kỳ tự theo ngày nhận lương (không mời bật nữa); giai đoạn học thói quen, đủ dữ liệu → đề xuất theo thói quen
    let hs = null;
    try { hs = has(store, 'habitStatus') ? store.habitStatus(now) : null; } catch { hs = null; }
    const habitReadyAsk = hs?.ready && !(has(store, 'meta') && store.meta().habitProposalSeen);
    const box = document.createElement('div');
    box.className = 'home-plan home-calc';
    box.innerHTML = `
      ${noInc ? `<p class="home-plan__empty">Tháng này chưa có thu nhập hằng tháng. Nhập thu nhập để Kipi tính mỗi ngày tiêu được bao nhiêu.</p>
        <a class="btn btn--soft btn--block" href="#/profile?section=incomes" data-close>Nhập thu nhập</a>` : `
      <p class="home-calc__lead">Mỗi tháng, Kipi tách riêng tiền cho các khoản <b>cố định</b> (tiền nhà, điện nước, học phí…) và phần <b>để dành</b>. Số còn lại là tiền tiêu trong tháng, chia đều cho từng ngày.</p>
      <ol class="home-calc__list">
        ${h.status === 'manual' ? step('', 'Ngân sách tháng bạn tự đặt', flex0, { href: '#/budgets', why: 'Chưa có thu nhập hằng tháng nên Kipi dùng số bạn nhập' }) : `
        ${step('', 'Thu nhập hằng tháng', p.incomeBase, { href: '#/profile?section=incomes', why: 'Lương và các khoản thu đều đặn; thưởng, thu nhập thêm tính riêng' })}
        ${step('−', `Khoản cố định trong ${kName} (${fxItems.length} khoản)`, p.fixed.total, { href: '#/recurring', why: fxItems.length ? `Đã để riêng tiền cho ${escapeHTML(fxNames)}, không lấy vào tiền tiêu${p.fixed.fund ? ` · Gồm ${moneyShort(p.fixed.fund)} góp dần cho các khoản đóng theo năm` : ''}` : 'Chưa khai khoản cố định nào', extra: fixedList })}
        ${step('−', 'Để dành kế hoạch', p.saving.total, { href: '#/goals', why: escapeHTML(svName) })}`}
        ${step('=', 'Tiền tiêu trong tháng', flex0, { cls: 'is-total', why: 'Tiền cho ăn uống, đi lại, mua sắm…' })}
        ${fromStart ? step('×', `${pDays}/${p.days} ngày`, Math.round(flex0 * pDays / p.days), { cls: 'is-sub', why: `Bạn bắt đầu dùng Kipi từ ${dm(p.start)}, nên tháng này chỉ tính ${pDays} ngày còn lại` }) : ''}
        ${p.boost ? step('+', 'Thưởng đã chia "Để tiêu"', p.boost, { cls: 'is-sub' }) : ''}
        ${step('÷', `${p.days} ngày = mức mỗi ngày`, r1k(p.dailyNorm), { cls: 'is-sub', why: 'Mức mỗi ngày giữ nguyên trong cả tháng' })}
        ${step('', `Một ngày chi tối đa gấp ${String(mult).replace('.', ',')} lần mức thường`, r1k(p.dailyNorm * mult), { cls: 'is-sub', why: 'Hôm nào tiêu ít, phần còn lại được cộng cho ngày sau, nhưng không ngày nào vượt mức này' })}
      </ol>
      ${h.status === 'short' ? `<p class="home-plan__warn">Thu nhập hằng tháng chưa đủ cho các khoản cố định và phần để dành, còn thiếu ${moneyText(p.shortBy)}. Bạn thử xem lại các khoản cố định hoặc giảm mức để dành.</p>` : ''}
      <div class="home-plan__cap">
        <span class="home-plan__capk">Một ngày tối đa</span>
        <div class="segmented home-plan__seg" role="group" aria-label="Một ngày chi tối đa so với mức mỗi ngày">
          <button type="button" aria-pressed="${mult === 1.5}" data-mult="1.5">1,5×</button>
          <button type="button" aria-pressed="${mult === 2}" data-mult="2">2×</button>
        </div>
      </div>
      ${tbl}`}
      ${hs?.learning ? `<p class="home-plan__learn">🌱 Kipi đang tìm hiểu thói quen chi tiêu của nhà mình (ngày ${hs.day}/${hs.total}). Sau 2 tháng, hạn mức sẽ sát với thực tế hơn.</p>` : ''}
      ${habitReadyAsk ? `<a class="home-plan__learn is-ready" href="#/budgets?habit=1" data-close>✨ Đã đủ 2 tháng dữ liệu. Xem đề xuất hạn mức theo thói quen của nhà mình ${ui.icon('chevron', 14)}</a>` : ''}
      <div class="home-plan__extra">${monthCardHTML(p.ym, now)}${jarsHTML()}</div>`;
    const sh = ui.sheet({ title: `Cách tính tiền tiêu ${p.payday ? `tháng ${dm(pFrom)}–${dm(pTo)}` : monthLabel(p.ym).toLowerCase()}`, content: box });
    box.querySelectorAll('a[href]').forEach((a) => a.addEventListener('click', () => sh.close()));
    box.querySelectorAll('[data-mult]').forEach((b) => b.addEventListener('click', () => {
      store.saveSettings({ dailyCapMult: Number(b.dataset.mult) });
      box.querySelectorAll('[data-mult]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      ui.toast(`Một ngày chi tối đa gấp ${b.textContent.replace('×', '')} lần mức thường`, { type: 'ok' });
    }));
  }

  // ---------------------------------------------------------------- "Từ nay tới kỳ lương sau" (PAYCYCLE_YCPT §4)
  function tlIcon(it) {
    if (it.kind === 'in') { const x = incomeById(it.id); return x?.icon || INCOME_ICON[x?.incomeKind] || '💼'; }
    const r = has(store, 'recurring') ? store.recurring(it.id) : null;
    return r?.icon || store.category?.(it.categoryId)?.icon || '🔁';
  }
  function tlRowHTML(it) {
    const inc = it.kind === 'in';
    const when = it.late ? '<span class="home-tl__flag is-late">quá hạn</span>' : it.daysLeft === 0 ? '<span class="home-tl__flag">hôm nay</span>' : it.remind ? '<span class="home-tl__flag">sắp tới</span>' : '';
    const bal = it.balance == null ? '' : `${it.short ? 'thiếu' : 'còn'} ~${moneyShort(Math.abs(r1k(it.balance)))}`;
    const note = inc ? (it.unsure ? 'chưa chắc, chưa cộng' : !it.counted ? (it.main ? 'bắt đầu tháng mới' : 'đã tính trong tiền của tháng') : '') : '';
    const sub = [when, escapeHTML(bal), note].filter(Boolean).join(' · ');
    const d = toDate(it.date);
    return `<li class="home-tl__row${inc ? ' is-in' : ''}${it.short ? ' is-short' : ''}${it.late ? ' is-late' : ''}">
      <span class="home-tl__date" aria-hidden="true"><b>${d.getDate()}</b><small>th${d.getMonth() + 1}</small></span>
      <span class="home-tl__main"><span class="home-tl__name"><span aria-hidden="true">${escapeHTML(tlIcon(it))}</span> ${escapeHTML(it.name || (inc ? 'Khoản thu' : 'Khoản chi'))}</span>
        ${sub ? `<span class="home-tl__sub">${sub}</span>` : ''}</span>
      <span class="home-tl__amt money${inc ? ' amt-thu' : ''}">${inc ? '+' : '−'}${it.varies ? '~' : ''}${moneyShort(it.amount)}</span>
    </li>`;
  }
  function tlAlertHTML(tl) {
    if (tl.firstShort) return `<p class="home-tl__alert is-warn">⚠️ Ngày ${dm(tl.firstShort.date)} có thể thiếu khoảng ${moneyText(r1k(-tl.firstShort.balance) || 1000)} để trả ${escapeHTML(tl.firstShort.name)}. Nên để riêng từ bây giờ, hoặc dời những khoản chưa gấp sang sau.</p>`;
    const rv = tl.reserve;
    if (rv && rv.amount > 0) {
      const isToday = rv.date === ymd(new Date());
      return `<p class="home-tl__alert">💡 ${isToday ? 'Hôm nay nhận lương' : `Ngày ${dm(rv.date)} nhận lương`}, nhà mình nên để riêng ngay <b class="money">${moneyText(rv.amount)}</b> cho ${rv.count} khoản cố định của tháng${rv.fund > 0 ? `, thêm ${moneyText(rv.fund)} góp dần cho các khoản đóng theo năm` : ''}.</p>`;
    }
    return '';
  }
  /** "Sắp tới" trên Trang chủ: 1 dòng gợi ý để riêng (chạm xem chi tiết) + mỗi mốc 1 dòng; số dư dự kiến và phần góp dần ở sheet. */
  function tlLineHTML(it) {
    const inc = it.kind === 'in';
    const flag = it.late ? 'quá hạn' : it.daysLeft === 0 ? 'hôm nay' : '';
    return `<li class="home-tl__row${inc ? ' is-in' : ''}${it.short ? ' is-short' : ''}${it.late ? ' is-late' : ''}">
      <span class="home-tl__date">${dm(it.date)}</span>
      <span class="home-tl__name"><span aria-hidden="true">${escapeHTML(tlIcon(it))}</span> ${escapeHTML(it.name || (inc ? 'Khoản thu' : 'Khoản chi'))}${flag ? ` <span class="home-tl__flag">· ${flag}</span>` : ''}</span>
      <span class="home-tl__amt money${inc ? ' amt-thu' : ''}">${inc ? '+' : '−'}${it.varies ? '~' : ''}${moneyShort(it.amount)}</span>
    </li>`;
  }
  function timelineHTML(tl) {
    const n = tl.items.length;
    const top = tl.items.slice(0, 3);
    const rv = tl.reserve;
    const rvLine = rv && (rv.amount > 0 || rv.fund > 0) ? `<button type="button" class="home-tl__rv" data-tl-all>
        <span class="home-tl__rvt">${rv.date === ymd(new Date()) ? 'Lương về hôm nay' : `Lương ${dm(rv.date)}`}: để riêng <b class="money">${moneyShort(rv.amount || rv.fund)}</b>${rv.amount > 0 ? ` cho ${rv.count} khoản cố định` : ' góp dần'}</span>${ui.icon('chevron', 16)}</button>` : '';
    return `<section class="home-sec-wrap home-tl-wrap" aria-label="Sắp tới">
      <div class="home-sec"><h2 class="section-title">Sắp tới</h2>
        ${n > 3 ? `<a class="home-link" href="#" data-tl-all>Xem hết (${n}) ${ui.icon('chevron', 14)}</a>` : ''}</div>
      <div class="card card--flush home-tl">
        ${rvLine}
        ${top.length ? `<ol class="home-tl__list">${top.map(tlLineHTML).join('')}</ol>` : '<p class="home-tl__empty">Từ nay đến ngày nhận lương không có khoản chi định kỳ nào.</p>'}
      </div>
    </section>`;
  }
  function openTimeline() {
    const now = new Date();
    let tl = TL;
    try { tl = store.payTimeline({ now }); } catch (e) { console.warn(e); }
    if (!tl) return;
    const basis = tl.basis === 'wallets' ? `Kipi lấy tổng số dư các ví đang dùng (${moneyShort(tl.startBalance)}), trừ dần khoảng ${moneyShort(r1k(tl.dailySpend))} chi tiêu mỗi ngày, để ước số tiền còn lại ở mỗi mốc phải trả.`
      : tl.basis === 'period' ? `Bạn chưa nhập số dư ví nên Kipi tính theo tiền của tháng: tiền tiêu còn lại cộng các khoản sắp trả (${moneyShort(tl.startBalance)}), trừ dần khoảng ${moneyShort(r1k(tl.dailySpend))} chi tiêu mỗi ngày.`
      : 'Nhập thu nhập hằng tháng hoặc số dư ví để Kipi ước số tiền còn lại sau mỗi mốc.';
    const rv = tl.reserve;
    const outIds = [...new Set(tl.items.filter((i) => i.kind === 'out').map((i) => i.id))];
    const box = document.createElement('div');
    box.className = 'home-tl-sheet';
    box.innerHTML = `
      ${tlAlertHTML(tl)}
      ${tl.items.length ? `<ol class="home-tl__list">${tl.items.map(tlRowHTML).join('')}</ol>` : '<p class="home-tl__empty">Từ nay đến ngày nhận lương không có khoản chi định kỳ nào.</p>'}
      ${rv && rv.items.length ? `<details class="home-plan__fx home-tl__rv"><summary>Tháng ${dm(rv.date)}–${dm(rv.periodTo)}: ${rv.count} khoản cố định · ${moneyShort(rv.amount)}</summary><ul>
        ${rv.items.map((x) => `<li><span>${escapeHTML(x.name)} · ${dm(x.date)}</span><span class="money">${moneyShort(x.amount)}</span><span></span></li>`).join('')}</ul></details>` : ''}
      <p class="home-tl__basis">${escapeHTML(basis)}</p>
      <div class="home-tl__acts">
        ${outIds.length && has(store, 'icsFor') ? '<button type="button" class="btn btn--soft btn--block" data-tl-ics>📅 Thêm các khoản vào Lịch điện thoại</button>' : ''}
        <a class="btn btn--ghost btn--block" href="#/recurring" data-close>Khoản định kỳ</a>
        ${tl.basis !== 'wallets' ? '<a class="btn btn--ghost btn--block" href="#/accounts" data-close>Nhập số dư ví để dự báo sát hơn</a>' : ''}
      </div>`;
    const sh = ui.sheet({ title: tl.nextPay ? `Từ nay tới lương ${dm(tl.nextPay.date)}` : `Từ nay tới ${dm(tl.to)}`, content: box });
    box.querySelectorAll('a[href]').forEach((a) => a.addEventListener('click', () => sh.close()));
    box.querySelector('[data-tl-ics]')?.addEventListener('click', () => {
      try {
        const blob = new Blob([store.icsFor(outIds)], { type: 'text/calendar;charset=utf-8' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'kipi-nhac-han.ics';
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        ui.toast('Đã tải file lịch. Mở file để thêm vào Lịch điện thoại', { type: 'ok', duration: 4500 });
      } catch (e) { console.error(e); ui.toast('Chưa tạo được file lịch', { type: 'err' }); }
    });
  }

  /** Nhập thẳng ngân sách linh hoạt tháng khi chưa có thu nhập (budgets total kind 'flex'). */
  function manualBudget() {
    const box = document.createElement('form');
    box.className = 'home-manual';
    box.noValidate = true;
    box.innerHTML = `<p class="home-manual__s">Số tiền nhà mình định tiêu trong tháng (ăn uống, đi lại, mua sắm…), chưa gồm tiền nhà, học phí và khoản để dành.</p>
      <div class="field"><label for="hm-amt">Mỗi tháng</label><span class="money-box"><input class="input" id="hm-amt" inputmode="numeric" placeholder="VD: 20.000.000"></span></div>
      <button type="submit" class="btn btn--primary btn--block">Lưu</button>`;
    const sh = ui.sheet({ title: 'Ngân sách tháng', content: box });
    let val = 0;
    const inp = box.querySelector('#hm-amt');
    import('../money-input.js').then(({ attachMoneyInput }) => attachMoneyInput(inp, { tools: false, reading: false, onChange: (n) => { val = n || 0; } }))
      .catch(() => inp.addEventListener('input', () => { val = Number(inp.value.replace(/\D/g, '')) || 0; }));
    box.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!val) val = Number(inp.value.replace(/\D/g, '')) || 0;
      if (!val) { ui.toast('Nhập số tiền nhé', { type: 'err' }); return; }
      const cur = (store.budgets?.() || []).find((b) => b.scope === 'total' && b.period !== 'event');
      store.saveBudget({ ...(cur || {}), scope: 'total', refId: null, amount: val, period: 'month', kind: 'flex' });
      sh.close(); ui.toast('Đã lưu ngân sách tháng', { type: 'ok' });
    });
  }

  /** NT-10: dải cảnh báo dung lượng / lưu lỗi. */
  function storageStripHTML() {
    let err = null, pct = 0;
    try { err = has(store, 'lastSaveError') ? store.lastSaveError() : null; } catch { /* bỏ qua */ }
    try { pct = has(store, 'storageInfo') ? Number(store.storageInfo().pct) || 0 : 0; } catch { /* bỏ qua */ }
    if (!err && pct < 60) return '';
    const text = err ? (err.reason === 'quota' ? 'Chưa lưu được vì bộ nhớ đầy' : 'Chưa lưu được dữ liệu vào máy') : `Bộ nhớ của app đã dùng ${Math.round(pct)}%`;
    return `<div class="banner ${err ? 'banner--danger' : 'banner--warn'} home-strip" role="alert"><span class="banner__msg">${escapeHTML(text)}</span><a class="banner__action" href="#/settings?backup=1">Sao lưu ngay</a></div>`;
  }

  /** Một dòng "Sắp đến hạn": khoản chi định kỳ hoặc khoản thu sắp về (u đã chuẩn hóa bởi upcomingOf). */
  function dueHTML(u) {
    const r = u.source;
    const inc = u.kind === 'in';
    const c = store.category(r.categoryId);
    const late = u.status === 'qua-han' || u.status === 'tre' || u.daysLeft < 0;
    const when = late ? `${inc ? 'trễ' : 'quá hạn'} ${-u.daysLeft} ngày` : u.daysLeft === 0 ? 'hôm nay' : u.daysLeft === 1 ? 'ngày mai' : `còn ${u.daysLeft} ngày`;
    const varies = r.amountVaries || r.variable;
    const amt = (varies ? '~' : '') + moneyShort(u.amount || r.amount);
    const icon = inc ? (r.icon || INCOME_ICON[r.incomeKind] || c?.icon || '💼') : (c?.icon || '🔁');
    return `<li class="home-due__row${late ? ' is-late' : ''}${inc ? ' is-in' : ''}">
      <span class="row__icon${inc ? ' home-row__icon--thu' : ''}" aria-hidden="true">${escapeHTML(icon)}</span>
      <span class="row__main"><span class="row__title">${escapeHTML(r.name || (inc ? 'Khoản thu' : 'Khoản chi'))}</span>
        <span class="row__sub"><span class="money${inc ? ' amt-thu' : ''}">${inc ? '+' : ''}${amt}</span> · <span class="home-due__when">${when}</span></span></span>
      <button class="btn btn--soft btn--sm home-due__paid" data-paid="${escapeHTML(r.id)}" data-due="${u.due}"${inc ? ' data-in="1"' : ''}>${inc ? 'Đã nhận' : 'Đã trả'}</button>
      <button class="home-due__more" data-more="${escapeHTML(r.id)}" data-due="${u.due}"${inc ? ' data-in="1"' : ''} aria-label="Thêm lựa chọn cho ${escapeHTML(r.name || '')}">⋯</button>
    </li>`;
  }

  // ---------------------------------------------------------------- Khoản thu (nguồn thu trong Hồ sơ)
  function incomeById(id) {
    if (has(store, 'income')) { try { const x = store.income(id); if (x) return x; } catch { /* bỏ qua */ } }
    return (store.profile?.().incomes || []).find((x) => x.id === id) || null;
  }
  /** Dự phòng khi store chưa có logIncome/skipIncome: sửa thẳng mảng incomes trong hồ sơ. */
  function patchIncome(id, patch) {
    const list = (store.profile?.().incomes || []).map((x) => (x.id === id ? { ...x, ...patch } : x));
    store.saveProfile({ incomes: list });
  }
  async function markReceived(id, due) {
    const inc = incomeById(id); if (!inc) return;
    const today = ymd(new Date());
    const date = due > today ? today : due;
    if (inc.variable || inc.amountVaries) {
      try {
        (await import('./capture.js')).openPrefilled(ctx, { type: 'thu', amount: null, categoryId: inc.categoryId || 'luong', note: inc.name, accountId: inc.accountId || null,
          incomeId: inc.id, incomeDue: due, date, input: 'recurring' });
      } catch (e) { console.error(e); }
      return;
    }
    const prevDue = inc.lastLoggedDue ?? null;
    let tx;
    if (has(store, 'logIncome')) tx = store.logIncome(id, { due });
    else {
      tx = store.addTransaction({ type: 'thu', amount: inc.amount, categoryId: inc.categoryId || 'luong', note: inc.name, date, time: null, accountId: inc.accountId || undefined,
        incomeId: inc.id, incomeDue: due, input: 'recurring', raw: '' }, { learn: false });
      if (!prevDue || due > prevDue) patchIncome(id, { lastLoggedDue: due });
    }
    if (!tx) return;
    ui.vibrate(15);
    ui.toast(`Đã ghi nhận +${money(tx.amount)} · ${inc.name}`, { type: 'ok', action: 'Hoàn tác', duration: 4500, onAction: () => {
      store.deleteTransaction(tx.id);
      if (incomeById(id)?.lastLoggedDue !== prevDue) {
        if (has(store, 'saveIncome')) store.saveIncome({ id, lastLoggedDue: prevDue }); else patchIncome(id, { lastLoggedDue: prevDue });
      }
    } });
  }
  function incomeMenu(id, due) {
    const inc = incomeById(id); if (!inc) return;
    const s = ui.sheet({ title: inc.name, content: `<div class="sheet__actions">
      <button class="btn btn--outline btn--block" data-skip>Lần này không nhận (${due.slice(8, 10)}/${due.slice(5, 7)})</button>
      <a class="btn btn--ghost btn--block" href="#/profile?section=incomes" data-edit>Sửa nguồn thu</a></div>` });
    s.body.querySelector('[data-skip]').addEventListener('click', () => {
      const before = [...(inc.skipped || [])];
      if (has(store, 'skipIncome')) store.skipIncome(id, due); else patchIncome(id, { skipped: [...before, due] });
      s.close();
      ui.toast('Đã bỏ qua lần này', { action: 'Hoàn tác', onAction: () => { if (has(store, 'saveIncome')) store.saveIncome({ id, skipped: before }); else patchIncome(id, { skipped: before }); } });
    });
    s.body.querySelector('[data-edit]').addEventListener('click', () => s.close());
  }


  // ---------------------------------------------------------------- Thẻ "Tháng này" (thu, chi cố định theo lịch)
  function monthCardHTML(ym, now) {
    let incomes = [];
    try { incomes = has(store, 'incomes') ? store.incomes({ active: true }) : (store.profile?.().incomes || []).filter((x) => x.active !== false && Number(x.amount) > 0); } catch { /* bỏ qua */ }
    const fixed = has(store, 'recurrings') ? store.recurrings({ active: true }).filter((r) => r.type !== 'thu' && r.categoryId !== 'tiet-kiem') : [];
    if (!incomes.length || !fixed.length) return '';
    let p;
    try { p = monthPlanOf(store, ym, now); } catch (e) { console.warn(e); return ''; }
    if (!p || (!p.incomeExpected && !p.fixedExpected && !p.incomeReceived)) return '';
    let warn = null;
    try {
      // cảnh báo luôn theo kịch bản Thận trọng (kể cả khi thưởng không về)
      const { fc, warnings } = cautiousOf(store, now);
      const limit = fc.months[Math.min(3, fc.months.length - 1)]?.ym;
      const w = warnings.find((x) => x.ym <= limit);
      if (w) warn = warningText(w, fc).short;
    } catch (e) { console.warn('forecast', e); }
    // V2 §2.5: "Thu tháng 1 dự kiến 94tr (nền 45tr + thêm 49tr)" — store.monthIncome hoặc tách từ kế hoạch tháng
    let mi = null;
    if (has(store, 'monthIncome')) { try { mi = store.monthIncome(ym, { scenario: 'thuong' }); } catch (e) { console.warn('monthIncome', e); } }
    if (!mi) {
      const ev = (p.items || []).filter((i) => i.kind === 'in').map((i) => ({ kind: 'in', amount: i.amount, source: i.source }));
      const sp = inSplit(store, { in: p.incomeExpected, events: ev });
      mi = { base: sp.base, extra: sp.extra, expected: p.incomeExpected, received: p.incomeReceived };
    }
    const inExp = Number(mi.expected ?? p.incomeExpected) || 0, inGot = Number(mi.received ?? p.incomeReceived) || 0;
    const inSub = Number(mi.extra) > 0 ? ` <span class="home-mp__split">(hằng tháng ${moneyShort(mi.base)} + thêm ${moneyShort(mi.extra)})</span>` : '';
    const line = (label, total, done, doneLabel, kind, sub = '') => {
      const pct = total > 0 ? Math.min(100, (done / total) * 100) : done > 0 ? 100 : 0;
      return `<div class="home-mp__row home-mp__row--${kind}">
        <p class="home-mp__line"><span class="home-mp__label">${label} <b class="home-mp__val money">${moneyShort(total)}</b>${sub}</span>
          <span class="home-mp__sub">${doneLabel} <span class="money">${moneyShort(done)}</span></span></p>
        <div class="home-mp__bar" role="progressbar" aria-label="${escapeHTML(`${label} ${moneyShort(total)}, ${doneLabel} ${moneyShort(done)}`)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><span style="width:${pct}%"></span></div>
      </div>`;
    };
    return `<section class="home-sec-wrap" aria-label="Tháng này dự kiến">
      <div class="home-sec"><h2 class="section-title">Tháng này dự kiến</h2>
        <a class="home-link" href="#/reports?dim=forecast">12 tháng tới ${ui.icon('chevron', 14)}</a></div>
      <div class="card home-mp">
        ${line('Thu dự kiến', inExp, inGot, 'đã nhận', 'in', inSub)}
        ${line('Cố định', p.fixedExpected, p.fixedPaid, 'đã trả', 'out')}
        ${warn ? `<a class="home-mp__warn" href="#/reports?dim=forecast"><span class="home-mp__warnic" aria-hidden="true">!</span><span>${escapeHTML(warn)}</span>${ui.icon('chevron', 14)}</a>` : ''}
      </div>
    </section>`;
  }

  // ---------------------------------------------------------------- Thu nhập V2: quá hạn chưa về, sổ đáo hạn (§3.3, §3.4)
  const MONTHS_VN = (due) => `T${Number(due.slice(5, 7))}`;
  function overdueIncomeRows(now) {
    if (!has(store, 'overdueIncomes')) return [];
    try {
      return (store.overdueIncomes({ now }) || []).slice(0, 2).map((o) => ({ kind: 'late-in', source: o.income, due: o.due, days: o.days, amount: Number(o.amount ?? o.income?.amount) || 0, status: 'tre' }));
    } catch (e) { console.warn('overdueIncomes', e); return []; }
  }
  function maturityOfAsset(a) {
    if (has(store, 'maturityOf')) { try { const m = store.maturityOf(a); if (m) return m; } catch { /* bỏ qua */ } }
    if (a.maturityDate) return a.maturityDate;
    if (!a.openDate || !a.termMonths) return null;
    const [y, m, d] = a.openDate.split('-').map(Number);
    const t = new Date(y, m - 1 + Number(a.termMonths), 1);
    return ymd(new Date(t.getFullYear(), t.getMonth(), Math.min(d, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate())));
  }
  function maturityRows(now) {
    if (!has(store, 'assets')) return [];
    const today = ymd(now);
    const out = [];
    for (const a of store.assets() || []) {
      if (!a || a.kind !== 'tien-gui-co-ky-han' || a.closed || !(Number(a.value) > 0)) continue;
      const m = maturityOfAsset(a); if (!m) continue;
      const days = Math.round((new Date(m) - new Date(today)) / 864e5);
      if (days > 7 || days < -10) continue;
      let interest = 0;
      if (has(store, 'savingsInterest')) { try { interest = Number(store.savingsInterest(a)) || 0; } catch { /* bỏ qua */ } }
      if (!interest && a.ratePct && a.termMonths) interest = Math.round(a.value * a.ratePct / 100 * a.termMonths / 12 / 1000) * 1000;
      out.push({ kind: 'maturity', source: a, due: m, daysLeft: days, amount: interest, status: days < 0 ? 'tre' : 'sap-den' });
    }
    return out;
  }
  function lateHTML(u) {
    const inc = u.source || {};
    return `<li class="home-due__row home-due__row--late is-in">
      <span class="row__icon home-row__icon--thu" aria-hidden="true">${escapeHTML(inc.icon || INCOME_ICON[inc.incomeKind] || '🎁')}</span>
      <span class="row__main"><span class="row__title">${escapeHTML(inc.name || 'Khoản thu')} (${MONTHS_VN(u.due)}) chưa về?</span>
        <span class="row__sub"><span class="money amt-thu">+${moneyShort(u.amount)}</span> · <span class="home-due__when">dự kiến ${Number(u.due.slice(8))}/${Number(u.due.slice(5, 7))}</span></span>
        <span class="home-due__acts" role="group" aria-label="${escapeHTML(inc.name || '')}">
          <button type="button" class="btn btn--soft btn--sm" data-late="got" data-id="${escapeHTML(inc.id)}" data-due="${u.due}">Đã nhận</button>
          <button type="button" class="btn btn--outline btn--sm" data-late="shift" data-id="${escapeHTML(inc.id)}" data-due="${u.due}">Lùi 1 tháng</button>
          <button type="button" class="btn btn--ghost btn--sm" data-late="skip" data-id="${escapeHTML(inc.id)}" data-due="${u.due}">Lần này không có</button></span></span>
    </li>`;
  }
  function maturityHTML(u) {
    const a = u.source;
    const name = a.name || (a.bank ? `Sổ ${a.bank}` : 'Sổ tiết kiệm');
    const when = u.daysLeft < 0 ? `đã đến hạn ${-u.daysLeft} ngày` : u.daysLeft === 0 ? 'hôm nay' : `còn ${u.daysLeft} ngày`;
    return `<li class="home-due__row is-in">
      <span class="row__icon home-row__icon--thu" aria-hidden="true">🏦</span>
      <span class="row__main"><span class="row__title">${escapeHTML(name)} đáo hạn ${Number(u.due.slice(8))}/${Number(u.due.slice(5, 7))}</span>
        <span class="row__sub">${u.amount ? `lãi ~<span class="money amt-thu">${moneyShort(u.amount)}</span> · ` : ''}<span class="home-due__when">${when}</span></span></span>
      <button class="btn btn--soft btn--sm home-due__paid" data-mature="${escapeHTML(a.id)}">Đã nhận</button>
    </li>`;
  }
  function lastDayNextMonth(due) {
    const [y, m] = due.split('-').map(Number);
    return ymd(new Date(y, m + 1, 0));
  }
  function lateAction(act, id, due) {
    const inc = incomeById(id); if (!inc) return;
    if (act === 'got') { markReceived(id, due); return; }
    if (act === 'shift') {
      const nd = lastDayNextMonth(due);
      if (has(store, 'shiftIncomeDue')) store.shiftIncomeDue(id, due, nd);
      else patchIncome(id, { shifted: { ...(inc.shifted || {}), [due]: nd } });
      ui.toast(`Đã lùi sang ${Number(nd.slice(8))}/${Number(nd.slice(5, 7))}, dự báo dời theo`, { type: 'ok' });
      return;
    }
    if (act === 'skip') {
      const before = [...(inc.skipped || [])];
      if (has(store, 'skipIncome')) store.skipIncome(id, due); else patchIncome(id, { skipped: [...before, due] });
      ui.toast('Đã ghi: lần này không có', { action: 'Hoàn tác', onAction: () => { if (has(store, 'saveIncome')) store.saveIncome({ id, skipped: before }); else patchIncome(id, { skipped: before }); } });
    }
  }

  // ---------------------------------------------------------------- Thu nhập V2: thu thêm về → gợi ý chia (§2.4)
  const BONUS_K = ['thuong', 'luong-13', 'thuong-tet', 'thuong-quy', 'thuong-nua-nam', 'thuong-kpi', 'thuong-du-an'];
  const INVEST_K = ['lai-tiet-kiem', 'co-tuc', 'trai-phieu', 'lai-dau-tu', 'lai-co-tuc'];
  const groupOfKind = (k) => (BONUS_K.includes(k) || k === 'hoa-hong' ? 'thuong' : INVEST_K.includes(k) ? 'dau-tu' : null);
  /** Dự phòng khi store chưa có windfalls(): khoản thu tháng này là thu thêm, chưa chia, chưa hoãn. */
  function windfallsFallback(ym) {
    const today = ymd(new Date());
    const txs = store.transactions({ from: `${ym}-01`, to: `${ym}-31` }) || [];
    const out = [];
    for (const t of txs) {
      if (t.type !== 'thu' || t.settlesTxId || t.allocation) continue;
      const inc = t.incomeId ? incomeById(t.incomeId) : null;
      const k = inc?.incomeKind || t.incomeKindHint || null;
      if (['hoa-hong', 'kinh-doanh', 'lam-them'].includes(k)) continue; // thu biến động hằng tháng: dưới ngưỡng thì không hỏi
      const extra = t.extra === true || !!groupOfKind(t.incomeKindHint) || t.categoryId === 'dau-tu-thu' || (inc && !isBaseSrc(store, inc, today));
      if (!extra) continue;
      out.push({ tx: t, income: inc, amount: Number(t.amount) || 0, group: groupOfKind(k) });
    }
    return out;
  }
  function goalSavedOf(g) {
    if (has(store, 'goalSaved')) { try { const v = store.goalSaved(g.id); return Number(typeof v === 'object' ? v?.saved ?? v?.amount : v) || 0; } catch { /* bỏ qua */ } }
    return Number(g.savedAmount) || 0;
  }
  /** Dự phòng suggestAllocation (§2.4): khoản lớn sắp tới → 20% để tiêu → quỹ dự phòng → nợ lãi cao → mục tiêu → để dành chung. */
  function suggestFallback(amount, now) {
    const parts = [];
    let R = amount;
    try {
      const { warnings } = cautiousOf(store, now);
      const lim = ymd(new Date(now.getFullYear(), now.getMonth() + 3, 1)).slice(0, 7);
      const S = warnings.filter((w) => w.ym < lim).reduce((a, w) => a + (Number(w.unfunded) || Math.max(0, w.shortfall - (w.fromBalance || 0))), 0);
      if (S > 0) { const v = Math.min(S, R); parts.push({ key: 'big-fund', label: 'Quỹ khoản lớn', amount: v, reason: `Khoản lớn sắp tới còn thiếu ${moneyShort(S)}.` }); R -= v; }
    } catch { /* bỏ qua */ }
    const spend = Math.round((R * 0.2) / 1e5) * 1e5;
    if (spend > 0) parts.push({ key: 'spend', label: 'Để tiêu', amount: spend, reason: 'Một phần để tiêu cho vui, cộng vào tiền tiêu tháng này.' });
    let rest = R - spend;
    const goals = has(store, 'goals') ? store.goals({ status: 'active' }) : [];
    const em = goals.find((g) => g.type === 'quy-du-phong');
    if (em && rest > 0) { const need = Math.max(0, (Number(em.targetAmount) || 0) - goalSavedOf(em)); const v = Math.min(need, rest); if (v > 0) { parts.push({ key: 'goal', label: 'Dự phòng', targetId: em.id, amount: v, reason: `Quỹ dự phòng còn thiếu ${moneyShort(need)}.` }); rest -= v; } }
    for (const d of (has(store, 'debts') ? store.debts() : []).filter((x) => x.direction !== 'cho-vay' && Number(x.ratePct) >= 15)) {
      if (rest <= 0) break; const v = Math.min(Number(d.balance) || 0, rest); if (v > 0) { parts.push({ key: 'debt', label: d.name, targetId: d.id, amount: v, reason: `Lãi ${String(d.ratePct).replace('.', ',')}%/năm, trả sớm đỡ tốn.` }); rest -= v; }
    }
    for (const g of goals.filter((x) => x !== em)) {
      if (rest <= 0) break; const need = Math.max(0, (Number(g.targetAmount) || 0) - goalSavedOf(g)); const v = Math.min(need, rest);
      if (v > 0) { parts.push({ key: 'goal', label: g.title, targetId: g.id, amount: v, reason: `Mục tiêu ưu tiên ${g.priority || ''} còn thiếu ${moneyShort(need)}.` }); rest -= v; }
    }
    if (rest > 0) parts.push({ key: 'account', label: 'Để dành chung', amount: rest, reason: 'Phần còn lại để dành chung.' });
    return parts;
  }
  /** Gộp các khoản thu thêm cùng loại trong tháng (VD lương 13 của hai vợ chồng) thành một thẻ "+45tr". */
  function groupWindfalls(list, now) {
    const groups = new Map();
    for (const w of list) {
      const k = w.income?.incomeKind || w.tx.incomeKindHint || w.tx.categoryId || 'khac';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(w);
    }
    return [...groups.values()].map((ws) => {
      if (ws.length === 1) return ws[0];
      const amount = ws.reduce((a, w) => a + w.amount, 0);
      let suggested = null;
      if (has(store, 'suggestAllocation')) { try { suggested = store.suggestAllocation(amount, { now }); } catch (e) { console.warn(e); } }
      return { ...ws[0], amount, members: ws, suggested: suggested && suggested.length ? suggested : null };
    });
  }
  function windfallsOf(ym, now) {
    let list = null;
    if (has(store, 'windfalls')) { try { list = store.windfalls({ ym, status: 'pending' }) || []; } catch (e) { console.warn('windfalls', e); } }
    if (!list) list = windfallsFallback(ym);
    return groupWindfalls(list.filter((w) => w && w.tx && Number(w.amount) > 0), now).map((w) => {
      let suggested = w.suggested;
      if (!Array.isArray(suggested) || !suggested.length) {
        if (has(store, 'suggestAllocation')) { try { suggested = store.suggestAllocation(w.amount, { now }); } catch (e) { console.warn('suggestAllocation', e); } }
        if (!Array.isArray(suggested) || !suggested.length) suggested = suggestFallback(w.amount, now);
      }
      const k = w.income?.incomeKind || w.tx.incomeKindHint;
      return { ...w, suggested, group: w.group || groupOfKind(k) };
    });
  }
  const SHORT_LABEL = { spend: 'Để tiêu', 'big-fund': 'Quỹ khoản lớn', account: 'Để dành chung' };
  const partLabel = (p) => (p.key === 'spend' ? 'Để tiêu' : p.key === 'emergency' || /quỹ dự phòng/i.test(p.label || '') ? 'Dự phòng' : p.label || SHORT_LABEL[p.key] || 'Phần khác');
  const KIND_NAME = { 'luong-13': 'Lương tháng 13', 'thuong-tet': 'Thưởng Tết', 'thuong-quy': 'Thưởng quý', 'thuong-nua-nam': 'Thưởng nửa năm', 'thuong-kpi': 'Thưởng KPI', 'thuong-du-an': 'Thưởng dự án', thuong: 'Thưởng', 'hoa-hong': 'Hoa hồng', 'lai-tiet-kiem': 'Lãi tiết kiệm', 'co-tuc': 'Cổ tức', 'trai-phieu': 'Lãi trái phiếu', 'lai-dau-tu': 'Lãi đầu tư' };
  function wfName(w) {
    const k = w.income?.incomeKind || w.tx.incomeKindHint;
    const n = (w.members && KIND_NAME[k]) || w.income?.name || w.tx.note || store.category(w.tx.categoryId)?.name || 'Khoản thu thêm';
    return n.charAt(0).toUpperCase() + n.slice(1);
  }
  function savingsAccountId() {
    const a = (has(store, 'accounts') ? store.accounts() : []).find((x) => x.kind === 'tiet-kiem');
    return a?.id || null;
  }
  /** Chia phần gợi ý cho từng giao dịch của nhóm theo thứ tự (mỗi giao dịch nhận đúng bằng số tiền của nó). */
  function spreadParts(ws, parts) {
    const queue = parts.map((p) => ({ ...p, left: Number(p.amount) || 0 }));
    return ws.map((w) => {
      let need = w.amount; const mine = [];
      for (const q of queue) {
        if (need <= 0) break; if (q.left <= 0) continue;
        const v = Math.min(q.left, need); q.left -= v; need -= v;
        const { left, ...rest } = q; mine.push({ ...rest, amount: v });
      }
      return [w, mine];
    });
  }
  function allocate(w, parts) {
    const ps0 = (parts || []).filter((p) => Number(p.amount) > 0);
    if (!ps0.length) return;
    if (w.members && w.members.length > 1) {
      const spendAll = ps0.filter((p) => p.key === 'spend').reduce((a, p) => a + Number(p.amount), 0);
      spreadParts(w.members, ps0).forEach(([m, mine]) => allocateOne(m, mine));
      ui.vibrate(15);
      ui.toast(spendAll ? `Đã chia. Tháng này có thêm ${moneyShort(spendAll)} để tiêu` : 'Đã chia', { type: 'ok' });
      return;
    }
    allocateOne(w, ps0);
    const spend = ps0.filter((p) => p.key === 'spend').reduce((a, p) => a + Number(p.amount), 0);
    ui.vibrate(15);
    ui.toast(spend ? `Đã chia. Tháng này có thêm ${moneyShort(spend)} để tiêu` : 'Đã chia', { type: 'ok' });
  }
  function allocateOne(w, parts) {
    const ps = (parts || []).filter((p) => Number(p.amount) > 0);
    if (!ps.length) return;
    let made = [];
    if (has(store, 'allocateWindfall')) {
      try { made = store.allocateWindfall(w.tx.id, ps) || []; } catch (e) { console.warn(e); ui.toast('Chưa chia được, bạn thử lại nhé', { type: 'err' }); return; }
    } else {
      // dự phòng: mỗi phần mục tiêu là một khoản để dành; phần còn lại chuyển sang ví tiết kiệm (nếu có)
      const sav = savingsAccountId();
      for (const p of ps) {
        if (p.key === 'spend') continue;
        try {
          if (p.key === 'goal' && p.targetId) made.push(store.addTransaction({ type: 'de-danh', amount: p.amount, goalId: p.targetId, fromTxId: w.tx.id, note: `Chia từ ${wfName(w).toLowerCase()}`, date: ymd(new Date()), accountId: w.tx.accountId }, { learn: false }));
          else if (sav && w.tx.accountId && sav !== w.tx.accountId) made.push(store.transfer({ fromId: w.tx.accountId, toId: sav, amount: p.amount, date: ymd(new Date()), note: `${partLabel(p)} · chia từ ${wfName(w).toLowerCase()}` }));
        } catch (e) { console.warn(e); }
      }
      try { store.updateTransaction(w.tx.id, { allocation: { parts: ps.map((p) => ({ to: p.key, id: p.targetId || null, amount: p.amount })), at: new Date().toISOString() } }, { learn: false }); } catch (e) { console.warn(e); }
    }
  }
  function deferWf(w) {
    for (const m of w.members || [w]) {
      if (has(store, 'deferWindfall')) { try { store.deferWindfall(m.tx.id); } catch (e) { console.warn(e); } }
      else { try { store.updateTransaction(m.tx.id, { allocation: { deferred: true, at: new Date().toISOString() } }, { learn: false }); } catch (e) { console.warn(e); } }
    }
    ui.toast('Để sau nhé. Tiền vẫn nằm trong ví, chưa cộng vào tiền tiêu.');
  }
  function editAllocation(w) {
    const parts = (w.suggested || []).map((p) => ({ ...p }));
    const box = document.createElement('div');
    box.className = 'home-wfe';
    box.innerHTML = `<p class="home-wfe__lead">${escapeHTML(wfName(w))} <b class="money">+${money(w.amount)}</b></p>
      <ul class="home-wfe__list">${parts.map((p, i) => `<li class="home-wfe__row"><label class="home-wfe__lbl" for="wfe-${i}"><b>${escapeHTML(partLabel(p))}</b>${p.reason ? `<small>${escapeHTML(p.reason)}</small>` : ''}</label>
        <span class="money-box home-wfe__in"><input class="input" id="wfe-${i}" data-i="${i}" value="${p.amount ? new Intl.NumberFormat('vi-VN').format(p.amount) : ''}"></span></li>`).join('')}</ul>
      <p class="home-wfe__sum" data-sum aria-live="polite"></p>
      <button type="button" class="btn btn--primary btn--block" data-wfe-ok>Chia</button>`;
    const sh = ui.sheet({ title: 'Chia thế nào?', content: box });
    const sumEl = box.querySelector('[data-sum]'), ok = box.querySelector('[data-wfe-ok]');
    const paint = () => {
      const tot = parts.reduce((a, p) => a + (Number(p.amount) || 0), 0);
      const diff = w.amount - tot;
      sumEl.textContent = diff === 0 ? `Đủ ${moneyShort(w.amount)}` : diff > 0 ? `Còn ${moneyShort(diff)} chưa chia` : `Vượt ${moneyShort(-diff)}`;
      sumEl.classList.toggle('is-off', diff !== 0);
      ok.disabled = diff !== 0;
    };
    import('../money-input.js').then(({ attachMoneyInput }) => {
      box.querySelectorAll('input[data-i]').forEach((inp) => attachMoneyInput(inp, { tools: false, reading: false, onChange: (n) => { parts[Number(inp.dataset.i)].amount = n || 0; paint(); } }));
    }).catch(() => {});
    paint();
    ok.addEventListener('click', () => { sh.close(); allocate(w, parts); });
  }

  async function markPaid(id, due) {
    const r = store.recurring(id); if (!r) return;
    if (r.amountVaries) {
      try {
        (await import('./capture.js')).openPrefilled(ctx, {
          type: r.type, amount: null, categoryId: r.categoryId, note: r.name, accountId: r.accountId, forWho: r.forWho ?? null,
          necessity: r.necessity ?? null, fixed: true, planned: true, recurringId: r.id, date: due > ymd(new Date()) ? ymd(new Date()) : due, input: 'recurring',
        });
      } catch (e) { console.error(e); }
      return;
    }
    const prevDue = r.lastLoggedDue;
    const tx = store.logRecurring(id, { due });
    ui.vibrate(15);
    ui.toast(`Đã ghi ${money(tx.amount)} · ${r.name}`, { type: 'ok', action: 'Hoàn tác', duration: 4500, onAction: () => {
      store.deleteTransaction(tx.id);
      const rr = store.recurring(id);
      if (rr) store.saveRecurring({ id, lastLoggedDue: prevDue });
    } });
  }

  function dueMenu(id, due) {
    const r = store.recurring(id); if (!r) return;
    const s = ui.sheet({ title: r.name, content: `<div class="sheet__actions">
      <button class="btn btn--outline btn--block" data-skip>Bỏ qua lần này (${due.slice(8, 10)}/${due.slice(5, 7)})</button>
      <a class="btn btn--ghost btn--block" href="#/recurring?id=${encodeURIComponent(id)}" data-edit>Sửa khoản định kỳ</a></div>` });
    s.body.querySelector('[data-skip]').addEventListener('click', () => {
      store.skipRecurring(id, due); s.close();
      ui.toast('Đã bỏ qua lần này', { action: 'Hoàn tác', onAction: () => { const rr = store.recurring(id); if (rr) store.saveRecurring({ id, skipped: (rr.skipped || []).filter((d) => d !== due) }); } });
    });
    s.body.querySelector('[data-edit]').addEventListener('click', () => s.close());
  }

  function whoBadge(t) {
    if (!t.forWho || t.forWho === 'me' || t.type !== 'chi') return '';
    if (has(store, 'members') && store.members().length < 2) return '';
    let ic = '👤', nm = 'Người khác';
    if (t.forWho === 'ca-nha') { ic = '🏠'; nm = 'Cả nhà'; }
    else if (t.forWho !== 'khac') { const m = has(store, 'member') ? store.member(t.forWho) : null; ic = m?.icon || '👤'; nm = m?.name || ''; }
    return `<span class="home-row__who" title="${escapeHTML(nm)}" aria-label="cho ${escapeHTML(nm)}">${escapeHTML(ic)}</span>`;
  }

  function rowHTML(t) {
    const save = t.type === 'de-danh' || (t.type === 'chi' && t.categoryId === 'tiet-kiem');
    const c = store.category(t.categoryId);
    const g = save && t.goalId && has(store, 'goal') ? store.goal(t.goalId) : null;
    const title = t.note || (save ? 'Để dành' : c?.name) || (t.type === 'thu' ? 'Khoản thu' : 'Khoản chi');
    const label = save ? (g ? `Để dành · ${g.title}` : 'Để dành') : t.settlesTxId ? 'Nhận lại tiền chia' : c && t.note ? c.name : null;
    const sub = [label, dateLabel(t.date)].filter(Boolean).join(' · ');
    const amt = (t.type === 'thu' ? '+' : save ? '→' : '−') + money(has(store, 'effectiveAmount') ? store.effectiveAmount(t) : t.amount);
    const kind = t.type === 'thu' ? 'thu' : save ? 'save' : 'chi';
    return `<li><button class="row row--tap" data-tx="${escapeHTML(t.id)}">
      <span class="row__icon home-row__icon home-row__icon--${kind}">${escapeHTML(save ? (g?.icon || c?.icon || '🐷') : c?.icon || '•')}${whoBadge(t)}</span>
      <span class="row__main"><span class="row__title">${escapeHTML(title)}</span><span class="row__sub">${escapeHTML(sub)}</span></span>
      <span class="row__end money ${kind === 'thu' ? 'amt-thu' : kind === 'save' ? 'amt-save' : 'amt-chi'}">${amt}</span>
    </button></li>`;
  }

  function jarsHTML() {
    const f = store.activeFormula();
    let sum; try { sum = store.monthSummary(ymd(new Date()).slice(0, 7)); } catch { return ''; }
    const buckets = f?.buckets || [];
    if (!buckets.length) return '';
    let ok = 0, warn = 0, over = 0, withLimit = 0;
    // hũ gộp có 'tiet-kiem' (VD 50/30/20 'Tiết kiệm & trả nợ') cũng là hũ để dành: góp nhiều không phải "vượt"
    const savingJar = (b) => (has(store, 'isSavingBucket') && store.isSavingBucket(b)) || (b.categoryIds || []).includes('tiet-kiem');
    buckets.forEach((b) => {
      const { spent = 0, limit = 0 } = sum.byBucket[b.id] || {};
      if (!limit) return;
      withLimit++;
      const r = spent / limit;
      if (savingJar(b)) { ok++; return; } // hũ để dành: góp nhiều hơn là tốt, không tính "vượt"
      if (r > 1) over++; else if (r >= 0.8) warn++; else ok++;
    });
    const parts = [withLimit ? `${ok}/${withLimit} hũ ổn` : `${buckets.length} hũ`];
    if (warn) parts.push(`${warn} sắp chạm`);
    if (over) parts.push(`${over} vượt`);
    return `<details class="home-jarsum">
      <summary><span class="home-jarsum__ic" aria-hidden="true">🫙</span>
        <span class="home-jarsum__text"><b>${escapeHTML(f.name)}</b> · ${parts.join(' · ')}</span>
        <span class="home-jarsum__chev" aria-hidden="true">${ui.icon('chevron', 16)}</span></summary>
      <div class="home-jars" role="list">${buckets.map((b) => jarHTML(b, sum.byBucket[b.id] || { spent: 0, limit: 0 }, savingJar(b))).join('')}</div>
      <a class="home-link home-jarsum__edit" href="#/formulas">Đổi công thức ${ui.icon('chevron', 14)}</a>
    </details>`;
  }

  function jarHTML(b, { spent, limit }, saving = false) {
    const ratio = limit ? spent / limit : 0;
    const cls = !limit || saving ? (saving && ratio >= 1 ? 'is-done' : '') : ratio > 1 ? 'is-over' : ratio >= 0.8 ? 'is-warn' : '';
    const color = /^b[1-8]$/.test(b.color) ? b.color : 'b1';
    const left = limit - spent;
    const sub = !limit ? 'Chưa đặt hạn mức' : saving ? (left > 0 ? `Còn ${moneyShort(left)} để đạt` : 'Đã đạt tháng này') : left >= 0 ? `Còn ${moneyShort(left)}` : `Vượt ${moneyShort(-left)}`;
    return `<button class="home-jar ${cls}" role="listitem" data-jar="${escapeHTML(b.id)}" style="--jar: var(--${color}); --jar-50: var(--${color}-50)">
      <span class="home-jar__top"><span class="home-jar__ic">${escapeHTML(b.icon || '🫙')}</span>
        ${limit ? `<span class="home-jar__pct">${Math.round(ratio * 100)}%</span>` : ''}</span>
      <span class="home-jar__name">${escapeHTML(b.name)}</span>
      <span class="home-jar__nums money"><b>${moneyShort(spent)}</b>${limit ? ` / ${moneyShort(limit)}` : ''}</span>
      <span class="progress ${cls}"><span style="width:${limit ? Math.min(100, ratio * 100) : 0}%"></span></span>
      <span class="home-jar__sub">${sub}</span>
    </button>`;
  }

  draw();
  if (!IS_HOME && ctx.params?.focus === 'due') requestAnimationFrame(() => root.querySelector('#mo-due, .home-tl-wrap')?.scrollIntoView({ block: 'start' }));
  const unsub = store.subscribe(() => { if (root.isConnected) draw(); });
  return () => { try { unsub?.(); } catch { /* bỏ qua */ } };
}

function countUp(el, from, to, prefix = '') {
  if (!el || from == null || from === to || reduceMotion()) return;
  const t0 = performance.now(), dur = 650;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    if (!el.isConnected) return;
    const v = from + (to - from) * e;
    el.textContent = prefix + money(k < 1 ? v : (prefix ? Math.round(to / 1000) * 1000 : to));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
