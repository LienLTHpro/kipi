// Chia tiền chi tiêu (#/budgets) — FLEX_ENVELOPES_YCPT §5: phần linh hoạt của kỳ chia cho từng khoản theo % hoặc số tiền, nhịp Ngày/Tuần/Tháng,
// bật/tắt, khoản riêng, 3 mẫu khởi điểm + "Theo thói quen"; chuyển hạn mức giữa khoản (openEnvMove dùng chung cho Trang chủ, màn ghi);
// mức hôm nay tối đa 1,5×/2×; hạn mức khác theo thành viên, thẻ, tổng. Dùng song song với hũ (công thức chia theo %).
import { suggestBudgets } from '../goals.js';
import { FLEX_ENVELOPES } from '../data/presets.js';
import { categoryPlanOf, budgetPlanOf } from './home.js';
import { data, esc, money, moneyShort, icon, pageHead, moneyField, chipGroup, bindChips, moneyIn, budgetName, ymd, NECESSITY, parseMoneyInput, bindMoneyInput } from './pf-kit.js';

const dmB = (x) => (x ? `${Number(String(x).slice(8, 10))}/${Number(String(x).slice(5, 7))}` : '');
const SCOPES = [{ id: 'category', name: 'Hạng mục' }, { id: 'member', name: 'Thành viên' }, { id: 'tag', name: 'Thẻ / chuyến đi' }, { id: 'necessity', name: 'Mức cần thiết' }, { id: 'total', name: 'Tổng' }];

