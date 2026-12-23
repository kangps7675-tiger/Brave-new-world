import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { regionMismatch } from "@/lib/officialDocs/strictMatch";
import type { StackItem } from "@/lib/incidentStack/build";
import { detectBisExportControl, type BisExportControlSignal } from "@/lib/bisExportControl";
import { loadDodContractsFeed } from "@/lib/dodContracts";
import { loadUnscIaeaFeed } from "@/lib/unscIaea";
import {
  dodContractAwardToOfficialRecord,
  dodContractDayToOfficialRecord,
  unscIaeaItemToOfficialRecord,
} from "@/lib/dodUnscIa4";

/**
 * 1차 공식 원문 피드 — 키 없이 무료로 읽는 세 출처(연방관보·OFAC·미 국방부)를 한 모양으로 모은다.
 *
 *  - Federal Register API: 외교·국방·재무·상무·국토안보부 문서(제재·수출통제·관세·공역/해역).
 *  - OFAC Recent Actions: 제재 지정·해제·일반허가. 표지 HTML에서 목록을 읽고 상위 몇 건은 본문 발췌를 따로 읽는다.
 *  - DoD(wargov) RSS: 국방부 보도자료·보도. 계약·무기 조달 공고가 여기로 올라온다.
 *
 * 출처 하나가 죽어도 나머지로 계속하고, 받은 것이 없으면 빈 목록을 돌려준다. 없는 문서를 지어내지 않는다.
 */

export type OfficialTier = 1 | 2 | 3;
export type OfficialSourceId =
  | "federal-register"
  | "ofac"
  | "dod"
  | "sec"
  | "dsca"
  | "dod-contracts"
  | "unsc"
  | "iaea"
  /** `/api/official-docs`의 다른 정부·기관 원문(백악관·연준·의회 등)을 A4 창에 옮긴 것 */
  | "official";

/**
 * 군사 하드 급보 — 같은 A4 양식 안에 군사 보고서 머리말·인장·미디어·작전지역 이동을 얹는 표시.
 * `OfficialRecordA4Modal`이 이 값이 있는 문서만 군사 급보 머리말로 그린다.
 */
export type OfficialHardFlashInfo = {
  kind: "military-hard";
  /** 당사자(교군·국방부) 발표 — 「당사자 성명 · 독립 교차확인 대기」 붉은 인장 */
  partyStatement: boolean;
  /** 분류기가 잡은 근거 낱말 */
  hits: string[];
  /** 검증된 지명 사전(`lib/geo/gazetteer`)에서 온 작전·교전지역 좌표. 없으면 없다 */
  operationLocation?: {
    placeId: string;
    nameKo: string;
    nameEn: string;
    lat: number;
    lng: number;
    precision: "city" | "region" | "country";
  };
};

export type OfficialRecord = {
  id: string;
  docNumber: string;
  agency: string;
  /** 출처 표기 — Federal Register / U.S. Treasury OFAC / U.S. DoD */
  source: string;
  sourceId: OfficialSourceId;
  publishedAt: string;
  tier: OfficialTier;
  /** importanceTier와 같은 값 — 분류 이름으로 읽는 쪽을 위해 함께 싣는다 */
  importanceTier: OfficialTier;
  title: string;
  summary: string;
  /** 원문 발췌. 발행처가 준 글이 없으면 빈 문자열 */
  excerpt: string;
  sourceUrl: string;
  /** ISO 3166-1 alpha-2 국가 코드 */
  countries: string[];
  matchedKeywords: string[];
  /** BIS(상무부 산업안보국) 수출통제·Entity List 문서면 판별 결과를 함께 싣는다 */
  bisExportControl?: BisExportControlSignal;
  /** 급한 항목(무기·탄약·방공 계약, 안보리 제재·휴전·핵, IAEA 핵시설·사찰)이면 켠다. 정렬에만 쓴다 */
  urgent?: boolean;
  /** 발행처 피드가 준 공식 사진·영상 주소(https만). 없으면 없다 */
  mediaUrl?: string;
  mediaType?: "image" | "video";
  mediaThumbUrl?: string;
  /** DoD 계약 문단에 나온 상장 방산주 티커(LMT·RTX·NOC·GD·BA·HII 등) */
  tickers?: string[];
  /** 군사 하드 급보면 군사 보고서 머리말·인장·미디어·작전지역 이동을 같은 A4 틀 안에 얹는다 */
  hardFlash?: OfficialHardFlashInfo;
};

export type OfficialClassification = {
  importanceTier: OfficialTier;
  matchedKeywords: string[];
  countries: string[];
  bisExportControl?: BisExportControlSignal;
};

export type OfficialSourceStatus = {
  id: OfficialSourceId;
  name: string;
  ok: boolean;
  count: number;
  error?: string;
};

export type OfficialRecordsPayload = {
  ok: boolean;
  fetchedAt: string;
  records: OfficialRecord[];
  sources: OfficialSourceStatus[];
};

export const OFFICIAL_SOURCE_NAME: Record<OfficialSourceId, string> = {
  "federal-register": "Federal Register",
  ofac: "U.S. Treasury OFAC",
  dod: "U.S. DoD",
  sec: "SEC EDGAR",
  dsca: "US Arms Sales Notices",
  "dod-contracts": "U.S. DoD Contracts",
  unsc: "UN Security Council",
  iaea: "IAEA",
  official: "Official Release",
};

/* ── 국가 이름 → ISO2 ─────────────────────────────────────────── */

type CountryEntry = readonly [iso: string, pattern: string];

/**
 * 긴 이름을 먼저 소비하도록 남수단을 수단보다 앞에 둔다.
 * 문서 전체에 한 번씩 훑어 이미 잡힌 나라 이름은 지워, "South Sudan"이 SD와 SS에 둘 다 붙지 않게 한다.
 */
