# Kipi: Yêu cầu phát triển (YCPT): Màn hình chính "mở là thấy" (ngân sách ngày · tuần · tháng · theo khoản)

> Ngày 27/12/2026. Đầu vào: phản hồi của chủ sản phẩm (chị Li) khi xem màn hình chính trên iPhone ngày 27/12. Tài liệu này **chỉ đặc tả**, chưa sửa code.
> Đọc kèm: `docs/DESIGN.md` (bản 2.3), `docs/ba/INCOME_V2_CB_SPEC.md` (thu nhập nền, thu thêm), `docs/ba/INCOME_SCHEDULE_SPEC.md` (lịch khoản cố định, `perMonth`).
> Ảnh tái hiện: `/home/claude/qa/home-ycpt/repro-19tr2-moi-khoi-tao-27-12.png` (đúng màn chị Li thấy), `repro-nha-45tr-moi-khoi-tao.png`. Script: `/home/claude/qa/home-ycpt/repro.py`.

---

## 1. Tóm tắt cho chị Li

1. Con số **19.200.000đ là sai về cách tính, không phải lỗi hiển thị.** App lấy cả ngân sách chi của tháng (96tr) chia cho **5 ngày còn lại** của tháng 12, nên tiền "hôm nay" phình gấp 6 lần bình thường.
2. **96tr là 80% thu nhập nền 120tr** (các hũ chi tiêu của công thức 50/30/20 hoặc 6 hũ). Con số này **chưa trừ tiền cố định** (nhà, học phí…) và **chưa trừ tiền để dành mục tiêu**. Chị nên xem lại Hồ sơ → Thu nhập: nếu nhà mình không có 120tr nền/tháng thì có khoản đang bị tính nhầm vào thu nhập nền.
3. Người mới khởi tạo ngày 27/12 được cấp **nguyên ngân sách cả tháng cho 5 ngày**, còn các khoản cố định đã đóng trước ngày 27 thì app bỏ qua.
4. Màn hình vắng vì các khối khác chỉ hiện khi đã có giao dịch, hoặc khi có khoản cố định đến hạn trong tháng.
5. **Cách mới:** Thu nhập nền − chi cố định − để dành = **ngân sách chi linh hoạt tháng**. Chia theo **khoản**, rồi ra **tuần** và **mỗi ngày** (định mức đều = linh hoạt ÷ số ngày của tháng).
6. Số "hôm nay" **không bao giờ vượt 1,5 lần định mức ngày**. Khởi tạo giữa tháng thì chỉ cấp phần của những ngày còn lại.
7. Ví dụ nhà 2 người: nền 45tr, cố định 12tr, để dành 9tr → linh hoạt **24tr/tháng ≈ 774.000đ/ngày**. Người mới khởi tạo 27/12 thấy **"Hôm nay còn tiêu được 774.000đ"** (thay cho 19,2tr), "Tháng này 0đ / 3,87tr (từ 27/12)".
8. Màn chính mới, chưa cần cuộn đã thấy: **Hôm nay** (số to) · **Tuần này / Tháng này / Để dành** · **Ngân sách theo khoản** (top 5) · **1 câu gợi ý tiết kiệm có số**. Mic nằm ở nút giữa thanh dưới như hiện nay.
9. Làm thành 2 gói song song: **Lõi** (store/analysis + test) và **Giao diện** (home.js/home.css/budgets.js).

### 1.1 Nguyên nhân 19,2tr: tái hiện và vị trí trong code

Tái hiện bằng Chrome 390×844 ngày 27/12/2026: người dùng mới, 2 nguồn lương 70tr + 50tr (nền 120tr), công thức 6 hũ, 2 khoản cố định 12tr (ngày 5 và 10), chưa ghi giao dịch nào. Thẻ chính hiện **đúng từng chữ như chị Li thấy**: "Hôm nay có thể tiêu ~19.200.000đ · Đã chi 0đ / 96tr tháng này · còn 96tr". `spendPlan` trả về `{ base: 120e6, limit: 96e6, unpaid: 0, room: 96e6, daysLeft: 5, perDay: 19.2e6, source: 'jars' }`. Với nhà nền 45tr, công thức 50/30/20 thì ra 7.200.000đ/ngày (36tr ÷ 5).

| # | Nguyên nhân | Vị trí |
|---|---|---|
| N1 | `perDay = room / daysLeft`, **không có trần**. Cuối tháng còn 5 ngày nên ngân sách cả tháng dồn vào 5 ngày. | `js/store.js:2292-2295` |
| N2 | `limit` lấy **% các hũ chi tiêu × thu nhập nền** (80%). Tiền cố định không bị trừ khỏi `limit` mà nằm chung trong hũ "Nhu cầu/Thiết yếu". | `js/store.js:2258-2261` |
| N3 | Tiền để dành mục tiêu (`goal.monthlyNeed`) **chỉ bị trừ khi không có hũ** (nhánh `source='income'`). Có công thức hũ (mặc định 50/30/20) thì mục tiêu 9tr bị bỏ qua. | `js/store.js:2262-2265` |
| N4 | Cố định chỉ bị trừ nếu **còn hạn chưa trả từ `startDate`** trong tháng. `saveRecurring` đặt `startDate = hôm nay`, nên ai khởi tạo ngày 27 thì khoản ngày 5, ngày 10 không có hạn nào trong tháng 12 → `unpaid = 0`. | `js/store.js:2285-2289`, `js/store.js:1121` |
| N5 | Không chia theo tỷ lệ ngày khi bắt đầu giữa tháng: người mới vẫn nhận nguyên `limit` cả tháng. | `js/store.js:2291` |
| N6 | Thu nhập nền **không xét `startDate`** (chỉ xét `endDate`). Lương bắt đầu 1/1/2027 vẫn được tính vào nền tháng 12/2026. Fixture `state-income-v2.json` cho `base = 45tr` vào ngày 27/12 dù mọi nguồn thu đều bắt đầu từ 2027. | `js/data/presets.js:403-409` |
| N7 | Nhãn dễ hiểu nhầm: "Hôm nay có thể tiêu" kèm "Đã chi 0đ / 96tr **tháng này**". Không có chữ "mỗi ngày" hay "định mức", và 2 con số khác hẳn nhau đặt cạnh nhau. | `js/views/home.js:304-309` |
| N8 | Màn vắng: thẻ "Tháng này dự kiến" cần có khoản cố định đến hạn trong tháng (người mới không có, vì N4). Gợi ý, "Gần đây", "Hũ" đều cần có giao dịch. Còn lại chỉ mic và Thị trường. | `js/views/home.js:390-393`, `:145`, `:187`, `:194` |
| N9 | Lệch số: màn "Xong" ở khởi tạo đã dùng đúng công thức `thu nhập − cố định − để dành` (`onboarding.js:36-40`), còn trang chủ dùng `spendPlan` (khác công thức). Người dùng thấy 2 con số khác nhau cách nhau 1 giây. | `js/views/onboarding.js:36`, `js/store.js:2245` |

