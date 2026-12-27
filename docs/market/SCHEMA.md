# Dữ liệu "Thị trường hôm nay" (schemaVersion 2)

App Kipi là trang tĩnh, không có máy chủ, trình duyệt không đọc trực tiếp được các trang báo (CORS). Vì vậy dữ liệu được
chuẩn bị sẵn thành file JSON trong repo, app chỉ đọc file.

| Phần | Ai cập nhật | Khi nào | File |
|---|---|---|---|
| Số liệu (tỷ giá, vàng, VN-Index, BTC/ETH) + tiêu đề tin | GitHub Actions `market-daily.yml` chạy `node tools/fetch-market.mjs` (miễn phí, **không dùng Claude**) | Hằng ngày ~07:07 giờ VN | `data/market/latest.json`, `data/market/YYYY-MM-DD.json` (giữ 30 ngày) |
| Tóm tắt tuần, điểm nhấn, xu hướng/dự báo của các tổ chức, so sánh kênh, bảng lãi suất tiết kiệm | Tác vụ Claude theo lịch (`docs/market/WEEKLY_SUMMARY_PROMPT.md`) | Sáng thứ Hai ~09:00 | `data/market/weekly.json`, rồi ghép vào `latest.json` (`node tools/fetch-market.mjs --merge-only`) |

App đọc **một file** `./data/market/latest.json?d=YYYY-MM-DD` (tham số ngày để tránh bộ nhớ đệm HTTP). Service worker dùng
"mạng trước": mất mạng thì trả bản đã lưu kèm header `X-Kipi-Cache: offline`, app hiện "Bản lưu ngày …".

Kiểm file: `node tools/validate-market.mjs [file] [--strict]`. File tên `weekly.json` được kiểm theo luật tóm tắt tuần.
`--strict` (dùng khi ghi dữ liệu thật): cấm `sample: true`, `generatedAt` phải trong 36 giờ, số ngoài khoảng hợp lý là lỗi.

---

## 1. `latest.json` (và các bản theo ngày, cùng cấu trúc)

```jsonc
{
  "schemaVersion": 2,
  "sample": false,                              // true chỉ dành cho dữ liệu mẫu dựng giao diện
  "generatedAt": "2026-12-26T07:07:12+07:00",   // ISO 8601 có múi giờ, giờ Việt Nam
  "date": "2026-12-26",                         // ngày (giờ VN) của generatedAt
  "indicators": [ /* Indicator × 7, đủ các id bên dưới */ ],
  "news": [ /* News, 0–10 (nên 5–8) */ ],
  "weekly": { /* WeeklyBlock */ } ,             // hoặc null khi chưa có tóm tắt tuần
  "disclaimer": "Thông tin tổng hợp từ nguồn công khai, không phải khuyến nghị đầu tư."   // cố định, đúng từng chữ
}
```

### Indicator

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `id` | string | Một trong `lai-suat-12t`, `vnindex`, `vang-sjc`, `vang-nhan`, `usd-vnd`, `btc`, `eth` (bắt buộc đủ 7) |
| `name` | string | Tên hiển thị đầy đủ |
| `value` | number \| null | Giá trị chính. Vàng: giá bán ra. USD: Vietcombank bán ra. Lãi suất: `null` (dùng `range`) |
| `unit` | string | `%/năm`, `điểm`, `VND/lượng`, `VND/USD`, `USD` |
| `change`, `changePct` | number \| null | Thay đổi tuyệt đối và % so với bản trước (USD, vàng: so với bản ngày hôm trước; coin: 24 giờ) |
| `buy`, `sell` | number \| null | Tùy chọn: giá mua vào / bán ra (vàng, USD) |
| `range` | `{min, max}` \| null | Chỉ lãi suất: khoảng lãi suất 12 tháng |
| `banks` | `[{bank, term6, term12, asOf, url}]` | Chỉ lãi suất: bảng con theo ngân hàng (lấy từ `weekly.json` → `rates`) |
| `asOf` | string \| null | Thời điểm của số liệu (`YYYY-MM-DD` hoặc ISO). **Bắt buộc khi có số** |
| `source` | `{name, url}` | URL http(s). **Bắt buộc khi có số.** Khi không có số: link trang gốc để người dùng tự xem |
| `note` | string \| null | **Bắt buộc khi không có số** (giải thích, không bịa số) |

Khoảng hợp lý (bắt lỗi đơn vị): lãi suất 0–20, VN-Index 300–5000, vàng 10–500 triệu/lượng, USD/VND 15.000–40.000,
BTC 1.000–10.000.000 USD, ETH 10–1.000.000 USD.

