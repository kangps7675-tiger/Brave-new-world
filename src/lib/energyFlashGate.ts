/**
 * 에너지 이상신호 Flash 게이트 — «에너지 신호는 진짜 사건일 때만 위쪽 Flash로 튄다».
 *
 * 배경(2026-12-20 지시): 전력 도매가·가스 저장고·송유관·에너지 시설 이상 같은 에너지 신호가
 * 단순 가격 급등락·재고 부족·정기 점검·일상 기상·수급 이상만으로 화면 전체를 번쩍이며 튀었다.
 * 수신함과 일반 지표 카드에서는 그대로 보이되, **Flash 팝업(FlashAlertOverlay / Flash 큐)**은
 * 아래 «확인된 트리거»가 1차·신뢰 출처와 함께 확인될 때만 허용한다.
 *
 * 허용 트리거(모두 확인된 키워드 + 신뢰 출처가 있어야 한다)
 *  1. kinetic-damage — 공격·사보타주·폭격·미사일/드론 피격으로 인한 물리적 에너지 피해
 *  2. opec-surprise — OPEC+ 깜짝 감산·증산 발표(긴급·예고 밖 생산 쿼터 변경)
 *  3. facility-outage-emergency — 대형 LNG·원전·정유 시설 비계획 긴급 정지, 국가 단위 에너지
 *     비상경보·배급제 격상
 *  4. central-bank-emergency — 중앙은행 긴급 환율 실개입, 비정례 긴급 금리·유동성 회의
 *  5. subsea-cable-cut — 해저 통신·전력 케이블 절단(발트해·홍해 등 사보타주 의심·주요 절단 사고)
 *  6. blackout-grid-trip — 대형 정전(블랙아웃)·송전망 연쇄 트립(권역·국가 단위 대규모 셧다운)
 *  7. nuclear-safety-shutdown — 원전 안전 결함·규제기관 강제 정지 명령(균열·냉각 이상·방사선 경보)
 *  8. labor-blockade — 정유·LNG·플랫폼 노조 파업·터미널 봉쇄로 실제 선적·생산 중단
 *  9. weather-disaster-shutdown — 기상 재난에 의한 강제 셧다운(허리케인 대피·동파·가뭄 냉각수 제한)
 * 10. pipeline-valve-leak — 국경 송유관·가스관 밸브 잠금·대형 누출 사고(통과 중단·압력 급감)
 * 11. tier1-operational — Tier-1 글로벌 핵심 에너지 시설의 주요 운영 이상(화재·정전·강제 정지·
 *     선적 중단 등). 아래 2단 구조의 상위 갈래다.
 *
 * 2단 구조 — Tier-1 글로벌 핵심 에너지 시설(TIER1_ENERGY_CHOKE_FACILITIES)
 *  - 일반 에너지 시설: 위 1~10 시나리오(공격·사보타주·폭격 + 확인된 공급 컷)가 있어야 Flash.
 *    단순 지역 소규모 가격·점검은 막힌다.
 *  - Tier-1 핵심 시설(아브카이크·라스 타누라·라스 라판·자포리자 등): 위 시나리오는 물론,
 *    화재·정전·강제 정지·선적 중단 같은 주요 운영 이상만 확인돼도 우선 Flash를 허용한다.
 *
 * 지키는 것
 *  - «단순 가격 급등락·재고 부족·정기 점검·일상 기상·수급 이상»은 절대 통과하지 않는다.
 *  - 트리거는 신뢰 출처(1차 기관·중앙은행·산업기구·주요 와이어·데스크 확인 매체·검증된 속보)가
 *    함께 있어야 인정한다. 출처를 모르는 글·소셜·블로그는 키워드가 맞아도 거른다.
 *  - 예고·전망·가정·훈련·정기 점검·피해 없음 같은 표현이 있으면 트리거로 읽지 않는다.
 *  - 센서(위성 열점·시설 반경 지진·전력 도매가·에너지 자산 시세) Flash는 같은 시각창의
 *    «확인된 트리거 속보»를 evidence로 동반했을 때만 통과한다(동반 없으면 막는다).
 *
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import { isKineticEventText } from "@/lib/bannerSeverity";
import { classifyMediaTier, extractHostname, isNonDeskHost, isVettedOutlet } from "@/lib/news/mediaTiers";
import { officialSiteFromHost } from "@/lib/officialSites";

/** 에너지 Flash를 허용하는 확인된 트리거 갈래 */
export type EnergyFlashTrigger =
  | "kinetic-damage"
  | "opec-surprise"
  | "facility-outage-emergency"
  | "central-bank-emergency"
  | "subsea-cable-cut"
  | "blackout-grid-trip"
  | "nuclear-safety-shutdown"
  | "labor-blockade"
  | "weather-disaster-shutdown"
  | "pipeline-valve-leak"
  | "tier1-operational";

/** 트리거 사람이 읽는 이름 — 로그·테스트·안내용 */
export const ENERGY_FLASH_TRIGGER_LABEL: Record<EnergyFlashTrigger, { ko: string; en: string }> = {
  "kinetic-damage": { ko: "공격·사보타주·폭격 피격", en: "Attack / sabotage / strike damage" },
  "opec-surprise": { ko: "OPEC+ 깜짝 감산·증산", en: "OPEC+ surprise quota change" },
  "facility-outage-emergency": {
    ko: "대형 시설 비계획 정지·국가 에너지 비상",
    en: "Major facility unplanned outage / national energy emergency",
  },
  "central-bank-emergency": {
    ko: "중앙은행 긴급 환율 개입·비정례 회의",
    en: "Central bank emergency FX intervention / unscheduled meeting",
  },
  "subsea-cable-cut": { ko: "해저 케이블 절단", en: "Subsea cable cut" },
  "blackout-grid-trip": { ko: "대형 정전·송전망 연쇄 트립", en: "Blackout / cascading grid trip" },
  "nuclear-safety-shutdown": { ko: "원전 안전 결함·강제 정지", en: "Nuclear safety defect / forced shutdown" },
  "labor-blockade": { ko: "에너지 시설 파업·터미널 봉쇄", en: "Energy facility strike / terminal blockade" },
  "weather-disaster-shutdown": { ko: "기상 재난 강제 셧다운", en: "Weather-disaster forced shutdown" },
  "pipeline-valve-leak": { ko: "송유관·가스관 밸브 잠금·누출", en: "Pipeline valve closure / major leak" },
  "tier1-operational": { ko: "Tier-1 핵심 시설 운영 이상", en: "Tier-1 choke facility operational anomaly" },
};

/** 에너지 자산 시세 묶음(`assetFlashAlert`의 energy 클래스와 같은 심볼) — 단순 가격 급등락은 막는다 */
export const ENERGY_FLASH_ASSET_SYMBOLS: readonly string[] = [
  "CL=F",
  "BZ=F",
  "NG=F",
  "HO=F",
  "LNG",
  "RB=F",
  "^OVX",
  "TTF",
];

/** 물리 신호 가운데 «에너지 인프라 이상» 갈래 */
export const ENERGY_PHYSICAL_KINDS: readonly string[] = ["power-grid", "energy-facility", "firms-thermal"];

/** 조건 경보의 어느 갈래가 «에너지 전용» 규칙인가 */
const ENERGY_RULE_LEGS: ReadonlySet<string> = new Set(["power", "gas"]);

/** 동반된 트리거 속보의 신선도 창 — 이보다 오래된 속보는 «동반»으로 보지 않는다 */
export const ENERGY_EVIDENCE_MAX_AGE_MS = 12 * 3_600_000;

/** Flash 입력에 붙는 동반 속보(검증 근거) 한 건 — `bannerArrivals`의 한 줄과 같은 모양 */
export type EnergyFlashNewsItem = {
  title: string;
  text?: string | null;
  source?: string | null;
  url?: string | null;
  trustTier?: number | null;
  outletVetted?: boolean | null;
  verdict?: string | null;
  verified?: boolean | null;
  /** epoch ms — 있으면 신선도 창을 본다 */
  at?: number | null;
};

