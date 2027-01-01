// Test tĩnh bản 2.14 (Trang chủ tối giản, trang Tháng này, Lịch sử một hàng lọc). Chạy: node tests/home-minimal.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
let ok = 0, fail = 0;
const check = (name, f) => { try { f(); ok++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + e.message); } };

const sw = read('sw.js'), app = read('js/app.js'), home = read('js/views/home.js'), month = read('js/views/month.js');
const hist = read('js/views/history.js'), rep = read('js/views/reports.js'), idx = read('index.html');
check('SW: VERSION kipi-v2.14.0', () => assert.match(sw, /const VERSION = 'kipi-v2\.14\.0'/));
check('SW: SHELL có mọi file js/views và css', () => {
  for (const f of readdirSync(new URL('js/views/', root))) assert.ok(sw.includes(`'./js/views/${f}'`), f);
  for (const f of readdirSync(new URL('css/', root))) assert.ok(sw.includes(`'./css/${f}'`), f);
});
check('index.html nạp css/history.css', () => assert.ok(idx.includes('./css/history.css')));
check('Router có #/month, tab Trang chủ sáng khi ở Tháng này', () => { assert.match(app, /month: \(\) => import\('\.\/views\/month\.js'\)/); assert.match(app, /TAB_OF = \{ month: 'home' \}/); });
check('month.js dùng renderMonth của home.js', () => assert.match(month, /export \{ renderMonth as render \} from '\.\/home\.js'/));
check('Trang chủ: không còn dải thị trường, 3 ô, Theo khoản rút gọn', () => {
  assert.ok(!/marketTeaser/.test(home)); assert.ok(!/tilesHTML/.test(home));
  const homeBody = home.slice(home.indexOf('function homeHTML()'), home.indexOf('function monthHTML()'));
  for (const bad of ['heroHTML', 'catsHTML', 'timelineHTML', 'saveHTML', 'rowHTML']) assert.ok(!homeBody.includes(bad), bad);
  for (const need of ['sumCardHTML', 'bigCaptureHTML', 'urgentHTML', 'data-notes']) assert.ok(homeBody.includes(need), need);
});
check('Tháng này: đủ khối đã rời Trang chủ', () => {
  const body = home.slice(home.indexOf('function monthHTML()'), home.indexOf('root.innerHTML = pieces'));
  for (const need of ['heroHTML', 'catsHTML(h, { all: true })', 'Cần xác nhận', 'timelineHTML', 'saveHTML', 'Gần đây']) assert.ok(body.includes(need), need);
  assert.ok(home.includes('Chuyển tiền giữa khoản'));
});
check('Lịch sử: một hàng tháng + Lọc, không còn chip cuộn ngang', () => {
  assert.ok(!/hi-months|chips--scroll hi-filters/.test(hist));
  for (const need of ['data-mstep', 'data-monpick', 'data-filterbtn', 'data-fcount', 'hi-stick']) assert.ok(hist.includes(need), need);
});
check('Báo cáo: lối vào Tháng này và Thị trường', () => { assert.ok(rep.includes("'#/month'")); assert.ok(rep.includes("'#/market'")); });
console.log(`home-minimal: ${ok} đạt, ${fail} lỗi`);
if (fail) process.exit(1);
