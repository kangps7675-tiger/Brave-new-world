/**
 * 함선 심층 OSINT 카니우 보고서 — 공개 제원·기준 편제·확인 이력 데이터.
 *
 * ── 원칙 (극단적 팩트주의) ────────────────────────────────────────
 * - LLM 생성 없이 사람이 확인한 공개 출처만 적는다. 모든 수치·문장에 출처 URL을 단다.
 * - 확인되지 않은 항목은 비워 둔다(화면이 "미확인"·"공개 출처 없음"으로 표시).
 * - 함재기 작전반경·주무장 사거리는 "공개 제원 기반 추정"이며 실시간 위협 판단이 아니다.
 * - 편제(호위전단·함재기)는 "공식 기준 편제"일 뿐 실시간 동행 함정이 아니다.
 * - 출처는 2026-12-22 확인한 공개 자료다. 값이 바뀌면 이 파일만 고치면 된다.
 */

export type LocalizedText = { ko: string; en: string };
export type CarrierSourceRef = { label: string; url: string };

const L = (ko: string, en: string): LocalizedText => ({ ko, en });

/* ── 제원 행 ──────────────────────────────────────────────────────── */

export type CarrierSpecField =
  | "displacement"
  | "length"
  | "beam"
  | "speed"
  | "complement"
  | "propulsion"
  | "aircraft"
  | "armament";

export const CARRIER_SPEC_LABELS: Record<CarrierSpecField, LocalizedText> = {
  displacement: L("배수량", "Displacement"),
  length: L("전장", "Length"),
  beam: L("폭", "Beam"),
  speed: L("속도", "Speed"),
  complement: L("승조원", "Complement"),
  propulsion: L("추진", "Propulsion"),
  aircraft: L("탑재 항공기", "Aircraft carried"),
  armament: L("무장", "Armament"),
};

export type CarrierSpec = Partial<Record<CarrierSpecField, LocalizedText>>;

/* ── 작전반경 / 사거리 오버레이 ───────────────────────────────────── */

export type CarrierRangeInfo = {
  /** 지도에 그릴 반경(km). 공개 제원의 수치를 그대로 km로 환산한 값. */
  km: number;
  /** 화면 표시용 — 단위(km / nm)를 숨기지 않는다. */
  display: string;
  /** 어떤 무기·항공기의 어떤 수치인지 */
  basis: LocalizedText;
  source: CarrierSourceRef;
  note: LocalizedText;
  /** 지도 오버레이 색 */
  color: string;
};

export type CarrierClassOsint = {
  key: string;
  label: LocalizedText;
  /** 같은 함급 안에서 실제 갑판 모양·차이점을 짧게 적은 한 줄 (미 항모 함급 구분용 등) */
  classNote?: LocalizedText;
  spec: CarrierSpec;
  specSource: CarrierSourceRef;
  /** 공개 공식 기준 함재기 편제 */
  airWing: LocalizedText;
  airWingSource: CarrierSourceRef;
  /** 공개 공식 기준 호위전단 편제 — 공식 편성 자체가 공개되지 않은 나라는 null */
  escort: LocalizedText | null;
  escortSource?: CarrierSourceRef;
  range: CarrierRangeInfo | null;
};

const US_RANGE_COLOR = "#e5e7eb";
const CN_RANGE_COLOR = "#94a3b8";
const RU_RANGE_COLOR = "#e0525f";
const GB_RANGE_COLOR = "#6aa4d6";
const FR_RANGE_COLOR = "#a678bd";
const IN_RANGE_COLOR = "#c28f5c";
const JP_RANGE_COLOR = "#79a596";

/** F/A-18E/F 슈퍼호넷 차단 임무 전투반경 — 미국 항모 공통 */
const SUPER_HORNET_RANGE: CarrierRangeInfo = {
  km: 722,
  display: "390 nm · 722 km",
  basis: L(
    "함재기 F/A-18E/F 슈퍼호넷 차단(interdiction) 임무 전투반경 · 공개 제원",
    "Embarked F/A-18E/F Super Hornet interdiction combat radius · published specification",
  ),
  source: {
    label: "FAS · F/A-18E/F (미 해군 제원 인용)",
    url: "https://man.fas.org/dod-101/sys/ac/f-18.htm",
  },
  note: L(
    "무장·연료·임무 형태에 따라 반경이 크게 달라집니다. 공개 제원 기반 추정 반경 · 실시간 위협 여부 아님.",
    "Radius varies widely with loadout, fuel and mission profile. Public-spec estimate only — not a real-time threat assessment.",
  ),
  color: US_RANGE_COLOR,
};

/** J-15 전투반경 공개 추정치 — 랴오닝·산둥·푸젠 */
const J15_RANGE: CarrierRangeInfo = {
  km: 1270,
  display: "1,270 km",
  basis: L(
    "함재기 J-15 전투반경 공개 추정치",
    "Embarked J-15 combat radius — published estimate",
  ),
  source: {
    label: "GlobalSecurity · J-15 Flying Shark specs",
    url: "https://www.globalsecurity.org/military/world/china/j-15-specs.htm",
  },
  note: L(
    "중국 공식 제원이 아닌 공개 추정치입니다. 기종·무장·발함 방식(스키점프/캐터펄트)에 따라 달라집니다. 공개 제원 기반 추정 반경 · 실시간 위협 여부 아님.",
    "Published estimate, not an official Chinese figure. Varies by variant, loadout and launch method (ski-jump vs catapult). Public-spec estimate only — not a real-time threat assessment.",
  ),
  color: CN_RANGE_COLOR,
};

/** P-700 그라니트 공개 추정 최대사거리 — 키로프급 */
const P700_RANGE: CarrierRangeInfo = {
  km: 625,
  display: "625 km · P-700",
  basis: L(
    "함정 주무장 P-700 그라니트(SS-N-19) 대함미사일 공개 추정 최대사거리",
    "Primary armament P-700 Granit (SS-N-19) anti-ship missile — publicly estimated maximum range",
  ),
  source: {
    label: "Missile Defense Advocacy Alliance · P-700 Granit",
    url: "https://www.missiledefenseadvocacy.org/missile-threat-and-proliferation/todays-missile-threat/russia/p-700-granit-ss-n-19-shipwreck/",
  },
  note: L(
    "공개 추정치는 400 · 500 · 550~625 km로 갈립니다. 개수 후 주무장 구성은 공식 제원이 공개되지 않았습니다(미확인). 공개 제원 기반 추정 반경 · 실시간 위협 여부 아님.",
    "Public estimates range from 400 to 625 km. The post-refit weapon fit has no official published specification (unconfirmed). Public-spec estimate only — not a real-time threat assessment.",
  ),
  color: RU_RANGE_COLOR,
};

/** F-35B 내부연료 전투반경 — 퀸 엘리자베스급 · 이즈모급 */
const F35B_RANGE: CarrierRangeInfo = {
  km: 833,
  display: ">450 nm · 833 km",
  basis: L(
    "함재기 F-35B 라이트닝 II 내부연료 전투반경 · 공개 제품 카드",
    "Embarked F-35B Lightning II combat radius on internal fuel · published product card",
  ),
  source: {
    label: "Lockheed Martin · F-35B product card (PDF)",
    url: "https://www.lockheedmartin.com/content/dam/lockheed-martin/aero/f35/documents/F-35B%20Product%20Card.pdf",
  },
  note: L(
    "F-35B는 '450 nm 이상(>450 n.mi)'으로 표기됩니다. 공개 제원 기반 추정 반경 · 실시간 위협 여부 아님.",
    "The F-35B figure is published as \">450 n.mi\". Public-spec estimate only — not a real-time threat assessment.",
  ),
  color: GB_RANGE_COLOR,
};

