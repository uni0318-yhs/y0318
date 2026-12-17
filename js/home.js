// 첫 화면 디자인: 하늘·구름·떠 있는 섬·언덕 위의 아이들 (동화책 느낌)
// - 언어 고르기 화면(#/)과 언어별 홈 화면(#/vi 등) 두 개를 그립니다.
// - 그림은 모두 이 파일의 SVG와 images/characters 의 캐릭터만 씁니다.
// - 왼쪽·오른쪽은 논리 속성(inline-start/end)을 써서 아랍어에서는 자동으로 뒤집힙니다.

// ---------- 그림 조각 (SVG) ----------
const CLOUD =
  '<svg viewBox="0 0 120 60" aria-hidden="true"><path d="M22 54a18 18 0 0 1 2-35 24 24 0 0 1 45-7 20 20 0 0 1 33 15 15 15 0 0 1-2 27z" fill="#fff"/></svg>';

const ISLAND = (roof = '#ef7d6b') =>
  `<svg viewBox="0 0 200 190" aria-hidden="true">
    <path d="M18 72Q100 58 182 72Q176 112 136 138Q112 172 98 176Q84 150 56 124Q22 100 18 72Z" fill="#b8a1dc"/>
    <path d="M60 120Q98 140 136 132Q116 160 98 176Q84 150 60 120Z" fill="#9a80c9"/>
    <rect x="120" y="96" width="9" height="62" rx="4" fill="#bfe8ff" opacity=".85"/>
    <ellipse cx="100" cy="72" rx="83" ry="15" fill="#86d47c"/>
    <ellipse cx="100" cy="68" rx="76" ry="11" fill="#a3e391"/>
    <rect x="68" y="36" width="58" height="34" rx="3" fill="#fff3d6"/>
    <polygon points="62,38 97,14 132,38" fill="${roof}"/>
    <rect x="90" y="50" width="14" height="20" rx="2" fill="#a0694a"/>
    <rect x="74" y="44" width="11" height="10" rx="2" fill="#8fd3f2"/>
    <rect x="109" y="44" width="11" height="10" rx="2" fill="#8fd3f2"/>
    <line x1="97" y1="14" x2="97" y2="0" stroke="#7a5a3a" stroke-width="2"/>
    <polygon points="97,1 112,5 97,9" fill="#ffc93c"/>
    <rect x="149" y="52" width="5" height="16" fill="#8a5a3c"/>
    <circle cx="151" cy="48" r="13" fill="#5bbf6a"/>
    <circle cx="40" cy="62" r="9" fill="#6ccb73"/>
  </svg>`;

const HILLS =
  `<svg viewBox="0 0 1440 240" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 120C240 50 480 60 720 110S1200 70 1440 96V240H0Z" fill="#b5e6a6"/>
    <path d="M0 176C300 120 560 140 780 164S1240 124 1440 150V240H0Z" fill="#86d07c"/>
    <g fill="#fff">${[90, 260, 520, 980, 1180, 1360].map((x, k) => `<circle cx="${x}" cy="${190 + (k % 3) * 12}" r="4"/>`).join('')}</g>
    <g fill="#ffd25a">${[140, 420, 860, 1100, 1300].map((x, k) => `<circle cx="${x}" cy="${200 + (k % 2) * 14}" r="4"/>`).join('')}</g>
  </svg>`;

const WAVE = (fill) =>
  `<svg viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 34C240 4 480 4 720 30S1200 62 1440 30V60H0Z" fill="${fill}"/></svg>`;

const ICONS = { greeting: '👋', answer: '🙋', thanks: '💝', urgent: '🆘', classroom: '🎒', lunch: '🍚' };
const TILE = ['sun', 'mint', 'sky', 'rose', 'lilac', 'peach'];

