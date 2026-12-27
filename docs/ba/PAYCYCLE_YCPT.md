# Kipi: YCPT "Kỳ lương, sinh hoạt phí, lịch chi trả, giai đoạn học thói quen"

> 27/12/2026. Đầu vào: phản hồi của chủ sản phẩm (chị Li) sau khi nhập đúng nhu cầu và nguồn tài chính hiện tại.
> Đọc kèm: `HOME_DASHBOARD_YCPT.md` (ngân sách linh hoạt F, định mức ngày d), `INCOME_V2_CB_SPEC.md` (thu nhập nền), `js/schedule.js`.

## 1. Phản hồi → việc cần làm

| # | Chị Li nói | Việc |
|---|---|---|
| A | "Chưa có khoản sinh hoạt phí." | Thêm hạng mục **Sinh hoạt phí** và khoản cố định gợi ý **Sinh hoạt phí** (nhiều khoản, chọn người nhận). Phân biệt rõ với chi tiêu sinh hoạt hằng ngày để không tính trùng. |
| B | "Lương trả mùng 5, sau đó chi trả dần." | Tùy chọn **tháng chi tiêu tính từ ngày nhận lương** (kỳ 5/1–4/2), áp dụng nhất quán cho mọi con số tháng. |
| C | "Dự báo thời điểm nào cần trả tiền gì để chuẩn bị." | Khối **"Từ nay tới kỳ lương sau"** trên Trang chủ: dòng thời gian chi/thu theo ngày, số dư dự kiến, cảnh báo thiếu, gợi ý để riêng khi nhận lương. |
| D | "Theo dõi 2–3 tháng mới thấy thói quen. Nhập nghiêm túc từ tháng 1." | **Giai đoạn học thói quen** (≈ 60 ngày / 2 kỳ trọn) và **ngày theo dõi chính thức**: dữ liệu trước đó là chạy thử. |

## 2. Sinh hoạt phí (A)

- Hạng mục chi mới `sinh-hoat-phi` "Sinh hoạt phí" 🏡. Từ khóa: *sinh hoạt phí, tiền sinh hoạt, tiền chợ tháng, gửi tiền sinh hoạt, chu cấp, tiền ăn tháng, gửi tiền cho con, tiền tiêu vặt của con*.
- Khoản cố định gợi ý `sinh-hoat-phi` (ngày 6, hằng tháng, **multi**): ô "Người nhận" có 3 chip nhanh **Cho gia đình · Cho con học xa · Gửi bố mẹ** (điền tên "Sinh hoạt phí – …"). Có ở bước "Khoản cố định" của khởi tạo (trong 9 gợi ý đầu) và chip nhanh ở màn Khoản định kỳ.
- **Ngữ nghĩa, hỏi 1 câu khi chọn chip ở khởi tạo:** "Sinh hoạt phí này là…"
  1. **Tiền chuyển/để riêng cho người khác tiêu** (con học xa, bố mẹ, vợ/chồng giữ quỹ) → **khoản cố định** (Recurring, `livingMode: 'transfer'`): trừ vào cố định của kỳ, nhắc hạn, giao dịch gắn `recurringId` không trừ vào chi linh hoạt.
  2. **Ngân sách chi tiêu sinh hoạt của chính nhà mình** (ăn uống, đi chợ…) → **không tạo khoản cố định**; số tiền lưu thành **hạn mức theo khoản "Ăn uống & đi chợ"** (`budgets` scope category, `categoryIds: ['an-uong','di-cho']`). Nằm trong F, **không trừ thêm**.
- Giao dịch hạng mục Sinh hoạt phí ghi tay mặc định đánh dấu *cố định* (như Nhà cửa, `CATEGORY_DEFAULTS`) nên không trừ vào chi linh hoạt; khớp khoản cố định khi cùng số tiền.

## 3. Chu kỳ lương (B)

- `settings.payCycle`: `'payday'` (tháng chi tiêu tính từ ngày lương) | `'calendar'` (tháng dương lịch).
- **Lương chính** = nguồn nền loại Lương/Lương hưu, hằng tháng 1 lần, có ngày cố định; nhiều nguồn thì lấy số tiền lớn nhất. Ngày P ≤ 1 hoặc không có → lịch dương.
- **Kỳ** khóa `ym` = tháng chứa ngày bắt đầu: `from = P/ym`, `to = P/(ym+1) − 1 ngày` (P > số ngày của tháng → ngày cuối tháng). Ví dụ P = 5: kỳ `2027-01` = 5/1–4/2 (31 ngày). Nhãn **"Kỳ lương 5/1–4/2"**.
- Ngày lương rơi **cuối tuần/lễ vẫn theo ngày khai** (ghi chú ở Cài đặt). Lương về sớm 1–2 ngày: giao dịch vẫn tính vào kỳ theo `incomeDue`.
- Áp dụng cho: `budgetPlan` (số ngày của kỳ, thu nền, cố định trong kỳ), `dailyGuide`, `weekPlan` (mỗi ngày lấy d của kỳ chứa ngày đó), `categoryPlan`, `homeSummary`, `streak`, `spendPlan`, `checkLimit`, Báo cáo kỳ "Tháng".
- ~~Bật mặc định khi khởi tạo; sổ cũ giữ lịch dương và mời bật 1 chạm~~ → **thay bằng §3.1 (2.10.1)**.

