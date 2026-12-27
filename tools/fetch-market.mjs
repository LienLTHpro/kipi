#!/usr/bin/env node
// Lấy số liệu thị trường + tiêu đề tin hằng ngày từ nguồn công khai miễn phí (không dùng Claude), ghi data/market/.
// Chạy bởi .github/workflows/market-daily.yml lúc ~07:00 giờ VN. Node 20+, không thư viện ngoài.
//
//   node tools/fetch-market.mjs               lấy mạng → ghi latest.json + YYYY-MM-DD.json, xoá bản ngày > 30 ngày
//   node tools/fetch-market.mjs --merge-only  không lấy mạng: ghép lại data/market/weekly.json vào latest.json (tác vụ tuần dùng)
//   node tools/fetch-market.mjs --dry-run     lấy mạng, in kết quả, không ghi file
//
// Mỗi chỉ số có chuỗi nguồn dự phòng (GOLD_STEPS, VNINDEX_STEPS): nguồn lỗi / sai định dạng / số ngoài khoảng hợp lý
// (SANE) → thử nguồn sau; chỉ số ghi rõ tên hãng thực sự cung cấp giá. Cuối lượt in bảng tóm tắt nguồn (formatReport)
// ra console và $GITHUB_STEP_SUMMARY.
// Nguyên tắc: mọi nguồn của chỉ số đều lỗi thì chỉ số đó để null + note + link trang gốc, KHÔNG bịa. Nếu mọi nguồn số liệu
// và tin đều lỗi (mất mạng) thì không ghi đè latest.json. Tin chỉ lấy tiêu đề + link + giờ đăng + tên nguồn.
import { readFileSync, writeFileSync, appendFileSync, readdirSync, unlinkSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { validateMarket } from './validate-market.mjs';
import { DISCLAIMER, INDICATOR_IDS, vnDate } from '../js/market-data.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DIR = join(ROOT, 'data', 'market');
export const KEEP_DAYS = 30;
// User-Agent trình duyệt: vài trang tài chính chặn chuỗi "bot". Mỗi nguồn kèm Referer là trang chính của nguồn đó.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const TIMEOUT_MS = 8000;

export const SOURCES = {
  vcb: { name: 'Vietcombank', url: 'https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx', page: 'https://www.vietcombank.com.vn/vi-VN/KHCN/Cong-cu-tien-ich/Ty-gia' },
  coingecko: { name: 'CoinGecko', url: 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd,vnd&include_24hr_change=true&include_last_updated_at=true', page: 'https://www.coingecko.com/' },
  sjcJson: { name: 'SJC', url: 'https://sjc.com.vn/GoldPrice/Services/PriceService.ashx', page: 'https://sjc.com.vn/' },
  sjcXml: { name: 'SJC', url: 'https://sjc.com.vn/xml/tygiavang.xml', page: 'https://sjc.com.vn/' },
  // Vàng dự phòng (theo thứ tự): giá niêm yết của chính các hãng vàng lớn.
  pnj: { name: 'PNJ', url: 'https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00', page: 'https://www.pnj.com.vn/site/gia-vang', referer: 'https://www.pnj.com.vn/' },
  btmc: { name: 'Bảo Tín Minh Châu', url: 'http://api.btmc.vn/api/BTMCAPI/getpricebtmc?key=3kd8ub1llcg9t45hnoh8hmn7t5kc2v', page: 'https://btmc.vn/', referer: 'https://btmc.vn/' },
  doji: { name: 'DOJI', url: 'http://giavang.doji.vn/api/giavang/?api_key=258fbd2a72ce8481089d88c678e9fe4f', page: 'https://giavang.doji.vn/', referer: 'https://doji.vn/' },
  // VN-Index (theo thứ tự): SSI iBoard → VNDirect finfo → CafeF lịch sử giá.
  ssi: { name: 'SSI iBoard', url: 'https://iboard-query.ssi.com.vn/exchange-index/VNINDEX?hasHistory=false', page: 'https://iboard.ssi.com.vn/', referer: 'https://iboard.ssi.com.vn/' },
  vndirect: { name: 'VNDirect', url: 'https://api-finfo.vndirect.com.vn/v4/vnmarket_prices?sort=date&q=code:VNINDEX&size=2', page: 'https://dstock.vndirect.com.vn/', referer: 'https://dstock.vndirect.com.vn/' },
  cafef: { name: 'CafeF', url: 'https://cafef.vn/du-lieu/ajax/pagenew/datahistory/pricehistory.ashx?Symbol=VNINDEX&StartDate=&EndDate=&PageIndex=1&PageSize=2', page: 'https://cafef.vn/du-lieu/lich-su-giao-dich-vnindex-1.chn', referer: 'https://cafef.vn/' },
  vnindexPage: { name: 'HOSE', page: 'https://www.hsx.vn/' },
};
/** Khoảng hợp lý khi đọc nguồn (chặt hơn validator): ngoài khoảng coi như nguồn hỏng, sang nguồn sau. */
export const SANE = { gold: [50e6, 300e6], vnindex: [500, 3000] };
export const FEEDS = [
  { name: 'VnExpress', url: 'https://vnexpress.net/rss/kinh-doanh.rss' },
  { name: 'Tuổi Trẻ', url: 'https://tuoitre.vn/rss/kinh-doanh.rss' },
  { name: 'CafeF', url: 'https://cafef.vn/thi-truong-chung-khoan.rss' },
  { name: 'Vietstock', url: 'https://vietstock.vn/830/chung-khoan/co-phieu.rss' },
];

// ================================================================ tiện ích
const pad = (n) => String(n).padStart(2, '0');
/** Date → ISO theo giờ VN: 2026-12-26T07:30:00+07:00 */
export function isoVN(d) {
  const t = new Date(d.getTime() + 7 * 3600e3);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}T${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:${pad(t.getUTCSeconds())}+07:00`;
}
/** "84.500" | "84,500" | "84500000.0" → số; giá vàng dạng nghìn đồng được nhân 1000. */
export function parseVnNumber(s, { goldThousand = false } = {}) {
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  if (typeof s !== 'string') return null;
  const t = s.trim();
  if (!t || t === '-') return null;
  let v;
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) v = Number(t.replace(/[.,]/g, ''));                 // 84.500 / 25,480
  else if (/^\d{1,3}(,\d{3})+\.\d+$/.test(t)) v = Number(t.replace(/,/g, ''));             // 25,480.00
  else if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) v = Number(t.replace(/\./g, '').replace(',', '.')); // 25.480,00
  else if (/^\d+([.,]\d+)?$/.test(t)) v = Number(t.replace(',', '.'));
  else return null;
  if (!Number.isFinite(v)) return null;
  if (goldThousand && v > 0 && v < 1e6) v *= 1000;
  return v;
}
const attr = (tag, name) => { const m = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag); return m ? decodeEntities(m[1]) : null; };
export function decodeEntities(s) {
  return String(s).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}
const stripTags = (s) => decodeEntities(String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

// ================================================================ bộ đọc từng nguồn (thuần, test bằng fixture)
/** Vietcombank pXML → { buy, transfer, sell, asOf } của USD, hoặc null. */
export function parseVcbXml(xml) {
  const tag = /<Exrate\b[^>]*CurrencyCode\s*=\s*"USD"[^>]*>/i.exec(xml || '')?.[0];
  if (!tag) return null;
  const buy = parseVnNumber(attr(tag, 'Buy')), transfer = parseVnNumber(attr(tag, 'Transfer')), sell = parseVnNumber(attr(tag, 'Sell'));
  if (sell == null && transfer == null) return null;
  // <DateTime>12/26/2026 7:30:15 AM</DateTime> (giờ VN)
  let asOf = null;
  const dm = /<DateTime>\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?\s*<\/DateTime>/i.exec(xml);
  if (dm) {
    let [, mo, d, y, h, mi, se = '0', ap] = dm; h = +h;
    if (ap) { if (/pm/i.test(ap) && h < 12) h += 12; if (/am/i.test(ap) && h === 12) h = 0; }
    asOf = `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(se)}+07:00`;
  }
  return { buy, transfer, sell, asOf };
}

/** CoinGecko simple/price → { btc: {usd, vnd, changePct, asOf}, eth: {...} } */
export function parseCoinGecko(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  const one = (k) => {
    const x = o?.[k]; if (!x || typeof x.usd !== 'number') return null;
    return { usd: x.usd, vnd: typeof x.vnd === 'number' ? x.vnd : null, changePct: typeof x.usd_24h_change === 'number' ? Math.round(x.usd_24h_change * 100) / 100 : null,
      asOf: typeof x.last_updated_at === 'number' ? isoVN(new Date(x.last_updated_at * 1000)) : null };
  };
  return { btc: one('bitcoin'), eth: one('ethereum') };
}

const isSjcBar = (name) => /sjc/i.test(name) && /(1\s*l|1\s*lượng|10\s*l|1\s*kg|miếng)/i.test(name) && !/nhẫn|nữ trang|trang sức/i.test(name);
const isRing = (name) => /nhẫn/i.test(name) && /99[,.]?99|9999/.test(name);
const isHcm = (city) => !city || /hồ chí minh|hcm|tp\.?\s*hcm/i.test(city);

/** SJC PriceService.ashx (JSON) → { sjc: {buy, sell}, ring: {buy, sell}, asOf } */
export function parseSjcJson(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  const rows = Array.isArray(o?.data) ? o.data : [];
  if (!rows.length) return null;
  const pick = (fn) => {
    const r = rows.find((x) => fn(String(x.TypeName || '')) && isHcm(String(x.BranchName || ''))) || rows.find((x) => fn(String(x.TypeName || '')));
    return r ? { buy: parseVnNumber(r.BuyValue ?? r.Buy, { goldThousand: true }), sell: parseVnNumber(r.SellValue ?? r.Sell, { goldThousand: true }) } : null;
  };
  return { sjc: pick(isSjcBar), ring: pick(isRing), asOf: sjcTime(o.latestDate) };
}

/** SJC tygiavang.xml → cùng dạng như parseSjcJson */
export function parseSjcXml(xml) {
  if (!xml || !/<ratelist/i.test(xml)) return null;
  const updated = attr(/<ratelist\b[^>]*>/i.exec(xml)?.[0] || '', 'updated');
  const cities = [...xml.matchAll(/<city\b([^>]*)>([\s\S]*?)<\/city>/gi)].map((m) => ({ name: attr(m[1], 'name') || '', items: [...m[2].matchAll(/<item\b[^>]*\/?>/gi)].map((t) => t[0]) }));
  const city = cities.find((c) => isHcm(c.name) && c.name) || cities[0];
  if (!city) return null;
  const pick = (fn) => {
    const t = city.items.find((it) => fn(attr(it, 'type') || ''));
    return t ? { buy: parseVnNumber(attr(t, 'buy'), { goldThousand: true }), sell: parseVnNumber(attr(t, 'sell'), { goldThousand: true }) } : null;
  };
  return { sjc: pick(isSjcBar), ring: pick(isRing), asOf: sjcTime(updated) };
}
/** "07:30:12 AM 26/12/2026" | "07:30 26/12/2026" → ISO +07:00 */
export function sjcTime(s) {
  const m = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(s || '');
  if (!m) return null;
  let [, h, mi, se = '0', ap, d, mo, y] = m; h = +h;
  if (ap) { if (/pm/i.test(ap) && h < 12) h += 12; if (/am/i.test(ap) && h === 12) h = 0; }
  return `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(se)}+07:00`;
}

/** "26/12/2026 09:07:15" | "26/12/2026 08:47" | "08:35 26/12/2026" → ISO +07:00 (giờ VN). */
export function vnDateTime(s) {
  const t = String(s || '');
  const a = /(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t);
  if (a) { const [, d, mo, y, h, mi, se = '0'] = a; return `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(se)}+07:00`; }
  return sjcTime(t);
}

/**
 * Quy giá vàng về đồng/lượng theo độ lớn (các hãng ghi khác nhau: nghìn/chỉ, nghìn/lượng, đồng/chỉ, đồng/lượng).
 * Các khoảng không chồng nhau; ngoài cả 4 khoảng → null (không đoán).
 */
export function goldToLuong(v) {
  const n = typeof v === 'number' ? v : parseVnNumber(typeof v === 'string' ? v.replace(/\s/g, '') : v);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= 5e3 && n <= 3e4) return Math.round(n * 1e4);   // nghìn đồng/chỉ  (13.550)
  if (n >= 5e4 && n <= 3e5) return Math.round(n * 1e3);   // nghìn đồng/lượng (135.500)
  if (n >= 5e6 && n <= 3e7) return Math.round(n * 10);    // đồng/chỉ (13.550.000)
  if (n >= 5e7 && n <= 3e8) return Math.round(n);         // đồng/lượng
  return null;
}
const inRange = (v, [lo, hi]) => typeof v === 'number' && v >= lo && v <= hi;
/** Một dòng giá vàng hợp lệ: có ít nhất 1 giá trong khoảng 50–300 triệu/lượng, mua ≤ bán. Sai → null. */
export function saneGold(g) {
  if (!g) return null;
  const buy = inRange(g.buy, SANE.gold) ? g.buy : null, sell = inRange(g.sell, SANE.gold) ? g.sell : null;
  if (buy == null && sell == null) return null;
  if (buy != null && sell != null && buy > sell) return null;
  return { ...g, buy, sell };
}

/** PNJ edge-api get-gold-price → { sjc, ring, asOf }; giá gốc nghìn đồng/chỉ. */
export function parsePnjGold(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  const rows = Array.isArray(o?.data) ? o.data : [];
  if (!rows.length) return null;
  const row = (fn) => {
    const r = rows.find((x) => fn(String(x.masp || ''), String(x.tensp || '')));
    return r ? saneGold({ buy: goldToLuong(r.giamua), sell: goldToLuong(r.giaban), product: String(r.tensp || r.masp) }) : null;
  };
  const sjc = row((code, name) => code === 'SJC' || isSjcBar(name));
  const ring = row((code, name) => code === 'N24K' || (/nhẫn/i.test(name) && /99[.,]?9[.,]?9/.test(name)));
  return sjc || ring ? { sjc, ring, asOf: vnDateTime(o.updateDate), branch: o.chinhanh || null } : null;
}

/** Bảo Tín Minh Châu getpricebtmc → { sjc, ring, asOf }; mỗi dòng có khoá đánh số "@n_1", "@pb_1", "@ps_1", "@d_1"…; giá đồng/chỉ. */
export function parseBtmcGold(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  let rows = o?.DataList?.Data;
  if (rows && !Array.isArray(rows)) rows = [rows];
  if (!Array.isArray(rows) || !rows.length) return null;
  const flat = rows.map((r) => {
    const f = (p) => { const k = Object.keys(r || {}).find((x) => new RegExp(`^@${p}_\\d+$`).test(x)); return k ? r[k] : null; };
    return { name: String(f('n') || ''), purity: String(f('h') || ''), buy: goldToLuong(f('pb')), sell: goldToLuong(f('ps')), at: f('d') };
  });
  const row = (fn) => { const r = flat.find((x) => fn(x) && saneGold(x)); return r ? { ...saneGold({ buy: r.buy, sell: r.sell }), product: r.name, at: r.at } : null; };
  const sjc = row((x) => /sjc/i.test(x.name) && /miếng/i.test(x.name));
  const ring = row((x) => /nhẫn/i.test(x.name) && /99[.,]?9[.,]?9/.test(x.purity + x.name));
  if (!sjc && !ring) return null;
  const asOf = vnDateTime((sjc || ring).at);
  delete sjc?.at; delete ring?.at;
  return { sjc, ring, asOf };
}

/** DOJI XML (<DGPlist><DateTime/><Row Name Key Sell Buy/>) → { sjc, ring, asOf }; giá nghìn đồng/lượng (hoặc /chỉ, tự nhận theo độ lớn). */
export function parseDojiGoldXml(xml) {
  const block = /<DGPlist\b[^>]*>([\s\S]*?)<\/DGPlist>/i.exec(xml || '')?.[1];
  if (!block) return null;
  const rows = [...block.matchAll(/<Row\b[^>]*\/?>/gi)].map((m) => ({ name: attr(m[0], 'Name') || '', key: attr(m[0], 'Key') || '', buy: goldToLuong(attr(m[0], 'Buy')), sell: goldToLuong(attr(m[0], 'Sell')) }));
  const row = (fn) => { const r = rows.find((x) => fn(x) && saneGold(x)); return r ? { ...saneGold({ buy: r.buy, sell: r.sell }), product: r.name } : null; };
  // Ưu tiên dòng SJC thuần (không phải "AVPL / SJC"), bán lẻ.
  const sjc = row((x) => /^sjc\b/i.test(x.name.trim()) || /^sjc/i.test(x.key)) || row((x) => /sjc/i.test(x.name + x.key));
  const ring = row((x) => /nhẫn|nhan/i.test(x.name + x.key) && /9999/.test(x.name + x.key));
  if (!sjc && !ring) return null;
  return { sjc, ring, asOf: vnDateTime(stripTags(/<DateTime>([\s\S]*?)<\/DateTime>/i.exec(block)?.[1] || '')) };
}

const round2 = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
/** Kết quả chỉ số hợp lệ (500–3000 điểm) hoặc null. */
export function saneIndex(x) {
  if (!x || !inRange(x.value, SANE.vnindex)) return null;
  return { value: round2(x.value), change: round2(x.change), changePct: round2(x.changePct), asOf: x.asOf || null };
}
/** SSI iBoard exchange-index/VNINDEX → { value, change, changePct, asOf } */
export function parseSsiIndex(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  const d = o?.data;
  if (!d || typeof d.indexValue !== 'number') return null;
  const change = typeof d.change === 'number' ? d.change : (typeof d.prevIndexValue === 'number' ? d.indexValue - d.prevIndexValue : null);
  const changePct = typeof d.changePercent === 'number' ? d.changePercent : (typeof d.prevIndexValue === 'number' && d.prevIndexValue ? (change / d.prevIndexValue) * 100 : null);
  return saneIndex({ value: d.indexValue, change, changePct, asOf: typeof d.time === 'number' ? isoVN(new Date(d.time)) : null });
}
/** VNDirect finfo v4/vnmarket_prices → bản ghi ngày mới nhất. */
export function parseVndirectIndex(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  const rows = (Array.isArray(o?.data) ? o.data : []).filter((r) => r && r.code === 'VNINDEX' && typeof r.close === 'number' && /^\d{4}-\d{2}-\d{2}$/.test(r.date || ''));
  if (!rows.length) return null;
  rows.sort((a, b) => (a.date < b.date ? 1 : -1));
  const r = rows[0];
  const time = /^\d{2}:\d{2}(:\d{2})?$/.test(r.time || '') ? (r.time.length === 5 ? r.time + ':00' : r.time) : '15:00:00';
  return saneIndex({ value: r.close, change: r.change, changePct: r.pctChange, asOf: `${r.date}T${time}+07:00` });
}
/** CafeF lịch sử giá VNINDEX: "ThayDoi" của CafeF đôi khi sai (tham chiếu 0) → tự tính từ 2 phiên gần nhất. */
export function parseCafefIndex(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  const rows = (Array.isArray(o?.Data?.Data) ? o.Data.Data : []).map((r) => {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(r?.Ngay || ''));
    return m && typeof r.GiaDongCua === 'number' ? { date: `${m[3]}-${pad(m[2])}-${pad(m[1])}`, close: r.GiaDongCua } : null;
  }).filter(Boolean).sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!rows.length) return null;
  const [cur, prev] = rows;
  return saneIndex({ value: cur.close, change: prev ? cur.close - prev.close : null, changePct: prev && prev.close ? ((cur.close - prev.close) / prev.close) * 100 : null, asOf: cur.date });
}

/** RSS 2.0 → [{ title, link, publishedAt }] (chỉ tiêu đề, link, giờ — không lấy nội dung). */
export function parseRss(xml) {
  const out = [];
  for (const m of String(xml || '').matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const body = m[1];
    const title = stripTags(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(body)?.[1] || '');
    let link = stripTags(/<link\b[^>]*>([\s\S]*?)<\/link>/i.exec(body)?.[1] || '');
    if (!link) link = stripTags(/<guid\b[^>]*>([\s\S]*?)<\/guid>/i.exec(body)?.[1] || '');
    const pub = stripTags(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i.exec(body)?.[1] || '');
    const t = Date.parse(pub);
    if (!title || !/^https?:\/\//i.test(link)) continue;
    out.push({ title: title.slice(0, 140), link, publishedAt: Number.isFinite(t) ? isoVN(new Date(t)) : null });
  }
  return out;
}

/** Phân loại chủ đề bằng từ khoá (thứ tự ưu tiên từ trên xuống). */
export const TOPIC_RULES = [
  ['crypto', /bitcoin|\bbtc\b|ethereum|\beth\b|tiền số|tiền mã hoá|tiền mã hóa|tiền điện tử|crypto|\bcoin\b|tài sản số|tài sản mã hóa|blockchain/i],
  ['vang', /\bvàng\b|sjc|vàng nhẫn|kim loại quý/i],
  ['lai-suat', /lãi suất|tiết kiệm|huy động|cho vay|tín dụng/i],
  ['ty-gia', /tỷ giá|tỉ giá|\busd\b|đô la|đồng đô|ngoại tệ|ngoại hối|\bnhnn\b/i],
  ['chung-khoan', /chứng khoán|vn-?index|cổ phiếu|hose|hnx|upcom|niêm yết|khối ngoại|thanh khoản|trái phiếu|chứng chỉ quỹ|\betf\b/i],
  ['bat-dong-san', /bất động sản|nhà đất|căn hộ|chung cư|dự án nhà|giá nhà|đất nền/i],
];
export function classify(title) {
  for (const [k, re] of TOPIC_RULES) if (re.test(title)) return k;
  return 'kinh-te';
}

/** Chọn tối đa `max` tin mới nhất trong 48 giờ, mỗi nguồn ≤ perSource, bỏ trùng tiêu đề. */
export function pickNews(lists, { now = new Date(), max = 8, perSource = 3, hours = 48 } = {}) {
  const seen = new Set(), count = {}, all = [];
  for (const { source, items } of lists) for (const it of items) all.push({ ...it, source });
  all.sort((a, b) => (Date.parse(b.publishedAt || 0) || 0) - (Date.parse(a.publishedAt || 0) || 0));
  const out = [];
  for (const it of all) {
    const t = Date.parse(it.publishedAt || '');
    if (Number.isFinite(t) && (now - t) / 3600e3 > hours) continue;
    const key = it.title.toLowerCase().replace(/\W+/g, ' ').trim();
    if (seen.has(key) || (count[it.source.name] || 0) >= perSource) continue;
    seen.add(key); count[it.source.name] = (count[it.source.name] || 0) + 1;
    out.push({ title: it.title, summary: null, category: classify(it.title), source: { name: it.source.name, url: it.link }, publishedAt: it.publishedAt });
    if (out.length >= max) break;
  }
  return out;
}

/** Lỗi mạng → chữ ngắn dễ đọc trong bảng tóm tắt (kèm mã lỗi gốc như ECONNRESET, ENOTFOUND nếu có). */
export function errText(e) {
  if (e?.name === 'AbortError') return `quá ${TIMEOUT_MS / 1000}s`;
  const code = e?.cause?.code || e?.cause?.message;
  return `${String(e?.message || e)}${code ? ` (${code})` : ''}`.slice(0, 120);
}

// ================================================================ chuỗi nguồn dự phòng (fetcher tiêm vào được để test)
/**
 * Thử lần lượt các nguồn của một chỉ số; mỗi lần thử ghi 1 dòng vào report {metric, source, ok, detail}.
 * get(url, opts) → Promise<string>. Nguồn lỗi/không đọc được/ngoài khoảng → sang nguồn sau.
 */
async function tryChain(metric, steps, get, report, accept) {
  for (const s of steps) {
    try {
      const v = await s.run(get);
      const ok = accept(v);
      report.push({ metric, source: s.label, ok: !!ok, detail: ok ? s.describe?.(v) || 'đạt' : 'không đọc được dữ liệu hợp lệ' });
      if (ok) return v;
    } catch (e) {
      report.push({ metric, source: s.label, ok: false, detail: errText(e) });
    }
  }
  return null;
}
const hdr = (src, accept = 'application/json, text/plain, */*') => ({ headers: { Referer: src.referer || src.page, Accept: accept } });
const tagGold = (g, src) => {
  if (!g) return null;
  const one = (x) => { const s = saneGold(x); return s ? { ...s, source: { name: src.name, url: src.page }, asOf: g.asOf || null } : null; };
  const sjc = one(g.sjc), ring = one(g.ring);
  return sjc || ring ? { sjc, ring } : null;
};
const fmtM = (v) => (v == null ? '—' : `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tr`);
const descGold = (g) => [g.sjc && `miếng ${fmtM(g.sjc.sell)}`, g.ring && `nhẫn ${fmtM(g.ring.sell)}`].filter(Boolean).join(', ');

export const GOLD_STEPS = [
  { label: 'SJC (JSON GET)', run: async (get) => tagGold(parseSjcJson(await get(SOURCES.sjcJson.url, hdr({ referer: 'https://sjc.com.vn/' }))), SOURCES.sjcJson) },
  { label: 'SJC (JSON POST)', run: async (get) => tagGold(parseSjcJson(await get(SOURCES.sjcJson.url, { method: 'POST', body: 'method=GetCurrentGoldPricesByBranch&BranchId=1', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Referer: 'https://sjc.com.vn/' } })), SOURCES.sjcJson) },
  { label: 'SJC (XML)', run: async (get) => tagGold(parseSjcXml(await get(SOURCES.sjcXml.url, hdr({ referer: 'https://sjc.com.vn/' }, 'application/xml, text/xml, */*'))), SOURCES.sjcXml) },
  { label: 'PNJ (API)', run: async (get) => tagGold(parsePnjGold(await get(SOURCES.pnj.url, hdr(SOURCES.pnj))), SOURCES.pnj) },
  { label: 'Bảo Tín Minh Châu (API)', run: async (get) => tagGold(parseBtmcGold(await get(SOURCES.btmc.url, hdr(SOURCES.btmc))), SOURCES.btmc) },
  { label: 'DOJI (XML)', run: async (get) => tagGold(parseDojiGoldXml(await get(SOURCES.doji.url, hdr(SOURCES.doji, 'application/xml, text/xml, */*'))), SOURCES.doji) },
].map((s) => ({ ...s, describe: descGold }));

/**
 * Vàng miếng và vàng nhẫn lấy độc lập: mỗi loại lấy từ nguồn đầu tiên có giá hợp lệ của loại đó
 * (VD SJC hỏng → miếng và nhẫn cùng lấy ở PNJ; nếu PNJ thiếu nhẫn thì nhẫn lấy ở BTMC).
 * → { sjc: {buy, sell, product?, source, asOf} | null, ring: … | null }
 */
export async function fetchGold(get, report = []) {
  const out = { sjc: null, ring: null };
  for (const s of GOLD_STEPS) {
    if (out.sjc && out.ring) break;
    await tryChain('Vàng', [s], get, report, (g) => {
      if (!g) return false;
      if (!out.sjc && g.sjc) out.sjc = g.sjc;
      if (!out.ring && g.ring) out.ring = g.ring;
      return true;
    });
  }
  return out.sjc || out.ring ? out : null;
}

const tagIdx = (x, src) => (x ? { ...x, source: { name: src.name, url: src.page } } : null);
export const VNINDEX_STEPS = [
  { label: 'SSI iBoard', run: async (get) => tagIdx(parseSsiIndex(await get(SOURCES.ssi.url, hdr(SOURCES.ssi))), SOURCES.ssi) },
  { label: 'VNDirect finfo', run: async (get) => tagIdx(parseVndirectIndex(await get(SOURCES.vndirect.url, hdr(SOURCES.vndirect))), SOURCES.vndirect) },
  { label: 'CafeF', run: async (get) => tagIdx(parseCafefIndex(await get(SOURCES.cafef.url, hdr(SOURCES.cafef))), SOURCES.cafef) },
].map((s) => ({ ...s, describe: (x) => `${x.value} điểm (${x.change >= 0 ? '+' : ''}${x.change ?? '?'})` }));
export const fetchVnIndex = (get, report = []) => tryChain('VN-Index', VNINDEX_STEPS, get, report, (x) => !!x);

/** Bảng tóm tắt nguồn (Markdown) cho console và $GITHUB_STEP_SUMMARY. */
export function formatReport(report, { title = 'Nguồn số liệu thị trường' } = {}) {
  const cell = (s) => String(s ?? '').replace(/\|/g, '/').replace(/\n/g, ' ');
  const lines = [`### ${title}`, '', '| Chỉ số | Nguồn | Kết quả | Chi tiết |', '|---|---|---|---|'];
  for (const r of report) lines.push(`| ${cell(r.metric)} | ${cell(r.source)} | ${r.ok ? '✅ đạt' : '❌ lỗi'} | ${cell(r.detail)} |`);
  const metrics = [...new Set(report.map((r) => r.metric))];
  const failed = metrics.filter((m) => !report.some((r) => r.metric === m && r.ok));
  lines.push('', failed.length ? `**Chưa lấy được:** ${failed.join(', ')} (để trống + ghi chú, không bịa số).` : '**Mọi chỉ số đều lấy được từ ít nhất một nguồn.**');
  return lines.join('\n') + '\n';
}

