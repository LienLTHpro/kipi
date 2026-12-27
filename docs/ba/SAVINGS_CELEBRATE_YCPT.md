# Kipi: YCPT "Tổng kết kỳ ăn mừng tiết kiệm, khoản dư đi đâu, bộ sưu tập huy hiệu"

> 27/12/2026. Đầu vào: chị Li muốn khi kỳ/tháng tiết kiệm được nhờ chi tiêu hợp lý thì **được khen**, thấy **icon dễ thương**,
> được **gợi ý để tiền vào đâu** (ngân hàng lãi cao…), lời khen **theo bậc mức dư**, **xoay vòng**.
> **Câu chữ chưa duyệt**: bản nháp lấy từ `SAVINGS_PRAISE.md`, UX writing đang viết lại. Mọi chuỗi hiển thị của tính năng (lời khen, tên huy hiệu,
> câu không dư, "khoản dư đi đâu", dòng động lực, nhãn màn) nằm ở `js/data/praise.js` (`PRAISE_TIERS`, `NO_SURPLUS_LINES`, `STREAK_BADGES`, `COPY`);
> view/store không viết cứng câu. Test chỉ kiểm số lượng, bậc, xoay vòng. Đọc kèm `PAYCYCLE_YCPT.md`, `FLEX_ENVELOPES_YCPT.md`.

## 1. Phần dư của kỳ (`store.periodSavings(ym)`)

Kỳ theo `payCycle` (kỳ lương 5/1–4/2 hoặc tháng dương lịch). Ký hiệu: `D` số ngày kỳ, `start` = max(đầu kỳ, `budgetStart`, `habitSince()`),
`d` = số ngày từ `start` tới cuối kỳ.

```
Phần linh hoạt của kỳ   L = (flexMonth − boost) × d / D + boost      (giống flexPeriod, thêm mốc theo dõi chính thức)
Chi linh hoạt thực tế   S = flexSpent(start → cuối kỳ)                (bỏ cố định, định kỳ, phần trả từ thưởng)
Còn lại                 K = L − S
Để dành vượt kế hoạch   X = max(0, đã để dành trong [start, cuối kỳ] − để dành kế hoạch × d / D)   (bỏ khoản góp từ phần dư kỳ trước)
Phần dư                 dư = K ≥ 0 ? max(K, X) : max(0, X + K)
```
- Để dành thêm thường lấy từ chính phần chưa tiêu, nên **không cộng hai lần** (lấy max). X chỉ làm dư lớn hơn khi tiền để dành đến từ khoản thu thêm.
- Trạng thái: `running` (kỳ chưa hết), `trial` (cả kỳ trước ngày theo dõi chính thức), `short` (d < 7 ngày: kỳ đầu bắt đầu quá sát cuối),
  `sparse` (ghi < 3 ngày hoặc < 30% số ngày, tránh "dư ảo" vì quên ghi), `no-income` (chưa có phần linh hoạt), `ok`.
- Theo khoản (khoản chi linh hoạt của `categoryPlan`, chia tỷ lệ ngày như trên): `best` = khoản tiêu ít hơn hạn mức nhiều nhất (≥ 50k),
  `overs` = các khoản vượt (lớn trước, tối đa 3).
- Bậc theo `SAVINGS_PRAISE.md`: < 1tr · 1–2tr · 2–3tr · 3–5tr · 5–7tr · 7–10tr · 10–20tr · ≥ 20tr (cận dưới thuộc bậc trên: đúng 1tr là bậc 2). Dư 0 = "không dư".

## 2. Màn "Tổng kết kỳ" (`js/views/celebrate.js`, route `#/celebrate?ym=`)

- **Tự mở 1 lần**: lần đầu mở app sau khi kỳ kết thúc (kỳ ngay trước kỳ hiện tại, trạng thái `ok`, chưa xem), sau khi khóa app mở; đánh dấu đã xem khi mở.
- Xem lại: Báo cáo → thẻ "Tổng kết kỳ trước" và lưới huy hiệu (chạm huy hiệu đã đạt → kỳ gần nhất đạt bậc đó).
- Bố cục (sheet toàn màn, một khối tối Rừng đêm): linh vật gà Kipi ôm đồng xu + emoji bậc **to** + tên huy hiệu (`.badge--gold`), confetti nhẹ
  bằng canvas 1,6 giây (**tắt khi `prefers-reduced-motion`**), **số dư 34px** (số to duy nhất), 1 lời khen, dòng so kỳ trước
  ("Hơn kỳ trước 800k" / "Kỳ trước dư 3tr"), dòng khoản giỏi nhất ("Ăn ngoài ít hơn hạn mức 1,2tr"), chuỗi kỳ dư liên tiếp nếu ≥ 2.
- **Lời khen xoay vòng**: mỗi bậc 3 câu; chọn ngẫu nhiên trong các câu **chưa dùng** của bậc (`meta.praise.used[bậc]`), hết thì làm lại
  nhưng không lặp câu vừa dùng. Câu đã chọn cho kỳ lưu ở `meta.praise.picks[ym]` nên xem lại vẫn đúng câu đó. `{so}` = `moneyShort(dư)`.
- **Không dư**: biểu tượng 🌧️→🌤️ nhẹ nhàng, 1 trong 2 câu "không trách", liệt kê tối đa 3 khoản vượt ("Mua sắm vượt 600k"), nút "Chia lại tiền chi tiêu".

## 3. "Khoản dư này đi đâu" (`store.surplusTargets(dư, { market })`)