### 3.1 Tháng chi tiêu bắt đầu từ ngày nhận lương (chốt 27/12/2026, bản 2.10.1)

- **Quy tắc mặc định (`payCycle: 'auto'`)**: có **lương chính** (nguồn nền loại Lương/Lương hưu, hằng tháng, ngày cố định > 1) → kỳ bắt đầu từ ngày đó; không nhập lương, chỉ có thu nhập chung không phải lương tháng (hoặc lương mùng 1) → **từ mùng 1**.
- **Tự cập nhật**: chưa chọn tay thì thêm/sửa ngày/xoá lương → kỳ tự đổi theo (tính lại mỗi lần, không lưu ngày).
- **Chọn tay thắng mặc định**: Cài đặt → Tháng chi tiêu có 3 lựa chọn: **"Tự động: theo ngày nhận lương (ngày 5)"** (hoặc "Tự động: từ mùng 1" khi chưa có lương) · "Từ ngày nhận lương" · "Theo tháng dương lịch". Chọn 2 lựa chọn sau → `meta.payCycleChosen = true`; chọn Tự động → bỏ cờ. `saveSettings({ payCycle })` cũng ghi cờ như vậy.
- **Sổ đang dùng**: migrate `paycycle-2` (1 lần) đặt `'auto'` cho mọi sổ **chưa chọn tay**; đã chọn tay (cờ = true) giữ nguyên. Bỏ hành vi "sổ cũ giữ lịch dương, phải bấm 1 lần".
- **Bỏ** lời mời "Tính theo kỳ lương?" ở sheet Cách tính/Kế hoạch; `payCycleSuggest()` giữ tên, luôn trả `null`. Khởi tạo không tự ghi `payCycle` nữa.
- API: `payCycleMode()` → `{ mode: 'auto'|'payday'|'calendar', chosen, effective, day, payday }`; `setPayCycle('auto'|'payday'|'calendar')`.
- Test cũ viết cho lịch dương mà fixture có lương ngày 5: fixture `state-home-budget.json` ghi **chọn tay `calendar`** (`meta.payCycleChosen: true`); người mới trong `home-budget.test.mjs` (AC-H5, H6) gọi `setPayCycle('calendar')`.

## 4. Lịch chi trả trong kỳ (C)

`payTimeline({ now })` → cửa sổ **hôm nay → kỳ lương sau** (ngày lương chính kế tiếp > hôm nay; không có lương chính → cuối kỳ).

- **Mốc chi:** mọi khoản định kỳ đang bật (cố định, học phí, bảo hiểm, trả góp, sinh hoạt phí, để dành định kỳ) theo `dueDates`, bỏ hạn đã ghi/bỏ qua; hạn quá hạn chưa trả trong kỳ hiện ở đầu, đánh dấu *quá hạn*.
- **Mốc thu:** nguồn thu chắc chắn/dự kiến theo lịch (số theo `expectedAmount`); "chưa chắc" hiện nhưng **không cộng**.
- **Số dư dự kiến sau mỗi mốc** = số dư đầu − chi tiêu hằng ngày dự kiến (d × số ngày) − chi tới mốc + thu tới mốc.
  - Có số dư ví (ít nhất 1 ví tiêu được có số dư đầu ≠ 0 hoặc có điều chỉnh số dư) → **số dư đầu = tổng ví tiêu được**, cộng mọi khoản thu chắc chắn.
  - Chưa có số dư → **"tiền của kỳ"** = phần linh hoạt còn lại của kỳ + các khoản chi trong cửa sổ (đã nằm trong thu nền); thu nền của kỳ không cộng lại (tránh tính hai lần).
- **Cảnh báo sớm:** mốc đầu tiên có số dư < `forecastBuffer` (mặc định 0) → "Ngày 20/1 có thể thiếu ~1,2tr".
- **Gợi ý để riêng:** "Nhận lương 5/1: nên để riêng **18,5tr** cho **4 khoản cố định trong kỳ**" = Σ hạn chi định kỳ trong kỳ bắt đầu từ ngày lương đó (+ dòng phụ trích quỹ cho khoản theo kỳ chưa tới hạn).
- **Trang chủ:** khối gọn "Từ nay tới kỳ lương sau": 1 dòng cảnh báo/gợi ý + **3 mốc gần nhất** (ngày · tên · số tiền · còn ~X). Mốc trong `remindDaysBefore` có nhãn *sắp tới*. Chạm → sheet xem hết + nút **Thêm vào Lịch (.ics)** (dùng `icsFor`). Khối "Sắp đến hạn" chỉ còn hiện khi có việc cần bấm (quá hạn, hôm nay, thu trễ, sổ đáo hạn).