Test đang "khóa" cách tính cũ (sẽ phải đổi): `tests/store.test.mjs:471-506` (`perDay = 45tr×80%/6`, `limit = 36e6`…).

---

## 2. Brainstorm theo vai → quyết định chốt

**PM sản phẩm.** Mở app phải trả lời ngay 3 câu: *Hôm nay tiêu thêm được bao nhiêu? Tuần/tháng này đang ở đâu? Khoản nào sắp hết?* Mọi số tiền phải có nhãn kỳ. Không để số nào "đẹp nhưng sai" (19,2tr làm mất lòng tin ngay ngày đầu). Trang chủ chỉ gọi **một** hàm tổng hợp của store để logic không bị rải ở view.

**Chuyên gia hoạch định tài chính (CFP).** Đi theo thứ tự "trả mình trước": nền → cố định → để dành → phần còn lại mới là tiền tiêu. Khoản theo kỳ (học phí kỳ, bảo hiểm năm) thì **trích quỹ hằng tháng** (`perMonth`) để tháng đóng tiền không bị "sập". Thưởng không vào ngân sách tháng (giữ V2). Có số dư ví thì đối chiếu (giai đoạn 2).

**Tài chính hành vi.** Số tiền hôm nay phải **ổn định trong ngày**, chỉ phần "còn lại" giảm khi tiêu, để người dùng thấy hậu quả ngay. Dùng **trần** để không có ngày "phình" khiến tiêu bù. Nói theo kiểu được/giữ ("Đang giữ được 2,7tr so với định mức"). Có **chuỗi ngày trong định mức** (streak) và thứ Hai là khởi đầu mới. Tránh trách móc. Mỗi lúc chỉ 1 gợi ý, và gợi ý luôn có số.

**Kế toán gia đình.** Tách bạch 3 sổ: cố định, để dành, linh hoạt. Giao dịch khoản cố định (`recurringId`) **không trừ vào linh hoạt**. Trả cố định chênh so với kế hoạch thì phần chênh mới vào linh hoạt. Phải đối soát được: cố định + để dành + linh hoạt = thu nhập nền. Có ngân sách theo hạng mục, cho phép chuyển dư sang tháng sau (trường `rollover` đã có).

**UI/UX.** Chỉ một số to 34px là "Hôm nay còn tiêu được". Hàng 3 ô 17px. Danh sách khoản có thanh tiến độ mảnh. Bỏ thẻ mic to trên trang chủ (thanh dưới đã có FAB mic ở giữa, chạm 1 lần, cùng vị trí ở mọi màn), trả chỗ cho số liệu. Thị trường thu còn 1 dòng.

**Quản gia/nội trợ.** Tiền chợ nghĩ theo **tuần**: "tuần này đi chợ còn 800k". Cần khoản "hiếu hỉ, biếu" hằng tháng vì đám tiệc không báo trước. Ngày nào có khoản lớn (tiền nhà) thì báo trước trong tuần, nhưng không trừ vào tiền chợ.

### 2.1 Tám quyết định chính

| # | Quyết định |
|---|---|
| Q1 | **Ngân sách chi linh hoạt tháng** `F = Thu nhập nền − Cố định của tháng − Để dành kế hoạch (+ phần thưởng đã chia "Để tiêu")`. Đây là **nguồn duy nhất** cho trang chủ, hạn mức theo khoản, màn "Xong" khởi tạo. Thay `spendPlan.limit` theo hũ %. |
| Q2 | **Định mức ngày** `d = F ÷ số ngày của tháng` (đều, cố định cả tháng). **Mức hôm nay** = phần linh hoạt còn lại tính đến **đầu ngày hôm nay** ÷ số ngày còn lại (kể cả hôm nay), **trần 1,5 × d**, sàn 0. Chi tiêu trong ngày không làm đổi mức hôm nay. |
| Q3 | **Khởi tạo hoặc bắt đầu giữa tháng**: kỳ đầu chỉ cấp `F × ngày còn lại ÷ số ngày của tháng`. Định mức ngày vẫn là `d`, không thổi phồng. Khoản cố định đến hạn trước ngày bắt đầu coi như đã trả ngoài app. |
| Q4 | **Cố định của tháng** = khoản hằng tháng theo lịch thật của tháng + phần trích quỹ (`perMonth`) của khoản theo kỳ (quý, 6 tháng, năm). Trừ **cả tháng**, bất kể đã trả hay chưa. Giao dịch cố định không tính vào chi linh hoạt. Trả chênh thì phần chênh mới vào linh hoạt. |
| Q5 | **Để dành kế hoạch** = Σ `monthlyNeed` các mục tiêu đang chạy. Chưa có mục tiêu thì lấy phần hũ tiết kiệm của công thức, trừ phần trả nợ đã nằm trong cố định. Không có cả hai thì 0, kèm gợi ý "để dành 10%". Hũ % **không còn quyết định tiền tiêu**, chỉ còn là cách nhóm hiển thị và nguồn gợi ý để dành. |
| Q6 | **Tuần** tính từ thứ Hai đến Chủ nhật. Ngân sách tuần = Σ định mức ngày của những ngày trong tuần, tính từ ngày bắt đầu. Tuần vắt qua 2 tháng thì mỗi ngày lấy `d` của tháng chứa ngày đó. Khoản cố định đến hạn trong tuần được báo riêng, không trừ vào ngân sách tuần. |
| Q7 | **Theo khoản**: chia `F` cho hạng mục theo thứ tự ưu tiên: hạn mức người dùng đặt → trung bình 3 tháng thực tế (co lại cho vừa `F`) → mẫu gia đình Việt (§3.4). Phần còn lại vào dòng "Khác". Trang chủ hiện top 5. |
| Q8 | **Bố cục**: Hôm nay (số to) → Tuần · Tháng · Để dành → Theo khoản → 1 gợi ý có số → Sắp đến hạn → Gần đây → Thị trường 1 dòng. **Mic = FAB giữa thanh dưới**, bỏ thẻ mic to (chỉ giữ cho người chưa có giao dịch nào). Mọi số đều kèm nhãn "hôm nay", "tuần này", "tháng này" hoặc "mỗi ngày". |

