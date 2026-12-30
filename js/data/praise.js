// Bật tính năng khen tiết kiệm: câu chữ đã chốt ở docs/ba/COPY_APPROVED.md (30/12), chị Li duyệt trên sản phẩm.
export const CELEBRATE_ENABLED = true;

// MỌI câu chữ của tính năng "Tổng kết tháng, khen tiết kiệm" (docs/ba/SAVINGS_CELEBRATE_YCPT.md) nằm ở file này, dạng dữ liệu dễ thay.
// Nguồn: docs/ba/COPY_APPROVED.md (bản hài hước, giọng gà con Kipi; huy hiệu chủ đề Khu vườn). Sửa câu thì sửa ở đây, giữ nguyên chỗ trống.
// View và store KHÔNG viết cứng câu chữ: chỉ đọc PRAISE_TIERS, NO_SURPLUS_LINES, STREAK_BADGES, NUDGE_LINES, COPY và điền chỗ trống bằng fill().
// Chỗ trống trong lời khen (analysis.praiseVars):
//   {so}              số tiền dư của tháng, viết kiểu câu văn: "2,4 triệu", "850 nghìn"
//   {khoan_tot}       tên khoản chi ít hơn hạn mức nhiều nhất (từ 10% hạn mức trở lên)
//   {hon_thang_truoc} phần dư nhiều hơn tháng trước
//   {ca_nam}          {so} × 12, làm tròn tới triệu ("28 triệu"); câu đã có chữ "khoảng" phía trước
// Mỗi bậc 5 câu xoay vòng không lặp. alt4 (câu 4b) thay câu 4 khi không có {khoan_tot}; alt5 (câu 5b) thay câu 5 khi chưa có
// tháng trước hoặc tháng này dư không nhiều hơn tháng trước.

