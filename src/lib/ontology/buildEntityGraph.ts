/**
 * 온톨로지 관계 그래프 — 지금 메모리에 로드된 실제 수신 데이터만으로
 * 사건·속보·인프라(항구·케이블·초크포인트) · 티커 · 예측시장을 결정론적으로 잇는다.
 *
 *  - 유료 LLM 호출 0건, 네트워크 호출 0건. 같은 입력이면 언제나 같은 그래프가 나온다.
 *  - 연결 근거는 셋뿐이다: ① 실제 좌표 사이의 대권 거리(haversine) ② 원문에 나타난
 *    공통 엔티티/키워드 ③ 국가 코드(ISO3). 지어낸 수치·요약은 넣지 않는다.
 *  - 이 모듈은 입력 타입의 최소 부분집합만 요구한다 — 앱 타입(ConflictEvent·StackItem·
 *    StaticPoint·PolymarketMarket…)은 구조적으로 그대로 넣을 수 있다.
 */

import { TICKER_LABEL_TO_SYMBOL } from "@/lib/assetVolatilityHint";
import { haversineKm } from "@/lib/conflictEvents/geo";

/* ── 입력(최소 구조 타입) ────────────────────────────────────── */

export type OntologyEventInput = {
  id: string;
  title?: string | null;
  lat: number;
  lng: number;
  country?: string | null;
  actor1Country?: string | null;
  actor2Country?: string | null;
  eventDate?: string | null;
  createdAt?: string | null;
  severity?: number | null;
  tensionScore?: number | null;
  eventTier?: string | null;
  category?: string | null;
  sourceUrl?: string | null;
};

export type OntologyBreakingInput = {
  id: string;
  title: string;
  titleEn?: string;
  detail?: string | null;
  detailEn?: string;
  lat: number;
  lng: number;
  at: number;
  source?: string;
  sourceLabel?: string;
  url?: string;
  place?: string;
  sea?: string | null;
  verdict?: string;
};

export type OntologyConvergenceInput = {
  id: string;
  at: number;
  lat: number;
  lng: number;
  nameKo: string;
  nameEn: string;
  tier: "elevated" | "critical";
  axisCount: number;
  axesKo: readonly string[];
  axesEn: readonly string[];
  titleKo: string;
  titleEn: string;
  factKo: string;
  factEn: string;
};

export type OntologyInfraInput = {
  id: string;
  kind: string;
  name: string;
  lat: number;
  lng: number;
  tier?: number;
  meta?: Record<string, string | number | null>;
};

export type OntologyCableInput = {
  id: string;
  name?: string | null;
  kind?: string;
  points: readonly { lat: number; lng: number }[];
};

export type OntologyMarketInput = {
  id: string;
  question: string;
  eventTitle?: string;
  topic?: string;
  url?: string;
  probability?: number | null;
  change24h?: number | null;
  focus?: { lat: number; lng: number; labelKo?: string; labelEn?: string } | null;
  subjects?: { ko?: readonly string[]; en?: readonly string[] } | null;
  keywordIds?: readonly string[] | null;
  tags?: string | null;
};

export type OntologyMarketLinkInput = {
  marketId: string;
  matched?: readonly string[];
  probability?: number | null;
};

export type OntologyCountryInput = {
  name?: string | null;
  nameLong?: string | null;
  isoA3?: string | null;
};

export type OntologyBuildInput = {
  /** 현재 시각(epoch ms) — 신선도 가중치와 builtAt에 쓴다 */
  now?: number;
  events?: readonly OntologyEventInput[];
  breaking?: readonly OntologyBreakingInput[];
  convergence?: readonly OntologyConvergenceInput[];
  infra?: readonly OntologyInfraInput[];
  cables?: readonly OntologyCableInput[];
  markets?: readonly OntologyMarketInput[];
  marketLinks?: ReadonlyMap<string, OntologyMarketLinkInput> | readonly (OntologyMarketLinkInput & { itemId: string })[];
  tickers?: ReadonlyMap<string, number | null> | readonly { symbol: string; changePercent?: number | null }[];
  countries?: readonly OntologyCountryInput[];
  limits?: Partial<OntologyGraphLimits>;
};

/* ── 출력 ────────────────────────────────────────────────────── */

export type OntologyNodeKind =
  | "event"
  | "breaking"
  | "convergence"
  | "infra"
  | "cable"
  | "market"
  | "ticker";

export type OntologyEdgeKind = "proximity" | "keyword" | "country" | "ticker" | "market" | "cable";

export type OntologyNode = {
  id: string;
  /** 원본 데이터의 id (사건 id · StaticPoint id · 심볼 등) */
  refId: string;
  kind: OntologyNodeKind;
  label: string;
  labelEn?: string;
  /** 좌표가 있는 노드만. 티커는 좌표가 없다 */
  lat?: number;
  lng?: number;
  /** 이 노드가 타임라인에 등장하는 실제 시각(epoch ms). 시각이 없는 인프라는 null */
  at: number | null;
  countryCodes: string[];
  keywords: string[];
  /** 0~100 — 위험도·신선도 가중치(정렬용) */
  weight: number;
  /** 실제 데이터에서 그대로 가져온 한 줄(지어내지 않음) */
  summary?: string;
  source?: string;
  url?: string;
  place?: string;
};

export type OntologyEdge = {
  id: string;
  from: string;
  to: string;
  kind: OntologyEdgeKind;
  /** 근거 설명(한국어) */
  evidence: string;
  evidenceEn: string;
  /** 지도 라벨용 짧은 근거 */
  evidenceShort: string;
  evidenceShortEn: string;
  /** 0~1 */
  strength: number;
  distanceKm: number | null;
  /** 양 끝 노드 중 더 늦게 등장한 시각 — 타임라인 필터에 쓴다 */
  at: number | null;
};

export type OntologyGraphLimits = {
  events: number;
  breaking: number;
  convergence: number;
  infra: number;
  cables: number;
  markets: number;
  tickers: number;
};

export const DEFAULT_ONTOLOGY_LIMITS: OntologyGraphLimits = {
  events: 90,
  breaking: 100,
  convergence: 12,
  infra: 140,
  cables: 40,
  markets: 24,
  tickers: 48,
};

export type OntologyGraph = {
  nodes: OntologyNode[];
  edges: OntologyEdge[];
  builtAt: number;
  counts: Record<OntologyNodeKind, number>;
};

/* ── 엔티티 사전 ─────────────────────────────────────────────── */

type EntityTerm = {
  id: string;
  ko: string;
  en: string;
  iso3?: string;
  patterns: RegExp[];
};