// ================================================================ ghép thành file
const change = (cur, prev) => (typeof cur === 'number' && typeof prev === 'number' ? Math.round((cur - prev) * 100) / 100 : null);
const changePct = (cur, prev) => (typeof cur === 'number' && typeof prev === 'number' && prev ? Math.round(((cur - prev) / prev) * 10000) / 100 : null);
const missing = (id, name, unit, src, why) => ({ id, name, value: null, unit, change: null, changePct: null, asOf: null, source: { name: src.name, url: src.page }, note: why });

/**
 * buildDaily({ vcb, coin, gold, news, prev, weekly, now }) → object latest.json.
 * prev: bản ngày trước (để tính thay đổi cho USD, vàng). weekly: nội dung weekly.json (hoặc null).
 */
export function buildDaily({ vcb = null, coin = null, gold = null, vnindex = null, news = [], prev = null, weekly = null, now = new Date() } = {}) {
  const pv = (id, f = 'value') => prev?.indicators?.find((i) => i.id === id)?.[f];
  const ind = [];
  ind.push(ratesIndicator(weekly));
  ind.push(vnindex && typeof vnindex.value === 'number'
    ? { id: 'vnindex', name: 'VN-Index', value: vnindex.value, unit: 'điểm', change: vnindex.change ?? null, changePct: vnindex.changePct ?? null,
      asOf: vnindex.asOf || isoVN(now), source: vnindex.source || { name: SOURCES.vnindexPage.name, url: SOURCES.vnindexPage.page },
      note: `Điểm phiên gần nhất, thay đổi so với phiên trước. Số lấy qua ${vnindex.source?.name || 'nguồn công khai'}.` }
    : missing('vnindex', 'VN-Index', 'điểm', SOURCES.vnindexPage, 'Hôm nay chưa lấy được VN-Index từ SSI, VNDirect hay CafeF. Bấm nguồn để xem trên trang HOSE.'));
  // gold.sjc / gold.ring có thể mang source + asOf riêng (nguồn dự phòng); thiếu thì hiểu là SJC.
  const goldInd = (id, kind, g) => {
    if (!g || (g.sell == null && g.buy == null)) return missing(id, kind === 'sjc' ? 'Vàng miếng SJC' : 'Vàng nhẫn 99,99', 'VND/lượng', SOURCES.sjcJson, 'Hôm nay chưa lấy được giá vàng từ SJC, PNJ, Bảo Tín Minh Châu hay DOJI. Bấm nguồn để xem trực tiếp.');
    const src = g.source || { name: SOURCES.sjcJson.name, url: SOURCES.sjcJson.page };
    const atSjc = src.name === SOURCES.sjcJson.name;
    const name = kind === 'sjc' ? 'Vàng miếng SJC' : atSjc ? 'Vàng nhẫn SJC 99,99' : `Vàng nhẫn 99,99 (${src.name})`;
    const what = kind === 'sjc' ? (atSjc ? 'Giá tại SJC, TP.HCM.' : `Giá vàng miếng SJC tại ${src.name}.`) : (atSjc ? 'Giá tại SJC, TP.HCM.' : `Giá ${g.product || 'vàng nhẫn 99,99'} tại ${src.name}.`);
    return { id, name, value: g.sell ?? g.buy, unit: 'VND/lượng', buy: g.buy ?? null, sell: g.sell ?? null, change: change(g.sell ?? g.buy, pv(id)), changePct: changePct(g.sell ?? g.buy, pv(id)),
      asOf: g.asOf || gold.asOf || isoVN(now), source: { name: src.name, url: src.url }, note: `${what} Thay đổi so với bản ngày trước, theo giá bán ra.` };
  };
  ind.push(goldInd('vang-sjc', 'sjc', gold?.sjc));
  ind.push(goldInd('vang-nhan', 'ring', gold?.ring));
  ind.push(vcb && vcb.sell != null
    ? { id: 'usd-vnd', name: 'USD/VND (Vietcombank bán ra)', value: vcb.sell, unit: 'VND/USD', buy: vcb.buy, sell: vcb.sell, change: change(vcb.sell, pv('usd-vnd')), changePct: changePct(vcb.sell, pv('usd-vnd')),
      asOf: vcb.asOf || isoVN(now), source: { name: SOURCES.vcb.name, url: SOURCES.vcb.page }, note: 'Giá bán chuyển khoản/tiền mặt tại Vietcombank. Thay đổi so với bản ngày trước.' }
    : missing('usd-vnd', 'USD/VND (Vietcombank bán ra)', 'VND/USD', SOURCES.vcb, 'Hôm nay chưa lấy được tỷ giá từ Vietcombank. Bấm nguồn để xem trực tiếp.'));
  const coinInd = (id, name, c) => (c
    ? { id, name, value: c.usd, unit: 'USD', change: c.changePct != null ? Math.round((c.usd - c.usd / (1 + c.changePct / 100)) * 100) / 100 : null, changePct: c.changePct,
      asOf: c.asOf || isoVN(now), source: { name: SOURCES.coingecko.name, url: SOURCES.coingecko.page }, note: `Biến động 24 giờ.${c.vnd ? ` Khoảng ${Math.round(c.vnd / 1e6).toLocaleString('vi-VN')} triệu đồng.` : ''}` }
    : missing(id, name, 'USD', SOURCES.coingecko, 'Hôm nay chưa lấy được giá từ CoinGecko.'));
  ind.push(coinInd('btc', 'Bitcoin (BTC)', coin?.btc));
  ind.push(coinInd('eth', 'Ethereum (ETH)', coin?.eth));
  return {
    schemaVersion: 2,
    sample: false,
    generatedAt: isoVN(now),
    date: vnDate(now),
    indicators: ind,
    news,
    weekly: weeklyBlock(weekly),
    disclaimer: DISCLAIMER,
  };
}

