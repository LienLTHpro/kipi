// Tắt hiển thị tính năng khen tiết kiệm cho tới khi chủ sản phẩm duyệt câu chữ (28/12).
export const CELEBRATE_ENABLED = false;

// MỌI câu chữ của tính năng "Tổng kết kỳ ăn mừng tiết kiệm" (docs/ba/SAVINGS_CELEBRATE_YCPT.md) nằm ở file này, dạng dữ liệu dễ thay.
// TRẠNG THÁI: BẢN NHÁP — lời khen lấy từ docs/ba/SAVINGS_PRAISE.md (chưa duyệt), team UX writing đang viết lại toàn bộ.
// View và store KHÔNG viết cứng câu chữ: chỉ đọc PRAISE_TIERS, NO_SURPLUS_LINES, STREAK_BADGES, COPY và điền chỗ trống bằng fill().
// Chỗ trống: {so} = số tiền viết gọn (VD "2,4tr"); các {tên} khác ghi ngay cạnh từng câu.

/** 8 bậc dư tiền: min ≤ dư < max (đồng). */
export const PRAISE_TIERS = Object.freeze([
  { tier: 1, min: 0, max: 1e6, emoji: '🌱', badge: 'Hạt mầm', range: 'dưới 1tr', lines: [
    'Dư {so}, nhỏ thôi nhưng là tiền thật. Tháng sau cứ thế mà lớn dần nhé.',
    'Giữ được {so} là một tháng mình làm chủ ví tiền. Khởi đầu đẹp đấy!',
    'Kiến tha lâu cũng đầy tổ. {so} tháng này là hạt đầu tiên.',
  ] },
  { tier: 2, min: 1e6, max: 2e6, emoji: '🌿', badge: 'Chồi non', range: '1–2tr', lines: [
    '{so} để dành, đủ cho một bữa tối thật ngon cả nhà mà không phải áy náy.',
    'Tiêu có tính toán là thế này đây: {so} nằm yên trong túi.',
    'Chồi đã nhú! {so} tháng này cho thấy mình đang đi đúng hướng.',
  ] },
  { tier: 3, min: 2e6, max: 3e6, emoji: '🐷', badge: 'Heo đất', range: '2–3tr', lines: [
    '{so}! Con heo đất nhà mình vừa nặng thêm một chút.',
    'Giữ được {so} giữa bao nhiêu cám dỗ, tháng này đáng được tự thưởng một ly cà phê.',
    'Ba tháng như thế này là đủ một quỹ nhỏ cho chuyến đi chơi rồi.',
  ] },
  { tier: 4, min: 3e6, max: 5e6, emoji: '🪺', badge: 'Tổ ấm', range: '3–5tr', lines: [
    '{so}, mình vừa xây thêm một viên gạch cho tổ ấm.',
    'Không phải ai cũng làm được: chi đủ, sống vui, vẫn dư {so}.',
    'Tháng này mình tiêu như một người quản gia giỏi. {so} là phần thưởng xứng đáng.',
  ] },
  { tier: 5, min: 5e6, max: 7e6, emoji: '🍯', badge: 'Hũ vàng', range: '5–7tr', lines: [
    '{so}! Hũ vàng đầy dần, quỹ dự phòng của cả nhà vững hơn hẳn.',
    'Kỷ luật có vị ngọt, và {so} tháng này chính là nó.',
    'Cứ đà này, mỗi năm nhà mình có thêm một khoản đáng kể mà không cần làm thêm giờ.',
  ] },
  { tier: 6, min: 7e6, max: 10e6, emoji: '💎', badge: 'Rương báu', range: '7–10tr', lines: [
    '{so}, tháng này mình chi tiêu chẳng kém người làm tài chính chuyên nghiệp.',
    'Rương báu mở rồi! {so} là kết quả của rất nhiều lần nói "thôi, để lần sau".',
    'Dư {so} là thêm một bước gần tới những mục tiêu lớn của cả nhà.',
  ] },
  { tier: 7, min: 10e6, max: 20e6, emoji: '⛰️', badge: 'Ngọn núi', range: '10–20tr', lines: [
    'Hơn chục triệu, {so}! Đây là tháng để cả nhà cùng tự hào.',
    '{so} không đến từ may mắn, mà từ hàng trăm quyết định nhỏ đúng đắn mỗi ngày.',
    'Ngọn núi tiết kiệm đã thành hình. Hãy cho {so} này một nơi làm việc xứng đáng nhé.',
  ] },
  { tier: 8, min: 20e6, max: Infinity, emoji: '👑', badge: 'Vương miện', range: 'trên 20tr', lines: [
    '{so}! Tháng này xứng đáng được đóng khung treo tường.',
    'Đỉnh cao của sự khéo léo: sống đủ đầy mà vẫn giữ được {so}.',
    'Vương miện tháng này thuộc về nhà mình. Kế hoạch lớn nào cũng bắt đầu từ những tháng như thế.',
  ] },
]);

/** Tháng không dư / vượt (không trách). Chỉ số bậc dùng để xoay vòng: 0. */
export const NO_SURPLUS_LINES = Object.freeze([
  'Tháng này hơi chật một chút, không sao cả. Kipi đã ghi lại khoản nào làm vượt để tháng sau mình liệu trước.',
  'Có những tháng nhiều việc phải chi. Điều quan trọng là mình biết rõ tiền đã đi đâu.',
]);

/** Huy hiệu chuỗi kỳ dư liên tiếp. */
export const STREAK_BADGES = Object.freeze([
  { n: 3, emoji: '🔥', badge: 'Dư liền 3 kỳ' },
  { n: 6, emoji: '🌟', badge: 'Dư liền 6 kỳ' },
  { n: 12, emoji: '🏆', badge: 'Dư liền 12 kỳ' },
]);