/** 게이트가 읽는 Flash 입력의 최소 모양 — `FlashAlertInput`·`ArrivalItem`이 그대로 들어맞는다 */
export type EnergyFlashGateInput = {
  kind?: string | null;
  title?: string | null;
  text?: string | null;
  source?: string | null;
  url?: string | null;
  category?: string | null;
  macro?: unknown;
  trustTier?: number | null;
  outletVetted?: boolean | null;
  verdict?: string | null;
  physicalAnomaly?: { kind?: string | null; sourceUrl?: string | null } | null;
  marketSurge?: { symbol?: string | null } | null;
  retroactive?: {
    signal?: { kind?: string | null } | null;
    news?: { verified?: boolean | null } | null;
  } | null;
  ruleKinds?: readonly string[] | null;
  evidence?: readonly EnergyFlashNewsItem[] | null;
};

export type EnergyFlashGateReason =
  | "not-energy"
  | "allowed-trigger"
  | "blocked-no-trigger"
  | "blocked-untrusted-source";

export type EnergyFlashGateResult = {
  /** 이 입력이 에너지 이상신호 갈래인가 — 참이면 아래 allowed가 거짓일 때 Flash를 막는다 */
  isEnergySignal: boolean;
  allowed: boolean;
  /** 확인된 트리거(신뢰 출처·키워드 모두 통과) — 없으면 null */
  trigger: EnergyFlashTrigger | null;
  /** 글 안에서 잡힌 Tier-1 핵심 시설 id — 없으면 null */
  tier1Facility: string | null;
  /** 동반 속보에서 트리거를 찾은 경우 그 속보 */
  matchedEvidence: EnergyFlashNewsItem | null;
  reason: EnergyFlashGateReason;
};

/* ───────────────────────── Tier-1 글로벌 핵심 에너지 시설 ───────────────────────── */

export type Tier1EnergyFacilityCategory = "oil-hub" | "lng-hub" | "pipeline" | "nuclear" | "interconnector";

export type Tier1EnergyFacility = {
  id: string;
  nameKo: string;
  nameEn: string;
  category: Tier1EnergyFacilityCategory;
  needles: readonly RegExp[];
};

/**
 * Tier-1 글로벌 핵심 에너지 시설(Tier-1 Choke Facilities).
 * 이 목록의 시설은 «주요 운영 이상»만 확인돼도 Flash를 우선 허용한다(2단 구조 상위 갈래).
 * 일반 시설은 별도 시나리오(공격·강제 정지·봉쇄·밸브 잠금 등)가 있어야 한다.
 */
export const TIER1_ENERGY_CHOKE_FACILITIES: readonly Tier1EnergyFacility[] = [
  /* ── 원유 허브 ── */
  {
    id: "abqaiq",
    nameKo: "아브카이크",
    nameEn: "Abqaiq",
    category: "oil-hub",
    needles: [/\babqaiq\b|아브카이크/i],
  },
  {
    id: "ras-tanura",
    nameKo: "라스 타누라",
    nameEn: "Ras Tanura",
    category: "oil-hub",
    needles: [/\bras\s?tanura\b|라스\s?타누라/i],
  },
  {
    id: "novorossiysk",
    nameKo: "노보로시스크",
    nameEn: "Novorossiysk",
    category: "oil-hub",
    needles: [/\bnovorossiysk\b|\bnovorossiisk\b|노보로시스크/i],
  },
  {
    id: "ust-luga",
    nameKo: "우스트루가",
    nameEn: "Ust-Luga",
    category: "oil-hub",
    needles: [/\bust[\s-]?luga\b|우스트루가|우스트\s?루가/i],
  },
  {
    id: "basra",
    nameKo: "바스라",
    nameEn: "Basra",
    category: "oil-hub",
    needles: [/\bbasra(?:h)?\b|바스라/i],
  },
  /* ── LNG 허브 ── */
  {
    id: "ras-laffan",
    nameKo: "라스 라판",
    nameEn: "Ras Laffan",
    category: "lng-hub",
    needles: [/\bras\s?laffan\b|라스\s?라판/i],
  },
  {
    id: "freeport-lng",
    nameKo: "프리포트 LNG",
    nameEn: "Freeport LNG",
    category: "lng-hub",
    needles: [/\bfreeport\s?lng\b|프리포트/i],
  },
  {
    id: "sabine-pass",
    nameKo: "세이빈패스 LNG",
    nameEn: "Sabine Pass LNG",
    category: "lng-hub",
    needles: [/\bsabine\s?pass\b|세이빈\s?패스/i],
  },
  {
    id: "gorgon",
    nameKo: "고르곤 LNG",
    nameEn: "Gorgon LNG",
    category: "lng-hub",
    needles: [/\bgorgon\b|고르곤/i],
  },
  {
    id: "rotterdam",
    nameKo: "로테르담",
    nameEn: "Rotterdam",
    category: "lng-hub",
    needles: [/\brotterdam\b|로테르담/i],
  },
  {
    id: "zeebrugge",
    nameKo: "지브뤼헤",
    nameEn: "Zeebrugge",
    category: "lng-hub",
    needles: [/\bzeebrugge\b|지브뤼헤|제브뤼헤/i],
  },
  /* ── 해협 우회 송유·가스관 ── */
  {
    id: "petroline",
    nameKo: "동서 송유관(페트로라인)",
    nameEn: "East-West Pipeline (Petroline)",
    category: "pipeline",
    needles: [/\bpetroline\b|east[\s-]?west\s?(?:oil\s?)?pipeline|동서\s?송유관|페트로라인/i],
  },
  {
    id: "adcop",
    nameKo: "푸자이라(ADCOP)",
    nameEn: "Fujairah (ADCOP)",
    category: "pipeline",
    needles: [/\badcop\b|\bfujairah\b|푸자이라/i],
  },
  {
    id: "cpc",
    nameKo: "CPC 카스피 송유관",
    nameEn: "CPC Caspian Pipeline",
    category: "pipeline",
    needles: [/\bcpc\b|caspi(?:an)?\s?pipeline|카스피(?:안)?\s?송유관|카스피\s?파이프라인/i],
  },
  {
    id: "turkstream",
    nameKo: "투르크스트림",
    nameEn: "TurkStream",
    category: "pipeline",
    needles: [/\bturk\s?stream\b|투르크\s?스트림/i],
  },
  {
    id: "druzhba",
    nameKo: "드루즈바",
    nameEn: "Druzhba",
    category: "pipeline",
    needles: [/\bdruzhba\b|드루즈바/i],
  },
  {
    id: "kirkuk-ceyhan",
    nameKo: "키르쿠크-제이한",
    nameEn: "Kirkuk-Ceyhan",
    category: "pipeline",
    needles: [/\bkirkuk[\s-]?ceyhan\b|키르쿠크[\s-]?제이한/i],
  },
  /* ── 대형 원전·해저 전력망 ── */
  {
    id: "zaporizhzhia-npp",
    nameKo: "자포리자 원전",
    nameEn: "Zaporizhzhia NPP",
    category: "nuclear",
    needles: [/\bzaporizh{1,2}(?:h)?ia\b|\bzaporozhye\b|자포리자/i],
  },
  {
    id: "sizewell-b",
    nameKo: "사이즈웰 B",
    nameEn: "Sizewell B",
    category: "nuclear",
    needles: [/\bsizewell\s?b\b|사이즈웰\s?b/i],
  },
  {
    id: "north-sea-interconnector",
    nameKo: "북해 해저 인터커넥터",
    nameEn: "North Sea subsea interconnectors",
    category: "interconnector",
    needles: [/\bnorned\b|\bifa[\s-]?2?\b|north\s?sea\s?link|\bbritned\b|viking\s?link|북해\s?해저\s?(?:인터커넥터|전력망)|해저\s?인터커넥터/i],
  },
];

/** 글에서 Tier-1 핵심 시설을 찾는다 — 없으면 null */
export function matchTier1EnergyFacility(text: string | null | undefined): Tier1EnergyFacility | null {
  const t = (text ?? "").trim();
  if (!t) return null;
  for (const facility of TIER1_ENERGY_CHOKE_FACILITIES) {
    if (facility.needles.some((re) => re.test(t))) return facility;
  }
  return null;
}

