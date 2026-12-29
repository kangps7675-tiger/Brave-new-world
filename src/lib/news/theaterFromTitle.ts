import type { NewsTheater } from "@/lib/news/types";

/**
 * 제목 낱말로 전장을 고른다 — 여러 전장 목록에 함께 실린 세계면 피드(Reuters·WSJ·Fox 세계면 등)용.
 *
 * 같은 주소를 여러 전장에서 받는데 `dedupeFeedsByUrl`이 첫 전장만 남겨, 세계면 기사가 모두
 * 「중동」으로 찍혔다(우크라이나 FP-7 미사일, 세르비아 공장 폭발 등, 2026-12-23 재점검).
 * 제목에서 한 전장의 낱말만 가장 많이 나오면 그 전장, 비기거나 하나도 없으면 null을 돌려준다.
 * null이면 부르는 쪽이 global로 둔다.
 */
const HINTS: Array<{ theater: NewsTheater; re: RegExp }> = [
  {
    theater: "russia-ukraine",
    re: /\b(?:ukrain\w*|kyiv|kiev|kharkiv|odesa|odessa|donetsk|luhansk|zaporizh\w*|kherson|crimea\w*|pokrovsk|zelensky\w*|kremlin|putin|moscow|russia\w*|belarus\w*)\b|(?<![가-힣])(?:우크라|러시아|키이우|젤렌스키|푸틴)/gi,
  },
  {
    theater: "middle-east",
    // 한글은 앞 글자가 한글이면(«전쟁이란») 나라 이름이 아니다 — 조사·서술어에 붙은 «이란»을 거른다
    re: /\b(?:iran\w*|tehran|irgc|iraq\w*|baghdad|israel\w*|gaza|hamas|hezbollah|lebanon|beirut|syria\w*|yemen\w*|houthi\w*|hormuz|gulf|saudi\w*|kuwait\w*|qatar\w*|uae|emirat\w*|netanyahu|eisenkot|idf)\b|(?<![가-힣])(?:이란|이스라엘|가자|레바논|예멘|후티|호르무즈|이라크)/gi,
  },
  { theater: "china-taiwan", re: /\b(?:taiwan\w*|taipei|south china sea|pla|beijing|xi jinping)\b|(?<![가-힣])(?:대만|남중국해)/gi },
  { theater: "korea", re: /\b(?:north korea\w*|n\. korea\w*|south korea\w*|pyongyang|seoul|kim jong|dprk)\b|(?<![가-힣])(?:북한|한국|평양)/gi },
  { theater: "japan", re: /\b(?:japan\w*|tokyo|okinawa|senkaku)\b|(?<![가-힣])일본/gi },
  // «india\w*»는 Indianapolis·Indiana에도 걸렸다 — india·indian만 낱말 경계로 잡는다
  { theater: "south-asia", re: /\b(?:india|indian|pakistan\w*|bangladesh\w*|afghan\w*|kashmir|sri lanka\w*|nepal\w*)\b/gi },
  { theater: "africa", re: /\b(?:sudan\w*|ethiopia\w*|somalia\w*|sahel|mali|congo\w*|libya\w*|nigeria\w*)\b/gi },
];

export function theaterFromTitle(title: string): NewsTheater | null {
  let best: NewsTheater | null = null;
  let bestCount = 0;
  let tie = false;
  for (const hint of HINTS) {
    const count = (title.match(hint.re) ?? []).length;
    if (count > bestCount) {
      best = hint.theater;
      bestCount = count;
      tie = false;
    } else if (count > 0 && count === bestCount) {
      tie = true;
    }
  }
  return bestCount > 0 && !tie ? best : null;
}
