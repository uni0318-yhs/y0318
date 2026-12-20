// 학부모용 링크: 번역한 통신문을 주소(# 뒤)에 압축해 담습니다.
// - 서버가 없어서 내용이 링크 안에 들어 있어요. # 뒤의 글은 인터넷 주소를 열 때 서버로 보내지지 않습니다.
// - "선생님께" 메모(teacher_notes)는 넣지 않습니다.

const SITE = new URL('./', location.href.split('#')[0]).href; // 예: https://uni0318-yhs.github.io/y0318/

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromBase64Url(text) {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

/** 번역 결과(d)를 학부모용 링크로 만듭니다. */
export async function noticeLink(langCode, d) {
  const packed = {
    v: 1,
    l: langCode,
    t: d.title,
    tk: d.title_ko,
    il: d.important_label || '',
    kp: (d.key_points || []).map((p) => [p.ko, p.translated]),
    b: d.blocks.map((b) => [b.kind, b.ko, b.translated]),
    d: d.disclaimer,
  };
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(packed)), new CompressionStream('deflate-raw'));
  return `${SITE}#/n/${toBase64Url(bytes)}`;
}

/** 링크(# 뒤 글)를 다시 통신문으로 풉니다. */
export async function readNoticeLink(payload) {
  const json = new TextDecoder().decode(await pipe(fromBase64Url(payload), new DecompressionStream('deflate-raw')));
  const p = JSON.parse(json);
  if (p.v !== 1) throw new Error('unsupported');
  return {
    lang: p.l,
    d: {
      title: p.t,
      title_ko: p.tk,
      important_label: p.il,
      key_points: p.kp.map(([ko, translated]) => ({ ko, translated })),
      blocks: p.b.map(([kind, ko, translated]) => ({ kind, ko, translated })),
      disclaimer: p.d,
    },
  };
}

// 학부모 화면과 링크 안내에 쓰는 짧은 말 (16개 언어)
export const NOTICE_UI = {
  en: { notice: 'School notice', show: 'Show Korean original', hide: 'Hide Korean original', print: 'Print' },
  'zh-Hans': { notice: '学校通知', show: '显示韩语原文', hide: '隐藏韩语原文', print: '打印' },
  'zh-Hant': { notice: '學校通知', show: '顯示韓語原文', hide: '隱藏韓語原文', print: '列印' },
  vi: { notice: 'Thông báo của nhà trường', show: 'Xem bản gốc tiếng Hàn', hide: 'Ẩn bản gốc tiếng Hàn', print: 'In' },
  ar: { notice: 'إشعار من المدرسة', show: 'عرض النص الكوري الأصلي', hide: 'إخفاء النص الكوري الأصلي', print: 'طباعة' },
  ur: { notice: 'اسکول کا نوٹس', show: 'اصل کوریائی متن دیکھیں', hide: 'اصل کوریائی متن چھپائیں', print: 'پرنٹ' },
  ru: { notice: 'Объявление школы', show: 'Показать оригинал на корейском', hide: 'Скрыть оригинал на корейском', print: 'Печать' },
  mn: { notice: 'Сургуулийн мэдэгдэл', show: 'Солонгос эх хувийг харах', hide: 'Солонгос эх хувийг нуух', print: 'Хэвлэх' },
  uz: { notice: 'Maktab xabarnomasi', show: 'Koreyscha asl matnni koʻrish', hide: 'Koreyscha asl matnni yashirish', print: 'Chop etish' },
  th: { notice: 'ประกาศจากโรงเรียน', show: 'ดูต้นฉบับภาษาเกาหลี', hide: 'ซ่อนต้นฉบับภาษาเกาหลี', print: 'พิมพ์' },
  ja: { notice: '学校からのお知らせ', show: '韓国語の原文を見る', hide: '韓国語の原文を隠す', print: '印刷' },
  tl: { notice: 'Abiso ng paaralan', show: 'Tingnan ang orihinal na Korean', hide: 'Itago ang orihinal na Korean', print: 'I-print' },
  id: { notice: 'Pemberitahuan sekolah', show: 'Lihat teks asli bahasa Korea', hide: 'Sembunyikan teks asli bahasa Korea', print: 'Cetak' },
  km: { notice: 'សេចក្តីជូនដំណឹងពីសាលា', show: 'មើលអត្ថបទដើមជាភាសាកូរ៉េ', hide: 'លាក់អត្ថបទដើមជាភាសាកូរ៉េ', print: 'បោះពុម្ព' },
  ne: { notice: 'विद्यालयको सूचना', show: 'कोरियाली मूल पाठ हेर्नुहोस्', hide: 'कोरियाली मूल पाठ लुकाउनुहोस्', print: 'प्रिन्ट' },
  kk: { notice: 'Мектеп хабарландыруы', show: 'Корей тіліндегі түпнұсқаны көру', hide: 'Корей тіліндегі түпнұсқаны жасыру', print: 'Басып шығару' },
};