---

## 3. Mô hình ngân sách chuẩn

### 3.1 Công thức

Ký hiệu cho tháng `ym`, hôm nay `t`, `D` = số ngày của tháng, `S` = ngày bắt đầu kỳ = `max(1/ym, budgetStart)`.

```
B   = Thu nhập nền của tháng          = incomeBase({ ym })  (nguồn nền đang hiệu lực trong tháng: startDate ≤ cuối tháng, chưa kết thúc)
Fx  = Cố định của tháng               = Σ khoản chi hằng tháng × số hạn trong ym  +  Σ perMonth(khoản theo kỳ)   (bỏ khoản để dành)
Sv  = Để dành kế hoạch                = Σ goal.monthlyNeed (active)  ‖  hũ tiết kiệm của công thức − trả nợ cố định  ‖  0
Bo  = Thưởng đã chia "Để tiêu"        = spendBoost[ym]
Cap = Hạn mức tổng (nếu người dùng đặt) → F không vượt Cap − Fx

F   = max(0, B − Fx − Sv) + Bo                         ← ngân sách chi linh hoạt THÁNG
d   = F_khôngBo ÷ D   (làm tròn 1.000đ khi hiển thị)   ← định mức MỖI NGÀY (không đổi trong tháng)
Fk  = F × (D − S + 1) ÷ D       (nếu S > ngày 1)       ← ngân sách kỳ đầu (khởi tạo giữa tháng)

Linh hoạt đã tiêu  L(a,b) = Σ chi tiêu thật (isConsume, chia đều theo monthShare), BỎ giao dịch có recurringId hoặc fixed, BỎ khoản trả từ thưởng đã chia (fromTxId + input 'allocation')
                            + max(0, cố định thực trả − cố định kế hoạch)     (trả chênh)
Còn lại đầu ngày   R0     = Fk − L(S, t−1)
Ngày còn lại       n      = cuối tháng − t + 1
Mức hôm nay        cap    = clamp(R0 ÷ n, 0, 1,5 × d)
Hôm nay đã tiêu    s      = L(t, t)
Hôm nay còn được   left   = cap − s          (âm → "đã quá mức hôm nay X")
Tuần này           Wb     = Σ d(tháng của ngày) với mỗi ngày trong [max(thứ Hai, S), Chủ nhật];  Ws = L(thứ Hai, Chủ nhật)
Tháng này          Mb     = Fk;  Ms = L(S, cuối tháng)
```

Vì sao có trần 1,5×: còn dư nhiều cuối tháng mà không có trần thì app "mời" tiêu hết, đúng như lỗi 19,2tr. Phần vượt trần chuyển thành **dư dự kiến** và gợi ý đem để dành. Hệ số để trong `settings.dailyCapMult` (mặc định 1,5, cho chọn 1,5 hoặc 2).

Vì sao mức hôm nay tính theo **đầu ngày**: con số không nhảy theo từng khoản chi trong ngày, người dùng hiểu ngay "hôm nay được 774k, đã tiêu 120k, còn 654k".

### 3.2 Ví dụ số: nhà 2 người, tháng 12/2026 (31 ngày)

| Dòng | Số |
|---|---|
| Thu nhập nền (chị 25tr ngày 5 + anh 20tr ngày 10) | 45.000.000 |
| Cố định: tiền nhà 7tr (ngày 5) + học phí con 3,5tr (ngày 10) + điện nước internet 1,5tr (ngày 20) | − 12.000.000 |
| Để dành: Quỹ dự phòng 9tr/tháng (hoặc hũ 20% của 50/30/20 khi chưa có mục tiêu) | − 9.000.000 |
| **Ngân sách chi linh hoạt tháng** | **24.000.000** |
| Định mức mỗi ngày (24tr ÷ 31) | **774.000** (774.194) |
| Trần mức hôm nay (1,5×) | 1.161.000 |
| Tuần 21–27/12 (7 ngày) | 5.419.000 |

| Tình huống | Tính | Hiển thị |
|---|---|---|
| A. Dùng từ trước, 20/12, đã tiêu linh hoạt 1–19/12 = 12tr | R0 = 12tr, n = 12 → 1.000.000 (dưới trần) | "Hôm nay còn tiêu được **1.000.000đ**". "Đang giữ được 2,7tr so với định mức" (774.194×19 − 12tr = 2.709.677) |
| B. 27/12, đã tiêu 1–26 = 15tr | R0 = 9tr, n = 5 → 1,8tr → **trần 1.161.000** | "Hôm nay tối đa 1.161.000đ". "Cuối tháng dư ~3,2tr nếu tiêu đúng mức trần: chuyển để dành nhé" (9tr − 5×1.161.290) |
| C. 27/12, đã tiêu 1–26 = 22tr | R0 = 2tr, n = 5 → 400.000 | Mức thấp (< 60% d) nên chuyển màu cam: "Còn 2tr cho 5 ngày, mỗi ngày ~400k" |
| D. 27/12, đã tiêu 1–26 = 25tr | R0 = −1tr → 0 | Badge vàng "Tháng này đã vượt 1tr ngân sách linh hoạt". Gợi ý: "Từ nay tới 31/12 chỉ chi thiết yếu", nút phụ "Giảm để dành tháng này 1tr" (người dùng tự bấm) |
| E. **Người mới khởi tạo 27/12**, chưa ghi gì | Fk = 24tr × 5/31 = 3.871.000, R0 = Fk, n = 5 → 774.000 | "Hôm nay còn tiêu được **774.000đ**". Tháng này "0đ / 3,87tr (từ 27/12)". Tuần này "0đ / 774k". **Không** trừ 12tr cố định vào 3,87tr. Sắp đến hạn: tiền nhà 5/1 |
| F. Trường hợp của chị Li (nền 120tr, 6 hũ, chưa khai cố định) | Sv = hũ Tự do TC 10% + TK dài hạn 10% = 24tr → F = 96tr, d = 3.097.000 | Người mới 27/12: "Hôm nay còn tiêu được 3.097.000đ", "Tháng này 0đ / 15,5tr (từ 27/12)". Không còn 19,2tr. Khi khai cố định 12tr thì F = 84tr, d = 2.710.000 |

