# Kipi: YCPT "Chia tiền chi tiêu theo khoản" (khoản linh hoạt, nhịp ngày/tuần/tháng, cảnh báo sớm)

> 27/12/2026. Đầu vào: chị Li xem Trang chủ ở sổ thật (tối 27/12, tháng dương lịch, bắt đầu dùng 27/12).
> Đọc kèm: `HOME_DASHBOARD_YCPT.md` (F, d, trần 1,5×), `PAYCYCLE_YCPT.md` (kỳ lương, học thói quen).

## 1. Phản hồi → việc cần làm

| # | Chị Li nói / khoanh | Việc |
|---|---|---|
| A | "Tính thế nào ra được định mức này?" | Chạm thẻ chính → sheet **"Cách tính"** bằng số thật, lời đời thường. |
| B | "Ngoài cố định chủ yếu là ăn uống, mua sắm… chia tỉ lệ thế nào? Càng chi tiết càng tốt." | **13 khoản linh hoạt** (Ăn ngoài, Cafe, Đi chợ, Đồ dùng…) + hạng mục mới + từ khóa parser. |
| C | "Tiền ăn đưa về ngày, mua sắm đưa về tháng." | Mỗi khoản có **nhịp Ngày / Tuần / Tháng**; khoản ngày được **dồn** phần dư trong tuần. |
| D | "User có tự setup được không?" | Màn **"Chia tiền chi tiêu"**: %, số tiền, nhịp, bật/tắt, khoản riêng, 3 mẫu + "Theo thói quen". |
| E | "Sắp hết hạn mức tiền ăn tuần thì nấu ở nhà." | **Cảnh báo 70% / 90% / dự báo vượt** + gợi ý thay thế + "Chuyển từ khoản khác". |
| F | Khoanh "Tháng này 0đ/5,6tr · từ 27/12"; gạch "Tuần này" và "Để dành 0đ/24,5tr" | Sửa 3 ô cho có nghĩa (§6). |

## 2. Cách tính (sheet chạm thẻ chính)

```
Thu nhập nền của kỳ                     45.000.000
− Cố định đến hạn trong kỳ (3 khoản)    12.000.000
− Để dành kế hoạch                        9.000.000
= Phần linh hoạt cả kỳ                  24.000.000
× 5 ngày còn lại / 31 ngày (bắt đầu 27/12)  → 3.871.000 cho kỳ này
÷ 31 ngày = định mức 774.000đ/ngày; hôm nay tối đa 1,5× = 1.161.000đ
```
- Mỗi dòng 1 câu giải thích ngắn ("Tiền nhà, học phí… đã để riêng, không tính vào tiền tiêu"). Dòng × chỉ hiện khi bắt đầu giữa kỳ.
- Bên dưới: **bảng phân bổ** phần linh hoạt cho từng khoản: tên · nhịp · % · số tiền cả kỳ · (kỳ này). Nút "Chia lại" → #/budgets.
- Giữ ở cuối: trần 1,5×/2×, mời bật kỳ lương, học thói quen (như cũ).

## 3. Khoản chi linh hoạt (envelope)

| id khoản | Tên hiển thị | Hạng mục gộp | Nhịp mặc định |
|---|---|---|---|
| `an-uong` | Ăn uống (2.10.1; bản 2.9 là "Ăn ngoài") | an-uong (giữ id) | Ngày |
| `cafe` | Cafe (2.10.1; bản 2.9 là "Cafe & đồ uống") | **cafe (mới)** | Ngày |
| `di-cho` | Đi chợ & nấu ở nhà | di-cho | Tuần |
| `do-dung` | Đồ dùng gia đình | **do-dung (mới)** | Tháng |
| `di-lai` | Đi lại, xăng xe | di-lai | Tuần |
| `con-cai` | Con cái | con-cai, hoc-tap | Tháng |
| `giai-tri` | Đi chơi & giải trí | giai-tri | Tháng |
| `mua-sam` | Mua sắm cá nhân | mua-sam | Tháng |
| `linh-tinh` | Mua linh tinh | **linh-tinh (mới)** | Tháng |
| `lam-dep` | Làm đẹp | lam-dep | Tháng |
| `suc-khoe` | Sức khỏe | suc-khoe | Tháng |
| `hieu-hi` | Hiếu hỉ, biếu | hieu-hi, phung-duong, tho-cung, tu-thien | Tháng |
| `khac` | Khác | mọi hạng mục chưa thuộc khoản nào (khac-chi…) | Tháng |