Thứ tự (theo `SAVINGS_PRAISE.md`), tối đa 4 dòng:
1. **Quỹ dự phòng**: có mục tiêu `quy-du-phong` chưa đủ → "còn thiếu X", nút **Góp** (mặc định min(dư, còn thiếu)). Không có mục tiêu nhưng
   `emergencyMonths` < mức nên có (3–6 tháng) → "Quỹ dự phòng mới đủ ~1,2 tháng chi tiêu" + link tạo mục tiêu.
2. **Mục tiêu đang có** (ưu tiên cao trước, tối đa 2): nút **Góp** → giao dịch `de-danh` gắn `goalId`, `fromSurplus: ym` (không tính lại là để dành vượt kỳ sau).
3. **Gửi tiết kiệm**: top 3 lãi suất 12 tháng từ `data/market/latest.json` (bảng `banks`), ghi **nguồn + ngày cập nhật**.
   Không có bảng → ẩn danh sách, ghi "Chưa có số liệu lãi suất tuần này".
4. **Kênh dài hạn** (chỉ khi dư ≥ 5tr **và** dự phòng đã đủ): 1 dòng thông tin chung về chứng chỉ quỹ, vàng (không nêu tên sản phẩm).
- Luôn có dòng miễn trừ (`COPY.targets.disclaimer`, nháp: "Thông tin tổng hợp để tham khảo, Kipi không tư vấn đầu tư.").

## 4. Huy hiệu & động lực trong kỳ

- `store.badgeCollection()`: lưới 8 huy hiệu bậc (đạt: sáng màu + "×N lần"; chưa đạt: mờ + "Dư từ Xtr để mở"), 3 huy hiệu chuỗi
  **Dư liền 3 kỳ 🔥 / 6 kỳ 🌟 / 12 kỳ 🏆** (chuỗi dài nhất từng có). Chỉ đếm kỳ `ok`, quét tối đa 24 kỳ gần nhất. Đặt trong **Báo cáo**.
- Trang chủ: 1 dòng nhỏ dưới các ô "Cứ đà này cuối kỳ dư ~2,4tr — huy hiệu Heo đất 🐷" (`store.savingsForecast()`: theo nhịp tiêu từ `start`,
  cần ≥ 3 ngày đã qua và còn ≥ 2 ngày). Chỉ hiện khi dự báo dư > 0; nút ✕ và công tắc Cài đặt "Dòng động lực tiết kiệm" (`settings.savingsNudge`).

## 5. Chia sẻ thẻ khen

- Nút "Chia sẻ" vẽ thẻ 1080×1350 bằng canvas (nền Rừng đêm, emoji bậc, tên huy hiệu, lời khen, số dư, chữ "Kipi").
  `navigator.share({ files })` khi trình duyệt hỗ trợ chia sẻ file; không thì tải PNG `kipi-tong-ket-<ym>.png`.
- Cài đặt "Hiện số tiền khi chia sẻ" (`settings.shareAmount`, mặc định bật). Tắt → thẻ **không có số dư**, lời khen thay `{so}` bằng "một khoản".

## 6. Tiêu chí nghiệm thu

| AC | Nội dung |
|---|---|
| S1 | `tierOf`: 999.000 → bậc 1; 1.000.000 → 2; 1.999.999 → 2; 2tr → 3; 3tr → 4; 5tr → 5; 7tr → 6; 10tr → 7; 20tr → 8; 0 → 0. |
| S2 | `pickPraise` 3 lần liên tiếp cùng bậc → 3 câu khác nhau; lần 4 không trùng câu lần 3; `{so}` được thay (không kiểm nguyên văn câu). |
| S3 | Kỳ 1/1–31/1, linh hoạt 15tr, chi linh hoạt 12tr → dư 3tr, bậc 4; chi 16tr → dư 0, `overs` có khoản vượt; để dành thêm từ thưởng 4tr khi K = 1tr → dư 4tr (không cộng 5tr). |
| S4 | `trackFrom` 1/1/2027: kỳ 12/2026 → `trial`; kỳ bắt đầu giữa chừng 20/1 (12 ngày) → L = phần 12/31; kỳ chỉ còn 4 ngày → `short`; ghi 1 ngày → `sparse`. |
| S5 | `pendingCelebration` trả kỳ trước khi chưa xem, `null` sau `markCelebrationSeen`; kỳ `trial` không bao giờ tự mở. |
| S6 | `topRates(market, 3)` từ bảng banks sắp lãi 12 tháng giảm dần, kèm `asOf`, nguồn; không có bảng → `[]`. |
| S7 | `surplusTargets`: thứ tự dự phòng → mục tiêu → lãi suất → dài hạn; dòng dài hạn chỉ khi dư ≥ 5tr và dự phòng đủ; luôn có câu miễn trừ. `contributeGoal` tạo `de-danh` có `goalId`, kỳ sau không tính là để dành vượt. |
| S8 | `badgeCollection`: 3 kỳ dư liên tiếp → huy hiệu "Dư liền 3 kỳ" đạt; đếm số lần mỗi bậc. |
| S9 | `savingsForecast` > 0 thì Trang chủ hiện 1 dòng; ✕ ẩn tới hết kỳ; tắt ở Cài đặt thì không hiện. |
| S10 | Màn Tổng kết, Báo cáo (thẻ + lưới huy hiệu), Trang chủ 390×844 sáng/tối, không lỗi console; reduced-motion không có confetti; `sw.js` `kipi-v2.10.0` có `celebrate.js`, `praise.js`, `celebrate.css`. |