### 3.3 Mục tiêu tiết kiệm trên trang chủ

- **"Nếu… thì…"**: `X = làm tròn 50.000đ (0,9 × d)`, `Y = R0 − X × n`. Chỉ hiện khi `Y ≥ 100.000đ`. Ví dụ A: "Mỗi ngày tiêu ≤ 700k thì cuối tháng để dành thêm ~3,6tr" (12tr − 12×700k). Ví dụ E: "≤ 700k/ngày thì tới 31/12 để dành thêm ~370k".
- **"Đang giữ được Z so với định mức"**: `Z = d × số ngày đã qua (S … t−1) − L(S, t−1)`. Z > 0 thì chữ xanh `--income-ink`. Z < 0 thì nói nhẹ: "Đang tiêu nhanh hơn định mức 1,2tr. Mấy ngày tới bớt ~100k/ngày là kịp."
- **Chuỗi ngày trong định mức (streak)**: số ngày liên tiếp tính đến hôm qua có `L(ngày) ≤ d`. Ngày không ghi gì vẫn tính (0đ ≤ d), nhưng **chỉ hiện streak khi 7 ngày gần nhất có ≥ 3 ngày có giao dịch**, để tránh khen nhầm người quên ghi. Hiện khi ≥ 3 ngày: "🔥 5 ngày liền trong định mức".
- **Cuối tháng** (ngày cuối hoặc khi mở app ngày 1–3 tháng sau): "Tháng 12 tiêu linh hoạt 21,4tr / 24tr, dư 2,6tr" kèm [Chuyển để dành] (tạo giao dịch `de-danh`, người dùng tự bấm).

### 3.4 Chia theo khoản (hạng mục)

Thứ tự lấy số cho mỗi hạng mục chi linh hoạt:
1. **Hạn mức người dùng đặt** (`budgets` có `scope:'category'`, `period:'month'`). Hạng mục thuộc cố định (nhà cửa, hóa đơn, bảo hiểm, trả nợ) chỉ tính phần **ngoài** khoản định kỳ.
2. **Trung bình thực tế 3 tháng** (khi đã có ≥ 30 ngày dữ liệu) của chi linh hoạt theo hạng mục. Tổng vượt `F` thì co lại theo tỷ lệ.
3. **Mẫu gia đình Việt** (người mới) trên `F`: Ăn uống & đi chợ 40% · Đi lại 10% · Con cái 10% · Mua sắm 12% · Hiếu hỉ, biếu 8% · Giải trí 8% · Sức khỏe 5% · Khác 7%. Có thói quen ở khởi tạo (`profile.habits`) thì ưu tiên `suggestBudgets` cho ăn uống, cà phê, mua sắm, đi lại. Phần dư dồn vào "Khác".

Số gợi ý (nguồn 2, 3) **không ghi vào `budgets`** cho đến khi người dùng bấm "Dùng gợi ý" ở #/budgets. Lúc đó lưu với `auto: true`. Mỗi dòng gồm: `budget` tháng, `spent`, `left`, `pct`, và `perDayLeft = left ÷ n` (dùng cho câu "còn 1,2tr cho 12 ngày ≈ 100k/ngày").

Ví dụ nhà 24tr, 20/12: Ăn uống & đi chợ 9,6tr (đã 7,8tr, 81%, còn 1,8tr ≈ 150k/ngày) · Mua sắm 2,88tr (đã 3,1tr, **vượt 220k**) · Đi lại 2,4tr (đã 1,1tr) · Con cái 2,4tr (đã 0,9tr) · Hiếu hỉ 1,92tr (đã 0).

### 3.5 Xử lý tình huống