/** 8 bậc dư tiền: min ≤ dư < max (đồng). */
export const PRAISE_TIERS = Object.freeze([
  { tier: 1, min: 0, max: 1e6, emoji: '🌱', badge: 'Hạt mầm', range: 'dưới 1tr', lines: [
    'Tháng này ví có lúc kêu cứu, giỏ hàng có lúc vẫy gọi, vậy mà bạn vẫn giữ lại được {so}. Hạt mầm đầu tiên đã xuống đất, Kipi xin tưới ngay!',
    '{so} này là bao nhiêu lần bạn đứng trước quán trà sữa rồi lặng lẽ đi tiếp. Heo đất cảm động lắm, chỉ là nó không nói ra thôi.',
    'Nếu tháng nào cũng gieo đều thế này, cuối năm vườn sẽ có khoảng {ca_nam}. Cây to nào cũng từng bé tí như hạt mầm này cả.',
    'Khoản {khoan_tot} tháng này ngoan hiếm thấy, chưa hết hạn mức đã tự biết dừng. Kipi phải chụp màn hình lại làm kỷ niệm.',
    'Hơn tháng trước {hon_thang_truoc} rồi đấy. Bước nhỏ thôi, nhưng là bước tiến, Kipi đo kỹ rồi.',
  ], alt4: 'Tháng này đồng nào đi đâu cũng có tên có tuổi, nên mới giữ lại được {so}. Ghi chép chăm thế này, đến tiền cũng phải nể.',
  alt5: 'Thu không thiếu, chi không lố, còn dư {so} mang về vườn. Tháng sau Kipi lại đứng đây chờ khen tiếp.' },
  { tier: 2, min: 1e6, max: 2e6, emoji: '🌿', badge: 'Chồi non', range: '1–2tr', lines: [
    'Ăn đủ bữa, xăng đủ bình, việc nhà lo đủ, cuối tháng vẫn còn {so}. Kipi kiểm tra rồi, tiền thật hẳn hoi, không phải tiền mơ.',
    '{so} đủ cho cả nhà một bữa lẩu ra trò mà vẫn còn phần để cất. Vừa có cái ăn vừa có cái để, chồi non cũng phải gật gù.',
    'Nếu tưới đều {so} mỗi tháng, cuối năm chồi non này lên được khoảng {ca_nam}. Cây cũng như tiền, chỉ sợ mình quên tưới.',
    'Khoản {khoan_tot} tháng này biết điều ghê, chưa chạm hạn mức đã tự lùi. Giá mà khoản nào cũng hiểu chuyện như thế.',
    'Hơn tháng trước {hon_thang_truoc}, chồi non đang vươn lên thấy rõ. Cứ đà này, Kipi phải đi mua chậu to hơn.',
  ], alt4: 'Hạn mức đặt từ đầu tháng, cuối tháng vẫn còn {so}, vậy là bạn đặt khéo mà giữ cũng khéo. Tháng sau Kipi bấm nút "lặp lại".',
  alt5: 'Cuối tháng còn {so}, ví bạn chính thức nghỉ chơi trốn tìm với tiền. Từ giờ tiền đi đâu, bạn đều biết.' },
  { tier: 3, min: 2e6, max: 3e6, emoji: '🪴', badge: 'Cây con', range: '2–3tr', lines: [
    'Sale ngày đôi gọi, flash sale nửa đêm réo, bạn vẫn ôm về được {so}. Bản lĩnh này Kipi phải ghi vào sổ vàng.',
    '{so} không còn là tiền lẻ nữa rồi. Bạn sớm giao cho nó một nhiệm vụ, kẻo nó lẳng lặng chui vào đơn đồ ăn giao tận cửa.',
    'Nếu giữ đều {so} mỗi tháng, cuối năm cây con này cao khoảng {ca_nam}. Đến lúc ấy, cây đã đủ bóng cho cả nhà ngồi hóng mát.',
    'Khoản {khoan_tot} là cầu thủ xuất sắc nhất tháng: chi dưới hạn mức mà cả nhà chẳng ai kêu thiếu. Bớt đúng chỗ thế này là có nghề rồi.',
    'Hơn tháng trước {hon_thang_truoc}, cây con lại nhích thêm một đốt. Cứ đà này, Kipi phải kiễng chân mới thấy ngọn.',
  ], alt4: 'Tính trước từng khoản, chi đúng từng khoản, cuối tháng còn {so}. Kế hoạch đầu tháng của bạn đúng là không phải lập cho vui.',
  alt5: 'Một tháng tính toán đâu ra đấy, và kết quả là {so} nằm ngoan trong túi. Tháng sau làm lại y chang, Kipi không đòi gì thêm.' },
  { tier: 4, min: 3e6, max: 5e6, emoji: '🌼', badge: 'Nụ hoa đầu mùa', range: '3–5tr', lines: [
    'Câu "để lần sau" tháng này làm việc hết công suất, giỏ hàng nằm im cả tháng, và thành quả là {so}. Kipi đề nghị tăng lương cho câu "để lần sau".',
    '{so} đủ để mở một quỹ dự phòng tử tế. Lần tới xe hỏng hay tủ lạnh dở chứng, bạn chỉ cần thở dài chứ không cần cuống.',
    'Nếu tháng nào cũng nở đều thế này, cuối năm vườn có khoảng {ca_nam}. Lúc ấy bố mẹ hỏi "dạo này thế nào", bạn cứ mỉm cười bí hiểm.',
    'Khoản {khoan_tot} tháng này tiêu ít hơn hạn mức hẳn một khúc, mà chẳng ai phải nhịn gì. Bớt kiểu này Kipi gọi là khéo, chứ không phải ki đâu nhé.',
    'Hơn tháng trước {hon_thang_truoc}! Phong độ có thể nhất thời, chứ tháng nào cũng hơn tháng trước thì là đẳng cấp rồi.',
  ], alt4: 'Việc cần chi vẫn chi đủ, cuối tháng vẫn còn {so}. Sống thoải mái mà ví vẫn có da có thịt, công thức này bạn giữ kỹ nhé.',
  alt5: 'Cả tháng lo trăm thứ mà cuối tháng vẫn còn {so}. Heo đất chắc đang đi khoe khắp xóm.' },
  { tier: 5, min: 5e6, max: 7e6, emoji: '🌸', badge: 'Vườn ra hoa', range: '5–7tr', lines: [
    'Vườn ra hoa thật rồi: cả tháng chi đúng thứ cần, cuối tháng thu về {so}. Kipi đang nhảy tưng tưng, ai can cũng không dừng.',
    '{so} đủ sức gánh một việc ra trò, như góp cho mục tiêu đang theo hay gửi tiết kiệm 6 đến 12 tháng. Có chỗ đứng đàng hoàng rồi thì tiền ít khi đi lạc.',
    'Nếu cả năm giữ được nhịp này, vườn sẽ có khoảng {ca_nam}. Đủ để cả nhà tính một chuyến đi xa mà không phải nhìn hóa đơn bằng nửa con mắt.',
    'Khoản {khoan_tot} tháng này chi ít hơn hạn mức đáng kể. Một khoản chịu nhường, cả bảng chi tiêu cũng phải nể mà bớt theo.',
    'Hơn tháng trước {hon_thang_truoc}, vườn không chỉ ra hoa mà còn ra thêm hoa. Kipi tìm lọ cắm không kịp.',
  ], alt4: 'Cả tháng không chi vội, không mua bốc đồng, cuối tháng còn {so}. Bình tĩnh trước nút "Thanh toán" là cả một môn võ, và bạn đang lên đai.',
  alt5: 'Kipi ghim mốc {so} lên tường làm kỷ lục của tháng. Tháng sau phá được kỷ lục, Kipi bao một lời khen to hơn.' },
  { tier: 6, min: 7e6, max: 10e6, emoji: '🌳', badge: 'Cây vững gốc', range: '7–10tr', lines: [
    'Kipi vừa đếm lại số 0 hai lần cho chắc: đúng là {so}. Bao nhiêu khoản chi được cân nhắc kỹ, giờ gom lại thành một gốc cây vững chãi.',
    'Thêm {so} này, quỹ dự phòng vững thêm một bậc. Mai kia có ốm đau hay công việc chòng chành, bạn vẫn ngủ ngon được.',
    'Nếu mười hai tháng đều được như tháng này, vườn sẽ có khoảng {ca_nam}. Dự định ấp ủ bấy lâu có thể bắt đầu chọn ngày khởi công rồi đấy.',
    'Khoản {khoan_tot} là nơi bạn tiết kiệm đậm nhất tháng. Biết tiền hay chuồn qua cửa nào, chặn đúng cửa đó là xong.',
    'Thêm {hon_thang_truoc} so với tháng trước, gốc cây lại bám sâu thêm một tấc. Gió to cỡ nào, vườn này cũng đứng vững.',
  ], alt4: 'Còn {so} mà cả nhà chẳng ai phải nhịn món gì. Kipi xin phép gọi bạn là cao thủ từ hôm nay.',
  alt5: 'Lo đủ mọi việc trong nhà mà vẫn còn {so}, tháng này đáng được đóng khung. Kipi đi tìm khung đây.' },
  { tier: 7, min: 10e6, max: 20e6, emoji: '🍊', badge: 'Mùa trĩu quả', range: '10–20tr', lines: [
    'Mùa trĩu quả! {so} trong một tháng, Kipi ôm đồng xu mà run cả cánh. Mỗi người bớt một chút, nghĩ thêm một chút, gộp lại thành cả một mùa.',
    '{so} là khoản làm nên chuyện được, đừng để nó nằm lơ ngơ trong tài khoản. Xem qua vài gợi ý bên dưới rồi hãy quyết, tiền to thì cứ thong thả.',
    'Nếu cả năm giữ được phong độ này, vườn có khoảng {ca_nam}. Sửa nhà, đổi xe hay lo cho con học tiếp, chuyện nào cũng có thể bàn "khi nào" thay vì "bao giờ mới".',
    'Khoản {khoan_tot} tháng này hạ cánh sâu dưới hạn mức. Chủ động được đến từng khoản thế này, mục tiêu lớn đang tự đi bộ lại gần bạn đấy.',
    'Đã ở mức này mà vẫn hơn tháng trước {hon_thang_truoc}? Kipi xin rút lại mọi lời khen cũ, vì chúng không còn đủ to nữa.',
  ], alt4: 'Cả tháng chi đâu ra đấy, cuối tháng còn {so}. Tối nay cả nhà xứng đáng một bữa ăn mừng, ăn xong nhớ ghi vào Kipi nhé.',
  alt5: 'Sống vẫn đủ đầy, cuối tháng vẫn còn {so}. Ai bảo muốn để dành là phải ăn mì tôm cả tháng, mời qua đây xem.' },
  { tier: 8, min: 20e6, max: Infinity, emoji: '🏡', badge: 'Vườn sum suê', range: 'từ 20tr', lines: [
    'Bật nhạc lên nào: {so} trong một tháng! Từng khoản chi đều được cân nhắc tỉnh táo, giờ vườn sum suê đến mức hàng xóm phải ngó qua hàng rào.',
    'Với {so}, bạn có cả một bàn lựa chọn: quỹ dự phòng, mục tiêu lớn hay để dành dài hơi. Tiền càng nhiều càng không vội, cứ pha ấm trà rồi hãy quyết.',
    'Nếu giữ được như vậy cả năm, vườn sẽ có khoảng {ca_nam}. Mua nhà, cho con đi học xa hay lo cho tuổi già, kế hoạch nào cũng mê những tháng như thế này.',
    'Tháng đã xuất sắc mà khoản {khoan_tot} vẫn nổi bật nhất. Kipi xin mời khoản này lên phát biểu cảm nghĩ.',
    'Đỉnh thế này rồi mà vẫn hơn tháng trước {hon_thang_truoc}. Kipi chính thức hết chữ, phần khen còn lại mời cả nhà tự nói với nhau.',
  ], alt4: 'Giữ lại được {so} trong một tháng là chuyện của kỷ luật chứ không phải may mắn. Kipi đứng dậy vỗ cánh, vỗ đến mỏi thì thôi.',
  alt5: 'Một tháng để ra {so}, và cái nếp làm ra con số ấy còn quý hơn chính nó. Vườn sum suê thế này, Kipi chỉ việc đi dạo và ngắm.' },
]);

