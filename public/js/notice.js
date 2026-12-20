// 학부모용 통신문 화면 (#/n/...). 선생님이 보낸 링크를 누르면 휴대폰에서 학부모님의 언어로 열립니다.
import { h } from './app.js';
import { readNoticeLink, NOTICE_UI } from './notice-link.js';

const MARKER = /^\s*(\d{1,2}[.)]|[①-⑳]|[-•·※○●□■▶*]|\(\d{1,2}\))/; // 이미 번호나 기호가 있는 항목
const DISCLAIMER_KO = '이 번역은 AI가 만든 것으로 틀린 부분이 있을 수 있습니다. 궁금한 점은 담임 선생님께 문의해 주세요.';

export async function noticeScreen(payload) {
  let notice;
  try {
    notice = await readNoticeLink(payload);
  } catch (err) {
    console.error(err);
    document.documentElement.lang = 'ko';
    document.documentElement.dir = 'ltr';
    document.title = '가정통신문 · School notice';
    return h(
      'main',
      { class: 'nv nv-error' },
      h('p', { lang: 'ko' }, '😢 통신문 링크가 잘렸거나 올바르지 않아요. 선생님께 링크를 다시 받아 주세요.'),
      h('p', { lang: 'en' }, 'This notice link is broken or incomplete. Please ask the teacher for the link again.')
    );
  }
  const { lang, d } = notice;
  const langs = await fetch('content/notice-languages.json').then((r) => r.json());
  const L = langs.find((l) => l.code === lang) || { code: lang, dir: 'ltr', name: lang };
  const ui = NOTICE_UI[lang] || NOTICE_UI.en;

  document.documentElement.lang = L.code;
  document.documentElement.dir = L.dir;
  document.title = `${d.title} · ${ui.notice}`;

  const tr = (text, cls = '') => h('p', { class: `nv-tr ${cls}`, lang: L.code, dir: L.dir }, text);
  const koLine = (text) => h('p', { class: 'nv-ko', lang: 'ko', dir: 'ltr' }, text);

  const page = h(
    'main',
    { class: 'nv' },
    h(
      'header',
      { class: 'nv-head' },
      h('span', { class: 'nv-tag' }, '📄 ', h('span', { lang: L.code, dir: L.dir }, ui.notice), h('span', { class: 'nv-tag-ko', lang: 'ko', dir: 'ltr' }, ' · 가정통신문')),
      h('h1', { lang: L.code, dir: L.dir }, d.title),
      koLine(d.title_ko)
    ),
    d.key_points.length
      ? h(
          'section',
          { class: 'nv-points' },
          h('h2', { lang: L.code, dir: L.dir }, '★ ', d.important_label),
          h('ul', { dir: L.dir }, d.key_points.map((p) => h('li', {}, tr(p.translated), koLine(p.ko))))
        )
      : null,
    h('section', { class: 'nv-body' }, d.blocks.map((b) => h('div', { class: `nv-block k-${b.kind}${MARKER.test(b.translated) ? ' has-marker' : ''}` }, tr(b.translated), koLine(b.ko)))),
    h('footer', { class: 'nv-foot' }, tr(d.disclaimer), koLine(DISCLAIMER_KO))
  );

  const toggle = h('button', { class: 'nv-btn', 'aria-pressed': 'false' });
  const drawToggle = () => {
    const on = page.classList.contains('show-ko');
    toggle.setAttribute('aria-pressed', String(on));
    toggle.replaceChildren(h('span', { lang: L.code, dir: L.dir }, on ? ui.hide : ui.show), h('small', { lang: 'ko', dir: 'ltr' }, on ? '한국어 원문 숨기기' : '한국어 원문 보기'));
  };
  toggle.addEventListener('click', () => {
    page.classList.toggle('show-ko');
    drawToggle();
  });
  drawToggle();
  const print = h('button', { class: 'nv-btn ghost', onclick: () => window.print() }, '🖨 ', h('span', { lang: L.code, dir: L.dir }, ui.print));
  page.insertBefore(h('div', { class: 'nv-tools' }, toggle, print), page.children[1]);
  return page;
}