| Tình huống | Hành vi |
|---|---|
| **Chưa có thu nhập**, chưa có hạn mức | `status:'no-income'`. Không hiện bất kỳ số "nên tiêu" nào. Hero: "Hôm nay đã tiêu X". Ô tuần, tháng chỉ có số đã tiêu. Liên kết: "Nhập thu nhập nền (30 giây) để biết mỗi ngày tiêu được bao nhiêu". Có lựa chọn **nhập thẳng ngân sách linh hoạt tháng** (lưu `budgets` total với `kind:'flex'`). |
| Chưa có thu nhập nhưng đã ghi lương trong tháng | Giữ V2: nền = thu thật trừ thu thêm. |
| **Chưa có giao dịch** | Vẫn hiện đủ khối ngân sách với 0đ. Giữ thẻ mic to + câu hướng dẫn "Thử nói *Ăn phở 45k*" (chỉ khi tổng số giao dịch = 0). |
| **Vượt** ngân sách tháng | `cap = 0`, badge vàng, gợi ý (ví dụ D). Không tự cắt để dành. |
| Vượt ngân sách một khoản | Dòng khoản đỏ "vượt 220k". Gợi ý: "Lấy 220k từ Giải trí (còn 1,5tr)?" → chuyển hạn mức giữa khoản trong tháng (lưu `budgetMoves[ym]`). |
| **Tháng có thưởng** | Thưởng chưa chia: không vào `F`, giữ thẻ "Chia thế nào?" (V2 §2.4). Phần "Để tiêu" đã chia: cộng vào `F` và `R0`, **không đổi `d`, không bỏ trần**. Ô Tháng ghi "gồm 5tr từ thưởng". |
| **Khoản cố định đến hạn trong tuần** | Ô Tuần có dòng phụ "Có tiền nhà 7tr ngày 5/12 (đã để riêng)". Mục "Sắp đến hạn" hiện như cũ. Không trừ vào `Wb`. |
| Cố định trả chênh | Trả 1,8tr cho khoản kế hoạch 1,5tr → linh hoạt tháng bị trừ 300k. Trả thiếu không cộng ngược (thận trọng). |
| Cố định > thu nhập nền, hoặc `B − Fx − Sv ≤ 0` | `F = 0`. Hero: "Tháng này thu nền chưa đủ cho cố định + để dành (thiếu 3tr)". Liên kết "Xem lại kế hoạch tháng". |
| Hạn mức tổng do người dùng đặt | `F = min(F, Cap − Fx)`. Nếu `Cap − Fx > B − Fx − Sv` thì báo nhẹ ở #/budgets: "Hạn mức này lớn hơn phần còn lại sau để dành 9tr". |
| Thu nhập bắt đầu tháng sau (`startDate` > cuối tháng) | Không tính vào nền tháng này (sửa N6). Người mới có lương từ tháng sau mà tháng này không có nền thì xử lý như "chưa có thu nhập" cho kỳ đầu. |
| Đổi giữa tháng (thu nhập, cố định, mục tiêu) | Tính lại `F` và `d` ngay. `R0` dùng `F` mới. Không truy tố ngày đã qua (streak giữ nguyên). |

---

## 4. Bố cục màn hình chính mới (390px, theo DESIGN.md)

### 4.1 Thứ tự khối và nội dung

| # | Khối | Mặc định hiện | Cỡ chữ số | Chạm |
|---|---|---|---|---|
| 0 | Đầu trang: lời chào, thứ ngày, nút Cài đặt | Luôn | 20/13px | Cài đặt |
| 1 | **Hero "Hôm nay"** (khối tối duy nhất): nhãn "Hôm nay còn tiêu được", **số to**, thanh (đã tiêu / mức hôm nay), dòng phụ "Đã tiêu 120k / mức hôm nay 774k · định mức 774k/ngày" | Luôn (trừ khi 0 giao dịch + 0 thu nhập) | **34px** (`--fs-hero`), phụ 13px | Sheet "Kế hoạch tháng" (§4.3) |
| 2 | **Hàng 3 ô**: Tuần này (đã tiêu / ngân sách) · Tháng này (đã tiêu / ngân sách) · Để dành (đã để / kế hoạch). Mỗi ô có thanh mảnh 4px | Luôn khi có `F` | 17px số chính, 12px số sau "/" và nhãn | Tuần → #/reports?period=week; Tháng → #/reports; Để dành → #/goals |
| 3 | **Ngân sách theo khoản · tháng này**: 5 dòng (icon, tên, thanh, "còn 1,8tr" bên phải, dòng phụ "7,8tr / 9,6tr · ~150k/ngày"). Sắp xếp: vượt → ≥ 85% → theo ngân sách giảm dần | Luôn khi có `F` | 15px | Dòng → #/budgets?cat=…; "Xem tất cả (8)" |
| 4 | **Gợi ý tiết kiệm**: 1 câu có số + 1 nút (nếu có) | Khi có gợi ý | 15px | Nút hành động / ẩn 7 ngày |
| 5 | Ghi nhanh phụ: 3 chip "Gõ · Ảnh · Dán" cao 40px (mic ở FAB) | Luôn | 13px | Mở luồng ghi |
| 6 | Sắp đến hạn (2 dòng) / thẻ thu thêm "Chia thế nào?" | Khi có | 15px | Như hiện nay |
| 7 | Gần đây (3 dòng) | Khi có giao dịch | 15px | Như hiện nay |
| 8 | Thị trường **thu gọn 1 dòng**: "USD 26.100 · Vàng … · BTC $49,3k ▲0,07%" | Luôn | 13px | Mở rộng / #/market |

Màn đầu (không cuộn, cao khả dụng ≈ 844 − 84 thanh dưới − vùng an toàn) hiện được khối 0–3 và 3 dòng đầu của khối 3. Như vậy vẫn giữ DESIGN §1.2 ("3–4 khối") và §1.3 (chỉ một số 34px).

Khối "Tháng này dự kiến" (thu/cố định theo lịch) và dải hũ cũ chuyển vào sheet "Kế hoạch tháng" (khối 1) để trang chủ không có 2 cách nói về tháng.

### 4.2 Phác ASCII (390px, người dùng tình huống A ngày 20/12)

```
┌──────────────────────────────────────┐
│ Chào buổi sáng, Li            [⚙]   │  20px / 13px
│ Chủ nhật, 20/12                      │
│┌────────────────────────────────────┐│
││ Hôm nay còn tiêu được              ││  13px --hero-ink-2
││ 880.000đ                           ││  34px, 600
││ ▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  ││  thanh: đã tiêu / mức hôm nay
││ Đã tiêu 120k / mức hôm nay 1tr     ││  13px
││ Định mức 774k/ngày · còn 11,9tr/12 ngày ││
│└────────────────────────────────────┘│
│┌──────────┐┌──────────┐┌──────────┐ │
││Tuần này  ││Tháng này ││Để dành   │ │  12px nhãn
││2,1tr     ││12,1tr    ││9tr ✓     │ │  17px
││/ 5,42tr  ││/ 24tr    ││/ 9tr     │ │  12px
││▓▓▓▓░░░░  ││▓▓▓▓▓░░░  ││▓▓▓▓▓▓▓▓  │ │
│└──────────┘└──────────┘└──────────┘ │
│ Ngân sách theo khoản · tháng 12   Tất cả (8) ›│ 15px/600
│┌────────────────────────────────────┐│
││🛍 Mua sắm        vượt 220k        ││  đỏ --danger-ink
││  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ 3,1 / 2,88tr ││
││🍚 Ăn uống & chợ   còn 1,8tr        ││  81% → màu thường (cam từ 85%)
││  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░ 7,8 / 9,6tr · ~150k/ngày ││
││🛵 Đi lại          còn 1,3tr        ││
││🧒 Con cái         còn 1,5tr        ││
││🎁 Hiếu hỉ, biếu   còn 1,92tr       ││
│└────────────────────────────────────┘│   ← hết màn đầu
│ 💡 Mỗi ngày tiêu ≤ 700k thì cuối tháng │
│    để dành thêm ~3,6tr.  🔥 5 ngày liền │
│ [⌨ Gõ] [🖼 Ảnh] [📋 Dán]             │
│ Sắp đến hạn …   Gần đây …            │
│ USD 26.100 · BTC $49,3k ▲0,07%    ›  │
├──────────────────────────────────────┤
│ 🏠 Trang chủ  ☰ Lịch sử  (🎤)  📊  ⚙ │  FAB mic giữa
└──────────────────────────────────────┘
```

