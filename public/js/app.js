// 한국어 학습 웹앱 (시험판)
// 화면 흐름: 언어 고르기 → 홈(주제 고르기) → ① 단어 익히기 → ② 듣고 고르기 → ③ 알맞은 말 고르기 → 완료
// 주소 모양: #/언어/주제/단계   예) #/vi/classroom/quiz

import { say, stop, cheer, oops, onSound } from './audio.js';
import { makeHome } from './home.js';

const APP_NAME = '한국어 배우기'; // 앱 이름이 정해지면 여기만 바꾸면 됩니다.
const VERSION = '0.2';
const ROUTES = ['learn', 'quiz', 'situation'];

// 화면 곳곳에 나오는 한국어 문장과 소리 파일 (tools/make_audio.py 가 만듭니다)
const HELLO = { ko: '안녕! 한국어 같이 배워요.', audio: 'audio/common/hello.m4a' };
const SLOW = { ko: '천천히 해도 괜찮아요.', audio: 'audio/common/slow.m4a' };
const GOOD = { ko: '참 잘했어요!', audio: 'audio/common/good.m4a' };
const GREAT = { ko: '잘했어요!', audio: 'audio/common/great.m4a' };

const app = document.getElementById('app');

// ---------- 작은 도구들 ----------
const cache = {};
function load(path) {
  if (!cache[path]) {
    cache[path] = fetch(path).then((r) => {
      if (!r.ok) throw new Error(`파일을 불러오지 못했어요: ${path}`);
      return r.json();
    });
  }
  return cache[path];
}

/** 화면 요소를 만드는 도우미: h('button', {class:'x', onclick}, '글자') */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v === true) el.setAttribute(k, '');
    else if (v != null && v !== false) el.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function go(path) {
  location.hash = '#/' + path;
}

/** 화면이 아직 떠 있을 때만 실행 (다른 화면으로 넘어간 뒤에는 실행하지 않음) */
function later(screen, fn, ms) {
  setTimeout(() => {
    if (screen.isConnected) fn();
  }, ms);
}

/** 한국어 글자: 아랍어처럼 오른쪽→왼쪽 화면에서도 문장부호가 제자리에 오도록 방향을 고정 */
function ko(text, cls = 'ko') {
  return h('span', { lang: 'ko', dir: 'ltr', class: cls }, text);
}

/** 그림: image 파일이 있으면 그림 파일, 없으면 임시 이모지 */
function picture(item, cls = 'pic') {
  if (item.image) return h('img', { src: item.image, alt: '', class: cls, draggable: 'false' });
  return h('span', { class: `${cls} emoji`, 'aria-hidden': 'true' }, item.emoji);
}

