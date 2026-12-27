// Hạn mức (#/budgets) — ngân sách theo khoản tháng này (HOME_DASHBOARD_YCPT §3.4: "Dùng gợi ý", chuyển hạn mức giữa khoản,
// mức hôm nay tối đa 1,5×/2×) và trần chi tiêu theo hạng mục, thành viên, thẻ. Dùng song song với hũ (công thức chia theo %).
import { suggestBudgets } from '../goals.js';
import { categoryPlanOf, budgetPlanOf } from './home.js';
import { data, esc, money, moneyShort, icon, pageHead, moneyField, chipGroup, bindChips, moneyIn, budgetName, ymd, NECESSITY, parseMoneyInput, bindMoneyInput } from './pf-kit.js';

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

  function draw() {
    const now = new Date();
    const ym = ymNow();
    let plan = null, rows = [];
    try { plan = budgetPlanOf(store, ym, now); rows = categoryPlanOf(store, ym, now) || []; } catch (e) { console.warn('categoryPlan', e); }
    rowsCache = rows;
    const st = D.budgetStatus();
    const others = st.filter((x) => !(x.budget.scope === 'category' && x.budget.period !== 'event'));
    const totalB = st.find((x) => x.budget.scope === 'total');
    const noInc = !plan || plan.status === 'no-income';
    const daysLeft = plan ? Math.max(1, plan.daysLeft || 1) : 1;
    const mult = Number(store.settings().dailyCapMult) === 2 ? 2 : 1.5;
    const sugg = rows.some((r) => r.source !== 'user' && r.categoryId !== 'khac' && r.budget > 0);
    const flexOnly = plan ? (plan.flexMonth || 0) - (plan.boost || 0) : 0;
    const capWarn = totalB && plan && plan.incomeBase > 0 && totalB.budget.kind !== 'flex' && Number(totalB.limit) - plan.fixed.total > plan.incomeBase - plan.fixed.total - plan.saving.total
      ? `Hạn mức này lớn hơn phần còn lại sau để dành ${esc(moneyShort(plan.saving.total))}.` : '';
    root.innerHTML = `${pageHead('Hạn mức', { action: `<button class="icon-btn" data-new aria-label="Thêm hạn mức">${icon('plus', 20)}</button>` })}
      ${noInc ? `<div class="card card--hero pf-hero">
        <p class="pf-hero__label">Chi linh hoạt tháng này</p>
        <p class="pf-hero__sub">Chưa có thu nhập nền. Nhập thu nhập để Kipi chia ngân sách theo khoản.</p>
        <div class="pf-hero__actions"><a class="btn btn--soft btn--sm" href="#/profile?section=incomes">Nhập thu nhập nền</a></div>
      </div>` : `<div class="card card--hero pf-hero">
        <p class="pf-hero__label">Chi linh hoạt ${plan.payday ? esc(String(plan.label).toLowerCase()) : `tháng ${Number(ym.slice(5))}`}</p>
        <p class="pf-hero__big money">${esc(money(plan.flexMonth))}</p>
        <p class="pf-hero__sub">~${esc(moneyShort(Math.round(plan.dailyNorm / 1000) * 1000))}/ngày${plan.boost ? ` · gồm ${esc(moneyShort(plan.boost))} từ thưởng` : ''}${plan.status === 'short' ? ` · thu nền thiếu ${esc(moneyShort(plan.shortBy))}` : ''}</p>
        ${capWarn ? `<p class="pf-hero__sub bd-warn">${capWarn}</p>` : ''}
      </div>`}
      ${habitHTML()}
      ${rows.length ? `<div class="bd-head"><h2 class="section-title">Theo khoản · ${plan?.payday ? 'kỳ này' : 'tháng này'}</h2>${sugg ? '<span class="bd-head__note">số "gợi ý" chưa lưu</span>' : ''}</div>
      <div class="card card--flush home-cats bd-cats"><ul class="list">${rows.map((r) => catRow(r, daysLeft)).join('')}</ul></div>
      ${sugg ? `<button class="btn btn--soft btn--block pf-gap" data-accept>Dùng gợi ý cho các khoản</button>` : ''}` : ''}
      ${noInc ? '' : `<div class="card bd-cap"><span class="bd-cap__k"><b>Mức hôm nay tối đa</b><small>so với định mức ${esc(moneyShort(Math.round((flexOnly / (plan?.days || 30)) / 1000) * 1000))}/ngày, để cuối tháng không bị "mời" tiêu dồn</small></span>
        <div class="segmented bd-cap__seg" role="group" aria-label="Mức hôm nay tối đa"><button type="button" aria-pressed="${mult === 1.5}" data-mult="1.5">1,5×</button><button type="button" aria-pressed="${mult === 2}" data-mult="2">2×</button></div></div>`}
      <div class="bd-head"><h2 class="section-title">Hạn mức khác</h2></div>
      ${others.length ? `<div class="card card--flush set-group">${others.map(rowHTML).join('')}</div>` : '<p class="hint bd-empty">Đặt trần theo thành viên, thẻ chuyến đi hoặc hạn mức tổng bằng nút ＋.</p>'}
      <button class="btn btn--ghost btn--block pf-gap" data-suggest>✨ Gợi ý từ thói quen</button>
      <p class="hint pf-note">Ngân sách theo khoản = thu nhập nền − cố định − để dành, chia theo hạn mức bạn đặt, rồi theo thói quen 3 tháng hoặc mẫu gia đình Việt.</p>`;
    if (params.cat) {
      const el = root.querySelector(`[data-cat="${CSS.escape(params.cat)}"]`);
      if (el) { el.classList.add('is-focus'); setTimeout(() => el.scrollIntoView({ block: 'center' }), 60); }
    }
  }
  // PAYCYCLE_YCPT §5: giai đoạn học thói quen → đủ 2 kỳ thì mời xem đề xuất theo thói quen
  function habitHTML() {
    if (!has('habitStatus')) return '';
    let hs; try { hs = store.habitStatus(); } catch { return ''; }
    if (hs.learning) return `<p class="bd-learn">🌱 Kipi đang học thói quen chi tiêu của bạn · ngày ${hs.day}/${hs.total}. Tới lúc đó hạn mức theo khoản dùng mẫu gia đình Việt hoặc số bạn tự đặt.</p>`;
    if (hs.ready && (!store.meta().habitProposalSeen || params.habit)) {
      return `<div class="card card--tint bd-habit"><p class="bd-habit__t">✨ Đã đủ 2 tháng dữ liệu — xem đề xuất hạn mức theo thói quen của bạn</p>
        <div class="bd-habit__acts"><button type="button" class="btn btn--soft btn--sm" data-habit>Xem đề xuất</button><button type="button" class="btn btn--ghost btn--sm" data-habit-later>Để sau</button></div></div>`;
    }
    return '';
  }
  function openHabit() {
    let pr = null; try { pr = store.habitProposal(ymNow()); } catch (e) { console.warn(e); }
    if (!pr || !pr.rows.length) { ui.toast('Chưa đủ dữ liệu để đề xuất', { type: 'err' }); return; }
    const sh = ui.sheet({ title: 'Đề xuất theo thói quen', content: `<p class="hint pf-sheet-intro">Trung bình chi thực tế các kỳ gần nhất, co lại cho vừa phần chi linh hoạt. Hạn mức bạn tự đặt giữ nguyên.</p>
      <div class="card card--flush set-group">${pr.rows.map((r) => `<div class="row set-row bd-prop"><span class="row__icon" aria-hidden="true">${esc(r.icon || '•')}</span>
        <span class="row__main"><span class="row__title">${esc(r.name)}</span><span class="row__sub money">hiện ${esc(moneyShort(r.current))}</span></span>
        <span class="row__end money"><b>${esc(moneyShort(r.proposed))}</b></span></div>`).join('')}</div>
      <div class="sheet__actions"><button type="button" class="btn btn--primary btn--block" data-apply>Áp dụng ${pr.rows.length} hạn mức</button></div>` });
    sh.body.querySelector('[data-apply]').addEventListener('click', () => {
      try { const n = store.applyHabitProposal(ymNow()).length; ui.toast(`Đã áp dụng ${n} hạn mức theo thói quen`, { type: 'ok' }); } catch (e) { console.warn(e); ui.toast('Chưa áp dụng được', { type: 'err' }); }
      sh.close();
    });
  }
  function catRow(r, n) {
    const ratio = r.budget > 0 ? r.spent / r.budget : r.spent > 0 ? 2 : 0;
    const left = r.budget - r.spent;
    const cls = left < 0 ? 'is-over' : ratio >= 0.85 ? 'is-warn' : '';
    const tag = r.source === 'user' ? (r.auto ? 'đã lưu từ gợi ý' : '') : 'gợi ý';
    const perDay = left > 0 ? ` · ~${esc(moneyShort(Math.round(left / n / 1000) * 1000))}/ngày` : '';
    const canMove = left < 0 && has('moveBudget');
    return `<li class="bd-cat" data-cat="${esc(r.categoryId)}"><button type="button" class="home-cat ${cls}" data-edit-cat="${esc(r.categoryId)}">
      <span class="row__icon home-cat__ic" aria-hidden="true">${esc(r.icon || store.category(r.categoryId)?.icon || '•')}</span>
      <span class="home-cat__main">
        <span class="home-cat__top"><span class="home-cat__name">${esc(r.name)}${tag ? `<span class="home-cat__tag">${esc(tag)}</span>` : ''}</span><span class="home-cat__left money">${left < 0 ? `vượt ${esc(moneyShort(-left))}` : `còn ${esc(moneyShort(left))}`}</span></span>
        <span class="home-cat__bar" aria-hidden="true"><span style="width:${Math.min(100, ratio * 100)}%"></span></span>
        <span class="home-cat__sub money">${esc(moneyShort(r.spent))} / ${esc(moneyShort(r.budget))}${perDay}</span>
      </span></button>
      ${canMove ? `<button type="button" class="btn btn--soft btn--sm bd-move" data-move="${esc(r.categoryId)}">Lấy ${esc(moneyShort(-left))} từ khoản khác</button>` : ''}
    </li>`;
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
  function moveFor(toId) {
    const ym = ymNow();
    const to = rowsCache.find((r) => r.categoryId === toId); if (!to) return;
    const need = to.spent - to.budget;
    const donors = rowsCache.filter((r) => r.categoryId !== toId && r.budget - r.spent > 0).sort((a, b) => (b.budget - b.spent) - (a.budget - a.spent));
    if (!donors.length) { ui.toast('Chưa khoản nào còn dư để chuyển', { type: 'err' }); return; }
    const sh = ui.sheet({ title: `Bù ${moneyShort(need)} cho ${to.name}`, content: `<p class="hint pf-sheet-intro">Chuyển hạn mức trong tháng này, tháng sau trở lại như cũ.</p>
      <div class="card card--flush set-group">${donors.map((d) => { const v = Math.min(need, d.budget - d.spent); return `<button type="button" class="row row--tap set-row" data-from="${esc(d.categoryId)}" data-v="${v}">
        <span class="row__icon" aria-hidden="true">${esc(d.icon || '•')}</span><span class="row__main"><span class="row__title">${esc(d.name)}</span><span class="row__sub">còn ${esc(moneyShort(d.budget - d.spent))}</span></span>
        <span class="row__end money">−${esc(moneyShort(v))}</span></button>`; }).join('')}</div>` });
    sh.body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-from]'); if (!b) return;
      try { store.moveBudget(ym, b.dataset.from, toId, Number(b.dataset.v)); ui.toast(`Đã chuyển ${moneyShort(Number(b.dataset.v))} sang ${to.name}`, { type: 'ok' }); } catch (err) { console.warn(err); ui.toast('Chưa chuyển được', { type: 'err' }); }
      sh.close();
    });
  }
  function editCat(id) {
    const r = rowsCache.find((x) => x.categoryId === id);
    const cur = D.budgets().find((b) => b.scope === 'category' && b.refId === id);
    if (cur) return edit(cur);
    if (id === 'khac' || !store.category(id) && !(r?.cats || r?.categoryIds)) return edit(null);
    edit(null, { scope: 'category', refId: id, amount: r ? r.budget : 0, period: 'month', rollover: false, ...(r && (r.categoryIds || r.cats)?.length > 1 ? { categoryIds: [...(r.categoryIds || r.cats)], name: r.name } : {}) });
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
    if (e.target.closest('[data-habit]')) return openHabit();
    if (e.target.closest('[data-habit-later]')) { store.saveMeta({ habitProposalSeen: true }); params.habit = null; return; }
    const mv = e.target.closest('[data-move]'); if (mv) return moveFor(mv.dataset.move);
    const ec = e.target.closest('[data-edit-cat]'); if (ec) return editCat(ec.dataset.editCat);
    const m = e.target.closest('[data-mult]');
    if (m) { store.saveSettings({ dailyCapMult: Number(m.dataset.mult) }); ui.toast(`Mức hôm nay tối đa ${m.textContent} định mức`, { type: 'ok' }); return; }
    if (e.target.closest('[data-suggest]')) return suggest();
    const r = e.target.closest('[data-id]'); if (r) edit(D.budgets().find((b) => b.id === r.dataset.id));
  });
  draw();
  if (params.suggest === '1') setTimeout(suggest, 80);
  else if (params.new === '1') setTimeout(() => edit(null), 60);
  return store.subscribe(() => draw());
}
