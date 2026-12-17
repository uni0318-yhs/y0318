// 교사 전용: 가정통신문 번역 (PRD-2.md)
// - 선생님의 Anthropic API 키는 이 기기의 브라우저(localStorage)에만 저장합니다.
// - 통신문 PDF와 번역 결과는 저장하지 않습니다. (화면을 닫으면 사라짐)
// - 번역은 Claude(claude-opus-5-5)가 하고, 결과는 원문과 짝지은 JSON으로 받아 인쇄용 화면을 만듭니다.

import { h } from './app.js';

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
    d.teacher_notes
      ? h('div', { class: 'teacher-notes' }, h('strong', {}, '선생님께 (인쇄되지 않아요)'), h('p', {}, d.teacher_notes))
      : null,
    h('div', { class: 'preview-switch' }, h('button', { onclick: () => show('both') }, '원문+번역 보기'), h('button', { onclick: () => show('only') }, '번역문만 보기')),
    preview
  );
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
  const state = { file: null, selected: new Set(), busy: false, mode: localStorage.getItem(KEY_STORE) ? 'api' : 'free' };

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

  const modeApiOnly = []; // API 방식에서만 보이는 것들
  const modeFreeOnly = [];
  const modeBtns = h('div', { class: 'mode-switch', role: 'tablist' });
  const setMode = (m) => {
    state.mode = m;
    modeBtns.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
    modeApiOnly.forEach((n) => (n.hidden = m !== 'api'));
    modeFreeOnly.forEach((n) => (n.hidden = m !== 'free'));
    refresh();
  };
  modeBtns.append(
    h('button', { role: 'tab', 'data-mode': 'free', onclick: () => setMode('free') }, h('strong', {}, '무료'), h('small', {}, 'claude.ai에서 번역 · API 키 필요 없음')),
    h('button', { role: 'tab', 'data-mode': 'api', onclick: () => setMode('api') }, h('strong', {}, '바로 번역'), h('small', {}, 'API 키 사용 · 인쇄용 화면까지 자동'))
  );
  const status = h('p', { class: 'status', 'aria-live': 'polite' });
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const results = h('div', { class: 'results' });
  const resultSection = h('section', { class: 't-card results-card', hidden: true }, h('h2', {}, '번역 결과'), tabs, results);

  function missing() {
    const need = [];
    if (state.mode === 'api' && !localStorage.getItem(KEY_STORE)) need.push('API 키');
    if (state.mode === 'api' && !state.file && !pasted.value.trim()) need.push('통신문');
    if (!privacy.checked) need.push('개인정보 확인');
    if (!state.selected.size) need.push('언어');
    return need;
  }
  function refresh() {
    const need = missing();
    goBtn.disabled = state.busy || need.length > 0;
    freeBtn.disabled = need.length > 0;
    const ready = state.mode === 'api' ? '준비 완료! 번역하기를 눌러 주세요.' : '준비 완료! 아래 버튼을 눌러 주세요.';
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

  const api = (n) => (modeApiOnly.push(n), n);
  const free = (n) => (modeFreeOnly.push(n), n);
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
        h('p', { class: 'hint' }, '언어를 고르면 학부모님께 보낼 번역을 만들어요. API 키가 없어도 claude.ai 무료 계정으로 할 수 있어요.')
      ),
      h(
        'section',
        { class: 't-card' },
        h('h2', {}, h('span', { class: 'num' }, '1'), '번역 방법'),
        modeBtns,
        api(h('div', { class: 'key-area' }, h('h3', {}, 'Claude API 키'), keyBox)),
        free(h('p', { class: 'help' }, 'claude.ai 무료 계정으로 번역해요. 무료 계정은 하루 사용량에 제한이 있어요. 결과는 claude.ai 화면에 나오고, 인쇄용 화면은 만들어지지 않아요.'))
      ),
      h(
        'section',
        { class: 't-card' },
        h('h2', {}, h('span', { class: 'num' }, '2'), '가정통신문'),
        api(drop),
        api(h('details', { class: 'paste-box' }, h('summary', {}, 'PDF가 없으면 글 붙여넣기'), pasted)),
        free(h('p', { class: 'help' }, '📄 통신문 PDF는 claude.ai 채팅창에 직접 올려요. 올리기 전에 학생 이름·전화번호를 지워 주세요.')),
        h(
          'label',
          { class: 'privacy', for: 'privacy' },
          privacy,
          h('span', {}, h('strong', {}, '학생 이름·전화번호 같은 개인정보가 들어 있지 않아요.'), ' 있다면 지우고 올려 주세요. 통신문 내용은 번역을 위해 Anthropic(Claude)으로 보내지고, 이 앱에는 저장되지 않아요. 무료 방식에서는 선생님의 claude.ai 대화 기록에 남아요.')
        )
      ),
      h('section', { class: 't-card' }, h('h2', {}, h('span', { class: 'num' }, '3'), '번역할 언어 (여러 개 고를 수 있어요)'), chips),
      h('section', { class: 't-card go-card' }, api(goBtn), free(freeBtn), status, free(freeSteps)),
      resultSection
    )
  );
  setMode(state.mode);
  return page;
}
