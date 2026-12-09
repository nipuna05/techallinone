// Tiny dependency-free language detector (script ranges + stop-word scoring). Good enough to split feed items by language.
const SCRIPTS = [
  ['ja', /[぀-ヿ]/g], ['ko', /[가-힯]/g], ['zh', /[一-鿿]/g], ['ru', /[Ѐ-ӿ]/g],
  ['ar', /[؀-ۿ]/g], ['th', /[฀-๿]/g], ['he', /[֐-׿]/g], ['hi', /[ऀ-ॿ]/g], ['el', /[Ͱ-Ͽ]/g],
];
const STOP = {
  en: 'the and to of in is for with that on you are this it as be your was have from not can will an at by or we how what',
  es: 'el la de que y en los las un una para con por es del se al lo como más pero sus este esta también cómo',
  pt: 'o a de que e do da em um para com não uma os as no na é dos por mais como mas foi são também você',
  fr: 'le la les de des et en un une pour que dans est du sur pas au avec qui sont ce cette plus vous nous',
  de: 'der die und das ist nicht mit den von zu für auf ein eine dem sich auch es wie wird sie ich aber',
  it: 'il di che e la per un una con non del sono le della gli come più anche ma questo nel alla',
  id: 'yang dan di untuk dengan ini itu dari pada adalah ke tidak akan atau juga dalam anda kita bisa',
  tr: 'ver bir bu için ile da çok olarak gibi daha ne ama de en olan kadar sonra',
  nl: 'de het een van en ik te dat voor met niet zijn op je als maar ook naar bij',
  pl: 'i w nie na się do że jest z to dla jak po od ale tak czy',
  vi: 'và của là có cho một các những trong được với không để này khi',
};
const SETS = Object.fromEntries(Object.entries(STOP).map(([k, v]) => [k, new Set(v.split(' '))]));
const HINTS = [['es', /[ñ¿¡]/g, 3], ['pt', /[ãõ]/g, 3], ['de', /[ßäöü]/g, 2], ['tr', /[ğşı]/g, 3], ['fr', /[àâçèêëîôûœ]/g, 1.5], ['vi', /[ạảấầẩẫậắằẳẵặẹẻẽếềểễệịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹđ]/g, 3], ['pl', /[ąćęłńóśźż]/g, 3]];

export function detectLang(text) {
  const s = String(text || '').slice(0, 600), letters = (s.match(/\p{L}/gu) || []).length;
  if (letters < 12) return 'en';
  for (const [code, rx] of SCRIPTS) if ((s.match(rx) || []).length / letters > 0.3) return code;
  const words = s.toLowerCase().match(/\p{L}+/gu) || [], score = {};
  for (const w of words) for (const k in SETS) if (SETS[k].has(w)) score[k] = (score[k] || 0) + 1;
  const low = s.toLowerCase();
  for (const [k, rx, w] of HINTS) { const n = (low.match(rx) || []).length; if (n) score[k] = (score[k] || 0) + n * w; }
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return 'en';
  const [best, bs] = ranked[0], en = score.en || 0;
  return best !== 'en' && bs >= 3 && bs > en * 1.3 ? best : 'en';
}