const ENTITY_TERMS: EntityTerm[] = [
  // 국가·행위자
  { id: "iran", ko: "이란", en: "Iran", iso3: "IRN", patterns: [/\biran(?:ian)?\b/i, /이란/] },
  { id: "israel", ko: "이스라엘", en: "Israel", iso3: "ISR", patterns: [/\bisrael(?:i)?\b/i, /이스라엘/] },
  { id: "russia", ko: "러시아", en: "Russia", iso3: "RUS", patterns: [/\brussia(?:n)?\b/i, /러시아/] },
  { id: "ukraine", ko: "우크라이나", en: "Ukraine", iso3: "UKR", patterns: [/\bukrain(?:e|ian)\b/i, /우크라이나/] },
  { id: "china", ko: "중국", en: "China", iso3: "CHN", patterns: [/\bchin(?:a|ese)\b/i, /중국/] },
  { id: "taiwan", ko: "대만", en: "Taiwan", iso3: "TWN", patterns: [/\btaiwan(?:ese)?\b/i, /대만/] },
  { id: "usa", ko: "미국", en: "United States", iso3: "USA", patterns: [/\bu\.s\.(?:a\.)?\b/i, /\bunited states\b/i, /\bameric(?:a|an)\b/i, /미국/] },
  { id: "uk", ko: "영국", en: "United Kingdom", iso3: "GBR", patterns: [/\bu\.k\.\b/i, /\bunited kingdom\b/i, /\bbritain\b/i, /\bbritish\b/i, /영국/] },
  { id: "saudi", ko: "사우디", en: "Saudi Arabia", iso3: "SAU", patterns: [/\bsaudi(?: arabia)?\b/i, /사우디/] },
  { id: "uae", ko: "아랍에미리트", en: "UAE", iso3: "ARE", patterns: [/\bu\.a\.e\.\b/i, /\bemirates\b/i, /아랍에미리트/] },
  { id: "qatar", ko: "카타르", en: "Qatar", iso3: "QAT", patterns: [/\bqatar(?:i)?\b/i, /카타르/] },
  { id: "iraq", ko: "이라크", en: "Iraq", iso3: "IRQ", patterns: [/\biraq(?:i)?\b/i, /이라크/] },
  { id: "syria", ko: "시리아", en: "Syria", iso3: "SYR", patterns: [/\bsyria(?:n)?\b/i, /시리아/] },
  { id: "lebanon", ko: "레바논", en: "Lebanon", iso3: "LBN", patterns: [/\bleban(?:on|ese)\b/i, /레바논/] },
  { id: "yemen", ko: "예멘", en: "Yemen", iso3: "YEM", patterns: [/\byemen(?:i)?\b/i, /예멘/] },
  { id: "houthi", ko: "후티", en: "Houthi", patterns: [/\bhouthi?s?\b/i, /후티/] },
  { id: "turkey", ko: "튀르키예", en: "Turkey", iso3: "TUR", patterns: [/\bturkey\b/i, /\bturkish\b/i, /튀르키예|터키/] },
  { id: "egypt", ko: "이집트", en: "Egypt", iso3: "EGY", patterns: [/\begypt(?:ian)?\b/i, /이집트/] },
  { id: "jordan", ko: "요르단", en: "Jordan", iso3: "JOR", patterns: [/\bjordan(?:ian)?\b/i, /요르단/] },
  { id: "india", ko: "인도", en: "India", iso3: "IND", patterns: [/\bindia(?:n)?\b/i, /인도/] },
  { id: "pakistan", ko: "파키스탄", en: "Pakistan", iso3: "PAK", patterns: [/\bpakistan(?:i)?\b/i, /파키스탄/] },
  { id: "afghanistan", ko: "아프가니스탄", en: "Afghanistan", iso3: "AFG", patterns: [/\bafghan(?:istan)?\b/i, /아프가니스탄/] },
  { id: "north-korea", ko: "북한", en: "North Korea", iso3: "PRK", patterns: [/\bnorth korea\b/i, /\bdprk\b/i, /북한/] },
  { id: "south-korea", ko: "한국", en: "South Korea", iso3: "KOR", patterns: [/\bsouth korea\b/i, /\brepublic of korea\b/i, /한국|대한민국/] },
  { id: "japan", ko: "일본", en: "Japan", iso3: "JPN", patterns: [/\bjapan(?:ese)?\b/i, /일본/] },
  { id: "philippines", ko: "필리핀", en: "Philippines", iso3: "PHL", patterns: [/\bphilippin(?:e|es)\b/i, /필리핀/] },
  { id: "vietnam", ko: "베트남", en: "Vietnam", iso3: "VNM", patterns: [/\bvietnam(?:ese)?\b/i, /베트남/] },
  { id: "malaysia", ko: "말레이시아", en: "Malaysia", iso3: "MYS", patterns: [/\bmalaysia(?:n)?\b/i, /말레이시아/] },
  { id: "indonesia", ko: "인도네시아", en: "Indonesia", iso3: "IDN", patterns: [/\bindonesia(?:n)?\b/i, /인도네시아/] },
  { id: "singapore", ko: "싱가포르", en: "Singapore", iso3: "SGP", patterns: [/\bsingapore\b/i, /싱가포르/] },
  { id: "thailand", ko: "태국", en: "Thailand", iso3: "THA", patterns: [/\bthailan(?:d|der)\b/i, /태국/] },
  { id: "myanmar", ko: "미얀마", en: "Myanmar", iso3: "MMR", patterns: [/\bmyanmar\b/i, /\bburma\b/i, /미얀마/] },
  { id: "panama", ko: "파나마", en: "Panama", iso3: "PAN", patterns: [/\bpanama(?:nian)?\b/i, /파나마/] },
  { id: "venezuela", ko: "베네수엘라", en: "Venezuela", iso3: "VEN", patterns: [/\bvenezuela(?:n)?\b/i, /베네수엘라/] },
  { id: "colombia", ko: "콜롬비아", en: "Colombia", iso3: "COL", patterns: [/\bcolombia(?:n)?\b/i, /콜롬비아/] },
  { id: "mexico", ko: "멕시코", en: "Mexico", iso3: "MEX", patterns: [/\bmexic(?:o|an)\b/i, /멕시코/] },
  { id: "brazil", ko: "브라질", en: "Brazil", iso3: "BRA", patterns: [/\bbrazil(?:ian)?\b/i, /브라질/] },
  { id: "germany", ko: "독일", en: "Germany", iso3: "DEU", patterns: [/\bgerman(?:y|ny)?\b/i, /독일/] },
  { id: "france", ko: "프랑스", en: "France", iso3: "FRA", patterns: [/\bfrench\b/i, /\bfrance\b/i, /프랑스/] },
  { id: "poland", ko: "폴란드", en: "Poland", iso3: "POL", patterns: [/\bpol(?:and|ish)\b/i, /폴란드/] },
  { id: "belarus", ko: "벨라루스", en: "Belarus", iso3: "BLR", patterns: [/\bbelarus(?:ian)?\b/i, /벨라루스/] },
  { id: "lithuania", ko: "리투아니아", en: "Lithuania", iso3: "LTU", patterns: [/\blithuania(?:n)?\b/i, /리투아니아/] },
  { id: "finland", ko: "핀란드", en: "Finland", iso3: "FIN", patterns: [/\bfinland\b/i, /\bfinnish\b/i, /핀란드/] },
  { id: "sweden", ko: "스웨덴", en: "Sweden", iso3: "SWE", patterns: [/\bswed(?:en|ish)\b/i, /스웨덴/] },
  { id: "norway", ko: "노르웨이", en: "Norway", iso3: "NOR", patterns: [/\bnorway\b/i, /\bnorwegian\b/i, /노르웨이/] },
  { id: "romania", ko: "루마니아", en: "Romania", iso3: "ROU", patterns: [/\bromania(?:n)?\b/i, /루마니아/] },
  { id: "bulgaria", ko: "불가리아", en: "Bulgaria", iso3: "BGR", patterns: [/\bbulgaria(?:n)?\b/i, /불가리아/] },
  { id: "georgia", ko: "조지아", en: "Georgia", iso3: "GEO", patterns: [/\bgeorgia(?:n)?\b/i, /조지아/] },
  { id: "armenia", ko: "아르메니아", en: "Armenia", iso3: "ARM", patterns: [/\barmenia(?:n)?\b/i, /아르메니아/] },
  { id: "azerbaijan", ko: "아제르바이잔", en: "Azerbaijan", iso3: "AZE", patterns: [/\bazerbaijan(?:i)?\b/i, /아제르바이잔/] },
  { id: "kazakhstan", ko: "카자흐스탄", en: "Kazakhstan", iso3: "KAZ", patterns: [/\bkazakhstan\b/i, /카자흐스탄/] },
  { id: "somalia", ko: "소말리아", en: "Somalia", iso3: "SOM", patterns: [/\bsomalia(?:n)?\b/i, /소말리아/] },
  { id: "sudan", ko: "수단", en: "Sudan", iso3: "SDN", patterns: [/\bsudan(?:ese)?\b/i, /수단/] },
  { id: "libya", ko: "리비아", en: "Libya", iso3: "LBY", patterns: [/\blibya(?:n)?\b/i, /리비아/] },
  { id: "nigeria", ko: "나이지리아", en: "Nigeria", iso3: "NGA", patterns: [/\bnigeria(?:n)?\b/i, /나이지리아/] },
  { id: "south-africa", ko: "남아프리카공화국", en: "South Africa", iso3: "ZAF", patterns: [/\bsouth africa\b/i, /남아프리카/] },
  { id: "argentina", ko: "아르헨티나", en: "Argentina", iso3: "ARG", patterns: [/\bargentin(?:a|e)\b/i, /아르헨티나/] },
  { id: "chile", ko: "칠레", en: "Chile", iso3: "CHL", patterns: [/\bchil(?:e|ean)\b/i, /칠레/] },
  { id: "peru", ko: "페루", en: "Peru", iso3: "PER", patterns: [/\bperu(?:vian)?\b/i, /페루/] },
  { id: "cuba", ko: "쿠바", en: "Cuba", iso3: "CUB", patterns: [/\bcuba(?:n)?\b/i, /쿠바/] },
  { id: "canada", ko: "캐나다", en: "Canada", iso3: "CAN", patterns: [/\bcanada\b/i, /\bcanadian\b/i, /캐나다/] },
  { id: "australia", ko: "호주", en: "Australia", iso3: "AUS", patterns: [/\baustralia(?:n)?\b/i, /호주/] },
  { id: "new-zealand", ko: "뉴질랜드", en: "New Zealand", iso3: "NZL", patterns: [/\bnew zealand\b/i, /뉴질랜드/] },
  { id: "spain", ko: "스페인", en: "Spain", iso3: "ESP", patterns: [/\bspain\b/i, /\bspanish\b/i, /스페인/] },
  { id: "italy", ko: "이탈리아", en: "Italy", iso3: "ITA", patterns: [/\bital(?:y|ian)\b/i, /이탈리아/] },
  { id: "netherlands", ko: "네덜란드", en: "Netherlands", iso3: "NLD", patterns: [/\bnetherlands\b/i, /\bdutch\b/i, /네덜란드/] },
  { id: "belgium", ko: "벨기에", en: "Belgium", iso3: "BEL", patterns: [/\bbelgi(?:um|an)\b/i, /벨기에/] },
  { id: "switzerland", ko: "스위스", en: "Switzerland", iso3: "CHE", patterns: [/\bswitzerland\b/i, /\bswiss\b/i, /스위스/] },
  { id: "greece", ko: "그리스", en: "Greece", iso3: "GRC", patterns: [/\bgree(?:ce|k)\b/i, /그리스/] },
  { id: "cyprus", ko: "키프로스", en: "Cyprus", iso3: "CYP", patterns: [/\bcyprus\b/i, /키프로스/] },
  // 해협·해역·운하
  { id: "hormuz", ko: "호르무즈", en: "Hormuz", patterns: [/\bhormuz\b/i, /호르무즈/] },
  { id: "suez", ko: "수에즈", en: "Suez", patterns: [/\bsuez\b/i, /수에즈/] },
  { id: "bab-el-mandeb", ko: "바브엘만데브", en: "Bab el-Mandeb", patterns: [/\bbab[- ]?el[- ]?mandeb\b/i, /바브엘만데브|밥엘만데브/] },
  { id: "malacca", ko: "말라카", en: "Malacca", patterns: [/\bmalacca\b/i, /말라카/] },
  { id: "bosporus", ko: "보스포루스", en: "Bosporus", patterns: [/\bbosphorus\b/i, /보스포루스/] },
  { id: "gibraltar", ko: "지브롤터", en: "Gibraltar", patterns: [/\bgibraltar\b/i, /지브롤터/] },
  { id: "red-sea", ko: "홍해", en: "Red Sea", patterns: [/\bred sea\b/i, /홍해/] },
  { id: "black-sea", ko: "흑해", en: "Black Sea", patterns: [/\bblack sea\b/i, /흑해/] },
  { id: "baltic-sea", ko: "발트해", en: "Baltic Sea", patterns: [/\bbaltic\b/i, /발트해/] },
  { id: "taiwan-strait", ko: "대만해협", en: "Taiwan Strait", patterns: [/\btaiwan strait\b/i, /대만해협|대만 해협/] },
  { id: "south-china-sea", ko: "남중국해", en: "South China Sea", patterns: [/\bsouth china sea\b/i, /남중국해/] },
  { id: "persian-gulf", ko: "페르시아만", en: "Persian Gulf", patterns: [/\bpersian gulf\b/i, /\barabian gulf\b/i, /페르시아만|걸프만/] },
  { id: "gulf-of-aden", ko: "아덴만", en: "Gulf of Aden", patterns: [/\bgulf of aden\b/i, /아덴만/] },
  { id: "mediterranean", ko: "지중해", en: "Mediterranean", patterns: [/\bmediterranean\b/i, /지중해/] },
  { id: "good-hope", ko: "희망봉", en: "Cape of Good Hope", patterns: [/\bgood hope\b/i, /희망봉/] },
  // 원자재·주제
  { id: "oil", ko: "원유", en: "Oil", patterns: [/\boil\b/i, /\bcrude\b/i, /\bpetroleum\b/i, /원유|석유/] },
  { id: "gas", ko: "가스", en: "Gas·LNG", patterns: [/\bgas\b/i, /\blng\b/i, /가스/] },
  { id: "tanker", ko: "유조선", en: "Tanker", patterns: [/\btanker\b/i, /유조선/] },
  { id: "shipping", ko: "해운", en: "Shipping", patterns: [/\bshipping\b/i, /\bfreight\b/i, /\bcontainer\b/i, /해운|운임|컨테이너/] },
  { id: "missile", ko: "미사일", en: "Missile", patterns: [/\bmissile\b/i, /\bballistic\b/i, /미사일|탄도/] },
  { id: "drone", ko: "드론", en: "Drone", patterns: [/\bdrone\b/i, /\buav\b/i, /드론/] },
  { id: "nuclear", ko: "핵", en: "Nuclear", patterns: [/\bnuclear\b/i, /\bwarhead\b/i, /핵무기|핵실험|원자력/] },
  { id: "semiconductor", ko: "반도체", en: "Semiconductor", patterns: [/\bsemiconductor\b/i, /\bchip\b/i, /\btsmc\b/i, /반도체/] },
  { id: "cyber", ko: "사이버", en: "Cyber", patterns: [/\bcyber\b/i, /\bransomware\b/i, /\bhack\b/i, /사이버|해킹/] },
  { id: "sanctions", ko: "제재", en: "Sanctions", patterns: [/\bsanction(?:s|ed)?\b/i, /제재/] },
  { id: "carrier", ko: "항모", en: "Carrier", patterns: [/\baircraft carrier\b/i, /\bcarrier\b/i, /항모|항공모함/] },
  { id: "ceasefire", ko: "휴전", en: "Ceasefire", patterns: [/\bceasefire\b/i, /\btruce\b/i, /휴전|정전/] },
  { id: "blockade", ko: "봉쇄", en: "Blockade", patterns: [/\bblockade\b/i, /봉쇄/] },
];