/** Rafale M hi-lo-lo-hi 전투반경 — 샤를 드 골 */
const RAFALE_M_RANGE: CarrierRangeInfo = {
  km: 1300,
  display: "1,300 km · Rafale M",
  basis: L(
    "함재기 Rafale M hi-lo-lo-hi 전투반경 · 공개 보도",
    "Embarked Rafale M hi-lo-lo-hi combat radius · published report",
  ),
  source: {
    label: "FlightGlobal · Raring to go (1997-07)",
    url: "https://www.flightglobal.com/fixed-wing/1997/07/raring-to-go/",
  },
  note: L(
    "초기 공개 보도 기준 추정치입니다. 공대공 임무 약 1,850 km, 침투 임무 약 1,056 km 등 자료마다 다릅니다. 공개 제원 기반 추정 반경 · 실시간 위협 여부 아님.",
    "Estimate from an early published report; other sources list ~1,850 km air-to-air or ~1,056 km penetration. Public-spec estimate only — not a real-time threat assessment.",
  ),
  color: FR_RANGE_COLOR,
};

/** MiG-29K 내부연료 최대 전투반경 — 인도 항모 */
const MIG29K_RANGE: CarrierRangeInfo = {
  km: 850,
  display: "850 km · MiG-29K",
  basis: L(
    "함재기 MiG-29K 내부연료 최대 전투반경 · 공개 제원",
    "Embarked MiG-29K maximum combat radius on internal fuel · published specification",
  ),
  source: {
    label: "Bharat Rakshak · MiG-29K / KUB (RSK-MiG 인용)",
    url: "https://www.bharat-rakshak.com/navy/equipment/current/mig-29k/",
  },
  note: L(
    "외부연료 3개 장착 시 1,300 km로 공개 제원에 적힌 경우도 있습니다. 공개 제원 기반 추정 반경 · 실시간 위협 여부 아님.",
    "Some published tables list 1,300 km with three external tanks. Public-spec estimate only — not a real-time threat assessment.",
  ),
  color: IN_RANGE_COLOR,
};

/* ── 함급별 공개 제원 · 기준 편제 ─────────────────────────────────── */