const COUNTRY_ENTRIES: readonly CountryEntry[] = [
  ["SS", "south sudan(?:ese)?"],
  ["KP", "north korea(?:n)?|dprk|democratic people's republic of korea|pyongyang"],
  ["KR", "south korea(?:n)?|republic of korea"],
  ["JP", "japan(?:ese)?|tokyo"],
  ["RU", "russia(?:n)?|russian federation|kremlin|moscow"],
  ["CN", "china|chinese|people's republic of china|beijing|prc"],
  ["TW", "taiwan(?:ese)?|taipei"],
  ["HK", "hong kong"],
  ["UA", "ukraine|ukrainian|kyiv|kiev"],
  ["IR", "iran(?:ian)?|tehran"],
  ["IQ", "iraq(?:i)?"],
  ["SY", "syria(?:n)?|damascus"],
  ["IL", "israel(?:i)?|jerusalem"],
  ["PS", "palestin(?:e|ian|ians)|gaza(?:n)?|west bank"],
  ["LB", "lebanon|lebanese|beirut"],
  ["YE", "yemen(?:i)?|houthi(?:s)?"],
  ["SA", "saudi(?: arabia| arabian)?"],
  ["AE", "united arab emirates|emirati(?:s)?|uae"],
  ["QA", "qatar(?:i)?"],
  ["KW", "kuwait(?:i)?"],
  ["BH", "bahrain(?:i)?"],
  ["OM", "oman(?:i)?"],
  ["JO", "jordan(?:ian)?"],
  ["EG", "egypt(?:ian)?"],
  ["LY", "libya(?:n)?"],
  ["SD", "sudan(?:ese)?"],
  ["ET", "ethiopia(?:n)?"],
  ["ER", "eritrea(?:n)?"],
  ["SO", "somalia|somali(?:s)?"],
  ["ML", "mali|malian"],
  ["NE", "niger"],
  ["BF", "burkina faso"],
  ["TD", "chad(?:ian)?"],
  ["CD", "democratic republic of the congo|drc|congo-kinshasa"],
  ["CG", "republic of the congo|congo-brazzaville"],
  ["CF", "central african republic"],
  ["GA", "gabon(?:ese)?"],
  ["GQ", "equatorial guinea"],
  ["CM", "cameroon(?:ian)?"],
  ["CI", "c[oô]te d'ivoire|cote d'ivoire|ivory coast"],
  ["SN", "senegal(?:ese)?"],
  ["GH", "ghana(?:ian)?"],
  ["NG", "nigeria(?:n)?"],
  ["KE", "kenya|kenyan"],
  ["UG", "uganda|ugandan"],
  ["TZ", "tanzania(?:n)?"],
  ["RW", "rwanda|rwandan"],
  ["BI", "burundi|burundian"],
  ["MZ", "mozambique|mozambican"],
  ["ZW", "zimbabwe(?:an)?"],
  ["ZA", "south africa(?:n)?"],
  ["ZM", "zambia|zambian"],
  ["MW", "malawi|malawian"],
  ["MG", "madagascar"],
  ["AO", "angola|angolan"],
  ["NA", "namibia|namibian"],
  ["BW", "botswana"],
  ["LR", "liberia|liberian"],
  ["SL", "sierra leone"],
  ["GN", "guinea|guinean"],
  ["MR", "mauritania|mauritanian"],
  ["DZ", "algeria|algerian"],
  ["MA", "morocco|moroccan"],
  ["TN", "tunisia|tunisian"],
  ["TR", "t[uü]rkiye|turkey|turkish"],
  ["GR", "greece|greek"],
  ["CY", "cyprus|cypriot"],
  ["GE", "georgia|georgian"],
  ["MD", "moldova|moldovan"],
  ["AM", "armenia|armenian"],
  ["AZ", "azerbaijan(?:i)?"],
  ["BY", "belarus(?:ian)?"],
  ["KZ", "kazakhstan|kazakh"],
  ["UZ", "uzbekistan|uzbek"],
  ["TM", "turkmenistan"],
  ["TJ", "tajikistan"],
  ["KG", "kyrgyz(?:stan)?"],
  ["MN", "mongolia|mongolian"],
  ["IN", "india|indian"],
  ["PK", "pakistan(?:i)?"],
  ["BD", "bangladesh(?:i)?"],
  ["LK", "sri lanka|sri lankan"],
  ["NP", "nepal(?:i|ese)?"],
  ["MM", "myanmar|burma|burmese"],
  ["TH", "thailand|thai"],
  ["VN", "vietnam(?:ese)?"],
  ["LA", "laos|lao"],
  ["KH", "cambodia|cambodian"],
  ["MY", "malaysia|malaysian"],
  ["SG", "singapore(?:an)?"],
  ["ID", "indonesia(?:n)?"],
  ["PH", "philippines|philippine|filipino"],
  ["AU", "australia(?:n)?"],
  ["NZ", "new zealand"],
  ["PG", "papua new guinea"],
  ["FJ", "fiji"],
  ["CA", "canada|canadian"],
  ["US", "united states(?: of america)?|u\\.s\\.a?\\.?|america(?:n)?"],
  ["MX", "mexico|mexican"],
  ["GT", "guatemala|guatemalan"],
  ["HN", "honduras|honduran"],
  ["SV", "el salvador|salvadoran"],
  ["NI", "nicaragua|nicaraguan"],
  ["CR", "costa rica|costa rican"],
  ["PA", "panama|panamanian"],
  ["CU", "cuba|cuban"],
  ["HT", "haiti|haitian"],
  ["DO", "dominican republic"],
  ["JM", "jamaica|jamaican"],
  ["TT", "trinidad"],
  ["BS", "bahamas"],
  ["CO", "colombia|colombian"],
  ["VE", "venezuela|venezuelan"],
  ["EC", "ecuador|ecuadorian"],
  ["PE", "peru|peruvian"],
  ["BO", "bolivia|bolivian"],
  ["PY", "paraguay|paraguayan"],
  ["UY", "uruguay|uruguayan"],
  ["AR", "argentina|argentine|argentinian"],
  ["CL", "chile|chilean"],
  ["GY", "guyana|guyanese"],
  ["SR", "suriname"],
  ["BZ", "belize"],
  ["GB", "united kingdom|u\\.k\\.?|britain|british|england|english"],
  ["IE", "ireland|irish"],
  ["FR", "france|french"],
  ["DE", "germany|german"],
  ["IT", "italy|italian"],
  ["ES", "spain|spanish"],
  ["PT", "portugal|portuguese"],
  ["NL", "netherlands|dutch"],
  ["BE", "belgium|belgian"],
  ["LU", "luxembourg"],
  ["CH", "switzerland|swiss"],
  ["AT", "austria|austrian"],
  ["SE", "sweden|swedish"],
  ["NO", "norway|norwegian"],
  ["DK", "denmark|danish"],
  ["FI", "finland|finnish"],
  ["IS", "iceland(?:ic)?"],
  ["PL", "poland|polish"],
  ["CZ", "czech(?:ia| republic)?"],
  ["SK", "slovakia|slovak(?:ia|ian)?"],
  ["HU", "hungary|hungarian"],
  ["RO", "romania|romanian"],
  ["BG", "bulgaria|bulgarian"],
  ["HR", "croatia|croatian"],
  ["SI", "slovenia|slovenian"],
  ["RS", "serbia|serbian"],
  ["BA", "bosnia(?: and herzegovina)?"],
  ["ME", "montenegro"],
  ["MK", "north macedonia"],
  ["AL", "albania|albanian"],
  ["EE", "estonia|estonian"],
  ["LV", "latvia|latvian"],
  ["LT", "lithuania|lithuanian"],
];

const COUNTRY_COMPILED: ReadonlyArray<readonly [string, RegExp]> = COUNTRY_ENTRIES.map(([iso, src]) => [
  iso,
  new RegExp(`(?<![a-z])(?:${src})(?![a-z])`, "gi"),
]);

/** 글에서 나라를 찾아 ISO2 코드 목록으로 돌려준다. 먼저 잡힌 이름은 지워 중복 국가를 막는다. */
export function detectCountries(text: string): string[] {
  let rest = (text ?? "").toLowerCase();
  if (!rest.trim()) return [];
  const out: string[] = [];
  for (const [iso, re] of COUNTRY_COMPILED) {
    re.lastIndex = 0;
    if (re.test(rest)) {
      out.push(iso);
      re.lastIndex = 0;
      rest = rest.replace(re, " ");
    }
  }
  return out;
}