/** Lãi suất 12 tháng lấy từ weekly.json (rates) vì không có nguồn API ổn định; tóm tắt tuần cập nhật mỗi thứ Hai. */
export function ratesIndicator(weekly) {
  const r = weekly?.rates;
  const banks = Array.isArray(r?.banks) ? r.banks.filter((b) => b && b.bank) : [];
  const vals = banks.map((b) => b.term12).filter((v) => typeof v === 'number');
  if (!vals.length) return { ...missing('lai-suat-12t', 'Lãi suất tiết kiệm 12 tháng', '%/năm', { name: 'Website các ngân hàng', page: 'https://www.vietcombank.com.vn/' }, 'Chưa có bảng lãi suất trong tóm tắt tuần.'), range: null, banks: [] };
  return {
    id: 'lai-suat-12t', name: 'Lãi suất tiết kiệm 12 tháng', value: null, unit: '%/năm', change: null, changePct: null,
    range: { min: Math.min(...vals), max: Math.max(...vals) }, banks,
    asOf: r.asOf || weekly.generatedAt?.slice(0, 10) || null,
    source: r.source && r.source.url ? r.source : { name: 'Website các ngân hàng', url: banks.find((b) => b.url)?.url || 'https://www.vietcombank.com.vn/' },
    note: r.note || 'Cập nhật hằng tuần trong bản tóm tắt thứ Hai. Gửi tại quầy, khách hàng cá nhân, lĩnh lãi cuối kỳ.',
  };
}