export function render(root, ctx) {
  const { store, ui, params } = ctx;
  const D = data(store);

  function actuals() {
    // ≥ 30 ngày dữ liệu → trung bình tháng thực tế theo hạng mục (3 tháng gần nhất)
    const all = store.transactions({ type: 'chi' });
    if (!all.length) return null;
    const oldest = all[all.length - 1].date;
    const days = Math.round((new Date() - new Date(oldest)) / 864e5);
    if (days < 30) return null;
    const from = new Date(); from.setDate(from.getDate() - Math.min(90, days));
    const months = Math.min(90, days) / 30.4;
    const out = {};
    for (const t of store.transactions({ type: 'chi', from: ymd(from) })) out[t.categoryId] = (out[t.categoryId] || 0) + (t.split ? t.split.mine : t.amount);
    for (const k of Object.keys(out)) out[k] = out[k] / months;
    return out;
  }

  const has = (fn) => typeof store[fn] === 'function';
  // PAYCYCLE_YCPT §3: khóa kỳ chi tiêu hiện tại (theo ngày lương nếu bật)
  const ymNow = () => (has('periodKeyOf') ? store.periodKeyOf(ymd(new Date())) : ymd(new Date()).slice(0, 7));
  let rowsCache = [];

  const CAD = [{ id: 'day', name: 'Ngày' }, { id: 'week', name: 'Tuần' }, { id: 'month', name: 'Tháng' }];
  const cadName = (c) => CAD.find((x) => x.id === c)?.name || 'Tháng';
  let envCache = null;
  function envNow() {
    if (!has('envelopes')) return null;
    try { return store.envelopes(new Date()); } catch (e) { console.warn('envelopes', e); return null; }
  }

  function draw() {
    const now = new Date();
    const ym = ymNow();
    let plan = null, rows = [];
    try { plan = budgetPlanOf(store, ym, now); rows = categoryPlanOf(store, ym, now) || []; } catch (e) { console.warn('categoryPlan', e); }
    rowsCache = rows;
    const E = envCache = envNow();
    const st = D.budgetStatus();
    const others = st.filter((x) => !(x.budget.scope === 'category' && x.budget.period !== 'event'));
    const totalB = st.find((x) => x.budget.scope === 'total');
    const noInc = !plan || plan.status === 'no-income';
    const daysLeft = plan ? Math.max(1, plan.daysLeft || 1) : 1;
    const mult = Number(store.settings().dailyCapMult) === 2 ? 2 : 1.5;
    const flexOnly = plan ? (plan.flexMonth || 0) - (plan.boost || 0) : 0;
    const capWarn = totalB && plan && plan.incomeBase > 0 && totalB.budget.kind !== 'flex' && Number(totalB.limit) - plan.fixed.total > plan.incomeBase - plan.fixed.total - plan.saving.total
      ? `Hạn mức này lớn hơn phần còn lại sau để dành ${esc(moneyShort(plan.saving.total))}.` : '';
    const kName = 'tháng';
    const F = plan ? plan.flexMonth : 0;
    // thanh "đã chia X · còn chưa chia Y" (phần chưa chia rơi vào "Khác"); chia vượt → đỏ
    const userSum = E ? E.rows.filter((r) => r.source === 'user').reduce((t, r) => t + r.baseBudget, 0) : 0;
    const named = E ? E.allocated : rows.filter((r) => r.categoryId !== 'khac').reduce((t, r) => t + r.budget, 0);
    const over = E ? E.over : 0;
    const pctNamed = F > 0 ? Math.min(100, (named / F) * 100) : 0;
    const pctUser = F > 0 ? Math.min(100, (userSum / F) * 100) : 0;
    const presets = has('flexPresets') ? store.flexPresets() : [];
    let hs = null; try { hs = has('habitStatus') ? store.habitStatus(now) : null; } catch { hs = null; }
    const curPreset = E?.preset || 'can-bang';
    const envRows = E ? E.rows : rows;
    const offIds = E?.off || [];
    root.innerHTML = `${pageHead('Chia tiền chi tiêu', { action: `<button class="icon-btn" data-new aria-label="Thêm hạn mức khác">${icon('plus', 20)}</button>` })}
      ${noInc ? `<div class="card card--hero pf-hero">
        <p class="pf-hero__label">Tiền tiêu ${kName} này</p>
        <p class="pf-hero__sub">Chưa có thu nhập hằng tháng. Nhập thu nhập để Kipi chia tiền cho từng khoản.</p>
        <div class="pf-hero__actions"><a class="btn btn--soft btn--sm" href="#/profile?section=incomes">Nhập thu nhập</a></div>
      </div>` : `<div class="card card--hero pf-hero bd-hero">
        <p class="pf-hero__label">Tiền tiêu trong tháng ${plan.payday ? esc(`${dmB(plan.from)}–${dmB(plan.to)}`) : `${Number(ym.slice(5))}`}</p>
        <p class="pf-hero__big money">${esc(money(F))}</p>
        <p class="pf-hero__sub">= thu nhập hằng tháng − cố định − để dành · Mức mỗi ngày ${esc(moneyShort(Math.round(plan.dailyNorm / 1000) * 1000))}${plan.boost ? ` · gồm ${esc(moneyShort(plan.boost))} từ thưởng` : ''}${plan.status === 'short' ? ` · thu nhập còn thiếu ${esc(moneyShort(plan.shortBy))}` : ''}</p>
        ${capWarn ? `<p class="pf-hero__sub bd-warn">${capWarn}</p>` : ''}
        <div class="bd-alloc ${over ? 'is-over' : ''}" role="img" aria-label="${over ? `Tổng đã chia nhiều hơn tiền tiêu của tháng ${esc(moneyShort(over))}` : `Đã chia ${esc(moneyShort(named))}, còn chưa chia ${esc(moneyShort(Math.max(0, F - named)))}`}">
          <span class="bd-alloc__bar" aria-hidden="true"><span class="bd-alloc__auto" style="width:${pctNamed}%"></span><span class="bd-alloc__user" style="width:${pctUser}%"></span></span>
          <span class="bd-alloc__txt">${over ? `⚠️ Tổng đã chia nhiều hơn tiền tiêu của tháng <b>${esc(moneyShort(over))}</b>` : `Đã chia <b>${esc(moneyShort(named))}</b> · còn chưa chia <b>${esc(moneyShort(Math.max(0, F - named)))}</b> (vào Khác)`}</span>
        </div>
      </div>`}
      ${habitHTML()}
      ${!noInc && presets.length ? `<div class="bd-head"><h2 class="section-title">Mẫu khởi điểm</h2><span class="bd-head__note">khoản tự đặt giữ nguyên</span></div>
      <div class="chips bd-presets" role="group" aria-label="Mẫu chia">${presets.map((p) => `<button type="button" class="chip" data-preset="${esc(p.id)}" aria-pressed="${curPreset === p.id}" title="${esc(p.desc)}">${p.icon} ${esc(p.short)}</button>`).join('')}
        ${hs?.ready ? `<button type="button" class="chip" data-preset="habit" aria-pressed="${curPreset === 'habit'}">✨ Theo thói quen của tôi</button>` : ''}</div>
      ${(() => { const cp = presets.find((p) => p.id === curPreset); return cp ? `<p class="hint bd-preset-desc"><b>${esc(cp.name)}</b>: ${esc(cp.desc)}</p>` : ''; })()}` : ''}
      ${envRows.length ? `<div class="bd-head"><h2 class="section-title">Từng khoản · tháng này</h2><span class="bd-head__note">chạm để sửa</span></div>
      <div class="card card--flush home-cats bd-cats"><ul class="list">${envRows.map((r) => envRow(r, daysLeft, F)).join('')}
        ${offIds.map((id) => offRow(id)).join('')}</ul></div>
      <button class="btn btn--soft btn--block pf-gap" data-add-env>＋ Thêm khoản riêng</button>` : ''}
      ${noInc ? '' : `<div class="card bd-cap"><span class="bd-cap__k"><b>Một ngày tối đa</b><small>Mức tối đa trong một ngày, dựa trên mức trung bình ${esc(moneyShort(Math.round((flexOnly / (plan?.days || 30)) / 1000) * 1000))} mỗi ngày, để không tiêu dồn rồi cuối tháng bị hụt</small></span>
        <div class="segmented bd-cap__seg" role="group" aria-label="Mức hôm nay tối đa"><button type="button" aria-pressed="${mult === 1.5}" data-mult="1.5">1,5×</button><button type="button" aria-pressed="${mult === 2}" data-mult="2">2×</button></div></div>`}
      <div class="bd-head"><h2 class="section-title">Hạn mức khác</h2></div>
      ${others.length ? `<div class="card card--flush set-group">${others.map(rowHTML).join('')}</div>` : '<p class="hint bd-empty">Bạn có thể đặt hạn mức riêng cho từng người, từng chuyến đi, hoặc cho tổng chi tiêu. Bấm ＋ để thêm.</p>'}
      <button class="btn btn--ghost btn--block pf-gap" data-suggest>✨ Gợi ý từ câu trả lời thói quen</button>
      <p class="hint pf-note">Tiền tiêu trong tháng = thu nhập hằng tháng − cố định − để dành. Khoản bạn tự đặt (số tiền hoặc %) được giữ nguyên, phần còn lại chia theo mẫu đang chọn. Khoản tính theo <b>ngày</b>: hôm nào tiêu ít, phần còn lại được cộng cho những ngày sau trong tuần.</p>`;
    if (params.cat) {
      const el = root.querySelector(`[data-cat="${CSS.escape(params.cat)}"]`);
      if (el) { el.classList.add('is-focus'); setTimeout(() => el.scrollIntoView({ block: 'center' }), 60); }
    }
  }
  /** Một khoản: icon, tên (gợi ý/tự đặt), nhịp, số tiền cả kỳ + %, còn lại theo nhịp. */
  function envRow(r, n, F) {
    const cad = r.cadence || 'month';
    let spent = r.spent, budget = r.periodBudget ?? r.budget, left = budget - spent, unit = 'tháng này';
    if (cad === 'day' && r.today) { spent = r.today.spent; budget = r.today.cap; left = r.today.left; unit = 'hôm nay'; }
    else if (cad !== 'month' && r.week) { spent = r.week.spent; budget = r.week.budget; left = r.week.left; unit = 'tuần này'; }
    const ratio = budget > 0 ? spent / budget : spent > 0 ? 2 : 0;
    const cls = left < 0 ? 'is-over' : ratio >= 0.85 ? 'is-warn' : '';
    const tag = r.source === 'user' ? (r.auto ? 'đã lưu từ gợi ý' : r.mode === 'pct' ? `tự đặt ${String(r.userPct).replace('.', ',')}%` : 'tự đặt') : 'theo mẫu';
    const share = F > 0 ? Math.round(((r.baseBudget ?? r.budget) / F) * 100) : 0;
    const canMove = left < 0 && has('moveBudget');
    return `<li class="bd-cat" data-cat="${esc(r.categoryId)}"><button type="button" class="home-cat ${cls}" data-edit-env="${esc(r.categoryId)}" aria-label="${esc(`${r.name}, ${cadName(cad)}, ${moneyShort(r.budget)} mỗi tháng, ${unit} ${left < 0 ? 'vượt' : 'còn'} ${moneyShort(Math.abs(left))}. Chạm để sửa`)}">
      <span class="row__icon home-cat__ic" aria-hidden="true">${esc(r.icon || store.category(r.categoryId)?.icon || '•')}</span>
      <span class="home-cat__main">
        <span class="home-cat__top"><span class="home-cat__name">${esc(r.name)}<span class="home-cat__tag">${esc(tag)}</span></span><span class="home-cat__left money">${esc(moneyShort(r.budget))}<small class="bd-pct">${share}%</small></span></span>
        <span class="home-cat__bar" aria-hidden="true"><span style="width:${Math.min(100, ratio * 100)}%"></span></span>
        <span class="home-cat__sub money"><span class="bd-cad">${cadName(cad)}</span> ${unit} ${left < 0 ? `vượt ${esc(moneyShort(-left))}` : `còn ${esc(moneyShort(left))}`}${cad === 'month' && left > 0 ? ` · ~${esc(moneyShort(Math.round(left / n / 1000) * 1000))}/ngày` : ''}</span>
      </span></button>
      ${canMove ? `<button type="button" class="btn btn--soft btn--sm bd-move" data-move="${esc(r.categoryId)}">Chuyển từ khoản khác</button>` : ''}
    </li>`;
  }
  function offRow(id) {
    const t = FLEX_ENVELOPES.find((x) => x.id === id);
    const b = D.budgets().find((x) => x.scope === 'category' && x.refId === id);
    const name = b?.name || t?.name || store.category(id)?.name || id;
    return `<li class="bd-cat is-off"><div class="home-cat"><span class="row__icon home-cat__ic" aria-hidden="true">${esc(b?.icon || t?.icon || '•')}</span>
      <span class="home-cat__main"><span class="home-cat__top"><span class="home-cat__name">${esc(name)}<span class="home-cat__tag">đang tắt</span></span>
      <button type="button" class="btn btn--ghost btn--sm" data-env-on="${esc(id)}">Bật lại</button></span><span class="home-cat__sub">Phần của khoản này đang tính vào Khác</span></span></div></li>`;
  }
  // PAYCYCLE_YCPT §5: giai đoạn học thói quen → đủ 2 kỳ thì mời xem đề xuất theo thói quen
  function habitHTML() {
    if (!has('habitStatus')) return '';
    let hs; try { hs = store.habitStatus(); } catch { return ''; }
    if (hs.learning) return `<p class="bd-learn">🌱 Kipi đang tìm hiểu thói quen chi tiêu của nhà mình (ngày ${hs.day}/${hs.total}). Trong thời gian này, hạn mức từng khoản lấy theo mẫu bạn chọn hoặc số bạn tự đặt.</p>`;
    if (hs.ready && (!store.meta().habitProposalSeen || params.habit)) {
      return `<div class="card card--tint bd-habit"><p class="bd-habit__t">✨ Đã đủ 2 tháng dữ liệu — xem đề xuất hạn mức theo thói quen của bạn</p>
        <div class="bd-habit__acts"><button type="button" class="btn btn--soft btn--sm" data-habit>Xem đề xuất</button><button type="button" class="btn btn--ghost btn--sm" data-habit-later>Để sau</button></div></div>`;
    }
    return '';
  }
  function openHabit() {
    let pr = null; try { pr = store.habitProposal(ymNow()); } catch (e) { console.warn(e); }
    if (!pr || !pr.rows.length) { ui.toast('Chưa đủ dữ liệu để đề xuất', { type: 'err' }); return; }
    const sh = ui.sheet({ title: 'Đề xuất theo thói quen', content: `<p class="hint pf-sheet-intro">Kipi lấy mức chi thực tế trung bình của các tháng gần đây, rồi điều chỉnh cho vừa với tiền tiêu của tháng. Hạn mức bạn tự đặt vẫn giữ nguyên.</p>
      <div class="card card--flush set-group">${pr.rows.map((r) => `<div class="row set-row bd-prop"><span class="row__icon" aria-hidden="true">${esc(r.icon || '•')}</span>
        <span class="row__main"><span class="row__title">${esc(r.name)}</span><span class="row__sub money">hiện ${esc(moneyShort(r.current))}</span></span>
        <span class="row__end money"><b>${esc(moneyShort(r.proposed))}</b></span></div>`).join('')}</div>
      <div class="sheet__actions"><button type="button" class="btn btn--primary btn--block" data-apply>Áp dụng ${pr.rows.length} hạn mức</button></div>` });
    sh.body.querySelector('[data-apply]').addEventListener('click', () => {
      try { const n = store.applyHabitProposal(ymNow()).length; ui.toast(`Đã áp dụng ${n} hạn mức theo thói quen`, { type: 'ok' }); } catch (e) { console.warn(e); ui.toast('Chưa áp dụng được', { type: 'err' }); }
      sh.close();
    });
  }
  /** Sửa một khoản: % hoặc số tiền, nhịp, bật/tắt, trả về theo mẫu (FLEX_ENVELOPES_YCPT §5). */
  function editEnv(id) {
    const E = envCache || envNow();
    const r = (E?.rows || rowsCache).find((x) => x.categoryId === id);
    if (!r) return;
    const F = E?.flex ?? 0;
    const isKhac = id === 'khac';
    const b0 = D.budgets().find((x) => x.scope === 'category' && x.refId === id && (x.period || 'month') === 'month');
    const st = { mode: r.mode === 'pct' ? 'pct' : 'amount', amount: r.baseBudget ?? r.budget, pct: r.userPct ?? (F > 0 ? Math.round(((r.baseBudget ?? r.budget) / F) * 1000) / 10 : 0), cadence: r.cadence || 'month' };
    const tpl = FLEX_ENVELOPES.find((x) => x.id === id);
    const sh = ui.sheet({ title: `${r.icon || ''} ${r.name}`.trim(), content: '<form class="pf-form bd-env" novalidate></form>' });
    const f = sh.body.querySelector('form');
    const drawF = () => {
      f.innerHTML = `${tpl?.hint ? `<p class="hint pf-sheet-intro">Gồm: ${esc(tpl.hint)}${r.categoryIds?.length > 1 ? ` · ${r.categoryIds.length} hạng mục` : ''}.</p>` : r.categoryIds?.length ? `<p class="hint pf-sheet-intro">Gồm: ${esc(r.categoryIds.map((c) => store.category(c)?.name || c).join(', '))}.</p>` : ''}
        ${isKhac ? `<p class="hint">Khác = phần chưa chia cho khoản nào (${esc(moneyShort(r.budget))}). Muốn đổi, chỉnh các khoản khác.</p>` : `
        ${chipGroup('mode', [{ id: 'amount', name: 'Số tiền' }, { id: 'pct', name: '% tiền tiêu trong tháng' }], st.mode, { label: 'Đặt theo' })}
        ${st.mode === 'amount' ? moneyField('e-amt', 'Mỗi tháng', st.amount, { hint: F > 0 ? `≈ ${String(Math.round((st.amount / F) * 1000) / 10).replace('.', ',')}% của ${moneyShort(F)}` : '' })
          : `<div class="field"><label for="e-pct">Phần trăm</label><div class="pf-money"><input id="e-pct" class="input num" inputmode="decimal" value="${String(st.pct).replace('.', ',')}"><span>%</span></div><p class="hint" data-pct-hint>≈ ${esc(moneyShort(Math.round((F * st.pct) / 100)))} mỗi tháng</p></div>`}`}
        ${chipGroup('cad', CAD, st.cadence, { label: 'Nhịp theo dõi' })}
        <p class="hint">${st.cadence === 'day' ? 'Ngày: mỗi ngày một mức, hôm nào tiêu ít thì phần còn lại được cộng cho những ngày sau trong tuần.' : st.cadence === 'week' ? 'Tuần: một mức cho cả tuần (thứ Hai → Chủ nhật).' : 'Tháng: một mức cho cả tháng, tiêu lúc nào cũng được.'}</p>
        <div class="sheet__actions">${isKhac ? '' : '<button class="btn btn--primary btn--block" type="submit">Lưu</button>'}
          ${isKhac ? '<button class="btn btn--primary btn--block" type="button" data-cad-only>Lưu nhịp</button>' : ''}
          ${!isKhac && b0 && !b0.custom ? '<button type="button" class="btn btn--ghost btn--block" data-reset>Trả về theo mẫu</button>' : ''}
          ${!isKhac ? `<button type="button" class="btn btn--ghost btn--block" data-off>${b0?.custom ? 'Xoá khoản riêng' : 'Tắt khoản này (tính vào Khác)'}</button>` : ''}</div>`;
      bindChips(f, 'mode', (v) => { readF(); st.mode = v; if (v === 'pct' && F > 0) st.pct = Math.round((st.amount / F) * 1000) / 10; if (v === 'amount') st.amount = Math.round((F * st.pct) / 100); drawF(); });
      bindChips(f, 'cad', (v) => { readF(); st.cadence = v; drawF(); });
      const amtGet = f.querySelector('#e-amt') ? moneyIn(f, '#e-amt') : null;
      readF = () => {
        if (amtGet) st.amount = amtGet() || 0;
        const pi = f.querySelector('#e-pct'); if (pi) st.pct = Math.max(0, Math.min(100, Number(String(pi.value).replace(',', '.')) || 0));
      };
      f.querySelector('#e-pct')?.addEventListener('input', () => { readF(); const h = f.querySelector('[data-pct-hint]'); if (h) h.textContent = `≈ ${moneyShort(Math.round((F * st.pct) / 100))} mỗi tháng`; });
      f.querySelector('[data-reset]')?.addEventListener('click', () => { store.resetEnvelope(id); sh.close(); ui.toast('Đã trả về theo mẫu', { type: 'ok' }); });
      f.querySelector('[data-off]')?.addEventListener('click', () => {
        if (b0?.custom) { store.resetEnvelope(id); sh.close(); ui.toast('Đã xoá khoản riêng'); return; }
        store.setEnvelopeEnabled(id, false); sh.close(); ui.toast(`Đã tắt ${r.name}. Bật lại ở cuối danh sách`, { type: 'ok' });
      });
      f.querySelector('[data-cad-only]')?.addEventListener('click', () => { store.setEnvelopeCadence(id, st.cadence); sh.close(); ui.toast('Đã lưu nhịp', { type: 'ok' }); });
    };
    let readF = () => {};
    f.addEventListener('submit', (e) => {
      e.preventDefault(); readF();
      if (st.mode === 'amount' && !(st.amount > 0)) { ui.toast('Nhập số tiền nhé', { type: 'err' }); return; }
      if (st.mode === 'pct' && !(st.pct > 0)) { ui.toast('Nhập phần trăm nhé', { type: 'err' }); return; }
      store.saveEnvelope({ id, ...(st.mode === 'pct' ? { pct: st.pct } : { amount: st.amount }), cadence: st.cadence, name: b0?.name || (tpl ? tpl.name : r.name), icon: b0?.icon || tpl?.icon || r.icon, categoryIds: r.categoryIds });
      sh.close();
      const E2 = envNow();
      ui.toast(E2 && E2.over > 0 ? `Đã lưu. Tổng đã chia nhiều hơn tiền tiêu của tháng ${moneyShort(E2.over)}, bạn bớt ở khoản khác nhé` : 'Đã lưu khoản', { type: E2 && E2.over > 0 ? 'default' : 'ok', duration: E2 && E2.over > 0 ? 5000 : 2500 });
    });
    drawF();
  }
  const plan0 = () => { try { return budgetPlanOf(store, ymNow(), new Date()); } catch { return null; } };
  /** Khoản riêng: tên, icon, gộp nhiều hạng mục, số tiền, nhịp. */
  function addEnv() {
    const cats = store.categories('chi', { visible: true }).filter((c) => !['tiet-kiem', 'sinh-hoat-phi'].includes(c.id));
    const st = { name: '', icon: '🧾', cats: [], cadence: 'week' };
    const ICONS = ['🧾', '🍲', '🏠', '🐶', '🎮', '✈️', '🎓', '🧸', '🍼', '🚗'];
    const sh = ui.sheet({ title: 'Thêm khoản riêng', content: `<form class="pf-form" novalidate>
      <p class="hint pf-sheet-intro">Gộp vài hạng mục thành một khoản, VD "Tiền ăn cả nhà" = Ăn uống + Đi chợ.</p>
      <div class="field"><label for="e-name">Tên khoản</label><input id="e-name" class="input" maxlength="40" placeholder="VD: Tiền ăn cả nhà"></div>
      ${chipGroup('ic', ICONS.map((i) => ({ id: i, name: i })), st.icon, { label: 'Biểu tượng' })}
      ${chipGroup('cats', cats.map((c) => ({ id: c.id, name: c.name, icon: c.icon })), [], { multi: true, label: 'Gồm các hạng mục' })}
      ${moneyField('e-amt', 'Mỗi tháng', 0)}
      ${chipGroup('cad', CAD, st.cadence, { label: 'Nhịp theo dõi' })}
      <div class="sheet__actions"><button class="btn btn--primary btn--block" type="submit">Thêm khoản</button></div></form>` });
    const f = sh.body.querySelector('form');
    const amt = moneyIn(f, '#e-amt');
    bindChips(f, 'ic', (v) => { st.icon = v; });
    bindChips(f, 'cats', (v) => { st.cats = v; });
    bindChips(f, 'cad', (v) => { st.cadence = v; });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      st.name = f.querySelector('#e-name').value.trim();
      if (!st.name) { ui.toast('Đặt tên khoản nhé', { type: 'err' }); return; }
      if (!st.cats.length) { ui.toast('Chọn ít nhất một hạng mục', { type: 'err' }); return; }
      if (!(amt() > 0)) { ui.toast('Nhập số tiền nhé', { type: 'err' }); return; }
      store.saveEnvelope({ name: st.name, icon: st.icon, categoryIds: st.cats, amount: amt(), cadence: st.cadence, custom: true });
      sh.close(); ui.toast(`Đã thêm khoản ${st.name}`, { type: 'ok' });
    });
  }
  function accept() {
    const ym = ymNow();
    let n = 0;
    if (has('acceptCategoryPlan')) { try { n = (store.acceptCategoryPlan(ym) || []).length; } catch (e) { console.warn(e); } }
    else {
      for (const r of rowsCache) {
        if (r.source === 'user' || r.categoryId === 'khac' || !(r.budget > 0)) continue;
        const cur = D.budgets().find((b) => b.scope === 'category' && b.refId === r.categoryId);
        const b = { scope: 'category', refId: r.categoryId, amount: r.budget, period: 'month', rollover: false, auto: true };
        if (r.cats && r.cats.length > 1) { b.categoryIds = [...r.cats]; b.name = r.name; }
        D.saveBudget(cur ? { ...cur, ...b } : b); n++;
      }
    }
    ui.toast(n ? `Đã lưu ${n} hạn mức theo khoản` : 'Chưa có gợi ý nào để lưu', { type: n ? 'ok' : 'default' });
  }
  function rowHTML(x) {
    const r = x.ratio || 0;
    const cls = r > 1 ? 'is-over' : r >= 0.85 ? 'is-warn' : '';
    const left = x.limit - x.spent;
    return `<button class="row row--tap set-row pf-bud" data-id="${esc(x.budget.id)}">
      <span class="row__main"><span class="pf-bud__top"><span class="row__title">${esc(x.name)}</span><span class="pf-bud__amt money">${esc(moneyShort(x.spent))} / ${esc(moneyShort(x.limit))}</span></span>
        <span class="progress ${cls}"><span style="width:${Math.min(100, Math.round(r * 100))}%"></span></span>
        <span class="row__sub">${x.budget.period === 'event' ? 'Cho cả chuyến · ' : ''}${left >= 0 ? `Còn ${esc(moneyShort(left))}` : `<span class="pf-neg">Vượt ${esc(moneyShort(-left))}</span>`}</span></span></button>`;
  }

  function edit(b0, preset = null) {
    const isNew = !b0;
    const b = b0 ? { ...b0 } : preset ? { ...preset } : { scope: 'category', refId: null, amount: 0, period: 'month', rollover: false };
    const sh = ui.sheet({ title: isNew ? 'Hạn mức mới' : 'Sửa hạn mức', content: '<form class="pf-form" novalidate></form>' });
    const f = sh.body.querySelector('form');
    let getAmt = () => b.amount;
    const opts = () => {
      if (b.scope === 'category') return store.categories('chi', { visible: true }).filter((c) => c.id !== 'tiet-kiem').map((c) => ({ id: c.id, name: c.name, icon: c.icon }));
      if (b.scope === 'member') return [...D.members().map((m) => ({ id: m.id, name: m.name, icon: m.icon })), { id: 'ca-nha', name: 'Cả nhà', icon: '🏠' }];
      if (b.scope === 'necessity') return NECESSITY.map((n) => ({ id: n.id, name: n.name, icon: n.icon }));
      if (b.scope === 'tag') return D.tags().map((t) => ({ id: t.name, name: `# ${t.name}` }));
      return [];
    };
    const drawF = () => {
      const o = opts();
      f.innerHTML = `${isNew ? chipGroup('scope', SCOPES, b.scope, { label: 'Đặt hạn mức cho' }) : ''}
        ${b.scope === 'total' ? '' : b.scope === 'tag' && !o.length ? '<div class="field"><label for="b-tag">Tên thẻ</label><input id="b-tag" class="input" maxlength="30" placeholder="VD: da-nang-2027"></div>'
          : chipGroup('ref', o, b.refId, { label: SCOPES.find((s) => s.id === b.scope)?.name })}
        ${moneyField('b-amt', b.scope === 'tag' ? 'Số tiền cho cả chuyến / sự kiện' : 'Mỗi tháng tối đa', b.amount)}
        <div class="sheet__actions"><button class="btn btn--primary btn--block" type="submit">Lưu</button>
        ${!isNew ? '<button type="button" class="btn btn--danger btn--block" data-del>Xoá hạn mức</button>' : ''}</div>`;
      getAmt = moneyIn(f, '#b-amt');
      bindChips(f, 'scope', (v) => { b.amount = getAmt(); b.scope = v; b.refId = null; b.period = v === 'tag' ? 'event' : 'month'; drawF(); });
      bindChips(f, 'ref', (v) => { b.refId = v; });
      f.querySelector('[data-del]')?.addEventListener('click', () => { D.deleteBudget(b.id); sh.close(); ui.toast('Đã xoá hạn mức'); });
    };
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      b.amount = getAmt();
      const tagIn = f.querySelector('#b-tag'); if (tagIn) b.refId = tagIn.value.trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-') || null;
      if (b.scope !== 'total' && !b.refId) { ui.toast('Chọn mục cần đặt hạn mức nhé', { type: 'err' }); return; }
      if (!b.amount) { ui.toast('Nhập số tiền nhé', { type: 'err' }); return; }
      const dup = isNew && D.budgets().find((x) => x.scope === b.scope && x.refId === b.refId);
      D.saveBudget(dup ? { ...dup, amount: b.amount } : b);
      sh.close(); ui.toast('Đã lưu hạn mức', { type: 'ok' });
    });
    drawF();
  }

  function suggest() {
    const p = D.profile() || {};
    const habits = p.habits || {};
    const answered = Object.values(habits).filter((v) => v != null).length;
    const list = suggestBudgets({ habits, members: D.members(), monthlyIncome: D.incomeBase(), actuals: actuals() });
    if (!list.length) {
      ui.toast(answered ? 'Chưa đủ thông tin để gợi ý' : 'Trả lời vài câu thói quen để Kipi gợi ý nhé', { action: 'Trả lời', onAction: () => ctx.navigate('profile?section=habits'), duration: 5000 });
      return;
    }
    const existing = Object.fromEntries(D.budgets().filter((b) => b.scope === 'category').map((b) => [b.refId, b]));
    const picks = list.map((x) => ({ ...x, on: true }));
    const sh = ui.sheet({
      title: 'Gợi ý hạn mức',
      content: `<p class="hint pf-sheet-intro">Từ câu trả lời thói quen của bạn. Đơn giá là giả định tham khảo, sửa số tiền tùy ý.</p>
        <div class="card card--flush set-group">${picks.map((x, i) => {
          const c = store.category(x.refId);
          return `<div class="row pf-sug"><button type="button" class="pf-check" data-tick="${i}" role="checkbox" aria-checked="true" aria-label="Chọn ${esc(c?.name || x.refId)}">${icon('check', 16)}</button>
            <span class="row__main"><span class="row__title">${esc(c ? `${c.icon} ${c.name}` : x.refId)}${existing[x.refId] ? ' <span class="badge badge--neutral">đang có</span>' : ''}</span><span class="row__sub pf-wrap">${esc(x.why)}</span></span>
            <span class="pf-sug__in"><input class="input num" inputmode="numeric" data-amt="${i}" value="${new Intl.NumberFormat('vi-VN').format(x.amount)}" aria-label="Số tiền"></span></div>`;
        }).join('')}</div>
        <div class="sheet__actions"><button class="btn btn--primary btn--block" data-save>Lưu các hạn mức đã chọn</button></div>`,
    });
    sh.body.querySelectorAll('[data-amt]').forEach((i) => bindMoneyInput(i, () => {}));
    sh.body.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tick]');
      if (t) { const x = picks[Number(t.dataset.tick)]; x.on = !x.on; t.setAttribute('aria-checked', String(x.on)); return; }
      if (!e.target.closest('[data-save]')) return;
      let n = 0;
      picks.forEach((x, i) => {
        if (!x.on) return;
        const amt = parseMoneyInput(sh.body.querySelector(`[data-amt="${i}"]`).value); if (!amt) return;
        const ex = existing[x.refId];
        D.saveBudget(ex ? { ...ex, amount: amt } : { scope: 'category', refId: x.refId, amount: amt, period: 'month', rollover: false }); n++;
      });
      sh.close(); ui.toast(n ? `Đã lưu ${n} hạn mức` : 'Chưa chọn hạn mức nào', { type: n ? 'ok' : 'default' });
    });
  }

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-new]')) return edit(null);
    if (e.target.closest('[data-accept]')) return accept();
    const pr = e.target.closest('[data-preset]');
    if (pr) { store.setFlexPreset(pr.dataset.preset); { const pn = (has('flexPresets') ? store.flexPresets() : []).find((x) => x.id === pr.dataset.preset)?.name || pr.textContent.trim(); ui.toast(`Đã chọn mẫu "${pn}". Khoản bạn tự đặt vẫn giữ nguyên`, { type: 'ok' }); } return; }
    const on = e.target.closest('[data-env-on]'); if (on) { store.setEnvelopeEnabled(on.dataset.envOn, true); return; }
    if (e.target.closest('[data-add-env]')) return addEnv();
    const ee = e.target.closest('[data-edit-env]'); if (ee) return editEnv(ee.dataset.editEnv);
    if (e.target.closest('[data-habit]')) return openHabit();
    if (e.target.closest('[data-habit-later]')) { store.saveMeta({ habitProposalSeen: true }); params.habit = null; return; }
    const mv = e.target.closest('[data-move]'); if (mv) return openEnvMove(ctx, mv.dataset.move);
    const m = e.target.closest('[data-mult]');
    if (m) { store.saveSettings({ dailyCapMult: Number(m.dataset.mult) }); ui.toast(`Một ngày chi tối đa gấp ${m.textContent.replace('×', '')} lần mức thường`, { type: 'ok' }); return; }
    if (e.target.closest('[data-suggest]')) return suggest();
    const r = e.target.closest('[data-id]'); if (r) edit(D.budgets().find((b) => b.id === r.dataset.id));
  });
  draw();
  if (params.suggest === '1') setTimeout(suggest, 80);
  else if (params.new === '1') setTimeout(() => edit(null), 60);
  return store.subscribe(() => draw());
}

