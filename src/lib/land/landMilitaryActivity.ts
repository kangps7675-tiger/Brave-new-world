/**
 * 육상 군사활동 — 6대주 × 국가별 분류의 두뇌.
 *
 * 왜 따로 두는가
 * - 해양활동(5대양)은 좌표만으로 바다가 정해진다. 육상은 **나라**가 먼저다.
 *   기사 한 줄에는 좌표가 없고 나라 이름만 있거나, 그 반대이거나, 둘 다 없다.
 * - 그래서 규칙을 한 곳에 모아 두고 API·패널·테스트가 같은 규칙을 쓰게 한다.
 *
 * 지키는 선
 * - 비공개 병력 이동의 실시간 위치는 공개 자료로 알 수 없다. 좌표를 지어내지 않는다.
 * - 나라가 글에 없으면 추측하지 않고 `국가 미상`으로 둔다. (대륙만 남는다)
 * - 해군·함정 기사는 육상 활동이 아니다. 해상 신호만 있고 육상 신호가 없으면 버린다.
 */

import { isLongformNews } from "@/lib/news/featureAnalysisNoise";

export type LandContinentId =
  | "asia"
  | "europe"
  | "africa"
  | "north-america"
  | "south-america"
  | "oceania";

export const LAND_CONTINENT_ORDER: readonly LandContinentId[] = [
  "asia",
  "europe",
  "africa",
  "north-america",
  "south-america",
  "oceania",
];

export const LAND_CONTINENT_LABEL: Record<LandContinentId, { ko: string; en: string }> = {
  asia: { ko: "아시아", en: "Asia" },
  europe: { ko: "유럽", en: "Europe" },
  africa: { ko: "아프리카", en: "Africa" },
  "north-america": { ko: "북아메리카", en: "North America" },
  "south-america": { ko: "남아메리카", en: "South America" },
  oceania: { ko: "오세아니아", en: "Oceania" },
};

export type LandCountryGroupId =
  | "us"
  | "russia"
  | "ukraine"
  | "china"
  | "south-korea"
  | "north-korea"
  | "japan"
  | "israel"
  | "iran"
  | "europe-nato"
  | "india"
  | "other"
  | "unknown";

export const LAND_GROUP_ORDER: readonly LandCountryGroupId[] = [
  "us",
  "russia",
  "ukraine",
  "china",
  "south-korea",
  "north-korea",
  "japan",
  "israel",
  "iran",
  "europe-nato",
  "india",
  "other",
  "unknown",
];

export const LAND_GROUP_LABEL: Record<LandCountryGroupId, { ko: string; en: string }> = {
  us: { ko: "미국", en: "United States" },
  russia: { ko: "러시아", en: "Russia" },
  ukraine: { ko: "우크라이나", en: "Ukraine" },
  china: { ko: "중국", en: "China" },
  "south-korea": { ko: "한국", en: "South Korea" },
  "north-korea": { ko: "북한", en: "North Korea" },
  japan: { ko: "일본", en: "Japan" },
  israel: { ko: "이스라엘", en: "Israel" },
  iran: { ko: "이란", en: "Iran" },
  "europe-nato": { ko: "유럽 · 나토", en: "Europe · NATO" },
  india: { ko: "인도", en: "India" },
  other: { ko: "기타 국가", en: "Other countries" },
  unknown: { ko: "국가 미상", en: "Country unknown" },
};

/**
 * 국가 묶음 색 — 패널 칩과 지구본 마커가 같은 색을 쓴다.
 * 색은 묶음을 빨리 알아보는 표시일 뿐, 심각도나 확실성을 뜻하지 않는다.
 */
export const LAND_GROUP_COLORS: Record<LandCountryGroupId, string> = {
  us: "#2b4170",
  russia: "#8a4b08",
  ukraine: "#3d7ab8",
  china: "#a4161a",
  "south-korea": "#1f6f43",
  "north-korea": "#6b2131",
  japan: "#b03f6e",
  israel: "#14606b",
  iran: "#7a5c00",
  "europe-nato": "#444f8c",
  india: "#c46a13",
  other: "#4b4b4b",
  unknown: "#8a8378",
};

export type LandActivityKind =
  | "exercise"
  | "border-clash"
  | "strike"
  | "air-defense"
  | "offensive"
  | "insurgency"
  | "mobilization"
  | "other";

export const LAND_KIND_LABEL: Record<LandActivityKind, { ko: string; en: string }> = {
  exercise: { ko: "훈련", en: "Exercise" },
  "border-clash": { ko: "국경 충돌", en: "Border clash" },
  strike: { ko: "공습 · 포격", en: "Strike" },
  "air-defense": { ko: "방공 · 요격", en: "Air defense" },
  offensive: { ko: "공세 · 전선", en: "Offensive" },
  insurgency: { ko: "반군 · 교전", en: "Insurgency" },
  mobilization: { ko: "동원 · 배치", en: "Mobilization" },
  other: { ko: "육상 활동", en: "Ground activity" },
};

export type LandActivitySource = "exercise" | "gdelt" | "news" | "telegram";

export const LAND_SOURCE_LABEL: Record<LandActivitySource, { ko: string; en: string }> = {
  exercise: { ko: "공식 발표 · 훈련", en: "Official exercise" },
  gdelt: { ko: "GDELT 사건 좌표", en: "GDELT event point" },
  news: { ko: "속보 보도", en: "News report" },
  telegram: { ko: "텔레그램 현장", en: "Telegram field report" },
};

/**
 * 위치가 얼마나 확실한가. 화면에서 이 말을 그대로 쓴다.
 * - coordinate: 좌표가 자료에 들어 있음 (GDELT·훈련)
 * - city: 기사 본문 지명 매칭 — 기사가 말한 도시. 정확한 지점은 아님.
 * - country: 나라만 확인. 지도에 점을 찍지 않는다.
 * - continent: 대륙만 확인. 지도에 점을 찍지 않는다.
 */
export type LandPrecision = "coordinate" | "city" | "country" | "continent" | "unknown";

/** 육상 활동의 최소 단위 — API 응답·패널·테스트가 같이 쓴다. */
export type LandActivityItem = {
  id: string;
  /** 원문 제목 — 보통 영어 */
  title: string;
  /** 한국어 제목 (번역이 있으면). 화면 언어가 ko일 때 이걸 먼저 쓴다 */
  titleKo?: string | null;
  /** 영어 제목 (번역이 있으면). 화면 언어가 en일 때 이걸 먼저 쓴다 */
  titleEn?: string | null;
  summary: string | null;
  url: string | null;
  publisher: string | null;
  publishedAt: string | null;
  lat: number | null;
  lng: number | null;
  placeLabel: string | null;
  precision: LandPrecision;
  continent: LandContinentId | null;
  countryIso3: string | null;
  countryName: { ko: string; en: string } | null;
  group: LandCountryGroupId;
  kind: LandActivityKind;
  source: LandActivitySource;
  /** 원자료가 남긴 근거 한 줄 — 예: "GDELT · land-war" */
  evidence: string | null;
};

/* ────────────────────────────── 낱말 사전 ────────────────────────────── */

/**
 * 육상 활동의 낱말은 두 층이다.
 *
 *  강한 신호 — 이 말이 있으면 사건 자체가 육상 군사활동이다.
 *              (포격·공습·교전·병력·전선·반군 …)
 *  약한 신호 — 군사 문맥일 수도, 아닐 수도 있다.
 *              (훈련·배치·미사일·드론 …) 이 말만 있으면 '막는 말'(VETO)이 없는지 본다.
 *
 * 왜 나누는가: "호랑이를 쫓으려 드론과 특수부대를 배치"처럼 군사 낱말이 섞인
 * 비군사 기사가 육상 활동으로 새어 들어왔다. 2026-12-29부터 강한 신호가 하나도 없으면
 * 약한 신호만으로는 육상 활동·종류(kind) 어느 쪽도 만들지 않는다 — 약한 낱말 단독의
 * '훈련·방공' 카드 승격을 막는다.
 */