export function isTier1EnergyFacility(text: string | null | undefined): boolean {
  return matchTier1EnergyFacility(text) != null;
}

/* ───────────────────────── 에너지 신호인가 ───────────────────────── */

/** 에너지 인프라·공급망·시세 낱말 — 「에너지 이상신호」로 보는 글 */
const ENERGY_SIGNAL_RE = new RegExp(
  [
    // English — 석유·가스·정제·송유관·발전·전력·LNG·원전·에너지 인프라
    "\\b(?:oil|crude|brent|wti|gasoline|diesel|heating\\s?oil|jet\\s?fuel|fuel\\s?(?:oil|depot|storage|supply)|petroleum|oilfield|oil\\s?field|oil\\s?terminal|oil\\s?depot|oil\\s?refiner(?:y|ies)?|refiner(?:y|ies)?|pipeline|pipelines|gas\\s?pipeline|oil\\s?pipeline|nat(?:ural)?\\s?gas|gas\\s?(?:storage|pipeline|flows?|supply|prices?|demand|consumption|field|plant|processing|terminal)|lng\\s?(?:terminal|plant|facility|export|import)?|lng|power\\s?(?:grid|plant|station|price|prices|market|outage|blackout|cut|supply|cuts?|demand|cable|cables)|electricity\\s?(?:price|prices|grid|supply|outage|blackout|demand|cable|cables)|wholesale\\s?power|substation|transmission\\s?(?:grid|line|network)|energy\\s?(?:infra(?:structure)?|facility|facilities|grid|supply|emergency|crisis|market|sector|prices?|shortage)|nuclear\\s?(?:power\\s?)?(?:plant|reactor|station)|(?:subsea|undersea|submarine)\\s?(?:power\\s?|telecom\\s?|data\\s?|electricity\\s?|fiber\\s?)?cables?|interconnector|opec\\s?\\+?|opec)\\b",
    // 한국어 — 전력 도매가·가스 저장고·송유관·정유·원전·에너지 시설·유가·LNG
    "전력\\s?(?:도매가|가격|망|계통|공급|수급|부족|난|위기|요금|설비|발전|케이블|중단|복구|정전|사고|소비|수요|시장|거래)",
    "발전소|변전소|송전망|배전망|정유(?:소|공장|시설|업계)?|원유|국제\\s?유가|유가(?!족|능|치|품|원|격|성|업)|천연가스|가스관|가스\\s?저장고|가스\\s?(?:충전율|저장률|전|플랜트|처리|공급|가격)|LNG\\s?(?:터미널|플랜트|수출|수입|가격)?|LNG|송유관|유류\\s?저장|연료\\s?저장|유정|유전|가스전|원전|원자력\\s?(?:발전소|발전|시설)|에너지\\s?(?:인프라|시설|공급|위기|비상|가격)|석유\\s?(?:터미널|저장고|정제|처리|수출)|해상\\s?(?:플랫폼|유전)|파이프라인|해저\\s?(?:케이블|전력선|통신선|광케이블)|전력\\s?케이블|통신\\s?케이블|인터커넥터",
  ].join("|"),
  "i",
);

/** 이 글/입력이 「에너지 이상신호」 갈래인가 — 참이면 게이트가 적용된다 */
export function isEnergyFlashSignal(input: EnergyFlashGateInput): boolean {
  const physicalKind = input.physicalAnomaly?.kind ?? null;
  if (physicalKind && ENERGY_PHYSICAL_KINDS.includes(physicalKind)) return true;
  const symbol = input.marketSurge?.symbol ?? null;
  if (symbol && isEnergyAssetSymbol(symbol)) return true;
  if (input.retroactive?.signal?.kind === "energy") return true;
  if (
    Array.isArray(input.ruleKinds) &&
    input.ruleKinds.length > 0 &&
    input.ruleKinds.every((kind) => ENERGY_RULE_LEGS.has(kind))
  ) {
    return true;
  }
  // 거시 일정·결과 배너(매크로 캘린더)와 폴리마켓 확률 급등/급락은 이 게이트의 대상이 아니다
  // (도착 감시의 `ArrivalItem`은 kind가 없다 — 속보로 본다)
  if ((input.kind == null || input.kind === "breaking") && input.macro == null) {
    const blob = `${input.title ?? ""} ${input.text ?? ""}`;
    return isEnergySignalText(blob);
  }
  return false;
}

export function isEnergySignalText(text: string | null | undefined): boolean {
  const t = (text ?? "").trim();
  return t.length > 0 && ENERGY_SIGNAL_RE.test(t);
}

export function isEnergyAssetSymbol(symbol: string | null | undefined): boolean {
  if (typeof symbol !== "string") return false;
  const s = symbol.trim().toUpperCase();
  return ENERGY_FLASH_ASSET_SYMBOLS.some((x) => x.toUpperCase() === s);
}

/* ───────────────────────── 신뢰 출처 ───────────────────────── */

/**
 * 1차 기관·중앙은행·산업기구·주요 와이어 이름/도메인.
 * 나라·정부 도메인은 `officialSiteFromHost`, 등록 매체는 `mediaTiers`가 따로 판정한다.
 */
const PRIMARY_ENERGY_SOURCE_RE = new RegExp(
  [
    "\\bopec\\+?\\b|석유수출국기구",
    "\\biea\\b|international\\s?energy\\s?agency|iea\\.org",
    "\\beia\\b|energy\\s?information\\s?administration|eia\\.gov",
    "\\bdoe\\b|department\\s?of\\s?energy|energy\\.gov",
    "\\biaea\\b|iaea\\.org|국제원자력기구",
    "\\bentso-?e\\b|entsoe\\.eu",
    "gas\\s?infrastructure\\s?europe|\\bgie\\b|gie\\.eu",
    "\\belexon\\b|bmrs\\.elexon",
    "\\bsmard\\b|bundesnetzagentur",
    "\\bfederal\\s?reserve\\b|fomc|federalreserve\\.gov|연준",
    "\\becb\\b|european\\s?central\\s?bank|ecb\\.europa\\.eu|유럽중앙은행",
    "\\bboj\\b|bank\\s?of\\s?japan|boj\\.or\\.jp|일본은행",
    "\\bboe\\b|bank\\s?of\\s?england|bankofengland\\.co\\.uk|영란은행",
    "\\bpboc\\b|people'?s\\s?bank\\s?of\\s?china|인민은행",
    "\\bbok\\b|bank\\s?of\\s?korea|한국은행",
    "\\bsnb\\b|swiss\\s?national\\s?bank|snb\\.ch",
    "saudi\\s?aramco|aramco|qatarenergy|adnoc|transneft|gazprom|novatek|ukrenergo|energoatom",
    "nasa\\s?firms|\\bnasa\\b|\\busgs\\b|\\bnoaa\\b",
    "reuters|bloomberg|associated\\s?press|apnews|\\bafp\\b|agence\\s?france|financial\\s?times|\\bft\\.com\\b",
    "wall\\s?street\\s?journal|wsj\\.com|cnbc|bbc|nikkei|the\\s?guardian|guardian|new\\s?york\\s?times|nytimes",
    "washington\\s?post|\\bap\\b|dpa\\b|kyiv\\s?independent|연합뉴스|yonhap",
  ].join("|"),
  "i",
);

const PRIMARY_ENERGY_HOST_RE = new RegExp(
  [
    "opec\\.org|iea\\.org|eia\\.gov|energy\\.gov|iaea\\.org|entsoe\\.eu|gie\\.eu|elexon\\.co\\.uk|bmrs\\.elexon",
    "smard\\.de|bundesnetzagentur\\.de|federalreserve\\.gov|ecb\\.europa\\.eu|boj\\.or\\.jp|bankofengland\\.co\\.uk",
    "pbc\\.gov\\.cn|bok\\.or\\.kr|snb\\.ch|nato\\.int|europa\\.eu|un\\.org|reuters\\.com|bloomberg\\.com|apnews\\.com",
    "afp\\.com|ft\\.com|wsj\\.com|cnbc\\.com|bbc\\.com|bbc\\.co\\.uk|nikkei\\.com|theguardian\\.com|nytimes\\.com|yna\\.co\\.kr",
  ].join("|"),
  "i",
);

