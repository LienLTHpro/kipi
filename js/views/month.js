// Trang "Tháng này" (#/month, bản 2.14): nơi tra các khối đã rời Trang chủ tối giản —
// Hôm nay (còn/vượt, mức mỗi ngày, Cách tính) · Cần xác nhận · Theo khoản (đủ danh sách, nhịp, chuyển tiền giữa khoản) ·
// Sắp tới (lịch chi trả tới ngày nhận lương, để riêng) · Để dành tháng này · Gần đây (3 dòng + Lịch sử).
// Dùng chung toàn bộ logic với Trang chủ (js/views/home.js → renderMonth) để số liệu và nút bấm khớp nhau.
// Params: focus=due → cuộn tới "Cần xác nhận".
export { renderMonth as render } from './home.js';