const STRONG_LAND_KEYWORDS: readonly string[] = [
  "ground offensive",
  "ground operation",
  "ground forces",
  "troops",
  "soldiers",
  "infantry",
  "armored",
  "artillery",
  "shelling",
  "shelled",
  "bombardment",
  "airstrike",
  "air strike",
  "drone strike",
  "missile strike",
  "rocket attack",
  "border clash",
  "border skirmish",
  "cross-border",
  "incursion",
  "frontline",
  "front line",
  "front-line",
  "offensive",
  "counteroffensive",
  "encirclement",
  "militant",
  "insurgent",
  "rebel",
  "militia",
  "jihadist",
  "ambush",
  "mobilization",
  "mobilisation",
  "conscription",
  "air defense",
  "air defence",
  "air-defense",
  "intercept",
  "landmine",
  "land mine",
  "ied",
  "ceasefire violation",
  "공습",
  "포격",
  "폭격",
  "미사일 공격",
  "로켓 공격",
  "지상군",
  "지상 작전",
  "육상",
  "육군",
  "교전",
  "국경 충돌",
  "월경",
  "진격",
  "전선",
  "공세",
  "반격",
  "병력",
  "사단",
  "여단",
  "포병",
  "기갑",
  "전차",
  "반군",
  "민병대",
  "무장단체",
  "무장 세력",
  "매복",
  "기습",
  "동원",
  "징집",
  "방공",
  "요격",
  "지뢰",
  "정전 위반",
  "휴전 위반",
];

const WEAK_LAND_KEYWORDS: readonly string[] = [
  "drill",
  "exercise",
  "maneuver",
  "manoeuvre",
  "war game",
  "wargame",
  "deployment",
  "deployed",
  "missile",
  "rocket",
  "drone",
  "military",
  "defense",
  "defence",
  "army",
  "artillery unit",
  "battalion",
  "brigade",
  "raid",
  "advance",
  "troop",
  "훈련",
  "연습",
  "기동훈련",
  "합동훈련",
  "배치",
  "공격",
  "부대",
  "전투",
  "미사일",
  "드론",
  "군사",
  "침공",
  "후퇴",
  "테러",
  "폭발물",
  "실사격",
];

/** 이 낱말이 함께 나오면 군사 기사가 아니다 — 약한 신호만 있을 때 기사를 버린다 */
const NON_MILITARY_VETO: readonly string[] = [
  "wildlife",
  "tiger",
  "elephant",
  "poaching",
  "zoo",
  "football",
  "basketball",
  "baseball",
  "soccer",
  "olympics",
  "box office",
  "recipe",
  "kitchen",
  "earnings",
  "stock",
  "shares",
  "cyber",
  "호랑이",
  "코끼리",
  "야생",
  "밀렵",
  "동물원",
  "축구",
  "야구",
  "농구",
  "올림픽",
  "주가",
  "실적",
  "요리",
  "주방",
  "사이버",
  "nfl",
  "nba",
  "nhl",
  "mlb",
  "quarterback",
  "touchdown",
  "interception",
  "premier league",
  "폭우",
  "호우",
  "폭설",
  "한파",
  "태풍",
  "정전",
  "누전",
];

/**
 * 바다 사정 낱말 — 유조선·해협·해군이 함께 나오면 육상 활동이 아니다.
 * 단, 아래 GROUND_EXPLICIT(포격·진격·병력처럼 땅에서만 쓰는 말)이 함께 있으면 육상으로 남긴다.
 * ("드론이 항구를 공격" — 항구는 바다 낱말이 아니고, 공격 대상은 땅이다)
 */
const MARITIME_VETO: readonly string[] = [
  "navy",
  "naval",
  "warship",
  "destroyer",
  "frigate",
  "corvette",
  "aircraft carrier",
  "carrier strike group",
  "submarine",
  "vessel",
  "tanker",
  "strait",
  "shipping",
  "maritime",
  "coast guard",
  "eez",
  "해군",
  "함정",
  "구축함",
  "호위함",
  "항공모함",
  "항모",
  "잠수함",
  "해상",
  "해협",
  "해역",
  "선박",
  "유조선",
  "해운",
  "해경",
  "기뢰",
];

/**
 * 땅에서만 쓰는 말 — 이 말이 있으면 바다 낱말이 섞여 있어도 육상 활동으로 본다.
 * ("러시아 흑해함대 기지에 포격" 같은 기사)
 */
const GROUND_EXPLICIT: readonly string[] = [
  "ground offensive",
  "ground operation",
  "ground forces",
  "troops",
  "soldiers",
  "infantry",
  "armored",
  "artillery",
  "shelling",
  "shelled",
  "bombardment",
  "airstrike",
  "air strike",
  "drone strike",
  "missile strike",
  "rocket attack",
  "border clash",
  "border skirmish",
  "cross-border",
  "incursion",
  "frontline",
  "front line",
  "offensive",
  "counteroffensive",
  "militant",
  "insurgent",
  "rebel",
  "militia",
  "ambush",
  "mobilization",
  "conscription",
  "air defense",
  "air defence",
  "intercept",
  "landmine",
  "공습",
  "포격",
  "폭격",
  "지상군",
  "지상 작전",
  "교전",
  "진격",
  "전선",
  "공세",
  "반격",
  "병력",
  "포병",
  "기갑",
  "전차",
  "사단",
  "여단",
  "반군",
  "민병대",
  "무장단체",
  "매복",
  "동원",
  "징집",
  "방공",
  "요격",
  "국경 충돌",
];

/**
 * 바다에서만 일어나는 일. 육상 신호가 하나도 없으면 이 낱말만 걸린 기사는 버린다.
 * (함정·항모·잠수함·해협 통과 기사가 육상 레이어에 섞이면 안 된다)
 */
const NAVAL_ONLY_KEYWORDS: readonly string[] = [
  "navy",
  "naval",
  "warship",
  "destroyer",
  "frigate",
  "corvette",
  "aircraft carrier",
  "carrier strike group",
  "submarine",
  "subsea",
  "vessel",
  "tanker",
  "port call",
  "freedom of navigation",
  "fonop",
  "coast guard",
  "strait transit",
  "eez",
  "해군",
  "함정",
  "구축함",
  "호위함",
  "항공모함",
  "항모",
  "잠수함",
  "해상",
  "해협",
  "해역",
  "선박",
  "유조선",
  "해경",
  "기뢰",
];