### Nguồn của `fetch-market.mjs` (thử theo thứ tự, nguồn lỗi thì sang nguồn sau)

Mỗi lần gọi: timeout 8 giây, User-Agent trình duyệt, Referer là trang chính của nguồn. Số đọc được phải qua kiểm khoảng
chặt (`SANE`: vàng 50–300 triệu/lượng, VN-Index 500–3000 điểm, vàng mua ≤ bán), sai thì coi như nguồn hỏng. Chỉ số ghi
**tên hãng thực sự cung cấp giá** ở `source.name` và trong `note` (VD "Giá vàng miếng SJC tại PNJ."). Hết nguồn → `null` + note.

| Chỉ số | Thứ tự nguồn | Định dạng | Mẫu test (`tests/fixtures/market/`) |
|---|---|---|---|
| USD/VND | Vietcombank pXML | XML, đồng | `vcb.xml` |
| BTC, ETH | CoinGecko simple/price | JSON | `coingecko.json` |
| Vàng miếng SJC, vàng nhẫn | 1. SJC PriceService (GET, POST) → 2. SJC tygiavang.xml → 3. **PNJ** edge-api `get-gold-price?zone=00` → 4. **Bảo Tín Minh Châu** `getpricebtmc` → 5. **DOJI** XML | JSON (PNJ: nghìn đồng/chỉ), JSON khoá đánh số `@n_1/@pb_1/@ps_1/@d_1` (BTMC: đồng/chỉ), XML `<DGPlist><Row Name Key Buy Sell/>` (DOJI) | `sjc.json`, `sjc.xml`, `pnj-gold.json`, `btmc-gold.json`, `doji-gold.xml` |
| VN-Index | 1. **SSI iBoard** `exchange-index/VNINDEX` → 2. **VNDirect** finfo `v4/vnmarket_prices` → 3. **CafeF** lịch sử giá | JSON | `ssi-vnindex.json`, `vndirect-vnindex.json`, `cafef-vnindex.json` |
| Lãi suất 12 tháng | Bảng `rates` trong `weekly.json` (tác vụ Claude thứ Hai) | — | `weekly.json` |

- Vàng miếng và vàng nhẫn lấy **độc lập**: mỗi loại lấy ở nguồn đầu tiên có giá hợp lệ của loại đó. Nhẫn không lấy từ
  SJC thì tên đổi thành "Vàng nhẫn 99,99 (Hãng)" và note ghi đúng sản phẩm (VD "Nhẫn Trơn PNJ 999.9").
- Đơn vị giá vàng các hãng khác nhau; `goldToLuong()` quy về đồng/lượng theo độ lớn (nghìn/chỉ, nghìn/lượng, đồng/chỉ,
  đồng/lượng — 4 khoảng không chồng nhau), ngoài khoảng thì bỏ chứ không đoán.
- CafeF: trường `ThayDoi` có lúc sai (giá tham chiếu 0) nên thay đổi được tự tính từ 2 phiên gần nhất.
- Mức kiểm chứng mẫu test (12/2026): `pnj-gold.json`, `ssi-vnindex.json`, `vndirect-vnindex.json`, `cafef-vnindex.json`
  dựng từ phản hồi thật (cấu trúc và số đúng; PNJ: giá dòng nhẫn N24K suy theo dòng vàng 999.9 cùng bảng). `btmc-gold.json`,
  `doji-gold.xml` **dựng theo cấu trúc đã biết** vì máy phát triển không gọi được (BTMC không đọc được robots.txt, DOJI trả
  4xx) — nếu nguồn đổi định dạng, parser trả `null` và chuỗi tự sang nguồn sau.
- **Lãi suất** không có API/bảng công khai cấu trúc ổn định (đã thử API Vietcombank: 404) → vẫn lấy từ bảng tuần.

Mỗi lượt chạy in bảng tóm tắt (`formatReport`): chỉ số · nguồn · đạt/lỗi · chi tiết (số đọc được hoặc lỗi như
`HTTP 403`, `quá 8s`, `fetch failed (ECONNRESET)`), cuối bảng liệt kê chỉ số chưa lấy được. Bảng ra console và được ghi
thêm vào `$GITHUB_STEP_SUMMARY` (trang tóm tắt của lần chạy GitHub Actions).

