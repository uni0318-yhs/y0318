// 교사 전용: 가정통신문 번역 (PRD-2.md)
// - 선생님의 Anthropic API 키는 이 기기의 브라우저(localStorage)에만 저장합니다.
// - 통신문 PDF와 번역 결과는 저장하지 않습니다. (화면을 닫으면 사라짐)
// - 번역은 Claude(claude-opus-5-5)가 하고, 결과는 원문과 짝지은 JSON으로 받아 인쇄용 화면을 만듭니다.

import { h } from './app.js';
import { noticeLink, NOTICE_UI } from './notice-link.js';

const QR_URL = 'https://esm.sh/qrcode@1.5.4';
const QR_MAX = 1800; // 이보다 긴 링크는 QR 점이 너무 촘촘해져서 휴대폰이 못 읽어요

const SDK_URL = 'https://esm.sh/@anthropic-ai/sdk@1.22.0';
const MODEL = 'claude-opus-5-5';
const KEY_STORE = 'teacher.anthropicKey';
const MAX_PDF_MB = 30;
// 화면에 보여 주는 대략의 비용 계산용 (Claude Opus 5.5: 입력 4달러, 출력 20달러 / 100만 토큰)
const PRICE = { input: 4 / 1e6, output: 20 / 1e6 };
const WON_PER_DOLLAR = 1400;
const DISCLAIMER_KO = '이 번역은 AI가 만든 것으로 틀린 부분이 있을 수 있습니다. 궁금한 점은 담임 선생님께 문의해 주세요.';

// ---------- Claude에게 주는 안내 ----------
const SYSTEM = `You translate Korean elementary-school notices (가정통신문) for parents who are not fluent in Korean. Many of these parents are new to Korea and to Korean schools, so write the translation in clear, warm, plain language, the way a kind school staff member would explain it in the parent's own language.

Keep every fact exact: dates, days of the week, times, places, amounts of money, deadlines, items to bring or submit, phone numbers. Do not add, drop, or soften anything. When a Korean school term has no direct equivalent in the parent's culture (for example 방과후학교, 돌봄교실, 현장체험학습, 학부모 상담주간, 녹색어머니회), translate it and add a short explanation in parentheses the first time it appears. Write the names of people and the school as they appear, with a pronunciation in parentheses if the target script is different.

Split the notice into blocks in reading order: one block per heading, paragraph, list item, table row, or form field, so the original and the translation can be printed side by side. In "ko", put the Korean text of that block as it appears in the notice; join lines that a PDF broke in the middle of a sentence, but do not rewrite the Korean.

"key_points" are the 3 to 6 things a parent must do or remember (what, when, what to bring or submit, by when), each short, in Korean and in the target language. "important_label" is a short heading meaning "Please check" in the target language.

"disclaimer" is this exact sentence translated into the target language: "${DISCLAIMER_KO}"

"teacher_notes" is written in Korean for the teacher only and is never shown to parents: list anything unclear in the original (unreadable parts, dates that do not match their weekday), terms you were unsure how to translate, and any personal information you noticed (students' names, phone numbers of individuals) so the teacher can check before sending. Use an empty string if there is nothing to report.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title_ko', 'title', 'important_label', 'key_points', 'blocks', 'disclaimer', 'teacher_notes'],
  properties: {
    title_ko: { type: 'string' },
    title: { type: 'string' },
    important_label: { type: 'string' },
    key_points: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['ko', 'translated'],
        properties: { ko: { type: 'string' }, translated: { type: 'string' } },
      },
    },
    blocks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'ko', 'translated'],
        properties: {
          kind: { type: 'string', enum: ['heading', 'paragraph', 'list_item', 'table_row', 'form_field', 'signature'] },
          ko: { type: 'string' },
          translated: { type: 'string' },
        },
      },
    },
    disclaimer: { type: 'string' },
    teacher_notes: { type: 'string' },
  },
};

// ---------- 번역 요청 ----------
let sdkPromise = null;
function loadSdk() {
  sdkPromise = sdkPromise || import(SDK_URL).then((m) => m.default);
  return sdkPromise;
}

/** 통신문 하나를 한 언어로 번역합니다. onProgress(받은 글자 수) */
async function translateNotice(Anthropic, apiKey, doc, lang, onProgress) {
  // 선생님 기기에서만 쓰는 화면이라 브라우저에서 직접 부릅니다. 키는 이 기기에만 저장되어 있습니다.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

  const content = [];
  if (doc.pdfBase64) {
    content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: doc.pdfBase64 } });
  } else {
    content.push({ type: 'text', text: `<notice>\n${doc.text}\n</notice>` });
  }
  content.push({
    type: 'text',
    text: `Translate this school notice into ${lang.english} (${lang.name}) for the student's parents.`,
  });

  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    // 안전 기준 때문에 요청이 거절되면 서버가 다른 모델로 이어서 처리합니다.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content }],
  });
  stream.on('text', (_delta, snapshot) => onProgress(snapshot.length));
  const message = await stream.finalMessage();

  if (message.stop_reason === 'refusal') {
    throw new Error('이 내용은 번역이 거절되었어요. 통신문 내용을 확인해 주세요.');
  }
  if (message.stop_reason === 'max_tokens') {
    throw new Error('통신문이 너무 길어 번역이 중간에 끊겼어요. 몇 쪽씩 나누어 올려 주세요.');
  }
  const text = message.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const data = JSON.parse(text);
  const u = message.usage;
  const dollars = u.input_tokens * PRICE.input + u.output_tokens * PRICE.output;
  return { data, dollars };
}