function arrow(kind = 'next') {
  return h('span', { class: kind === 'back' ? 'arrow back' : 'arrow', 'aria-hidden': 'true' }, '→');
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function dots(current, total) {
  return h(
    'div',
    { class: 'dots', 'aria-hidden': 'true' },
    Array.from({ length: total }, (_, k) =>
      h('span', { class: k === current ? 'dot on' : k < current ? 'dot done' : 'dot' })
    )
  );
}

let stampCount = 0;
/** 둥근 도장 (글자가 원을 따라 도는 모양) */
function stamp(ring, center, cls = 'stamp') {
  const id = `ring${++stampCount}`;
  const el = h('div', { class: cls, 'aria-hidden': 'true' });
  el.innerHTML =
    `<svg viewBox="0 0 120 120"><defs><path id="${id}" d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0"/></defs>` +
    `<circle cx="60" cy="60" r="57" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<circle cx="60" cy="60" r="33" fill="none" stroke="currentColor" stroke-width="1.5"/>` +
    `<text><textPath href="#${id}">${ring}</textPath></text></svg>`;
  el.append(h('span', { class: 'stamp-center' }, center));
  return el;
}

// ---------- 캐릭터 ----------
/** 캐릭터 그림 (content/characters.json) */
function charImg(c, id, cls = '') {
  const ch = c.chars[id];
  if (!ch) return null;
  return h('img', { src: ch.image, alt: '', class: `char ${ch.role} ${cls}`, draggable: 'false' });
}

/** 아이들과 선생님이 나란히 서 있는 줄 */
function cast(c, cls = 'cast') {
  return h(
    'div',
    { class: cls, 'aria-hidden': 'true' },
    Object.keys(c.chars).map((id, k) => {
      const img = charImg(c, id);
      img.style.setProperty('--delay', `${k * 0.25}s`);
      return img;
    })
  );
}

/** 안내 캐릭터 + 말풍선. react('jump'|'tilt', 글자)로 맞힘/틀림에 반응합니다. */
function guide(c, charId, title, hint) {
  const img = charImg(c, charId, 'guide-img');
  const text = h('p', { class: 'bubble-hint', 'aria-live': 'polite' }, hint);
  const el = h('div', { class: 'guide' }, img, h('div', { class: 'bubble' }, h('h1', {}, title), text));
  return {
    el,
    react(mood, message) {
      img.classList.remove('jump', 'tilt');
      void img.offsetWidth; // 같은 움직임을 다시 시작하기 위해
      img.classList.add(mood);
      text.textContent = message;
      text.classList.toggle('cheer', mood === 'jump');
    },
  };
}

/** 상황 장면: 말하는 아이(말풍선) → 듣는 사람 */
function sceneStage(c, s) {
  if (!s.speaker || !c.chars[s.speaker]) return h('span', { class: 'scene-art' }, picture(s, 'scene-pic'));
  return h(
    'div',
    { class: 'scene-stage', 'aria-hidden': 'true' },
    h(
      'div',
      { class: 'actor' },
      h('span', { class: 'speech' }, h('span', { class: 'emoji' }, s.bubble), h('span', { class: 'q' }, '?')),
      charImg(c, s.speaker, 'actor-img')
    ),
    h('span', { class: 'talk-arrow' }, arrow()),
    h('div', { class: 'actor listener' }, charImg(c, s.listener, 'actor-img'))
  );
}

function setLanguage(language) {
  document.documentElement.lang = language ? language.code : 'ko';
  document.documentElement.dir = language ? language.dir : 'ltr';
  document.title = `${APP_NAME} (시험판)`; // 통신문 화면에서 돌아왔을 때 제목 되돌리기
}

// ---------- 화면 1·2: 언어 고르기, 홈 (js/home.js) ----------
const { languageScreen, homeScreen, logo, backdrop } = makeHome({
  h, ko, go, say, picture, charImg, ROUTES, HELLO, SLOW, GOOD, GREAT, APP_NAME, VERSION,
});

// ---------- 활동 화면 공통 ----------
function appHead(c, stepNum) {
  const { t } = c;
  return h(
    'header',
    { class: 'wl-nav act-nav' },
    logo(() => go(c.lang)),
    h(
      'nav',
      { class: 'wl-steps' },
      [t.step1, t.step2, t.step3].map((name, k) => {
        const n = k + 1;
        const state = n === stepNum ? 'on' : n < stepNum ? 'done' : '';
        return h(
          'button',
          {
            class: `wl-step ${state}`,
            'aria-current': n === stepNum ? 'step' : null,
            onclick: () => go(`${c.lang}/${c.topic.id}/${ROUTES[k]}`),
          },
          h('span', { class: 'wl-step-num' }, n < stepNum ? '✓' : String(n)),
          h('span', { class: 'wl-step-name' }, name)
        );
      })
    ),
    h('button', { class: 'wl-pill white sm act-home', onclick: () => go(c.lang), 'aria-label': t.home }, h('span', { class: 'emoji' }, '🏠'), h('span', { class: 'act-home-text' }, ' ', t.home))
  );
}

const GUIDES = { 1: 'kid1', 2: 'kid2', 3: 'kid3' }; // 활동마다 안내해 주는 아이

function intro(c, step, color, title, hint) {
  const g = guide(c, GUIDES[step], title, hint);
  const chip = h(
    'span',
    { class: `act-chip ${color}` },
    h('span', { class: 'emoji' }, c.meta.emoji),
    ko(c.meta.ko),
    c.lang !== 'ko' ? h('small', {}, c.t.topics[c.meta.id]) : null
  );
  const el = h('div', { class: 'act-intro' }, chip, g.el);
  return { el, react: g.react };
}

function activityPage(c, stepNum) {
  const main = h('main', { class: 'activity' });
  const page = h('div', { class: `wl wl-act step${stepNum}` }, appHead(c, stepNum), h('div', { class: 'act-sky' }, backdrop(), main));
  return { page, main };
}

// ---------- 활동 ①: 단어 익히기 ----------
function learnScreen(c) {
  const { t, topic } = c;
  const words = topic.words;
  let i = 0;
  const { page, main } = activityPage(c, 1);

  const draw = () => {
    const w = words[i];
    const last = i === words.length - 1;
    main.replaceChildren(
      intro(c, 1, 'yellow', t.step1, t.hint1).el,
      h(
        'button',
        { class: 'word-card', onclick: () => say(w.ko, w.audio), 'aria-label': `${t.listen}: ${w.ko}` },
        h('span', { class: 'wc-top' }, h('span', {}, topic.kind === 'phrase' ? t.sentenceTag : t.wordTag), h('span', { dir: 'ltr' }, `${pad(i + 1)} / ${pad(words.length)}`)),
        h('span', { class: 'wc-art' }, picture(w)),
        ko(w.ko, w.ko.length > 5 ? 'word long' : 'word'),
        // 문장 뜻 (학생 언어). 한국어 화면에서는 보이지 않습니다.
        w.meaning && w.meaning[c.lang] ? h('span', { class: 'word-meaning' }, w.meaning[c.lang]) : null
      ),
      dots(i, words.length),
      h(
        'nav',
        { class: 'pager' },
        h('button', { class: 'circle-btn lg', disabled: i === 0, onclick: () => { i--; draw(); }, 'aria-label': t.prev }, arrow('back')),
        h('button', { class: 'circle-btn listen', onclick: () => say(w.ko, w.audio), 'aria-label': t.listen }, '🔊'),
        h(
          'button',
          {
            class: 'circle-btn lg primary',
            'aria-label': t.next,
            onclick: () => {
              if (last) go(`${c.lang}/${topic.id}/quiz`);
              else { i++; draw(); }
            },
          },
          arrow()
        )
      ),
      h('p', { class: 'sound-help' }, '🔈 ', t.soundHelp)
    );
    later(page, () => say(w.ko, w.audio), 300);
  };

  draw();
  return page;
}

// ---------- 활동 ②: 소리 듣고 그림 고르기 ----------
function quizScreen(c) {
  const { t, topic } = c;
  const order = shuffle(topic.words);
  let r = 0;
  const { page, main } = activityPage(c, 2);

  const draw = () => {
    const target = order[r];
    const others = shuffle(topic.words.filter((w) => w.id !== target.id)).slice(0, 2);
    const choices = shuffle([target, ...others]);
    const feedback = h('p', { class: 'feedback' });
    const head = intro(c, 2, 'blue', t.step2, t.hint2);
    // "글자 보기": 소리가 안 들릴 때, 또는 선생님·학부모가 확인할 때 문제 단어를 글자로 보여 줍니다.
    const word = ko(target.ko, 'reveal-word');
    const reveal = h(
      'div',
      { class: 'reveal' },
      h('button', { class: 'outline-btn', onclick: (e) => { e.currentTarget.replaceWith(word); } }, '👀 ', t.showWord)
    );
    let solved = false;

    const buttons = choices.map((choice) => {
      const b = h('button', { class: 'choice' }, picture(choice));
      b.addEventListener('click', () => {
        if (solved) return;
        if (choice.id === target.id) {
          solved = true;
          b.classList.add('right');
          cheer();
          head.react('jump', `⭐ ${t.great}`);
          feedback.replaceChildren(ko(target.ko, 'feedback-ko'));
          later(page, () => say(target.ko, target.audio), 500);
          later(page, () => {
            if (r < order.length - 1) { r++; draw(); }
            else go(`${c.lang}/${topic.id}/situation`);
          }, 2000);
        } else {
          b.classList.add('wrong');
          b.disabled = true;
          oops();
          head.react('tilt', `💪 ${t.tryAgain}`);
          later(page, () => say(target.ko, target.audio), 700);
        }
      });
      return b;
    });

    main.replaceChildren(
      head.el,
      h('button', { class: 'circle-btn listen xl', onclick: () => say(target.ko, target.audio), 'aria-label': t.listen }, '🔊'),
      reveal,
      h('div', { class: 'choices' }, buttons),
      feedback,
      dots(r, order.length)
    );
    later(page, () => say(target.ko, target.audio), 400);
  };

  draw();
  return page;
}

// ---------- 활동 ③: 상황 그림 보고 알맞은 말 고르기 ----------
function situationScreen(c) {
  const { t, topic } = c;
  const list = topic.situations;
  let r = 0;
  const { page, main } = activityPage(c, 3);

  const draw = () => {
    const s = list[r];
    const head = intro(c, 3, 'orange', t.step3, t.hint3);
    let solved = false;

    const options = shuffle(s.options).map((o) => {
      const pick = h('button', { class: 'opt-text' }, ko(o.ko));
      pick.addEventListener('click', () => {
        if (solved) return;
        if (o.correct) {
          solved = true;
          pick.classList.add('right');
          cheer();
          head.react('jump', `⭐ ${t.great}`);
          later(page, () => say(o.ko, o.audio), 500);
          later(page, () => {
            if (r < list.length - 1) { r++; draw(); }
            else go(`${c.lang}/${topic.id}/done`);
          }, 2600);
        } else {
          pick.classList.add('wrong');
          pick.disabled = true;
          oops();
          head.react('tilt', `💪 ${t.tryAgain}`);
        }
      });
      return h(
        'div',
        { class: 'option' },
        h('button', { class: 'opt-listen', onclick: () => say(o.ko, o.audio), 'aria-label': `${t.listen}: ${o.ko}` }, '🔊'),
        pick
      );
    });

    main.replaceChildren(
      head.el,
      h(
        'div',
        { class: 'scene' },
        h('span', { class: 'wc-top' }, h('span', {}, '?'), h('span', { dir: 'ltr' }, `${pad(r + 1)} / ${pad(list.length)}`)),
        sceneStage(c, s)
      ),
      h('div', { class: 'options' }, options),
      dots(r, list.length)
    );
  };

  draw();
  return page;
}

// ---------- 완료 화면 ----------
function doneScreen(c) {
  const { page, main } = activityPage(c, 4);
  main.append(
    h(
      'section',
      { class: 'done-panel' },
      stamp('참 잘했어요 ★ 참 잘했어요 ★ 참 잘했어요 ★ ', '😊', 'stamp big'),
      h('h1', { class: 'done-title' }, c.t.allDone),
      cast(c, 'cast done-cast'),
      h(
        'button',
        { class: 'good-btn', onclick: () => say(GOOD.ko, GOOD.audio), 'aria-label': `${c.t.listen}: ${GOOD.ko}` },
        h('span', { class: 'emoji' }, '🔊'),
        ko(GOOD.ko)
      ),
      h(
        'div',
        { class: 'actions' },
        h('button', { class: 'solid-btn', onclick: () => go(`${c.lang}/${c.topic.id}/learn`) }, '↻ ', c.t.again),
        h('button', { class: 'solid-btn alt', onclick: () => go(c.lang) }, c.t.otherTopic, ' ', arrow())
      )
    )
  );
  later(page, cheer, 200);
  later(page, () => say(GOOD.ko, GOOD.audio), 900);
  return page;
}

// ---------- 소리 상태 표시 ----------
// 소리가 나오는 동안 화면 아래에 "🔊 ▂▅▇" 표시가 움직입니다.
// 표시는 움직이는데 소리가 안 들리면 → 기기(또는 브라우저 창)의 소리 문제입니다.
let currentT = null;
const nowPlaying = h(
  'div',
  { class: 'now-playing', 'aria-hidden': 'true' },
  h('span', { class: 'emoji' }, '🔊'),
  h('span', { class: 'bars' }, h('i'), h('i'), h('i'), h('i'))
);
const toastBox = h('div', { class: 'toast', role: 'status' });
document.body.append(nowPlaying, toastBox);
let toastTimer = 0;
function toast(message) {
  toastBox.textContent = message;
  toastBox.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastBox.classList.remove('show'), 4000);
}
onSound((state) => {
  document.body.classList.toggle('sound-playing', state === 'playing');
  if (state === 'failed' && currentT) toast(`🔈 ${currentT.soundHelp}`);
});