export const CARRIER_CLASS_OSINT: Record<string, CarrierClassOsint> = {
  nimitz: {
    key: "nimitz",
    label: L("니미츠급 항공모함 (Nimitz-class)", "Nimitz-class aircraft carrier"),
    classNote: L(
      "니미츠급(CVN-68~77) 갑판: 아일랜드 중후방 배치 · 증기식 캐터펄트 4기",
      "Nimitz-class deck (CVN-68–77): island set amidships-aft · four steam catapults",
    ),
    spec: {
      displacement: L("약 97,000 t (만재)", "approx. 97,000 t full load"),
      length: L("1,092 ft (333 m)", "1,092 ft (333 m)"),
      beam: L("비행갑판 252 ft (76.8 m) · 선체 134 ft (40.8 m)", "flight deck 252 ft (76.8 m) · hull 134 ft (40.8 m)"),
      speed: L("30+ kn (56+ km/h)", "30+ kn (56+ km/h)"),
      complement: L("함정 3,200 + 항공단 2,480", "ship's company 3,200 + air wing 2,480"),
      propulsion: L("핵추진 A4W 원자로 2기 · 4축", "2 × A4W nuclear reactors · 4 shafts"),
      aircraft: L("약 85기 (FAS 공개 제원)", "about 85 aircraft (FAS published figure)"),
    },
    specSource: {
      label: "FAS · CVN-68 Nimitz-class (미 해군 제원 인용)",
      url: "https://man.fas.org/dod-101/sys/ship/cvn-68.htm",
    },
    airWing: L(
      "항공단(CVW) 기준 편제: 전투공격비행대 4개(최소 44기, F/A-18E/F·F-35C), E-2C/D 조기경보비행대 1개(4~5기), EA-18G 7기, 헬기비행대 2개, C-2A COD 분견대 2기. 실제 배치 항공단은 함정별로 다릅니다.",
      "Standard carrier air wing: 4 strike fighter squadrons (min 44 aircraft; F/A-18E/F or F-35C), 1 AEW squadron (4–5 E-2C/D), 7 EA-18G, 2 helicopter squadrons, 2 C-2A COD aircraft. The actual embarked wing varies by carrier.",
    ),
    airWingSource: {
      label: "OPNAVINST 3501.316C · Force Composition of Afloat Navy",
      url: "https://www.secnav.navy.mil/doni/Directives/03000%20Naval%20Operations%20and%20Readiness/03-500%20Training%20and%20Readiness%20Services/3501.316C.pdf",
    },
    escort: L(
      "기준 편성: 항모 1 + 항공단 1 + 대형 수상전투함 5~7척(이지스 순양함·구축함) + 보급함 1~2척 + EOD 소대 1. 공격잠수함(SSN)은 공개 편성표에 정식 편입되지 않고 작전별로 지원합니다. 출항 편성은 작전별로 조정됩니다.",
      "Baseline: 1 carrier + 1 air wing + 5–7 large surface combatants (Aegis cruisers/destroyers) + 1–2 logistics ships + 1 EOD platoon. Attack submarines support as assigned and are not in the published baseline. Deployed composition is tailored per operation.",
    ),
    escortSource: {
      label: "OPNAVINST 3501.316C · Carrier Strike Group",
      url: "https://www.secnav.navy.mil/doni/Directives/03000%20Naval%20Operations%20and%20Readiness/03-500%20Training%20and%20Readiness%20Services/3501.316C.pdf",
    },
    range: SUPER_HORNET_RANGE,
  },

  ford: {
    key: "ford",
    label: L("제럴드 R. 포드급 항공모함 (Gerald R. Ford-class)", "Gerald R. Ford-class aircraft carrier"),
    classNote: L(
      "포드급(CVN-78~) 갑판: 아일랜드를 함미 쪽으로 크게 옮기고 더 작고 날렵하게 · 후방 갑판 확장 · EMALS(전자식) 캐터펄트 4기",
      "Ford-class deck (CVN-78+): island moved much further aft, smaller and sleeker · enlarged aft deck · four EMALS catapults",
    ),
    spec: {
      displacement: L("100,000 long tons (만재)", "100,000 long tons full load"),
      length: L("1,106 ft (337 m)", "1,106 ft (337 m)"),
      beam: L("비행갑판 256 ft (78 m)", "flight deck 256 ft (78 m)"),
      speed: L("30+ kn", "30+ kn"),
      complement: L("4,539 (함정·항공단·참모 포함)", "4,539 (ship, air wing and staff)"),
      propulsion: L("원자력 원자로 2기 · 4축", "two nuclear reactors · four shafts"),
      aircraft: L("75기 이상 (NHHC 인포그래픽)", "75+ aircraft (NHHC infographic)"),
    },
    specSource: {
      label: "US Navy AIRLANT · USS Gerald R. Ford (CVN 78) 사실",
      url: "https://www.airlant.usff.navy.mil/Organization/Aircraft-Carriers/USS-Gerald-R-Ford-CVN-78/Command-History/",
    },
    airWing: L(
      "항공단(CVW) 기준 편제는 니미츠급과 같은 미 해군 항공단 기준을 따릅니다(전투공격비행대 4개 최소 44기, E-2D 조기경보, EA-18G, 헬기 2개 비행대). 실제 탑재 항공단은 시드의 함정별 CVW 값을 따릅니다.",
      "The standard carrier air wing follows the same US Navy baseline as Nimitz-class (4 strike fighter squadrons, min 44 aircraft; E-2D AEW; EA-18G; 2 helicopter squadrons). The embarked wing is the carrier's CVW value in the seed.",
    ),
    airWingSource: {
      label: "OPNAVINST 3501.316C · Carrier Air Wing",
      url: "https://www.secnav.navy.mil/doni/Directives/03000%20Naval%20Operations%20and%20Readiness/03-500%20Training%20and%20Readiness%20Services/3501.316C.pdf",
    },
    escort: L(
      "기준 편성: 항모 1 + 항공단 1 + 대형 수상전투함 5~7척(이지스 순양함·구축함) + 보급함 1~2척 + EOD 소대 1. 공격잠수함(SSN)은 작전별 지원입니다.",
      "Baseline: 1 carrier + 1 air wing + 5–7 large surface combatants (Aegis cruisers/destroyers) + 1–2 logistics ships + 1 EOD platoon. Attack submarines support as assigned.",
    ),
    escortSource: {
      label: "OPNAVINST 3501.316C · Carrier Strike Group",
      url: "https://www.secnav.navy.mil/doni/Directives/03000%20Naval%20Operations%20and%20Readiness/03-500%20Training%20and%20Readiness%20Services/3501.316C.pdf",
    },
    range: SUPER_HORNET_RANGE,
  },

  "type001": {
    key: "type001",
    label: L("Type 001 랴오닝급 (STOBAR)", "Type 001 Liaoning-class (STOBAR)"),
    spec: {
      displacement: L("60,000~66,000 t", "60,000–66,000 t"),
      length: L("304.5 m", "304.5 m"),
      beam: L("75 m", "75 m"),
      speed: L("순항 29 kn", "29 kn cruising"),
      complement: L("승조원 1,960 + 항공단 626", "1,960 crew + 626 air group"),
      propulsion: L("재래식 증기터빈 + 디젤 발전기", "conventional steam turbines with diesel generators"),
      aircraft: L("J-15 전투기 18~24기 + 헬기 17기", "18–24 J-15 fighters + 17 helicopters"),
      armament: L("Type 1130 CIWS 3기 · HQ-10(18셀) 3기 · RBU-6000 2기", "3 × Type 1130 CIWS · 3 × HQ-10 (18-cell) · 2 × RBU-6000"),
    },
    specSource: {
      label: "CSIS ChinaPower · Type 001A (랴오닝·산둥 비교표, The Military Balance 인용)",
      url: "https://chinapower.csis.org/china-aircraft-carrier-type-001a/",
    },
    airWing: L(
      "J-15 계열 전투기 18~24기, Ka-28·Ka-31·Z-8S·Z-8JH·Z-8AEW 헬기 17기 (공개 기준 편제).",
      "18–24 J-15-series fighters and 17 helicopters (Ka-28, Ka-31, Z-8S, Z-8JH, Z-8AEW) — published baseline.",
    ),
    airWingSource: {
      label: "CSIS ChinaPower · Type 001A 비교표",
      url: "https://chinapower.csis.org/china-aircraft-carrier-type-001a/",
    },
    escort: L(
      "공식 편제는 미공개. 공개 관측 사례(2026-10~11 랴오닝 CSG): Type 055 구축함 2척 + Type 052D 구축함 1척 + 미확인 1척(약 5~6척 규모). 2022-05 편성 사례는 Type 055 1척·Type 052D 3척·Type 052C 1척·Type 054A 1척·Type 901 보급함 1척이었습니다.",
      "No published official formation. Observed examples: Oct–Nov 2026 Liaoning CSG had 2× Type 055 + 1× Type 052D + 1 unidentified (~5–6 ships); the May 2022 group had 1× Type 055, 3× Type 052D, 1× Type 052C, 1× Type 054A and 1× Type 901 supply ship.",
    ),
    escortSource: {
      label: "CSIS (2026-11-23) · USNI Proceedings (2023-01)",
      url: "https://www.csis.org/analysis/what-chinas-recent-military-surge-was-and-wasnt",
    },
    range: J15_RANGE,
  },

  "type002": {
    key: "type002",
    label: L("Type 002 산둥급 (STOBAR)", "Type 002 Shandong-class (STOBAR)"),
    spec: {
      displacement: L("66,000~70,000 t", "66,000–70,000 t"),
      length: L("304.5 m", "304.5 m"),
      beam: L("75 m", "75 m"),
      speed: L("31 kn (예상)", "31 kn (expected)"),
      propulsion: L("재래식 증기터빈 + 디젤 발전기", "conventional steam turbines with diesel generators"),
      aircraft: L("40기 이상 · J-15 최대 36기 (ORF)", "40+ aircraft · up to 36 J-15s (ORF)"),
    },
    specSource: {
      label: "CSIS ChinaPower · Type 001A 비교표",
      url: "https://chinapower.csis.org/china-aircraft-carrier-type-001a/",
    },
    airWing: L(
      "J-15 계열 전투기 최대 36기 포함 40기 이상 (ORF 공개 분석). 공식 확정 편제는 미공개.",
      "Over 40 aircraft including up to 36 J-15-series fighters (ORF analysis). No official fixed air wing published.",
    ),
    airWingSource: {
      label: "ORF · China's Expanding Aircraft Carrier Capabilities (2025-11)",
      url: "https://www.orfonline.org/research/china-s-expanding-aircraft-carrier-capabilities-from-a-carrier-gap-to-the-electric-catapult-age",
    },
    escort: L(
      "공식 편제는 미공개. 공개 관측 사례: 2024-10 랴오닝과 첫 쌍항모 편대(남중국해) — Type 055 3척·Type 052D 5척·Type 054A 1척·Type 901 2척이 함께 관측됐습니다.",
      "No published official formation. Observed example: the first dual-carrier formation with Liaoning (South China Sea, Oct 2024) included 3× Type 055, 5× Type 052D, 1× Type 054A and 2× Type 901 supply ships.",
    ),
    escortSource: {
      label: "Naval News (2024-10-31) · China's first dual carrier op",
      url: "https://www.navalnews.com/naval-news/2024/10/china-shows-off-elaborate-first-dual-aircraft-carrier-photo-op/",
    },
    range: J15_RANGE,
  },

  "type003": {
    key: "type003",
    label: L("Type 003 푸젠급 (CATOBAR·EMALS)", "Type 003 Fujian-class (CATOBAR · EMALS)"),
    spec: {
      displacement: L("약 80,000 t (80,000~85,000 t 추정)", "approx. 80,000 t (80,000–85,000 t est.)"),
      length: L("316 m", "316 m"),
      beam: L("76 m", "76 m"),
      propulsion: L("재래식 · EMALS 캐터펄트 3기", "conventional · 3 × EMALS catapults"),
      aircraft: L("50기 이상 — J-15·J-35 전투기, KJ-600 조기경보기, 헬기 (ORF)", "50+ aircraft — J-15/J-35 fighters, KJ-600 AEW, helicopters (ORF)"),
    },
    specSource: {
      label: "CSIS ChinaPower · Type 003 Fujian · ORF (2025-11) 비교표",
      url: "https://chinapower.csis.org/china-type-003-fujian-aircraft-carrier/",
    },
    airWing: L(
      "50기 이상 — J-15·J-35 전투기, KJ-600 조기경보기, 헬기 (ORF 공개 분석). J-35의 공개 제원(전투반경)은 확인되지 않았습니다.",
      "Over 50 aircraft — J-15 and J-35 fighters, KJ-600 AEW aircraft, helicopters (ORF analysis). No published combat radius for the J-35 could be confirmed.",
    ),
    airWingSource: {
      label: "ORF · China's Expanding Aircraft Carrier Capabilities (2025-11)",
      url: "https://www.orfonline.org/research/china-s-expanding-aircraft-carrier-capabilities-from-a-carrier-gap-to-the-electric-catapult-age",
    },
    escort: L(
      "공식 편제는 미공개. 2026-11 CSIS는 푸젠이 싼야를 이탈해 남중국해 북부로 동진한 것을 위성으로 확인했을 뿐, 동행 호위전단은 공개되지 않았습니다.",
      "No published official formation. CSIS (Nov 2026) confirmed Fujian departing Sanya eastward into the northern South China Sea by satellite, but no escort group has been published.",
    ),
    escortSource: {
      label: "CSIS (2026-11-23) · What China's Recent Military Surge Was—and Wasn't",
      url: "https://www.csis.org/analysis/what-chinas-recent-military-surge-was-and-wasnt",
    },
    range: {
      ...J15_RANGE,
      basis: L(
        "함재기 J-15 계열(푸젠 탑재 J-15T 포함) 전투반경 공개 추정치 · J-35 공개 제원 없음",
        "Embarked J-15 family (incl. Fujian's J-15T) combat radius — published estimate; no published J-35 figure",
      ),
      note: L(
        "J-35의 전투반경은 공개 제원이 확인되지 않았습니다(미확인). 이 반경은 J-15 계열 추정치입니다. 공개 제원 기반 추정 반경 · 실시간 위협 여부 아님.",
        "No published J-35 combat radius could be confirmed (unconfirmed); this radius is the J-15-family estimate. Public-spec estimate only — not a real-time threat assessment.",
      ),
    },
  },

  "kirov-1144": {
    key: "kirov-1144",
    label: L("Project 1144.2 키로프급 핵추진 미사일순양함", "Project 1144.2 Kirov-class nuclear missile cruiser"),
    spec: {
      displacement: L("24,000 t 표준 / 28,000 t 만재", "24,000 t standard / 28,000 t full load"),
      length: L("251.1 m", "251.1 m"),
      beam: L("28.5 m", "28.5 m"),
      speed: L("32 kn (CONAS) · 25 kn (원자력 단독)", "32 kn (CONAS) · 25 kn nuclear only"),
      complement: L("약 710명", "about 710"),
      propulsion: L("원자력 원자로 2기 + 보일러 · 증기터빈 2축 (CONAS)", "2 nuclear reactors + boilers · 2 steam turbine shafts (CONAS)"),
      aircraft: L("Ka-27 계열 헬기 3기", "3 × Ka-27-series helicopters"),
      armament: L("P-700 그라니트 20기 · S-300F(96발) · Osa-M · 130mm 함포 1문 (개수 전 기준)", "20 × P-700 Granit · S-300F (96 missiles) · Osa-M · 1 × 130 mm gun (pre-refit)"),
    },
    specSource: {
      label: "Wikipedia · Russian battlecruiser Admiral Nakhimov / GlobalSecurity · Project 1144.2",
      url: "https://en.wikipedia.org/wiki/Russian_battlecruiser_Admiral_Nakhimov",
    },
    airWing: L(
      "Ka-27/Ka-27M 대잠헬기 3기 (공개 제원).",
      "3 × Ka-27/Ka-27M anti-submarine helicopters (published specification).",
    ),
    airWingSource: {
      label: "Militär Aktuell (2026-06-02) · Admiral Nakhimov final test phase",
      url: "https://militaeraktuell.at/en/final-test-phase-for-nuclear-missile-cruiser-admiral-nakhimov/",
    },
    escort: null,
    range: P700_RANGE,
  },

  "kirov-1144m": {
    key: "kirov-1144m",
    label: L("Project 1144.2M 키로프급 핵추진 미사일순양함 (개수형)", "Project 1144.2M Kirov-class nuclear missile cruiser (modernised)"),
    spec: {
      displacement: L("24,000 t 표준 / 28,000 t 만재", "24,000 t standard / 28,000 t full load"),
      length: L("251 m", "251 m"),
      beam: L("28.5 m", "28.5 m"),
      speed: L("32 kn (최대) · 25 kn (원자력 무제한)", "32 kn max · 25 kn unlimited on nuclear power"),
      complement: L("약 710명 (추정)", "about 710 (estimated)"),
      propulsion: L("원자력 원자로 2기 · 2축 + 최대속력용 보일러 2기", "2 nuclear reactors · 2 shafts + 2 oil-fired boilers for max speed"),
      aircraft: L("Ka-27 헬기 3기", "3 × Ka-27 helicopters"),
      armament: L("범용 수직발사관 80셀(Kalibr·P-800 오닉스·치르콘) · Fort-M 96셀 · Pantsir-M 6기 · 130mm 함포 1문 (공개 보도 기준)", "80-cell universal VLS (Kalibr, P-800 Oniks, Zircon) · Fort-M 96 cells · 6 × Pantsir-M · 1 × 130 mm gun (published reporting)"),
    },
    specSource: {
      label: "Militär Aktuell (2026-06-02) · Admiral Nakhimov final test phase",
      url: "https://militaeraktuell.at/en/final-test-phase-for-nuclear-missile-cruiser-admiral-nakhimov/",
    },
    airWing: L("Ka-27 대잠헬기 3기.", "3 × Ka-27 anti-submarine helicopters."),
    airWingSource: {
      label: "Militär Aktuell (2026-06-02) · Admiral Nakhimov final test phase",
      url: "https://militaeraktuell.at/en/final-test-phase-for-nuclear-missile-cruiser-admiral-nakhimov/",
    },
    escort: null,
    range: P700_RANGE,
  },

  qe: {
    key: "qe",
    label: L("퀸 엘리자베스급 항공모함", "Queen Elizabeth-class aircraft carrier"),
    spec: {
      displacement: L("65,000 t (영국 해군 공표)", "65,000 t (Royal Navy published)"),
      length: L("284 m (비행갑판 280 m)", "284 m (flight deck 280 m)"),
      beam: L("비행갑판 73 m · 선체 39 m", "flight deck 73 m · hull 39 m"),
      speed: L("25 kn 이상", "in excess of 25 kn"),
      complement: L("679명 (항공 인원 포함 최대 1,600명)", "679 (up to 1,600 including air crew)"),
      propulsion: L("통합전기추진 (가스터빈 2 · 디젤 4)", "integrated electric propulsion (2 gas turbines · 4 diesels)"),
      aircraft: L("최대 72기 — F-35B 최대 36기 포함", "up to 72 aircraft — incl. up to 36 F-35B"),
    },
    specSource: {
      label: "Royal Navy · Queen Elizabeth Class · DE&S QEC specifications",
      url: "https://www.royalnavy.mod.uk/equipment/ships/queen-elizabeth-class",
    },
    airWing: L(
      "최대 72기(최대 F-35B 36기). 2025년 Op Highmast 배치 사례: F-35B 18기(추후 24기 예정) + Wildcat·Merlin 헬기 16기. 실제 항공단 구성은 배치마다 달라집니다.",
      "Up to 72 aircraft (up to 36 F-35B). Op Highmast 2025 example: 18 F-35B (planned up to 24) plus 16 Wildcat/Merlin helicopters. The air group varies per deployment.",
    ),
    airWingSource: {
      label: "Royal Navy · Queen Elizabeth Class · Wikipedia UK Carrier Strike Group",
      url: "https://en.wikipedia.org/wiki/UK_Carrier_Strike_Group",
    },
    escort: L(
      "전형적 편성: 항모 1 + Type 45 구축함 1(대공) + Type 23 호위함 1(대잠) + Astute급 공격잠수함 1 + Tide급 급유함 1 (+ 필요시 RFA Fort Victoria). 2024~2025년에는 호위함 부족으로 네덜란드·노르웨이·캐나다·스페인 함정이 함께 편성됐습니다.",
      "Typical: 1 carrier + 1 Type 45 destroyer (AAW) + 1 Type 23 frigate (ASW) + 1 Astute-class SSN + 1 Tide-class tanker (+ RFA Fort Victoria when needed). In 2024–2025 Dutch, Norwegian, Canadian and Spanish ships filled escort gaps.",
    ),
    escortSource: {
      label: "GOV.UK (2021-04-26) · Royal Navy Carrier Strike Group · Wikipedia UK CSG",
      url: "https://www.gov.uk/government/news/record-size-and-scope-of-carrier-strike-group-deployment-announced",
    },
    range: F35B_RANGE,
  },

  cdg: {
    key: "cdg",
    label: L("샤를 드 골급 항공모함 (핵추진·CATOBAR)", "Charles de Gaulle-class aircraft carrier (nuclear · CATOBAR)"),
    spec: {
      displacement: L("42,500 t (만재)", "42,500 t full load"),
      length: L("261.5 m", "261.5 m"),
      beam: L("64.36 m (최대) · 31.5 m (흘수선)", "64.36 m overall · 31.5 m waterline"),
      speed: L("27 kn", "27 kn"),
      complement: L("함정 1,350 + 항공단 600", "ship's company 1,350 + air wing 600"),
      propulsion: L("핵추진 K15 원자로 2기 · 증기터빈 2축", "2 × K15 nuclear reactors · 2 steam turbine shafts"),
      aircraft: L("Rafale M 30기(최대 40기) · E-2C 2기 · 헬기 5기", "30 Rafale M (up to 40) · 2 E-2C · 5 helicopters"),
    },
    specSource: {
      label: "IHEDN (2023-04-24) · Wikipedia · French aircraft carrier Charles de Gaulle",
      url: "https://ihedn.fr/en/lundis-de-lihedn/du-charles-de-gaulle-au-futur-pang-les-porte-avions-a-la-francaise/",
    },
    airWing: L(
      "30 Rafale M (최대 40기), E-2C Hawkeye 2기, 헬기 5기(2 Dauphin Pedro · 2 Caïman · 1 Panther) — 2017~18년 중간 수명 정비 이후 기준.",
      "30 Rafale M (up to 40), 2 E-2C Hawkeye, 5 helicopters (2 Dauphin Pedro, 2 Caïman, 1 Panther) — since the 2017–18 mid-life refit.",
    ),
    airWingSource: {
      label: "IHEDN · Du Charles-de-Gaulle au futur PANG",
      url: "https://ihedn.fr/en/lundis-de-lihedn/du-charles-de-gaulle-au-futur-pang-les-porte-avions-a-la-francaise/",
    },
    escort: L(
      "해군항공단(GAN) 표준 편성: 항모 + 함재 항공단 + 핵추진 공격잠수함 1 + FREMM 대잠프리깃 2 + 대공프리깃 1~2 + 급유함 1.",
      "Standard naval air group (GAN): carrier + embarked air group + 1 nuclear attack submarine + 2 FREMM ASW frigates + 1–2 air-defence frigates + 1 tanker.",
    ),
    escortSource: {
      label: "IHEDN (2023-04-24) · Le Charles-de-Gaulle",
      url: "https://ihedn.fr/en/lundis-de-lihedn/du-charles-de-gaulle-au-futur-pang-les-porte-avions-a-la-francaise/",
    },
    range: RAFALE_M_RANGE,
  },

  vikrant: {
    key: "vikrant",
    label: L("비크란트급 항공모함 (STOBAR)", "Vikrant-class aircraft carrier (STOBAR)"),
    spec: {
      displacement: L("약 45,000 t (만재)", "approx. 45,000 t loaded"),
      length: L("262 m", "262 m"),
      beam: L("62 m", "62 m"),
      speed: L("28 kn", "28 kn"),
      complement: L("약 1,645명 (장교 196 · 수병 1,449)", "about 1,645 (196 officers, 1,449 sailors)"),
      propulsion: L("GE LM2500 가스터빈 4기 · 2축", "4 × GE LM2500 gas turbines · 2 shafts"),
      aircraft: L("최대 36기 — MiG-29K 26기, Ka-31·MH-60R·ALH 헬기", "up to 36 — 26 MiG-29K, Ka-31/MH-60R/ALH helicopters"),
      armament: L("Barak 8 32셀×2 · AK-630 4기", "2 × 32-cell Barak 8 · 4 × AK-630"),
    },
    specSource: {
      label: "Wikipedia · INS Vikrant (2013) · Maritime India (PIB 인용)",
      url: "https://en.wikipedia.org/wiki/INS_Vikrant_(2013)",
    },
    airWing: L(
      "최대 36기 — MiG-29K 26기(고정익) + Ka-31 조기경보·MH-60R·ALH Dhruv 헬기. Rafale M 도입 계약(2025-04-28)은 2030년까지 인도 예정.",
      "Up to 36 aircraft — 26 MiG-29K fixed-wing plus Ka-31 AEW, MH-60R and ALH Dhruv helicopters. Rafale M ordered 28 Apr 2025 for delivery by 2030.",
    ),
    airWingSource: {
      label: "Wikipedia · INS Vikrant (2013)",
      url: "https://en.wikipedia.org/wiki/INS_Vikrant_(2013)",
    },
    escort: L(
      "고정 공개 편제 없음. 2024-08 서부함대 배치 사례: Kolkata급 구축함과 Talwar급 호위함이 동반.",
      "No fixed published formation. Aug 2024 Western Fleet deployment example: Kolkata-class destroyers and Talwar-class frigates in company.",
    ),
    escortSource: {
      label: "Wikipedia · INS Vikrant (2013) · 2024 deployment",
      url: "https://en.wikipedia.org/wiki/INS_Vikrant_(2013)",
    },
    range: MIG29K_RANGE,
  },

  vikramaditya: {
    key: "vikramaditya",
    label: L("키예프급 개조 항공모함 (STOBAR)", "Kiev-class converted aircraft carrier (STOBAR)"),
    spec: {
      displacement: L("약 45,000 t (만재)", "approx. 45,000 t loaded"),
      length: L("284 m", "284 m"),
      beam: L("61 m", "61 m"),
      speed: L("30 kn 이상", "30+ kn"),
      complement: L("약 1,610명 (장교 110 · 수병 1,500)", "about 1,610 (110 officers, 1,500 sailors)"),
      propulsion: L("증기터빈 4축 (보일러 8기, 180,000 hp)", "4 steam turbine shafts (8 boilers, 180,000 hp)"),
      aircraft: L("최대 34기 — MiG-29K 26기 · Ka-31/Ka-28 헬기 10기", "up to 34 — 26 MiG-29K, 10 Ka-31/Ka-28 helicopters"),
      armament: L("AK-630 CIWS 4기 · Barak 1", "4 × AK-630 CIWS · Barak 1"),
    },
    specSource: {
      label: "Wikipedia · INS Vikramaditya",
      url: "https://en.wikipedia.org/wiki/INS_Vikramaditya",
    },
    airWing: L(
      "최대 34기 — MiG-29K 26기 · Ka-31 조기경보·Ka-28 대잠헬기 10기.",
      "Up to 34 aircraft — 26 MiG-29K plus 10 Ka-31 AEW and Ka-28 ASW helicopters.",
    ),
    airWingSource: {
      label: "Wikipedia · INS Vikramaditya",
      url: "https://en.wikipedia.org/wiki/INS_Vikramaditya",
    },
    escort: L(
      "고정 공개 편제 없음. 2024-08 쌍항모 훈련에서 Kolkata급 구축함·Talwar급 호위함이 동반.",
      "No fixed published formation. Aug 2024 twin-carrier exercise included Kolkata-class destroyers and Talwar-class frigates.",
    ),
    escortSource: {
      label: "Wikipedia · INS Vikrant (2013) · 2024 deployment",
      url: "https://en.wikipedia.org/wiki/INS_Vikrant_(2013)",
    },
    range: MIG29K_RANGE,
  },

  izumo: {
    key: "izumo",
    label: L("이즈모급 다목적 항공모함 (DDH→CVM)", "Izumo-class multi-role aircraft carrier (DDH→CVM)"),
    spec: {
      displacement: L("기준 19,950 t · 만재 약 26,000 t", "19,950 t standard · approx. 26,000 t full load"),
      length: L("248 m", "248 m"),
      beam: L("38 m", "38 m"),
      speed: L("30 kt", "30 kt"),
      complement: L("약 470명 (해상자위대 공표) · 최대 970명", "about 470 (JMSDF published) · up to 970"),
      propulsion: L("가스터빈 4기 · 2축 (COGAG) · 112,000 PS", "4 gas turbines · 2 shafts (COGAG) · 112,000 PS"),
      aircraft: L("헬기 7~9기 · 최대 28기 · F-35B 12기 이상 운용 전환 중", "7–9 helicopters · up to 28 aircraft · F-35B conversion (12+)"),
      armament: L("Phalanx CIWS 2기 · SeaRAM 2기", "2 × Phalanx CIWS · 2 × SeaRAM"),
    },
    specSource: {
      label: "해상자위대 공식 · 護衛艦「いずも」型 · Wikipedia Izumo-class",
      url: "https://www.mod.go.jp/msdf/equipment/ships/ddh/izumo/",
    },
    airWing: L(
      "통상 운용: SH-60K 대잠헬기 7기·구조헬기 2기(최대 28기). F-35B 12기 이상 탑재를 위한 개수 진행 중(2025년 CVM으로 재분류).",
      "Current: 7 SH-60K ASW + 2 SAR helicopters (max 28 aircraft). Conversion underway to operate 12+ F-35B (reclassified CVM in 2025).",
    ),
    airWingSource: {
      label: "해상자위대 공식 · Wikipedia Izumo-class destroyer",
      url: "https://en.wikipedia.org/wiki/Izumo-class_destroyer",
    },
    escort: L(
      "기존 호위대 편성: DDH/CVM 1 + DDG 2 + DD 5 (8척·헬기 8기). 2026-03-23 수상함대 개편으로 수상전투단 1(요코스카·기함 이즈모)·2(구레·기함 가가)·3(마이즈루)으로 재편됐습니다.",
      "Former escort flotilla: 1 DDH/CVM + 2 DDG + 5 DD (8 ships, 8 helicopters). Reorganised on 23 Mar 2026 into Surface Warfare Groups 1 (Yokosuka, flagship Izumo), 2 (Kure, flagship Kaga) and 3 (Maizuru).",
    ),
    escortSource: {
      label: "Naval News (2026-03-23) · JMSDF launches Fleet Surface Force",
      url: "https://www.navalnews.com/naval-news/2026/03/jmsdf-launches-fleet-surface-force-scrapping-decades-old-escort-fleet/",
    },
    range: {
      ...F35B_RANGE,
      color: JP_RANGE_COLOR,
      basis: L(
        "개수 후 탑재 예정 F-35B 라이트닝 II 내부연료 전투반경 · 공개 제품 카드",
        "F-35B Lightning II combat radius on internal fuel (planned after conversion) · published product card",
      ),
      note: L(
        "현재는 헬기 위주 운용이며 F-35B 탑재는 개수 완료 후입니다. 공개 제원 기반 추정 반경 · 실시간 위협 여부 아님.",
        "The ship currently operates mainly helicopters; F-35B embarkation comes after the conversion. Public-spec estimate only — not a real-time threat assessment.",
      ),
    },
  },
};

