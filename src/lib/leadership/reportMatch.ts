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
  kp: ["north korea", "north korean", "pyongyang", "dprk", "북한"],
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
  tw: ["taiwan", "taiwanese", "taipei", "대만", "타이완"],
  br: ["brazil", "brazilian", "brasilia", "브라질"],
  ar: ["argentina", "argentine", "buenos aires", "아르헨티나"],
  ve: ["venezuela", "venezuelan", "caracas", "베네수엘라"],
  co: ["colombia", "colombian", "bogota", "콜롬비아"],
  pk: ["pakistan", "pakistani", "islamabad", "파키스탄"],
  bd: ["bangladesh", "bangladeshi", "dhaka", "방글라데시"],
  lk: ["sri lanka", "sri lankan", "colombo", "스리랑카"],
  id: ["indonesia", "indonesian", "jakarta", "인도네시아"],
  vn: ["vietnam", "vietnamese", "hanoi", "베트남"],
  ph: ["philippines", "philippine", "filipino", "manila", "필리핀"],
  th: ["thailand", "thai", "bangkok", "태국"],
  by: ["belarus", "belarusian", "minsk", "벨라루스"],
  kz: ["kazakhstan", "kazakh", "astana", "카자흐스탄"],
  uz: ["uzbekistan", "uzbek", "tashkent", "우즈베키스탄"],
  az: ["azerbaijan", "azerbaijani", "baku", "아제르바이잔"],
  am: ["armenia", "armenian", "yerevan", "아르메니아"],
  ua: ["ukraine", "ukrainian", "kyiv", "우크라이나"],
  pl: ["poland", "polish", "warsaw", "폴란드"],
  ro: ["romania", "romanian", "bucharest", "루마니아"],
  cz: ["czechia", "czech", "prague", "체코"],
  hu: ["hungary", "hungarian", "budapest", "헝가리"],
  sk: ["slovakia", "slovak", "bratislava", "슬로바키아"],
  bg: ["bulgaria", "bulgarian", "불가리아"],
  ee: ["estonia", "estonian", "tallinn", "에스토니아"],
  lv: ["latvia", "latvian", "riga", "라트비아"],
  lt: ["lithuania", "lithuanian", "vilnius", "리투아니아"],
  rs: ["serbia", "serbian", "belgrade", "세르비아"],
  it: ["italy", "italian", "rome", "이탈리아"],
  es: ["spain", "spanish", "madrid", "스페인"],
  pt: ["portugal", "portuguese", "lisbon", "포르투갈"],
  gr: ["greece", "greek", "athens", "그리스"],
  fi: ["finland", "finnish", "helsinki", "핀란드"],
  se: ["sweden", "swedish", "stockholm", "스웨덴"],
  no: ["norway", "norwegian", "oslo", "노르웨이"],
  dk: ["denmark", "danish", "copenhagen", "덴마크"],
  is: ["iceland", "icelandic", "reykjavik", "아이슬란드"],
  nl: ["netherlands", "dutch", "the hague", "네덜란드"],
  be: ["belgium", "belgian", "brussels", "벨기에"],
  ch: ["switzerland", "swiss", "bern", "스위스"],
  at: ["austria", "austrian", "vienna", "오스트리아"],
  ie: ["ireland", "irish", "dublin", "아일랜드"],
  lu: ["luxembourg", "룩셈부르크"],
  hr: ["croatia", "croatian", "zagreb", "크로아티아"],
  si: ["slovenia", "slovenian", "ljubljana", "슬로베니아"],
  md: ["moldova", "moldovan", "chisinau", "몰도바"],
  al: ["albania", "albanian", "tirana", "알바니아"],
  ba: ["bosnia", "bosnian", "sarajevo", "보스니아"],
  mk: ["north macedonia", "macedonian", "skopje", "북마케도니아"],
  me: ["montenegro", "montenegrin", "podgorica", "몬테네그로"],
  un: ["united nations", "u.n.", "un secretariat", "유엔"],
  iaea: ["iaea", "international atomic energy agency", "국제원자력기구"],
  eu: ["european union", "european commission", "european council", "eeas", "유럽연합"],
  opec: ["opec", "오펙", "석유수출국기구"],
  imf: ["imf", "international monetary fund", "국제통화기금"],
  imo: ["imo", "international maritime organization", "국제해사기구"],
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
