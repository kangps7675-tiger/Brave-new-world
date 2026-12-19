/**
 * 기계 번역이 반복해서 틀리는 낱말을 원문과 대조해 바로잡는다.
 *
 * 번역기에 낱말 하나만 넘기면 문맥을 잃는다. "9 outlets compared"(9개 매체가 같은 사건을
 * 다뤘다)가 "9개 매장 비교"가 되고, "Kingdom of the Netherlands"가 "네트워크 왕국"이 되는 식이다.
 * 그래서 원문(영어)에 그 낱말이 실제로 있는지 확인한 뒤에만, 그리고 그 낱말이 이 문맥에서
 * 뜻하는 쪽으로만 고친다(원문에 retail·store가 같이 있으면 매장은 매장이다).
 *
 * 고치는 일만 한다 — 없던 내용을 더하지 않고, 원문과 어긋나는 낱말은 그대로 둔다.
 */

type Rule = {
  /** 원문(영어)에 이 표현이 있을 때만 */
  source: RegExp;
  /** 원문이 이 표현도 갖고 있으면 손대지 않는다(다른 뜻으로 쓰인 경우) */
  unless?: RegExp;
  /** 번역문에 이미 이 표현이 있으면 손대지 않는다(약어를 한 번만 풀어 쓸 때) */
  skipIfTranslated?: RegExp;
  from: RegExp;
  to: string;
};