## 5. Giai đoạn học thói quen (D)

- `habitStatus()` → `{ start, day, total, fullPeriods, ready, learning, trialCount }`. **start** = ngày theo dõi chính thức (`settings.trackFrom`) hoặc ngày có giao dịch đầu tiên. **ready** khi có **2 kỳ trọn** (kỳ theo `payCycle`) sau start; **total** = số ngày từ start tới hết kỳ trọn thứ 2 (≈ 60).
- Hiện nhẹ **"Kipi đang học thói quen chi tiêu của bạn · ngày X/total"** ở Báo cáo và sheet Kế hoạch tháng (không ở Trang chủ).
- Ngân sách theo khoản: hạn mức tự đặt → **mẫu gia đình Việt** cho tới khi ready; ready thì dòng chưa đặt dùng **trung bình thực tế** (co cho vừa F) và hiện **một lần** lời mời "Đã đủ 2 tháng dữ liệu — xem đề xuất hạn mức theo thói quen của bạn" (Hạn mức, Kế hoạch tháng) → sheet so sánh hiện tại/đề xuất → **Áp dụng** (`applyHabitProposal`).
- Insight dạng thói quen (`habit:*` trong Báo cáo) chỉ hiện khi ready.
- **Cài đặt → Dữ liệu → "Bắt đầu theo dõi chính thức từ ngày…"** (VD 1/1/2027): dữ liệu trước ngày đó là **chạy thử**: vẫn lưu, vẫn có trong lịch sử và ngân sách kỳ đó, nhưng **không tính vào thói quen/baseline/chuỗi ngày** (công tắc "Tính cả dữ liệu chạy thử" để bật lại). Sau khi lưu ngày, hỏi **có xoá dữ liệu chạy thử không**: bước 1 tải file sao lưu JSON, bước 2 xác nhận "Xoá N khoản" (nút đỏ).

## 6. Tiêu chí nghiệm thu

| AC | Nội dung |
|---|---|
| P1 | Có hạng mục "Sinh hoạt phí"; parser nhận "gửi tiền sinh hoạt cho con 3tr", "sinh hoạt phí tháng 1 5tr", "chu cấp 2tr" → `sinh-hoat-phi`. |
| P2 | COMMON_FIXED có "Sinh hoạt phí" (multi, ngày 6) nằm trong 9 chip đầu ở khởi tạo và 8 chip nhanh màn Định kỳ; chọn → hỏi 1 câu; "chuyển cho người khác" → khoản cố định; "ngân sách nhà mình" → hạn mức Ăn uống & đi chợ, cố định không đổi. |
| P3 | Lương 45tr ngày 5, `payday`: kỳ ngày 10/1 = 5/1–4/2 (31 ngày), nhãn "Kỳ lương 5/1–4/2"; ngày 3/1 thuộc kỳ 5/12–4/1. |
| P4 | Cố định kỳ 5/1–4/2 = SHP 5tr (6/1) + nhà 7tr (10/1) + bảo hiểm 3tr (20/1) + trích quỹ học phí; F = 45tr − cố định − để dành; d = F ÷ 31. |
| P5 | `dailyGuide`, `weekPlan`, `categoryPlan`, `homeSummary` dùng cùng kỳ (tuần 1–7/2 vắt qua 2 kỳ lấy d của từng kỳ). |
| P6 | (2.10.1) Sổ cũ chưa chọn tay, có lương ngày 5 → `paycycle-2` đặt `auto`, ngày 27/12 thuộc **"Kỳ lương 5/12–4/1"**; không lương (chỉ thu nhập chung) → "Tháng 12/2026"; đã chọn tay → giữ; thêm/sửa/xoá lương khi chưa chọn tay → kỳ tự đổi; `payCycleSuggest()` = null. |
| P7 | `payTimeline` ngày 1/1 (chưa có số dư): mốc 1/1→5/1, gồm các khoản chi trong cửa sổ và mốc lương 5/1; `reserve` = khoản chi trong kỳ 5/1–4/2, đúng tổng và số khoản. |
| P8 | Có số dư ví 10tr ngày 6/1: số dư sau mốc giảm dần, mốc đầu < 0 là `firstShort`. |
| P9 | `habitStatus`: start 1/1/2027, ngày 15/1 → learning, day 15; tới khi có 2 kỳ trọn → ready. Trước ready `categoryPlan` không dùng 'history'. |
| P10 | `trackFrom` 1/1/2027: dữ liệu 12/2026 không vào baseline; `includeTrial` bật lại; `deleteTrialData` xoá đúng N khoản trước ngày đó. |
| P11 | Trang chủ 390×844 sáng/tối có khối "Từ nay tới kỳ lương sau" 3 mốc, không lỗi console; Báo cáo kỳ Tháng hiện nhãn kỳ lương. |
