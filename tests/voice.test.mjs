// Test giọng nói (bản 2.11.0): dựng chữ theo chỉ số, khử lặp, phiên mới không bị phiên cũ nuốt. Chạy: node tests/voice.test.mjs
import assert from 'node:assert/strict';

let pass = 0, fail = 0;
async function check(name, fn) {
  try { await fn(); pass++; console.log(`  ✓ ${name}`); } catch (e) { fail++; console.log(`✗ ${name}\n   ${String(e.stack || e.message).split('\n').slice(0, 5).join('\n   ')}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- giả lập Safari: onend tới muộn, start() khi phiên khác còn giữ mic thì ném InvalidStateError
let micBusy = 0;
const made = [];
class FakeRec {
  constructor() { this.started = false; made.push(this); }
  start() {
    if (micBusy > 0 && FakeRec.strict) { const e = new Error('already started'); e.name = 'InvalidStateError'; throw e; }
    micBusy++; this.started = true;
    if (FakeRec.silentOnce) { FakeRec.silentOnce = false; return; } // iOS nuốt lần mở: không lỗi, không onstart
    setTimeout(() => this.onstart?.(), 5);
  }
  stop() { setTimeout(() => this._end(), 40); }
  abort() { setTimeout(() => { this.onerror?.({ error: 'aborted' }); this._end(); }, 60); }
  _end() { if (!this.started) return; this.started = false; micBusy--; this.onend?.(); }
  emit(list) { this.onresult?.({ results: list.map(([t, f]) => ({ 0: { transcript: t }, isFinal: !!f, length: 1 })) }); }
}
FakeRec.strict = true;
globalThis.window = { webkitSpeechRecognition: FakeRec };

const V = await import('../js/voice.js');
const R = (list) => list.map(([t, f]) => ({ 0: { transcript: t }, isFinal: !!f, length: 1 }));

console.log('Dựng chữ và khử lặp');
await check('lặp nguyên câu: "Liên mua thuốc 260.000 Liên mua thuốc 260.000" → giữ một lần', () => {
  assert.equal(V.dedupeRepeats('Liên mua thuốc 260.000 Liên mua thuốc 260.000'), 'Liên mua thuốc 260.000');
});
await check('dính chữ: "Liên mua thuốc 260.000Liên mua thuốc 260.000" → "Liên mua thuốc 260.000"', () => {
  assert.equal(V.dedupeRepeats(V.tidy('Liên mua thuốc 260.000Liên mua thuốc 260.000')), 'Liên mua thuốc 260.000');
});
await check('"A B A B" → "A B"; "x A B A B" → "x A B"; không đụng "260k", "3tr6"', () => {
  assert.equal(V.dedupeRepeats('ăn phở ăn phở'), 'ăn phở');
  assert.equal(V.dedupeRepeats('sáng nay ăn phở 50k ăn phở 50k'), 'sáng nay ăn phở 50k');
  assert.equal(V.tidy('ăn phở 260k'), 'ăn phở 260k');
  assert.equal(V.tidy('đóng học 3tr6'), 'đóng học 3tr6');
});
await check('không bỏ lặp 1 từ có chủ ý ("từ từ"), không bỏ câu khác nhau', () => {
  assert.equal(V.dedupeRepeats('đi từ từ thôi'), 'đi từ từ thôi');
  assert.equal(V.dedupeRepeats('mua rau 20k mua thịt 100k'), 'mua rau 20k mua thịt 100k');
});
await check('iOS trả kết quả cộng dồn thành nhiều mục: ["Liên mua thuốc", "Liên mua thuốc 260.000"] → một câu', () => {
  const r = V.buildTranscript(R([['Liên mua thuốc', true], ['Liên mua thuốc 260.000', true]]));
  assert.equal(r.final, 'Liên mua thuốc 260.000'); assert.equal(r.text, 'Liên mua thuốc 260.000');
});
await check('iOS trả cùng kết quả final 2 lần → một lần', () => {
  const r = V.buildTranscript(R([['Liên mua thuốc 260.000', true], ['Liên mua thuốc 260.000', true]]));
  assert.equal(r.text, 'Liên mua thuốc 260.000');
});
await check('Chrome: các đoạn nối tiếp ["Liên mua thuốc", " 260.000"] → nối có khoảng trắng', () => {
  assert.equal(V.buildTranscript(R([['Liên mua thuốc', true], [' 260.000', true]])).text, 'Liên mua thuốc 260.000');
  assert.equal(V.buildTranscript(R([['Liên mua thuốc', true], ['260.000', false]])).text, 'Liên mua thuốc 260.000');
});
await check('đoạn tạm trùng đầu với đoạn chốt: final "mua thuốc", interim "mua thuốc 260" → "mua thuốc 260"', () => {
  assert.equal(V.buildTranscript(R([['mua thuốc', true], ['mua thuốc 260', false]])).text, 'mua thuốc 260');
});
await check('đuôi trùng đầu: "Liên mua thuốc" + "mua thuốc 260.000" → "Liên mua thuốc 260.000"', () => {
  assert.equal(V.mergeSegment('Liên mua thuốc', 'mua thuốc 260.000'), 'Liên mua thuốc 260.000');
});

console.log('Phiên nghe trên Safari');
await check('bấm nghe lại ngay khi phiên trước chưa trả mic: phiên mới vẫn mở được, không lỗi start-failed', async () => {
  const errs = []; const states = [];
  const ends1 = [];
  const a = V.listen({ onEnd: (t) => ends1.push(t), onError: (c) => errs.push(c) });
  await sleep(20);
  made.at(-1).emit([['Liên mua thuốc 260.000', true]]);
  a.stop();                       // onend sẽ tới sau 40ms
  const ends2 = [];
  V.listen({ onState: (s) => states.push(s), onEnd: (t) => ends2.push(t), onError: (c) => errs.push(c) });
  await sleep(700);
  assert.deepEqual(errs, []);
  assert.deepEqual(ends1, ['Liên mua thuốc 260.000']);
  assert.ok(states.includes('preparing') && states.includes('listening'), states.join(','));
  assert.equal(made.at(-1).started, true, 'phiên mới đang nghe');
  V.abortAll(); await sleep(120);
});
await check('kết quả của phiên cũ tới muộn không lọt vào phiên mới', async () => {
  const parts = [];
  V.listen({});
  await sleep(20);
  const old = made.at(-1);
  V.listen({ onPartial: (t) => parts.push(t) });
  await sleep(600);
  old.emit([['khoản cũ 100k', true]]);
  made.at(-1).emit([['ăn phở 50k', true]]);
  assert.deepEqual(parts, ['ăn phở 50k']);
  V.abortAll(); await sleep(120);
});
await check('start() ném InvalidStateError → abort rồi thử lại sau 250ms và nghe được', async () => {
  micBusy = 1;                    // mic bị giữ bởi thứ khác
  setTimeout(() => { micBusy = 0; }, 150);
  const errs = []; const states = [];
  V.listen({ onState: (s) => states.push(s), onError: (c) => errs.push(c) });
  await sleep(400);
  assert.deepEqual(errs, []); assert.ok(states.includes('listening'));
  V.abortAll(); await sleep(120); micBusy = 0;
});
await check('onEnd gọi đúng 1 lần dù trình duyệt không gọi onend; chữ trả về đã khử lặp', async () => {
  const ends = [];
  const h = V.listen({ onEnd: (t) => ends.push(t) });
  await sleep(20);
  const r = made.at(-1); r.stop = () => {}; // không bao giờ gọi onend
  r.emit([['Liên mua thuốc 260.000Liên mua thuốc 260.000', true]]);
  h.stop();
  await sleep(1400);
  assert.deepEqual(ends, ['Liên mua thuốc 260.000']);
  V.abortAll(); await sleep(120);
});

console.log('2.13.0: nói liên tiếp, độ trễ, im lặng giữa các khoản');
await check('không có phiên cũ: start() gọi ngay trong lượt chạm (0ms chờ)', async () => {
  const n = made.length;
  V.listen({});
  assert.equal(made.length, n + 1, 'tạo instance đồng bộ');
  assert.equal(made.at(-1).started, true, 'start() đã gọi đồng bộ');
  assert.equal(V.lastTimings().wait, 0); assert.ok(V.lastTimings().start <= 2, JSON.stringify(V.lastTimings()));
  await sleep(20); assert.ok(V.lastTimings().open != null);
  V.abortAll(); await sleep(400);
});
await check('Safari không gọi onend sau stop(): ≤ 0,75 giây đã chốt chữ, ≤ 1,1 giây đã trả mic → lần bấm sau mở ngay', async () => {
  const ends = [];
  const h = V.listen({ onEnd: (t) => ends.push(t) });
  await sleep(20);
  const r = made.at(-1); r.stop = () => {};
  r.emit([['ăn tối 380 nghìn', true]]);
  h.stop();
  await sleep(750);
  assert.deepEqual(ends, ['ăn tối 380 nghìn']);
  await sleep(350);
  assert.equal(V.isBusy(), false, 'đã trả mic');
  const n = made.length;
  V.listen({});
  assert.equal(made.length, n + 1); assert.equal(V.lastTimings().wait, 0);
  V.abortAll(); await sleep(400);
});
await check('SILENCE_MS = 2,8 giây; im lặng ngắn giữa các khoản không chốt sớm', async () => {
  assert.equal(V.SILENCE_MS, 2800);
  const ends = [];
  V.listen({ onEnd: (t) => ends.push(t), silenceMs: 400 });
  await sleep(20);
  const r = made.at(-1);
  r.emit([['ăn tối 380 nghìn', true]]);
  await sleep(250);                       // nghỉ 0,25 giây rồi nói tiếp
  r.emit([['ăn tối 380 nghìn', true], ['mua quà 310 nghìn', true]]);
  await sleep(250);
  assert.deepEqual(ends, [], 'chưa chốt khi còn nói');
  await sleep(450);
  assert.deepEqual(ends, ['ăn tối 380 nghìn mua quà 310 nghìn']);
  V.abortAll(); await sleep(400);
});
await check('Safari tự dừng phiên giữa chừng khi còn đang nói → tự mở tiếp, nối chữ (không phải bấm lại)', async () => {
  const ends = [], parts = [];
  V.listen({ onEnd: (t) => ends.push(t), onPartial: (t) => parts.push(t) });
  await sleep(20);
  const r1 = made.at(-1);
  r1.emit([['ăn tối 380 nghìn', true]]);
  r1._end();                              // trình duyệt tự kết thúc
  await sleep(30);
  const r2 = made.at(-1);
  assert.notEqual(r1, r2, 'đã mở phiên mới'); assert.equal(r2.started, true);
  r2.emit([['mua quà 310 nghìn', true]]);
  assert.equal(parts.at(-1), 'ăn tối 380 nghìn mua quà 310 nghìn');
  assert.deepEqual(ends, []);
  V.abortAll(); await sleep(400);
});
await check('nút "Xong" (stop) chốt ngay cả chữ của phiên tự mở tiếp', async () => {
  const ends = [];
  const h = V.listen({ onEnd: (t) => ends.push(t) });
  await sleep(20);
  made.at(-1).emit([['ăn tối 380 nghìn', true]]);
  made.at(-1)._end();
  await sleep(30);
  made.at(-1).emit([['nạp shopeepay 272 nghìn', true]]);
  h.stop();
  await sleep(120);
  assert.deepEqual(ends, ['ăn tối 380 nghìn nạp shopeepay 272 nghìn']);
  await sleep(400);
});
await check('iOS nuốt lần mở (không lỗi, không onstart) → sau 1,6 giây tự mở lại và nghe được', async () => {
  const states = [];
  FakeRec.silentOnce = true;
  V.listen({ onState: (s) => states.push(s) });
  await sleep(1000);
  assert.ok(!states.includes('listening'));
  await sleep(1000);
  assert.ok(states.includes('listening'), states.join(','));
  V.abortAll(); await sleep(400);
});

console.log('Ghi chú không chứa số tiền');
await check('parser: "Liên mua thuốc 260.000" → note "Liên mua thuốc", 260.000đ', async () => {
  const { parseEntry, fixVoiceNumbers } = await import('../js/parser.js');
  const text = fixVoiceNumbers(V.dedupeRepeats(V.tidy('Liên mua thuốc 260.000Liên mua thuốc 260.000'))).text;
  const r = parseEntry(text, { now: new Date(2026, 11, 28, 10) });
  assert.equal(r.note, 'Liên mua thuốc'); assert.equal(r.amount, 260000);
});

console.log(`\n${pass} đạt, ${fail} lỗi`);
if (fail) process.exit(1);