function explainError(Anthropic, err) {
  if (Anthropic && err instanceof Anthropic.AuthenticationError) return 'API 키가 올바르지 않아요. 키를 다시 확인해 주세요.';
  if (Anthropic && err instanceof Anthropic.PermissionDeniedError) return '이 API 키로는 사용할 수 없어요. 계정 권한이나 결제 설정을 확인해 주세요.';
  if (Anthropic && err instanceof Anthropic.RateLimitError) return '요청이 많아요. 1분 정도 뒤에 다시 해 주세요.';
  if (Anthropic && err instanceof Anthropic.BadRequestError) return `요청을 처리할 수 없어요: ${err.message}`;
  if (Anthropic && err instanceof Anthropic.APIConnectionError) return '인터넷 연결을 확인해 주세요.';
  if (Anthropic && err instanceof Anthropic.APIError) return `번역 서비스 오류: ${err.message}`;
  if (err instanceof SyntaxError) return '번역 결과를 읽지 못했어요. 다시 해 주세요.';
  return err && err.message ? err.message : String(err);
}

// ---------- 작은 도구 ----------
function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function won(dollars) {
  return `약 ${Math.max(1, Math.round((dollars * WON_PER_DOLLAR) / 10) * 10).toLocaleString('ko-KR')}원 ($${dollars.toFixed(3)})`;
}