const KIND_RULES: ReadonlyArray<{ kind: LandActivityKind; words: readonly string[] }> = [
  {
    kind: "exercise",
    words: [
      "drill",
      "exercise",
      "maneuver",
      "manoeuvre",
      "war game",
      "wargame",
      "joint training",
      "live-fire",
      "live fire",
      "훈련",
      "연습",
      "기동훈련",
      "합동훈련",
      "실사격",
    ],
  },
  {
    kind: "border-clash",
    words: [
      "border clash",
      "border skirmish",
      "cross-border",
      "border firing",
      "border incursion",
      "국경 충돌",
      "국경 분쟁",
      "접경",
      "월경",
      "국지 도발",
    ],
  },
  {
    kind: "air-defense",
    words: [
      "air defense",
      "air defence",
      "intercept",
      "iron dome",
      "patriot",
      "missile defense",
      "missile defence",
      "방공",
      "요격",
      "미사일 방어",
      "포착",
    ],
  },
  {
    kind: "strike",
    words: [
      "airstrike",
      "air strike",
      "shelling",
      "shelled",
      "bombardment",
      "drone strike",
      "missile strike",
      "rocket attack",
      "artillery",
      "공습",
      "포격",
      "폭격",
      "미사일 공격",
      "로켓 공격",
      "폭탄",
    ],
  },
  {
    kind: "insurgency",
    words: [
      "militant",
      "insurgent",
      "rebel",
      "militia",
      "jihadist",
      "terror",
      "ambush",
      "반군",
      "민병대",
      "무장단체",
      "무장 세력",
      "테러",
      "매복",
      "기습",
    ],
  },
  {
    kind: "offensive",
    words: [
      "offensive",
      "counteroffensive",
      "advance",
      "encirclement",
      "frontline",
      "front line",
      "front-line",
      "공세",
      "반격",
      "진격",
      "전선",
      "포위",
    ],
  },
  {
    kind: "mobilization",
    words: [
      "mobilization",
      "mobilisation",
      "conscription",
      "troop deployment",
      "deployed troops",
      "reserve call-up",
      "동원",
      "징집",
      "병력 배치",
      "예비군",
    ],
  },
];

/** 아주 흔한 낱말이 다른 뜻으로 걸리는 이름 — 나라 이름으로 쓰지 않는다 */
const AMBIGUOUS_ALIASES = new Set(["georgia", "jordan", "chad", "turkey", "guinea"]);

export type CountryAliasEntry = {
  iso3: string;
  /** 화면에 쓰는 이름 — 한국어는 관용 표기 */
  name: { ko: string; en: string };
  continent: LandContinentId;
  /** 글에서 찾을 별칭. 영문은 낱말 경계로, 한글은 그대로 찾는다. */
  aliases: readonly string[];
};

/**
 * 글 → 나라 사전.
 *
 * 6대주를 다 덮되, 나라 이름이 실제로 기사에 나오는 것만 넣는다.
 * 수도를 함께 넣는 이유: 기사는 나라 이름 대신 도시를 쓴다("교전은 하르키우에서").
 */