- **Dữ liệu cũ không đổi**: giao dịch giữ `categoryId`. Migrate `envelopes-1`: đổi tên "Ăn uống" → "Ăn ngoài" nếu người dùng chưa tự đổi; bỏ từ khóa cafe/đồ uống khỏi `an-uong`, "đồ gia dụng" khỏi `nha-cua` (từ khóa mặc định); thêm 3 hạng mục mới vào hũ của công thức tự tạo (cạnh an-uong / di-cho / mua-sam); bỏ hạn mức **tự gợi ý** (`auto`) dạng gộp cũ "Ăn uống & đi chợ", "Mua sắm + làm đẹp" để mẫu chi tiết thay vào. Hạn mức người dùng đặt tay giữ nguyên.
- Parser: *cà phê, cafe, cf, trà sữa, trà, sinh tố, Highlands, Phúc Long, Katinat…* → Cafe; *giấy vệ sinh, nước giặt, bột giặt, xà phòng, nước rửa bát, đồ dùng nhà, đồ gia dụng…* → Đồ dùng; *grabfood, shopeefood, cơm trưa, đặt đồ ăn, cơm văn phòng* → Ăn ngoài; *chợ, siêu thị, thịt, rau, hoa quả, gia vị* → Đi chợ; *linh tinh, lặt vặt, văn phòng phẩm* → Mua linh tinh. Test cũ "cà phê …" kỳ vọng `an-uong` → **đổi thành `cafe`** (phân loại mới đúng hơn).

### 3.1 Ăn uống và Cafe (chốt 27/12/2026, bản 2.10.1)

- `an-uong` hiển thị lại **"Ăn uống"** (hạng mục và khoản linh hoạt): ăn ngoài cùng gia đình, đi ăn với bạn bè, liên hoan, gọi đồ ăn qua app (grabfood, shopeefood, be food, baemin…). Từ khóa thêm: *liên hoan, đi ăn, ăn với bạn, tiệc, buffet, ship đồ ăn* (đã có *đặt/gọi đồ ăn*).
- `cafe` hiển thị **"Cafe"**: đi cà phê, gặp gỡ, thư giãn (không phải bữa ăn). Thêm: *đi cafe, ngồi cafe, cafe chill, chill, gặp gỡ, gặp bạn, gặp khách*.
- **Ưu tiên** trong parser: có từ chỉ bữa ăn (*ăn, đi ăn, liên hoan, tiệc, buffet, nhậu, gọi/đặt/ship đồ ăn*) → Ăn uống, thắng "cafe"; không có thì từ cafe (*cafe, cà phê, trà sữa, gặp gỡ, chill…*) → Cafe, thắng "bạn bè/gặp gỡ". Ngoại lệ: *tiệc cưới, ăn cưới, đi cưới* → Hiếu hỉ.
- **Tag phụ** `tx.with` (chỉ khi hạng mục Ăn uống): `app` (gọi qua app) > `lien-hoan` (liên hoan, tiệc, tất niên) > `ban-be` (bạn, đồng nghiệp, hội bạn) > `gia-dinh` (cả nhà, gia đình, với vợ/chồng/con, bố mẹ). Chỉ lưu (Báo cáo nhóm sau), không có UI; đổi sang hạng mục khác hoặc giá trị lạ → bỏ.
- Migrate `envelopes-2` (1 lần): hạng mục và tên lưu trong hạn mức khoản "Ăn ngoài" → "Ăn uống", "Cafe & đồ uống" → "Cafe", chỉ khi người dùng chưa tự đổi.
- Tên 3 mẫu chia giữ nguyên, gom ở `FLEX_PRESET_NAMES` (`js/data/presets.js`) để team UX thay.

