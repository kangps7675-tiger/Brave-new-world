import type { CountryId, Leader, LeadershipFeedItem } from "./types";
import { matchLeaderText, normalizeText } from "./trends";

/**
 * 보고서 제목을 인물·나라에 잇는다.
 *  - 인물: 제목에 그 사람 이름이 있으면(직책만 나온 것은 제외) 그 사람의 근거 보고서
 *  - 나라: 제목에 그 나라 이름이나 형용사("Russian")가 있으면 그 나라 조직 동향 보고서
 */
const COUNTRY_TERMS: Record<CountryId, string[]> = {
  us: ["united states", "u.s.", "american", "pentagon", "washington"],
  kr: ["south korea", "south korean", "seoul", "한국"],
  jp: ["japan", "japanese", "tokyo", "일본"],
  cn: ["china", "chinese", "beijing", "pla", "prc", "ccp", "중국"],
  ru: ["russia", "russian", "kremlin", "moscow", "러시아"],
  ir: ["iran", "iranian", "tehran", "irgc", "이란"],
  il: ["israel", "israeli", "idf", "이스라엘"],
  sa: ["saudi", "riyadh", "사우디"],
  ae: ["uae", "emirates", "emirati", "abu dhabi", "아랍에미리트"],
  tr: ["turkey", "türkiye", "turkish", "ankara", "튀르키예"],
  in: ["india", "indian", "new delhi", "인도"],
  uk: ["britain", "british", "united kingdom", "uk ", "london", "영국"],
  fr: ["france", "french", "paris", "프랑스"],
  de: ["germany", "german", "berlin", "독일"],
  nato: ["nato", "나토"],
};

function includesWord(haystack: string, term: string): boolean {
  if (/^[a-z0-9. ]+$/.test(term)) {
    const escaped = term.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(haystack);
  }
  return haystack.includes(term);
}

export function reportMentionsCountry(title: string, country: CountryId): boolean {
  const haystack = normalizeText(title);
  return COUNTRY_TERMS[country].some((term) => includesWord(haystack, term));
}

export type LeaderReports = {
  /** 제목에 이름이 나온 보고서 */
  byName: LeadershipFeedItem[];
  /** 이름은 없지만 그 나라 조직·인사를 다룬 보고서 */
  byCountry: LeadershipFeedItem[];
};

export function reportsForLeader(leader: Leader, reports: readonly LeadershipFeedItem[], limit = 4): LeaderReports {
  const byName: LeadershipFeedItem[] = [];
  const byCountry: LeadershipFeedItem[] = [];
  for (const item of reports) {
    if (item.kind !== "report") continue;
    if (matchLeaderText(item.title, leader) === "name") byName.push(item);
    else if (reportMentionsCountry(item.title, leader.country)) byCountry.push(item);
  }
  return { byName: byName.slice(0, limit), byCountry: byCountry.slice(0, limit) };
}