Người mới khởi tạo 27/12 (tình huống E): hero "Hôm nay còn tiêu được 774.000đ · Định mức 774k/ngày · tháng này còn 3,87tr cho 5 ngày (từ 27/12)". Ô Tuần "0đ / 774k". Ô Tháng "0đ / 3,87tr". Ô Để dành "0đ / 9tr · lương về ngày 5/1". Các dòng khoản lấy từ mẫu và có nhãn "gợi ý". Sau đó là **thẻ mic to + "Thử nói Ăn phở 45k"** (vì chưa có giao dịch).

### 4.3 Sheet "Kế hoạch tháng" (chạm hero)

```
Tháng 12/2026
Thu nhập nền                 45.000.000
− Cố định (3 khoản)          12.000.000   ›  (danh sách, ngày đến hạn, đã trả/chưa)
− Để dành (Quỹ dự phòng)      9.000.000   ›
= Chi linh hoạt tháng        24.000.000
  Mỗi ngày (÷31)                774.000
  Thưởng đã chia "Để tiêu"            0
[Sửa kế hoạch]  [Đổi trần: 1,5× / 2×]
```

### 4.4 Vị trí mic

- **Chọn FAB giữa thanh dưới** (đã có sẵn, 1 chạm, cùng vị trí ở mọi màn, ngón cái với tới). Bỏ thẻ mic to khỏi trang chủ cho người đã có giao dịch, lấy chỗ cho khối 2–3. Vẫn giữ việc tải sẵn `capture.js` để mic mở trong cùng cú chạm (Safari).
- Người dùng có 0 giao dịch: giữ thẻ mic to (khối 5 thành thẻ mic + ví dụ) ngay sau hàng 3 ô để dạy thói quen.
- Không đặt mic trong hero, để tránh 2 hành động chính trên một màn (DESIGN §1.1).

### 4.5 Màu, trạng thái (DESIGN §1.4)

- Hero: bình thường neon. `left < 0` hoặc `cap < 0,6 d` thì badge cam "Hôm nay hơi quá" / "Mấy ngày tới siết nhẹ". Vượt tháng thì `.badge--gold`.
- Thanh khoản: < 85% màu `--primary`, 85–100% `--warn`, > 100% `--danger`. Chữ có màu luôn dùng bản `-ink`.
- Vàng tối đa 2 chỗ: ô Để dành (số đã để) và badge vượt.

---

## 5. Thay đổi API store / analysis, dữ liệu, migrate

### 5.1 Store (mới)

| Hàm | Vào | Ra |
|---|---|---|
| `budgetPlan(ym?, { now })` | tháng, ngày | `{ ym, days, start, daysLeft, incomeBase, fixed: { total, monthly, fund, items:[{ id, name, due, amount, paid, paidAmount }] }, saving: { total, source:'goals'\|'formula'\|'none', items:[{ id, name, amount }] }, boost, cap, flexMonth, flexPeriod, dailyNorm, status:'ok'\|'no-income'\|'manual'\|'short', shortBy }` |
| `flexSpent({ from, to })` | khoảng ngày | số đ chi linh hoạt (định nghĩa `L` ở §3.1, đã gồm trả chênh cố định) |
| `dailyGuide(now?)` | ngày | `{ norm, capMult, cap, capped, spentToday, leftToday, remainingStart, daysLeft, level:'ok'\|'tight'\|'over'\|'none', surplus (Z), projected:{ x, extra }, monthOver }` |
| `weekPlan(now?)` | ngày | `{ from, to, budget, spent, left, fixedDue:[{ id, name, due, amount }] }` |
| `categoryPlan(ym?, { now })` | tháng | `[{ categoryId, name, icon, budget, spent, left, pct, perDayLeft, source:'user'\|'history'\|'template', auto }]` + dòng `{ categoryId:'khac' }` |
| `streak(now?)` | ngày | `{ days, shown }` |
| `homeSummary(now?)` | ngày | `{ status, plan: budgetPlan, today: dailyGuide, week: weekPlan, month: { budget, spent, left, boost }, saving: { planned, done }, categories: categoryPlan.slice(0,5), categoriesTotal, tip, streak }`: **trang chủ chỉ gọi hàm này** |
| `moveBudget(ym, fromCat, toCat, amount)` | | ghi `budgetMoves[ym]` |
| `acceptCategoryPlan(ym)` | | lưu gợi ý thành `budgets` (`auto:true`) |

**Đổi:**
- `spendPlan(ym, now)` giữ lại làm lớp tương thích (capture.js, reports dùng): `limit = flexPeriod`, `perDay = dailyGuide.cap`, `unpaid = fixed chưa trả`, `room = remainingStart`, `source` thêm `'flex'`. Ghi chú `@deprecated`.
- `incomeBase({ now, ym })`: nguồn có `startDate > cuối tháng ym` thì không tính (sửa `isBaseIncomeOf` ở `presets.js:403`, thêm điều kiện `startDate`).
- `monthSummary().byBucket[].limit`: tính từ `categoryPlan` gộp theo hũ (để hũ không còn ra số 80% × nền).
- `checkLimit(tx)`: thêm `flexLeftToday`, `catLeft` để màn ghi nhận báo "Còn 654k hôm nay · Ăn uống còn 1,6tr".
- Onboarding `flexMonthly` (`onboarding.js:36`) gọi chung hàm thuần `flexOf({ income, fixed, saving })` trong `presets.js`, để màn "Xong" và trang chủ ra cùng một số.