## 4. Nhịp theo từng khoản

Ký hiệu cho khoản e, kỳ có `D` ngày: `B_e` = ngân sách cả kỳ (chưa tính chuyển), `r_e = B_e ÷ D` (mỗi ngày). Bắt đầu giữa kỳ: ngân sách kỳ này `B_e × ngày từ start ÷ D`.
- **Tuần** (T2–CN): `W_e = Σ r_e` của các ngày trong tuần đã bắt đầu dùng (tuần vắt 2 kỳ: mỗi ngày lấy `r_e` của kỳ chứa ngày đó, như `weekPlan`) **+ phần chuyển vào trong tuần − phần chuyển ra**.
- **Ngày (cho dồn)**: `hôm nay = (W_e − đã tiêu T2→hôm qua) ÷ số ngày còn lại của tuần`, trần `1,5 × r_e` (theo `dailyCapMult`), sàn 0, không vượt phần còn lại của kỳ. Ngày tiêu ít → mai được nhiều hơn.
- Hiển thị: Ngày → "Ăn ngoài · hôm nay còn 180k (tuần này còn 950k)" (bỏ phần tuần khi tuần chỉ còn hôm nay); Tuần → "Đi chợ · tuần này còn 600k"; Tháng → "Mua sắm · tháng này còn 1,2tr" (kỳ lương: "kỳ này").
- Chuyển hạn mức (`budgetMoves`, có ngày): khoản Tháng cộng vào kỳ; khoản Ngày/Tuần cộng thẳng vào **tuần chứa ngày chuyển** (không rải đều cả kỳ).

## 5. Tự thiết lập: màn "Chia tiền chi tiêu" (#/budgets)

- Đầu màn: **Phần linh hoạt của kỳ** (số to) + thanh **"Đã chia X · còn chưa chia Y"**; chia quá 100% → thanh đỏ + "Đang chia vượt Z" (vẫn cho lưu, có cảnh báo).
- Chip **mẫu khởi điểm**: Nhà bận · Nấu ở nhà · Cân bằng · Theo thói quen (chỉ hiện khi `habitStatus.ready`, dùng `habitProposal`). Đổi mẫu chỉ đổi khoản **chưa đặt tay**.
- Mỗi khoản: icon, tên, nhịp, số tiền + %; chạm → sheet sửa: **% hoặc số tiền** (đổi qua lại), nhịp Ngày/Tuần/Tháng, công tắc Bật (tắt → phần của khoản vào "Khác"), "Trả về theo mẫu". Lưu = `budgets` scope category (`pct` hoặc `amount`, `cadence`), **không auto** → mẫu không bao giờ ghi đè.
- **Thêm khoản riêng**: tên, icon, chọn nhiều hạng mục gộp (VD "Tiền ăn" = Ăn ngoài + Đi chợ), số tiền/%, nhịp.
- Khởi tạo, bước Thói quen: thêm 1 câu "Nhà mình ăn uống thế nào?" → 3 chip mẫu (lưu `settings.flexPreset`).

### 5.1 Ba mẫu (tỉ lệ % trên phần linh hoạt, tổng 100)