/** Phần do tóm tắt tuần viết (giữ nguyên, chỉ chọn trường biết). */
export function weeklyBlock(w) {
  if (!w || typeof w !== 'object' || !w.summary) return null;
  return {
    weekOf: w.weekOf ?? null, generatedAt: w.generatedAt ?? null, summary: w.summary,
    highlights: Array.isArray(w.highlights) ? w.highlights : [],
    outlook: Array.isArray(w.outlook) ? w.outlook : [],
    channels: Array.isArray(w.channels) ? w.channels : [],
  };
}

/** Có lấy được gì không (để quyết định có ghi đè hay không). */
export function hasAnyData(d) {
  const nums = d.indicators.filter((i) => i.id !== 'lai-suat-12t' && (i.value != null || i.sell != null)).length;
  return nums > 0 || d.news.length > 0;
}

/** Danh sách file ngày cần xoá (cũ hơn keep ngày so với today). */
export function filesToPrune(names, today, keep = KEEP_DAYS) {
  const t0 = Date.parse(today + 'T00:00:00Z');
  return names.filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n) && (t0 - Date.parse(n.slice(0, 10) + 'T00:00:00Z')) / 86400e3 >= keep);
}

// ================================================================ chạy thật
export async function get(url, { method = 'GET', body, headers = {}, timeout = TIMEOUT_MS } = {}) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url, { method, body, headers: { 'User-Agent': UA, Accept: '*/*', 'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8', ...headers }, signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally { clearTimeout(t); }
}
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const writeJson = (p, o) => writeFileSync(p, JSON.stringify(o, null, 2) + '\n');