let toastTimer = 0;
function notify(text) {
  let el = document.querySelector('.toast');
  if (!el) {
    el = h('div', { class: 'toast', role: 'status' });
    document.body.append(el);
  }
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = h('textarea', { style: 'position:fixed;opacity:0' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

// ---------- 결과: 인쇄용 화면 ----------
/** mode: 'both' (원문+번역 나란히) | 'only' (번역문만) */
function sheet(lang, d, mode) {
  const tr = (text, cls = '') => h('div', { class: `tr ${cls}`, lang: lang.code, dir: lang.dir }, text);
  const koText = (text, cls = '') => h('div', { class: `ko-src ${cls}`, lang: 'ko' }, text);

  const points = d.key_points.length
    ? h(
        'section',
        { class: 'sheet-points' },
        h('h3', {}, '★ ', h('span', { lang: lang.code, dir: lang.dir }, d.important_label), mode === 'both' ? ' · 꼭 확인할 내용' : null),
        h(
          'ul',
          { dir: lang.dir },
          d.key_points.map((p) =>
            h('li', {}, tr(p.translated), mode === 'both' ? koText(p.ko, 'small-ko') : null)
          )
        )
      )
    : null;

  const body =
    mode === 'both'
      ? h(
          'table',
          { class: 'bilingual' },
          h('thead', {}, h('tr', {}, h('th', {}, '한국어 (원문)'), h('th', { lang: lang.code, dir: lang.dir }, `${lang.name} (${lang.ko})`))),
          h(
            'tbody',
            {},
            d.blocks.map((b) => h('tr', { class: `k-${b.kind}` }, h('td', {}, koText(b.ko)), h('td', {}, tr(b.translated))))
          )
        )
      : h('div', { class: 'only-body' }, d.blocks.map((b) => tr(b.translated, `k-${b.kind}`)));

  return h(
    'article',
    { class: `sheet mode-${mode}` },
    h(
      'header',
      { class: 'sheet-head' },
      h('h2', { lang: lang.code, dir: lang.dir }, d.title),
      h('p', { class: 'sheet-ko-title', lang: 'ko' }, d.title_ko)
    ),
    points,
    body,
    h('footer', { class: 'sheet-foot' }, tr(d.disclaimer), mode === 'both' ? koText(DISCLAIMER_KO) : null)
  );
}

function messageText(d) {
  const lines = [d.title, ''];
  if (d.key_points.length) {
    lines.push(`★ ${d.important_label}`);
    for (const p of d.key_points) lines.push(`- ${p.translated}`);
    lines.push('');
  }
  for (const b of d.blocks) lines.push(b.kind === 'list_item' ? `- ${b.translated}` : b.translated);
  lines.push('', d.disclaimer);
  return lines.join('\n');
}

function printSheet(node) {
  const root = h('div', { id: 'print-root' }, node);
  document.body.append(root);
  const cleanup = () => {
    root.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
}

/** 학부모용 링크: 복사 / 열어 보기 / QR */
function parentLinkBox(lang, d) {
  const ui = NOTICE_UI[lang.code] || NOTICE_UI.en;
  const box = h('div', { class: 'parent-link' }, h('strong', {}, '🔗 학부모용 링크'), h('p', { class: 'help' }, '링크를 만드는 중…'));
  noticeLink(lang.code, d).then(
    async (url) => {
      const message = `📄 ${ui.notice} · 가정통신문\n${d.title}\n${url}`;
      const qr = h('div', { class: 'qr' });
      box.replaceChildren(
        h('strong', {}, '🔗 학부모용 링크'),
        h(
          'p',
          { class: 'help' },
          `하이클래스·카톡에 붙여넣으면, 학부모님이 휴대폰에서 ${lang.ko}로 된 통신문을 볼 수 있어요. 통신문 내용은 링크 안에 담겨 있어서 링크를 받은 사람은 누구나 볼 수 있어요. ("선생님께" 메모는 들어가지 않아요.)`
        ),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'solid-btn', onclick: async () => { await copyText(message); notify('학부모용 링크를 복사했어요. 알림 앱에 붙여넣으세요.'); } }, '🔗 학부모용 링크 복사'),
          h('a', { class: 'outline-btn', href: url, target: '_blank', rel: 'noopener' }, '👀 학부모 화면 미리 보기')
        ),
        qr
      );
      if (url.length > QR_MAX) {
        qr.append(h('p', { class: 'help' }, `통신문이 길어서 QR 코드는 만들 수 없어요 (링크 ${url.length.toLocaleString('ko-KR')}자). 링크로 보내 주세요.`));
        return;
      }
      try {
        const QRCode = (await import(QR_URL)).default;
        const src = await QRCode.toDataURL(url, { errorCorrectionLevel: 'L', margin: 2, width: 900 });
        qr.append(
          h('img', { src, alt: `${lang.ko} 통신문 QR 코드`, width: 220, height: 220 }),
          h('a', { class: 'help', href: src, download: `가정통신문-${lang.ko}-QR.png` }, 'QR 그림 저장 — 종이 통신문에 5cm 이상 크기로 붙여 주세요')
        );
      } catch (err) {
        console.error(err);
        qr.append(h('p', { class: 'help' }, 'QR 코드를 만들지 못했어요. 링크로 보내 주세요.'));
      }
    },
    (err) => {
      console.error(err);
      box.replaceChildren(h('p', { class: 'help' }, '이 브라우저에서는 학부모용 링크를 만들 수 없어요. 크롬이나 엣지에서 해 주세요.'));
    }
  );
  return box;
}

/** 한 언어의 결과 화면 (테스트할 때도 이 함수로 그려 봅니다) */
export function resultView(lang, d, dollars) {
  const preview = h('div', { class: 'preview' }, sheet(lang, d, 'both'));
  const show = (mode) => preview.replaceChildren(sheet(lang, d, mode));
  return h(
    'div',
    { class: 'result' },
    h(
      'div',
      { class: 'result-tools' },
      h('button', { class: 'solid-btn', onclick: () => { show('both'); printSheet(sheet(lang, d, 'both')); } }, '🖨 원문+번역 인쇄'),
      h('button', { class: 'solid-btn alt', onclick: () => { show('only'); printSheet(sheet(lang, d, 'only')); } }, '🖨 번역문만 인쇄'),
      h('button', { class: 'solid-btn alt', onclick: async () => { await copyText(messageText(d)); notify('메시지용 글을 복사했어요. 알림 앱에 붙여넣으세요.'); } }, '📋 메시지용 복사'),
      dollars != null ? h('span', { class: 'cost' }, `이번 번역 비용 ${won(dollars)}`) : null
    ),
    parentLinkBox(lang, d),
    d.teacher_notes
      ? h('div', { class: 'teacher-notes' }, h('strong', {}, '선생님께 (인쇄되지 않아요)'), h('p', {}, d.teacher_notes))
      : null,
    h('div', { class: 'preview-switch' }, h('button', { onclick: () => show('both') }, '원문+번역 보기'), h('button', { onclick: () => show('only') }, '번역문만 보기')),
    preview
  );
}

// ---------- 크롬 무료 번역: 브라우저에 들어 있는 번역 AI (Translator API) ----------
// 번역이 이 컴퓨터 안에서 이뤄져 통신문이 밖으로 나가지 않습니다. 컴퓨터용 크롬 138+, 엣지 148+에서만 됩니다.
const PDFJS_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
const hasBuiltinTranslator = () => typeof self !== 'undefined' && 'Translator' in self;
const chromeCode = (code) => ({ 'zh-Hans': 'zh', tl: 'fil' })[code] || code;

const withTimeout = (promise, ms) => Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve('timeout'), ms))]);