/**
 * 신뢰 출처인가 — «1차/신뢰 출처»만 통과.
 *  - 데스크 신뢰 등급 1·2, 데스크 확인 매체(vetted, Tier 1·2), 교차검증 판정(confirmed/likely),
 *    검증된 후속 속보(verified), 정부·기구 공식 도메인, 1차 기관·중앙은행·주요 와이어.
 *  - 소셜·블로그 주소와 출처 미상은 키워드가 맞아도 거른다.
 */
export function isTrustedEnergyFlashSource(c: Pick<EnergyFlashNewsItem, "source" | "url" | "trustTier" | "outletVetted" | "verdict" | "verified">): boolean {
  const src = (c.source ?? "").trim();
  const link = (c.url ?? "").trim();
  const host = link ? extractHostname(link) : "";
  if (host && isNonDeskHost(host)) return false;
  if (c.trustTier === 1 || c.trustTier === 2) return true;
  if (c.verdict === "confirmed" || c.verdict === "likely") return true;
  if (c.verified === true) return true;
  if (host && officialSiteFromHost(host)) return true;
  const probe = `${src} ${link}`.trim();
  if (!probe) return false;
  if (PRIMARY_ENERGY_SOURCE_RE.test(src) || PRIMARY_ENERGY_HOST_RE.test(host || link)) return true;
  const tier = classifyMediaTier(src, link);
  if (tier <= 2 && isVettedOutlet(src, link)) return true;
  if (c.outletVetted === true && tier <= 2) return true;
  return false;
}

/* ───────────────────────── 트리거 키워드 ───────────────────────── */

/** 예고·전망·가정·훈련·정기 점검·피해 없음 — 실제 사건으로 읽지 않는다 */
const NON_EVENT_RE = new RegExp(
  [
    // 예고·전망·가정·루머
    "\\b(?:plans?\\s+to|planning\\s+to|prepares?\\s+to|preparing\\s+to|set\\s+to|expected|expects?|anticipated|widely\\s+expected|as\\s+expected|forecast|projected|preview|outlook|warns?|warning\\s+of|threatens?|threat\\s+of|vows?\\s+to|fears?|feared|possible|possibly|potential(?:ly)?|alleged(?:ly)?|unconfirmed|rumou?rs?|speculat\\w*|what\\s+if|analysis|explainer|opinion|editorial)\\b",
    "\\b(?:will|would|could|may|might|should)\\s+(?:be\\s+)?(?:cut|reduce|raise|hike|boost|increase|intervene|shut|close|halt|stop|meet|hold|declare|order|strike|attack|hit|bomb|launch|suspend|ban|impose|force|block)\\b",
    "\\b(?:weigh(?:s|ing)?|mull(?:s|ing)?|consider(?:s|ing)?)\\s+(?:an?\\s+|the\\s+)?(?:\\w+\\s+){0,2}(?:cut|reduce|raise|hike|boost|increase|interven\\w*|emergency|meeting|output|production|quota|shutdown|ban|restrict\\w*)\\b",
    // 훈련·연습·모의
    "\\b(?:drills?|exercises?|war\\s?games?|wargames?|tabletop|training|maneuvers?|manoeuvres?|simulation|mock|rehearsal)\\b",
    // 정기 점검·계획 정지
    "\\b(?:routine|scheduled|planned|regular|annual|seasonal|preventive|preventative)\\b.{0,24}\\b(?:maintenance|outage|shutdown|shut[\\s-]?down|turnaround|inspection|overhaul|refuel\\w*|work|repair|upgrade|replacement|tests?|testing)\\b",
    "\\b(?:maintenance|turnaround|overhaul|inspection|refuel\\w*|shutdown|outage)\\b.{0,16}\\b(?:planned|scheduled|routine|regular|annual)\\b",
    "\\b(?:under|for|during)\\s+(?:planned\\s+|scheduled\\s+|routine\\s+)?(?:maintenance|turnaround|overhaul|refuel\\w*)\\b",
    // 피해 없음
    "\\b(?:no|without|zero|little|minimal)\\s+(?:physical\\s+)?(?:damage|impact)\\b",
    // 한국어
    "예고|(?<!송)전망|가능성|우려|경고|위협|미확인|추정|분석|해설|논평|사설|검토|논의",
    "훈련|연습|모의|시뮬레이션|정기\\s?(?:점검|정비|검사|보수)|계획\\s?(?:정비|점검|보수|중단)|예방\\s?(?:정비|점검)|보수\\s?작업|순차\\s?점검|피해\\s?(?:없|없음)|사상자\\s?없|영향\\s?없",
  ].join("|"),
  "i",
);

/** 정기 점검·계획된 작업 — 구조적 트리거(시설·케이블·관)에서 따로 한 번 더 본다 */
const PLANNED_WORK_RE = new RegExp(
  [
    "\\b(?:planned|scheduled|routine|regular|annual|seasonal|preventive|preventative)\\b.{0,24}\\b(?:maintenance|outage|shutdown|shut[\\s-]?down|turnaround|inspection|overhaul|refuel\\w*|works?|repair|upgrade|replacement|tests?|testing)\\b",
    "\\bmaintenance\\b|\\boverhaul\\b|\\brefuel(?:l)?ing\\b|\\bturnaround\\b",
    "정기\\s?(?:점검|정비|검사|보수)|계획\\s?(?:정비|점검|보수|중단|공사)|예방\\s?(?:정비|점검)|보수\\s?작업|순차\\s?점검|교체\\s?작업",
  ].join("|"),
  "i",
);

const SABOTAGE_RE = /\bsabotag(?:e|ed|es|ing)\b|사보타주|방화/i;

/* 1) kinetic-damage — 공격·사보타주·폭격·미사일/드론 피격으로 인한 물리적 에너지 피해 */
function matchesKineticDamage(blob: string): boolean {
  if (!ENERGY_SIGNAL_RE.test(blob)) return false;
  if (SABOTAGE_RE.test(blob)) return true;
  return isKineticEventText(blob);
}

/* 2) opec-surprise — OPEC+ 깜짝 감산·증산(긴급·예고 밖 생산 쿼터 변경) */
const OPEC_RE = /\bopec\s?\+?\b|opec\s?plus|석유수출국기구/i;
const OPEC_SURPRISE_RE =
  /\b(?:surprise|surprising|unexpected(?:ly)?|unannounced|unscheduled|emergency|snap|sudden(?:ly)?|impromptu|ad[\s-]?hoc|shock|defying\s+expectations|out\s+of\s+the\s+blue)\b|깜짝|깜놀|전격|긴급|돌연|예고\s?없|사전\s?(?:협의|통보|예고)\s?없/i;
const OPEC_QUOTA_RE = new RegExp(
  [
    "\\b(?:production|output|supply|quota|quotas|barrels?|crude\\s?output)\\b.{0,36}\\b(?:cut|cuts|cutting|reduce|reduces|reduced|reduction|increase|increases|increased|hike|hikes|hiked|boost|boosts|boosted|raise|raises|raised|lower|lowered|change|changes|changed|trim\\w*|slash\\w*|deepen\\w*)\\b",
    "\\b(?:cut|cuts|cutting|reduce|reducing|raise|raising|hike|hiking|boost|boosting|increase|increasing|change|changing|trim|trimming|slash|slashing|deepen|deepening)\\b.{0,28}\\b(?:production|output|supply|quotas?|barrels?)\\b",
    "감산|증산|감축|증량|쿼터\\s?(?:변경|인하|상향|조정|감축|증강)|생산\s?(?:할당량|쿼터)\s?(?:변경|인하|상향|조정)|공급\s?(?:감축|확대|축소)|산유량\s?(?:감축|증산|조정)",
  ].join("|"),
  "i",
);
function matchesOpecSurprise(blob: string): boolean {
  return OPEC_RE.test(blob) && OPEC_SURPRISE_RE.test(blob) && OPEC_QUOTA_RE.test(blob);
}

