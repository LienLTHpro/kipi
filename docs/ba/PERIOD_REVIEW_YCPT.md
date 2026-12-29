# Kipi: YCPT "Tổng kết theo mốc: tuần, tháng, quý, 6 tháng, năm" (bản 2.11.0)

Phản hồi chị Li (28/12/2026): "App mình có phần tổng kết tháng không? Tổng kết quý, 6 tháng và cả năm nữa. Tổng quan tình hình tài chính năm ấy. Chưa có thì bổ sung." Chị chỉ tìm thấy dòng "Đã chi · 6 khoản / Đã thu" ở Lịch sử, chưa thấy chỗ tổng kết rõ ràng.

## 1. Việc cần làm

| Phản hồi | Việc |
|---|---|
| Không thấy tổng kết | Báo cáo: thanh chọn kỳ đổi thành **Tuần · Tháng · Quý · 6 tháng · Năm**; mỗi mốc có khối **Tổng kết** ở đầu. |
| Tổng quan cả năm | Mốc Năm có thêm phần **"Bức tranh tài chính năm"**. |
| Chỉ thấy ở Lịch sử | Dòng "Đã chi / Đã thu" ở Lịch sử có link **"Xem tổng kết tháng"** sang Báo cáo đúng tháng đó. |
| Tháng ở Lịch sử khác Trang chủ | Chip tháng ở Lịch sử theo **tháng chi tiêu** (từ ngày nhận lương nếu có). |

## 2. Các mốc

- **Thanh chọn kỳ**: Tuần · Tháng · Quý · 6 tháng · Năm. Nút "···" mở thêm: Ngày, 3 / 9 / 12 tháng gần nhất (giữ như cũ).
- **Tuần**: thứ Hai → Chủ nhật.
- **Tháng** = tháng chi tiêu: có lương chính thì từ ngày nhận lương (`store.budgetPeriod`), nhãn **"Tháng 5/12–4/1"** (dòng phụ "Tháng chi tiêu 12/2026"); không có thì tháng dương lịch, nhãn "Tháng 12/2026".
- **Quý, 6 tháng, Năm** theo lịch dương: Quý 1/2027 = 1/1–31/3; "6 tháng đầu năm 2027" = 1/1–30/6, "6 tháng cuối năm 2027" = 1/7–31/12; "Năm 2027" = 1/1–31/12.
- Nút lùi/tiến kỳ như cũ; không tiến quá kỳ hiện tại; "Về kỳ hiện tại".
- Link: `#/reports?period=week|month|quarter|half|year&offset=-1` (và `&ym=YYYY-MM` cho tháng, dùng từ Lịch sử).

## 3. Khối Tổng kết (mọi mốc)

Thẻ chính (hero, một số to duy nhất): nhãn "Tổng kết · {nhãn kỳ}", **Đã chi** (số to), dòng 3 số: **Đã thu · Để dành được · Tỉ lệ để dành**.
- Để dành được = thu nhập thật − chi tiêu (không tính tiền chuyển vào mục tiêu là chi). Tỉ lệ = để dành được / thu. Chưa ghi khoản thu: "—" và câu "Chưa ghi khoản thu nào trong {kỳ}".
- So với **kỳ trước cùng loại** (tuần trước, tháng trước, quý trước, 6 tháng trước đó, năm trước): chi tăng/giảm %, để dành được nhiều hơn/ít hơn. Kỳ đang chạy thì so cùng số ngày (như cũ).
- So với **cùng kỳ năm trước** khi có dữ liệu (tháng, quý, 6 tháng; năm thì trùng "năm trước" nên bỏ).
- Kỳ trước không có dữ liệu: không so, không ghi 0%.

Thẻ "Điểm chính" ngay dưới, mỗi dòng một câu:
1. **3 khoản chi lớn nhất** (theo hạng mục, số tiền và phần trăm).
2. **Tăng nhiều nhất / giảm nhiều nhất** so với kỳ trước (chỉ khi kỳ trước có dữ liệu, chênh ≥ 100 nghìn).
3. Quý / 6 tháng / Năm: **tháng chi nhiều nhất**, **số tháng có dư** ("4/6 tháng có dư").
4. **Đã góp vào mục tiêu** trong kỳ và tiến độ tới 3 mục tiêu đang theo (nếu có).
5. Dữ liệu chưa đủ: **"Mới có dữ liệu N tháng (từ tháng 1/2027), các số tính trên phần đã có."** Kỳ đang chạy: "tính tới hôm nay (28/12)".

## 4. Bức tranh tài chính năm (chỉ mốc Năm)

