// Màn "Tổng kết tháng" khen tiết kiệm (docs/ba/SAVINGS_CELEBRATE_YCPT.md §2, §3, §5). Route: #/celebrate?ym=YYYY-MM[&auto=1][&from=reports]
// Câu chữ: CHỈ lấy từ js/data/praise.js (COPY, PRAISE_TIERS, NO_SURPLUS_LINES), bản chốt docs/ba/COPY_APPROVED.md.
import { money, moneyShort, escapeHTML as esc } from '../format.js';
import { praiseText } from '../analysis.js';
import { COPY, fill } from '../data/praise.js';
import { BRAND } from '../brand.js';
import { loadMarket } from './market.js';

const C = COPY.screen, T = COPY.targets;
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const dm = (s) => (s ? `${Number(String(s).slice(8, 10))}/${Number(String(s).slice(5, 7))}` : '');
const pct = (v) => `${String(Math.round(v * 10) / 10).replace('.', ',')}%`;
/** Tiêu đề màn: người nhận lương "Tổng kết tháng chi tiêu 5/1–4/2"; tính từ ngày 1 "Tổng kết tháng 1/2027". */
export const reviewTitle = (r) => (r.payday ? fill(C.titlePayday, { label: `${dm(r.from)}–${dm(r.to)}` }) : fill(C.titleCalendar, { label: `${Number(String(r.ym).slice(5, 7))}/${String(r.ym).slice(0, 4)}` }));

