// Ghi âm → chữ bằng Web Speech API (tiếng Việt). Không gửi dữ liệu đi đâu ngoài dịch vụ nhận dạng của trình duyệt.
// Lưu ý: Safari iOS có webkitSpeechRecognition nhưng đôi khi không ổn định — luôn có đường lui sang ô gõ.
//
// Bản 2.11.0 (chị Li báo: "ghi được thì đúng số, nhưng phải nghỉ một lúc mới nghe tiếp"; ghi chú lặp "…260.000Liê…"):
//  - Mỗi lần nghe một instance mới; phiên cũ chưa tắt hẳn thì abort() và chờ nó trả micro (tối đa 450ms) rồi mới start().
//  - Sự kiện của phiên cũ bị bỏ qua (token phiên), onend tới muộn không đè lên phiên mới.
//  - start() ném InvalidStateError → abort rồi thử lại sau 250ms (tối đa 2 lần).
//  - Chữ dựng lại từ TOÀN BỘ event.results theo chỉ số, gộp đoạn cộng dồn (iOS hay trả "A" rồi "A B" thành 2 kết quả),
//    bỏ đoạn trùng ở đuôi ("A B A B" → "A B") và tách "260.000Liên" thành "260.000 Liên".

const SILENCE_MS = 1800;     // im lặng bao lâu thì tự dừng (sau khi đã nghe được chữ)
const NO_SPEECH_MS = 7000;   // mở mic mà không nói gì thì dừng
const RELEASE_WAIT_MS = 450; // chờ phiên cũ trả micro
const RETRY_MS = 250;        // start() lỗi trạng thái thì thử lại sau
const END_FALLBACK_MS = 1200;// trình duyệt không gọi onend thì tự chốt

// ---------------------------------------------------------------- hàm thuần (test bằng node: tests/voice.test.mjs)