const ENTITY_BY_ID = new Map(ENTITY_TERMS.map((t) => [t.id, t]));

/** 흔한 기능어 — 키워드로 삼지 않는다 */
const STOPWORDS = new Set([
  "that", "with", "from", "this", "have", "will", "been", "were", "they", "their", "there",
  "after", "before", "about", "against", "amid", "into", "over", "under", "more", "than",
  "also", "said", "says", "report", "reports", "reported", "update", "updates", "news", "live",
  "just", "near", "area", "areas", "force", "forces", "new", "one", "two", "three", "first",
  "last", "week", "day", "days", "year", "time", "make", "made", "may", "can", "could",
  "would", "should", "has", "are", "was", "not", "for", "and", "the", "but", "its", "his",
  "her", "our", "out", "off", "who", "why", "how", "what", "when", "where", "which", "while",
  "still", "being", "onto", "upon", "among", "across", "around", "through", "during",
  "without", "within", "between", "other", "another", "local", "officials", "official",
  "government", "reportedly", "according", "sources", "source", "minister", "military",
  "state", "states", "national", "security", "international", "region", "regional",
  "today", "yesterday", "morning", "night", "video", "photo", "breaking", "alert",
]);

const COUNTRY_ALIASES: Record<string, string> = {
  iran: "IRN", israel: "ISR", russia: "RUS", "russian federation": "RUS", ukraine: "UKR",
  china: "CHN", taiwan: "TWN", "united states": "USA", "united states of america": "USA",
  usa: "USA", "u.s.": "USA", "united kingdom": "GBR", uk: "GBR", "saudi arabia": "SAU",
  "united arab emirates": "ARE", uae: "ARE", qatar: "QAT", iraq: "IRQ", syria: "SYR",
  lebanon: "LBN", yemen: "YEM", turkey: "TUR", "türkiye": "TUR", egypt: "EGY", jordan: "JOR",
  india: "IND", pakistan: "PAK", afghanistan: "AFG", "north korea": "PRK", dprk: "PRK",
  "south korea": "KOR", "republic of korea": "KOR", japan: "JPN", philippines: "PHL",
  vietnam: "VNM", "viet nam": "VNM", malaysia: "MYS", indonesia: "IDN", singapore: "SGP",
  thailand: "THA", myanmar: "MMR", burma: "MMR", panama: "PAN", venezuela: "VEN",
  colombia: "COL", mexico: "MEX", brazil: "BRA", germany: "DEU", france: "FRA", poland: "POL",
  belarus: "BLR", lithuania: "LTU", latvia: "LVA", estonia: "EST", finland: "FIN",
  sweden: "SWE", norway: "NOR", romania: "ROU", bulgaria: "BGR", georgia: "GEO",
  armenia: "ARM", azerbaijan: "AZE", kazakhstan: "KAZ", uzbekistan: "UZB",
  turkmenistan: "TKM", somalia: "SOM", sudan: "SDN", eritrea: "ERI", ethiopia: "ETH",
  djibouti: "DJI", bahrain: "BHR", kuwait: "KWT", oman: "OMN", libya: "LBY", algeria: "DZA",
  morocco: "MAR", tunisia: "TUN", nigeria: "NGA", niger: "NER", mali: "MLI", chad: "TCD",
  "democratic republic of the congo": "COD", "dr congo": "COD", rwanda: "RWA", uganda: "UGA",
  kenya: "KEN", tanzania: "TZA", mozambique: "MOZ", "south africa": "ZAF", zimbabwe: "ZWE",
  argentina: "ARG", chile: "CHL", peru: "PER", bolivia: "BOL", ecuador: "ECU", cuba: "CUB",
  haiti: "HTI", "dominican republic": "DOM", canada: "CAN", australia: "AUS",
  "new zealand": "NZL", spain: "ESP", portugal: "PRT", italy: "ITA", netherlands: "NLD",
  belgium: "BEL", switzerland: "CHE", austria: "AUT", czechia: "CZE", "czech republic": "CZE",
  slovakia: "SVK", hungary: "HUN", serbia: "SRB", croatia: "HRV", "bosnia and herzegovina": "BIH",
  kosovo: "XKX", moldova: "MDA", ireland: "IRL", iceland: "ISL", denmark: "DNK", albania: "ALB",
  "north macedonia": "MKD", montenegro: "MNE", slovenia: "SVN", bangladesh: "BGD",
  "sri lanka": "LKA", nepal: "NPL", cambodia: "KHM", laos: "LAO", mongolia: "MNG",
  brunei: "BRN", "papua new guinea": "PNG", fiji: "FJI", maldives: "MDV", greece: "GRC",
  cyprus: "CYP", palestine: "PSE", "palestinian territories": "PSE", "west bank": "PSE",
  gaza: "PSE",
};

