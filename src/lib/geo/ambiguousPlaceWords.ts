/**
 * 흔한 낱말과 철자가 같은 지명. 같은 글에 그 지역 단서가 있을 때만 지명으로 읽는다.
 *
 * 2026-12-26 점검: 미얀마 기사의 「tyre」(영국식 철자의 타이어)가 레바논 티레(Tyre)로 읽혀 핀이 레바논에 찍혔다.
 * 아랍어 「صور」도 티레이면서 「사진들」이라는 흔한 낱말이다. 「Kalashnikov」는 소총 이름으로 더 자주 나오고,
 * 「bandar」는 말레이·인도네시아어로 「항구 도시」다(Bandar Seri Begawan·Bandar Lampung).
 * 단서가 없으면 지명으로 치지 않는다 — 핀을 못 찍는 쪽이 엉뚱한 나라에 찍는 쪽보다 낫다.
 */

const LEBANON_CUE =
  /\b(?:leban\w*|hezbollah|hizbollah|hizbullah|litani|nabatieh|nabatiyeh|sidon|saida|beirut|unifil|israel\w*|idf|south(?:ern)?\s+lebanon)\b|레바논|헤즈볼라|이스라엘|베이루트|لبنان|حزب\s*الله|الجنوب\s*اللبناني|إسرائيل/i;
const IRAN_CUE = /\b(?:iran\w*|hormuz|hormozgan|persian\s+gulf|irgc|tehran|abbas)\b|이란|호르무즈|ایران|هرمز|إيران/i;
const IZHEVSK_CUE = /\b(?:izhevsk|udmurt\w*|kalashnikov\s+(?:concern|group))\b|이젭스크|ижевск|удмурт|концерн/i;

/** 정규화한 별칭(소문자) → 같은 글에 있어야 하는 단서 */
const CONTEXT_REQUIRED: ReadonlyMap<string, RegExp> = new Map([
  ["tyre", LEBANON_CUE],
  ["صور", LEBANON_CUE],
  ["bandar", IRAN_CUE],
  ["kalashnikov", IZHEVSK_CUE],
]);

/** 단서가 있어야 지명으로 읽는 별칭인가 */
export function isContextRequiredPlaceWord(alias: string): boolean {
  return CONTEXT_REQUIRED.has(alias.trim().toLowerCase());
}

/**
 * 이 별칭을 이 글에서 지명으로 읽어도 되는가. 흔한 낱말이 아닌 별칭은 언제나 true.
 * `text`는 별칭이 나온 글 전체(제목+요약)다.
 */
export function placeWordAllowed(alias: string, text: string): boolean {
  const cue = CONTEXT_REQUIRED.get(alias.trim().toLowerCase());
  return cue ? cue.test(text) : true;
}