/* 3) facility-outage-emergency — 대형 LNG·원전·정유 비계획 긴급 정지 / 국가 단위 에너지 비상·배급제 */
const MAJOR_FACILITY_RE =
  /\b(?:lng\s?(?:terminal|plant|facility|export|import|train)|nuclear\s?(?:power\s?)?(?:plant|station|reactor|unit|facility)|refiner(?:y|ies)|oil\s?refiner(?:y|ies)?|npp\b|gas\s?processing|petrochemical)|LNG\s?(?:터미널|플랜트|시설|수출|수입)?|LNG|원자력\s?(?:발전소|발전|시설)|원전|원자로|정유(?:소|공장|시설)?|석유화학/i;
const UNPLANNED_OUTAGE_RE = new RegExp(
  [
    "\\b(?:unplanned\\s?(?:outage|shutdown|shut[\\s-]?down|stop|halt)|unscheduled\\s?(?:outage|shutdown|shut[\\s-]?down|stop)|emergency\\s?(?:shutdown|outage|stop|halt)|forced\\s?(?:outage|shutdown|shut[\\s-]?down)|sudden\\s?(?:shutdown|outage|halt|stop|closure)|abrupt\\s?(?:shutdown|outage|halt|stop)|unexpected(?:ly)?\\s?(?:shut|shutdown|halt|stop|outage)|tripped|scram(?:med)?|goes\\s+offline|went\\s+offline|taken\\s+offline|shut\\s+down\\s+(?:abruptly|suddenly|unexpectedly)|halts?\\s+(?:operations|production|output|processing)|outage)\\b",
    "비계획\\s?(?:정지|중단|가동\\s?중단)|긴급\\s?(?:정지|셧다운|가동\\s?중단)|불시\\s?(?:정지|중단)|돌연\\s?(?:정지|가동\\s?중단|셧다운)|예상치\\s?못한\\s?(?:정지|중단)|가동\\s?중단",
  ].join("|"),
  "i",
);
const NATIONAL_RE =
  /\b(?:national|nationwide|nation[\s-]?wide|country(?:wide|-wide)|state(?:wide|-wide)?|government|federal|ministry|authorities|prime\s?minister|president|eu|european\s?union|cabinet|regulator)\b|국가|전국|정부|당국|장관|대통령|총리|행정부|연방|유럽연합|EU/i;
const ENERGY_CONTEXT_RE =
  /\b(?:energy|power|electricity|gas|fuel|grid|heating|lng|nuclear)\b|에너지|전력|가스|연료|난방|송전|LNG|원전/i;
const EMERGENCY_EVENT_RE = new RegExp(
  [
    "\\b(?:state\\s?of\\s?emergency|emergency\\s?(?:alert|declaration|order|measures?|plan|level|decree)|rationing|emergency\\s?alert\\s?level|early\\s?warning\\s?(?:level|stage)|supply\\s?emergency|energy\\s?emergency|power\\s?cuts?\\s?ordered|power\\s?rationing|gas\\s?rationing|grid\\s?emergency|emergency\\s?level\\s?(?:raised|upgraded)|level\\s?\\d+\\s?emergency|emergency\\s?plan\\s?(?:activated|triggered))\\b",
    "비상\\s?(?:경보|사태|조치|명령|계획|선포|수준\\s?격상)|배급제|전력\\s?(?:배급|제한|긴급\\s?조치)|급전\\s?조치|전력\\s?수급\\s?비상|에너지\\s?수급\\s?위기|위기\\s?경보|경보\\s?격상|경계\\s?격상|비상\\s?수준\\s?(?:상향|격상)",
  ].join("|"),
  "i",
);
function matchesFacilityOutageEmergency(blob: string): boolean {
  if (MAJOR_FACILITY_RE.test(blob) && UNPLANNED_OUTAGE_RE.test(blob) && !PLANNED_WORK_RE.test(blob)) {
    return true;
  }
  // 국가·시스템 단위 에너지 비상 — "national/government"가 없어도 배급제·비상경보 수준 격상은 국가 단위다
  const nationalScale =
    NATIONAL_RE.test(blob) ||
    /\b(?:rationing|emergency\s?alert\s?level|emergency\s?plan\s?(?:activated|triggered)|early\s?warning\s?(?:level|stage)|state\s?of\s?emergency)\b|배급제|비상\s?경보|위기\s?경보\s?격상/i.test(blob);
  return nationalScale && ENERGY_CONTEXT_RE.test(blob) && EMERGENCY_EVENT_RE.test(blob);
}

/* 4) central-bank-emergency — 중앙은행 긴급 환율 실개입 · 비정례 긴급 금리/유동성 회의 */
const CENTRAL_BANK_RE = new RegExp(
  [
    "\\b(?:federal\\s?reserve|the\\s?fed|fed|fomc|european\\s?central\\s?bank|ecb|bank\\s?of\\s?japan|boj|bank\\s?of\\s?england|boe|people'?s\\s?bank\\s?of\\s?china|pboc|bank\\s?of\\s?korea|bok|swiss\\s?national\\s?bank|snb|reserve\\s?bank\\s?of\\s?australia|rba|reserve\\s?bank\\s?of\\s?new\\s?zealand|rbnz|riksbank|norges\\s?bank)\\b",
    "연준|연방준비제도|FOMC|유럽중앙은행|ECB|일본은행|BOJ|영란은행|BOE|인민은행|PBOC|한국은행|BOK|스위스\\s?국립은행|SNB",
  ].join("|"),
  "i",
);
const EMERGENCY_SESSION_RE = new RegExp(
  [
    "\\b(?:(?:emergency|unscheduled|non[\\s-]?scheduled|extraordinary|ad[\\s-]?hoc|surprise|snap|impromptu|out[\\s-]?of[\\s-]?cycle)\\s+){1,2}(?:rate\\s?|liquidity\\s?|policy\\s?)?(?:meeting|session|decision|cut|hike|move|action|liquidity|facility|injection|operation|bond\\s?buying|easing|qt|qe)\\b",
    "\\b(?:emergency|extraordinary|unscheduled)\\s?(?:rate\\s?cut|rate\\s?hike|liquidity\\s?(?:injection|support|facility|operation)|bond\\s?(?:buying|purchases?)|easing|measures?)\\b",
    "긴급\\s?(?:금리|회의|유동성|기준금리|채권\\s?매입|양적\\s?완화|조치)|비정례\\s?(?:회의|금리)|임시\\s?(?:회의|금리)|예정에\\s?없는\\s?(?:회의|금리)|급거\\s?소집",
  ].join("|"),
  "i",
);
const FX_INTERVENTION_RE = new RegExp(
  [
    "\\b(?:interven(?:e|ed|es|ing|tion)|intervention)\\b.{0,40}\\b(?:forex|foreign\\s?exchange|currency|fx|yen|euro|dollar|won|franc|yuan|pound)\\b",
    "\\b(?:forex|foreign\\s?exchange|currency|fx|yen|euro|dollar|won|franc|yuan|pound)\\b.{0,40}\\b(?:interven(?:e|ed|es|ing|tion)|intervention)\\b",
    "\\b(?:yen|euro|dollar|won|currency|forex|fx)[\\s-]?(?:buying|selling|support)\\s?intervention\\b",
    "환율\\s?(?:실개입|개입)|외환시장\\s?(?:실개입|개입)|시장\\s?개입|엔화\\s?매수\\s?개입|달러\\s?매수\\s?개입|원화\\s?개입",
  ].join("|"),
  "i",
);
const VERBAL_FX_RE =
  /\b(?:verbal(?:ly)?|jawbon\w*|warn\w*|threaten\w*|hint\w*|signal\w*|ready\s?to|prepared\s?to|stands?\s?ready|considering|possible|speculat\w*)\b[^.]{0,24}\binterven(?:e|tion)?\b|\binterven(?:e|tion)\s+(?:threat|warning|talk|hint)\b|구두\s?개입|개입\s?시사|개입\s?가능|개입\s?경고/i;