/** Tháng không dư hoặc chi vượt (hiện cùng danh sách khoản chi vượt và nút "Chia lại tiền chi tiêu"; không huy hiệu, không biểu tượng buồn). */
export const NO_SURPLUS_LINES = Object.freeze([
  'Tháng này tiền đi hơi nhiều chỗ, nhưng chỗ nào Kipi cũng ghi tên rồi. Mấy khoản vượt nằm ngay bên dưới, tháng sau mình đón đầu chúng sớm hơn nhé.',
  'Có tháng lắm việc, ví phải làm thêm giờ, chuyện thường thôi. Thử chia lại hạn mức cho sát thực tế, có khi chỉ cần xê dịch một chút là vừa.',
  'Tháng này vườn tạm nghỉ, nhưng đất vẫn còn nguyên đấy. Tháng sau mình chọn khoản vượt nhiều nhất và giữ nó cho ngoan, hạt mầm sẽ quay lại ngay thôi.',
]);

/** Huy hiệu chuỗi tháng có dư liên tiếp. */
export const STREAK_BADGES = Object.freeze([
  { n: 3, emoji: '🌦️', badge: 'Mưa thuận gió hòa' },
  { n: 6, emoji: '🌈', badge: 'Vườn bốn mùa' },
  { n: 12, emoji: '🌾', badge: 'Một năm bội thu' },
]);