/** Linh vật Kipi: gà con neon ôm đồng xu vàng (SVG thuần, theo DESIGN.md §2.3 PA C). */
export function mascotSVG(size = 120) {
  return `<svg class="cel-mascot" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
    <defs><radialGradient id="celBody" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#B9FFEA"/><stop offset=".55" stop-color="#3EF0C0"/><stop offset="1" stop-color="#14C29A"/></radialGradient>
    <linearGradient id="celCoin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE08A"/><stop offset="1" stop-color="#F0A800"/></linearGradient></defs>
    <path d="M60 14c3-6 10-7 12-2-4 0-7 2-8 5z" fill="#3EF0C0"/>
    <ellipse cx="60" cy="66" rx="40" ry="38" fill="url(#celBody)"/>
    <ellipse cx="44" cy="54" rx="5" ry="6" fill="#0B3B2E"/><ellipse cx="76" cy="54" rx="5" ry="6" fill="#0B3B2E"/>
    <circle cx="46" cy="52" r="1.8" fill="#fff"/><circle cx="78" cy="52" r="1.8" fill="#fff"/>
    <ellipse cx="34" cy="66" rx="6" ry="3.6" fill="#FF9AA8" opacity=".75"/><ellipse cx="86" cy="66" rx="6" ry="3.6" fill="#FF9AA8" opacity=".75"/>
    <path d="M54 62l6 6 6-6z" fill="#FFB020"/>
    <circle cx="60" cy="88" r="17" fill="url(#celCoin)" stroke="#C98700" stroke-width="2"/>
    <text x="60" y="94" text-anchor="middle" font-family="Be Vietnam Pro, system-ui, sans-serif" font-size="17" font-weight="700" fill="#7A4E00">đ</text>
    <path d="M26 82c6-6 14-6 18 2-6 4-14 4-18-2zM94 82c-6-6-14-6-18 2 6 4 14 4 18-2z" fill="#14C29A"/>
    <path d="M92 20l4-6M100 28l6-3M88 14l1-6" stroke="#FFC83D" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

/** Confetti nhẹ bằng canvas (≈1,6 giây). Không chạy khi người dùng bật giảm chuyển động. */
function confetti(host) {
  if (reduceMotion() || !host) return () => {};
  const cv = document.createElement('canvas'); cv.className = 'cel-confetti'; cv.setAttribute('aria-hidden', 'true');
  host.append(cv);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = host.clientWidth, H = host.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d'); if (!g) return () => {};
  g.scale(dpr, dpr);
  const colors = ['#3EF0C0', '#FFC83D', '#FFFFFF', '#8CFFE0', '#FFB4A3'];
  const ps = Array.from({ length: 70 }, () => ({ x: W / 2 + (Math.random() - 0.5) * 60, y: H * 0.35, vx: (Math.random() - 0.5) * 7, vy: -Math.random() * 7 - 3,
    s: 4 + Math.random() * 5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: colors[(Math.random() * colors.length) | 0] }));
  let raf = 0; const t0 = performance.now();
  const step = (t) => {
    const k = (t - t0) / 1600;
    g.clearRect(0, 0, W, H);
    if (k >= 1) { cv.remove(); return; }
    g.globalAlpha = Math.max(0, 1 - k * k);
    for (const p of ps) {
      p.vy += 0.22; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
    }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => { cancelAnimationFrame(raf); cv.remove(); };
}

/** Xuống dòng cho canvas. */
function wrap(g, text, maxW) {
  const words = String(text).split(/\s+/); const lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}

/** Ảnh thẻ khen 1080×1350 (PNG). showAmount=false → không có số dư, lời khen thay {so}. */
export async function drawShareCard(r, { showAmount = true } = {}) {
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
  const g = cv.getContext('2d');
  try { await document.fonts?.ready; } catch { /* bỏ qua */ }
  const F = (w, s) => `${w} ${s}px "Be Vietnam Pro", system-ui, sans-serif`;
  const bg = g.createLinearGradient(0, 0, 1080, 1350); bg.addColorStop(0, '#17775C'); bg.addColorStop(0.55, '#0E4A3A'); bg.addColorStop(1, '#0A3528');
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350);
  const glow = g.createRadialGradient(900, 160, 10, 900, 160, 420); glow.addColorStop(0, 'rgba(255,200,61,.28)'); glow.addColorStop(1, 'rgba(255,200,61,0)');
  g.fillStyle = glow; g.fillRect(0, 0, 1080, 1350);
  // linh vật
  const img = new Image();
  const svg = mascotSVG(360).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  await new Promise((ok) => { img.onload = ok; img.onerror = ok; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
  try { g.drawImage(img, 360, 110, 360, 360); } catch { /* bỏ qua */ }
  const tier = r.tierInfo;
  g.textAlign = 'center';
  g.font = F(400, 120); g.fillText(tier ? tier.emoji : C.noneEmoji, 820, 210);
  g.fillStyle = '#FFC83D'; g.font = F(600, 44);
  if (tier) g.fillText(fill(C.badgeNew, { badge: tier.badge }), 540, 560);
  g.fillStyle = '#C9E9DD'; g.font = F(500, 36); g.fillText(reviewTitle(r), 540, 630);
  let y = 720;
  if (showAmount && r.surplus > 0) { g.fillStyle = '#FFFFFF'; g.font = F(600, 120); g.fillText(money(r.surplus), 540, 790); y = 880; }
  g.fillStyle = '#FFFFFF'; g.font = F(500, 42);
  const line = praiseText(r, { hidden: !showAmount });
  for (const l of wrap(g, line, 900).slice(0, 6)) { g.fillText(l, 540, y); y += 58; }
  g.fillStyle = '#3EF0C0'; g.font = F(600, 34); g.fillText(fill(C.cardBrand, { name: BRAND.name, slogan: BRAND.slogan }), 540, 1270);
  return new Promise((ok) => cv.toBlob((b) => ok(b), 'image/png'));
}

export function render(root, ctx) {
  const { store, ui, navigate, params = {} } = ctx;
  root.classList.add('cel');
  const ym = /^\d{4}-\d{2}$/.test(params.ym || '') ? params.ym : null;
  let r;
  try { r = store.savingsReview(ym); } catch (e) { console.error(e); r = null; }
  if (r?.ym) store.markCelebrationSeen(r.ym);
  const back = () => navigate(params.from === 'reports' ? 'reports' : 'home');
  let stopConfetti = () => {};

  const head = `<header class="cel-top">
      <button type="button" class="icon-btn" data-close aria-label="${esc(C.close)}">${ui.icon('close', 22)}</button>
      ${r?.status === 'ok' && r.surplus > 0 ? `<button type="button" class="icon-btn" data-share aria-label="${esc(C.share)}">${ui.icon('share', 20)}</button>` : ''}
    </header>`;

  if (!r || r.status !== 'ok') {
    root.innerHTML = `${head}<div class="empty cel-empty"><div class="empty__art" aria-hidden="true">🌱</div>
      <h3>${esc(C.notReady)}</h3><p>${esc(C.notReadyHint)}</p><button type="button" class="btn btn--soft btn--sm" data-close>${esc(C.close)}</button></div>`;
    root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', back));
    return;
  }

  const has = r.surplus > 0;
  const tier = r.tierInfo;
  const praise = praiseText(r);
  const chips = [];
  if (has && r.delta != null) chips.push(r.delta > 0 ? fill(C.moreThanPrev, { amount: moneyShort(r.delta) }) : r.delta < 0 ? fill(C.lessThanPrev, { amount: moneyShort(r.prev.surplus) }) : C.sameAsPrev);
  if (has && r.streak >= 2) chips.push(`🌿 ${fill(C.streak, { n: r.streak })}`);

  root.innerHTML = `${head}
    <section class="card card--hero cel-hero${has ? '' : ' cel-hero--none'}" aria-label="${esc(C.aria)}" data-hero>
      <p class="cel-period">${esc(reviewTitle(r))}</p>
      <div class="cel-art">${mascotSVG(128)}<span class="cel-tier" aria-hidden="true">${has ? tier.emoji : C.noneEmoji}</span></div>
      ${has ? `<span class="badge badge--gold cel-badge">${esc(fill(C.badgeNew, { badge: tier.badge }))}</span>` : ''}
      <p class="cel-kicker">${esc(has ? C.kicker : C.kickerNone)}</p>
      ${has ? `<p class="cel-amt num">${esc(money(r.surplus))}</p>` : ''}
      <p class="cel-praise">${esc(praise)}</p>
      ${chips.length ? `<ul class="cel-chips">${chips.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
    </section>
    ${has && r.best ? `<section class="section cel-best"><h2 class="section-title">${esc(C.bestHead)}</h2>
      <div class="card card--flush"><ul class="list"><li class="row"><span class="row__icon" aria-hidden="true">${esc(r.best.icon || '🏅')}</span>
        <span class="row__main"><span class="row__title">${esc(fill(C.best, { name: r.best.name, amount: moneyShort(r.best.diff) }))}</span></span></li></ul></div></section>` : ''}
    ${!has && r.overs.length ? `<section class="section cel-over"><h2 class="section-title">${esc(C.overHead)}</h2>
      <div class="card card--flush"><ul class="list">${r.overs.map((o) => `<li class="row"><span class="row__icon" aria-hidden="true">${esc(o.icon || '📦')}</span>
        <span class="row__main"><span class="row__title">${esc(fill(C.overRow, { name: o.name, amount: moneyShort(o.over) }))}</span></span></li>`).join('')}</ul></div></section>` : ''}
    ${has ? `<section class="section cel-where" aria-labelledby="cel-where-h"><h2 class="section-title" id="cel-where-h">${esc(T.heading)}</h2>
      <p class="cel-lead small muted">${esc(T.lead)}</p><div class="cel-targets" data-targets></div><p class="cel-disc tiny">${esc(T.disclaimer)}</p></section>` : ''}
    <div class="cel-actions">
      ${has ? `<button type="button" class="btn btn--primary btn--block" data-share>${ui.icon('share', 18)}<span>${esc(C.share)}</span></button>`
    : `<a class="btn btn--primary btn--block" href="#/budgets">${esc(C.rebudget)}</a>`}
      <a class="btn btn--soft btn--block" href="#/reports?badges=1">${esc(C.badges)}</a>
      <button type="button" class="btn btn--ghost btn--block" data-close>${esc(C.close)}</button>
    </div>`;

  function targetsHTML(market) {
    const t = store.surplusTargets(r.surplus, { market });
    return t.items.map((it) => {
      let end = '', extra = '';
      if (it.goalId && it.amount > 0) end = `<button type="button" class="btn btn--soft btn--sm" data-goal="${esc(it.goalId)}" data-amt="${it.amount}" data-name="${esc(it.title)}">${esc(fill(T.goalCta, { amount: moneyShort(it.amount) }))}</button>`;
      else if (it.href) end = `<a class="btn btn--soft btn--sm" href="${esc(it.href)}">${esc(it.key === 'rates' ? T.ratesCta : T.emergencyCta)}</a>`;
      if (it.rates?.length) {
        extra = `<ol class="cel-rates">${it.rates.map((x) => `<li><span>${esc(x.bank)}</span><b class="num">${esc(pct(x.rate))}</b></li>`).join('')}</ol>
          <p class="tiny muted cel-src">${esc(fill(T.ratesSource, { source: it.source?.name || '', date: dm(it.asOf) }))}</p>`;
      }
      // gợi ý lãi suất: câu dài, nút "Xem danh sách" đặt dưới danh sách để chữ không bị ép hẹp
      if (it.key === 'rates' && end) { extra += `<div class="cel-target__cta">${end}</div>`; end = ''; }
      return `<div class="card cel-target cel-target--${it.key}"><div class="cel-target__row"><span class="cel-target__ic" aria-hidden="true">${esc(it.icon)}</span>
        <span class="cel-target__main"><b>${esc(it.title)}</b><span class="small muted">${esc(it.text)}</span></span>${end}</div>${extra}</div>`;
    }).join('');
  }
  const slot = root.querySelector('[data-targets]');
  if (slot) {
    slot.innerHTML = targetsHTML(null);
    loadMarket().then((m) => { if (slot.isConnected && m?.data) slot.innerHTML = targetsHTML(m.data); }).catch(() => {});
  }

  async function share() {
    const show = store.settings().shareAmount !== false;
    try {
      const blob = await drawShareCard(r, { showAmount: show });
      if (!blob) throw new Error('canvas');
      const name = `kipi-tong-ket-${r.ym}.png`;
      const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      if (file && navigator.canShare?.({ files: [file] }) && navigator.share) { await navigator.share({ files: [file], title: 'Kipi' }); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      ui.toast(C.shared, { type: 'ok' });
    } catch (e) { if (e?.name !== 'AbortError') { console.warn(e); ui.toast(C.shareErr, { type: 'err' }); } }
  }

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-close')) back();
    else if (b.hasAttribute('data-share')) share();
    else if (b.dataset.goal) {
      const amt = Number(b.dataset.amt);
      const ok = await ui.confirm({ title: fill(T.goalConfirmTitle, { name: b.dataset.name }), message: fill(T.goalConfirmMsg, { amount: money(amt) }), okText: T.goalConfirmOk, cancelText: T.goalConfirmCancel });
      if (!ok) return;
      try {
        store.contributeGoal(b.dataset.goal, amt, { ym: r.ym });
        ui.toast(fill(T.goalDone, { amount: moneyShort(amt), name: store.goal(b.dataset.goal)?.title || '' }), { type: 'ok' });
        root.querySelectorAll('[data-goal]').forEach((x) => { x.disabled = true; });
      } catch (err) { console.error(err); ui.toast(C.shareErr, { type: 'err' }); }
    }
  });

  if (has) requestAnimationFrame(() => { stopConfetti = confetti(root.querySelector('[data-hero]')); });
  return () => stopConfetti();
}