const FX_AUTHORITY_RE =
  /\b(?:japan|japanese|china|chinese|switzerland|swiss|south\s?korea|korean|euro\s?zone|eurozone|united\s?states|u\.?s\.?|treasury|ministry\s?of\s?finance|mof)\b|일본|중국|스위스|한국|유로존|미국|재무부/i;
function matchesCentralBankEmergency(blob: string): boolean {
  const cb = CENTRAL_BANK_RE.test(blob);
  if (cb && EMERGENCY_SESSION_RE.test(blob)) return true;
  if (FX_INTERVENTION_RE.test(blob) && !VERBAL_FX_RE.test(blob) && (cb || FX_AUTHORITY_RE.test(blob))) {
    return true;
  }
  return false;
}

/* 5) subsea-cable-cut — 해저 통신·전력 케이블 절단 */
const SUBSEA_CONTEXT_RE = new RegExp(
  [
    "\\b(?:subsea|sub[\\s-]?sea|undersea|under[\\s-]?sea|submarine|marine|seafloor|sea[\\s-]?bed|ocean|baltic|north\\s?sea|red\\s?sea|black\\s?sea|mediterranean|taiwan\\s?strait|arctic|atlantic|pacific|gulf\\s?of\\s?finland|gulf\\s?of\\s?bothnia|south\\s?china\\s?sea|norned|north\\s?sea\\s?link|britned|viking\\s?link|interconnector)\\b",
    "해저|발트해|북해|홍해|흑해|지중해|대만\\s?해협|남중국해|인터커넥터",
  ].join("|"),
  "i",
);
const CABLE_RE =
  /\b(?:cables?|interconnectors?|fiber[\s-]?optic(?:\s?cable)?|fibre[\s-]?optic(?:\s?cable)?|power\s?line|telecom(?:munications?)?\s?(?:cable|link))\b|케이블|전력선|통신선|광케이블|인터커넥터/i;
const CABLE_CUT_RE =
  /\b(?:cut|cuts|cutting|sever(?:ed|s|ing)?|damag(?:e|ed|es|ing)|broken|break|fault|outage|disrupt(?:ed|ion|s)?|sabotag\w*|knocked?\s+out|offline|anchor(?:s|ed)?|dragged|suspected\s+sabotage)\b|절단|파손|손상|단절|끊(?:겼|김|어)|사보타주|장애|고장|중단/i;
function matchesSubseaCableCut(blob: string): boolean {
  return (
    SUBSEA_CONTEXT_RE.test(blob) &&
    CABLE_RE.test(blob) &&
    CABLE_CUT_RE.test(blob) &&
    !PLANNED_WORK_RE.test(blob)
  );
}

/* 6) blackout-grid-trip — 대형 정전(블랙아웃)·송전망 연쇄 트립(권역·국가 단위) */
const BLACKOUT_RE = new RegExp(
  [
    "\\b(?:blackout|black\\s?out|grid\\s?(?:collapse|failure|emergency|down|outage|trip)|power\\s?(?:grid\\s?)?(?:collapse|failure|outage)|cascading\\s?(?:outage|failure|grid|blackout)|cascade\\s?(?:outage|failure|trip)|[a-z]+-wide\\s?(?:power\\s?)?(?:outage|blackout)|wide(?:spread)?\\s?(?:power\\s?)?(?:outage|blackout)|massive\\s?(?:power\\s?)?(?:outage|blackout)|transmission\\s?(?:grid\\s?)?(?:failure|collapse|trip|outage)|grid\\s?trip|tripped\\s?(?:offline)?\\s?(?:generators?|units?|lines?|grid)|frequency\\s?drop|load\\s?shedding|rolling\\s?blackouts?)\\b",
    "대형\\s?정전|블랙아웃|광역\\s?정전|전국\\s?정전|연쇄\\s?(?:정전|트립|고장|붕괴)|송전망\\s?(?:붕괴|마비|장애|트립)|전력망\\s?(?:붕괴|마비|대규모\\s?장애)|계통\\s?(?:붕괴|분리|트립|장애)|순환\\s?정전|부하\\s?차단",
  ].join("|"),
  "i",
);
const GRID_SCOPE_RE = new RegExp(
  [
    "\\b(?:nation(?:wide|-wide)?|country(?:wide|-wide)?|region(?:al|-wide)?|state(?:wide|-wide)?|city(?:wide|-wide)?|grid|national|widespread|large[\\s-]?scale|massive|millions?\\s+(?:of\\s+)?(?:people|homes|customers)|hundreds\\s+of\\s+thousands|transmission|grid\\s?operator|interconnector|load\\s?shedding|cascading|[a-z]+-wide)\\b",
    "전국|국가\\s?단위|광역|수도권|권역|지역\\s?전체|수백만|수십만|계통|송전망|전력망|순환\\s?정전|부하\\s?차단",
  ].join("|"),
  "i",
);
function matchesBlackoutGridTrip(blob: string): boolean {
  return BLACKOUT_RE.test(blob) && GRID_SCOPE_RE.test(blob) && !PLANNED_WORK_RE.test(blob);
}

/* 7) nuclear-safety-shutdown — 원전 안전 결함·규제기관 강제 정지 명령 */
const NUCLEAR_RE =
  /\b(?:nuclear\s?(?:power\s?)?(?:plant|station|reactor|unit|facility|industry)|npp|reactor|atomic\s?energy)\b|원전|원자력\s?(?:발전소|발전|시설|산업)|원자로/i;
const NUCLEAR_SAFETY_RE = new RegExp(
  [
    "\\b(?:crack(?:s|ed|ing)?|fracture(?:s|d)?|corrosion|leak(?:s|ed|ing|age)?|cooling\\s?(?:failure|fault|loss|system\\s?(?:failure|issue)|problem|anomaly|outage|water)|loss\\s?of\\s?coolant|radiation\\s?(?:alert|leak|spike|level|alarm)|radioactive\\s?(?:leak|release|steam)|safety\\s?(?:defect|fault|violation|concern|issue|scram|shutdown|system)|scram|emergency\\s?(?:shutdown|halt|stop|order)|forced\\s?(?:shutdown|outage|halt)|regulator(?:y)?\\s?(?:order|order\\s+to|forced|shutdown|directive|mandate)|ordered\\s?(?:to\\s?)?(?:shut|halt|stop|close)|shutdown\\s?order|suspend(?:s|ed)?\\s?(?:operations|license)|license\\s?suspend\\w*|taken\\s+offline|goes\\s+offline|went\\s+offline|shut\\s?down|halt(?:ed|s)?|fault(?:y)?|defect(?:s|ive)?)\\b",
    "균열|결함|부식|냉각\\s?(?:계통\\s?)?(?:이상|고장|실패|중단|상실)|방사능\\s?(?:누출|경보)|방사선\\s?(?:경보|누출|상승)|원자로\\s?(?:정지|트립|고장)|강제\\s?정지|정지\\s?명령|규제기관.{0,12}(?:정지|명령|조치)|호기\\s?(?:정지|중단)|가동\\s?중단|급정지|셧다운|안전\\s?(?:결함|문제|경보)",
  ].join("|"),
  "i",
);
function matchesNuclearSafetyShutdown(blob: string): boolean {
  return NUCLEAR_RE.test(blob) && NUCLEAR_SAFETY_RE.test(blob) && !PLANNED_WORK_RE.test(blob);
}