/**
 * Câu động lực giữa tháng trên Trang chủ. {amount} = số dư dự kiến, {badge} = huy hiệu ứng với số dư dự kiến,
 * {ngay} = số ngày còn lại của tháng, {con_thieu} = số tiền còn thiếu để lên bậc sau, {badge_sau} = huy hiệu bậc sau.
 * Câu 3 chỉ dùng khi {con_thieu} không quá 20% số dư dự kiến (analysis.nudgeLine).
 */
export const NUDGE_LINES = Object.freeze([
  'Cứ đà chi như mấy hôm nay, cuối tháng có thể dư khoảng {amount}, huy hiệu {badge} đang vẫy tay chờ bạn.',
  'Còn {ngay} ngày nữa là hết tháng. Giữ nhịp này thì cuối tháng có thể dư khoảng {amount}, giỏ hàng cứ để nó ngủ tiếp.',
  'Chỉ còn {con_thieu} nữa là chạm tay vào {badge_sau}. Mấy món trong giỏ hàng chịu khó đợi thêm chút nhé.',
]);

/** Điền chỗ trống {tên} trong một câu. Thiếu giá trị thì để trống. */
export function fill(tpl, vars = {}) {
  return String(tpl ?? '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : String(vars[k])));
}

/** Các câu chữ khác của tính năng. */
export const COPY = Object.freeze({
  // Thẻ chia sẻ không kèm số tiền: thay cho {so}
  hiddenAmount: 'một khoản',
  // {badge_sau} trong câu động lực 3
  nextBadge: 'huy hiệu {badge}',
  // "Khoản dư này nên để đâu?" — store.surplusTargets
  targets: {
    heading: 'Khoản dư này nên để đâu?',
    lead: 'Tiền dư để chung trong tài khoản hằng ngày rất dễ tiêu mất lúc nào không hay. Dưới đây là vài nơi nhiều gia đình thường chọn, xếp theo thứ tự nên làm trước.',
    disclaimer: 'Đây là những gợi ý để nhà mình tham khảo, không phải lời khuyên đầu tư. Với khoản lớn, nhà mình nên tìm hiểu kỹ hoặc hỏi người có chuyên môn trước khi quyết.',
    emergencyNoneTitle: 'Lập quỹ dự phòng',
    emergencyNone: 'Nên để riêng một khoản bằng {target} tháng chi tiêu thiết yếu, khoảng {amount}, phòng khi ốm đau hay công việc có biến động.', // {target} {amount}
    emergencySomeTitle: 'Góp thêm vào quỹ dự phòng',
    emergencySome: 'Quỹ hiện đủ cho khoảng {months} tháng chi tiêu thiết yếu. Nên có {target} tháng, tức khoảng {amount}.',               // {months}
    emergencyCta: 'Lập quỹ',
    goalTitle: 'Góp cho {name}',
    goalText: 'Đã được {pct}% mục tiêu.',                            // {pct}
    goalNeed: ' Mỗi tháng cần góp khoảng {need}.',                    // nối sau goalText
    goalCta: 'Góp {amount}',
    goalDone: 'Đã góp {amount} vào {name}.',
    goalConfirmTitle: 'Góp vào {name}?',
    goalConfirmMsg: 'Kipi sẽ ghi một khoản để dành {amount} cho mục tiêu này. Nhà mình nhớ chuyển tiền thật sang tài khoản tiết kiệm nhé.',
    goalConfirmOk: 'Ghi khoản góp',
    goalConfirmCancel: 'Để sau',
    ratesTitle: 'Gửi tiết kiệm 12 tháng',
    ratesText: 'Một số ngân hàng đang có lãi suất cao trong tuần này. Khi gửi, nhà mình nên xem kỹ để chắc đó là sổ tiết kiệm, không phải hợp đồng bảo hiểm hay trái phiếu.',
    ratesCta: 'Xem danh sách',
    ratesSource: 'Nguồn: {source}, cập nhật ngày {date}. Lãi suất thực tế có thể khác tùy số tiền, kênh gửi và từng chi nhánh.',
    ratesEmptyTitle: 'Gửi tiết kiệm',
    ratesEmpty: 'Kipi chưa cập nhật được lãi suất tuần này. Bạn quay lại xem sau.',
    longTitle: 'Nếu để lâu dài (tham khảo)',
    // không nêu tên sản phẩm cụ thể
    longText: 'Với khoản chưa cần dùng trong ít nhất 3 năm, nhiều gia đình chia một phần sang chứng chỉ quỹ mở, mua qua công ty quản lý quỹ được cấp phép, hoặc mua vàng. Cả hai đều lên xuống theo thị trường, nên chỉ dùng tiền nhàn rỗi và sau khi đã có quỹ dự phòng.',
  },
  // Màn Tổng kết tháng
  screen: {
    titlePayday: 'Tổng kết tháng chi tiêu {label}',  // {label} = "5/1–4/2"
    titleCalendar: 'Tổng kết tháng {label}',         // {label} = "1/2027"
    aria: 'Tổng kết tháng',
    kicker: 'Tháng này nhà mình còn dư',
    noneEmoji: '🌤️',
    notReady: 'Tháng này chưa đủ dữ liệu để tổng kết',
    notReadyHint: 'Bạn ghi chi tiêu đều mỗi ngày, hết tháng sau Kipi sẽ tổng kết cho nhà mình.',
    kickerNone: 'Tháng này chưa có khoản dư',
    badgeNew: 'Nhà mình vừa nhận huy hiệu {badge}',
    moreThanPrev: 'Nhiều hơn tháng trước {amount}',
    lessThanPrev: 'Tháng trước dư {amount}',
    sameAsPrev: 'Bằng tháng trước',
    bestHead: 'Khoản giữ tốt nhất',
    best: '{name} chi ít hơn hạn mức {amount}',
    streak: '{n} tháng liền có dư',
    overHead: 'Khoản chi vượt',
    overRow: '{name} vượt {amount}',
    rebudget: 'Chia lại tiền chi tiêu',
    share: 'Chia sẻ',
    badges: 'Xem bộ huy hiệu',
    close: 'Đóng',
    later: 'Để sau',
    shared: 'Đã lưu ảnh tổng kết vào máy',
    shareErr: 'Chưa chia sẻ được. Bạn thử lại sau ít phút.',
    cardBrand: '{name} · {slogan}', // điền BRAND.name, BRAND.slogan (js/brand.js): "Kipi · Tiêu hợp lý, cả nhà an tâm"
  },
  // Báo cáo: thẻ xem lại + bộ huy hiệu
  reports: {
    cardTitle: 'Tổng kết {label}',              // {label} = "tháng chi tiêu 5/1–4/2" / "tháng 1/2027"
    cardSub: 'Dư {amount} · {badge}',
    cardSubNone: 'Xem các khoản chi vượt',
    collection: 'Bộ huy hiệu',
    collectionSub: '{got}/{total} huy hiệu',
    times: '{n} lần',
    locked: 'Mở khi một tháng dư từ {min}',
    lockedFirst: 'Mở khi có tháng dư đầu tiên',
    streakLocked: 'Mở khi {n} tháng liền có dư',
    empty: 'Hết tháng đầu tiên, huy hiệu nhà mình đạt được sẽ hiện ở đây.',
    streakHead: 'Chuỗi tháng có dư',
  },
  // Trang chủ: câu động lực giữa tháng (NUDGE_LINES); nút ẩn
  nudgeHide: 'Ẩn đến hết tháng',
  // Cài đặt
  settings: {
    nudgeTitle: 'Câu động lực để dành',
    nudgeSub: 'Trang chủ báo cuối tháng có thể dư bao nhiêu',
    shareTitle: 'Hiện số tiền khi chia sẻ',
    shareSub: 'Tắt đi thì ảnh tổng kết không hiện số tiền dư',
  },
});