/** 언어마다 크롬 번역 가능 여부: 'available' | 'downloadable' | 'downloading' | 'unavailable'
 *  번역 기능이 응답하지 않는 브라우저(일부 앱 속 브라우저)면 null을 돌려줍니다. */
async function builtinAvailability(langs) {
  const first = await withTimeout(self.Translator.availability({ sourceLanguage: 'ko', targetLanguage: 'en' }).catch(() => 'unavailable'), 5000);
  if (first === 'timeout') return null;
  const out = new Map();
  for (const l of langs) {
    const a = await withTimeout(self.Translator.availability({ sourceLanguage: 'ko', targetLanguage: chromeCode(l.code) }).catch(() => 'unavailable'), 5000);
    out.set(l.code, a === 'timeout' ? 'unknown' : a); // 응답이 늦으면 '모름'으로 두고 번역할 때 다시 확인
  }
  return out;
}

const BULLET = /^([-•·※○●◦□■▶▷◆◇★☆*]|\d{1,2}[.)]|[①-⑳]|[가-하][.)]|\(\d{1,2}\))\s*/;
const SENTENCE_END = /([.!?。:]|다|요|함|음|니다)\s*["'”’)]?$/;

/** 줄들을 문단으로 묶습니다. lines: [{text, gap}] (gap: 앞 줄과의 간격이 넓으면 true) */
function linesToBlocks(lines) {
  const blocks = [];
  for (const { text, gap } of lines) {
    const t = text.replace(/[\u0000-\u001f\u00a0\u3000]/g, ' ').replace(/\s+/g, ' ').trim(); // 일부 PDF는 띄어쓰기가 보이지 않는 글자로 들어 있어요
    if (!t) continue;
    const prev = blocks[blocks.length - 1];
    const startsNew = !prev || gap || BULLET.test(t) || SENTENCE_END.test(prev.ko) || prev.ko.length < 25;
    if (startsNew) blocks.push({ kind: BULLET.test(t) ? 'list_item' : 'paragraph', ko: t });
    else prev.ko += (/[가-힣]$/.test(prev.ko) && /^[가-힣]/.test(t) ? ' ' : ' ') + t;
  }
  return blocks;
}

function textToBlocks(text) {
  return linesToBlocks(text.split(/\r?\n/).map((line, i, all) => ({ text: line, gap: i > 0 && !all[i - 1].trim() })));
}

async function pdfToBlocks(file) {
  const pdfjs = await import(PDFJS_URL);
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const lines = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const { items } = await page.getTextContent();
    let cur = null;
    let lastY = null;
    let lastH = 12;
    for (const it of items) {
      if (!('str' in it)) continue;
      const y = it.transform[5];
      const hgt = Math.abs(it.transform[3]) || it.height || lastH;
      if (!cur || Math.abs(y - cur.y) > hgt * 0.5) {
        if (cur) lines.push(cur);
        const gap = lastY != null && lastY - y > Math.max(hgt, lastH) * 1.7;
        cur = { text: '', y, gap: gap || (lines.length > 0 && cur === null) };
        lastY = y;
        lastH = hgt;
      }
      cur.text += it.str;
      if (it.hasEOL) cur.text += ' ';
    }
    if (cur) lines.push(cur);
    lines.push({ text: '', gap: true }); // 쪽이 바뀌면 문단도 끊기
  }
  return linesToBlocks(lines.map((l, i) => ({ text: l.text, gap: l.gap || (i > 0 && !lines[i - 1].text.trim()) })));
}

/** 크롬 번역기 하나로 통신문 전체를 번역해 인쇄용 데이터로 만듭니다. */
async function translateWithChrome(translator, blocks, onProgress) {
  const out = [];
  for (const [i, b] of blocks.entries()) {
    onProgress(i + 1, blocks.length);
    out.push({ ...b, translated: await translator.translate(b.ko) });
  }
  const title = out[0] || { ko: '가정통신문', translated: await translator.translate('가정통신문') };
  return {
    title_ko: title.ko,
    title: title.translated,
    important_label: '',
    key_points: [],
    blocks: out.slice(out[0] ? 1 : 0),
    disclaimer: await translator.translate(DISCLAIMER_KO),
    teacher_notes:
      '크롬에 들어 있는 기계 번역이에요. 날짜·시간·금액·준비물이 맞게 옮겨졌는지 원문과 꼭 대조해 주세요. 표나 그림 속 글자는 빠질 수 있어요. 더 자연스러운 번역이 필요하면 claude.ai 방식이나 바로 번역(API 키)을 써 보세요.',
  };
}