/**
 * FLEX_ENVELOPES_YCPT §7: "Chuyển từ khoản khác" — chọn khoản còn dư (theo nhịp của nó), chuyển hạn mức sang khoản toId trong kỳ này
 * (store.moveBudget có ngày: khoản Ngày/Tuần nhận thẳng vào tuần này). Dùng ở Trang chủ, màn Chia tiền, thẻ ghi.
 */
export function openEnvMove(ctx, toId, { onDone } = {}) {
  const { store, ui } = ctx;
  let E = null;
  try { E = store.envelopes(new Date()); } catch (e) { console.warn(e); }
  if (!E) return;
  const to = E.rows.find((r) => r.categoryId === toId); if (!to) return;
  const winLeft = (r) => (r.cadence === 'month' ? r.month.left : r.week.left);
  const tl = winLeft(to);
  const need = tl < 0 ? Math.ceil(-tl / 10000) * 10000 : Math.max(50000, Math.round(((to.cadence === 'month' ? to.month.budget : to.week.budget) * 0.2) / 50000) * 50000);
  const donors = E.rows.filter((r) => r.categoryId !== toId && winLeft(r) >= 10000)
    .sort((a, b) => (a.cadence === 'month' ? 0 : 1) - (b.cadence === 'month' ? 0 : 1) || winLeft(b) - winLeft(a));
  if (!donors.length) { ui.toast('Chưa khoản nào còn dư để chuyển', { type: 'err' }); return; }
  const unit = (r) => (r.cadence === 'month' ? 'tháng này' : 'tuần này');
  const box = document.createElement('div');
  box.innerHTML = `<p class="hint pf-sheet-intro">${tl < 0 ? `${esc(to.name)} ${unit(to)} đang vượt ${esc(moneyShort(-tl))}.` : `${esc(to.name)} ${unit(to)} còn ${esc(moneyShort(tl))}.`} Chỉ chuyển hạn mức trong tháng này, sang tháng sau sẽ trở lại như cũ.</p>
    <div class="card card--flush set-group">${donors.slice(0, 6).map((d) => { const v = Math.min(need, Math.floor(winLeft(d) / 10000) * 10000); return `<button type="button" class="row row--tap set-row" data-from="${esc(d.categoryId)}" data-v="${v}">
      <span class="row__icon" aria-hidden="true">${esc(d.icon || '•')}</span><span class="row__main"><span class="row__title">${esc(d.name)}</span><span class="row__sub">${unit(d)} còn ${esc(moneyShort(winLeft(d)))}</span></span>
      <span class="row__end money">−${esc(moneyShort(v))}</span></button>`; }).join('')}</div>`;
  const sh = ui.sheet({ title: `Thêm ${moneyShort(need)} cho ${to.name}`, content: box });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-from]'); if (!b) return;
    const v = Number(b.dataset.v);
    try { store.moveBudget(E.plan.ym, b.dataset.from, toId, v, { date: ymd(new Date()) }); ui.toast(`Đã chuyển ${moneyShort(v)} sang ${to.name}`, { type: 'ok' }); onDone?.(); } catch (err) { console.warn(err); ui.toast('Chưa chuyển được', { type: 'err' }); }
    sh.close();
  });
}