| Khoản | Nhà bận, ăn ngoài nhiều | Nấu ở nhà là chính | Cân bằng (mặc định) |
|---|---|---|---|
| Ăn ngoài | **30** | 8 | 17 |
| Cafe & đồ uống | 6 | 3 | 4 |
| Đi chợ & nấu ở nhà | 12 | **30** | 22 |
| Đồ dùng gia đình | 5 | 6 | 5 |
| Đi lại, xăng xe | 9 | 9 | 9 |
| Con cái | 8 | 10 | 9 |
| Đi chơi & giải trí | 6 | 7 | 7 |
| Mua sắm cá nhân | 8 | 8 | 8 |
| Mua linh tinh | 3 | 3 | 3 |
| Làm đẹp | 3 | 3 | 3 |
| Sức khỏe | 4 | 5 | 4 |
| Hiếu hỉ, biếu | 4 | 6 | 6 |
| Khác | 2 | 2 | 3 |
| *Tổng ăn uống (ngoài + cafe + chợ)* | *48* | *41* | *43* |

**Nguồn / giả định** (cần chủ sản phẩm duyệt): (1) Khảo sát mức sống dân cư (VHLSS) của Tổng cục Thống kê: ăn uống chiếm khoảng một nửa chi tiêu đời sống hộ thành thị (số chính xác theo năm cần đối chiếu lại báo cáo gốc), nên nhóm ăn uống đặt 41–48% *phần linh hoạt* (đã trừ nhà, điện nước, học phí cố định). (2) Ăn ngoài tốn hơn nấu nhà cùng số bữa (giả định giá ~50–70k/bữa ngoài so với ~25–35k/suất nấu, `HABIT_PRICES.meal` = 60k) nên mẫu "Nhà bận" có tổng ăn uống cao hơn. (3) Hiếu hỉ 4–6% theo thói quen đám tiệc ở Việt Nam (mẫu cũ 8% gồm cả biếu bố mẹ, nay phụng dưỡng thường là khoản cố định). (4) Đi lại 9%: xe máy + thỉnh thoảng xe công nghệ. Người dùng sửa được tất cả.

## 6. Sửa 3 ô dưới thẻ chính (phương án chọn)

| Ô | Trước | Sau |
|---|---|---|
| Tuần | "Tuần này 0đ/1,1tr" dù tuần chỉ còn hôm nay | Tuần còn ≤ 1 ngày → **"Tuần tới · 7,8tr · từ T2 28/12"** (ngân sách tuần tới, để chuẩn bị). Còn ≥ 2 ngày: giữ "Tuần này". |
| Tháng/Kỳ | "0đ/5,6tr · từ 27/12" | **"5 ngày còn lại tháng 12"** (kỳ lương: "… kỳ này"); bắt đầu giữa kỳ thêm "(tính từ 27/12)" trong sheet, không ở ô. |
| Để dành | "0đ/24,5tr" khi mới dùng 5 ngày | Bắt đầu giữa kỳ và chưa để dành gì → **"Để dành · bắt đầu kỳ sau · 24,5tr từ 1/1"** (không thanh). Đã có để dành → "x / mục tiêu theo tỷ lệ ngày". Lý do: tiền để dành tháng 12 đã/không chia trước khi dùng app; đòi 24,5tr trong 5 ngày là vô nghĩa, còn tính theo tỷ lệ (3,95tr) dễ bị hiểu là "phải để thêm". |
- "Ngân sách theo khoản" trên Trang chủ: khoản nhịp Ngày lên đầu (Ăn ngoài, Cafe), rồi Tuần, rồi khoản vượt/≥ 85%, hiện theo nhịp. Tối đa 5 dòng.

## 7. Cảnh báo sớm & gợi ý thay thế

- Cửa sổ: khoản Ngày/Tuần → **tuần**; khoản Tháng → **kỳ**. Mức: `pace` (đã qua ≥ 2 ngày, theo đà sẽ vượt > 5% trước hết tuần), `70`, `90`, `over` (≥ 100%).
- Câu chữ (1 dòng, có số, có việc làm thay):
  - Ăn ngoài: "Tiền ăn ngoài tuần này còn 220k cho 3 ngày — nấu ở nhà vài bữa sẽ vừa ngân sách (đi chợ tuần còn 600k)".
  - Cafe: "… — pha ở nhà vài hôm là vừa". Đi chợ: "… — tận dụng đồ còn trong tủ lạnh". Mua sắm/Tháng: "Mua sắm tháng còn 300k cho 12 ngày — món chưa gấp để sang tháng sau".