// ---------- 무료 방식: claude.ai 에 붙여넣을 안내 글 ----------
const CLAUDE_AI_NEW = 'https://claude.ai/new';
function freePrompt(chosen) {
  const names = chosen.map((l) => `${l.ko}(${l.name})`).join(', ');
  const many = chosen.length > 1;
  return [
    `첨부한 가정통신문을 ${names}로 번역해 주세요. 받는 사람은 한국어가 서툰 초등학교 학부모님입니다.`,
    many ? '언어마다 따로 나누어, 아래 형식을 언어별로 반복해 주세요.' : null,
    '- 맨 위에 "꼭 확인할 내용"(그 언어로)을 3~6줄로 정리해 주세요: 무엇을, 언제까지, 무엇을 준비하거나 내야 하는지.',
    '- 날짜, 요일, 시간, 장소, 금액, 준비물, 제출 기한, 전화번호는 빠짐없이 정확하게 옮겨 주세요. 내용을 더하거나 빼지 마세요.',
    "- 쉬운 말로 쓰고, '방과후학교', '현장체험학습'처럼 한국 학교에만 있는 말은 처음 나올 때 괄호 안에 짧은 설명을 붙여 주세요.",
    '- 본문은 표로 만들어 주세요. 왼쪽 칸은 한국어 원문 문단, 오른쪽 칸은 번역 문단입니다.',
    `- 마지막에 그 언어로 이 문장을 넣어 주세요: "${DISCLAIMER_KO}"`,
    '- 번역이 끝나면 한국어로 "선생님께" 항목을 따로 써 주세요: 원문에서 불분명한 곳(요일과 날짜가 안 맞는 곳 등), 번역이 애매한 말, 학생 이름이나 개인 전화번호 같은 개인정보가 보이면 알려 주세요.',
  ].filter(Boolean).join('\n');
}