const foldWord = (w) => String(w || '').toLowerCase().normalize('NFC').replace(/[.,;:!?…"“”'()]+/g, '');

/** Chuẩn hoá khoảng trắng và tách số dính chữ hoa: "260.000Liên" → "260.000 Liên" (giữ "260k", "3tr"). */
export function tidy(text) {
  return String(text || '')
    .replace(/(\d)(\p{Lu})/gu, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

const words = (t) => tidy(t).split(' ').filter(Boolean);
const sameWords = (a, b) => a.length === b.length && a.every((w, i) => foldWord(w) === foldWord(b[i]));

/**
 * Gộp đoạn mới `next` vào chữ đã có `acc`:
 *  - next bắt đầu bằng acc (kết quả cộng dồn) → lấy next;
 *  - acc đã chứa next ở đuôi (kết quả lặp) → giữ acc;
 *  - đuôi acc trùng đầu next → chỉ nối phần mới; còn lại nối thêm.
 */
export function mergeSegment(acc, next) {
  const A = words(acc), N = words(next);
  if (!N.length) return A.join(' ');
  if (!A.length) return N.join(' ');
  if (N.length >= A.length && sameWords(N.slice(0, A.length), A)) return N.join(' ');
  if (A.length >= N.length && sameWords(A.slice(A.length - N.length), N)) return A.join(' ');
  for (let k = Math.min(A.length, N.length) - 1; k >= 2; k--) {
    if (sameWords(A.slice(A.length - k), N.slice(0, k))) return [...A, ...N.slice(k)].join(' ');
  }
  return [...A, ...N].join(' ');
}

/**
 * Bỏ đoạn lặp liền nhau ở đuôi (và lặp cả câu): "A B A B" → "A B", "Liên mua thuốc 260.000 Liên mua thuốc 260.000" → giữ một lần.
 * Chỉ xét đoạn từ 2 từ trở lên để không nuốt cách nói lặp có chủ ý ("từ từ", "một trăm một trăm" vẫn là 2 từ nên chỉ bỏ khi lặp đúng nguyên đoạn).
 */
export function dedupeRepeats(text) {
  let W = words(text);
  let changed = true;
  while (changed && W.length >= 4) {
    changed = false;
    for (let L = Math.floor(W.length / 2); L >= 2; L--) {
      const a = W.slice(W.length - 2 * L, W.length - L), b = W.slice(W.length - L);
      if (sameWords(a, b)) { W = W.slice(0, W.length - L); changed = true; break; }
    }
  }
  return W.join(' ');
}

/**
 * Dựng chữ từ danh sách kết quả (event.results) theo chỉ số, KHÔNG nối dồn qua các lần onresult.
 * results: mảng/array-like, mỗi phần tử có isFinal và [0].transcript.
 * → { final, interim, text }  (text = final + interim đã gộp, khử lặp)
 */
export function buildTranscript(results) {
  let fin = '', tmp = '';
  const n = results?.length || 0;
  for (let i = 0; i < n; i++) {
    const r = results[i];
    const t = tidy(r?.[0]?.transcript || '');
    if (!t) continue;
    if (r.isFinal) fin = mergeSegment(fin, t); else tmp = mergeSegment(tmp, t);
  }
  fin = dedupeRepeats(fin);
  tmp = dedupeRepeats(tmp);
  const text = dedupeRepeats(mergeSegment(fin, tmp));
  return { final: fin, interim: tmp, text };
}

// ---------------------------------------------------------------- trình duyệt

function Ctor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isSupported() { return !!Ctor(); }

/** Diễn giải mã lỗi của Web Speech API thành câu tiếng Việt thân thiện. */
export function errorMessage(code) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Kipi chưa được dùng micro. Bạn cho phép micro trong cài đặt trình duyệt nhé.';
    case 'no-speech': return 'Mình chưa nghe thấy gì. Bạn thử nói lại gần máy hơn nhé.';
    case 'audio-capture': return 'Không tìm thấy micro trên máy này.';
    case 'network': return 'Nhận giọng nói cần mạng mà mạng đang chập chờn. Bạn gõ giúp mình nhé.';
    case 'language-not-supported': return 'Máy này chưa nghe được tiếng Việt. Bạn gõ giúp mình nhé.';
    case 'unsupported': return 'Trình duyệt này chưa hỗ trợ nghe trực tiếp. Bạn gõ hoặc bấm 🎤 trên bàn phím nhé.';
    default: return 'Mình chưa nghe được. Bạn thử lại hoặc gõ giúp mình nhé.';
  }
}

// Phiên đang giữ micro (kể cả khi đã báo kết thúc cho màn hình nhưng trình duyệt chưa gọi onend).
let current = null;   // { token, rec, alive, released: Promise, kill() }
let seq = 0;

/** Huỷ phiên đang chạy (nếu có). Dùng khi đóng màn ghi. */
export function abortAll() { try { current?.kill(); } catch { /* bỏ qua */ } }

/**
 * Bắt đầu nghe. Trả về { stop(), abort() }.
 * onState(state)   — 'preparing' (đang chuẩn bị mic) | 'listening' (mic đã mở)
 * onPartial(text)  — chữ hiện tại (đã chốt + đang nói), đã khử lặp
 * onFinal(text)    — toàn bộ chữ đã chốt tới thời điểm hiện tại
 * onError(code, message)
 * onEnd(finalText) — luôn được gọi đúng 1 lần khi kết thúc (kể cả khi lỗi)
 */
export function listen({ onState, onPartial, onFinal, onError, onEnd, lang = 'vi-VN' } = {}) {
  const C = Ctor();
  const token = ++seq;
  let ended = false;
  let timer = null;
  let stopping = false;
  let heard = { final: '', interim: '', text: '' };
  const mine = () => current?.token === token;
  const finish = (text) => {
    if (ended) return; ended = true; clearTimeout(timer);
    onEnd?.(dedupeRepeats(text || ''));
  };

  if (!C) {
    queueMicrotask(() => { onError?.('unsupported', errorMessage('unsupported')); finish(''); });
    return { stop() {}, abort() {} };
  }

  const prev = current;
  let rec = null;
  let resolveReleased;
  const session = {
    token, rec: null, alive: false,
    released: new Promise((r) => { resolveReleased = r; }),
    kill() { const wasStopping = stopping; stopping = true; if (session.alive) { tryAbort(); setTimeout(markReleased, 600); } finish(wasStopping ? heard.text : ''); },
  };
  current = session;
  const markReleased = () => { session.alive = false; resolveReleased?.(); };
  const tryAbort = () => { try { rec?.abort(); } catch { /* bỏ qua */ } };
  const arm = (ms) => { clearTimeout(timer); timer = setTimeout(() => stop(), ms); };

  function wire(r) {
    r.lang = lang;
    r.interimResults = true;
    r.continuous = true;
    r.maxAlternatives = 1;
    r.onstart = () => { if (rec !== r) return; if (!ended) { onState?.('listening'); arm(NO_SPEECH_MS); } };
    r.onresult = (e) => {
      if (rec !== r || ended || !mine()) return;
      const prevFinal = heard.final;
      heard = buildTranscript(e.results);
      if (heard.final !== prevFinal) onFinal?.(heard.final);
      onPartial?.(heard.text);
      arm(SILENCE_MS);
    };
    r.onerror = (e) => {
      if (rec !== r || ended) return;
      const code = e?.error || 'unknown';
      if (code === 'aborted') return; // do mình huỷ (phiên mới, đóng màn) — onend theo sau sẽ chốt
      // 'no-speech' khi đã có chữ thì coi như kết thúc bình thường
      if (code === 'no-speech' && heard.text) return;
      if (!mine()) return;
      onError?.(code, errorMessage(code));
    };
    r.onend = () => {
      if (rec !== r) return;
      markReleased();
      if (mine()) finish(heard.text);
    };
  }

  let tries = 0;
  function begin() {
    if (ended || stopping || !mine()) { markReleased(); return; }
    rec = new C();
    session.rec = rec;
    wire(rec);
    try {
      rec.start();
      session.alive = true;
    } catch (err) {
      const invalid = err?.name === 'InvalidStateError' || /state|already/i.test(String(err?.message || ''));
      rec.onstart = rec.onresult = rec.onerror = rec.onend = null; // instance hỏng: không nhận sự kiện nữa
      tryAbort();
      if (invalid && tries < 2) { tries++; setTimeout(begin, RETRY_MS); return; }
      markReleased();
      queueMicrotask(() => { if (!mine()) return; onError?.('start-failed', errorMessage('start-failed')); finish(''); });
    }
  }

  onState?.('preparing');
  if (prev && prev.alive) {
    // Phiên trước chưa trả micro: tắt hẳn rồi mới mở phiên mới (iOS nuốt lần bấm nếu mở chồng).
    try { prev.kill(); } catch { /* bỏ qua */ }
    Promise.race([prev.released, new Promise((r) => setTimeout(r, RELEASE_WAIT_MS))]).then(begin);
  } else {
    begin(); // gọi ngay trong lượt chạm để giữ quyền dùng micro của thao tác người dùng
  }

  function stop() {
    if (ended || stopping) return;
    stopping = true;
    clearTimeout(timer);
    try { rec?.stop(); } catch { finish(heard.text); }
    // Một số trình duyệt (Safari iOS) gọi onend rất muộn hoặc không gọi — chốt chữ rồi abort để trả micro.
    setTimeout(() => {
      if (!ended) finish(heard.text);
      if (session.alive) { tryAbort(); setTimeout(markReleased, 300); }
    }, END_FALLBACK_MS);
  }

  return {
    stop,
    abort() { stopping = true; tryAbort(); finish(''); setTimeout(markReleased, 300); },
  };
}

export default { isSupported, listen, errorMessage, abortAll, buildTranscript, dedupeRepeats, mergeSegment, tidy };