- Trang chủ: 1 dòng (mức cao nhất, chưa bấm ẩn) trên "Ngân sách theo khoản", nút **"Chuyển từ khoản khác"** (sheet chọn khoản còn dư → `moveBudget`) và ✕.
- Thẻ xác nhận khi ghi (capture): dòng hạn mức theo khoản ("Ăn ngoài · hôm nay còn 180k (tuần còn 950k)"); khoản vừa ghi **làm vượt ngưỡng** → hiện câu cảnh báo ngay dưới.
- Không spam: mỗi khoản · mỗi ngưỡng · mỗi cửa sổ (tuần/kỳ) hiện **1 lần** ở thẻ ghi (`meta.envAlerts`); ở Trang chủ ẩn khi bấm ✕. Cài đặt → Thông báo: công tắc **"Cảnh báo hạn mức theo khoản"** (`settings.envAlerts`).

## 8. API store

`flexPresets()`, `setFlexPreset(id)`, `envelopes(now?)` → `{ plan, rows:[{ id, name, icon, categoryIds, cadence, budget, periodBudget, pct, share, spent, left, source, enabled, today?, week?, month, alert? }], allocated, unallocated, over }`, `saveEnvelope(e)`, `resetEnvelope(id)`, `envelopeAlerts(now?)`, `markEnvAlert(key, how)`, `checkLimit(tx).env` (trạng thái khoản sau khi ghi + `alert` nếu vượt ngưỡng lần đầu). `categoryPlan` thêm `cadence`, `periodBudget`; dùng mẫu theo `settings.flexPreset`.

## 9. Tiêu chí nghiệm thu

| AC | Nội dung |
|---|---|
| E1 | Chạm thẻ chính → sheet "Cách tính" có đủ: thu nền, cố định, để dành, = linh hoạt, × ngày còn lại/ngày kỳ (khi bắt đầu giữa kỳ), ÷ ngày, trần, bảng phân bổ; tổng bảng = phần linh hoạt. |
| E2 | Hạng mục mới cafe, do-dung, linh-tinh có ở sổ mới và sổ cũ (migrate); "Ăn uống" → "Ăn ngoài"; giao dịch cũ giữ id; parser: "trà sữa 45k" → cafe, "mua giấy vệ sinh 120k" → do-dung, "grabfood 89k" → an-uong, "đi chợ mua thịt rau 250k" → di-cho; mọi test cũ đạt. |
| E3 | Linh hoạt kỳ 15tr, mẫu Nhà bận → Ăn ngoài 4,5tr nhịp ngày; r = 4,5tr/30 = 150k; hôm qua (thứ Ba) tiêu 50k → hôm nay (thứ Tư) = (W − 50k) ÷ 5, có trần 225k. |
| E4 | Ăn ngoài tuần dùng ≥ 70% → alert `70`, ≥ 90% → `90`; câu chứa "nấu ở nhà" và số đi chợ tuần còn; key đánh dấu rồi `checkLimit` không trả alert cùng ngưỡng nữa. |
| E5 | Mua sắm nhịp tháng: "tháng này còn …"; alert theo kỳ. |
| E6 | Bắt đầu giữa kỳ (5 ngày cuối tháng 12): `periodBudget = budget × 5/31`, Σ khoản = flexPeriod (±1k/khoản); ô Để dành "bắt đầu kỳ sau"; ô Tuần (CN 27/12) hiện "Tuần tới". |
| E7 | `saveEnvelope` theo % và theo số tiền; đổi mẫu không đè khoản đặt tay; tắt khoản → phần vào Khác; khoản riêng gộp 2 hạng mục; Σ chia > 100% → `over > 0`. |
| E8 | Trang chủ, #/budgets, capture, sheet Cách tính 390×844 sáng/tối, không lỗi console; `sw.js` VERSION `kipi-v2.9.0`. |