// ---------- 주소에 맞는 화면 보여주기 ----------
function render(node) {
  app.replaceChildren(node);
  window.scrollTo(0, 0);
}

async function route() {
  stop();
  const [lang, topicId, step] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);

  // 학부모용 통신문 (#/n/...): 선생님이 보낸 번역 링크
  if (lang === 'n' && topicId) {
    setLanguage(null);
    currentT = null;
    const { noticeScreen } = await import('./notice.js');
    return render(await noticeScreen(topicId));
  }

  // 교사 전용: 가정통신문 번역 (학생 화면에는 메뉴가 없고, #/teacher 주소로만 들어옵니다)
  if (lang === 'teacher') {
    setLanguage(null);
    currentT = null;
    const { teacherScreen } = await import('./teacher.js');
    return render(await teacherScreen());
  }

  const [languages, charList] = await Promise.all([load('content/languages.json'), load('content/characters.json')]);
  const chars = Object.fromEntries(charList.map((ch) => [ch.id, ch]));
  const language = languages.find((l) => l.code === lang);
  if (!language) {
    setLanguage(null);
    const all = await Promise.all(languages.map((l) => load(`locales/${l.code}.json`)));
    const locales = Object.fromEntries(languages.map((l, k) => [l.code, all[k]]));
    return render(languageScreen({ chars }, languages, locales));
  }
  setLanguage(language);

  const [t, topics] = await Promise.all([load(`locales/${lang}.json`), load('content/topics.json')]);
  currentT = t;

  if (!topicId) {
    const ready = topics.filter((x) => x.ready);
    const loaded = await Promise.all(ready.map((x) => load(`content/topics/${x.id}.json`)));
    const words = loaded.flatMap((tp) => tp.words.map((w) => ({ ...w, kind: tp.kind || 'word' })));
    return render(homeScreen({ t, lang, chars }, topics, words, languages));
  }

  const meta = topics.find((x) => x.id === topicId && x.ready);
  if (!meta) return go(lang);
  const topic = await load(`content/topics/${topicId}.json`);
  const c = { t, lang, topic, meta, chars };

  switch (step) {
    case 'learn': return render(learnScreen(c));
    case 'quiz': return render(quizScreen(c));
    case 'situation': return render(situationScreen(c));
    case 'done': return render(doneScreen(c));
    default: return go(`${lang}/${topicId}/learn`);
  }
}

function start() {
  route().catch((err) => {
    console.error(err);
    render(h('main', { class: 'activity' }, h('p', { class: 'error' }, '😢 ', err.message)));
  });
}

window.addEventListener('hashchange', start);
start();