/* ── 함선별 기록 (타임라인 · 과거 투입 이력) ───────────────────────── */

export type CarrierTimelineEntry = { date?: string; text: LocalizedText; sourceUrl?: string };
export type CarrierHistoryEntry = { date: string; text: LocalizedText; sourceUrl?: string };

export type CarrierOsintEntry = {
  classKey: keyof typeof CARRIER_CLASS_OSINT;
  /** 검색·매칭용 별칭 (함명 외에 기사에 쓰이는 이름) */
  aliases: string[];
  timeline: CarrierTimelineEntry[];
  history: CarrierHistoryEntry[];
};

const CSIS_SURGE =
  "https://www.csis.org/analysis/what-chinas-recent-military-surge-was-and-wasnt";
const USNI_PROC_2023 =
  "https://www.usni.org/magazines/proceedings/2023/january/lessons-changing-geometry-pla-navy-carrier-ops";
const NAVALNEWS_DUAL_2024 =
  "https://www.navalnews.com/naval-news/2024/10/china-shows-off-elaborate-first-dual-aircraft-carrier-photo-op/";
const STRIPES_LIAONING =
  "https://www.stripes.com/theaters/asia_pacific/2026-12-22/liaoning-china-carrier-miyako-taiwan-23830300.html";
const DEER_SATELLITE =
  "https://deer.social/profile/did:plc:w6smyrrawj273o6erurcp5jk/post/3n4il2poi422r";
