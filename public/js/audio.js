// 소리 담당
// - 한국어 소리: 파일(m4a/mp3)이 있으면 파일을 틀고, 없으면 브라우저 음성(임시)으로 읽습니다.
// - 효과음: 파일 없이 브라우저에서 바로 만듭니다.
// - onSound(fn): 소리 상태('playing' | 'ended' | 'blocked' | 'failed')를 화면에 알려 줍니다.

let koVoice = null;
const hasTTS = 'speechSynthesis' in window;

function pickVoice() {
  const voices = speechSynthesis.getVoices();
  koVoice =
    voices.find((v) => v.lang === 'ko-KR') ||
    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ko')) ||
    null;
}
if (hasTTS) {
  pickVoice();
  speechSynthesis.addEventListener('voiceschanged', pickVoice);
}

const listeners = new Set();
export function onSound(fn) {
  listeners.add(fn);
}
function emit(state, text) {
  for (const fn of listeners) fn(state, text);
}

let currentAudio = null;

export function stop() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (hasTTS) speechSynthesis.cancel();
  emit('ended');
}

function speakTTS(text) {
  if (!hasTTS) return emit('failed', text);
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ko-KR';
  if (koVoice) u.voice = koVoice;
  u.rate = 0.8; // 1학년이 알아듣기 쉽게 조금 천천히
  u.onstart = () => emit('playing', text);
  u.onend = () => emit('ended', text);
  u.onerror = () => emit('failed', text);
  // 일부 브라우저는 cancel 직후 바로 speak 하면 소리가 빠지므로 잠깐 기다립니다.
  setTimeout(() => speechSynthesis.speak(u), 60);
}

/** 한국어 문장을 들려줍니다. file 이 있으면 그 파일을, 없으면 브라우저 음성을 씁니다. */
export function say(text, file) {
  stop();
  if (!file) return speakTTS(text);

  const audio = new Audio(file);
  currentAudio = audio;
  const mine = () => currentAudio === audio;
  audio.addEventListener('playing', () => mine() && emit('playing', text));
  audio.addEventListener('ended', () => mine() && emit('ended', text));
  audio.addEventListener('error', () => mine() && emit('failed', text));
  audio.play().catch((err) => {
    if (!mine()) return;
    // 화면을 처음 열자마자 자동으로 트는 소리는 브라우저가 막을 수 있습니다. (버튼을 누르면 나옴)
    emit(err && err.name === 'NotAllowedError' ? 'blocked' : 'failed', text);
  });
}

// ---------- 효과음 ----------
let ctx = null;
function tone(freq, start, dur, type = 'sine', vol = 0.18) {
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** 맞혔을 때: 밝게 올라가는 소리 */
export function cheer() {
  try {
    tone(523, 0, 0.18);
    tone(659, 0.12, 0.18);
    tone(784, 0.24, 0.3);
  } catch {}
}

/** 틀렸을 때: 부담 없는 부드러운 소리 */
export function oops() {
  try {
    tone(392, 0, 0.18, 'triangle', 0.12);
    tone(349, 0.16, 0.25, 'triangle', 0.12);
  } catch {}
}