async function main() {
  const args = process.argv.slice(2);
  const mergeOnly = args.includes('--merge-only'), dry = args.includes('--dry-run');
  if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true });
  const latestPath = join(DIR, 'latest.json');
  const weekly = readJson(join(DIR, 'weekly.json'));

  if (mergeOnly) {
    const cur = readJson(latestPath);
    if (!cur || cur.sample) { console.log('latest.json chưa có dữ liệu thật, bỏ qua bước ghép'); return 0; }
    cur.schemaVersion = 2;
    delete cur.summary; delete cur.outlook; delete cur.channels;
    cur.weekly = weeklyBlock(weekly);
    cur.indicators = cur.indicators.map((i) => (i.id === 'lai-suat-12t' ? ratesIndicator(weekly) : i));
    const v = validateMarket(cur);
    if (!v.ok) { console.log('✗ Ghép xong nhưng không hợp lệ:\n  ' + v.errors.join('\n  ')); return 1; }
    writeJson(latestPath, cur); writeJson(join(DIR, `${cur.date}.json`), cur);
    console.log('✓ Đã ghép weekly.json vào latest.json'); return 0;
  }

  const now = new Date();
  const report = [];
  const rec = (metric, source, v, detail) => { report.push({ metric, source, ok: !!v, detail: v ? detail(v) : 'không đọc được dữ liệu hợp lệ' }); return v || null; };
  const fail = (metric, source, e) => { report.push({ metric, source, ok: false, detail: errText(e) }); return null; };
  const vcb = await get(SOURCES.vcb.url, hdr(SOURCES.vcb, 'application/xml, text/xml, */*')).then((t) => rec('USD/VND', 'Vietcombank', parseVcbXml(t), (v) => `bán ${v.sell}`), (e) => fail('USD/VND', 'Vietcombank', e));
  const coin = await get(SOURCES.coingecko.url, hdr(SOURCES.coingecko)).then((t) => { const c = parseCoinGecko(t); return rec('BTC/ETH', 'CoinGecko', c.btc || c.eth ? c : null, (v) => `BTC $${v.btc?.usd ?? '?'}, ETH $${v.eth?.usd ?? '?'}`); }, (e) => fail('BTC/ETH', 'CoinGecko', e));
  const gold = await fetchGold(get, report);
  const vnindex = await fetchVnIndex(get, report);
  const lists = [];
  for (const f of FEEDS) {
    const items = await get(f.url, hdr({ page: f.url }, 'application/rss+xml, application/xml, text/xml, */*')).then((t) => { const r = parseRss(t); return rec('Tin RSS', f.name, r.length ? r : null, (v) => `${v.length} tin`); }, (e) => fail('Tin RSS', f.name, e));
    if (items) lists.push({ source: f, items });
  }
  report.push({ metric: 'Lãi suất 12 tháng', source: 'weekly.json (tóm tắt thứ Hai)', ok: !!weekly?.rates?.banks?.length, detail: weekly?.rates?.banks?.length ? `${weekly.rates.banks.length} ngân hàng, ngày ${weekly.rates.asOf || '?'}` : 'chưa có bảng lãi suất tuần' });
  const summary = formatReport(report);
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) { try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n'); } catch (e) { console.log('  ! Không ghi được GITHUB_STEP_SUMMARY:', e.message); } }

  const today = vnDate(now);
  const prevName = readdirSync(DIR).filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n) && n.slice(0, 10) < today).sort().pop();
  const prev = prevName ? readJson(join(DIR, prevName)) : null;
  const data = buildDaily({ vcb, coin, gold, vnindex, news: pickNews(lists, { now }), prev, weekly, now });

  if (!hasAnyData(data)) { console.log('✗ Không lấy được số liệu hay tin nào (mất mạng?). Giữ nguyên latest.json cũ.'); return 1; }
  const v = validateMarket(data, { strict: true, now });
  v.warnings.forEach((w) => console.log('  ! ' + w));
  if (!v.ok) { console.log('✗ Dữ liệu không hợp lệ, không ghi:\n  ' + v.errors.join('\n  ')); return 1; }
  if (dry) { console.log(JSON.stringify(data, null, 2)); return 0; }
  writeJson(latestPath, data);
  writeJson(join(DIR, `${today}.json`), data);
  for (const n of filesToPrune(readdirSync(DIR), today)) { unlinkSync(join(DIR, n)); console.log('  - xoá', n); }
  console.log(`✓ Đã ghi latest.json và ${today}.json (${data.indicators.filter((i) => i.value != null || i.range).length}/${INDICATOR_IDS.length} chỉ số, ${data.news.length} tin)`);
  return 0;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) main().then((c) => process.exit(c), (e) => { console.error(e); process.exit(1); });