/* 8) labor-blockade — 정유·LNG·플랫폼 노조 파업·터미널 봉쇄(실제 선적·생산 중단) */
const ENERGY_FACILITY_RE = new RegExp(
  [
    "\\b(?:refiner(?:y|ies)|oil\\s?(?:terminal|depot|refinery)|lng\\s?(?:terminal|plant|facility|export|import)|oil\\s?(?:and\\s?)?gas\\s?(?:platform|facility|field|terminal)|offshore\\s?(?:platforms?|rigs?|oilfields?|fields?)|oil\\s?(?:and\\s?gas\\s?)?(?:platform|rig)s?|oilfield|oil\\s?field|gas\\s?field|pipeline|terminal|export\\s?terminal|import\\s?terminal|oil\\s?facility|energy\\s?(?:facility|facilities|infra(?:structure)?)|power\\s?(?:plant|station)|nuclear\\s?(?:power\\s?)?(?:plant|station)|port\\s?of\\s?(?:kirkuk|ceyhan|basra))\\b",
    "원유\\s?(?:터미널|수출\\s?터미널)|정유(?:소|공장|시설)?|LNG\\s?(?:터미널|플랜트|시설)?|LNG|석유\\s?(?:터미널|저장고|정제)|해상\\s?(?:플랫폼|유전|가스전)|유전|가스전|발전소|에너지\\s?(?:시설|인프라)|터미널",
  ].join("|"),
  "i",
);
const LABOR_ACTION_RE = new RegExp(
  [
    "\\b(?:union\\s?(?:strike|workers?|members?)|workers?\\s?(?:strike|walkout|walk\\s?out)|strike\\s?action|labou?r\\s?(?:strike|action|union|dispute)|walkout|industrial\\s?action|strike\\s?(?:at|by|over|enters?|begins?|began|halts?|hits?)|factory\\s?strike|port\\s?strike|terminal\\s?(?:blockade|blocked|occupied|shutdown|shut\\s?down)|blockade|blocking\\s?(?:terminal|access|port|shipments?|tanker)|pickets?|picketing|sit[\\s-]?in|strike\\s?(?:halts?|hits?|shuts?|paralyz\\w*)|(?:refinery|lng|terminal|oil|gas|energy|platform)\\s?workers?\\s?(?:strike|walkout))\\b",
    "노조|파업|총파업|노동조합|시위대?\\s?봉쇄|터미널\\s?봉쇄|항만\\s?봉쇄|봉쇄\\s?(?:시위|농성)|농성|피케팅|파업\\s?(?:돌입|시작|중단|확대)",
  ].join("|"),
  "i",
);
const ACTUAL_HALT_RE =
  /\b(?:halt(?:ed|s|ing)?|stop(?:ped|s|ping)?|suspend(?:ed|s|ing)?|shut\s?down|shutdown|shut\s?(?:terminal|plant|refinery|facility)|closed?|blocked|cut(?:s|ting)?\s?(?:off|output|production|supply|flows?|shipments?)|disrupt(?:ed|s|ion|ing)?|delay(?:ed|s)?|offline|force\s?majeure|zero\s?(?:output|production|loadings?)|no\s?(?:loadings?|shipments?|exports?)|production\s?(?:loss|cut|halt)|output\s?(?:loss|cut|halt))\b|중단|정지|끊(?:겼|김|어)|차질|감소|마비|취소|지연|무기한|선적\s?(?:차질|중단|취소)|생산\s?(?:차질|중단)/i;
function matchesLaborBlockade(blob: string): boolean {
  return ENERGY_FACILITY_RE.test(blob) && LABOR_ACTION_RE.test(blob) && ACTUAL_HALT_RE.test(blob);
}

/* 9) weather-disaster-shutdown — 기상 재난에 의한 강제 셧다운 */
const WEATHER_DISASTER_RE =
  /\b(?:hurricane|typhoon|cyclone|tropical\s?storm|severe\s?storm|storm\s?(?:surge|warning|evacuat\w*)|blizzard|extreme\s?cold|freez(?:e|ing)|frozen|frost|ice\s?storm|drought|wildfire|flood(?:s|ing)?|heavy\s?rain|flash\s?flood|heat\s?wave|heatwave|snowstorm|tornado)\b|허리케인|태풍|사이클론|폭풍|폭설|한파|결빙|동파|가뭄|산불|홍수|침수|집중호우|폭염|토네이도/i;
const FORCED_SHUTDOWN_RE = new RegExp(
  [
    "\\b(?:evacuat\\w*|shut\\s?down|shutdown|shut\\s?in|halt(?:ed|s)?|suspend(?:ed|s)?|stop(?:ped|s)?|curtail(?:ed|s|ment)?|restrict(?:ed|s|ion)|force\\s?majeure|offline|power\\s?cuts?|outage|reduced\\s?(?:output|operations|production|capacity|cooling)|forced\\s?(?:shutdown|halt|outage|closure)|emergency\\s?(?:shutdown|halt|stop)|close(?:d)?\\s?(?:plant|facility|terminal|port|production)|idl(?:e|ed|ing))\\b",
    "대피|강제\\s?(?:종료|정지|중단)|가동\\s?중단|가동\\s?정지|셧다운|출력\\s?(?:감축|제한)|생산\\s?(?:중단|차질|감축)|냉각수\\s?(?:제한|부족|중단)|수력\\s?(?:제한|발전\\s?중단|감소)|운항\\s?중단|조업\\s?중단|휴지|가동\\s?멈|전력\\s?공급\\s?차단",
  ].join("|"),
  "i",
);
function matchesWeatherDisasterShutdown(blob: string): boolean {
  if (!WEATHER_DISASTER_RE.test(blob) || !FORCED_SHUTDOWN_RE.test(blob)) return false;
  return (
    ENERGY_FACILITY_RE.test(blob) ||
    /\b(?:hydropower|hydro\s?power|hydroelectric|nuclear\s?cooling|power\s?grid|electricity\s?grid|utility)\b|수력\s?발전|수력|냉각수|전력망|송전망/i.test(blob)
  );
}

/* 10) pipeline-valve-leak — 국경 송유관·가스관 밸브 잠금·대형 누출 사고 */
const PIPELINE_RE =
  /\b(?:pipeline|pipelines|oil\s?pipe|gas\s?pipe|gas\s?pipeline|oil\s?pipeline|druzhba|turk\s?stream|petroline|east[\s-]?west\s?pipeline|cpc\s?pipeline|kirkuk[\s-]?ceyhan|nord\s?stream|trans[\s-]?(?:[a-z]+\s?)?pipeline|interconnector)\b|송유관|가스관|파이프라인|드루즈바|투르크스트림|페트로라인|동서\s?송유관|키르쿠크.{0,3}제이한|북해\s?가스관/i;
const PIPELINE_INCIDENT_RE = new RegExp(
  [
    "\\b(?:valve\\s?(?:shut|closed|closure|lock|locked|clos\\w*)|shut\\s?(?:off|down)|shutoff|cuts?\\s?(?:off|flows?|supply|gas|oil)|halt(?:ed|s|ing)?\\s?(?:flows?|transit|pumping|shipments?|supply|operations)|suspend(?:ed|s|ing)?\\s?(?:flows?|transit|pumping|shipments?|supply|operations)|leak(?:s|ed|ing|age)?|rupture(?:s|d|ing)?|burst|puncture|spill(?:s|ed|ing)?|blast|explosion|pressure\\s?(?:drop|loss|drops?|fell)|force\\s?majeure|sabotage|transit\\s?(?:halt|suspend|stop|cut)|flows?\\s?(?:halt|stop|cut|suspend|decline)|supply\\s?(?:cut|halt|stop|suspend)|pumping\\s?(?:halt|stop|suspend))\\b",
    "밸브\\s?(?:잠금|차단|폐쇄|닫)|차단|봉쇄|공급\\s?(?:중단|차단|컷)|통과\\s?중단|수송\\s?중단|송유\\s?중단|누출|파열|폭발|압력\\s?(?:급감|저하|하락|강하)|가스\\s?공급\\s?중단",
  ].join("|"),
  "i",
);
function matchesPipelineValveLeak(blob: string): boolean {
  return PIPELINE_RE.test(blob) && PIPELINE_INCIDENT_RE.test(blob) && !PLANNED_WORK_RE.test(blob);
}