### 5.2 Analysis

- `homeTip({ store, now })` → `{ key, icon, text, action? }`. Thứ tự ưu tiên: vượt tháng → vượt khoản (gợi ý chuyển) → khoản ≥ 85% → cap bị chặn (dư dự kiến) → "Nếu ≤ X thì để dành thêm Y" → streak → tổng kết tuần/tháng (logic `pickTip` hiện có) → dọn sổ, hồ sơ, sao lưu.
- `categoryBaseline({ store, now, months: 3 })`: trung bình chi linh hoạt theo hạng mục (dùng lại `isFlexibleTx`, nhưng **không** loại hạng mục cố định với giao dịch không định kỳ, ví dụ sửa nhà).
- Hằng số mẫu `FLEX_SPLIT_VN` đặt ở `presets.js`.

### 5.3 Dữ liệu (đều tùy chọn)

```
settings.budgetStart      'YYYY-MM-DD'   ngày bắt đầu tính ngân sách (khởi tạo xong = hôm nay)
settings.dailyCapMult     1.5 | 2        mặc định 1.5
settings.weekStart        1              thứ Hai (để dành cho tùy chọn sau)
settings.savingPlan       { mode:'auto'|'amount', amount }   'auto' = goals → hũ tiết kiệm
budgets[].auto            true khi lưu từ gợi ý
budgets[].kind            'flex' cho hạn mức tổng nhập tay khi chưa có thu nhập
state.budgetMoves         { 'YYYY-MM': [{ from, to, amount, at }] }
(giai đoạn 2) settings.budgetCycleDay   tháng tính từ ngày lương
```

### 5.4 Migrate `home-budget-1` (trong `ensureShape`, ghi `meta.migrations`, `importJSON` cũng chạy)

- `settings.budgetStart` chưa có thì lấy ngày giao dịch cũ nhất. Chưa có giao dịch thì lấy ngày onboard (`meta.onboardedAt` nếu có), cuối cùng là hôm nay.
- `dailyCapMult = 1.5`, `savingPlan = { mode:'auto' }`.
- Không tạo hạn mức khoản nào tự động.
- `spendBoost` giữ nguyên.

---

## 6. Tiêu chí chấp nhận

Fixture mới `tests/fixtures/state-home-budget.json` ("nhà 2 người"): nền 45tr (chị 25tr ngày 5, anh 20tr ngày 10, `startDate 2026-01-01`); cố định 12tr (nhà 7tr ngày 5, học phí 3,5tr ngày 10, điện nước 1,5tr ngày 20); mục tiêu Quỹ dự phòng `monthlyNeed 9tr`; công thức 50/30/20; `budgetStart 2026-11-01`. Tháng 12/2026 có 31 ngày. Tiền làm tròn 1.000đ khi so.