const RULES: readonly Rule[] = [
  {
    // outlets = 보도 매체. 유통·소매 기사(retail·store)가 아니면 매장이 아니다.
    source: /\boutlets?\b/i,
    unless: /\b(retail(?:er)?s?|stores?|shops?|malls?|restaurants?|branches)\b/i,
    from: /매장/g,
    to: "매체",
  },
  {
    // the Netherlands = 네덜란드. 네트워크(network) 기사가 아니면 네트워크 왕국이 아니다.
    source: /\bthe\s+Netherlands\b|\bNetherlands\b/,
    unless: /\bnetwork/i,
    from: /네트워크\s*왕국/g,
    to: "네덜란드 왕국",
  },
  {
    source: /\bthe\s+Netherlands\b|\bNetherlands\b/,
    unless: /\bnetwork/i,
    from: /네트워크(?!\s*왕국)/g,
    to: "네덜란드",
  },
  {
    // Turkey(국가) = 튀르키예. 칠면조(turkey, 새)와 구분한다.
    source: /\bTurkey\b/,
    from: /칠면조/g,
    to: "튀르키예",
  },
  {
    // Jordan(국가·인명 아닌 국가) = 요르단
    source: /\bJordan\b/,
    unless: /\bMichael\s+Jordan\b|\bJordan\s+(?:Peterson|Belfort)\b/i,
    from: /조던/g,
    to: "요르단",
  },
  {
    // 구글 번역은 러시아식 표기를 쓴다. 한국 표기는 우크라이나어 발음을 따른다(국립국어원 2022).
    source: /Київ|Киев|\bKyiv\b|\bKiev\b/i,
    from: /키예프/g,
    to: "키이우",
  },
  {
    source: /Чернігів|Чернигов|\bChernihiv\b|\bChernigov\b/i,
    from: /체르니히프|체르니고프/g,
    to: "체르니히우",
  },
  {
    source: /Харків|Харьков|\bKharkiv\b|\bKharkov\b/i,
    from: /하르키프|하리코프|하르코프/g,
    to: "하르키우",
  },
  {
    // DPR = 도네츠크인민공화국(러시아가 세운 점령지 행정 단위). 번역기가 DPRK(북한)로 읽어
    // "조선민주주의인민공화국(DPR)"으로 옮겼다(2026-12-17 심층 보고서, TASS 기사). 원문이 북한 기사이면 손대지 않는다.
    source: /\bDPR\b|Donetsk\s+People'?s\s+Republic|ДНР/,
    unless: /\bDPRK\b|\bKorea|Pyongyang|Democratic\s+People'?s\s+Republic/i,
    from: /(?:조선\s*)?민주주의\s*인민\s*공화국|북한/g,
    to: "도네츠크인민공화국",
  },
  {
    // 번역문에 DPR만 남았으면 처음 한 번 풀어 쓴다(약어는 처음 나올 때 뜻을 단다)
    source: /\bDPR\b/,
    unless: /\bDPRK\b|\bKorea|Pyongyang|Democratic\s+People'?s\s+Republic/i,
    skipIfTranslated: /도네츠크/,
    from: /(?<![A-Za-z(])DPR(?![A-Za-z)])/,
    to: "도네츠크인민공화국(DPR)",
  },
  {
    // LPR = 루한스크인민공화국. 라오스(Lao PDR)로 옮기는 일을 막는다.
    source: /\bLPR\b|Lu[hg]ansk\s+People'?s\s+Republic|ЛНР/,
    unless: /\bLaos?\b|\bLao\s+PDR\b/i,
    from: /라오스?\s*인민\s*(?:민주\s*)?공화국|라오스/g,
    to: "루한스크인민공화국",
  },
  {
    source: /\bLPR\b/,
    unless: /\bLaos?\b|\bLao\s+PDR\b/i,
    skipIfTranslated: /루한스크|루간스크/,
    from: /(?<![A-Za-z(])LPR(?![A-Za-z)])/,
    to: "루한스크인민공화국(LPR)",
  },
  {
    // 루간스크는 러시아어 발음. 한국 표기는 우크라이나어 발음을 따른다(키이우와 같은 원칙).
    source: /Луганськ|Луганск|\bLuhansk\b|\bLugansk\b|\bLPR\b/i,
    from: /루간스크/g,
    to: "루한스크",
  },
  {
    // 반응성 = 제트. 「реактивний БпЛА」(제트 드론)를 화학 용어처럼 옮긴다.
    source: /реактивн|\bjet[- ]powered\b/i,
    from: /반응성/g,
    to: "제트",
  },
  {
    // airstrike·missile strike = 공습. 노동자 파업(strike)과 구분한다.
    source: /\b(?:air\s?strikes?|missile\s+strikes?|drone\s+strikes?)\b/i,
    unless: /\b(?:workers?|union|labor|labour|wage)\b/i,
    from: /파업/g,
    to: "공습",
  },
  {
    // "urges X to …" → "…할 것을 촉구한다" 직역투를 "…하도록 촉구한다"로
    source: /[A-Za-z]/,
    from: /할 것을\s*(촉구|요구|권고|주문)/g,
    to: "하도록 $1",
  },
  {
    // "on/about …" → "…에 관한" 번역체를 "…에 대한"으로
    source: /[A-Za-z]/,
    from: /에 관한/g,
    to: "에 대한",
  },
  {
    // "in/for …" → "…에 있어서" 번역체를 "…에서"로
    source: /[A-Za-z]/,
    from: /에 있어서/g,
    to: "에서",
  },
  {
    // 과도한 피동 "~되어졌다" → "~되었다"
    source: /[A-Za-z]/,
    from: /되어졌(다|고|으며|어|습니다)/g,
    to: "되었$1",
  },
  {
    source: /[A-Za-z]/,
    from: /되어집니다/g,
    to: "됩니다",
  },
  {
    source: /[A-Za-z]/,
    from: /되어진/g,
    to: "된",
  },
];

/** 한국어 번역문에서 흔한 오역만 원문과 대조해 바로잡는다. 고칠 것이 없으면 받은 글을 그대로 돌려준다. */
export function fixKoreanTranslation(source: string, translated: string): string {
  const src = source ?? "";
  const ko = translated ?? "";
  if (!src.trim() || !ko.trim() || !/[가-힣]/.test(ko)) return translated;
  let out = ko;
  for (const rule of RULES) {
    if (!rule.source.test(src)) continue;
    if (rule.unless?.test(src)) continue;
    if (rule.skipIfTranslated?.test(out)) continue;
    out = out.replace(rule.from, rule.to);
  }
  return out;
}