/** Điền chỗ trống {tên} trong một câu. Thiếu giá trị thì để trống. */
export function fill(tpl, vars = {}) {
  return String(tpl ?? '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : String(vars[k])));
}

/** Các câu chữ khác (bản nháp, chờ UX writing). */
export const COPY = Object.freeze({
  // Lời khen khi ẩn số tiền (chia sẻ không kèm số): thay cho {so}
  hiddenAmount: 'một khoản',
  // "Khoản dư này đi đâu" — store.surplusTargets
  targets: {
    heading: 'Khoản dư này đi đâu',
    disclaimer: 'Thông tin tổng hợp để tham khảo, Kipi không tư vấn đầu tư.',
    emergencyGoalTitle: 'Góp vào {name}',                          // {name} = tên mục tiêu dự phòng
    emergencyGoalText: 'Còn thiếu {need} để đủ mục tiêu dự phòng',  // {need}
    emergencyTitle: 'Quỹ dự phòng',
    emergencyNone: 'Chưa có quỹ dự phòng. Nên có {target} tháng chi tiêu thiết yếu (~{amount})',               // {target} {amount}
    emergencySome: 'Quỹ dự phòng mới đủ ~{months} tháng chi tiêu thiết yếu, nên có {target} tháng (~{amount})', // {months}
    emergencyCta: 'Tạo quỹ',
    goalTitle: 'Góp cho {name}',
    goalText: 'Đã có {pct}%',                                       // {pct}
    goalNeed: ' · cần ~{need}/tháng',                               // nối sau goalText
    goalCta: 'Góp {amount}',
    goalDone: 'Đã góp {amount} vào {name}',
    goalConfirmTitle: 'Góp vào {name}?',
    goalConfirmMsg: 'Kipi ghi một khoản để dành {amount} cho mục tiêu này. Nhớ chuyển tiền thật sang tài khoản tiết kiệm nhé.',
    goalConfirmOk: 'Ghi khoản góp',
    goalConfirmCancel: 'Thôi',
    ratesTitle: 'Gửi tiết kiệm 12 tháng',
    ratesText: 'Lãi suất cao nhất Kipi tổng hợp được tuần này',
    ratesSource: 'Nguồn: {source} · cập nhật {date}',
    ratesEmptyTitle: 'Gửi tiết kiệm',
    ratesEmpty: 'Chưa có số liệu lãi suất tuần này',
    longTitle: 'Kênh dài hạn (thông tin)',
    // không nêu tên sản phẩm cụ thể
    longText: 'Với khoản để lâu trên 3 năm, nhiều gia đình chia một phần sang chứng chỉ quỹ (qua công ty quản lý quỹ được cấp phép) hoặc vàng; cả hai lên xuống theo thị trường, chỉ nên dùng tiền nhàn rỗi.',
  },
  // Màn Tổng kết kỳ
  screen: {
    title: 'Tổng kết {label}',                    // {label} = "kỳ lương 5/1–4/2" / "tháng 1/2027"
    aria: 'Tổng kết kỳ',
    kicker: 'Kỳ này nhà mình dư',
    noneEmoji: '🌤️',
    notReady: 'Kỳ này chưa đủ dữ liệu để tổng kết',
    notReadyHint: 'Ghi đều hằng ngày, cuối kỳ sau Kipi sẽ tổng kết cho bạn.',
    kickerNone: 'Kỳ này chưa dư',
    badgeNew: 'Huy hiệu {badge}',
    moreThanPrev: 'Hơn kỳ trước {amount}',
    lessThanPrev: 'Kỳ trước dư {amount}',
    sameAsPrev: 'Bằng kỳ trước',
    best: '{name} ít hơn hạn mức {amount}',
    streak: 'Dư liền {n} kỳ',
    overHead: 'Khoản làm vượt',
    overRow: '{name} vượt {amount}',
    rebudget: 'Chia lại tiền chi tiêu',
    share: 'Chia sẻ',
    close: 'Đóng',
    later: 'Để sau',
    shared: 'Đã lưu ảnh thẻ khen',
    shareErr: 'Chưa chia sẻ được, bạn thử lại nhé',
    cardBrand: '{name} · {slogan}', // điền BRAND.name, BRAND.slogan (js/brand.js)
  },
  // Báo cáo: thẻ xem lại + bộ sưu tập huy hiệu
  reports: {
    cardTitle: 'Tổng kết {label}',
    cardSub: 'Dư {amount} · {badge}',
    cardSubNone: 'Xem khoản làm vượt và câu động viên',
    collection: 'Bộ sưu tập huy hiệu',
    collectionSub: '{got}/{total} huy hiệu',
    times: '×{n} lần',
    locked: 'Dư từ {min} để mở',
    lockedFirst: 'Dư kỳ đầu tiên để mở',
    streakLocked: 'Dư liền {n} kỳ để mở',
    empty: 'Hết kỳ đầu tiên, huy hiệu sẽ sáng dần ở đây.',
    streakHead: 'Chuỗi kỳ dư',
  },
  // Trang chủ: dòng động lực trong kỳ — {amount} {badge} {emoji}
  nudge: 'Cứ đà này cuối kỳ dư ~{amount} — huy hiệu {badge} {emoji}',
  nudgeHide: 'Ẩn tới hết kỳ',
  // Cài đặt
  settings: {
    nudgeTitle: 'Dòng động lực tiết kiệm',
    nudgeSub: 'Trang chủ báo cuối kỳ dư bao nhiêu',
    shareTitle: 'Hiện số tiền khi chia sẻ',
    shareSub: 'Tắt thì ảnh thẻ khen không có số dư',
  },
});