const COUNTRY_ALIAS_TABLE: readonly CountryAliasEntry[] = [
  {
    iso3: "USA",
    name: { ko: "미국", en: "United States" },
    continent: "north-america",
    aliases: ["united states", "u.s.", "us army", "미국", "워싱턴", "펜타곤"],
  },
  {
    iso3: "RUS",
    name: { ko: "러시아", en: "Russia" },
    continent: "europe",
    aliases: ["russia", "russian", "moscow", "kremlin", "러시아", "모스크바", "크렘린"],
  },
  {
    iso3: "UKR",
    name: { ko: "우크라이나", en: "Ukraine" },
    continent: "europe",
    aliases: ["ukraine", "ukrainian", "kyiv", "kiev", "kharkiv", "donetsk", "zaporizhzhia", "kursk", "우크라이나", "키이우", "키예프", "하르키우", "도네츠크"],
  },
  {
    iso3: "CHN",
    name: { ko: "중국", en: "China" },
    continent: "asia",
    aliases: ["china", "chinese", "beijing", "pla", "중국", "베이징"],
  },
  {
    iso3: "KOR",
    name: { ko: "한국", en: "South Korea" },
    continent: "asia",
    aliases: ["south korea", "republic of korea", "seoul", "한국", "대한민국", "서울"],
  },
  {
    iso3: "PRK",
    name: { ko: "북한", en: "North Korea" },
    continent: "asia",
    aliases: ["north korea", "dprk", "pyongyang", "북한", "평양"],
  },
  {
    iso3: "JPN",
    name: { ko: "일본", en: "Japan" },
    continent: "asia",
    aliases: ["japan", "japanese", "tokyo", "일본", "도쿄"],
  },
  {
    iso3: "ISR",
    name: { ko: "이스라엘", en: "Israel" },
    continent: "asia",
    aliases: ["israel", "israeli", "idf", "tel aviv", "jerusalem", "이스라엘", "텔아비브", "예루살렘"],
  },
  {
    iso3: "IRN",
    name: { ko: "이란", en: "Iran" },
    continent: "asia",
    aliases: ["iran", "iranian", "irgc", "tehran", "이란", "테헤란"],
  },
  {
    iso3: "IND",
    name: { ko: "인도", en: "India" },
    continent: "asia",
    aliases: ["india", "indian army", "new delhi", "인도", "뉴델리"],
  },
  {
    iso3: "TWN",
    name: { ko: "대만", en: "Taiwan" },
    continent: "asia",
    aliases: ["taiwan", "taipei", "대만", "타이베이"],
  },
  {
    iso3: "PAK",
    name: { ko: "파키스탄", en: "Pakistan" },
    continent: "asia",
    aliases: ["pakistan", "islamabad", "파키스탄", "이슬라마바드"],
  },
  {
    iso3: "AFG",
    name: { ko: "아프가니스탄", en: "Afghanistan" },
    continent: "asia",
    aliases: ["afghanistan", "kabul", "taliban", "아프가니스탄", "카불", "탈레반"],
  },
  {
    iso3: "SYR",
    name: { ko: "시리아", en: "Syria" },
    continent: "asia",
    aliases: ["syria", "syrian", "damascus", "시리아", "다마스쿠스"],
  },
  {
    iso3: "LBN",
    name: { ko: "레바논", en: "Lebanon" },
    continent: "asia",
    aliases: ["lebanon", "hezbollah", "beirut", "레바논", "헤즈볼라", "베이루트"],
  },
  {
    iso3: "IRQ",
    name: { ko: "이라크", en: "Iraq" },
    continent: "asia",
    aliases: ["iraq", "iraqi", "baghdad", "이라크", "바그다드"],
  },
  {
    iso3: "YEM",
    name: { ko: "예멘", en: "Yemen" },
    continent: "asia",
    aliases: ["yemen", "yemeni", "houthi", "sanaa", "예멘", "후티"],
  },
  {
    iso3: "SAU",
    name: { ko: "사우디아라비아", en: "Saudi Arabia" },
    continent: "asia",
    aliases: ["saudi", "riyadh", "사우디", "리야드"],
  },
  {
    iso3: "ARE",
    name: { ko: "아랍에미리트", en: "United Arab Emirates" },
    continent: "asia",
    aliases: ["united arab emirates", "abu dhabi", "아랍에미리트", "아부다비"],
  },
  {
    iso3: "QAT",
    name: { ko: "카타르", en: "Qatar" },
    continent: "asia",
    aliases: ["qatar", "doha", "카타르", "도하"],
  },
  {
    iso3: "JOR",
    name: { ko: "요르단", en: "Jordan" },
    continent: "asia",
    aliases: ["요르단", "amman"],
  },
  {
    iso3: "THA",
    name: { ko: "태국", en: "Thailand" },
    continent: "asia",
    aliases: ["thailand", "bangkok", "태국", "방콕"],
  },
  {
    iso3: "MMR",
    name: { ko: "미얀마", en: "Myanmar" },
    continent: "asia",
    aliases: ["myanmar", "burma", "junta", "미얀마", "버마"],
  },
  {
    iso3: "VNM",
    name: { ko: "베트남", en: "Vietnam" },
    continent: "asia",
    aliases: ["vietnam", "hanoi", "베트남", "하노이"],
  },
  {
    iso3: "PHL",
    name: { ko: "필리핀", en: "Philippines" },
    continent: "asia",
    aliases: ["philippines", "manila", "필리핀", "마닐라"],
  },
  {
    iso3: "IDN",
    name: { ko: "인도네시아", en: "Indonesia" },
    continent: "asia",
    aliases: ["indonesia", "jakarta", "인도네시아", "자카르타"],
  },
  {
    iso3: "MYS",
    name: { ko: "말레이시아", en: "Malaysia" },
    continent: "asia",
    aliases: ["malaysia", "kuala lumpur", "말레이시아"],
  },
  {
    iso3: "SGP",
    name: { ko: "싱가포르", en: "Singapore" },
    continent: "asia",
    aliases: ["singapore", "싱가포르"],
  },
  {
    iso3: "BGD",
    name: { ko: "방글라데시", en: "Bangladesh" },
    continent: "asia",
    aliases: ["bangladesh", "dhaka", "방글라데시"],
  },
  {
    iso3: "LKA",
    name: { ko: "스리랑카", en: "Sri Lanka" },
    continent: "asia",
    aliases: ["sri lanka", "스리랑카"],
  },
  {
    iso3: "NPL",
    name: { ko: "네팔", en: "Nepal" },
    continent: "asia",
    aliases: ["nepal", "네팔"],
  },
  {
    iso3: "KAZ",
    name: { ko: "카자흐스탄", en: "Kazakhstan" },
    continent: "asia",
    aliases: ["kazakhstan", "카자흐스탄"],
  },
  {
    iso3: "ARM",
    name: { ko: "아르메니아", en: "Armenia" },
    continent: "asia",
    aliases: ["armenia", "yerevan", "아르메니아"],
  },
  {
    iso3: "AZE",
    name: { ko: "아제르바이잔", en: "Azerbaijan" },
    continent: "asia",
    aliases: ["azerbaijan", "baku", "아제르바이잔"],
  },
  {
    iso3: "GBR",
    name: { ko: "영국", en: "United Kingdom" },
    continent: "europe",
    aliases: ["united kingdom", "britain", "british", "london", "영국", "런던"],
  },
  {
    iso3: "FRA",
    name: { ko: "프랑스", en: "France" },
    continent: "europe",
    aliases: ["france", "french", "paris", "프랑스", "파리"],
  },
  {
    iso3: "DEU",
    name: { ko: "독일", en: "Germany" },
    continent: "europe",
    aliases: ["germany", "german", "berlin", "bundeswehr", "독일", "베를린"],
  },
  {
    iso3: "POL",
    name: { ko: "폴란드", en: "Poland" },
    continent: "europe",
    aliases: ["poland", "polish", "warsaw", "폴란드", "바르샤바"],
  },
  {
    iso3: "ITA",
    name: { ko: "이탈리아", en: "Italy" },
    continent: "europe",
    aliases: ["italy", "italian", "rome", "이탈리아", "로마"],
  },
  {
    iso3: "ESP",
    name: { ko: "스페인", en: "Spain" },
    continent: "europe",
    aliases: ["spain", "spanish", "madrid", "스페인", "마드리드"],
  },
  {
    iso3: "NLD",
    name: { ko: "네덜란드", en: "Netherlands" },
    continent: "europe",
    aliases: ["netherlands", "dutch", "네덜란드"],
  },
  {
    iso3: "BEL",
    name: { ko: "벨기에", en: "Belgium" },
    continent: "europe",
    aliases: ["belgium", "brussels", "nato headquarters", "벨기에", "브뤼셀"],
  },
  {
    iso3: "TUR",
    name: { ko: "튀르키예", en: "Türkiye" },
    continent: "europe",
    aliases: ["türkiye", "turkiye", "ankara", "튀르키예", "앙카라"],
  },
  {
    iso3: "NOR",
    name: { ko: "노르웨이", en: "Norway" },
    continent: "europe",
    aliases: ["norway", "oslo", "노르웨이"],
  },
  {
    iso3: "SWE",
    name: { ko: "스웨덴", en: "Sweden" },
    continent: "europe",
    aliases: ["sweden", "stockholm", "스웨덴", "스톡홀름"],
  },
  {
    iso3: "FIN",
    name: { ko: "핀란드", en: "Finland" },
    continent: "europe",
    aliases: ["finland", "helsinki", "핀란드", "헬싱키"],
  },
  {
    iso3: "DNK",
    name: { ko: "덴마크", en: "Denmark" },
    continent: "europe",
    aliases: ["denmark", "copenhagen", "덴마크"],
  },
  {
    iso3: "CZE",
    name: { ko: "체코", en: "Czechia" },
    continent: "europe",
    aliases: ["czech", "prague", "체코", "프라하"],
  },
  {
    iso3: "SVK",
    name: { ko: "슬로바키아", en: "Slovakia" },
    continent: "europe",
    aliases: ["slovakia", "슬로바키아"],
  },
  {
    iso3: "HUN",
    name: { ko: "헝가리", en: "Hungary" },
    continent: "europe",
    aliases: ["hungary", "budapest", "헝가리"],
  },
  {
    iso3: "ROU",
    name: { ko: "루마니아", en: "Romania" },
    continent: "europe",
    aliases: ["romania", "bucharest", "루마니아"],
  },
  {
    iso3: "BGR",
    name: { ko: "불가리아", en: "Bulgaria" },
    continent: "europe",
    aliases: ["bulgaria", "sofia", "불가리아"],
  },
  {
    iso3: "GRC",
    name: { ko: "그리스", en: "Greece" },
    continent: "europe",
    aliases: ["greece", "athens", "그리스", "아테네"],
  },
  {
    iso3: "PRT",
    name: { ko: "포르투갈", en: "Portugal" },
    continent: "europe",
    aliases: ["portugal", "lisbon", "포르투갈"],
  },
  {
    iso3: "EST",
    name: { ko: "에스토니아", en: "Estonia" },
    continent: "europe",
    aliases: ["estonia", "tallinn", "에스토니아"],
  },
  {
    iso3: "LVA",
    name: { ko: "라트비아", en: "Latvia" },
    continent: "europe",
    aliases: ["latvia", "riga", "라트비아"],
  },
  {
    iso3: "LTU",
    name: { ko: "리투아니아", en: "Lithuania" },
    continent: "europe",
    aliases: ["lithuania", "vilnius", "리투아니아"],
  },
  {
    iso3: "BLR",
    name: { ko: "벨라루스", en: "Belarus" },
    continent: "europe",
    aliases: ["belarus", "minsk", "벨라루스", "민스크"],
  },
  {
    iso3: "MDA",
    name: { ko: "몰도바", en: "Moldova" },
    continent: "europe",
    aliases: ["moldova", "몰도바"],
  },
  {
    iso3: "SRB",
    name: { ko: "세르비아", en: "Serbia" },
    continent: "europe",
    aliases: ["serbia", "belgrade", "세르비아", "베오그라드"],
  },
  {
    iso3: "XKX",
    name: { ko: "코소보", en: "Kosovo" },
    continent: "europe",
    aliases: ["kosovo", "코소보"],
  },
  {
    iso3: "BIH",
    name: { ko: "보스니아헤르체고비나", en: "Bosnia and Herzegovina" },
    continent: "europe",
    aliases: ["bosnia", "보스니아"],
  },
  {
    iso3: "CHE",
    name: { ko: "스위스", en: "Switzerland" },
    continent: "europe",
    aliases: ["switzerland", "swiss", "스위스"],
  },
  {
    iso3: "AUT",
    name: { ko: "오스트리아", en: "Austria" },
    continent: "europe",
    aliases: ["austria", "vienna", "오스트리아"],
  },
  {
    iso3: "IRL",
    name: { ko: "아일랜드", en: "Ireland" },
    continent: "europe",
    aliases: ["ireland", "아일랜드"],
  },
  {
    iso3: "HRV",
    name: { ko: "크로아티아", en: "Croatia" },
    continent: "europe",
    aliases: ["croatia", "크로아티아"],
  },
  {
    iso3: "SVN",
    name: { ko: "슬로베니아", en: "Slovenia" },
    continent: "europe",
    aliases: ["slovenia", "슬로베니아"],
  },
  {
    iso3: "EGY",
    name: { ko: "이집트", en: "Egypt" },
    continent: "africa",
    aliases: ["egypt", "cairo", "sinai", "이집트", "카이로", "시나이"],
  },
  {
    iso3: "LBY",
    name: { ko: "리비아", en: "Libya" },
    continent: "africa",
    aliases: ["libya", "tripoli", "리비아", "트리폴리"],
  },
  {
    iso3: "SDN",
    name: { ko: "수단", en: "Sudan" },
    continent: "africa",
    aliases: ["sudan", "khartoum", "darfur", "수단", "하르툼", "다르푸르"],
  },
  {
    iso3: "SSD",
    name: { ko: "남수단", en: "South Sudan" },
    continent: "africa",
    aliases: ["south sudan", "juba", "남수단"],
  },
  {
    iso3: "ETH",
    name: { ko: "에티오피아", en: "Ethiopia" },
    continent: "africa",
    aliases: ["ethiopia", "tigray", "addis ababa", "에티오피아", "티그라이"],
  },
  {
    iso3: "ERI",
    name: { ko: "에리트레아", en: "Eritrea" },
    continent: "africa",
    aliases: ["eritrea", "에리트레아"],
  },
  {
    iso3: "SOM",
    name: { ko: "소말리아", en: "Somalia" },
    continent: "africa",
    aliases: ["somalia", "al-shabaab", "mogadishu", "소말리아", "알샤바브"],
  },
  {
    iso3: "KEN",
    name: { ko: "케냐", en: "Kenya" },
    continent: "africa",
    aliases: ["kenya", "nairobi", "케냐"],
  },
  {
    iso3: "NGA",
    name: { ko: "나이지리아", en: "Nigeria" },
    continent: "africa",
    aliases: ["nigeria", "boko haram", "abuja", "나이지리아", "보코하람"],
  },
  {
    iso3: "NER",
    name: { ko: "니제르", en: "Niger" },
    continent: "africa",
    aliases: ["니제르"],
  },
  {
    iso3: "MLI",
    name: { ko: "말리", en: "Mali" },
    continent: "africa",
    aliases: ["mali", "bamako", "말리"],
  },
  {
    iso3: "BFA",
    name: { ko: "부르키나파소", en: "Burkina Faso" },
    continent: "africa",
    aliases: ["burkina faso", "부르키나파소"],
  },
  {
    iso3: "TCD",
    name: { ko: "차드", en: "Chad" },
    continent: "africa",
    aliases: ["차드"],
  },
  {
    iso3: "CMR",
    name: { ko: "카메룬", en: "Cameroon" },
    continent: "africa",
    aliases: ["cameroon", "카메룬"],
  },
  {
    iso3: "COD",
    name: { ko: "콩고민주공화국", en: "DR Congo" },
    continent: "africa",
    aliases: ["dr congo", "democratic republic of the congo", "m23", "goma", "콩고", "고마"],
  },
  {
    iso3: "RWA",
    name: { ko: "르완다", en: "Rwanda" },
    continent: "africa",
    aliases: ["rwanda", "르완다"],
  },
  {
    iso3: "UGA",
    name: { ko: "우간다", en: "Uganda" },
    continent: "africa",
    aliases: ["uganda", "우간다"],
  },
  {
    iso3: "TZA",
    name: { ko: "탄자니아", en: "Tanzania" },
    continent: "africa",
    aliases: ["tanzania", "탄자니아"],
  },
  {
    iso3: "MOZ",
    name: { ko: "모잠비크", en: "Mozambique" },
    continent: "africa",
    aliases: ["mozambique", "cabo delgado", "모잠비크"],
  },
  {
    iso3: "ZAF",
    name: { ko: "남아프리카공화국", en: "South Africa" },
    continent: "africa",
    aliases: ["south africa", "남아프리카"],
  },
  {
    iso3: "DZA",
    name: { ko: "알제리", en: "Algeria" },
    continent: "africa",
    aliases: ["algeria", "알제리"],
  },
  {
    iso3: "MAR",
    name: { ko: "모로코", en: "Morocco" },
    continent: "africa",
    aliases: ["morocco", "모로코"],
  },
  {
    iso3: "TUN",
    name: { ko: "튀니지", en: "Tunisia" },
    continent: "africa",
    aliases: ["tunisia", "튀니지"],
  },
  {
    iso3: "BEN",
    name: { ko: "베냉", en: "Benin" },
    continent: "africa",
    aliases: ["benin", "베냉"],
  },
  {
    iso3: "GHA",
    name: { ko: "가나", en: "Ghana" },
    continent: "africa",
    aliases: ["ghana", "가나"],
  },
  {
    iso3: "CIV",
    name: { ko: "코트디부아르", en: "Côte d'Ivoire" },
    continent: "africa",
    aliases: ["ivory coast", "côte d'ivoire", "코트디부아르"],
  },
  {
    iso3: "SEN",
    name: { ko: "세네갈", en: "Senegal" },
    continent: "africa",
    aliases: ["senegal", "세네갈"],
  },
  {
    iso3: "CAN",
    name: { ko: "캐나다", en: "Canada" },
    continent: "north-america",
    aliases: ["canada", "canadian", "ottawa", "캐나다"],
  },
  {
    iso3: "MEX",
    name: { ko: "멕시코", en: "Mexico" },
    continent: "north-america",
    aliases: ["mexico", "mexican", "멕시코"],
  },
  {
    iso3: "CUB",
    name: { ko: "쿠바", en: "Cuba" },
    continent: "north-america",
    aliases: ["cuba", "havana", "쿠바"],
  },
  {
    iso3: "HTI",
    name: { ko: "아이티", en: "Haiti" },
    continent: "north-america",
    aliases: ["haiti", "port-au-prince", "아이티"],
  },
  {
    iso3: "GTM",
    name: { ko: "과테말라", en: "Guatemala" },
    continent: "north-america",
    aliases: ["guatemala", "과테말라"],
  },
  {
    iso3: "VEN",
    name: { ko: "베네수엘라", en: "Venezuela" },
    continent: "south-america",
    aliases: ["venezuela", "caracas", "베네수엘라", "카라카스"],
  },
  {
    iso3: "COL",
    name: { ko: "콜롬비아", en: "Colombia" },
    continent: "south-america",
    aliases: ["colombia", "eln", "bogota", "콜롬비아"],
  },
  {
    iso3: "BRA",
    name: { ko: "브라질", en: "Brazil" },
    continent: "south-america",
    aliases: ["brazil", "brasil", "브라질"],
  },
  {
    iso3: "ARG",
    name: { ko: "아르헨티나", en: "Argentina" },
    continent: "south-america",
    aliases: ["argentina", "buenos aires", "아르헨티나"],
  },
  {
    iso3: "CHL",
    name: { ko: "칠레", en: "Chile" },
    continent: "south-america",
    aliases: ["chile", "칠레"],
  },
  {
    iso3: "PER",
    name: { ko: "페루", en: "Peru" },
    continent: "south-america",
    aliases: ["peru", "페루"],
  },
  {
    iso3: "ECU",
    name: { ko: "에콰도르", en: "Ecuador" },
    continent: "south-america",
    aliases: ["ecuador", "에콰도르"],
  },
  {
    iso3: "BOL",
    name: { ko: "볼리비아", en: "Bolivia" },
    continent: "south-america",
    aliases: ["bolivia", "볼리비아"],
  },
  {
    iso3: "GUY",
    name: { ko: "가이아나", en: "Guyana" },
    continent: "south-america",
    aliases: ["guyana", "가이아나"],
  },
  {
    iso3: "AUS",
    name: { ko: "호주", en: "Australia" },
    continent: "oceania",
    aliases: ["australia", "australian", "canberra", "호주", "호주군"],
  },
  {
    iso3: "NZL",
    name: { ko: "뉴질랜드", en: "New Zealand" },
    continent: "oceania",
    aliases: ["new zealand", "wellington", "뉴질랜드"],
  },
  {
    iso3: "PNG",
    name: { ko: "파푸아뉴기니", en: "Papua New Guinea" },
    continent: "oceania",
    aliases: ["papua new guinea", "파푸아뉴기니"],
  },
  {
    iso3: "FJI",
    name: { ko: "피지", en: "Fiji" },
    continent: "oceania",
    aliases: ["fiji", "피지"],
  },
];