### News (chỉ tiêu đề + link + giờ, không chép nội dung)

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `title` | string ≤ 140 | Tiêu đề như nguồn đăng (RSS) |
| `summary` | string \| null | ≤ 2 câu, ≤ 320 ký tự. Bản hằng ngày để `null` |
| `category` | string | `lai-suat` \| `chung-khoan` \| `vang` \| `ty-gia` \| `crypto` \| `kinh-te` \| `bat-dong-san` (phân loại bằng từ khoá) |
| `source` | `{name, url}` | `url` là link bài gốc, mở ở tab mới |
| `publishedAt` | string \| null | ISO 8601 |

Nguồn RSS: VnExpress Kinh doanh, Tuổi Trẻ Kinh doanh, CafeF Thị trường chứng khoán, Vietstock Cổ phiếu. Chọn tin trong
48 giờ, mới nhất trước, tối đa 8 tin, mỗi nguồn ≤ 3, bỏ trùng tiêu đề.

### WeeklyBlock (`latest.weekly`, ghép nguyên từ `weekly.json`, bỏ `rates`)

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `weekOf` | `YYYY-MM-DD` | Thứ Hai đầu tuần |
| `generatedAt` | ISO 8601 | Lúc tác vụ tuần viết xong |
| `summary` | string ≤ 1200 | Tổng quan tuần 3–6 câu, **lời mình**, không chép báo |
| `highlights` | string[] ≤ 6 | Mỗi ý ≤ 200 ký tự |
| `outlook` | `[{topic, text ≤ 500, source{name,url}, date}]` | Xu hướng/dự báo **do tổ chức đã công bố**, tóm tắt bằng lời mình, có nguồn |
| `channels` | `[{id, name, risk, liquidity, note}]` | `risk`, `liquidity` ∈ `thap` \| `trung-binh` \| `cao` \| `rat-cao`. Ghi chú trung tính |

Validator chặn các cụm khuyến nghị ("nên mua", "nên bán", "hãy mua", "mua ngay", "all-in"…) trong phần chữ do mình viết
(weekly). Không quét tiêu đề báo.

---

## 2. `weekly.json`

Như WeeklyBlock, thêm `rates`:

```jsonc
{
  "weekOf": "2026-12-28",
  "generatedAt": "2026-12-28T09:12:00+07:00",
  "summary": "…",
  "highlights": ["…"],
  "outlook": [{ "topic": "Lãi suất", "text": "…", "source": { "name": "…", "url": "https://…" }, "date": "2026-12-24" }],
  "channels": [{ "id": "tiet-kiem", "name": "Gửi tiết kiệm", "risk": "thap", "liquidity": "trung-binh", "note": "…" }],
  "rates": {
    "asOf": "2026-12-28",
    "source": { "name": "Website các ngân hàng", "url": "https://…" },
    "note": "Gửi tại quầy, khách hàng cá nhân, lĩnh lãi cuối kỳ.",
    "banks": [{ "bank": "Vietcombank", "term6": 2.9, "term12": 4.6, "asOf": "2026-12-28", "url": "https://…" }]
  }
}
```

Ví dụ đầy đủ: `tests/fixtures/market/weekly.json`.

---

## 3. Quy tắc "cũ" trên app

| Phần | Ngưỡng | App hiện |
|---|---|---|
| Số liệu hằng ngày | `generatedAt` quá **36 giờ** (`STALE_HOURS`) | "Số liệu chưa cập nhật hôm nay, đang hiện bản ngày dd/mm" (màu cảnh báo nhẹ) |
| Tóm tắt tuần | `weekly.generatedAt` quá **9 ngày** (`WEEKLY_STALE_DAYS`) | "Chưa có bản tuần mới, đang hiện tuần dd/mm" |
| Chưa có tóm tắt tuần | `weekly: null` | "Tóm tắt tuần sẽ có vào sáng thứ Hai" |
| Ngoại tuyến | SW trả bản lưu | "Bản lưu ngày dd/mm lúc hh:mm (đang ngoại tuyến)" |
| Không tải được, không có bản lưu | | Màn trống "Chưa tải được tin thị trường" + nút Thử lại; Trang chủ không hiện thẻ |

Logic nằm ở `js/market-data.js` (thuần, test bằng `node tests/market.test.mjs`).

## 4. An toàn hiển thị

- Mọi chuỗi từ JSON được `escapeHTML` khi vẽ. Link chỉ nhận `http:`/`https:` (`safeUrl`), mở `target="_blank" rel="noopener noreferrer"`.
- `normalize()` bỏ trường lạ, ép kiểu số, cắt độ dài, nên file hỏng một phần không làm vỡ giao diện.