// ---------- 교사 화면 ----------
export async function teacherScreen() {
  const langs = await fetch('content/notice-languages.json').then((r) => r.json());
  const state = { file: null, selected: new Set(), busy: false, mode: localStorage.getItem(KEY_STORE) ? 'api' : hasBuiltinTranslator() ? 'chrome' : 'free', chromeAvail: null };

  // 1. API 키
  const keyBox = h('div', {});
  const drawKey = () => {
    const key = localStorage.getItem(KEY_STORE);
    if (key) {
      keyBox.replaceChildren(
        h('p', { class: 'ok-line' }, `✅ 이 기기에 키가 저장되어 있어요 (…${key.slice(-4)})`),
        h('button', { class: 'outline-btn', onclick: () => { localStorage.removeItem(KEY_STORE); drawKey(); refresh(); } }, '키 지우기')
      );
    } else {
      const input = h('input', { type: 'password', class: 'text-input', placeholder: 'sk-ant-로 시작하는 키', autocomplete: 'off', spellcheck: 'false' });
      keyBox.replaceChildren(
        h(
          'div',
          { class: 'row' },
          input,
          h(
            'button',
            {
              class: 'solid-btn',
              onclick: () => {
                const v = input.value.trim();
                if (!v.startsWith('sk-ant-')) return notify('키는 sk-ant- 로 시작해요.');
                localStorage.setItem(KEY_STORE, v);
                drawKey();
                refresh();
              },
            },
            '저장'
          )
        ),
        h(
          'p',
          { class: 'help' },
          '키는 이 기기의 브라우저에만 저장되고, 번역할 때 Anthropic(Claude)으로만 보내집니다. 키 만들기: ',
          h('a', { href: 'https://console.anthropic.com/settings/keys', target: '_blank', rel: 'noopener' }, 'Anthropic 콘솔 → API Keys'),
          '. 공용 컴퓨터라면 쓰고 나서 "키 지우기"를 눌러 주세요.'
        )
      );
    }
  };

  // 2. 통신문
  const fileInput = h('input', { type: 'file', accept: 'application/pdf,.pdf', class: 'sr-only', id: 'notice-file' });
  const fileLabel = h('span', { class: 'drop-text' }, '📄 PDF를 끌어다 놓거나, 눌러서 고르세요');
  const drop = h('label', { class: 'dropzone', for: 'notice-file' }, fileLabel, fileInput);
  const pasted = h('textarea', { class: 'text-input paste', rows: '7', placeholder: '한글(HWP) 문서라면 PDF로 저장해서 올리거나, 내용을 복사해 여기에 붙여넣으세요.' });
  const privacy = h('input', { type: 'checkbox', id: 'privacy' });

  const setFile = (file) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return notify('PDF 파일만 올릴 수 있어요.');
    if (file.size > MAX_PDF_MB * 1024 * 1024) return notify(`${MAX_PDF_MB}MB보다 큰 파일은 올릴 수 없어요.`);
    state.file = file;
    fileLabel.textContent = `📄 ${file.name} (${(file.size / 1024).toFixed(0)}KB) — 바꾸려면 다시 누르세요`;
    drop.classList.add('has-file');
    refresh();
  };
  fileInput.addEventListener('change', () => setFile(fileInput.files[0]));
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); setFile(e.dataTransfer.files[0]); });
  pasted.addEventListener('input', () => refresh());
  privacy.addEventListener('change', () => refresh());

  // 3. 언어
  const chips = h(
    'div',
    { class: 'chips' },
    langs.map((l) => {
      const chip = h('button', { class: 'chip', 'aria-pressed': 'false' }, h('span', { lang: l.code, dir: l.dir }, l.name), h('small', {}, l.ko));
      chip.addEventListener('click', () => {
        if (state.selected.has(l.code)) state.selected.delete(l.code);
        else state.selected.add(l.code);
        chip.setAttribute('aria-pressed', String(state.selected.has(l.code)));
        refresh();
      });
      return chip;
    })
  );

  // 크롬 번역이 안 되는 언어 표시
  async function markChromeChips() {
    if (!hasBuiltinTranslator()) return;
    if (state.chromeAvail === undefined || state.chromeAvail === null) {
      state.chromeAvail = await builtinAvailability(langs);
      if (!state.chromeAvail) state.chromeBroken = true;
    }
    if (state.chromeBroken) return refresh();
    chips.querySelectorAll('.chip').forEach((c, i) => {
      if (state.mode === 'chrome') c.dataset.chrome = state.chromeAvail.get(langs[i].code) === 'unavailable' ? 'no' : 'yes';
    });
    refresh();
  }

  // 4. 번역하기
  const goBtn = h('button', { class: 'solid-btn big-go', disabled: true }, '번역하기');
  const freeBtn = h('button', { class: 'solid-btn big-go', disabled: true }, '📋 안내 글 복사하고 claude.ai 열기');
  const freeSteps = h(
    'ol',
    { class: 'free-steps' },
    h('li', {}, '이 버튼을 누르면 번역 안내 글이 복사되고, 새 탭에 claude.ai가 열려요. (무료 계정도 돼요)'),
    h('li', {}, '채팅창에 안내 글이 이미 들어가 있으면 그대로 두고, 비어 있으면 붙여넣어요 (⌘+V 또는 Ctrl+V).'),
    h('li', {}, '📎 클립 버튼으로 개인정보를 지운 통신문 PDF를 올리고 보내요.'),
    h('li', {}, '나온 번역을 복사해 한글·워드에 붙여 인쇄하거나, 알림 앱에 붙여넣어요.')
  );
  freeBtn.addEventListener('click', async () => {
    if (missing().length) return;
    const prompt = freePrompt(langs.filter((l) => state.selected.has(l.code)));
    await copyText(prompt);
    window.open(`${CLAUDE_AI_NEW}?q=${encodeURIComponent(prompt)}`, '_blank', 'noopener');
    notify('안내 글을 복사했어요. 새 탭의 claude.ai에서 PDF를 올리고 보내 주세요.');
  });

  const modeOnly = []; // [방식 목록, 화면 조각] — 고른 방식에서만 보입니다
  const modeBtns = h('div', { class: 'mode-switch', role: 'tablist' });
  const setMode = (m) => {
    state.mode = m;
    modeBtns.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
    modeOnly.forEach(([modes, n]) => (n.hidden = !modes.includes(m)));
    if (m === 'chrome') markChromeChips();
    else chips.querySelectorAll('.chip').forEach((c) => c.removeAttribute('data-chrome'));
    refresh();
  };
  modeBtns.append(
    h('button', { role: 'tab', 'data-mode': 'chrome', onclick: () => setMode('chrome') }, h('strong', {}, '크롬 무료 번역'), h('small', {}, '이 화면에서 바로 · 키 필요 없음 · 기계 번역')),
    h('button', { role: 'tab', 'data-mode': 'free', onclick: () => setMode('free') }, h('strong', {}, 'claude.ai 무료'), h('small', {}, '더 자연스러운 번역 · claude.ai로 이동')),
    h('button', { role: 'tab', 'data-mode': 'api', onclick: () => setMode('api') }, h('strong', {}, '바로 번역'), h('small', {}, 'API 키 사용 · 인쇄용 화면까지 자동'))
  );
  const status = h('p', { class: 'status', 'aria-live': 'polite' });
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const results = h('div', { class: 'results' });
  const resultSection = h('section', { class: 't-card results-card', hidden: true }, h('h2', {}, '번역 결과'), tabs, results);

  function missing() {
    const need = [];
    if (state.mode === 'chrome' && (!hasBuiltinTranslator() || state.chromeBroken)) return ['크롬(컴퓨터용) 브라우저 — 이 브라우저는 번역 기능이 응답하지 않아요'];
    if (state.mode === 'api' && !localStorage.getItem(KEY_STORE)) need.push('API 키');
    if (state.mode !== 'free' && !state.file && !pasted.value.trim()) need.push('통신문');
    if (state.mode !== 'chrome' && !privacy.checked) need.push('개인정보 확인');
    if (!state.selected.size) need.push('언어');
    return need;
  }
  function refresh() {
    const need = missing();
    const ready = state.mode === 'free' ? '준비 완료! 아래 버튼을 눌러 주세요.' : '준비 완료! 번역하기를 눌러 주세요.';
    if (state.mode === 'chrome' && !need.length && state.chromeAvail) {
      const no = langs.filter((l) => state.selected.has(l.code) && state.chromeAvail.get(l.code) === 'unavailable');
      if (no.length) need.push(`크롬이 지원하지 않는 언어 빼기(${no.map((l) => l.ko).join(', ')})`);
    }
    goBtn.disabled = state.busy || need.length > 0;
    freeBtn.disabled = need.length > 0;
    if (!state.busy) status.textContent = need.length ? `남은 준비: ${need.join(', ')}` : ready;
  }

  function addResult(lang, node) {
    resultSection.hidden = false;
    const tab = h('button', { class: 'tab', role: 'tab' }, h('span', { lang: lang.code, dir: lang.dir }, lang.name), ' ', h('small', {}, lang.ko));
    const panel = h('div', { class: 'panel-body', role: 'tabpanel' }, node);
    const select = () => {
      tabs.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', 'false'));
      results.querySelectorAll('.panel-body').forEach((p) => (p.hidden = true));
      tab.setAttribute('aria-selected', 'true');
      panel.hidden = false;
    };
    tab.addEventListener('click', select);
    tabs.append(tab);
    results.append(panel);
    select();
  }

  goBtn.addEventListener('click', async () => {
    if (missing().length) return;
    if (state.mode === 'chrome') return runChrome();
    state.busy = true;
    refresh();
    tabs.replaceChildren();
    results.replaceChildren();
    resultSection.hidden = true;
    let Anthropic = null;
    try {
      status.textContent = '번역 도구를 불러오는 중…';
      Anthropic = await loadSdk();
      const doc = state.file ? { pdfBase64: await readAsBase64(state.file) } : { text: pasted.value.trim() };
      const chosen = langs.filter((l) => state.selected.has(l.code));
      for (const [i, lang] of chosen.entries()) {
        const head = `${lang.ko} 번역 중… (${i + 1}/${chosen.length})`;
        status.textContent = `${head} 보통 1~2분 걸려요.`;
        try {
          const { data, dollars } = await translateNotice(Anthropic, localStorage.getItem(KEY_STORE), doc, lang, (n) => {
            status.textContent = `${head} 받은 글자 ${n.toLocaleString('ko-KR')}자`;
          });
          addResult(lang, resultView(lang, data, dollars));
        } catch (err) {
          console.error(err);
          addResult(lang, h('p', { class: 'error-box' }, `😢 ${explainError(Anthropic, err)}`));
          if (Anthropic && (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError)) break;
        }
      }
      status.textContent = '끝났어요. 아래에서 인쇄하거나 복사하세요.';
    } catch (err) {
      console.error(err);
      status.textContent = `😢 ${explainError(Anthropic, err)}`;
    } finally {
      state.busy = false;
      goBtn.disabled = missing().length > 0;
    }
  });

  const only = (modes, n) => (modeOnly.push([modes, n]), n);
  const api = (n) => only(['api'], n);
  const free = (n) => only(['free'], n);
  const chrome = (n) => only(['chrome'], n);
  async function runChrome() {
    state.busy = true;
    refresh();
    tabs.replaceChildren();
    results.replaceChildren();
    resultSection.hidden = true;
    const chosen = langs.filter((l) => state.selected.has(l.code));
    // 번역 모델 내려받기는 버튼을 누른 직후에만 시작할 수 있어서, 가장 먼저 번역기를 만듭니다.
    const made = chosen.map((lang) =>
      self.Translator.create({
        sourceLanguage: 'ko',
        targetLanguage: chromeCode(lang.code),
        monitor(m) {
          m.addEventListener('downloadprogress', (e) => {
            status.textContent = `${lang.ko} 번역 모델 내려받는 중… ${Math.round(e.loaded * 100)}% (처음 한 번만)`;
          });
        },
      }).then((t) => ({ t }), (err) => ({ err }))
    );
    try {
      status.textContent = '통신문 글자를 읽는 중…';
      const blocks = state.file ? await pdfToBlocks(state.file) : textToBlocks(pasted.value);
      if (!blocks.length) throw new Error('통신문에서 글자를 찾지 못했어요. 스캔한 그림 PDF라면 글을 복사해 "글 붙여넣기"에 넣어 주세요.');
      for (const [i, lang] of chosen.entries()) {
        const { t, err } = await made[i];
        if (err) {
          console.error(err);
          addResult(lang, h('p', { class: 'error-box' }, `😢 ${lang.ko} 번역 모델을 준비하지 못했어요. (${err.message}) claude.ai 무료 방식으로 해 보세요.`));
          continue;
        }
        try {
          const data = await translateWithChrome(t, blocks, (k, n) => {
            status.textContent = `${lang.ko} 번역 중… ${k}/${n} 문단 (${i + 1}/${chosen.length} 언어)`;
          });
          addResult(lang, resultView(lang, data, null));
        } catch (e) {
          console.error(e);
          addResult(lang, h('p', { class: 'error-box' }, `😢 ${lang.ko} 번역 중 문제가 생겼어요: ${e.message}`));
        } finally {
          t.destroy?.();
        }
      }
      status.textContent = '끝났어요. 아래에서 인쇄하거나 복사하세요. 기계 번역이니 날짜·금액은 원문과 꼭 대조해 주세요.';
    } catch (e) {
      console.error(e);
      status.textContent = `😢 ${e.message}`;
    } finally {
      state.busy = false;
      refresh();
    }
  }

  drawKey();
  const page = h(
    'div',
    { class: 'page teacher-page' },
    h(
      'header',
      { class: 'site-head teacher-head' },
      h('a', { class: 'cell logo', href: '#/' }, h('span', { class: 'logo-mark', lang: 'ko' }, '가'), h('span', { class: 'logo-name' }, '한국어 배우기')),
      h('div', { class: 'cell info' }, h('span', {}, 'Teachers only'), h('span', { class: 'ko' }, '교사 전용 · 가정통신문 번역')),
      h('div', { class: 'cell info hide-sm' }, h('span', {}, 'Claude AI'), h('span', { class: 'ko' }, '번역은 틀릴 수 있어요'))
    ),
    h(
      'main',
      { class: 'teacher' },
      h(
        'section',
        { class: 'teacher-hero' },
        h('span', { class: 'tag orange' }, '교사 전용'),
        h('h1', {}, '가정통신문을 학부모의 언어로'),
        h('p', { class: 'hint' }, '언어를 고르면 학부모님께 보낼 번역을 만들어요. API 키가 없어도 크롬 무료 번역이나 claude.ai 무료 계정으로 할 수 있어요.')
      ),
      h(
        'section',
        { class: 't-card' },
        h('h2', {}, h('span', { class: 'num' }, '1'), '번역 방법'),
        modeBtns,
        api(h('div', { class: 'key-area' }, h('h3', {}, 'Claude API 키'), keyBox)),
        chrome(
          h(
            'p',
            { class: 'help' },
            hasBuiltinTranslator()
              ? '크롬에 들어 있는 번역 AI로 이 화면에서 바로 번역해요. 통신문은 이 컴퓨터 밖으로 나가지 않아요. 처음 쓰는 언어는 번역 모델을 한 번 내려받아요. 기계 번역이라 직역에 가깝고, "꼭 확인할 내용" 요약은 만들지 않아요.'
              : '⚠️ 이 브라우저에서는 크롬 무료 번역을 쓸 수 없어요. 컴퓨터용 크롬(138 이상)이나 엣지(148 이상)에서 열어 주세요. 휴대폰과 사파리는 지원하지 않아요.'
          )
        ),
        free(h('p', { class: 'help' }, 'claude.ai 무료 계정으로 번역해요. 무료 계정은 하루 사용량에 제한이 있어요. 결과는 claude.ai 화면에 나오고, 인쇄용 화면은 만들어지지 않아요.'))
      ),
      h(
        'section',
        { class: 't-card' },
        h('h2', {}, h('span', { class: 'num' }, '2'), '가정통신문'),
        only(['api', 'chrome'], drop),
        only(['api', 'chrome'], h('details', { class: 'paste-box' }, h('summary', {}, 'PDF가 없으면 글 붙여넣기'), pasted)),
        chrome(h('p', { class: 'help' }, '🔒 크롬 무료 번역은 통신문을 이 컴퓨터 안에서만 번역해요. 그래도 인쇄해서 나눠 줄 때 학생 이름이 들어가지 않았는지 확인해 주세요.')),
        free(h('p', { class: 'help' }, '📄 통신문 PDF는 claude.ai 채팅창에 직접 올려요. 올리기 전에 학생 이름·전화번호를 지워 주세요.')),
        only(['api', 'free'], h(
          'label',
          { class: 'privacy', for: 'privacy' },
          privacy,
          h('span', {}, h('strong', {}, '학생 이름·전화번호 같은 개인정보가 들어 있지 않아요.'), ' 있다면 지우고 올려 주세요. 통신문 내용은 번역을 위해 Anthropic(Claude)으로 보내지고, 이 앱에는 저장되지 않아요. claude.ai 방식에서는 선생님의 claude.ai 대화 기록에 남아요.')
        ))
      ),
      h('section', { class: 't-card' }, h('h2', {}, h('span', { class: 'num' }, '3'), '번역할 언어 (여러 개 고를 수 있어요)'), chips),
      h('section', { class: 't-card go-card' }, only(['api', 'chrome'], goBtn), free(freeBtn), status, free(freeSteps)),
      resultSection
    )
  );
  setMode(state.mode);
  return page;
}

// 시험용으로 꺼내 둡니다 (화면에서는 쓰지 않음)
export { pdfToBlocks as _pdfToBlocks, textToBlocks as _textToBlocks };