/** 유럽·나토 묶음 — 이 나라들은 '유럽 · 나토' 한 칸에 모은다 */
const EUROPE_BLOC_ISO3 = new Set<string>([
  "ALB", "BEL", "BGR", "HRV", "CZE", "DNK", "EST", "FIN", "FRA", "DEU", "GRC",
  "HUN", "ISL", "ITA", "LVA", "LTU", "LUX", "MNE", "NLD", "MKD", "NOR", "POL",
  "PRT", "ROU", "SVK", "SVN", "ESP", "TUR", "GBR", "AUT", "IRL", "CHE", "SWE",
  "CYP", "MLT", "BIH", "SRB", "XKX", "MDA", "UKR",
]);

const NAMED_GROUP_BY_ISO3: Readonly<Record<string, LandCountryGroupId>> = {
  USA: "us",
  RUS: "russia",
  UKR: "ukraine",
  CHN: "china",
  KOR: "south-korea",
  PRK: "north-korea",
  JPN: "japan",
  ISR: "israel",
  IRN: "iran",
  IND: "india",
};

const ENTRY_BY_ISO3 = new Map<string, CountryAliasEntry>();
for (const entry of COUNTRY_ALIAS_TABLE) ENTRY_BY_ISO3.set(entry.iso3, entry);