function normalizeCountryCode(
  raw: string | null | undefined,
  alias: ReadonlyMap<string, string>,
): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/^["']+|["']+$/g, "");
  if (!cleaned) return null;
  if (/^[A-Za-z]{3}$/.test(cleaned)) return cleaned.toUpperCase();
  const key = cleaned.toLowerCase().replace(/\s+/g, " ");
  return alias.get(key) ?? COUNTRY_ALIASES[key] ?? null;
}

function buildCountryAlias(countries: readonly OntologyCountryInput[] | undefined): Map<string, string> {
  const map = new Map<string, string>();
  for (const c of countries ?? []) {
    const iso = typeof c.isoA3 === "string" ? c.isoA3.trim().toUpperCase() : "";
    if (!/^[A-Z]{3}$/.test(iso)) continue;
    if (c.name) map.set(c.name.trim().toLowerCase(), iso);
    if (c.nameLong) map.set(c.nameLong.trim().toLowerCase(), iso);
  }
  return map;
}

/* ── 텍스트 → 엔티티·키워드 ──────────────────────────────────── */

function matchEntityIds(text: string): string[] {
  if (!text) return [];
  const lower = text.toLowerCase();
  const out: string[] = [];
  for (const term of ENTITY_TERMS) {
    if (term.patterns.some((p) => p.test(text) || p.test(lower))) out.push(`ent:${term.id}`);
  }
  return out;
}