const TASS_NAKHIMOV = "https://tass.com/defense/2165487";
const MEDUZA_PYOTR =
  "https://meduza.io/en/news/2026/10/30/russia-s-most-powerful-warship-the-nuclear-powered-battlecruiser-pyotr-veliky-deemed-too-worn-out-to-repair";
const RN_QE_HOME = "https://www.royalnavy.mod.uk/news/2026/december/10/20261210-qe-home";
const FORCES_POW = "https://www.forcesnews.com/services/navy/one-one-out";
const NAVALGROUP_CDG =
  "https://fr.linkedin.com/posts/naval-group_le-porte-avions-charles-de-gaulle-vient-dachever-activity-7536475330686074880-dVHS";
const HINDU_VIKRANT_BASE =
  "https://www.thehindu.com/news/national/ins-dega-in-visakhapatnam-to-be-home-for-rafale-marine-fighter-jets/article71773081.ece";
const HINDU_VIKRAMADITYA_VISIT =
  "https://www.thehindu.com/news/cities/Visakhapatnam/enc-chief-pitches-for-third-aircraft-carrier-to-ensure-round-the-clock-readiness-on-both-coasts/article71773100.ece";
const NAVALNEWS_IZUMO =
  "https://www.navalnews.com/naval-news/2026/12/japan-js-izumo-redesigned-bow-f35b-operations/";