const WORD_RULE_CACHE = new Map<string, RegExp>();

function wordRule(word: string): RegExp {
  const hit = WORD_RULE_CACHE.get(word);
  if (hit) return hit;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // 영문은 낱말 경계, 한글·구두점 포함 별칭은 그대로 찾는다
  const ascii = /^[\x20-\x7e]+$/.test(word);
  const rule = ascii
    ? new RegExp(`(^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, "i")
    : new RegExp(escaped);
  WORD_RULE_CACHE.set(word, rule);
  return rule;
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

/** 글에 걸린 낱말 — 같은 낱말은 한 번만 */
export function matchedWords(text: string, words: readonly string[]): string[] {
  const hay = normalizeText(text);
  if (!hay) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of words) {
    const word = raw.toLowerCase();
    if (!word || seen.has(word)) continue;
    if (wordRule(word).test(hay)) {
      seen.add(word);
      out.push(word);
    }
  }
  return out;
}

export type LandClassifyResult = {
  /** 육상 군사활동으로 볼 수 있는가 */
  land: boolean;
  /** 해상 신호만 있고 육상 신호가 없어 버렸는가 */
  navalOnly: boolean;
  kind: LandActivityKind;
  /** 걸린 육상 낱말 — 근거를 화면에 보여 줄 때 쓴다 */
  hits: readonly string[];
};

export type LandClassifyContext = {
  /** 기사 원제목 — 해설·칼럼·분석 판정에 쓴다 */
  title?: string | null;
  /** 한국어 제목(번역) — 해설·칼럼 표지 판정에 함께 쓴다 */
  titleKo?: string | null;
  /** 기사 주소 — 매체가 붙인 Opinion/Analysis 칸 */
  link?: string | null;
  /** RSS 카테고리 */
  category?: string | null;
};

/**
 * 뉴스 항목을 분류할 때 넣는 글 — 제목·한국어 제목·요약까지만.
 * 본문(bodyKo·원문 전문)은 넣지 않는다. 기사 아무 곳의 “공격·피해·전투” 한 줄로 카드가 생기던 자리다.
 */
export function landNewsText(item: {
  title: string;
  titleKo?: string | null;
  summary?: string | null;
}): string {
  return [item.title, item.titleKo ?? "", item.summary ?? ""].join(" ");
}

/**
 * 다의어·거짓친구 — 지우고 본다.
 * 기습(폭우·한파), 전선(電線 화재·정전), 인력 동원, 전투 게임, 스포츠 offensive·interception.
 */
const LAND_FALSE_FRIEND_RE = new RegExp(
  [
    // 기습: 돌발 기상 (기습 폭우·한파)
    "기습\\s?(?:폭우|호우|강우|폭설|대설|한파|추위|더위|이상\\s?기온|소나기|태풍|돌풍|강풍|우박|한기)",
    // 전선: 전기·통신 배선 (전선 화재·정전·누전·공사)
    "(?:전기|고압|가공|통신|전력|지중)?\\s?전선\\s?(?:화재|누전|정전|단전|공사|복구|절단|매설|지중화|인근|정비|교체|노후)",
    "(?:전기|고압|통신)\\s?전선",
    // 동원: 인력·물자 모집
    "(?:인력|인원|장비|물자|인력·장비|인력\\s?및\\s?장비)\\s?동원",
    // 전투: 게임
    "전투\\s?게임|게임\\s?전투",
    // offensive: 발언·마케팅·스포츠
    "\\boffensive\\s+(?:remarks?|comments?|tweets?|posts?|language|behaviou?r|content|ads?|statements?|gestures?|line|coordinator|tackles?|players?|linemen)\\b",
    "\\b(?:charm|diplomatic|political|advertising|marketing|publicity|media|pr)\\s+offensive\\b",
    // interception: 미식축구·농구 등 스포츠
    "\\b(?:nfl|nba|nhl|mlb|college|football|basketball|quarterback)\\b[^.]{0,80}\\binterceptions?\\b",
  ].join("|"),
  "gi",
);

/** 해설·분석·칼럼·전망 제목 — 사건 보도가 아니다 */
const LAND_ANALYSIS_TITLE_RE =
  /\bhow\b|\bwhy\b|\bwhat\b[^?]{0,100}?\b(?:reveals?|shows?|signals?|means?|spells?|tells)\b|\banalysis\b|\bexplainer\b|\bexplained\b|\bopinion\b|\bcolumns?\b|\btakeaways?\b|\bwhat to know\b|\bcould mean\b|분석|해설|칼럼|논평|사설|오피니언|기고|시론|전망|어떻게|무엇을|비결|역량|시사점/i;

/** 정책·예산·조달·장비/시스템 소개 — 훈련 실시·활동 사건이 아니다 */
const LAND_POLICY_EQUIPMENT_RE =
  /\b(?:data[-\s]?sharing|combat\s+edge|procurement|contract|budget\s+(?:plan|bill|request|increase)|arms\s+sale|export\s+deal|moderni[sz]ation\s+program|upgrade\s+program)\b|데이터\s?공유|시스템\s?(?:구축|개발|도입|증강)|전투력\s?강화|역량\s?(?:강화|제고)|예산\s?(?:안|편성|증액|삭감)|조달|수출\s?(?:계약|허가)|양산|전력화|현대화\s?사업|성능\s?개량/i;

function emptyLandResult(navalOnly = false): LandClassifyResult {
  return { land: false, navalOnly, kind: "other", hits: [] };
}

/**
 * 글 한 덩어리를 육상 군사활동으로 볼지, 어떤 종류인지.
 *
 * 해상 낱말이 있어도 육상 낱말이 함께 있으면 육상으로 본다
 * ("드론이 항구를 공습" — 바다 기사가 아니라 육상 타격이다).
 *
 * 약한 낱말만으로는 육상 활동이 아니다 — 강한 신호(포격·병력·교전 …)가 있어야 한다.
 * 해설·칼럼·정책·장비 소개와 다의어 거짓친구는 먼저 걸러 낸다.
 */
export function classifyLandText(text: string, context?: LandClassifyContext): LandClassifyResult {
  const headline = (context?.titleKo?.trim() || context?.title?.trim() || text.split("\n")[0] || "").trim();
  // 해설·칼럼·분석·정책·장비 소개 — 기사 제목·주소·카테고리 표지를 먼저 본다
  const longformTitles = [context?.title, context?.titleKo, headline].filter(
    (value): value is string => Boolean(value && value.trim()),
  );
  if (
    longformTitles.some((title) =>
      isLongformNews({ title, link: context?.link, category: context?.category }),
    )
  ) {
    return emptyLandResult();
  }
  if (longformTitles.some((title) => LAND_ANALYSIS_TITLE_RE.test(title))) return emptyLandResult();
  if (
    LAND_POLICY_EQUIPMENT_RE.test(headline) ||
    (context?.title ? LAND_POLICY_EQUIPMENT_RE.test(context.title) : false) ||
    (context?.titleKo ? LAND_POLICY_EQUIPMENT_RE.test(context.titleKo) : false)
  ) {
    return emptyLandResult();
  }

  // 다의어·거짓친구는 지우고 센다
  const cleaned = text.replace(LAND_FALSE_FRIEND_RE, " ");
  const strong = matchedWords(cleaned, STRONG_LAND_KEYWORDS);
  const weak = matchedWords(cleaned, WEAK_LAND_KEYWORDS);
  const groundExplicit = matchedWords(cleaned, GROUND_EXPLICIT);
  const navalHits = matchedWords(cleaned, NAVAL_ONLY_KEYWORDS);
  const maritime = matchedWords(cleaned, MARITIME_VETO);
  const nonMilitary = matchedWords(cleaned, NON_MILITARY_VETO);

  // 약한 낱말만 걸리면 육상 활동이 아니다 — '훈련·방공·공세' 카드로 승격하지 않는다
  if (strong.length === 0) return emptyLandResult(navalHits.length > 0);

  // 야생·스포츠·금융·사이버, 그리고 바다 사정 — '땅에서만 쓰는 말'이 없으면 버린다
  const vetoed =
    (nonMilitary.length > 0 && groundExplicit.length === 0) ||
    (maritime.length > 0 && groundExplicit.length === 0);
  if (vetoed) return emptyLandResult(navalHits.length > 0);

  return {
    land: true,
    navalOnly: false,
    kind: kindOf(cleaned),
    hits: [...strong, ...weak],
  };
}

function kindOf(text: string): LandActivityKind {
  let best: { kind: LandActivityKind; score: number } | null = null;
  for (const rule of KIND_RULES) {
    const score = matchedWords(text, rule.words).length;
    if (score > 0 && (!best || score > best.score)) best = { kind: rule.kind, score };
  }
  return best?.kind ?? "other";
}

export type CountryHit = {
  iso3: string;
  name: { ko: string; en: string };
  continent: LandContinentId;
  hits: number;
  /** 글에서 처음 나온 위치 — 여러 나라가 걸릴 때 순서를 가른다 */
  firstIndex: number;
};

/**
 * 글에서 나라 찾기 — 가장 많이·먼저 나온 나라 하나를 고른다.
 * 나라가 없으면 null. (억지 추측 금지)
 */
export function detectCountry(text: string): CountryHit | null {
  const hay = normalizeText(text);
  if (!hay) return null;
  let best: CountryHit | null = null;
  for (const entry of COUNTRY_ALIAS_TABLE) {
    let hits = 0;
    let firstIndex = Number.POSITIVE_INFINITY;
    for (const alias of entry.aliases) {
      const lower = alias.toLowerCase();
      if (AMBIGUOUS_ALIASES.has(lower)) continue;
      if (!wordRule(lower).test(hay)) continue;
      hits += 1;
      const at = hay.indexOf(lower);
      if (at >= 0 && at < firstIndex) firstIndex = at;
    }
    if (hits === 0) continue;
    if (
      !best ||
      hits > best.hits ||
      (hits === best.hits && firstIndex < best.firstIndex)
    ) {
      best = { iso3: entry.iso3, name: entry.name, continent: entry.continent, hits, firstIndex };
    }
  }
  return best;
}

export function countryEntry(iso3: string | null | undefined): CountryAliasEntry | null {
  if (!iso3) return null;
  return ENTRY_BY_ISO3.get(iso3.toUpperCase()) ?? null;
}

export function groupForCountry(iso3: string | null | undefined): LandCountryGroupId {
  if (!iso3) return "unknown";
  const code = iso3.toUpperCase();
  const named = NAMED_GROUP_BY_ISO3[code];
  if (named) return named;
  if (EUROPE_BLOC_ISO3.has(code)) return "europe-nato";
  const entry = ENTRY_BY_ISO3.get(code);
  if (!entry) return "unknown";
  return "other";
}

export function countryNameFor(iso3: string | null | undefined): { ko: string; en: string } | null {
  const entry = countryEntry(iso3);
  if (entry) return entry.name;
  if (!iso3) return null;
  const code = iso3.toUpperCase();
  let ko = code;
  let en = code;
  try {
    ko = new Intl.DisplayNames(["ko"], { type: "region" }).of(code) ?? code;
    en = new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    /* 코드 그대로 */
  }
  return { ko, en };
}

/* ────────────────────────────── 대륙 판정 ────────────────────────────── */

/**
 * 좌표 → 대륙 (거친 상자 판정).
 *
 * 실제 서비스에서는 나라 폴리곤이 대륙을 정확히 알려 준다(GeoJSON `continent`).
 * 이 함수는 폴리곤을 못 쓸 때(로컬·시험·섬 주변) 쓰는 **보조** 판정이다.
 * 상자가 겹치는 곳은 좁은 상자부터 본다. 바다 한가운데면 null — 대륙을 지어내지 않는다.
 */
const CONTINENT_BOXES: ReadonlyArray<{
  continent: LandContinentId;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  priority: number;
}> = [
  { continent: "europe", minLat: 36, maxLat: 71.5, minLng: -11, maxLng: 40, priority: 3 },
  { continent: "europe", minLat: 49, maxLat: 60.5, minLng: 40, maxLng: 60, priority: 2 },
  { continent: "oceania", minLat: -48, maxLat: -9, minLng: 110, maxLng: 180, priority: 3 },
  { continent: "oceania", minLat: -48, maxLat: -29, minLng: 160, maxLng: 180, priority: 3 },
  { continent: "oceania", minLat: -22, maxLat: 0, minLng: 160, maxLng: 180, priority: 2 },
  { continent: "africa", minLat: -35, maxLat: 37.5, minLng: -18, maxLng: 51.5, priority: 2 },
  { continent: "south-america", minLat: -56, maxLat: 12.5, minLng: -82, maxLng: -34, priority: 2 },
  { continent: "north-america", minLat: 7, maxLat: 72, minLng: -170, maxLng: -52, priority: 2 },
  { continent: "north-america", minLat: 14, maxLat: 33, minLng: -120, maxLng: -60, priority: 1 },
  { continent: "asia", minLat: -11, maxLat: 55, minLng: 51, maxLng: 150, priority: 1 },
  { continent: "asia", minLat: -11, maxLat: 8, minLng: 95, maxLng: 141, priority: 3 },
  { continent: "asia", minLat: 12, maxLat: 55, minLng: 34, maxLng: 63, priority: 2 },
  { continent: "asia", minLat: 25, maxLat: 46, minLng: 44, maxLng: 63, priority: 3 },
  { continent: "asia", minLat: 30, maxLat: 46, minLng: 128, maxLng: 146, priority: 3 },
  { continent: "asia", minLat: 51, maxLat: 78, minLng: 40, maxLng: 180, priority: 0 },
];

export function continentFromLatLng(lat: number, lng: number): LandContinentId | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -60) return null; // 남극은 6대주 밖
  let best: { continent: LandContinentId; priority: number } | null = null;
  for (const box of CONTINENT_BOXES) {
    if (lat < box.minLat || lat > box.maxLat) continue;
    if (lng < box.minLng || lng > box.maxLng) continue;
    if (!best || box.priority > best.priority) best = { continent: box.continent, priority: box.priority };
  }
  return best?.continent ?? null;
}

/** 라틴아메리카·카리브가 북미 상자에 걸리는 것을 막는 보조 — 남미 상자 우선 */
export function continentForCountry(iso3: string | null | undefined): LandContinentId | null {
  return countryEntry(iso3)?.continent ?? null;
}

/* ────────────────────────────── 폴리곤 판정 ────────────────────────────── */

export type Ring = number[][];
export type PolygonRings = Ring[];

/** 폴리곤 묶음의 경계 상자 — 점 하나를 볼 때 나라 전체를 훑지 않기 위해 */
export function polygonBBox(polygons: readonly PolygonRings[]): {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
} | null {
  let minLat = Number.POSITIVE_INFINITY;
  let maxLat = Number.NEGATIVE_INFINITY;
  let minLng = Number.POSITIVE_INFINITY;
  let maxLng = Number.NEGATIVE_INFINITY;
  for (const rings of polygons) {
    for (const ring of rings) {
      for (const point of ring) {
        const lng = point[0];
        const lat = point[1];
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
      }
    }
  }
  if (!Number.isFinite(minLat) || !Number.isFinite(minLng)) return null;
  return { minLat, maxLat, minLng, maxLng };
}

/** 광선 투사 — 링 하나에 점이 들어 있는가 */
function pointInRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i]![0]!;
    const yi = ring[i]![1]!;
    const xj = ring[j]![0]!;
    const yj = ring[j]![1]!;
    const intersects = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** 폴리곤(첫 링 = 외곽, 나머지 = 구멍)에 점이 들어 있는가 */
export function pointInPolygons(lng: number, lat: number, polygons: readonly PolygonRings[]): boolean {
  for (const rings of polygons) {
    if (!rings.length) continue;
    if (!pointInRing(lng, lat, rings[0]!)) continue;
    let inHole = false;
    for (let i = 1; i < rings.length; i += 1) {
      if (pointInRing(lng, lat, rings[i]!)) {
        inHole = true;
        break;
      }
    }
    if (!inHole) return true;
  }
  return false;
}

/* ────────────────────────────── 집계 ────────────────────────────── */

/** 화면 언어에 맞는 제목 — 그 언어 번역이 있으면 그것, 없으면 원문 */
export function activityTitle(
  item: Pick<LandActivityItem, "title" | "titleKo" | "titleEn">,
  lang: "ko" | "en",
): string {
  if (lang === "ko") {
    const ko = item.titleKo?.trim();
    if (ko) return ko;
  } else {
    const en = item.titleEn?.trim();
    if (en) return en;
  }
  return item.title;
}

/**
 * 같은 사건이 여러 곳에서 오는 일이 흔하다(GDELT·뉴스·텔레그램).
 * 제목을 소문자·공백 정리해 열쇠로 쓰고, 먼저 온 것을 남긴다.
 * 단, 출처가 다르면 남겨 둔다 — 교차 확인 자체가 정보다.
 */
export function activityKey(item: Pick<LandActivityItem, "title" | "source" | "countryIso3">): string {
  const title = normalizeText(item.title).replace(/[^\p{L}\p{N} ]+/gu, "");
  return `${item.source}:${item.countryIso3 ?? "-"}:${title.slice(0, 120)}`;
}

export function dedupeActivities(items: readonly LandActivityItem[]): LandActivityItem[] {
  const seen = new Set<string>();
  const out: LandActivityItem[] = [];
  for (const item of items) {
    const key = activityKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function timeOf(item: LandActivityItem): number {
  const t = item.publishedAt ? Date.parse(item.publishedAt) : Number.NaN;
  return Number.isFinite(t) ? t : 0;
}

export function sortActivities(items: readonly LandActivityItem[]): LandActivityItem[] {
  return [...items].sort((a, b) => {
    const diff = timeOf(b) - timeOf(a);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

export type LandActivityTotals = {
  items: number;
  located: number;
  continents: Record<LandContinentId, number>;
  groups: Record<LandCountryGroupId, number>;
};

export function totalizeActivities(items: readonly LandActivityItem[]): LandActivityTotals {
  const continents = Object.fromEntries(
    LAND_CONTINENT_ORDER.map((id) => [id, 0]),
  ) as Record<LandContinentId, number>;
  const groups = Object.fromEntries(
    LAND_GROUP_ORDER.map((id) => [id, 0]),
  ) as Record<LandCountryGroupId, number>;
  let located = 0;
  for (const item of items) {
    if (item.continent) continents[item.continent] += 1;
    groups[item.group] += 1;
    if (item.lat != null && item.lng != null) located += 1;
  }
  return { items: items.length, located, continents, groups };
}

/** 자료별로 몇 건 왔고 몇 건 남았는지 — '못 받음'을 숨기지 않는다 */
export type LandActivitySourceStatus = {
  received: number;
  kept: number;
  error?: string;
};

export type LandActivityResponse = {
  fetchedAt: string;
  days: number;
  items: LandActivityItem[];
  totals: LandActivityTotals;
  sources: Record<LandActivitySource, LandActivitySourceStatus>;
  honesty: { ko: string; en: string };
  /** 제목 번역 상태 — 화면은 읽지 않는다. 원문이 남은 까닭을 확인할 때 본다 */
  titleLocalization?: {
    candidates: number;
    attempted: number;
    translated: number;
    deferred: number;
  } | null;
};

/** 화면 문구 — 없는 자료를 있는 척하지 않는다 */
export const LAND_HONESTY_NOTE = {
  ko: "공개된 공식 발표·전선 보도·GDELT 사건 좌표·텔레그램 현장 보고만 모았습니다. 비공개 병력 이동의 실시간 위치는 공개 자료로 확인할 수 없어 표시하지 않습니다. 나라가 특정되지 않는 소식은 대륙만 적고 국가 미상으로 둡니다.",
  en: "Built only from public official announcements, front-line reporting, GDELT event points and Telegram field reports. Real-time positions of undisclosed troop movements cannot be verified from open sources and are not shown. Items without a named country keep only their continent and are marked country unknown.",
};

export const LAND_PRECISION_LABEL: Record<LandPrecision, { ko: string; en: string }> = {
  coordinate: { ko: "좌표", en: "Coordinates" },
  city: { ko: "기사 지명", en: "Named in article" },
  country: { ko: "국가만", en: "Country only" },
  continent: { ko: "대륙만", en: "Continent only" },
  unknown: { ko: "위치 미상", en: "Location unknown" },
};

/** 대륙이 비었을 때 패널에 쓰는 문구 */
export const LAND_EMPTY_LABEL = { ko: "표시할 활동 없음", en: "No activity to show" };