| AC | Kiểm |
|---|---|
| AC-H1 | Fixture: `budgetPlan('2026-12').flexMonth = 24.000.000`, `fixed.total = 12e6`, `saving.total = 9e6`, `saving.source = 'goals'`, `dailyNorm ≈ 774.194` (hiển thị 774.000đ). Bỏ mục tiêu thì `saving.source = 'formula'`, `saving.total = 9e6` (20% × 45tr), F vẫn 24tr. |
| AC-H2 | Ngày 20/12, linh hoạt 1–19/12 = 12tr, hôm nay 0: `dailyGuide.cap = 1.000.000`, `capped = false`, `surplus ≈ 2.709.677`, `projected = { x: 700000, extra: 3.600.000 }`. Trang chủ hiện "Hôm nay còn tiêu được 1.000.000đ" và câu "Mỗi ngày tiêu ≤ 700k thì cuối tháng để dành thêm ~3,6tr". |
| AC-H3 | Như AC-H2, ghi thêm "ăn trưa 200k" ngày 20/12: `cap` **vẫn 1.000.000**, `leftToday = 800.000`. Hero "800.000đ", phụ "Đã tiêu 200k / mức hôm nay 1tr". |
| AC-H4 | Ngày 27/12, linh hoạt 1–26 = 15tr: `cap = 1.161.000` (trần 1,5×), `capped = true`. Tip: "dư ~3,2tr" (± 1.000đ). |
| AC-H5 | **Người mới khởi tạo 27/12** (resetAll; nhập 2 lương, 3 khoản cố định, mục tiêu 9tr; `budgetStart = 2026-12-27`; 0 giao dịch): `flexPeriod = 3.871.000`, `cap = 774.000`, `weekPlan.budget = 774.000` (tuần 21–27/12, chỉ tính 27/12), tháng "0đ / 3,87tr (từ 27/12)". Không còn chuỗi "19.200.000" hay "7.200.000" ở bất kỳ đâu. Ảnh 390×844 có hero, 3 ô, ≥ 3 dòng khoản (gắn nhãn "gợi ý"), thẻ mic to. |
| AC-H6 | Kịch bản của chị Li (nền 120tr, 6 hũ, 2 cố định 12tr, người mới 27/12): `cap ≤ 1,5 × dailyNorm`, `dailyNorm = (120 − 12 − 24)tr ÷ 31 ≈ 2.710.000`. Không có số nào ≥ 19tr trên hero. |
| AC-H7 | Chưa có thu nhập, chưa có hạn mức, có 2 khoản chi: `homeSummary.status = 'no-income'`. Trang chủ không có chữ "nên tiêu", "còn tiêu được", "định mức". Có liên kết "Nhập thu nhập nền". Nhập ngân sách linh hoạt thủ công 20tr thì `status = 'manual'`, `dailyNorm ≈ 645.161`. |
| AC-H8 | Ngày 27/12, linh hoạt 1–26 = 25tr: `cap = 0`, `monthOver = 1.000.000`, hero có badge "Tháng này đã vượt 1tr ngân sách linh hoạt". `saving.total` không tự đổi. |
| AC-H9 | Ngày 3/12 (thứ Năm), tuần 30/11–6/12: `weekPlan.budget ≈ 5.445.161` (30/11 lấy 24tr/30 = 800.000; 1–6/12 là 6 × 774.194). `fixedDue` có "Tiền nhà 7tr 5/12". Ô tuần hiện "Có tiền nhà 7tr ngày 5/12 (đã để riêng)". `spent` không gồm 7tr khi đã trả. |
| AC-H10 | Trả điện nước 1,8tr (`recurringId`, kế hoạch 1,5tr): `flexSpent` của tháng tăng đúng **300.000**. Giao dịch tiền nhà 7tr có `recurringId` không vào `flexSpent`. |
| AC-H11 | Thưởng 25tr về 20/12, chia "Để tiêu" 5tr: `flexMonth = 29e6`, `dailyNorm` vẫn ≈ 774.194, `cap` vẫn ≤ 1.161.000. Ô tháng ghi "gồm 5tr từ thưởng". Thưởng chưa chia: `flexMonth` vẫn 24tr. |
| AC-H12 | `categoryPlan` người mới (mẫu): Σ `budget` = `flexMonth`. Ăn uống & chợ = 9,6tr (40%). Đã có hạn mức "mua-sam" 3tr do người dùng đặt thì dòng đó `source:'user'`, budget 3tr, các dòng mẫu co lại để tổng vẫn 24tr. Chi mua sắm 3,1tr thì dòng hiện "vượt 100k" màu `--danger-ink`, xếp đầu danh sách. |
| AC-H13 | Streak: 7 ngày liền mỗi ngày ≤ 774.000 và có giao dịch ở ≥ 3 ngày trong 7 ngày: `streak = { days: 7, shown: true }`. Chỉ có 2 ngày có giao dịch: `shown = false`. |
| AC-H14 | Nhãn kỳ: mọi số tiền trong `.home-hero`, `.home-tiles`, `.home-cats` đi kèm một trong các chữ "hôm nay", "tuần này", "tháng", "mỗi ngày", "/ngày" hoặc nằm dưới tiêu đề có các chữ đó (kiểm bằng script DOM). Trang chủ chỉ có **một** phần tử cỡ `--fs-hero`. |
| AC-H15 | Màn đầu 390×844 (fixture, 20/12): thấy hero + 3 ô + ≥ 3 dòng khoản mà không cuộn. FAB mic hiện và mở ghi giọng nói trong 1 chạm. Không còn thẻ mic to khi có ≥ 1 giao dịch. Thị trường chỉ 1 dòng. |
| AC-H16 | `incomeBase` ngày 27/12/2026 với fixture `state-income-v2.json` (mọi nguồn `startDate 2027-01-01`) = **0**. Ngày 26/1/2027 vẫn = 45e6 (AC-V6 giữ). |
| AC-H17 | Màn "Xong" ở khởi tạo và sheet "Kế hoạch tháng" hiện **cùng** số chi linh hoạt tháng (`flexOf`). |
| AC-H18 | Hồi quy: `node tests/*.test.mjs` xanh. Các test H3 ở `store.test.mjs:471-506` được viết lại theo mô hình mới, giữ ý (thu thêm không vào, kỳ 6 tháng chỉ tính phần trích quỹ, vượt → overReason). |

---

## 7. Chia 2 gói làm song song

Hợp đồng chung là **khuôn dữ liệu `homeSummary()` ở §5.1**. Gói Giao diện dựng theo khuôn này với dữ liệu giả (`has(store,'homeSummary')`, không có thì gọi bản dự phòng trong home.js trả về khuôn rỗng `status:'no-income'`). Như vậy 2 gói không phải chờ nhau.

| | **Gói A: Lõi** | **Gói B: Giao diện** |
|---|---|---|
| File sở hữu | `js/store.js` (hàm §5.1, `spendPlan` tương thích, migrate `home-budget-1`), `js/analysis.js` (`homeTip`, `categoryBaseline`), `js/data/presets.js` (`isBaseIncomeOf` + `startDate`, `flexOf`, `FLEX_SPLIT_VN`), `tests/home-budget.test.mjs` (mới), `tests/store.test.mjs` (viết lại H3), `tests/fixtures/state-home-budget.json` | `js/views/home.js` (hero mới, hàng 3 ô, khối khoản, tip, chip ghi nhanh, thị trường 1 dòng, sheet Kế hoạch tháng, bỏ `planOf`/`budgetOf`/`unpaidRest`/`monthCardHTML` trên trang chủ), `css/home.css`, `js/views/budgets.js` ("Dùng gợi ý", chuyển hạn mức giữa khoản, trần 1,5×/2×), `js/views/market.js` (chỉ thêm `marketTeaser({ compact:true })`) |
| Không đụng | views, css | store, analysis, presets |
| Điểm chạm | `onboarding.js:36` gọi `flexOf`: **Gói A** sửa 1 dòng import (ghi rõ trong PR) | `capture.js` dùng `checkLimit` mới: để đợt sau, ngoài 2 gói |
| AC | H1–H4, H6–H13, H16–H18 (test node) | H5, H14, H15 (ảnh Playwright 390×844 + script DOM), phần hiển thị của H2, H3, H8, H9, H11, H12 |
| Thứ tự | A1: `budgetPlan`, `flexSpent`, `dailyGuide` + test → A2: `weekPlan`, `categoryPlan`, `streak`, `homeTip` → A3: `homeSummary`, migrate, `spendPlan` tương thích | B1: bố cục với dữ liệu giả → B2: nối `homeSummary` thật → B3: budgets.js + ảnh kiểm 4 tình huống (A, E, D, chưa thu nhập) |

Ghép: Gói A trộn trước, Gói B trộn sau rồi chạy lại toàn bộ AC. Ảnh kiểm lưu ở `/home/claude/qa/home-ycpt/`.