/* 11) tier1-operational — Tier-1 핵심 시설의 주요 운영 이상(화재·정전·강제 정지·선적 중단 등) */
const TIER1_ANOMALY_RE = new RegExp(
  [
    "\\b(?:fire|fires|ablaze|on\\s+fire|in\\s+flames|explosion|exploded|blasts?|blackout|power\\s+outage|outage|shut\\s?down|shutdown|halt(?:ed|s|ing)?|stop(?:ped|s)?|offline|taken\\s+offline|goes\\s+offline|went\\s+offline|force\\s?majeure|loading\\s+(?:halt(?:ed|s)?|suspend(?:ed|s)?|stop(?:ped)?)|shipments?\\s+(?:halt(?:ed|s)?|suspend(?:ed|s)?|stop(?:ped)?)|exports?\\s+(?:halt(?:ed|s)?|suspend(?:ed|s)?|stop(?:ped)?)|supply\\s+(?:cut|halt|disruption|suspended)|leak(?:s|ed|ing)?|spill(?:s|ed)?|pressure\\s+(?:drop|loss)|shipping\\s+(?:halt(?:ed|s)?|suspend(?:ed|s)?)|emergency\\s+shutdown|forced\\s+(?:shutdown|stop|halt)|thermal\\s+(?:hotspot|anomaly)|satellite\\s+thermal)\\b",
    "화재|정전|블랙아웃|강제\\s?정지|긴급\\s?정지|가동\\s?중단|선적\\s?(?:중단|정지|차질|취소)|출하\\s?중단|수출\\s?중단|공급\\s?(?:중단|차질|컷)|누출|유출|폭발|압력\\s?(?:급감|저하)|위성\\s?열점|열점",
  ].join("|"),
  "i",
);
function matchesTier1Operational(blob: string): boolean {
  if (PLANNED_WORK_RE.test(blob)) return false;
  return matchTier1EnergyFacility(blob) != null && TIER1_ANOMALY_RE.test(blob);
}

/** 글 하나에서 트리거를 판정한다(출처는 보지 않는다) */
export function detectEnergyFlashTrigger(text: string | null | undefined): EnergyFlashTrigger | null {
  const blob = (text ?? "").replace(/\s+/g, " ").trim();
  if (!blob) return null;
  if (NON_EVENT_RE.test(blob)) return null;

  if (matchesSubseaCableCut(blob)) return "subsea-cable-cut";
  if (matchesKineticDamage(blob)) return "kinetic-damage";
  if (matchesOpecSurprise(blob)) return "opec-surprise";
  if (matchesNuclearSafetyShutdown(blob)) return "nuclear-safety-shutdown";
  if (matchesBlackoutGridTrip(blob)) return "blackout-grid-trip";
  if (matchesLaborBlockade(blob)) return "labor-blockade";
  if (matchesWeatherDisasterShutdown(blob)) return "weather-disaster-shutdown";
  if (matchesPipelineValveLeak(blob)) return "pipeline-valve-leak";
  if (matchesFacilityOutageEmergency(blob)) return "facility-outage-emergency";
  if (matchesCentralBankEmergency(blob)) return "central-bank-emergency";
  if (matchesTier1Operational(blob)) return "tier1-operational";
  return null;
}

/* ───────────────────────── 동반 속보·게이트 판정 ───────────────────────── */

function evidenceBlob(item: EnergyFlashNewsItem): string {
  return `${item.title ?? ""} ${item.text ?? ""}`.replace(/\s+/g, " ").trim();
}

/**
 * 물리 센서 입력의 상용 문구 — «원인 미확인 · 물리 신호 급증», «…는 미확인» 같은
 * 센서 고지문은 사건이 아니라고 말하는 표현이 아니라 «원인을 단정하지 않는다»는 경계 문구다.
 * 트리거 키워드를 찾을 때만 이 고지문을 꺼내고, 속보 기사의 «미확인 보도»는 그대로 둔다.
 */
function sensorBlobForTrigger(blob: string): string {
  return blob
    .replace(/원인\s?미확인\s*·\s*물리\s?신호\s?급증/g, " ")
    .replace(/미확인/g, " ")
    .replace(/cause\s+unconfirmed\s*·\s*physical\s+signal\s+surge/gi, " ")
    .replace(/\bunconfirmed\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * 동반 속보 가운데 «확인된 트리거 + 신뢰 출처 + 신선도»를 모두 만족하는 것만 돌려준다.
 * 센서 Flash(열점·전력 도매가·에너지 시세)가 공격·사보타주 같은 속보와 같은 시각창에
 * 있을 때만 통과시키는 데 쓴다.
 */
export function qualifyingEnergyEvidence(
  news: readonly EnergyFlashNewsItem[] | null | undefined,
  now: number = Date.now(),
): EnergyFlashNewsItem[] {
  if (!Array.isArray(news) || news.length === 0) return [];
  const out: EnergyFlashNewsItem[] = [];
  for (const item of news) {
    if (!item || typeof item.title !== "string" || !item.title.trim()) continue;
    if (typeof item.at === "number" && Number.isFinite(item.at)) {
      const age = now - item.at;
      if (age > ENERGY_EVIDENCE_MAX_AGE_MS || age < -60_000) continue;
    }
    if (!isTrustedEnergyFlashSource(item)) continue;
    if (!detectEnergyFlashTrigger(evidenceBlob(item))) continue;
    out.push(item);
  }
  return out;
}

/**
 * Flash 입력 하나를 게이트에 통과시킬지 판정한다.
 *
 *  - 에너지 이상신호가 아니면 그대로 허용(다른 종류의 Flash는 이 게이트가 건드리지 않는다).
 *  - 에너지 이상신호면 (1) 입력 자체가 트리거 키워드 + 신뢰 출처를 갖췄거나, (2) 동반 속보
 *    (`evidence`) 가운데 하나가 트리거 + 신뢰 출처를 갖췄을 때만 허용한다.
 */
export function evaluateEnergyFlashGate(
  input: EnergyFlashGateInput,
  now: number = Date.now(),
): EnergyFlashGateResult {
  const isEnergySignal = isEnergyFlashSignal(input);
  const primary: EnergyFlashNewsItem = {
    title: input.title ?? "",
    text: input.text ?? null,
    source: input.source ?? null,
    url: input.url ?? input.physicalAnomaly?.sourceUrl ?? null,
    trustTier: input.trustTier ?? null,
    outletVetted: input.outletVetted ?? null,
    verdict: input.verdict ?? null,
    verified: input.retroactive?.news?.verified ?? null,
  };
  const tier1 = matchTier1EnergyFacility(`${primary.title} ${primary.text ?? ""}`);
  const primaryBlob = evidenceBlob(primary);
  const primaryTrigger = detectEnergyFlashTrigger(
    input.physicalAnomaly ? sensorBlobForTrigger(primaryBlob) : primaryBlob,
  );
  const primaryTrusted = primaryTrigger != null && isTrustedEnergyFlashSource(primary);

  if (!isEnergySignal) {
    return {
      isEnergySignal: false,
      allowed: true,
      trigger: primaryTrusted ? primaryTrigger : null,
      tier1Facility: tier1?.id ?? null,
      matchedEvidence: null,
      reason: primaryTrusted ? "allowed-trigger" : "not-energy",
    };
  }

  if (primaryTrusted && primaryTrigger) {
    return {
      isEnergySignal: true,
      allowed: true,
      trigger: primaryTrigger,
      tier1Facility: tier1?.id ?? null,
      matchedEvidence: null,
      reason: "allowed-trigger",
    };
  }

  const evidence = qualifyingEnergyEvidence(input.evidence, now);
  for (const item of evidence) {
    const trigger = detectEnergyFlashTrigger(evidenceBlob(item));
    if (!trigger) continue;
    return {
      isEnergySignal: true,
      allowed: true,
      trigger,
      tier1Facility: tier1?.id ?? null,
      matchedEvidence: item,
      reason: "allowed-trigger",
    };
  }

  return {
    isEnergySignal: true,
    allowed: false,
    trigger: null,
    tier1Facility: tier1?.id ?? null,
    matchedEvidence: null,
    reason: primaryTrigger ? "blocked-untrusted-source" : "blocked-no-trigger",
  };
}
