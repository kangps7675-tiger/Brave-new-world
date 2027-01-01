/**
 * 전선 속보 중 «도시가 넘어갔다»는 제목을 가린다.
 *
 * 점령·탈환·captured는 이미 전선 낱말이라 경보(심각도 4)가 되지만, «Pokrovsk falls to Russian forces»,
 * «러시아군 포크로우스크 함락», «claims full control of …»는 그 낱말이 없어 경보 밖이었다.
 * 제목이 함락을 말하고, 제목·본문에 무장 세력·전선 낱말이 같이 있어야 하며, 시장·교도소·회사 같은 다른 뜻이면 뺀다.
 * 아직 안 일어난 말(could fall, 경고·우려·가능성)과 미확인 카더라는 경보로 올리지 않는다.
 */

/** 함락·장악 동사 — 제목에서만 찾는다 */
const FALL_TITLE_RE = new RegExp(
  [
    String.raw`\b(?:falls?|fell|fallen)\s+to\b`,
    String.raw`\b(?:takes?|took|taken|claims?|claimed|seiz(?:es|ed|ing)?|gains?|gained|assum(?:es|ed|ing))\s+(?:full\s+|complete\s+|total\s+|effective\s+|sole\s+)?control\s+of\b`,
    String.raw`\b(?:overr[ua]n|overrun|overrunning)\b`,
    String.raw`\b(?:city|town|village|capital|stronghold)\s+(?:has\s+|have\s+)?(?:falls?|fell|fallen)\b`,
    String.raw`\b(?:falls?|fell|fallen)\s+(?:into|under)\s+(?:the\s+)?(?:hands|control)\b`,
    String.raw`함락|(?:완전|전면|전체)\s?(?:장악|통제)|손에\s?넘어(?:갔|가|간)`,
  ].join("|"),
  "i",
);

/** 대문자로 시작하는 지명이 뒤따르는 «Fall of Pokrovsk» — 대소문자를 구분해야 해서 따로 둔다 */
const FALL_OF_PLACE_RE = /\b(?:The\s+)?[Ff]all\s+of\s+(?:the\s+(?:city|town|village)\s+of\s+)?\p{Lu}[\p{L}'’-]{2,}/u;

/** 무장 세력·전선 맥락 — 제목 또는 본문 */
const FRONT_CONTEXT_RE =
  /\b(?:forces?|troops?|army|armed\s+forces|militar(?:y|ies)|rebels?|insurgents?|militants?|fighters?|brigades?|battalions?|offensive|front[\s-]?lines?|war|junta|rsf|rapid\s+support|m23|hamas|houthis?|taliban|isis|hts|idf|wagner|marines|soldiers?|garrison|paramilitar\w*|separatists?|gangs?|russia(?:n)?|ukrain(?:e|ian)|israel(?:i)?|syria(?:n)?|sudan(?:ese)?|myanmar|congo|gaza|lebanon|yemen|ethiopia(?:n)?|somalia|mali|burkina|haiti)\b|러시아군|우크라이나군|우크라군|정부군|반군|민병대|무장\s?세력|무장대|전선|공세|병력|전투|교전|부대|주둔/i;

/** 시장·교도소·기업·스포츠처럼 도시 함락이 아닌 뜻 — 제목 기준 */
const OTHER_MEANING_RE =
  /\b(?:stocks?|shares?|prices?|index|indices|yields?|rates?|dollar|euro|yen|oil|crude|bitcoin|gold|inflation|market|markets|earnings|revenue|sales|ratings?|poll|polls|approval|temperatures?|prison|jail|riot|stadium|plane|aircraft|ship|vessel|company|board|party|parliament|senate|congress|server|network|account|narrative|ball|game|match|club|team|league|shop|store|stakes?|assets?|bank|firm|pipeline|port|airline|bid|deal|acquisition|takeover|merger|brand)\b|\d\s?%|주가|증시|금리|환율|유가|지수|교도소|감옥|구단|경기/i;

/** 아직 안 일어났거나 가정·미확인인 제목 */
const NOT_YET_RE =
  /\b(?:will|would|could|may|might|plans? to|prepares? to|threatens?|vows?|warns?|fears?|feared|possible|alleged|unconfirmed|rumou?rs?|analysis|explainer|what\s?if|risks?)\b|예고|위협|경고|우려|가능성|추정|미확인|분석|전망/i;

/**
 * 제목이 전선의 도시 함락·장악을 말하는가.
 * @param title 제목(원문이든 번역이든)
 * @param blob 본문(제목이 섞여 있어도 된다) — 무장 세력·전선 맥락을 찾는 데만 쓴다
 */
export function isCityFallText(title: string, blob: string = title): boolean {
  const t = title.replace(/\s+/g, " ").trim();
  if (!t) return false;
  if (NOT_YET_RE.test(t) || OTHER_MEANING_RE.test(t)) return false;
  if (!FALL_TITLE_RE.test(t) && !FALL_OF_PLACE_RE.test(t)) return false;
  return FRONT_CONTEXT_RE.test(`${t} ${blob}`);
}