/** 사건 쪽에서 넘긴 국가 표기(이름이든 코드든)를 ISO2로 맞춘다 */
export function normalizeCountryCode(value: string): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  if (/^[a-z]{2}$/i.test(raw)) return raw.toUpperCase();
  const found = detectCountries(raw);
  return found[0] ?? null;
}

export function countryDisplayName(code: string, lang: "ko" | "en"): string {
  try {
    return new Intl.DisplayNames([lang], { type: "region" }).of(code.toUpperCase()) ?? code;
  } catch {
    return code.toUpperCase();
  }
}

/* ── 텍스트 정리 ──────────────────────────────────────────────── */

function stripTags(html: string): string {
  return decodeHtmlEntities(
    (html ?? "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function clip(text: string, max: number): string {
  const t = (text ?? "").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

/* ── 중요도 분류 ──────────────────────────────────────────────── */

type KeywordRule = { id: string; re: RegExp };

/** 1등급 — A4 핵심 원문: 제재 발효, 긴급 군수·무기 계약, 수출통제·관세, 금리·긴급 통화정책, 해협·영공 통제 */
const TIER1_RULES: readonly KeywordRule[] = [
  {
    id: "sanctions",
    re: /\b(sanctions?|sanctioned|sanctioning|specially designated nationals?|sdn list|blocking property|embargo(?:es)?|asset freeze|ofac|magnitsky)\b/gi,
  },
  {
    id: "defense-contract",
    re: /\b(defense (?:contracts?|procurement|industrial|production|supply|manufacturing)|military (?:contracts?|sales?|procurement|aid|assistance|financing)|foreign military sales?|arms (?:sales?|exports?|shipments?)|munitions|weapons? (?:systems?|packages?|contracts?|procurement|sales?)|missile (?:contracts?|procurement|sales?|defense)|contract awards?|conditional loan commitment|strategic capital)\b/gi,
  },
  {
    id: "export-control",
    re: /\b(export (?:controls?|control|administration|restrictions?|licensing|requirements?|privileges?)|entity list|unverified list|denied persons?|reexport|deemed export|foreign direct product|international traffic in arms|itar|export administration regulations)\b/gi,
  },
  {
    id: "tariff",
    re: /\b(tariff|tariffs|additional duties|section 232|section 301|antidumping|anti-dumping|countervailing dut(?:y|ies)|import (?:restrictions?|prohibitions?|duties|tariffs?|quotas?)|export bans?|trade (?:action|remedy|restrictions?)|safeguard measures?)\b/gi,
  },
  {
    id: "monetary-policy",
    re: /\b(fomc|federal open market committee|federal funds (?:rate|target)|federal reserve (?:issues|raises|cuts|holds|decision|statement|rate)|interest rate (?:decision|hike|cut|increase|decrease)|emergency (?:rate|monetary|policy)|monetary policy (?:decision|statement)|bank of japan|boj|ecb|european central bank|rate hike|rate cut|central bank (?:decision|rate))\b/gi,
  },
  {
    id: "airspace-restriction",
    re: /\b(airspace (?:restrictions?|closures?|closing|prohibitions?|bans?|prohibited)|prohibited airspace|flight restrictions?|no-fly zone|notam|restricted airspace|closure of airspace)\b/gi,
  },
  {
    id: "maritime-restriction",
    re: /\b(maritime (?:restrictions?|closures?|closure)|shipping (?:restrictions?|bans?|closures?)|vessel designations?|vessel sanctions?|port (?:closures?|restrictions?|call prohibition)|strait (?:closure|blockade|transit restrictions?)|navigation restrictions?|maritime blockade|blockade|sea lane closures?|hormuz (?:closure|blockade)|taiwan strait (?:closure|blockade))\b/gi,
  },
];

/** 제재 문맥(OFAC 문서이거나 본문에 제재 낱말이 있을 때)에서만 'designation'을 제재 신호로 본다 */
const SANCTIONS_DESIGNATION_RE = /\b(designat(?:e|es|ed|ion|ions)|designation removals?)\b/gi;
const SANCTIONS_CONTEXT_RE = /\b(sanctions?|ofac|sdn|blocking property|embargo|specially designated)\b/i;

/** 3등급 — 단순 내부 행정 공고(제목으로 먼저 거른다) */
const ROUTINE_TITLE_RULES: readonly RegExp[] = [
  /\binformation collection\b/i,
  /\bpaperwork reduction\b/i,
  /\bprivacy act of 1974\b|\bmatching program\b/i,
  /\bsunshine act\b/i,
  /\border of succession\b/i,
  /\badvisory (?:committee|group|board|council|panel)\b|\bfederal advisory committee\b/i,
  /\bsmall business (?:administration|size|program)\b|\bsmall disadvantaged business\b|\bhubzone\b/i,
  /\bdfars\b|\bdefense federal acquisition regulation\b|\bfederal acquisition regulation\b|\bfar (?:part|case|subpart)\b|\bacquisition regulation\b/i,
  /\bsafety zones?\b|\bsecurity zone\b|\bspecial local regulations?\b|\bregulated navigation area\b|\banchorage grounds?\b|\bdrawbridge\b/i,
  /\bair plan\b|\bstate implementation plan\b|\bair quality\b|\bflood hazard\b|\bendangered (?:and threatened )?(?:species|wildlife)\b|\bcritical habitat\b|\bmarine mammals?\b|\bfisheries\b|\bmigratory bird\b|\bnational environmental policy act\b|\benvironmental (?:impact statement|assessment)\b/i,
  /\bairworthiness directive\b|\bstandard instrument approach\b|\bfederal airway\b|\bairspace (?:designation|amendment)\b|\bnoise compatibility\b/i,
  /\bforeign-trade zone\b/i,
  /\bcontrolled substances?\b|\baggregate production quota\b|\bimporter of controlled\b|\bbulk manufacturer of controlled\b/i,
  /\bself-regulatory organizations?\b|\bnotice of filing of proposed rule change\b/i,
  /^in the matter of\b/i,
  /\bnotice of (?:open |closed |public )?meeting\b|\bpublic meeting\b|\bnotice of federal advisory\b/i,
  /\bfunding opportunity\b|\bgrants? (?:opportunity|availability|program)\b/i,
  /\b(?:extending|extension of) (?:the )?deadlines?\b/i,
  /\bculturally significant objects?\b/i,
  /\bgeneral officer announcements?\b/i,
  /\bbasic allowance for housing\b/i,
  /\bmypay\b|\bmobile app\b/i,
  /\breligious affairs\b|\bchaplains?\b|\bchange of command\b|\bretirement ceremony\b|\bpromotion ceremony\b|\bawards? ceremony\b|\bholiday\b|\bobservance\b|\banniversary\b|\bwelcome ceremony\b/i,
  /\bunidentified anomalous phenomena\b|\buap files?\b/i,
  /\bregulation (?:d|a|q|y|z)\b|\breserve requirements\b|\bbank holding companies\b|\bextensions? of credit\b/i,
];

/** 2등급 — 일반 외교 성명·정례 보고·공식 발표 */
const TIER2_RULES: readonly KeywordRule[] = [
  { id: "joint-statement", re: /\bjoint (?:statement|press statement|communique)\b/gi },
  { id: "press-statement", re: /\b(?:press|public) statement\b|\bstatement by\b|\bstatement on\b/gi },
  { id: "readout", re: /\breadout\b|\bcall\b|\btalks\b|\bmeeting\b|\bsummit\b/gi },
  { id: "diplomacy", re: /\bdiplomat\w*|embassy|consulate|delegation|bilateral|multilateral|treaty|memorandum of understanding\b/gi },
  { id: "defense-policy", re: /\bdefense (?:policy|cooperation|relationship|coordination)|military (?:exercise|cooperation|deployment|presence|assistance)\b/gi },
  { id: "report", re: /\b(?:annual|quarterly|monthly|periodic) report\b|\breport to congress\b/gi },
  { id: "remarks", re: /\bremarks\b|\bspeech\b|\btranscript\b/gi },
];

const TIER2_CONTEXT_RE =
  /\b(foreign (?:policy|relations|affairs|minister|ministry)|diplomat\w*|embassy|consulate|bilateral|multilateral|joint statement|press statement|readout|talks|summit|delegation|treaty|agreement|human rights|democracy|security assistance|defense|defence|military|international|trade|export|import|tariff|sanctions|maritime|airspace|nuclear|weapons?)\b/i;

const MAX_KEYWORDS = 8;

function collectMatches(text: string, rule: KeywordRule, out: string[], seen: Set<string>): void {
  rule.re.lastIndex = 0;
  let match: RegExpExecArray | null;
  let phraseCount = 0;
  while ((match = rule.re.exec(text)) !== null) {
    const phrase = match[0].toLowerCase().replace(/\s+/g, " ").trim();
    if (phrase && !seen.has(phrase)) {
      seen.add(phrase);
      out.push(phrase);
    }
    phraseCount += 1;
    if (phraseCount >= 2 || match.index === rule.re.lastIndex) rule.re.lastIndex += 1;
    if (out.length >= MAX_KEYWORDS) break;
  }
  if (phraseCount > 0 && !seen.has(rule.id) && out.length < MAX_KEYWORDS) {
    seen.add(rule.id);
    out.push(rule.id);
  }
}

export type ClassifyInput = {
  title: string;
  summary?: string | null;
  excerpt?: string | null;
  agency?: string | null;
  sourceId?: OfficialSourceId | null;
  category?: string | null;
};

/**
 * 문서 한 건의 중요도 등급·맞은 핵심어·관련 국가를 정한다.
 * 1등급은 제목과 요약에서 실제 행동(제재·계약·통제·관세·금리·공역/해역)이 확인될 때만 붙는다.
 */
export function classifyOfficialImportance(input: ClassifyInput): OfficialClassification {
  const title = stripTags(input.title ?? "");
  const body = stripTags(`${input.summary ?? ""} ${input.excerpt ?? ""}`);
  const text = `${title} ${body}`.trim();
  const countries = detectCountries(text);
  if (!title && !body) return { importanceTier: 3, matchedKeywords: [], countries };

  const keywords: string[] = [];
  const seen = new Set<string>();

  for (const rule of TIER1_RULES) collectMatches(text, rule, keywords, seen);

  const sanctionsContext =
    input.sourceId === "ofac" ||
    SANCTIONS_CONTEXT_RE.test(text) ||
    /\bsanctions\b/i.test(input.category ?? "");
  if (sanctionsContext) collectMatches(text, { id: "sanctions-designation", re: SANCTIONS_DESIGNATION_RE }, keywords, seen);

  // BIS 수출통제(Entity List·EAR·반도체·AI)는 일반 관보에 묻히지 않게 1등급으로 따로 태그한다.
  const bis = detectBisExportControl({
    title: input.title,
    summary: input.summary,
    excerpt: input.excerpt,
    agency: input.agency,
  });
  if (bis.matched) {
    const merged: string[] = ["bis-export-control"];
    if (bis.entityList) merged.push("entity list");
    for (const kw of keywords) {
      if (!merged.includes(kw)) merged.push(kw);
    }
    return {
      importanceTier: 1,
      matchedKeywords: merged.slice(0, MAX_KEYWORDS),
      countries,
      bisExportControl: bis,
    };
  }

  if (keywords.length > 0) {
    return { importanceTier: 1, matchedKeywords: keywords.slice(0, MAX_KEYWORDS), countries };
  }

  if (ROUTINE_TITLE_RULES.some((re) => re.test(title))) {
    return { importanceTier: 3, matchedKeywords: [], countries };
  }

  const t2: string[] = [];
  const seen2 = new Set<string>();
  for (const rule of TIER2_RULES) collectMatches(text, rule, t2, seen2);

  const foreignMention = countries.length > 0 || TIER2_CONTEXT_RE.test(text);
  const officialStatement = input.sourceId === "ofac" || input.sourceId === "dod";
  if (foreignMention || officialStatement) {
    return { importanceTier: 2, matchedKeywords: t2.slice(0, MAX_KEYWORDS), countries };
  }
  return { importanceTier: 3, matchedKeywords: [], countries };
}

/* ── 후보 → 공식 레코드 ───────────────────────────────────────── */

export type OfficialRecordCandidate = {
  sourceId: OfficialSourceId;
  agency: string;
  docNumber: string;
  publishedAt: string;
  title: string;
  summary: string;
  excerpt: string;
  sourceUrl: string;
  category?: string | null;
};

export function toOfficialRecord(candidate: OfficialRecordCandidate): OfficialRecord {
  const cls = classifyOfficialImportance({
    title: candidate.title,
    summary: candidate.summary,
    excerpt: candidate.excerpt,
    agency: candidate.agency,
    sourceId: candidate.sourceId,
    category: candidate.category,
  });
  return {
    id: `${candidate.sourceId}:${candidate.docNumber}`,
    docNumber: candidate.docNumber,
    agency: candidate.agency,
    source: OFFICIAL_SOURCE_NAME[candidate.sourceId],
    sourceId: candidate.sourceId,
    publishedAt: candidate.publishedAt,
    tier: cls.importanceTier,
    importanceTier: cls.importanceTier,
    title: candidate.title,
    summary: candidate.summary,
    excerpt: candidate.excerpt,
    sourceUrl: candidate.sourceUrl,
    countries: cls.countries,
    matchedKeywords: cls.matchedKeywords,
    ...(cls.bisExportControl ? { bisExportControl: cls.bisExportControl } : {}),
  };
}

/* ── 파서(응답 구조 검증용으로 내보낸다) ──────────────────────── */

type FrAgency = { name?: string; raw_name?: string };
type FrDoc = {
  document_number?: string;
  title?: string;
  publication_date?: string;
  abstract?: string | null;
  excerpts?: string | null;
  html_url?: string;
  agencies?: FrAgency[];
  type?: string;
};

export function parseFederalRegisterDocuments(json: unknown): OfficialRecordCandidate[] {
  const results = (json as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  const out: OfficialRecordCandidate[] = [];
  for (const raw of results) {
    const doc = raw as FrDoc;
    const docNumber = (doc.document_number ?? "").trim();
    const title = stripTags(doc.title ?? "");
    const url = (doc.html_url ?? "").trim();
    if (!docNumber || !title || !/^https:\/\/(?:www\.)?federalregister\.gov\//i.test(url)) continue;
    const agencies = (doc.agencies ?? [])
      .map((a) => (a.name ?? a.raw_name ?? "").trim())
      .filter(Boolean)
      .slice(0, 3);
    const agency = agencies.join(" · ") || "Federal Register";
    const date = (doc.publication_date ?? "").slice(0, 10);
    const publishedAt = /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00.000Z` : "";
    if (!publishedAt) continue;
    const abstract = stripTags(doc.abstract ?? "");
    const excerpts = stripTags(doc.excerpts ?? "");
    const summary = clip(abstract || excerpts, 360);
    const excerpt = clip(excerpts || abstract, 600);
    out.push({
      sourceId: "federal-register",
      agency,
      docNumber,
      publishedAt,
      title,
      summary,
      excerpt,
      sourceUrl: url,
      category: doc.type ?? null,
    });
  }
  return out;
}

type OfacEntry = {
  dateSlug: string;
  title: string;
  category: string;
  dateText: string;
};

/** OFAC Recent Actions 목록 HTML → 최근 항목들 */
export function parseOfacRecentActions(html: string): OfacEntry[] {
  const out: OfacEntry[] = [];
  const chunks = (html ?? "").split(/class="[^"]*\bviews-row\b[^"]*"/).slice(1);
  for (const chunk of chunks) {
    const link = chunk.match(/href="\/recent-actions\/(\d{8})"[^>]*>([\s\S]*?)<\/a>/i);
    if (!link) continue;
    const dateSlug = link[1]!;
    const title = stripTags(link[2] ?? "");
    if (!title) continue;
    const dateMatch = chunk.match(/([A-Z][a-z]+ \d{1,2}, \d{4})/);
    const catMatch = chunk.match(/href="\/recent-actions\/([a-z-]+)"/i);
    const category = catMatch && !/^\d+$/.test(catMatch[1]!) ? catMatch[1]!.replace(/-/g, " ") : "";
    out.push({ dateSlug, title, category, dateText: dateMatch?.[1] ?? "" });
  }
  const seen = new Set<string>();
  return out.filter((e) => {
    if (seen.has(e.dateSlug)) return false;
    seen.add(e.dateSlug);
    return true;
  });
}

/** OFAC 상세 페이지 → 본문("Recent Actions Body") 텍스트 */
export function parseOfacDetailBody(html: string): string {
  const src = html ?? "";
  const marker = src.indexOf("field--name-field-body");
  if (marker < 0) return "";
  const itemStart = src.indexOf('<div class="field__item">', marker);
  if (itemStart < 0) return "";
  const after = src.slice(itemStart + '<div class="field__item">'.length);
  const itemEnd = after.indexOf("</div>");
  const bodyHtml = itemEnd >= 0 ? after.slice(0, itemEnd) : after.slice(0, 4000);
  return stripTags(bodyHtml);
}

function ofacIsoFromSlug(dateSlug: string): string {
  const y = dateSlug.slice(0, 4);
  const m = dateSlug.slice(4, 6);
  const d = dateSlug.slice(6, 8);
  return `${y}-${m}-${d}T00:00:00.000Z`;
}

export function parseOfacEntries(html: string, detailsBySlug: Map<string, string> = new Map()): OfficialRecordCandidate[] {
  const entries = parseOfacRecentActions(html).slice(0, 10);
  const out: OfficialRecordCandidate[] = [];
  for (const e of entries) {
    const detail = (detailsBySlug.get(e.dateSlug) ?? "").trim();
    const categoryLabel = e.category ? e.category.replace(/\b\w/g, (c) => c.toUpperCase()) : "";
    const summary = clip(detail || (categoryLabel ? `${e.title} — ${categoryLabel}` : e.title), 360);
    out.push({
      sourceId: "ofac",
      agency: "U.S. Department of the Treasury · Office of Foreign Assets Control (OFAC)",
      docNumber: `OFAC-${e.dateSlug}`,
      publishedAt: ofacIsoFromSlug(e.dateSlug),
      title: e.title,
      summary,
      excerpt: clip(detail, 600),
      sourceUrl: `https://ofac.treasury.gov/recent-actions/${e.dateSlug}`,
      category: categoryLabel,
    });
  }
  return out;
}

export function parseDodRss(xml: string, category: string): OfficialRecordCandidate[] {
  const out: OfficialRecordCandidate[] = [];
  const items = (xml ?? "").match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  for (const item of items) {
    const pick = (tag: string): string => {
      const m = item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
      return m ? m[1]!.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim() : "";
    };
    const title = stripTags(pick("title"));
    const link = pick("link") || pick("guid");
    const description = stripTags(pick("description"));
    const pubDate = pick("pubDate");
    if (!title || !/^https:\/\/(?:www\.)?(?:war|defense)\.gov\//i.test(link)) continue;
    const idMatch = link.match(/\/Article\/(?:Article\/)?(\d+)\//i) ?? link.match(/\/(\d{5,})\/?$/);
    if (!idMatch) continue;
    const ms = Date.parse(pubDate);
    if (!Number.isFinite(ms)) continue;
    out.push({
      sourceId: "dod",
      agency: "U.S. Department of War (DoD)",
      docNumber: `DoD-${idMatch[1]}`,
      publishedAt: new Date(ms).toISOString(),
      title,
      summary: clip(description, 360),
      excerpt: clip(description, 600),
      sourceUrl: link,
      category,
    });
  }
  return out;
}

/* ── 출처 불러오기 ────────────────────────────────────────────── */

const UA = "CrossCheckGlobe/1.0 (+https://www.crosscheckglobe.com)";
/** OFAC 사이트는 일반 봇 UA에 응답이 9초 넘게 걸린다 — 브라우저 UA로 읽는다 */
const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const FETCH_TIMEOUT_MS = 12_000;
const FR_AGENCIES = [
  "treasury-department",
  "defense-department",
  "state-department",
  "commerce-department",
  "homeland-security-department",
] as const;
/** BIS(산업안보국) 전용 조회 — 상무부 전체 조회는 100건에서 잘려 BIS 수출통제 규칙이 묻힌다 */
export const BIS_AGENCY_SLUG = "industry-and-security-bureau";
const BIS_LOOKBACK_DAYS = 30;
const OFAC_DETAIL_LIMIT = 4;

async function fetchText(url: string, accept: string, userAgent: string = UA): Promise<string> {
  const res = await fetch(url, {
    headers: { Accept: accept, "User-Agent": userAgent },
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export function federalRegisterApiUrl(now: Date = new Date()): string {
  const params = new URLSearchParams();
  params.set("per_page", "100");
  params.set("order", "newest");
  const since = new Date(now.getTime() - 6 * 86_400_000).toISOString().slice(0, 10);
  params.set("conditions[publication_date][gte]", since);
  for (const slug of FR_AGENCIES) params.append("conditions[agencies][]", slug);
  return `https://www.federalregister.gov/api/v1/documents.json?${params.toString()}`;
}

/**
 * BIS(산업안보국) 문서만 따로 받는 연방관보 조회.
 * 상무부 전체 조회에 BIS를 섞으면 100건 상한에 밀려 Entity List·EAR 규칙이 빠질 수 있어,
 * 최근 30일 BIS 문서를 별도 조회해 합친다.
 */
export function federalRegisterBisApiUrl(now: Date = new Date()): string {
  const params = new URLSearchParams();
  params.set("per_page", "50");
  params.set("order", "newest");
  const since = new Date(now.getTime() - BIS_LOOKBACK_DAYS * 86_400_000).toISOString().slice(0, 10);
  params.set("conditions[publication_date][gte]", since);
  params.append("conditions[agencies][]", BIS_AGENCY_SLUG);
  return `https://www.federalregister.gov/api/v1/documents.json?${params.toString()}`;
}

async function loadFederalRegister(): Promise<OfficialRecord[]> {
  const settled = await Promise.allSettled(
    [federalRegisterApiUrl(), federalRegisterBisApiUrl()].map(async (url) => {
      const text = await fetchText(url, "application/json");
      return parseFederalRegisterDocuments(JSON.parse(text) as unknown);
    }),
  );
  const byDoc = new Map<string, OfficialRecordCandidate>();
  let okCount = 0;
  for (const result of settled) {
    if (result.status !== "fulfilled") continue;
    okCount += 1;
    for (const candidate of result.value) {
      if (!byDoc.has(candidate.docNumber)) byDoc.set(candidate.docNumber, candidate);
    }
  }
  if (okCount === 0) throw new Error("Federal Register 응답 없음");
  return [...byDoc.values()].map(toOfficialRecord);
}

async function loadOfac(): Promise<OfficialRecord[]> {
  const html = await fetchText("https://ofac.treasury.gov/recent-actions", "text/html", BROWSER_UA);
  const entries = parseOfacRecentActions(html).slice(0, 10);
  const details = new Map<string, string>();
  const top = entries.slice(0, OFAC_DETAIL_LIMIT);
  const settled = await Promise.allSettled(
    top.map(async (e) => {
      const page = await fetchText(`https://ofac.treasury.gov/recent-actions/${e.dateSlug}`, "text/html", BROWSER_UA);
      return [e.dateSlug, parseOfacDetailBody(page)] as const;
    }),
  );
  for (const r of settled) {
    if (r.status === "fulfilled" && r.value[1]) details.set(r.value[0], r.value[1]);
  }
  return parseOfacEntries(html, details).map(toOfficialRecord);
}

const DOD_FEEDS: ReadonlyArray<{ url: string; category: string }> = [
  { url: "https://www.war.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=9&Site=945&max=25", category: "News Release" },
  { url: "https://www.war.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=1&Site=945&max=25", category: "News Story" },
];

async function loadDod(): Promise<OfficialRecord[]> {
  const settled = await Promise.allSettled(
    DOD_FEEDS.map(async (feed) => parseDodRss(await fetchText(feed.url, "application/rss+xml, application/xml, text/xml"), feed.category)),
  );
  const out: OfficialRecordCandidate[] = [];
  let okCount = 0;
  for (const r of settled) {
    if (r.status === "fulfilled") {
      okCount += 1;
      out.push(...r.value);
    }
  }
  if (okCount === 0) throw new Error("DoD RSS 응답 없음");
  return out.map(toOfficialRecord);
}

function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err ?? "unknown");
}

/** 국방부 일일 계약 공고 → 1등급 레코드. 본문이 막히면 일자 공고 제목만 싣는다 */
async function loadDodContracts(): Promise<OfficialRecord[]> {
  const feed = await loadDodContractsFeed();
  if (!feed.ok) throw new Error("DoD 계약 공고 응답 없음");
  const awards = feed.items.map(dodContractAwardToOfficialRecord);
  if (awards.length > 0) return awards;
  return feed.days.slice(0, 2).map(dodContractDayToOfficialRecord);
}

/** UN 안보리·IAEA 발표 → 1등급 레코드 (출처별로 나눠 돌려준다) */
async function loadUnscIaea(): Promise<{ unsc: OfficialRecord[]; iaea: OfficialRecord[] }> {
  const feed = await loadUnscIaeaFeed();
  if (!feed.ok) throw new Error("UN 안보리·IAEA 응답 없음");
  const records = feed.items.map(unscIaeaItemToOfficialRecord);
  return {
    unsc: records.filter((r) => r.sourceId === "unsc"),
    iaea: records.filter((r) => r.sourceId === "iaea"),
  };
}

/** 여러 출처를 동시에 읽는다. 실패한 출처는 상태만 남기고 건너뛴다. 3등급(제외) 행은 싣지 않는다. */
export async function loadOfficialRecords(): Promise<OfficialRecordsPayload> {
  const specs: ReadonlyArray<{ id: OfficialSourceId; load: () => Promise<OfficialRecord[]> }> = [
    { id: "federal-register", load: loadFederalRegister },
    { id: "ofac", load: loadOfac },
    { id: "dod", load: loadDod },
    { id: "dod-contracts", load: loadDodContracts },
  ];
  const [settled, unscIaea] = await Promise.all([
    Promise.allSettled(specs.map((s) => s.load())),
    loadUnscIaea().then(
      (value) => ({ ok: true as const, value }),
      (reason: unknown) => ({ ok: false as const, reason }),
    ),
  ]);
  const sources: OfficialSourceStatus[] = [];
  const byId = new Map<string, OfficialRecord>();

  settled.forEach((result, i) => {
    const spec = specs[i]!;
    const name = OFFICIAL_SOURCE_NAME[spec.id];
    if (result.status === "rejected") {
      sources.push({ id: spec.id, name, ok: false, count: 0, error: errorText(result.reason) });
      return;
    }
    const kept = result.value.filter((r) => r.tier !== 3);
    for (const record of kept) {
      if (!byId.has(record.id)) byId.set(record.id, record);
    }
    sources.push({ id: spec.id, name, ok: true, count: kept.length });
  });

  if (!unscIaea.ok) {
    const error = errorText(unscIaea.reason);
    sources.push({ id: "unsc", name: OFFICIAL_SOURCE_NAME.unsc, ok: false, count: 0, error });
    sources.push({ id: "iaea", name: OFFICIAL_SOURCE_NAME.iaea, ok: false, count: 0, error });
  } else {
    const unsc = unscIaea.value.unsc.filter((r) => r.tier !== 3);
    const iaea = unscIaea.value.iaea.filter((r) => r.tier !== 3);
    for (const record of [...unsc, ...iaea]) {
      if (!byId.has(record.id)) byId.set(record.id, record);
    }
    sources.push({ id: "unsc", name: OFFICIAL_SOURCE_NAME.unsc, ok: true, count: unsc.length });
    sources.push({ id: "iaea", name: OFFICIAL_SOURCE_NAME.iaea, ok: true, count: iaea.length });
  }

  const records = [...byId.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return {
    ok: sources.some((s) => s.ok),
    fetchedAt: new Date().toISOString(),
    records,
    sources,
  };
}

/* ── 사건 매칭 ────────────────────────────────────────────────── */

export type OfficialRecordEvent = {
  title: string;
  detail?: string | null;
  /** epoch ms 또는 ISO 문자열 */
  at: number | string;
  countries?: readonly string[];
  keywords?: readonly string[];
  agency?: string | null;
};

export type MatchedOfficialRecord = OfficialRecord & {
  matchScore: number;
  matchReason: {
    countryMatch: boolean;
    agencyMatch: boolean;
    keywords: string[];
  };
};

const STOPWORDS = new Set([
  "about", "after", "again", "against", "agreement", "agency", "also", "among", "another", "around", "before", "being",
  "between", "bill", "billion", "both", "call", "called", "commission", "committee", "company", "congress", "council",
  "country", "department", "departments", "determination", "director", "during", "each", "federal", "foreign", "from",
  "further", "general", "government", "gov", "have", "into", "issue", "issued", "just", "latest", "meeting", "minister",
  "ministry", "million", "more", "most", "news", "notice", "office", "official", "over", "policy", "president", "press",
  "program", "proposed", "public", "published", "regulation", "release", "released", "report", "republic", "rule",
  "rules", "secretary", "security", "says", "said", "state", "states", "statement", "still", "such", "take", "that",
  "their", "them", "then", "there", "these", "they", "this", "those", "through", "today", "under", "united", "update",
  "very", "week", "were", "what", "when", "where", "which", "while", "with", "within", "without", "would", "year",
  "years", "yesterday", "action", "actions", "administration", "administrative", "announcement", "announced",
  "article", "available", "begin", "comment", "comments", "effective", "filing", "final", "including", "information",
  "national", "new", "office", "period", "request", "review", "section", "service", "services", "support", "system",
]);

const KOREAN_HINTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/제재/, "sanctions"],
  [/관세|무역\s?제한|통상/, "tariff trade"],
  [/수출\s?통제|엔티티\s?리스트|수출\s?허가/, "export control entity list"],
  [/공역|비행\s?금지|항행\s?금지/, "airspace restriction"],
  [/해협|봉쇄|항해\s?제한|선박\s?제재/, "maritime restriction strait blockade vessel sanctions"],
  [/금리|연준|기준금리|통화정책|일본은행/, "fomc federal reserve interest rate monetary policy boj"],
  [/국방\s?계약|방산|무기\s?계약|군수|무기\s?수출|미사일/, "defense contract weapons missile foreign military sale"],
  [/이란/, "iran"],
  [/러시아/, "russia"],
  [/중국/, "china"],
  [/북한/, "north korea dprk"],
  [/대만/, "taiwan"],
  [/우크라이나/, "ukraine"],
  [/베네수엘라/, "venezuela"],
  [/시리아/, "syria"],
  [/이스라엘|가자/, "israel palestine gaza"],
  [/예멘|후티|홍해/, "yemen houthi red sea"],
  [/호르무즈/, "hormuz"],
  [/레바논/, "lebanon"],
  [/수단/, "sudan"],
  [/아프리카|사헬/, "africa sahel"],
  [/파견|훈련|연합\s?훈련/, "deployment exercise"],
];

function stem(token: string): string {
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

function tokenize(text: string): string[] {
  const cleaned = (text ?? "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").replace(/-/g, " ");
  const out: string[] = [];
  for (const raw of cleaned.split(/\s+/)) {
    if (!raw || raw.length < 3) continue;
    if (STOPWORDS.has(raw)) continue;
    if (/^\d+$/.test(raw)) continue;
    out.push(raw);
    const s = stem(raw);
    if (s !== raw && !STOPWORDS.has(s)) out.push(s);
  }
  return out;
}

function augmentWithKoreanHints(text: string): string {
  const extra: string[] = [];
  for (const [re, words] of KOREAN_HINTS) {
    if (re.test(text)) extra.push(words);
  }
  return extra.length > 0 ? `${text} ${extra.join(" ")}` : text;
}

function eventTimeMs(at: number | string): number {
  if (typeof at === "number") return Number.isFinite(at) ? at : Number.NaN;
  const parsed = Date.parse(at);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

/** 규칙 id는 분류기가 붙인 표지일 뿐 사건의 낱말이 아니다 */
const RULE_ID_TERMS: ReadonlySet<string> = new Set([
  ...TIER1_RULES.map((r) => r.id),
  ...TIER2_RULES.map((r) => r.id),
  "sanctions-designation",
  "bis-export-control",
]);

/**
 * 매칭에서 세지 않는 흔한 낱말 — 제재·국방·거시 문서 어디에나 붙는 말.
 * "sanctions"·"ofac"·"missile" 하나만 겹쳤다고 다른 나라·다른 사건의 문서를 붙이지 않는다.
 */
const MATCH_GENERIC_TERMS: ReadonlySet<string> = new Set(
  (
    "sanctions sanction sanctioned sanctioning designation designations designated ofac sdn specially nationals " +
    "blocking blocked embargo embargoes magnitsky treasury foreign assets property interests persons person names " +
    "placed following added publishing related counter terrorism narcotics cyber removal removals general license " +
    "licenses issuance amended faq frequently asked questions list lists entity entities control controls export " +
    "exports import imports tariff tariffs duty duties defense defence contract contracts procurement military " +
    "missile missiles weapon weapons munitions arms sales aid assistance monetary policy policies rate rates " +
    "interest reserve fomc central bank airspace restriction restrictions prohibited notam flight maritime shipping " +
    "vessel vessels port ports strait blockade navigation passage joint press readout diplomacy diplomatic " +
    "bilateral multilateral treaty remarks speech annual quarterly monthly periodic report reports secretary " +
    "department agency office bureau notice rule rules final proposed document documents action actions update " +
    "security national international global region regional crisis war conflict government official statement " +
    "announcement releases release news test success successful oil energy crude gas nuclear chemical biological " +
    "force forces army navy air troops deployment exercise drills"
  ).split(/\s+/),
);

function isCoreMatchTerm(term: string): boolean {
  if (term.length < 3) return false;
  if (STOPWORDS.has(term)) return false;
  if (MATCH_GENERIC_TERMS.has(term) || MATCH_GENERIC_TERMS.has(stem(term))) return false;
  return true;
}

function recordTerms(record: OfficialRecord): Set<string> {
  const terms = new Set<string>();
  for (const kw of record.matchedKeywords ?? []) {
    if (RULE_ID_TERMS.has(kw)) continue;
    for (const t of tokenize(kw)) terms.add(t);
  }
  for (const t of tokenize(record.title)) terms.add(t);
  return terms;
}

/** 점수 하한 — 이 아래로는 "이 사건의 공식 원문"이라 부르지 않는다 */
const MIN_MATCH_SCORE = 4;
/** A4 창 페이저에 담는 최대 건수 */
const MAX_MATCHED_RECORDS = 4;

const AGENCY_HINTS: ReadonlyArray<{ sourceId: OfficialSourceId; re: RegExp }> = [
  { sourceId: "ofac", re: /\b(ofac|treasury|sdn|sanctions?|designation)\b/i },
  { sourceId: "dod", re: /\b(dod|defense|pentagon|war department|military|army|navy|air force)\b/i },
  { sourceId: "federal-register", re: /\b(federal register|final rule|proposed rule|notice of)\b/i },
  { sourceId: "dod-contracts", re: /\b(contracts?|award(?:ed|s)?|pentagon|defense|dod|munitions?|missiles?|lockheed|raytheon|northrop|boeing|general dynamics)\b/i },
  { sourceId: "unsc", re: /\b(united nations|security council|unsc|resolution|ceasefire|arms embargo)\b/i },
  { sourceId: "iaea", re: /\b(iaea|atomic energy|nuclear|safeguards?|zaporizh\w*|enrichment)\b/i },
];

/**
 * 사건 하나에 맞는 1등급 공식 원문을 고른다.
 *
 * 시간 창(기본 ±72시간) 안에 있고, 상대국(비-US 당사국)이 맞거나 핵심 낱말이 실제로 겹쳐야 한다.
 *  - 발행국으로 흔한 `US`만 겹치는 것은 국가 일치로 세지 않는다(미 연방 문서에는 "U.S."가 거의 항상 있다).
 *  - 상대국이 다르거나 다른 전선을 가리키면 낱말이 겹쳐도 버린다(`regionMismatch`).
 *  - 규칙 id·일반어(제재·국방·에너지 같은 말)는 세지 않고, 핵심어가 국가 일치 시 1개·아니면 2개 이상 필요하다.
 * 맞는 문서가 없으면 빈 배열이고, 많아도 점수순으로 MAX_MATCHED_RECORDS건만 돌려준다.
 */
export function matchOfficialRecordsForEvent(
  event: OfficialRecordEvent,
  records: readonly OfficialRecord[],
  options: { windowHours?: number; tier?: OfficialTier } = {},
): MatchedOfficialRecord[] {
  if (!records || records.length === 0) return [];
  const eventMs = eventTimeMs(event.at);
  if (!Number.isFinite(eventMs)) return [];
  const windowHours = Number.isFinite(options.windowHours) && (options.windowHours as number) > 0 ? (options.windowHours as number) : 72;
  const windowMs = windowHours * 3_600_000;
  const wantTier = options.tier ?? 1;

  const baseText = augmentWithKoreanHints(`${event.title ?? ""} ${event.detail ?? ""} ${(event.keywords ?? []).join(" ")}`);
  const eventTokens = new Set(tokenize(baseText));
  const eventCountries = new Set<string>();
  for (const c of event.countries ?? []) {
    const code = normalizeCountryCode(c);
    if (code) eventCountries.add(code);
  }
  for (const code of detectCountries(baseText)) eventCountries.add(code);
  const agencyText = `${baseText} ${event.agency ?? ""}`;

  const eventPartyCountries = [...eventCountries].filter((c) => c !== "US");
  const matched: MatchedOfficialRecord[] = [];
  for (const record of records) {
    if (record.tier !== wantTier) continue;
    const recMs = Date.parse(record.publishedAt);
    if (!Number.isFinite(recMs) || Math.abs(recMs - eventMs) > windowMs) continue;

    const recordText = `${record.title} ${record.summary ?? ""} ${record.excerpt ?? ""}`;
    if (regionMismatch(baseText, recordText)) continue;

    const terms = recordTerms(record);
    const hits: string[] = [];
    for (const term of terms) {
      if (!isCoreMatchTerm(term)) continue;
      if (eventTokens.has(term)) hits.push(term);
    }
    const hitKeywords = [...new Set(hits)];
    const coreHits = hitKeywords.length;

    const recCountries = new Set((record.countries ?? []).map((c) => c.toUpperCase()));
    const recordPartyCountries = [...recCountries].filter((c) => c !== "US");
    const sharedParty = recordPartyCountries.filter((c) => eventCountries.has(c));
    const countryMatch = sharedParty.length > 0;
    const bothHaveCountries = eventCountries.size > 0 && recCountries.size > 0;
    if (bothHaveCountries && !countryMatch) {
      // `US`만 겹치는 것은 국가 일치가 아니다. 한쪽에 비-US 당사국이 있는데 상대에게 없으면 다른 나라 사건이다.
      if (eventPartyCountries.length > 0 || recordPartyCountries.length > 0) continue;
    }
    const agencyMatch = AGENCY_HINTS.some((h) => h.sourceId === record.sourceId && h.re.test(agencyText));

    // 상대국이 맞으면 핵심어 1개(고유명사), 아니면 핵심어 2개 이상이어야 한다.
    if (coreHits < (countryMatch ? 1 : 2)) continue;

    const matchScore = coreHits * 2 + (countryMatch ? 3 : 0) + (agencyMatch ? 1 : 0);
    if (matchScore < MIN_MATCH_SCORE) continue;
    matched.push({
      ...record,
      matchScore,
      matchReason: { countryMatch, agencyMatch, keywords: hitKeywords.slice(0, 6) },
    });
  }

  return matched
    .sort((a, b) => b.matchScore - a.matchScore || b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, MAX_MATCHED_RECORDS);
}

/** 속보·사건 항목에서 매칭 입력을 만든다. 번역 제목만 있을 때도 원문 낱말을 살리려고 원문과 번역을 함께 넣는다 */
export function officialEventFromStackItem(item: Pick<StackItem, "title" | "titleEn" | "detail" | "detailEn" | "at" | "place">): OfficialRecordEvent {
  const text = [item.titleEn, item.title, item.detailEn, item.detail, item.place].filter(Boolean).join(" ");
  return {
    title: item.titleEn?.trim() || item.title,
    detail: [item.title, item.detailEn, item.detail].filter(Boolean).join(" "),
    at: item.at,
    countries: detectCountries(text),
  };
}

/** 목록 필터 — 라우트의 ?q= 검색에 쓴다 */
export function filterOfficialRecords(
  records: readonly OfficialRecord[],
  filter: { tier?: number | string | null; q?: string | null },
): OfficialRecord[] {
  let out = records as OfficialRecord[];
  const tier = Number(filter.tier);
  if (tier === 1 || tier === 2 || tier === 3) out = out.filter((r) => r.tier === tier);
  const q = (filter.q ?? "").trim().toLowerCase();
  if (q) {
    out = out.filter((r) => {
      const haystack = [
        r.title,
        r.summary,
        r.agency,
        r.docNumber,
        r.source,
        r.countries.join(" "),
        r.matchedKeywords.join(" "),
        (r.bisExportControl?.topics ?? []).join(" "),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }
  return out;
}