export function makeHome(kit) {
  const { h, ko, go, say, picture, charImg, ROUTES, HELLO, SLOW, GOOD, GREAT, APP_NAME, VERSION } = kit;

  const svg = (markup, cls) => {
    const el = h('div', { class: cls, 'aria-hidden': 'true' });
    el.innerHTML = markup;
    return el;
  };
  const sparkle = (cls) => h('span', { class: `wl-sparkle ${cls}`, 'aria-hidden': 'true' }, '✦');
  const title = (text, extra) =>
    h('div', { class: 'wl-title-row' }, h('h2', { class: 'wl-title' }, sparkle('sm'), h('span', {}, text), sparkle('sm')), extra || null);
  const scrollTo = (id) => () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  function logo(onclick) {
    return h(
      'button',
      { class: 'wl-logo', onclick, 'aria-label': APP_NAME },
      h('span', { class: 'wl-logo-mark', 'aria-hidden': 'true' }, h('b', { class: 'a' }, '가'), h('b', { class: 'b' }, '나')),
      h('span', { class: 'wl-logo-text' }, ko(APP_NAME, 'wl-logo-name'), h('small', { lang: 'ko', dir: 'ltr' }, '듣고 · 보고 · 말해요'))
    );
  }

  /** 하늘 장면: 구름, 해, 떠 있는 섬, 언덕, 그 위의 아이들과 선생님 */
  function sky(c, content) {
    const kids = ['kid1', 'kid2', 'kid3'].map((id, k) => {
      const img = charImg(c, id, `wl-kid k${k + 1}`);
      img.style.setProperty('--d', `${k * 0.3}s`);
      return img;
    });
    return h(
      'section',
      { class: 'wl-hero' },
      h('div', { class: 'wl-sun', 'aria-hidden': 'true' }),
      [
        ['c1', 6, 14, 1.2],
        ['c2', 70, 8, 0.9],
        ['c3', 40, 30, 0.7],
        ['c4', 86, 34, 1.1],
        ['c5', 18, 42, 0.8],
      ].map(([cls, x, y, s]) => {
        const el = svg(CLOUD, `wl-cloud ${cls}`);
        el.style.cssText = `--x:${x}%;--y:${y}%;--s:${s}`;
        return el;
      }),
      svg(ISLAND('#ef7d6b'), 'wl-island i1'),
      svg(ISLAND('#5b9be0'), 'wl-island i2'),
      h('span', { class: 'wl-float balloon emoji', 'aria-hidden': 'true' }, '🎈'),
      h('span', { class: 'wl-float bird emoji', 'aria-hidden': 'true' }, '🐦'),
      h('span', { class: 'wl-float books emoji', 'aria-hidden': 'true' }, '📚'),
      sparkle('s1'),
      sparkle('s2'),
      sparkle('s3'),
      h('div', { class: 'wl-hero-text' }, content),
      svg(HILLS, 'wl-hills'),
      h('div', { class: 'wl-ground', 'aria-hidden': 'true' }, h('div', { class: 'wl-kids' }, kids), charImg(c, 'teacher', 'wl-teacher'))
    );
  }

  function section(id, tone, ...children) {
    return h('section', { class: `wl-sec ${tone}`, id }, svg(WAVE('currentColor'), 'wl-wave'), h('div', { class: 'wl-wrap' }, children));
  }

  function footer(columns) {
    return h(
      'footer',
      { class: 'wl-foot' },
      svg(WAVE('currentColor'), 'wl-wave'),
      h('div', { class: 'wl-wrap wl-foot-grid' }, columns),
      h('p', { class: 'wl-copy' }, ko(`© 2026 ${APP_NAME} · 시험판 v${VERSION}`))
    );
  }

  // ---------- 화면 1: 언어 고르기 ----------
  function languageScreen(c, languages, locales) {
    const pick = (l) => () => go(l.code);
    const hero = sky(
      c,
      [
        h('h1', { class: 'wl-h1', lang: 'ko', dir: 'ltr' }, h('span', { class: 'l1' }, '안녕!'), h('span', { class: 'l2' }, '한국어 같이 배워요')),
        h(
          'p',
          { class: 'wl-multi' },
          languages.map((l) => h('span', { lang: l.code, dir: l.dir }, locales[l.code].chooseLanguage))
        ),
        h('button', { class: 'wl-pill yellow', onclick: scrollTo('wl-languages') }, h('span', { class: 'emoji' }, '🌐'), ' ', ko('언어 고르기'), ' ↓'),
      ]
    );

    const cards = section(
      'wl-languages',
      'mint',
      h('div', { class: 'wl-title-row' }, h('h2', { class: 'wl-title' }, sparkle('sm'), h('span', { class: 'emoji' }, '🌐'), sparkle('sm'))),
      h(
        'div',
        { class: 'wl-lang-grid' },
        languages.map((l) =>
          h(
            'button',
            { class: `wl-lang-card ${l.color}`, lang: l.code, dir: l.dir, onclick: pick(l) },
            h('span', { class: 'wl-lang-mark' }, l.mark),
            h('span', { class: 'wl-lang-text' }, h('strong', {}, l.name), h('small', {}, locales[l.code].chooseLanguage)),
            h('span', { class: 'wl-go', 'aria-hidden': 'true' }, '→')
          )
        )
      ),
      charImg(c, 'kid2', 'wl-peek start'),
      charImg(c, 'kid1', 'wl-peek end')
    );

    return h(
      'div',
      { class: 'wl' },
      h('header', { class: 'wl-nav' }, logo(() => go(''))),
      h('main', {}, hero, cards),
      footer([
        h('div', { class: 'wl-foot-brand' }, logo(() => go('')), h('p', { lang: 'ko', dir: 'ltr' }, '그림을 보고, 소리를 듣고, 따라 말해요.')),
        h(
          'nav',
          { class: 'wl-foot-col wide' },
          h('h3', {}, '🌐'),
          h('div', { class: 'wl-foot-langs' }, languages.map((l) => h('button', { lang: l.code, dir: l.dir, onclick: pick(l) }, l.name)))
        ),
      ])
    );
  }

  // ---------- 화면 2: 홈 ----------
  function homeScreen(c, topics, words, languages) {
    const { t, lang } = c;
    const first = topics.find((x) => x.ready);
    const startAt = (k) => () => go(`${lang}/${first.id}/${ROUTES[k]}`);
    const current = languages.find((l) => l.code === lang);
    const rtl = document.documentElement.dir === 'rtl';
    const steps = [t.step1, t.step2, t.step3];
    const hints = [t.hint1, t.hint2, t.hint3];

    const nav = h(
      'header',
      { class: 'wl-nav' },
      logo(() => go(lang)),
      h(
        'nav',
        { class: 'wl-links' },
        h('button', { onclick: scrollTo('wl-topics') }, t.navTopics),
        h('button', { onclick: scrollTo('wl-words') }, t.navWords),
        h('button', { onclick: scrollTo('wl-play') }, t.navPlay),
        h('button', { onclick: scrollTo('wl-friends') }, t.friendsTitle)
      ),
      h(
        'div',
        { class: 'wl-nav-end' },
        h('button', { class: 'wl-pill white sm', onclick: () => go(''), 'aria-label': t.languages }, h('span', { class: 'emoji' }, '🌐'), ' ', current.name),
        h('button', { class: 'wl-pill green sm', onclick: startAt(0) }, '★ ', t.start)
      )
    );

    const hero = sky(c, [
      h('h1', { class: 'wl-h1', lang: 'ko', dir: 'ltr' }, h('span', { class: 'l1' }, '안녕! 한국어'), h('span', { class: 'l2' }, '같이 배워요')),
      h('p', { class: 'wl-sub' }, t.heroSub),
      h(
        'div',
        { class: 'wl-hero-btns' },
        h('button', { class: 'wl-pill yellow', onclick: startAt(0) }, t.start, ' ✨'),
        h('button', { class: 'wl-pill white', onclick: () => say(HELLO.ko, HELLO.audio) }, h('span', { class: 'emoji' }, '🔊'), ' ', t.listen)
      ),
    ]);

    const badges = h(
      'div',
      { class: 'wl-badges' },
      [
        ['🛡️', t.badgeSafe],
        ['🔊', t.badgeVoice],
        ['🎮', t.badgePlay],
        ['🎒', t.badgeAge],
      ].map(([e, text]) => h('span', { class: 'wl-badge' }, h('span', { class: 'emoji' }, e), text))
    );

    // 주제 고르기
    const topicCards = h(
      'div',
      { class: 'wl-topic-grid' },
      topics.map((tp, k) =>
        h(
          'button',
          { class: `wl-topic ${tp.ready ? '' : 'locked'}`, disabled: !tp.ready, onclick: () => go(`${lang}/${tp.id}/learn`) },
          h('span', { class: `wl-topic-icon ${TILE[k % TILE.length]}` }, h('span', { class: 'emoji' }, ICONS[tp.id] || tp.emoji)),
          h('span', { class: 'wl-topic-name' }, t.topics[tp.id]),
          lang !== 'ko' ? ko(tp.ko, 'wl-topic-ko') : null,
          tp.ready ? null : h('span', { class: 'wl-lock' }, '🔒 ', t.comingSoon)
        )
      )
    );
    const signpost = h(
      'div',
      { class: 'wl-sign', 'aria-hidden': 'true' },
      h('span', { class: 'post' }),
      ['듣고', '보고', '말해요'].map((w, k) => h('span', { class: `board b${k + 1}`, lang: 'ko', dir: 'ltr' }, w))
    );
    const topicSec = section('wl-topics', 'mint', title(t.chooseTopic), charImg(c, 'teacher', 'wl-side-char start'), signpost, topicCards);

    // 오늘의 단어
    const track = h(
      'div',
      { class: 'wl-track' },
      words.map((w, k) =>
        h(
          'button',
          { class: 'wl-word', onclick: () => say(w.ko, w.audio), 'aria-label': `${t.listen}: ${w.ko}` },
          h('span', { class: `wl-word-art ${TILE[k % TILE.length]}` }, picture(w, 'wl-word-pic')),
          ko(w.ko, 'wl-word-ko'),
          h('span', { class: `wl-chip ${TILE[(k + 2) % TILE.length]}` }, h('span', { class: 'emoji' }, '🔊'), ' ', w.kind === 'phrase' ? t.sentenceTag : t.wordTag)
        )
      )
    );
    const scroll = (dir) => () => track.scrollBy({ left: dir * 240 * (rtl ? -1 : 1), behavior: 'smooth' });
    const wordSec = section(
      'wl-words',
      'cream',
      title(t.featured, h('button', { class: 'wl-pill outline sm', onclick: startAt(0) }, t.viewAll)),
      h(
        'div',
        { class: 'wl-carousel' },
        h('button', { class: 'wl-arrow prev', onclick: scroll(-1), 'aria-label': t.prev }, h('span', { class: 'arrow back' }, '→')),
        track,
        h('button', { class: 'wl-arrow next', onclick: scroll(1), 'aria-label': t.next }, h('span', { class: 'arrow' }, '→'))
      )
    );

    // 놀면서 배워요: 활동 3개
    const PROPS = [['📖', '✏️'], ['🔊', '❓'], ['💬', '👩‍🏫']];
    const playSec = section(
      'wl-play',
      'sky',
      title(t.playTitle),
      h(
        'div',
        { class: 'wl-play-grid' },
        steps.map((s, k) =>
          h(
            'button',
            { class: 'wl-play', onclick: startAt(k) },
            h(
              'span',
              { class: `wl-play-art ${['mint', 'sun', 'lilac'][k]}` },
              h('span', { class: 'wl-num' }, k + 1),
              PROPS[k].map((e, j) => h('span', { class: `wl-prop p${j + 1} emoji`, 'aria-hidden': 'true' }, e)),
              charImg(c, `kid${k + 1}`, 'wl-play-kid'),
              h('span', { class: 'wl-play-btn', 'aria-hidden': 'true' }, '▶')
            ),
            h('strong', {}, s),
            h('small', {}, hints[k])
          )
        )
      )
    );

    // 교실 이야기 배너
    const adventure = section(
      'wl-adventure',
      'cream',
      h(
        'div',
        { class: 'wl-banner' },
        h(
          'div',
          { class: 'wl-banner-art', 'aria-hidden': 'true' },
          svg(CLOUD, 'wl-cloud b1'),
          svg(CLOUD, 'wl-cloud b2'),
          svg(ISLAND('#ffc93c'), 'wl-island b3'),
          h('div', { class: 'wl-banner-cast' }, charImg(c, 'kid1', 'bk'), h('span', { class: 'wl-bubble emoji' }, '💬'), charImg(c, 'teacher', 'bt'))
        ),
        h(
          'div',
          { class: 'wl-banner-text' },
          h('h3', {}, t.adventureTitle),
          h('p', {}, t.adventureBody),
          h('button', { class: 'wl-pill yellow', onclick: startAt(2) }, t.start, ' ', h('span', { class: 'arrow' }, '→'))
        )
      )
    );

    // 친구들을 만나요 (캐릭터가 하는 한국어 한마디)
    const lines = [
      ['kid1', HELLO, lang !== 'ko' ? t.helloMeaning : null],
      ['kid2', GREAT, lang !== 'ko' ? t.great : null],
      ['kid3', SLOW, lang !== 'ko' ? t.slowOk : null],
      ['teacher', GOOD, null],
    ];
    const friendSec = section(
      'wl-friends',
      'mint',
      title(t.friendsTitle),
      h('p', { class: 'wl-hint' }, t.friendsHint),
      h(
        'div',
        { class: 'wl-friend-grid' },
        lines.map(([id, line, meaning], k) =>
          h(
            'button',
            { class: 'wl-friend', onclick: () => say(line.ko, line.audio) },
            h('span', { class: `wl-avatar ${TILE[(k + 1) % TILE.length]}` }, charImg(c, id)),
            h('span', { class: 'wl-quote' }, ko(`“${line.ko}”`, 'wl-quote-ko'), meaning ? h('small', {}, meaning) : null),
            h('span', { class: 'wl-friend-foot' }, h('span', { class: 'emoji' }, '🔊'), h('span', { class: 'stars', 'aria-hidden': 'true' }, '★★★'))
          )
        )
      )
    );

    // 어디서나 배워요
    const anywhere = h(
      'section',
      { class: 'wl-anywhere' },
      svg(WAVE('currentColor'), 'wl-wave'),
      h(
        'div',
        { class: 'wl-wrap wl-anywhere-row' },
        charImg(c, 'kid3', 'wl-any-kid'),
        h(
          'div',
          { class: 'wl-any-text' },
          h('h2', { class: 'wl-title' }, t.anywhereTitle),
          h('p', {}, t.anywhereBody),
          h('div', { class: 'wl-devices', 'aria-hidden': 'true' }, h('span', { class: 'emoji' }, '📱'), h('span', { class: 'emoji' }, '💻'), h('span', { class: 'emoji' }, '🖥️'))
        ),
        h(
          'div',
          { class: 'wl-phone', 'aria-hidden': 'true' },
          h('span', { class: 'wl-phone-top' }),
          h('span', { class: 'wl-phone-sky' }, ko('안녕!')),
          h('span', { class: 'wl-phone-tiles' }, ['📖', '✏️', '🎒', '🏫'].map((e, k) => h('span', { class: `emoji ${TILE[k]}` }, e)))
        )
      )
    );

    const foot = footer([
      h('div', { class: 'wl-foot-brand' }, logo(() => go(lang)), h('p', {}, t.heroSub)),
      h(
        'nav',
        { class: 'wl-foot-col' },
        h('h3', {}, t.footTopics),
        topics.map((tp) =>
          tp.ready
            ? h('button', { onclick: () => go(`${lang}/${tp.id}/learn`) }, t.topics[tp.id])
            : h('span', { class: 'off' }, t.topics[tp.id])
        )
      ),
      h('nav', { class: 'wl-foot-col' }, h('h3', {}, t.footSteps), steps.map((s, k) => h('button', { onclick: startAt(k) }, `${k + 1}. ${s}`))),
      h(
        'nav',
        { class: 'wl-foot-col' },
        h('h3', {}, t.languages),
        languages.map((l) => h('button', { class: l.code === lang ? 'on' : '', lang: l.code, dir: l.dir, onclick: () => go(l.code) }, l.name))
      ),
    ]);

    return h('div', { class: 'wl' }, nav, h('main', {}, hero, badges, topicSec, wordSec, playSec, adventure, friendSec, anywhere), foot);
  }

  /** 활동 화면 배경: 구름 몇 개 + 아래쪽 언덕 */
  function backdrop() {
    return [
      ...[
        [4, 120, 1.1],
        [78, 90, 0.9],
        [60, 360, 0.7],
        [12, 520, 0.8],
      ].map(([x, y, s]) => {
        const el = svg(CLOUD, 'wl-cloud act-cloud');
        el.style.cssText = `--x:${x}%;--y:${y}px;--s:${s}`;
        return el;
      }),
      svg(HILLS, 'wl-hills act-hills'),
    ];
  }

  return { languageScreen, homeScreen, logo, backdrop };
}