const AKINOKUNI_KAGA = "https://www.akinokuni.jp/gun/jsdf/kaga-ddh184-202611";
const NAVALNEWS_JMSDF_REORG =
  "https://www.navalnews.com/naval-news/2026/03/jmsdf-launches-fleet-surface-force-scrapping-decades-old-escort-fleet/";
const GOVUK_CSG21 =
  "https://www.gov.uk/government/news/record-size-and-scope-of-carrier-strike-group-deployment-announced";
const WIKI_UKCSG = "https://en.wikipedia.org/wiki/UK_Carrier_Strike_Group";
const WIKI_VIKRANT = "https://en.wikipedia.org/wiki/INS_Vikrant_(2013)";
const WIKI_VIKRAMADITYA = "https://en.wikipedia.org/wiki/INS_Vikramaditya";

export const CARRIER_OSINT_BY_ID: Record<string, CarrierOsintEntry> = {
  /* ── 미국 항모 11척 — 날짜가 붙은 타임라인·위기 이력은 시드에 없어 비워 둔다 ── */
  "cvn-68": { classKey: "nimitz", aliases: ["Nimitz"], timeline: [], history: [] },
  "cvn-69": { classKey: "nimitz", aliases: ["Eisenhower"], timeline: [], history: [] },
  "cvn-70": { classKey: "nimitz", aliases: ["Carl Vinson", "Vinson"], timeline: [], history: [] },
  "cvn-71": { classKey: "nimitz", aliases: ["Theodore Roosevelt", "Roosevelt"], timeline: [], history: [] },
  "cvn-72": { classKey: "nimitz", aliases: ["Abraham Lincoln", "Lincoln"], timeline: [], history: [] },
  "cvn-73": { classKey: "nimitz", aliases: ["George Washington", "Washington"], timeline: [], history: [] },
  "cvn-74": { classKey: "nimitz", aliases: ["John C. Stennis", "Stennis"], timeline: [], history: [] },
  "cvn-75": { classKey: "nimitz", aliases: ["Harry S. Truman", "Truman"], timeline: [], history: [] },
  "cvn-76": { classKey: "nimitz", aliases: ["Ronald Reagan", "Reagan"], timeline: [], history: [] },
  "cvn-77": { classKey: "nimitz", aliases: ["George H.W. Bush", "Bush"], timeline: [], history: [] },
  "cvn-78": { classKey: "ford", aliases: ["Gerald R. Ford", "Ford"], timeline: [], history: [] },

  /* ── 중국 인민해군 ─────────────────────────────────────────────── */
  "cn-cv-16": {
    classKey: "type001",
    aliases: ["Liaoning", "랴오닝", "CV-16", "Type 001"],
    timeline: [
      {
        date: "2026-10-14",
        text: L(
          "미야코 해협 통과 뒤 서태평양·남중국해 훈련.",
          "Transited Miyako Strait, then drills in the Western Pacific and South China Sea.",
        ),
        sourceUrl: STRIPES_LIAONING,
      },
      {
        date: "2026-12-21",
        text: L(
          "중국 국방부 발표 — 위츠(칭다오) 귀항, 최장 기간 배치.",
          "China's MND announced return to Yuchi (Qingdao) after its longest deployment.",
        ),
        sourceUrl: STRIPES_LIAONING,
      },
    ],
    history: [
      {
        date: "2022-12-16 ~ 2023-01-01",
        text: L(
          "필리핀해 훈련 배치 — Type 055 2척 · Type 052C 1척 · Type 054A 1척 · Type 901 보급함 1척 동행.",
          "Philippine Sea training deployment — accompanied by 2× Type 055, 1× Type 052C, 1× Type 054A and 1× Type 901 supply ship.",
        ),
        sourceUrl: USNI_PROC_2023,
      },
      {
        date: "2024-10",
        text: L(
          "Joint Sword-2024B 기간 필리핀해에서 전투기 90·헬기 50 발착함.",
          "90 fighter and 50 helicopter launches and recoveries in the Philippine Sea during Joint Sword-2024B.",
        ),
        sourceUrl: CSIS_SURGE,
      },
      {
        date: "2026-10 ~ 2026-12",
        text: L(
          "미야코 해협 통과 → 필리핀 우회 항행 → 필리핀해 장기 배치 → 12-21 칭다오 귀항. 2026년 일본 발표 소티는 180회.",
          "Miyako Strait transit → circumnavigated the Philippines → extended Philippine Sea deployment → returned to Qingdao 21 Dec. Japan reported 180 sorties in 2026.",
        ),
        sourceUrl: CSIS_SURGE,
      },
    ],
  },
  "cn-cv-17": {
    classKey: "type002",
    aliases: ["Shandong", "산둥", "CV-17", "Type 002"],
    timeline: [
      {
        date: "2026-01-20~21",
        text: L("위린 대형 건조독 입거.", "Entered the large dry dock at Yulin."),
        sourceUrl: DEER_SATELLITE,
      },
      {
        date: "2026-11-01",
        text: L("첫 시험 항해(갑판 표식 미복원).", "First sea trial (deck markings not yet restored)."),
        sourceUrl: DEER_SATELLITE,
      },
      {
        date: "2026-12-12",
        text: L(
          "센티널-2 위성에서 건조독 안·갑판 표식 미복원 확인.",
          "Sentinel-2 imagery confirmed the ship in dry dock with deck markings not restored.",
        ),
        sourceUrl: DEER_SATELLITE,
      },
    ],
    history: [
      {
        date: "2023-10-28 ~ 2023-11-05",
        text: L(
          "필리핀해 훈련 — 전투기 약 420회·헬기 약 150회 발착함.",
          "Philippine Sea drills — about 420 fighter and 150 helicopter launches/recoveries.",
        ),
        sourceUrl: CSIS_SURGE,
      },
      {
        date: "2024-10",
        text: L(
          "사상 첫 쌍항모 편대(랴오닝과 함께 남중국해) — Type 055 3척 · Type 052D 5척 · Type 054A 1척 · Type 901 2척 관측.",
          "First dual-carrier formation with Liaoning (South China Sea) — 3× Type 055, 5× Type 052D, 1× Type 054A, 2× Type 901 observed.",
        ),
        sourceUrl: NAVALNEWS_DUAL_2024,
      },
      {
        date: "2025-05 ~ 2025-06",
        text: L(
          "랴오닝과 함께 제2도련선 밖 첫 쌍항모 배치.",
          "First dual-carrier deployment beyond the second island chain together with Liaoning.",
        ),
        sourceUrl: CSIS_SURGE,
      },
    ],
  },
  "cn-cv-18": {
    classKey: "type003",
    aliases: ["Fujian", "푸젠", "CV-18", "Type 003"],
    timeline: [
      {
        date: "2025-11-05",
        text: L(
          "싼야 취역. 중국 국방부가 싼야를 영구 모항으로 공식 확인(2025-11-14).",
          "Commissioned at Sanya; China's MND officially confirmed Sanya as permanent home port (14 Nov 2025).",
        ),
        sourceUrl: DEER_SATELLITE,
      },
      {
        date: "2026-06-23",
        text: L("대만해협 남하 — 대만 국방부 확인.", "Transited south through the Taiwan Strait — confirmed by Taiwan's MND."),
      },
      {
        date: "2026-12-12",
        text: L("위린 부두 정박 위성 확인.", "Satellite imagery confirmed at the Yulin pier."),
        sourceUrl: DEER_SATELLITE,
      },
      {
        date: "2026-12-19",
        text: L("3번 캐터펄트 발함 영상·YJ-15 공개 보도.", "Reported footage of a third-catapult launch and the YJ-15."),
      },
    ],
    history: [
      {
        date: "2026-06-23",
        text: L(
          "대만해협 남하 — 대만 국방부 확인(시드 기록).",
          "Southbound transit of the Taiwan Strait — confirmed by Taiwan's MND (seed record).",
        ),
      },
      {
        date: "2026-11-02",
        text: L(
          "CSIS: 싼야 이탈해 남중국해 북부로 동진하는 것을 위성으로 확인.",
          "CSIS: satellite imagery showed Fujian leaving Sanya and heading east into the northern South China Sea.",
        ),
        sourceUrl: CSIS_SURGE,
      },
    ],
  },

  /* ── 러시아 키로프급 ───────────────────────────────────────────── */
  "ru-080": {
    classKey: "kirov-1144m",
    aliases: ["Nakhimov", "나히모프", "Admiral Nakhimov", "080", "Kirov"],
    timeline: [
      {
        date: "2026-05-31",
        text: L("세브마시 출항 — 최종 시험 단계.", "Left Sevmash shipyard for the final trial phase."),
        sourceUrl: TASS_NAKHIMOV,
      },
      {
        date: "2026-06-25",
        text: L("위성으로 세베로모르스크 외해 확인.", "Satellite imagery placed the ship off Severomorsk."),
        sourceUrl: TASS_NAKHIMOV,
      },
      {
        date: "2026-07-21",
        text: L("인수 시험 위해 세베로드빈스크 복귀.", "Returned to Severodvinsk for acceptance trials."),
        sourceUrl: TASS_NAKHIMOV,
      },
      {
        date: "2026-07-26",
        text: L("해군 총사령관 — 연내 북방함대 복귀 발표.", "Navy Commander-in-Chief stated return to the Northern Fleet within the year."),
        sourceUrl: TASS_NAKHIMOV,
      },
    ],
    history: [],
  },
  "ru-099": {
    classKey: "kirov-1144",
    aliases: ["Pyotr Velikiy", "표트르 벨리키", "099", "Kirov"],
    timeline: [
      {
        date: "2022년 가을~",
        text: L("세베로모르스크 계류.", "Laid up at Severomorsk since autumn 2022."),
        sourceUrl: MEDUZA_PYOTR,
      },
      {
        date: "2026-10-30",
        text: L(
          "러시아 특별위원회 — 개수·현대화를 비실용적이라고 예비 결론. 최종 퇴역 결정은 미발표.",
          "Russian special commission preliminarily deemed repair/modernisation impractical; no final decommissioning decision announced.",
        ),
        sourceUrl: MEDUZA_PYOTR,
      },
    ],
    history: [],
  },

  /* ── 영국 왕립해군 ─────────────────────────────────────────────── */
  "gb-r08": {
    classKey: "qe",
    aliases: ["Queen Elizabeth", "퀸 엘리자베스", "R08"],
    timeline: [
      {
        date: "2026-12-11",
        text: L("가을 훈련을 마치고 포츠머스 귀항.", "Returned to Portsmouth after autumn training."),
        sourceUrl: RN_QE_HOME,
      },
      {
        date: "2027-04 (예정)",
        text: L(
          "NATO 연합대응군(ARF) 해상 사령함으로 배치 예정.",
          "Scheduled to deploy as flagship of NATO's Allied Reaction Force maritime component.",
        ),
        sourceUrl: RN_QE_HOME,
      },
    ],
    history: [
      {
        date: "2021-05 ~ 2021-12",
        text: L(
          "CSG21 첫 작전 배치 — 인도·태평양 왕복 약 7개월 반. F-35B 8기(RAF) + 10기(USMC), Type 45 2척·Type 23 2척·Astute SSN·RFA 2척 편성.",
          "CSG21 maiden operational deployment — ~7.5-month Indo-Pacific round trip; 8 RAF + 10 USMC F-35B, 2 Type 45, 2 Type 23, an Astute SSN and 2 RFA ships.",
        ),
        sourceUrl: GOVUK_CSG21,
      },
    ],
  },
  "gb-r09": {
    classKey: "qe",
    aliases: ["Prince of Wales", "프린스 오브 웨일스", "R09"],
    timeline: [
      {
        date: "2026-11-16",
        text: L(
          "6개월 NATO Op Firecrest(북극·북대서양) 배치를 마치고 포츠머스 귀항.",
          "Returned to Portsmouth after a six-month NATO Op Firecrest deployment in the Arctic and North Atlantic.",
        ),
        sourceUrl: FORCES_POW,
      },
    ],
    history: [
      {
        date: "2024-01",
        text: L(
          "Steadfast Defender 2024 — 자매함 정비로 8일 만에 긴급 출항해 대체 배치.",
          "Steadfast Defender 2024 — surged in eight days to replace her sister ship in maintenance.",
        ),
        sourceUrl: WIKI_UKCSG,
      },
      {
        date: "2025-04-22 ~",
        text: L(
          "Op Highmast 인도·태평양 배치 — F-35B 18기(추후 24기 예정), HMS Dauntless·HMS Richmond·RFA Tidespring·HMS Astute 동행.",
          "Op Highmast Indo-Pacific deployment — 18 F-35B (up to 24 planned), with HMS Dauntless, HMS Richmond, RFA Tidespring and HMS Astute.",
        ),
        sourceUrl: WIKI_UKCSG,
      },
    ],
  },

  /* ── 프랑스 해군 ───────────────────────────────────────────────── */
  "fr-r91": {
    classKey: "cdg",
    aliases: ["Charles de Gaulle", "샤를 드 골", "R91"],
    timeline: [
      {
        date: "2026-07-11",
        text: L("La Fayette 26(166일) 배치를 마치고 톨롱 귀항.", "Returned to Toulon after the 166-day La Fayette 26 deployment."),
        sourceUrl: NAVALGROUP_CDG,
      },
      {
        date: "2026-08-31 ~ 2026-11",
        text: L("연간 정비(AT26).", "Annual refit (AT26)."),
        sourceUrl: NAVALGROUP_CDG,
      },
      {
        date: "2026-11-23",
        text: L("시험 항해 출항.", "Left port for sea trials."),
        sourceUrl: NAVALGROUP_CDG,
      },
      {
        date: "2026-12-09",
        text: L(
          "정비 완료·새 운용 주기 시작. 2027년 1분기 마지막 배치 예정.",
          "Refit completed and a new operating cycle began; final deployment scheduled for Q1 2027.",
        ),
        sourceUrl: NAVALGROUP_CDG,
      },
    ],
    history: [],
  },

  /* ── 인도 해군 ─────────────────────────────────────────────────── */
  "in-r11": {
    classKey: "vikrant",
    aliases: ["Vikrant", "비크란트", "R11"],
    timeline: [
      {
        date: "2026-09",
        text: L(
          "카르와르 인근 아라비아해에서 시험 항해(위성 영상 보도).",
          "Sea trials in the Arabian Sea near Karwar (reported via satellite imagery).",
        ),
        sourceUrl: HINDU_VIKRANT_BASE,
      },
      {
        date: "2026-10-29",
        text: L(
          "프랑스 Rafale M이 비크란트에서 첫 착함·발함(인도 해군).",
          "French Rafale M made its first landing and launch from Vikrant (Indian Navy).",
        ),
        sourceUrl: HINDU_VIKRANT_BASE,
      },
      {
        date: "2026-12-03",
        text: L(
          "해군 동부사령부 — 비샤카파트남 전용 기지 승인 대기, 2032년 목표.",
          "Navy Eastern Command: dedicated Visakhapatnam base awaiting approval, targeted for 2032.",
        ),
        sourceUrl: HINDU_VIKRANT_BASE,
      },
    ],
    history: [
      {
        date: "2023-11",
        text: L("완전 작전능력(FOC) 선언 — 인도 해군 쌍항모 전투단 체제 완성.", "Declared fully operational — completing India's two-carrier battle group posture."),
        sourceUrl: WIKI_VIKRANT,
      },
      {
        date: "2024-08-20",
        text: L(
          "서부함대 편입·아라비아해 쌍항모 전투기 운용 훈련(Kolkata급 구축함·Talwar급 호위함 동행).",
          "Joined the Western Fleet; twin-carrier fighter operations in the Arabian Sea with Kolkata-class destroyers and Talwar-class frigates.",
        ),
        sourceUrl: WIKI_VIKRANT,
      },
    ],
  },
  "in-r33": {
    classKey: "vikramaditya",
    aliases: ["Vikramaditya", "비크라마디티야", "R33"],
    timeline: [
      {
        date: "2026-12-03",
        text: L(
          "비샤카파트남 입항 — 12-04 해군의 날 행사(기상 악화로 함상 개최 변경). 모항은 카르와르 INS 카담바.",
          "Arrived Visakhapatnam for the 4 Dec Navy Day event (moved aboard due to bad weather). Home port: INS Kadamba, Karwar.",
        ),
        sourceUrl: HINDU_VIKRAMADITYA_VISIT,
      },
    ],
    history: [
      {
        date: "2023-06",
        text: L(
          "비크란트와 쌍항모 운용 시연 — 35기(MiG-29K·MH-60R·Ka-31 등) 참가.",
          "Twin-carrier operations demonstration with Vikrant — 35 aircraft including MiG-29K, MH-60R and Ka-31.",
        ),
        sourceUrl: WIKI_VIKRAMADITYA,
      },
      {
        date: "2024-02",
        text: L(
          "MILAN 2024 다국적 해군 연합훈련 참가(비크란트와 함께).",
          "Participated in the multinational MILAN 2024 naval exercise alongside Vikrant.",
        ),
        sourceUrl: WIKI_VIKRAMADITYA,
      },
    ],
  },

  /* ── 일본 해상자위대 ───────────────────────────────────────────── */
  "jp-ddh-183": {
    classKey: "izumo",
    aliases: ["Izumo", "이즈모", "DDH-183"],
    timeline: [
      {
        date: "2024-11-01",
        text: L("요코하마 JMU 이소고 입거 — F-35B 대응 2단계 개수 착수.", "Entered JMU Isogo, Yokohama for the second-stage F-35B conversion."),
        sourceUrl: NAVALNEWS_IZUMO,
      },
      {
        date: "2026-12-11",
        text: L("촬영에서 사각형 선수 갑판 확인.", "Imagery confirmed the redesigned rectangular bow deck."),
        sourceUrl: NAVALNEWS_IZUMO,
      },
      {
        date: "2027 회계연도 (2028-03 목표)",
        text: L("개수 완료 목표.", "Conversion targeted for completion by the end of FY2027 (Mar 2028)."),
        sourceUrl: NAVALNEWS_IZUMO,
      },
    ],
    history: [],
  },
  "jp-ddh-184": {
    classKey: "izumo",
    aliases: ["Kaga", "가가", "DDH-184"],
    timeline: [
      {
        date: "2024-03",
        text: L("1단계(사각형 선수) 개수 완료.", "First-stage conversion (rectangular bow) completed."),
        sourceUrl: AKINOKUNI_KAGA,
      },
      {
        date: "2026-10-05",
        text: L("JMU 구레 계류.", "Moored at JMU Kure."),
        sourceUrl: AKINOKUNI_KAGA,
      },
      {
        date: "2026-11-02",
        text: L("4번 독 입거 — 2단계(내부 구획 등) 개수.", "Entered Dock 4 for second-stage conversion (internal compartments etc.)."),
        sourceUrl: AKINOKUNI_KAGA,
      },
      {
        date: "2028 회계연도 (2029-03 목표)",
        text: L("개수 완료 목표.", "Conversion targeted for completion by the end of FY2028 (Mar 2029)."),
        sourceUrl: AKINOKUNI_KAGA,
      },
    ],
    history: [
      {
        date: "2025-10",
        text: L(
          "ANNUALEX 2025 — 미 해병대 F-35B를 함상에서 운용.",
          "ANNUALEX 2025 — US Marine Corps F-35B aircraft operated from the ship.",
        ),
        sourceUrl: NAVALNEWS_JMSDF_REORG,
      },
    ],
  },
};

/** 시드에 있지만 표에 없는 함정은 이 값으로 표시한다 — "미확인" */
export const CARRIER_UNCONFIRMED_LABEL: LocalizedText = L("미확인", "Unconfirmed");