function extractLatinTokens(text: string): string[] {
  if (!text) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  const matches = text.match(/[A-Za-z][A-Za-z'-]{2,}/g) ?? [];
  for (const raw of matches) {
    const tok = raw.toLowerCase().replace(/^['-]+|['-]+$/g, "");
    if (tok.length < 4 || tok.length > 28) continue;
    if (STOPWORDS.has(tok) || seen.has(tok)) continue;
    seen.add(tok);
    out.push(`tok:${tok}`);
    if (out.length >= 10) break;
  }
  return out;
}

function extractKeywords(textParts: readonly (string | null | undefined)[], limit = 16): string[] {
  const text = textParts.filter((s): s is string => typeof s === "string" && s.length > 0).join(" \n ");
  if (!text) return [];
  const out = new Set<string>();
  for (const ent of matchEntityIds(text)) {
    out.add(ent);
    if (out.size >= limit) break;
  }
  for (const tok of extractLatinTokens(text)) {
    if (out.size >= limit) break;
    out.add(tok);
  }
  return [...out];
}

function keywordLabel(key: string, en: boolean): string {
  if (key.startsWith("ent:")) {
    const ent = ENTITY_BY_ID.get(key.slice(4));
    if (ent) return en ? ent.en : ent.ko;
    return key.slice(4);
  }
  return key.startsWith("tok:") ? key.slice(4) : key;
}

function countriesFromEntities(keywords: readonly string[], alias: ReadonlyMap<string, string>): string[] {
  const out = new Set<string>();
  for (const k of keywords) {
    if (!k.startsWith("ent:")) continue;
    const ent = ENTITY_BY_ID.get(k.slice(4));
    const iso = ent?.iso3 ?? null;
    if (iso) out.add(iso);
  }
  // 코드가 아니라 나라 이름이 들어온 경우(예: 엔티티에 iso3가 없는 항목)는 별칭표로 보완
  void alias;
  return [...out];
}

/* ── 시간·수치 도우미 ────────────────────────────────────────── */

function parseEpochMs(value: number | string | null | undefined): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function finiteCoord(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/* ── 그래프 만들기 ───────────────────────────────────────────── */

const INFRA_PROXIMITY_KM = 320;
const INFRA_PROXIMITY_TOP = 3;
const EVENT_PROXIMITY_KM = 160;
const EVENT_PROXIMITY_TOP = 2;
const KEYWORD_EDGE_TOP = 3;
const COUNTRY_EDGE_TOP = 2;
const KEYWORD_POSTING_CAP = 40;
const CABLE_PROXIMITY_KM = 150;
const CABLE_EDGE_TOP = 2;
const MARKET_FOCUS_KM = 300;

const INFRA_KIND_PRIORITY: Record<string, number> = {
  chokepoint: 100,
  "cable-landing": 92,
  port: 88,
  "lng-terminal": 86,
  "oil-refinery": 84,
  "nuclear-site": 82,
  "critical-node": 80,
  "internet-exchange": 76,
  "military-base": 72,
  airport: 70,
  "logistics-hub": 68,
  "submarine-tunnel": 64,
  "missile-test-site": 62,
  "strategic-missile-base": 60,
  "economic-center": 56,
  "ai-data-center": 54,
  "sanctions-entity": 50,
};

function infraWeight(kind: string, tier: number | undefined): number {
  const tierBoost = tier === 1 ? 12 : tier === 2 ? 6 : 0;
  if (kind === "chokepoint") return clamp(80 + tierBoost, 0, 99);
  const base = INFRA_KIND_PRIORITY[kind] != null ? 48 + Math.round((INFRA_KIND_PRIORITY[kind] - 50) * 0.4) : 42;
  return clamp(base + tierBoost, 0, 99);
}

function tickerChangeMap(
  tickers: OntologyBuildInput["tickers"],
): Map<string, number | null> {
  const out = new Map<string, number | null>();
  if (!tickers) return out;
  if (typeof (tickers as ReadonlyMap<string, number | null>).get === "function") {
    for (const [sym, pct] of tickers as ReadonlyMap<string, number | null>) {
      if (typeof sym === "string" && sym) out.set(sym, typeof pct === "number" && Number.isFinite(pct) ? pct : null);
    }
  } else {
    for (const row of tickers as readonly { symbol: string; changePercent?: number | null }[]) {
      if (!row || typeof row.symbol !== "string" || !row.symbol) continue;
      out.set(row.symbol, typeof row.changePercent === "number" && Number.isFinite(row.changePercent) ? row.changePercent : null);
    }
  }
  return out;
}

function marketLinkMap(marketLinks: OntologyBuildInput["marketLinks"]): Map<string, OntologyMarketLinkInput> {
  const out = new Map<string, OntologyMarketLinkInput>();
  if (!marketLinks) return out;
  if (typeof (marketLinks as ReadonlyMap<string, OntologyMarketLinkInput>).get === "function") {
    for (const [itemId, link] of marketLinks as ReadonlyMap<string, OntologyMarketLinkInput>) {
      if (itemId && link?.marketId) out.set(itemId, link);
    }
  } else {
    for (const row of marketLinks as readonly (OntologyMarketLinkInput & { itemId: string })[]) {
      if (row?.itemId && row.marketId) out.set(row.itemId, row);
    }
  }
  return out;
}

function symbolForLabel(label: string): string | null {
  const sym = TICKER_LABEL_TO_SYMBOL[label.trim()];
  return sym && sym.length > 0 ? sym : null;
}

function pathMidPoint(points: readonly { lat: number; lng: number }[]): { lat: number; lng: number } | null {
  const valid = points.filter((p) => finiteCoord(p.lat, p.lng));
  if (valid.length === 0) return null;
  return valid[Math.floor(valid.length / 2)] ?? null;
}

/**
 * 현재 로드된 실제 데이터로 온톨로지 관계 그래프를 만든다.
 * 같은 입력 → 같은 출력(정렬·id 모두 결정론적).
 */
export function buildEntityGraph(input: OntologyBuildInput): OntologyGraph {
  const now = typeof input.now === "number" && Number.isFinite(input.now) ? input.now : Date.now();
  const limits: OntologyGraphLimits = { ...DEFAULT_ONTOLOGY_LIMITS, ...(input.limits ?? {}) };
  const alias = buildCountryAlias(input.countries);
  const quotedTickers = tickerChangeMap(input.tickers);
  const links = marketLinkMap(input.marketLinks);

  const nodes: OntologyNode[] = [];
  const seenIds = new Set<string>();
  const addNode = (node: OntologyNode): void => {
    if (seenIds.has(node.id)) return;
    seenIds.add(node.id);
    nodes.push(node);
  };

  /* 1) 사건 (GDELT 등 실제 사건) */
  const eventNodes: OntologyNode[] = [];
  const rawEvents = [...(input.events ?? [])];
  rawEvents.sort((a, b) => {
    const aw = typeof a.tensionScore === "number" && Number.isFinite(a.tensionScore) ? a.tensionScore : (a.severity ?? 0) * 12;
    const bw = typeof b.tensionScore === "number" && Number.isFinite(b.tensionScore) ? b.tensionScore : (b.severity ?? 0) * 12;
    if (bw !== aw) return bw - aw;
    const at = parseEpochMs(a.createdAt) ?? parseEpochMs(a.eventDate) ?? 0;
    const bt = parseEpochMs(b.createdAt) ?? parseEpochMs(b.eventDate) ?? 0;
    if (bt !== at) return bt - at;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  for (const ev of rawEvents) {
    const coord = finiteCoord(ev.lat, ev.lng);
    if (!coord || !ev.id) continue;
    if (eventNodes.length >= limits.events) break;
    const title = (ev.title ?? "").trim();
    const category = (ev.category ?? "").trim();
    const countryText = (ev.country ?? "").trim();
    const at = parseEpochMs(ev.createdAt) ?? parseEpochMs(ev.eventDate);
    const countryCodes = [
      normalizeCountryCode(ev.country, alias),
      normalizeCountryCode(ev.actor1Country, alias),
      normalizeCountryCode(ev.actor2Country, alias),
    ].filter((c): c is string => Boolean(c));
    const keywords = extractKeywords([title, category, countryText, ev.actor1Country, ev.actor2Country]);
    const tension = typeof ev.tensionScore === "number" && Number.isFinite(ev.tensionScore)
      ? ev.tensionScore
      : clamp((ev.severity ?? 0) * 12, 1, 99);
    const sev = typeof ev.severity === "number" && Number.isFinite(ev.severity) ? ev.severity : null;
    const summaryParts = [category || null, sev != null ? `심각도 ${sev}` : null, countryText || null].filter(Boolean);
    eventNodes.push({
      id: `event:${ev.id}`,
      refId: ev.id,
      kind: "event",
      label: title || summaryParts.slice(0, 2).join(" · ") || `${category || "사건"} ${ev.id}`,
      lat: coord.lat,
      lng: coord.lng,
      at,
      countryCodes: [...new Set(countryCodes)].slice(0, 3),
      keywords,
      weight: clamp(Math.round(tension), 1, 99),
      summary: summaryParts.join(" · ") || undefined,
      source: "GDELT/ACLED",
      url: ev.sourceUrl ?? undefined,
      place: countryText || undefined,
    });
  }

  /* 2) 속보 (수신함 스택 — 실제 타임스탬프) */
  const breakingNodes: OntologyNode[] = [];
  const rawBreaking = [...(input.breaking ?? [])];
  rawBreaking.sort((a, b) => (b.at - a.at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const item of rawBreaking) {
    const coord = finiteCoord(item.lat, item.lng);
    if (!coord || !item.id || !Number.isFinite(item.at)) continue;
    if (breakingNodes.length >= limits.breaking) break;
    const age = now - item.at;
    const fresh = age <= 6 * 3_600_000 ? 85 : age <= 24 * 3_600_000 ? 72 : age <= 48 * 3_600_000 ? 58 : age <= 7 * 86_400_000 ? 38 : 22;
    const verdictBoost = item.verdict === "confirmed" ? 8 : item.verdict === "likely" ? 4 : 0;
    const detail = (item.detail ?? "").trim();
    const keywords = extractKeywords([item.title, item.titleEn, detail, item.detailEn, item.place]);
    breakingNodes.push({
      id: `breaking:${item.id}`,
      refId: item.id,
      kind: "breaking",
      label: (item.title || item.titleEn || item.id).trim(),
      labelEn: item.titleEn,
      lat: coord.lat,
      lng: coord.lng,
      at: item.at,
      countryCodes: [],
      keywords,
      weight: clamp(fresh + verdictBoost, 1, 99),
      summary: detail ? detail.slice(0, 160) : (item.place || undefined),
      source: item.sourceLabel || item.source || undefined,
      url: item.url,
      place: item.place,
    });
  }

  /* 3) 수렴 경보 (실제 저장소의 3축 이상 경보) */
  const convergenceNodes: OntologyNode[] = [];
  const rawConvergence = [...(input.convergence ?? [])];
  rawConvergence.sort((a, b) => (b.at - a.at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const target of rawConvergence) {
    const coord = finiteCoord(target.lat, target.lng);
    if (!coord || !target.id || !Number.isFinite(target.at)) continue;
    if (convergenceNodes.length >= limits.convergence) break;
    const keywords = extractKeywords([
      target.nameKo,
      target.nameEn,
      target.titleKo,
      target.titleEn,
      ...(target.axesKo ?? []),
    ]);
    convergenceNodes.push({
      id: `convergence:${target.id}`,
      refId: target.id,
      kind: "convergence",
      label: target.nameKo || target.nameEn || target.id,
      labelEn: target.nameEn,
      lat: coord.lat,
      lng: coord.lng,
      at: target.at,
      countryCodes: [...new Set(countriesFromEntities(keywords, alias))],
      keywords,
      weight: clamp((target.tier === "critical" ? 95 : 80) + (target.axisCount ?? 0), 1, 99),
      summary: target.factKo || target.titleKo || undefined,
      source: "수렴 경보",
    });
  }

  /* 4) 인프라 (현재 켜져 화면에 로드된 StaticPoint) */
  const infraNodes: OntologyNode[] = [];
  const rawInfra = [...(input.infra ?? [])];
  rawInfra.sort((a, b) => {
    const ap = INFRA_KIND_PRIORITY[a.kind] ?? 40;
    const bp = INFRA_KIND_PRIORITY[b.kind] ?? 40;
    if (bp !== ap) return bp - ap;
    const at = a.tier ?? 9;
    const bt = b.tier ?? 9;
    if (at !== bt) return at - bt;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  for (const p of rawInfra) {
    const coord = finiteCoord(p.lat, p.lng);
    if (!coord || !p.id) continue;
    if (infraNodes.length >= limits.infra) break;
    const meta = p.meta ?? {};
    const nameEn = typeof meta.nameEn === "string" ? meta.nameEn : undefined;
    const keywords = extractKeywords([p.name, nameEn]);
    const codes = [
      normalizeCountryCode(typeof meta.iso3 === "string" ? meta.iso3 : null, alias),
      normalizeCountryCode(typeof meta.country === "string" ? meta.country : null, alias),
      normalizeCountryCode(typeof meta.countryCode === "string" ? meta.countryCode : null, alias),
    ].filter((c): c is string => Boolean(c));
    const riskNote = typeof meta.riskNote === "string" ? meta.riskNote : null;
    const throughput = typeof meta.throughput === "string" ? meta.throughput : null;
    infraNodes.push({
      id: `infra:${p.id}`,
      refId: p.id,
      kind: "infra",
      label: p.name || nameEn || p.id,
      labelEn: nameEn,
      lat: coord.lat,
      lng: coord.lng,
      at: null,
      countryCodes: [...new Set(codes)],
      keywords,
      weight: infraWeight(p.kind, p.tier),
      summary: riskNote ? riskNote.slice(0, 160) : throughput ? `처리량 ${throughput}` : `인프라 · ${p.kind}`,
      source: p.kind,
    });
  }

  /* 5) 해저 케이블·파이프라인 (실제 경로의 중간점을 노드로) */
  const cableNodes: OntologyNode[] = [];
  const cablePaths: { node: OntologyNode; points: readonly { lat: number; lng: number }[] }[] = [];
  const rawCables = [...(input.cables ?? [])];
  rawCables.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const c of rawCables) {
    if (!c?.id || !Array.isArray(c.points)) continue;
    if (cableNodes.length >= limits.cables) break;
    const mid = pathMidPoint(c.points);
    if (!mid) continue;
    const label = (c.name ?? "").trim() || `${c.kind || "cable"} ${c.id}`;
    const keywords = extractKeywords([c.name, c.kind]);
    const node: OntologyNode = {
      id: `cable:${c.id}`,
      refId: c.id,
      kind: "cable",
      label,
      lat: mid.lat,
      lng: mid.lng,
      at: null,
      countryCodes: [],
      keywords,
      weight: 52,
      summary: `경로 노드 ${c.points.length}점 · ${c.kind || "submarine-cable"}`,
      source: c.kind || "submarine-cable",
    };
    cableNodes.push(node);
    cablePaths.push({ node, points: c.points });
  }

  /* 6) 예측시장 (Polymarket — 실제 focus 좌표가 있는 것만 지도 노드) */
  const marketNodes: OntologyNode[] = [];
  const rawMarkets = [...(input.markets ?? [])];
  rawMarkets.sort((a, b) => {
    const ac = Math.abs(a.change24h ?? 0);
    const bc = Math.abs(b.change24h ?? 0);
    if (bc !== ac) return bc - ac;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  for (const m of rawMarkets) {
    if (!m?.id) continue;
    if (marketNodes.length >= limits.markets) break;
    const coord = m.focus ? finiteCoord(m.focus.lat, m.focus.lng) : null;
    if (!coord) continue;
    const subjectTexts = [...(m.subjects?.ko ?? []), ...(m.subjects?.en ?? [])];
    const keywords = extractKeywords([m.question, m.eventTitle, ...subjectTexts, m.tags], 22);
    const prob = typeof m.probability === "number" && Number.isFinite(m.probability)
      ? clamp(m.probability, 0, 1)
      : null;
    const change = typeof m.change24h === "number" && Number.isFinite(m.change24h) ? m.change24h : null;
    const summaryParts = [
      prob != null ? `Polymarket ${Math.round(prob * 100)}%` : null,
      change != null ? `24h ${change >= 0 ? "+" : ""}${(change * 100).toFixed(1)}%p` : null,
      m.topic || null,
    ].filter(Boolean);
    marketNodes.push({
      id: `market:${m.id}`,
      refId: m.id,
      kind: "market",
      label: (m.question || m.eventTitle || m.id).trim(),
      lat: coord.lat,
      lng: coord.lng,
      at: null,
      countryCodes: [...new Set(countriesFromEntities(keywords, alias))],
      keywords,
      weight: clamp(Math.round(50 + Math.abs(change ?? 0) * 150), 1, 99),
      summary: summaryParts.join(" · ") || undefined,
      source: "Polymarket",
      url: m.url,
      place: m.focus?.labelKo || m.focus?.labelEn,
    });
  }

  /* 7) 티커 — 인프라의 실제 relatedTickers 라벨을 야후 심볼로 해석 */
  const infraTickerSymbols: { infraId: string; symbol: string; label: string }[] = [];
  for (const p of rawInfra) {
    const raw = p.meta?.relatedTickers;
    if (typeof raw !== "string") continue;
    const nodeId = `infra:${p.id}`;
    for (const label of raw.split("·").map((s) => s.trim()).filter(Boolean)) {
      const symbol = symbolForLabel(label);
      if (!symbol) continue;
      infraTickerSymbols.push({ infraId: nodeId, symbol, label });
    }
  }
  const tickerNodes: OntologyNode[] = [];
  const tickerSeen = new Set<string>();
  for (const row of infraTickerSymbols) {
    if (tickerSeen.has(row.symbol)) continue;
    if (tickerNodes.length >= limits.tickers) break;
    tickerSeen.add(row.symbol);
    const pct = quotedTickers.get(row.symbol);
    const hasQuote = typeof pct === "number" && Number.isFinite(pct);
    tickerNodes.push({
      id: `ticker:${row.symbol}`,
      refId: row.symbol,
      kind: "ticker",
      label: `${row.label} (${row.symbol})`,
      at: null,
      countryCodes: [],
      keywords: [],
      weight: hasQuote ? clamp(Math.round(42 + Math.abs(pct as number) * 7), 1, 99) : 30,
      summary: hasQuote
        ? `${row.symbol} ${(pct as number) >= 0 ? "+" : ""}${(pct as number).toFixed(2)}%`
        : `${row.symbol} · 시세 스냅샷 없음`,
      source: "stock-tickers",
    });
  }

  for (const list of [convergenceNodes, breakingNodes, eventNodes, infraNodes, cableNodes, marketNodes, tickerNodes]) {
    for (const n of list) addNode(n);
  }

  /* ── 엣지 ──────────────────────────────────────────────────── */

  const edgeByPair = new Map<string, OntologyEdge>();
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  const addEdge = (
    a: OntologyNode,
    b: OntologyNode,
    kind: OntologyEdgeKind,
    evidence: string,
    evidenceEn: string,
    evidenceShort: string,
    evidenceShortEn: string,
    strength: number,
    distanceKm: number | null,
  ): void => {
    if (a.id === b.id) return;
    const [from, to] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
    const pairKey = `${from}|${to}`;
    const s = round3(clamp(strength, 0.05, 0.99));
    const existing = edgeByPair.get(pairKey);
    if (existing && existing.strength >= s) return;
    const ats = [a.at, b.at].filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    edgeByPair.set(pairKey, {
      id: `e:${pairKey}`,
      from,
      to,
      kind,
      evidence,
      evidenceEn,
      evidenceShort,
      evidenceShortEn,
      strength: s,
      distanceKm: distanceKm == null ? null : Math.round(distanceKm),
      at: ats.length > 0 ? Math.max(...ats) : null,
    });
  };

  const geoInfra = infraNodes.filter((n) => n.lat != null && n.lng != null);
  const geoEvents = [...convergenceNodes, ...breakingNodes, ...eventNodes].filter((n) => n.lat != null && n.lng != null);

  const distance = (a: OntologyNode, b: OntologyNode): number =>
    haversineKm({ lat: a.lat as number, lng: a.lng as number }, { lat: b.lat as number, lng: b.lng as number });

  const infName = (n: OntologyNode): { ko: string; en: string } => ({
    ko: n.label,
    en: n.labelEn || n.label,
  });
  const evName = (n: OntologyNode): { ko: string; en: string } => ({
    ko: n.label.length > 48 ? `${n.label.slice(0, 46)}…` : n.label,
    en: (n.labelEn || n.label).length > 48 ? `${(n.labelEn || n.label).slice(0, 46)}…` : (n.labelEn || n.label),
  });

  /* ① 좌표 근접 — 사건/속보/수렴 ↔ 인프라 */
  for (const ev of geoEvents) {
    const near: { infra: OntologyNode; km: number }[] = [];
    for (const inf of geoInfra) {
      const km = distance(ev, inf);
      if (km <= INFRA_PROXIMITY_KM) near.push({ infra: inf, km });
    }
    near.sort((x, y) => x.km - y.km || (x.infra.id < y.infra.id ? -1 : 1));
    for (const { infra, km } of near.slice(0, INFRA_PROXIMITY_TOP)) {
      const e = evName(ev);
      const i = infName(infra);
      addEdge(
        ev,
        infra,
        "proximity",
        `${e.ko} ↔ ${i.ko} · ${Math.round(km)}km 근접`,
        `${e.en} ↔ ${i.en} · ${Math.round(km)}km apart`,
        `근접 ${Math.round(km)}km`,
        `${Math.round(km)}km`,
        1 - km / INFRA_PROXIMITY_KM + 0.12,
        km,
      );
    }
  }

  /* ② 좌표 근접 — 사건/속보/수렴 끼리 같은 권역 */
  for (let i = 0; i < geoEvents.length; i += 1) {
    const a = geoEvents[i]!;
    const near: { other: OntologyNode; km: number }[] = [];
    for (let j = 0; j < geoEvents.length; j += 1) {
      if (i === j) continue;
      const b = geoEvents[j]!;
      const km = distance(a, b);
      if (km <= EVENT_PROXIMITY_KM) near.push({ other: b, km });
    }
    near.sort((x, y) => x.km - y.km || (x.other.id < y.other.id ? -1 : 1));
    for (const { other, km } of near.slice(0, EVENT_PROXIMITY_TOP)) {
      const an = evName(a);
      const bn = evName(other);
      addEdge(
        a,
        other,
        "proximity",
        `${an.ko} ↔ ${bn.ko} · 같은 권역 ${Math.round(km)}km`,
        `${an.en} ↔ ${bn.en} · same area ${Math.round(km)}km`,
        `권역 ${Math.round(km)}km`,
        `${Math.round(km)}km`,
        0.8 - km / EVENT_PROXIMITY_KM * 0.5,
        km,
      );
    }
  }

  /* ③ 공통 엔티티·키워드 */
  const postings = new Map<string, string[]>();
  for (const n of nodes) {
    if (n.kind === "ticker" || n.keywords.length === 0) continue;
    for (const k of n.keywords) {
      const list = postings.get(k);
      if (list) list.push(n.id);
      else postings.set(k, [n.id]);
    }
  }
  // 같은 키워드를 가진 후보 쌍 점수 모으기 (노드별 상위만 잇기)
  type KwCandidate = { otherId: string; shared: string[]; score: number };
  const kwByNode = new Map<string, Map<string, KwCandidate>>();
  for (const [key, idsRaw] of [...postings.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (idsRaw.length < 2 || idsRaw.length > KEYWORD_POSTING_CAP) continue;
    const ids = [...idsRaw].sort();
    const specificity = key.startsWith("ent:") ? 1 : 0.72;
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const a = ids[i]!;
        const b = ids[j]!;
        const na = nodeById.get(a)!;
        const nb = nodeById.get(b)!;
        // 티커/케이블은 키워드 엣지 대상에서 제외(티커는 relatedTickers로만)
        if (na.kind === "ticker" || nb.kind === "ticker") continue;
        if (na.kind === "cable" || nb.kind === "cable") continue;
        // 사건·속보·수렴·시장이 최소 한쪽에 와야 한다
        if (na.kind === "infra" && nb.kind === "infra") continue;
        const push = (self: string, other: string) => {
          let map = kwByNode.get(self);
          if (!map) {
            map = new Map();
            kwByNode.set(self, map);
          }
          const cur = map.get(other);
          if (cur) {
            if (!cur.shared.includes(key)) cur.shared.push(key);
            cur.score += specificity;
          } else {
            map.set(other, { otherId: other, shared: [key], score: specificity });
          }
        };
        push(a, b);
        push(b, a);
      }
    }
  }
  for (const node of nodes) {
    if (node.kind === "ticker" || node.kind === "cable") continue;
    const cands = kwByNode.get(node.id);
    if (!cands || cands.size === 0) continue;
    const ranked = [...cands.values()].sort((x, y) => {
      if (y.score !== x.score) return y.score - x.score;
      if (y.shared.length !== x.shared.length) return y.shared.length - x.shared.length;
      return x.otherId < y.otherId ? -1 : 1;
    });
    for (const c of ranked.slice(0, KEYWORD_EDGE_TOP)) {
      const other = nodeById.get(c.otherId);
      if (!other) continue;
      // 이미 더 강한 같은 쌍이 있으면 addEdge가 알아서 유지한다
      const sharedSorted = [...c.shared].sort();
      const labelsKo = sharedSorted.slice(0, 3).map((k) => keywordLabel(k, false));
      const labelsEn = sharedSorted.slice(0, 3).map((k) => keywordLabel(k, true));
      const an = node.kind === "infra" ? infName(node) : evName(node);
      const bn = other.kind === "infra" ? infName(other) : evName(other);
      addEdge(
        node,
        other,
        "keyword",
        `${an.ko} ↔ ${bn.ko} · 공통어: ${labelsKo.join(", ")}`,
        `${an.en} ↔ ${bn.en} · shared: ${labelsEn.join(", ")}`,
        `공통어 ${labelsKo[0] ?? ""}`,
        labelsEn[0] ?? "",
        Math.min(0.9, 0.34 + c.score * 0.13),
        null,
      );
    }
  }

  /* ④ 국가 코드 */
  const byCountry = new Map<string, OntologyNode[]>();
  for (const n of nodes) {
    if (n.kind === "ticker" || n.kind === "infra" || n.kind === "cable") continue;
    for (const code of n.countryCodes) {
      const list = byCountry.get(code);
      if (list) list.push(n);
      else byCountry.set(code, [n]);
    }
  }
  for (const [code, listRaw] of [...byCountry.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (listRaw.length < 2) continue;
    const list = [...listRaw].sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const a of list) {
      const others = list
        .filter((b) => b.id !== a.id)
        .map((b) => ({
          b,
          km: a.lat != null && a.lng != null && b.lat != null && b.lng != null ? distance(a, b) : Number.POSITIVE_INFINITY,
        }))
        .sort((x, y) => x.km - y.km || (x.b.id < y.b.id ? -1 : 1));
      for (const { b } of others.slice(0, COUNTRY_EDGE_TOP)) {
        const an = evName(a);
        const bn = evName(b);
        addEdge(
          a,
          b,
          "country",
          `${an.ko} ↔ ${bn.ko} · 공통 국가 코드 ${code}`,
          `${an.en} ↔ ${bn.en} · shared country code ${code}`,
          `국가 ${code}`,
          `country ${code}`,
          0.6,
          null,
        );
      }
    }
  }

  /* ⑤ 예측시장 — 수신함 속보와의 실제 연결(linkNewsToMarkets 결과) */
  for (const n of [...breakingNodes, ...eventNodes]) {
    const link = links.get(n.refId);
    if (!link) continue;
    const market = marketNodes.find((m) => m.refId === link.marketId);
    if (!market) continue;
    const matched = (link.matched ?? []).filter(Boolean);
    const prob = typeof link.probability === "number" && Number.isFinite(link.probability)
      ? ` · ${Math.round(link.probability * 100)}%`
      : "";
    const an = evName(n);
    addEdge(
      n,
      market,
      "market",
      `${an.ko} ↔ ${market.label} · 예측시장 연결${matched.length > 0 ? ` (공통어: ${matched.slice(0, 3).join(", ")})` : ""}${prob}`,
      `${an.en} ↔ ${market.label} · prediction-market link${matched.length > 0 ? ` (${matched.slice(0, 3).join(", ")})` : ""}${prob}`,
      `마켓 ${link.probability != null ? `${Math.round(Math.max(0, Math.min(1, link.probability)) * 100)}%` : "연결"}`,
      `market${prob}`,
      0.9,
      null,
    );
  }

  /* ⑥ 예측시장 focus 좌표 ↔ 인근 인프라 */
  for (const market of marketNodes) {
    let best: { infra: OntologyNode; km: number } | null = null;
    for (const inf of geoInfra) {
      const km = distance(market, inf);
      if (km <= MARKET_FOCUS_KM && (!best || km < best.km)) best = { infra: inf, km };
    }
    if (!best) continue;
    addEdge(
      market,
      best.infra,
      "market",
      `${market.label.length > 44 ? `${market.label.slice(0, 42)}…` : market.label} ↔ ${best.infra.label} · 초점 좌표 ${Math.round(best.km)}km 근접`,
      `${market.label} ↔ ${best.infra.labelEn || best.infra.label} · focus point ${Math.round(best.km)}km away`,
      `마켓 초점 ${Math.round(best.km)}km`,
      `focus ${Math.round(best.km)}km`,
      0.6,
      best.km,
    );
  }

  /* ⑦ 티커 — 인프라의 relatedTickers */
  for (const row of infraTickerSymbols) {
    const infra = nodeById.get(row.infraId);
    const ticker = nodeById.get(`ticker:${row.symbol}`);
    if (!infra || !ticker) continue;
    const pct = quotedTickers.get(row.symbol);
    const quote = typeof pct === "number" && Number.isFinite(pct)
      ? ` · ${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`
      : "";
    addEdge(
      infra,
      ticker,
      "ticker",
      `${infra.label} ↔ ${row.label} (${row.symbol}) · relatedTickers${quote}`,
      `${infra.labelEn || infra.label} ↔ ${row.label} (${row.symbol}) · relatedTickers${quote}`,
      `자산 ${row.label}`,
      `asset ${row.label}`,
      0.68,
      null,
    );
  }

  /* ⑧ 케이블 경로 ↔ 경로상 가까운 인프라 */
  for (const { node: cable, points } of cablePaths) {
    if (cable.lat == null || cable.lng == null) continue;
    const perInfra: { infra: OntologyNode; km: number }[] = [];
    for (const inf of geoInfra) {
      if (inf.lat == null || inf.lng == null) continue;
      let minKm = Number.POSITIVE_INFINITY;
      // 경로 점이 많으면 균등 샘플 24점만 본다(결정론적)
      const step = Math.max(1, Math.floor(points.length / 24));
      for (let i = 0; i < points.length; i += step) {
        const pt = points[i]!;
        if (!finiteCoord(pt.lat, pt.lng)) continue;
        const km = haversineKm({ lat: inf.lat, lng: inf.lng }, pt);
        if (km < minKm) minKm = km;
      }
      if (minKm <= CABLE_PROXIMITY_KM) perInfra.push({ infra: inf, km: minKm });
    }
    perInfra.sort((x, y) => x.km - y.km || (x.infra.id < y.infra.id ? -1 : 1));
    for (const { infra, km } of perInfra.slice(0, CABLE_EDGE_TOP)) {
      addEdge(
        cable,
        infra,
        "cable",
        `${cable.label} ↔ ${infra.label} · 케이블 경로 ${Math.round(km)}km 근접`,
        `${cable.label} ↔ ${infra.labelEn || infra.label} · cable route within ${Math.round(km)}km`,
        `케이블 ${Math.round(km)}km`,
        `cable ${Math.round(km)}km`,
        0.56,
        km,
      );
    }
  }

  /* ── 정리·정렬 ────────────────────────────────────────────── */
  const sortedNodes = [...nodes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const sortedEdges = [...edgeByPair.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const counts: Record<OntologyNodeKind, number> = {
    event: 0,
    breaking: 0,
    convergence: 0,
    infra: 0,
    cable: 0,
    market: 0,
    ticker: 0,
  };
  for (const n of sortedNodes) counts[n.kind] += 1;

  return { nodes: sortedNodes, edges: sortedEdges, builtAt: now, counts };
}