| Dòng | Cách tính |
|---|---|
| Thu nhập cả năm | Lương / Thưởng / Thu khác. Thưởng = giao dịch gắn nguồn nhóm Thưởng (lương 13, Tết, quý, KPI…) hoặc ghi chú có chữ "thưởng". |
| Chi cố định | khoản định kỳ, hạng mục cố định (nhà, hoá đơn, bảo hiểm, trả nợ) |
| Chi tiêu trong tháng | phần còn lại, trừ khoản lớn bất thường |
| Khoản lớn bất thường | khoản chi không cố định ≥ max(3 triệu, 50% chi tiêu trong tháng bình quân); kể tối đa 3 khoản |
| Để dành & góp mục tiêu | để dành được cả năm; trong đó đã chuyển vào mục tiêu |
| Tài sản ròng | chỉ khi có số dư ví: tổng số dư các ví đầu năm → cuối năm (hoặc hôm nay), chênh lệch |
| Quỹ dự phòng | `emergencyMonths`: đủ khoảng N tháng chi thiết yếu (mục tiêu 3 hoặc 6) |
| 3 điều làm tốt, 3 điều nên chú ý | rút từ dữ liệu (tỉ lệ để dành, số tháng có dư, khoản giảm, góp mục tiêu, quỹ dự phòng, khoản tăng, khoản lớn bất thường, hạng mục chiếm nhiều, "Chi khác"). Câu tự nhiên, **không khuyên đầu tư**, không hứa hẹn. Không đủ ý thì ít hơn 3, không bịa. |

## 5. Lịch sử

- Chip tháng theo tháng chi tiêu. Có lương ngày P > 1: nhãn ngắn **"T12 · 5/12–4/1"** (năm khác năm nay: "T12/2025 · 5/12–4/1"); không có: "Tháng 12" như cũ. Mặc định chọn tháng chi tiêu đang chạy.
- `#/history?month=YYYY-MM` lọc theo tháng chi tiêu đó.
- Dưới dòng tổng "Đã chi · N khoản / Đã thu": link **"Xem tổng kết tháng ›"** → `#/reports?period=month&ym=YYYY-MM`. Chỉ hiện khi đang xem một tháng (không hiện ở "Mọi lúc" hay khoảng ngày tự chọn).

## 6. Không làm

Không đụng phần khen tiết kiệm (`js/data/praise.js`, đang tắt chờ duyệt câu chữ). Không gợi ý sản phẩm đầu tư. Không xuất PDF.

## 7. Tiêu chí nghiệm thu

- **AC1** Thanh chọn kỳ có đúng 5 nút Tuần · Tháng · Quý · 6 tháng · Năm; "···" mở Ngày, 3/9/12 tháng gần nhất.
- **AC2** Lương ngày 5: mốc Tháng hôm 28/12/2026 là 5/12/2026–4/1/2027, nhãn "Tháng 5/12–4/1"; lùi 1 kỳ là 5/11–4/12.
- **AC3** Quý hôm 15/2/2027 = 1/1–31/3/2027 "Quý 1/2027", lùi 1 = "Quý 4/2026"; 6 tháng hôm 15/8/2027 = "6 tháng cuối năm 2027" 1/7–31/12; Năm = "Năm 2027".
- **AC4** Tổng kết: thu, chi, để dành được = thu − chi, tỉ lệ; so kỳ trước cùng loại; so cùng kỳ năm trước khi có dữ liệu; kỳ trước trống thì không so.
- **AC5** 3 khoản chi lớn nhất đúng thứ tự; tăng/giảm nhiều nhất đúng hạng mục và số chênh.
- **AC6** Quý/6 tháng/Năm: tháng chi nhiều nhất và "x/y tháng có dư" đúng với dữ liệu mẫu.
- **AC7** Năm chỉ có dữ liệu 1 tháng: hiện "Mới có dữ liệu 1 tháng", các phần còn lại vẫn hiện.
- **AC8** Bức tranh năm: thu nhập tách Lương/Thưởng/Thu khác; chi cố định + chi tiêu trong tháng + bất thường = tổng chi; có số dư ví thì có dòng tài sản ròng; 3 điều làm tốt và 3 điều nên chú ý có câu, không chứa "đầu tư", "cổ phiếu", "nên mua".
- **AC9** Lịch sử: chip tháng theo tháng chi tiêu, "Xem tổng kết tháng" mở Báo cáo đúng tháng đó.
- **AC10** Sáng/tối 390×844 không vỡ, không lỗi console; test `tests/period-review.test.mjs` đạt.
