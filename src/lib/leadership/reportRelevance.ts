import type { CountryId } from "./types";
import { reportMentionsCountry } from "./reportMatch";

/**
 * CRS 보고서 가운데 「나라의 조직·인물 동향」을 다룬 것만 남긴다.
 *
 * CRS 제목은 "Iran: Politics, Gulf Security" 처럼 포괄적이라 제목 낱말만으로는 못 가린다.
 * 그래서 두 단계로 본다.
 *  1) 제목에 추적하는 나라 이름이 있는 보고서만 후보로 삼는다(상세 요청을 아끼려는 것이다).
 *  2) 후보의 요약+제목에서 인사·지휘부·정부 조직을 말하는 낱말이 서로 다른 것으로 둘 이상 나와야 남긴다.
 *     낱말 하나만 우연히 걸린 보고서는 버린다.
 */

const COUNTRIES: readonly CountryId[] = ["us", "kr", "kp", "jp", "cn", "ru", "ir", "il", "sa", "ae", "tr", "in", "uk", "fr", "de", "nato", "tw", "br", "ar", "ve", "co", "pk", "bd", "lk", "id", "vn", "ph", "th", "by", "kz", "uz", "az", "am", "ua", "pl", "ro", "cz", "hu", "sk", "bg", "ee", "lv", "lt", "rs", "it", "es", "pt", "gr", "fi", "se", "no", "dk", "is", "nl", "be", "ch", "at", "ie", "lu", "hr", "si", "md", "al", "ba", "mk", "me", "un", "iaea", "eu", "opec", "imf", "imo"];

const TERMS: readonly RegExp[] = [
  /\bleadership\b/i,
  /\bsuccession\b|\bsuccessor\b/i,
  /\bappoint\w*|\bnominat\w+/i,
  /\breshuffle\w*|\bshake-?up\b|\bpurge[sd]?\b/i,
  /\bcabinet\b|\bpolitburo\b|\bcentral military commission\b|\bsupreme leader\b/i,
  /\bchain of command\b|\bcommand structure\b|\bcommand and control\b|\bgeneral staff\b|\bhigh command\b/i,
  /\bcivil-military\b/i,
  /\breorgani[sz]\w+|\brestructur\w+|\bmilitary reform\w*/i,
  /\bministry of (?:defen[cs]e|foreign affairs|state security|interior)\b|\bdefen[cs]e ministry\b/i,
  /\bgovernment structure\b|\bpolitical system\b|\bdecision-?making\b|\bpower struggle\b/i,
  /\bintelligence (?:services|agencies|chiefs?)\b|\bsecurity services\b/i,
  /\bnational security council\b|\bnational security (?:adviser|advisor)\b/i,
];

/** 제목에 추적하는 나라가 있는가. 있으면 그 나라 id 목록을 돌려준다 */
export function countriesInTitle(title: string): CountryId[] {
  return COUNTRIES.filter((country) => reportMentionsCountry(title, country));
}

/** 후보 보고서가 인사·조직 동향을 다루는가. 서로 다른 낱말이 둘 이상이어야 한다 */
export function isLeadershipReport(title: string, summary = ""): boolean {
  const text = `${title} ${summary}`;
  let hits = 0;
  for (const term of TERMS) if (term.test(text)) hits += 1;
  return hits >= 2;
}
