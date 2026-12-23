/**
 * 화면 가장자리 번쩍 — 새 소식이 들어온 순간 화면 테두리가 몇 번 타올랐다 사라진다.
 *
 * 세 갈래가 울린다.
 *  - 폴리마켓 급등·급락: 가장 세게. 초록(급등) · 붉은색(급락)이 세 번 팍팍 튄다. 테두리 안쪽에
 *    스캔라인이 한 번 더 지나가 "화면이 반응했다"를 각인시킨다.
 *  - 실물 시장 급변(WTI·브렌트·금·달러 인덱스·미 10년물): 보라색(violet)이 세 번. 위쪽에 보라 배지
 *    배너가 서고, 누르면 원자재×폴리마켓 겹침 차트가 열린다.
 *  - 새 속보: 폴리마켓보다 한 단계 낮게. 호박빛에서 붉은색으로 여섯 번. 위쪽 가운데에 배너도 함께 선다.
 *  - 국책·전략 인프라 대형 투자(분류 `capex`): 같은 속보라도 금색(gold)으로 튼다.
 *    호박빛 «속보»와 겹쳐 보이지 않게 더 밝고 푸른 기가 도는 금(#EAB308 / #FACC15)을 쓴다.
 *    위쪽 배너도 금 테두리·금 배지로 선다(판별은 `lib/strategicInvestmentFlash`).
 *
 * 시끄러워지지 않게 지키는 것
 *  - 첫 화면은 울리지 않는다. 부르는 쪽(도착 감시·급변 감시)이 "이미 있던 것"을 걸러서 부른다.
 *  - 같은 종류가 연달아 오면 한 번만. 폴리마켓은 여러 마켓이 한꺼번에 움직여도 배치당 한 번이다.
 *  - 폴리마켓이 속보를 이긴다. 둘이 겹치면 테두리는 폴리마켓 색으로 간다(속보 배너는 그대로 남는다).
 *  - 번쩍임은 상태가 아니라 사건이다. 그래서 이 모듈은 "지금 무엇을 그릴까"만 들고 있고,
 *    몇 번 튈지·얼마나 오래 남을지는 아래 상수가 정한다(그리는 일은 FlashAlertOverlay).
 *
 * 배너는 두 줄이다 — 사건과 시장 반응.
 * 속보는 그 자체로 배너가 되지만, 그 속보가 예측 마켓과 같은 주체·사안을 다루면 마켓의 확률과
 * 24시간 변동이 함께 선다(`market`). 이 서비스의 쓸모가 «지정학 사건 + 시장이 어떻게 반응했나»
 * 한 쌍이라서다. 다만 짝은 검증된 값일 때만 붙는다 — 마켓이 없으면 시장 줄은 아예 그리지 않는다.
 *
 * 모션 줄이기(prefers-reduced-motion)는 부르는 쪽이 아니라 그리는 쪽이 판단한다.
 * 여기서는 시간만 알려 준다 — 어차피 같은 시간 동안 정지한 테두리를 두르는 데 쓴다.
 */

import { evaluateEnergyFlashGate, type EnergyFlashNewsItem } from "@/lib/energyFlashGate";
import { hasRecentEventAlert, rememberEventAlert, resetEventMemory } from "@/lib/flashAlertEvents";
import { isLandingCurtainActive } from "@/lib/landingCurtainState";
import {
  canEmitPhysicalFlash,
  recordPhysicalFlashInbox,
  rememberPhysicalFlash,
  resetPhysicalFlashMemory,
} from "@/lib/physicalFlashMemory";
import type { MacroCountdownRow } from "@/lib/polymarket/macroMarkets";
import type { OfficialRecord } from "@/lib/officialRecords";
import { normalizeSignalBaseline, type SignalBaseline } from "@/lib/signalBaseline";


export type FlashAlertKind = "surge" | "drop" | "breaking" | "market_surge" | "market_session";

/**
 * 글로벌 주요 증시 정규장 개장·마감 — 황금색(gold) Flash로 선다.
 * 값은 `lib/marketSessionAlert`가 시장 시간대에서 계산해 그대로 넘긴다.
 */
export type MarketSessionFlashInfo = {
  market: "us" | "kr" | "jp" | "uk" | "de" | "hk";
  event: "market-open" | "market-close";
  /** 시장 현지 날짜 YYYY-MM-DD */
  dayKey: string;
  /** 현지 시각 + 시간대 약어 — "09:30 ET" */
  localTime: string;
  headlineKo: string;
  headlineEn: string;
  detailKo: string;
  detailEn: string;
};

const MARKET_SESSION_MARKET_IDS = new Set(["us", "kr", "jp", "uk", "de", "hk"]);

/**
 * 속보의 성격 — «왜 이게 맨 위로 튀었나»의 절반이다.
 * 값은 수신함 분류(LiveFlashDesk의 DeskCategory)와 같고, `capex`만 배너 전용 분류다.
 * 라이브러리라 컴포넌트 타입을 가져오지 않고 같은 유니온을 여기서 선언한다(부르는 쪽이 그대로 넘길 수 있게).
 * `capex`(국책·인프라 투자)는 `lib/strategicInvestmentFlash`가 판별해 arrivalWatch가 붙인다 — 금색(gold) 톤.
 */
export type FlashNewsCategory =
  | "flash"
  | "ship"
  | "strike"
  | "posture"
  | "front"
  | "exercise"
  | "charge"
  | "closure"
  | "capex"
  | "filing"
  /** 교차 조건 경보 — 사용자가 세운 규칙이 맞선 순간(속보가 아니라 «내 조건») */
  | "rule"
  /** 글로벌 탄도미사일 · ICBM 발사 — 공식 국방부·군 발표 또는 Tier 1 교차확인만 붙인다 */
  | "ballistic_icbm"
  /** 전선 수렴 경보 — 같은 권역에서 3개 이상 독립 축이 동시에 활성일 때 */
  | "convergence";

/**
 * 분류별 «무슨 속보인가» — 배지 옆 한 줄에 그대로 붙는다.
 * «속보»만으로는 왜 떴는지가 아니라 왜 튀었는지가 남지 않는다. 타격은 타격이라고 적어야
 * 읽는 사람이 위험도를 짐작할 수 있다.
 */
export const FLASH_NEWS_REASON: Record<FlashNewsCategory, { ko: string; en: string }> = {
  flash: { ko: "속보", en: "Breaking news" },
  strike: { ko: "타격 속보", en: "Strike report" },
  ship: { ko: "선박 속보", en: "Vessel report" },
  posture: { ko: "정세 변화", en: "Posture change" },
  front: { ko: "전선 속보", en: "Front-line report" },
  exercise: { ko: "훈련 공지", en: "Exercise notice" },
  charge: { ko: "기소·처분", en: "Charges" },
  closure: { ko: "폐쇄·항의", en: "Closure or protest" },
  capex: { ko: "국책·인프라 투자", en: "Strategic Capex" },
  filing: { ko: "긴급공시·무기수출", en: "Corporate Filings · Arms Sales" },
  rule: { ko: "교차 조건 경보", en: "Cross-condition alert" },
  ballistic_icbm: { ko: "탄도미사일·ICBM 발사", en: "Ballistic missile / ICBM launch" },
  convergence: { ko: "전선 수렴 경보", en: "Theater convergence alert" },
};

/**
 * 테두리 한 번이 타오르는 시간.
 *
 * 세계보건기구(WHO)와 WCAG 2.3.1은 1초에 3회를 넘는 섬광을 금지한다(광과민 발작).
 * 세 번에 1.2~1.4초면 초당 2.2~2.5회로, "빠르지만 몸에 해롭지 않은" 선 안쪽이다.
 * 더 짧게 돌리면 화면이 아프고, 더 길게 두면 소식이 지나간 뒤에야 눈에 걸린다.
 * 실물 시장 급변(market_surge)도 폴리마켓과 같은 세 박자다.
 */
export const FLASH_PULSE_MS: Record<FlashAlertKind, number> = {
  surge: 400,
  drop: 400,
  breaking: 460,
  market_surge: 400,
  market_session: 400,
};

/**
 * 몇 번 튀는가 — 폴리마켓·실물시장은 셋, 속보는 여섯.
 * 속보는 한 번의 길이를 그대로 두고 횟수만 늘려 2.8초 동안 이어 간다. 속도를 올리면 초당 3회 선을 넘는다.
 */
export const FLASH_PULSES: Record<FlashAlertKind, number> = {
  surge: 3,
  drop: 3,
  breaking: 6,
  market_surge: 3,
  market_session: 3,
};

/**
 * 세기 — 숫자가 클수록 화면을 오래 잡는다.
 * 폴리마켓·실물시장(2)이 속보(1)를 이긴다. 급등과 급락, 실물 시장 급변은 같은 세기라
 * 서로를 밀어내지 않지만 앞의 것이 끝나면 바뀐다.
 */
export const FLASH_PRIORITY: Record<FlashAlertKind, number> = {
  surge: 2,
  drop: 2,
  breaking: 1,
  market_surge: 2,
  market_session: 1,
};

/**
 * 색 갈래. 종류(`kind`)가 세기·길이·배너 여부를 정하고, 색만 따로 갈린다.
 *  - 지정학 속보: 호박→붉은색
 *  - 폴리마켓 급등·급락: 초록/빨강
 *  - 거시 일정·결과·연결 시장 급변(`alert.macro`): 파랑
 *  - 원자재·달러·미 10년물 등 실물 시장 급변(`market_surge`): 보라(violet)
 *  - 국책·전략 인프라 대형 투자(`category: "capex"`): 금색(gold) — 호박빛 속보(breaking)와 구별된다
 *  - 글로벌 주요 증시 장 시작·장 마감(`kind: "market_session"`): 같은 금색(gold) 계열의 황금 팝업
 *  - 1차 공시·FMS (`category: "filing"`): 시안(cyan, #22d3ee)
 *  - 교차 조건 경보 (`category: "rule"`): 하늘색(sky, #38bdf8) — 내가 세운 조건이 맞선 순간
 */
export type FlashTone =
  | "surge"
  | "drop"
  | "breaking"
  | "macro"
  | "violet"
  | "gold"
  | "cyan"
  | "rule"
  | "followup"
  | "physical";

/**
 * 물리 신호 Flash — GPS 재밍 급증·위성 열점·천층 지진·항공기 비상 코드·에너지 시설 이상·전력망/BGP.
 * 기존 빨강·보라·시안·민트·노랑과 겹치지 않는 연한 주황(orange-300 계열)으로 그린다.
 * 단정하지 않는다: 원인은 미확인이고, 문구는 «물리 신호가 급증했다»는 사실까지만 말한다.
 */
export type PhysicalAnomalyKind =
  | "gps-jam"
  | "firms-thermal"
  | "shallow-quake"
  /** 핵실험장 · 핵시설 반경 천발 지진(지진파 포착 · 핵실험 여부 공식 확인 대기) */
  | "nuclear-site-seismic"
  | "adsb-emergency"
  | "energy-facility"
  | "power-grid"
  | "bgp";

export type PhysicalAnomalyFlashInfo = {
  kind: PhysicalAnomalyKind;
  sensor: string;
  sensorKo: string;
  sensorEn: string;
  /** 같은 지역·사건·센서 이상을 한 번만 울리기 위한 영속 키 */
  dedupKey: string;
  /** 배너 본문 팩트 한 줄 (한국어) */
  factKo: string;
  /** 배너 본문 팩트 한 줄 (영어) */
  factEn: string;
  /**
   * 참고 노출 자산 심볼 — assetSignalLink 기준 구조적·지리적 매칭만.
   * 뚜렷한 연결이 없으면 빈 배열이다(억지로 갖다 붙이지 않는다).
   */
  relatedAssets: string[];
  sourceUrl?: string | null;
  /**
   * 평시 대비 배수 기준선 — GPS 재밍 권역의 7일 비율 이력, 에너지 시설 열점의 일별 최대 FRP 등.
   * 표본이 모자라면 status:"collecting"(기준선 수집 중). 없으면 null/undefined.
   */
  baseline?: SignalBaseline | null;
};

/**
 * 전선 수렴 경보 등급 — 3개 독립 축이면 elevated, 4개 이상이면 critical.
 */
export type TheaterConvergenceTier = "elevated" | "critical";

/**
 * 전선 수렴 Flash 정보 — 같은 권역(화약고)에서 3개 이상 독립 축의 관측 신호가 동시에 활성일 때.
 * 예측 점수·전망·매매 의견을 쓰지 않고, 활성 축 이름과 실측 근거만 적는다.
 */
export type TheaterConvergenceFlashInfo = {
  flashpointId: string;
  flashpointNameKo: string;
  flashpointNameEn: string;
  tier: TheaterConvergenceTier;
  axisCount: number;
  axisLabelsKo: readonly string[];
  axisLabelsEn: readonly string[];
  titleKo: string;
  titleEn: string;
  factKo: string;
  factEn: string;
};

export function flashTone(alert: {
  kind: FlashAlertKind;
  macro?: unknown;
  category?: FlashNewsCategory | null;
  retroactive?: FlashRetroFollowup | null;
  physicalAnomaly?: PhysicalAnomalyFlashInfo | null;
  marketSession?: MarketSessionFlashInfo | null;
  theaterConvergence?: TheaterConvergenceFlashInfo | null;
}): FlashTone {
  if (alert.retroactive) return "followup";
  if (alert.physicalAnomaly) return "physical";
  // 전선 수렴 경보: 3축(elevated)은 속보 호박빛, 4축 이상(critical)은 붉은 테두리
  if (alert.theaterConvergence) return alert.theaterConvergence.tier === "critical" ? "drop" : "breaking";
  if (alert.kind === "market_session" || alert.marketSession) return "gold";
  if (alert.kind === "market_surge") return "violet";
  if (alert.category === "filing") return "cyan";
  if (alert.category === "rule") return "rule";
  if (alert.macro) return "macro";
  if (alert.category === "capex") return "gold";
  return alert.kind;
}

/** 테두리 색 — strong은 테두리 선, soft는 안쪽으로 번지는 빛 */
export const FLASH_EDGE_STRONG: Record<FlashTone, string> = {
  surge: "#22C55E",
  drop: "#F43F5E",
  breaking: "#F59E0B",
  macro: "#4589FF",
  violet: "#a855f7",
  gold: "#EAB308",
  cyan: "#22D3EE",
  rule: "#38BDF8",
  followup: "#2DD4BF",
  physical: "#fb923c",
};

export const FLASH_EDGE_SOFT: Record<FlashTone, string> = {
  surge: "#10B981",
  drop: "#EF4444",
  breaking: "#EF4444",
  macro: "#2563EB",
  violet: "#7c3aed",
  gold: "#FACC15",
  cyan: "#67E8F9",
  rule: "#0EA5E9",
  followup: "#14B8A6",
  physical: "#fdba74",
};

/**
 * 스캔라인 색 — 테두리와 같은 빛을 아주 옅게 깐다.
 * 불투명도는 낮게 둔다. 이 줄이 글자를 덮으면 아무리 짧아도 읽던 사람이 멈칫한다.
 */
export const FLASH_SCAN_COLOR: Record<FlashTone, string> = {
  surge: "rgba(34, 197, 94, 0.36)",
  drop: "rgba(244, 63, 94, 0.36)",
  breaking: "rgba(245, 158, 11, 0.34)",
  macro: "rgba(69, 137, 255, 0.34)",
  violet: "rgba(168, 85, 247, 0.38)",
  gold: "rgba(234, 179, 8, 0.36)",
  cyan: "rgba(34, 211, 238, 0.34)",
  rule: "rgba(56, 189, 248, 0.34)",
  followup: "rgba(45, 212, 191, 0.34)",
  physical: "rgba(251, 146, 60, 0.32)",
};

/**
 * 후속 교차확인 — 선행 신호와 뒤늦게 뜬 후속 속보를 나란히 보여 주는 배너의 값.
 * 인과가 확인된 것이 아니라 «연관 가능성(미확인)»이라는 사실을 문구가 그대로 들고 다닌다.
 */
export type FlashRetroSignal = {
  kind: "market" | "energy" | "firms" | "physical";
  titleKo: string;
  titleEn: string;
  /** 선행 신호가 알림으로 떴던 시각(epoch ms) */
  at: number;
  lat: number | null;
  lng: number | null;
  sourceUrl: string | null;
  provider: string | null;
};

export type FlashRetroNews = {
  id: string | null;
  title: string;
  source: string | null;
  /** epoch ms */
  at: number;
  url: string | null;
  publishedAt: string | null;
  /** 검증 게이트를 통과한 후속 속보인가 — true가 아니면 후속 교차확인 Flash를 만들지 않는다 */
  verified?: boolean;
};

export type FlashRetroFollowup = {
  /** signal_followup = 예측시장 같은 사안 / same_area = 같은 위치·시간창 */
  relation: "signal_followup" | "same_area";
  kindLabelKo: string;
  kindLabelEn: string;
  signal: FlashRetroSignal;
  news: FlashRetroNews;
  /** 예측시장 선행 신호면 그 마켓 id — 누르면 시장 창을 연다 */
  marketId: string | null;
  marketQuestion: string | null;
  /** «왜 연관됐을 가능성이 있는지» 1줄 — 보유 값(시간차·거리·키워드·방향)만 조합했고, 없으면 빈 문자열 */
  insightKo: string;
  insightEn: string;
};

/** 같은 종류가 이 안에 또 오면 테두리를 다시 그리지 않는다 — 한 사건이 여러 번 울리지 않게 */
export const FLASH_SAME_KIND_GAP_MS = 1_400;

/** 앞의 테두리가 이만큼 남아 있으면 낮은 세기의 새 소식은 삼킨다 */
export const FLASH_HOLD_MS = 1_400;

/** 속보 배너가 스스로 내려가는 시간 */
export const BREAKING_BANNER_MS = 10_000;

/** 테두리 한 벌이 끝나는 시간 — 펄스 수 × 한 번의 길이 */
export function flashTotalMs(kind: FlashAlertKind): number {
  return FLASH_PULSE_MS[kind] * FLASH_PULSES[kind];
}

/** 펄스마다의 시작 지연 — 그리는 쪽이 이 간격으로 세 겹을 겹쳐 놓는다 */
export function flashPulseDelays(kind: FlashAlertKind): number[] {
  const step = FLASH_PULSE_MS[kind];
  return Array.from({ length: FLASH_PULSES[kind] }, (_, i) => i * step);
}

export type FlashAlert = {
  /** 같은 사건을 두 번 그리지 않기 위한 키 — 종류와 시각 */
  id: string;
  kind: FlashAlertKind;
  /** 한 줄 제목 — 폴리마켓은 마켓 질문, 속보는 속보 제목 */
  title: string;
  /**
   * 매칭 글 — 제목·본문·원문을 합친 것. 속보 배너의 영향 자산 칩(`breakingMarketLink`)이
   * 제목만으로는 못 잡는 지역·사안 낱말을 읽는 데 쓴다. 없으면 제목만 본다.
   */
  text?: string | null;
  /** 어디서 왔는지 — 속보 발행처. 없으면 null */
  source: string | null;
  /** 속보의 성격 — «왜 맨 위로 튀었나». 폴리마켓 테두리에는 쓰지 않는다 */
  category: FlashNewsCategory | null;
  /**
   * 시장 반응 — 속보와 짝을 이룬 예측 마켓. 붙으면 배너 둘째 줄에 선다.
   * 없으면 null이고, 그때 배너는 속보 한 줄로 선다(값을 지어내지 않는다).
   */
  market: FlashMarketMove | null;
  /**
   * 매크로 일정 배너 — D-0·D-1 임박이나 연결된 매크로 시장 급변일 때만 실린다.
   * 실리면 배너를 눌러 매크로 양피지 리포트를 연다. 보통 속보 배너면 null.
   */
  macro: FlashMacroBanner | null;
  /**
   * 실물 시장 급변 — WTI·브렌트·금·달러 인덱스·미 10년물의 전일 대비 등락.
   * 실리면 테두리·배너가 보라색이 되고, 누르면 원자재×폴리마켓 겹침 차트가 열린다.
   */
  marketSurge: FlashMarketSurge | null;
  /**
   * 글로벌 주요 증시 장 시작·장 마감(`kind: "market_session"`) — 황금색(gold) 테두리·배지·글로우.
   * 있으면 배너는 황금 배지와 장 시작/마감 문구만 적는다.
   */
  marketSession?: MarketSessionFlashInfo | null;
  /**
   * 물리 신호 속보 — 있으면 테두리·배너가 연한 주황(orange-300)이 되고,
   * 문구는 «원인 미확인 · 물리 신호 급증» 사실 경계를 그대로 들고 다닌다.
   */
  physicalAnomaly?: PhysicalAnomalyFlashInfo | null;
  /**
   * 전선 수렴 경보 — 같은 권역에서 3개 이상 독립 축이 동시에 활성일 때.
   * 있으면 전용 배너(축 칩·등급)를 그리고, 테두리 색은 등급에 따라 갈린다.
   */
  theaterConvergence?: TheaterConvergenceFlashInfo | null;
  /**
   * 1차 공시·FMS 배너를 누르면 여는 A4 원문 레코드. 있으면 외부 링크가 아니라 A4 창을 먼저 띄운다.
   */
  officialRecord?: OfficialRecord | null;
  /** 좌표 — 누르면 지구본이 그 자리로 간다. 없으면 null */
  lat: number | null;
  lng: number | null;
  at: number;
  /**
   * 원본 속보 id — 누르면 이 속보의 양피지 사건 파일을 연다. 뉴스 목록에서 같은 id로 찾는 데 쓴다.
   * 폴리마켓·매크로 배너에는 없다(undefined).
   */
  newsId?: string | null;
  /** 원문 주소 — id로 못 찾았을 때 같은 주소의 기사를 찾고, 1차 공시·FMS 배너가 A4 레코드 없이 눌리면 새 탭으로 연다 */
  url?: string | null;
  /** 원문 발행 시각(ISO) — 뉴스 목록에 없어 즉석 사건을 만들 때 발행 시각으로 쓴다 */
  publishedAt?: string | null;
  /**
   * 배너 안 미니 등락 그래프 — 실제로 받아 둔 시세·확률 점만(오래된 것 → 지금).
   * 2개 미만이거나 숫자가 깨진 점이 섞이면 null이고, 그때 그래프를 그리지 않는다.
   */
  sparkline?: number[] | null;
  /**
   * 후속 교차확인 — 선행 신호와 뒤늦게 뜬 후속 속보를 한 배너에 나란히 싣는다.
   * 있으면 배너 모양·색(청록)이 따로 가고, 누르면 선행 신호 자리(또는 시장)로 간다.
   */
  retroactive?: FlashRetroFollowup | null;
};

/**
 * 매크로 일정 배너에 실리는 것.
 * `row`는 배너를 눌렀을 때 여는 양피지 리포트의 자료 한 벌 그대로다.
 */
export type FlashMacroBanner = {
  /** imminent = D-0·D-1 임박, spike = 연결된 매크로 시장 급변, result = 발표된 실제 결과 */
  trigger: "imminent" | "spike" | "result";
  row: MacroCountdownRow;
  /** result일 때만 — 배너 둘째 줄과 출처. 공식 원문에서 읽은 값 그대로다 */
  result?: FlashMacroResult | null;
};

export type FlashMacroResult = {
  /** 둘째 줄 — 직전 값·표결·계산 방식 */
  detail: string;
  /** 출처 이름 */
  source: string;
  sourceUrl: string | null;
};

/**
 * 배너에 실리는 예측 마켓 값 — 받은 그대로다.
 * 확률·변동을 모르면 null로 두고 화면이 그 자리를 비운다(0%나 «변동 없음»으로 채우지 않는다).
 */
/**
 * 실물 시장 급변 값 — 받은 그대로다.
 * 등락률은 필수(숫자 없이는 알림을 만들지 않는다), 가격·폴리마켓 확률은 모르면 null.
 */
export type FlashMarketSurge = {
  /** Yahoo 심볼 (CL=F·BZ=F·GC=F·DX-Y.NYB·^TNX) */
  symbol: string;
  /** 전일 대비 등락률(%) — 부호 포함 */
  changePercent: number;
  price: number | null;
  /** 연결된 Polymarket Yes 확률(0~1) */
  probability: number | null;
  /** 연결된 Polymarket 질문 */
  question: string | null;
  /** 연결된 Polymarket 확률의 실제 기준 시각 (ISO 8601) */
  probabilityAt?: string | null;
  /** daily = 전일 대비, short = 직전 관측 대비(개별 자산 Flash) */
  basis?: "daily" | "short";
  /** 전일 대비 등락률(%) — 단기 변동 알림에 함께 실린다 */
  dailyChangePercent?: number | null;
};

export type FlashMarketMove = {
  /** 마켓 질문 — 배너에 그대로 따옴표로 묻는다 */
  question: string;
  /** 0~1. 목록의 Yes 가격 */
  probability: number | null;
  /** 24시간 변동(0~1 비율). 거래가 없어 값이 없으면 null */
  change: number | null;
  /** 마켓 페이지 주소 */
  url: string | null;
  /** 확률의 실제 기준 시각 (ISO 8601) — 있으면 배너에 기준 시각을 붙인다 */
  asOf?: string | null;
};

export type FlashAlertInput = {
  kind: FlashAlertKind;
  title: string;
  /** 매칭 글 — 제목·본문·원문. 없으면 제목으로만 맞춘다 */
  text?: string | null;
  source?: string | null;
  category?: FlashNewsCategory | null;
  /** 짝을 이룬 예측 마켓 — 없으면 시장 줄을 그리지 않는다 */
  market?: FlashMarketMove | null;
  /** 매크로 일정 배너 — 없으면 보통 속보 배너 */
  macro?: FlashMacroBanner | null;
  /** 실물 시장 급변 — 있으면 보라색(violet) 테두리·배너 */
  marketSurge?: FlashMarketSurge | null;
  /** 글로벌 주요 증시 장 시작·장 마감 — 있으면 황금색(gold) 테두리·배지·글로우 */
  marketSession?: MarketSessionFlashInfo | null;
  /** 물리 신호 속보 — 있으면 연한 주황(orange-300) 테두리·배너, 영속 중복 차단 */
  physicalAnomaly?: PhysicalAnomalyFlashInfo | null;
  /** 전선 수렴 경보 — 3개 이상 독립 축 동시 활성 */
  theaterConvergence?: TheaterConvergenceFlashInfo | null;
  /** 1차 공시·FMS A4 원문 레코드 — 있으면 누를 때 A4 창을 먼저 띄운다 */
  officialRecord?: OfficialRecord | null;
  lat?: number | null;
  lng?: number | null;
  at?: number;
  /** 원본 속보 id — 배너를 누르면 이 속보의 양피지 사건 파일을 연다 */
  newsId?: string | null;
  /** 원문 주소 — 1차 공시·FMS 배너가 A4 레코드 없이 눌릴 때는 새 탭으로 연다 */
  url?: string | null;
  /** 원문 발행 시각(ISO) */
  publishedAt?: string | null;
  /** 배너 안 미니 등락 그래프 — 실제 점 2개 이상일 때만 그린다 */
  sparkline?: number[] | null;
  /** 후속 교차확인 — 선행 신호 ↔ 후속 속보를 나란히 */
  retroactive?: FlashRetroFollowup | null;
  /**
   * 에너지 Flash 게이트가 보는 «동반 트리거 속보» — 같은 시각창의 확인된 공격·사보타주·공급 컷 속보.
   * 센서(열점·전력 도매가·에너지 시세)가 이것 없이 혼자 튀지 않게 한다.
   */
  evidence?: readonly EnergyFlashNewsItem[] | null;
  /** 데스크 신뢰 등급(1·2) — 에너지 Flash 게이트의 신뢰 출처 근거 */
  trustTier?: number | null;
  /** 데스크 확인 매체 여부 — 에너지 Flash 게이트의 신뢰 출처 근거 */
  outletVetted?: boolean | null;
  /** 교차검증 판정(confirmed·likely) — 에너지 Flash 게이트의 신뢰 출처 근거 */
  verdict?: string | null;
  /** 조건 경보의 갈래(legs) — 전력·가스만으로 선 «에너지 전용» 규칙이면 Flash를 막는다 */
  ruleKinds?: readonly string[] | null;
};

export type FlashAlertState = {
  /** 화면 테두리 — 지금 타오르는 하나(끝나면 그리는 쪽이 스스로 지운다) */
  edge: FlashAlert | null;
  /** 위쪽 가운데 속보 배너 */
  banner: FlashAlert | null;
  /** 테두리가 바뀔 때마다 1씩 — 같은 종류가 연달아 와도 애니메이션이 처음부터 돈다 */
  edgeSeq: number;
  /** 배너가 바뀔 때마다 1씩 */
  bannerSeq: number;
};

const EMPTY: FlashAlertState = { edge: null, banner: null, edgeSeq: 0, bannerSeq: 0 };

let state: FlashAlertState = EMPTY;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function coord(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

/**
 * 시장 반응을 그릴 수 있는 값만 남긴다.
 * 질문이 비었거나 확률이 0~1 밖이면 그 줄 전체를 버린다 — 「142%」나 빈 따옴표가 배너에 서면
 * 읽는 사람은 숫자 대신 고장을 본다.
 */
function normalizeMarket(market: FlashMarketMove | null | undefined): FlashMarketMove | null {
  if (!market) return null;
  const question = market.question?.trim();
  if (!question) return null;
  const probability = coord(market.probability);
  return {
    question,
    probability: probability != null && probability >= 0 && probability <= 1 ? probability : null,
    change: coord(market.change),
    url: market.url?.trim() || null,
    ...(typeof market.asOf === "string" && market.asOf.trim() ? { asOf: market.asOf } : {}),
  };
}

function normalizeMarketSurge(
  surge: FlashMarketSurge | null | undefined,
): FlashMarketSurge | null {
  if (!surge) return null;
  const symbol = surge.symbol?.trim();
  if (!symbol) return null;
  const changePercent = coord(surge.changePercent);
  if (changePercent == null) return null;
  const price = coord(surge.price);
  const probability = coord(surge.probability);
  const basis = surge.basis === "short" ? "short" : surge.basis === "daily" ? "daily" : undefined;
  const daily = coord(surge.dailyChangePercent);
  return {
    symbol,
    changePercent,
    price: price != null && price > 0 ? price : null,
    probability:
      probability != null && probability >= 0 && probability <= 1 ? probability : null,
    question: surge.question?.trim() || null,
    ...(typeof surge.probabilityAt === "string" && surge.probabilityAt.trim()
      ? { probabilityAt: surge.probabilityAt }
      : {}),
    ...(basis ? { basis } : {}),
    ...(daily != null ? { dailyChangePercent: daily } : {}),
  };
}

/**
 * 물리 신호 정보를 정리한다 — 종류·센서·팩트·영속 키가 있어야 선다.
 * 자산 목록은 문자열 심볼만 남기고 중복을 지운다. 비었으면 빈 배열(지어내지 않는다).
 */
function normalizePhysical(
  info: PhysicalAnomalyFlashInfo | null | undefined,
): PhysicalAnomalyFlashInfo | null {
  if (!info) return null;
  const factKo = info.factKo?.trim() || "";
  const factEn = info.factEn?.trim() || factKo;
  const dedupKey = info.dedupKey?.trim() || "";
  const sensorKo = info.sensorKo?.trim() || info.sensor?.trim() || "";
  const sensorEn = info.sensorEn?.trim() || sensorKo;
  if (!factKo || !dedupKey || !sensorKo) return null;
  const relatedAssets = Array.isArray(info.relatedAssets)
    ? [...new Set(info.relatedAssets.filter((s): s is string => typeof s === "string" && s.trim() !== ""))]
    : [];
  return {
    kind: info.kind,
    sensor: info.sensor?.trim() || sensorEn,
    sensorKo,
    sensorEn,
    dedupKey,
    factKo,
    factEn,
    relatedAssets,
    sourceUrl: trimOrNull(info.sourceUrl),
    baseline: normalizeSignalBaseline(info.baseline),
  };
}

function normalizeMacro(macro: FlashMacroBanner | null | undefined): FlashMacroBanner | null {
  if (!macro) return null;
  if (!macro.row?.event?.id) return null;
  if (macro.trigger === "result") {
    const detail = macro.result?.detail?.trim();
    const source = macro.result?.source?.trim();
    // 결과 배너는 값과 출처가 둘 다 있어야 선다 — 숫자만 있고 출처가 없는 배너는 만들지 않는다
    if (!detail || !source) return null;
    return {
      trigger: "result",
      row: macro.row,
      result: { detail, source, sourceUrl: macro.result?.sourceUrl?.trim() || null },
    };
  }
  if (macro.trigger !== "imminent" && macro.trigger !== "spike") return null;
  return macro;
}

function trimOrNull(value: string | null | undefined): string | null {
  const t = typeof value === "string" ? value.trim() : "";
  return t ? t : null;
}

/**
 * 스파크라인 점 — 유한한 숫자 2개 이상일 때만 남긴다. 하나라도 깨진 점이 섞이면 버린다
 * (선이 엉뚱한 자리로 튀느니 그래프를 안 그리는 편이 낫다).
 */
function normalizeSparkline(values: number[] | null | undefined): number[] | null {
  if (!Array.isArray(values) || values.length < 2) return null;
  if (!values.every((v) => typeof v === "number" && Number.isFinite(v))) return null;
  return values.slice(-64);
}

/**
 * 후속 교차확인 값 — 두 쪽(선행 신호·후속 속보)이 다 있어야 선다.
 * 제목·시각이 비면 배너를 만들지 않는다(빈 칸을 지어내지 않는다).
 */
function isHttpRetroUrl(value: string | null | undefined): boolean {
  if (typeof value !== "string") return false;
  const t = value.trim();
  if (!/^https?:\/\//i.test(t)) return false;
  try {
    const u = new URL(t);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeRetro(
  retro: FlashRetroFollowup | null | undefined,
): FlashRetroFollowup | null {
  if (!retro) return null;
  const signal = retro.signal;
  const news = retro.news;
  if (!signal || !news) return null;
  const titleKo = signal.titleKo?.trim() || "";
  const titleEn = signal.titleEn?.trim() || "";
  if (!titleKo && !titleEn) return null;
  const newsTitle = news.title?.trim() || "";
  if (!newsTitle) return null;
  const at = coord(signal.at);
  const newsAt = coord(news.at);
  if (at == null || newsAt == null) return null;
  // 검증 게이트 — 검증 표시가 없거나 출처·원문 주소가 빠진 후속 속보는 배너를 만들지 않는다
  if (news.verified !== true) return null;
  if (!news.source?.trim()) return null;
  if (!isHttpRetroUrl(news.url)) return null;
  return {
    relation: retro.relation === "signal_followup" ? "signal_followup" : "same_area",
    kindLabelKo: retro.kindLabelKo?.trim() || "선행 신호",
    kindLabelEn: retro.kindLabelEn?.trim() || "Earlier signal",
    signal: {
      kind: signal.kind,
      titleKo: titleKo || titleEn,
      titleEn: titleEn || titleKo,
      at,
      lat: coord(signal.lat),
      lng: coord(signal.lng),
      sourceUrl: trimOrNull(signal.sourceUrl),
      provider: trimOrNull(signal.provider),
    },
    news: {
      id: trimOrNull(news.id),
      title: newsTitle,
      source: trimOrNull(news.source),
      at: newsAt,
      url: trimOrNull(news.url),
      publishedAt: trimOrNull(news.publishedAt),
      verified: true,
    },
    marketId: trimOrNull(retro.marketId),
    marketQuestion: trimOrNull(retro.marketQuestion),
    insightKo: retro.insightKo?.trim() || "",
    insightEn: retro.insightEn?.trim() || "",
  };
}

function normalizeMarketSession(
  info: MarketSessionFlashInfo | null | undefined,
): MarketSessionFlashInfo | null {
  if (!info) return null;
  if (!MARKET_SESSION_MARKET_IDS.has(info.market)) return null;
  if (info.event !== "market-open" && info.event !== "market-close") return null;
  const headlineKo = info.headlineKo?.trim() || "";
  const headlineEn = info.headlineEn?.trim() || headlineKo;
  const localTime = info.localTime?.trim() || "";
  const dayKey = info.dayKey?.trim() || "";
  if (!headlineKo || !localTime || !dayKey) return null;
  return {
    market: info.market,
    event: info.event,
    dayKey,
    localTime,
    headlineKo,
    headlineEn,
    detailKo: info.detailKo?.trim() || "",
    detailEn: info.detailEn?.trim() || info.detailKo?.trim() || "",
  };
}

function normalizeTheaterConvergence(
  info: TheaterConvergenceFlashInfo | null | undefined,
): TheaterConvergenceFlashInfo | null {
  if (!info) return null;
  const flashpointId = typeof info.flashpointId === "string" ? info.flashpointId.trim() : "";
  if (!flashpointId) return null;
  const clean = (list: readonly unknown[] | null | undefined): string[] =>
    Array.isArray(list)
      ? list
          .filter((s): s is string => typeof s === "string")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  const axisLabelsKo = clean(info.axisLabelsKo);
  const axisLabelsEn = clean(info.axisLabelsEn);
  const axisCount =
    typeof info.axisCount === "number" && Number.isFinite(info.axisCount) ? Math.floor(info.axisCount) : 0;
  if (axisCount < 3 || axisLabelsKo.length === 0) return null;
  const tier: TheaterConvergenceTier = info.tier === "critical" ? "critical" : "elevated";
  const nameKo = info.flashpointNameKo?.trim() || flashpointId;
  const nameEn = info.flashpointNameEn?.trim() || nameKo;
  const labelsKo = axisLabelsKo;
  const labelsEn = axisLabelsEn.length > 0 ? axisLabelsEn : axisLabelsKo;
  const titleKo = info.titleKo?.trim() || `[${nameKo} · 수렴 경보] ${axisCount}개 독립 축 동시 이상 (${labelsKo.join(" · ")})`;
  const titleEn = info.titleEn?.trim() || `[${nameEn} · Convergence alert] ${axisCount} independent axes active (${labelsEn.join(" · ")})`;
  const factKo = info.factKo?.trim() || "";
  const factEn = info.factEn?.trim() || factKo;
  return {
    flashpointId,
    flashpointNameKo: nameKo,
    flashpointNameEn: nameEn,
    tier,
    axisCount,
    axisLabelsKo: labelsKo,
    axisLabelsEn: labelsEn,
    titleKo,
    titleEn,
    factKo,
    factEn,
  };
}

function normalize(input: FlashAlertInput, now: number): FlashAlert {
  const source = input.source?.trim() || null;
  const text = input.text?.trim() || null;
  return {
    id: `${input.kind}:${now}`,
    kind: input.kind,
    title: input.title.trim(),
    text,
    source,
    category: input.category ?? null,
    market: normalizeMarket(input.market),
    macro: normalizeMacro(input.macro),
    marketSurge: normalizeMarketSurge(input.marketSurge),
    marketSession: normalizeMarketSession(input.marketSession),
    physicalAnomaly: normalizePhysical(input.physicalAnomaly),
    theaterConvergence: normalizeTheaterConvergence(input.theaterConvergence),
    officialRecord: input.officialRecord ?? null,
    lat: coord(input.lat),
    lng: coord(input.lng),
    at: now,
    newsId: trimOrNull(input.newsId),
    url: trimOrNull(input.url),
    publishedAt: trimOrNull(input.publishedAt),
    sparkline: normalizeSparkline(input.sparkline),
    retroactive: normalizeRetro(input.retroactive),
  };
}

/**
 * 새 테두리가 지금 것을 밀어낼 수 있는가 — 순수 판단.
 *
 *  - 아무것도 없으면 그린다.
 *  - 같은 종류가 방금 울렸으면 삼킨다(여러 마켓이 한꺼번에 움직여도 한 번).
 *  - 세기가 더 높으면 이긴다. 같거나 낮으면 앞의 것이 아직 화면에 있는 동안은 삼킨다.
 */
export function shouldFlashEdge(
  next: FlashAlert,
  current: FlashAlert | null,
  now: number,
): boolean {
  if (!current) return true;
  const age = now - current.at;
  // 시계가 뒤로 갔다 — 앞의 것을 오래된 것으로 보지 않고 그대로 둔다
  if (age < 0) return false;
  if (next.kind === current.kind && age < FLASH_SAME_KIND_GAP_MS) return false;
  if (FLASH_PRIORITY[next.kind] > FLASH_PRIORITY[current.kind]) return true;
  return age >= FLASH_HOLD_MS;
}

/**
 * 알림 하나를 세운다. 그리지 못했으면 null.
 *
 * 배너와 테두리는 따로 산다. 폴리마켓이 속보를 이겨도 속보 배너는 제 시간(10초)을 채운다 —
 * 테두리는 "지금 봐야 한다"이고, 배너는 "무엇이 왔는지 읽어라"라서 서로 다른 일이다.
 *
 * 랜딩 막이 지구본을 덮고 있는 동안에는 세우지 않는다. 막이 걷힌 뒤에 오래된 배너가 뒤늦게 뜨지 않도록
 * 나중에 보여 주려고 쌓아 두지도 않는다.
 */
export function pushFlashAlert(input: FlashAlertInput, now: number = Date.now()): FlashAlert | null {
  if (!input.title?.trim()) return null;
  // 후속 교차확인은 검증된 건만 — 검증되지 않은 retroactive 입력은 일반 속보 배너로도 내려보내지 않고 버린다
  if (input.retroactive != null && normalizeRetro(input.retroactive) == null) return null;
  if (isLandingCurtainActive()) return null;
  if (bootHold) return null;
  const alert = normalize(input, now);
  /**
   * 에너지 이상신호 게이트 — 전력 도매가·가스 저장고·송유관·에너지 시설 이상은 «확인된 트리거»
   * (공격·사보타주·폭격 피해, OPEC+ 깜짝 감산·증산, 대형 시설 비계획 정지, 중앙은행 긴급 개입,
   * 해저 케이블 절단, 대형 정전, 원전 강제 정지, 파업·봉쇄, 기상 재난 셧다운, 밸브 잠금·누출,
   * Tier-1 핵심 시설 운영 이상)와 신뢰 출처가 있을 때만 Flash로 세운다.
   * 단순 가격·재고·정기 점검·일상 기상은 Flash가 아니라 수신함(물리 신호 기록)에만 남긴다.
   */
  const energyGate = evaluateEnergyFlashGate(input, now);
  if (energyGate.isEnergySignal && !energyGate.allowed) {
    // 수신함·지표 카드에서는 볼 수 있되 Flash 팝업·테두리·소리는 내지 않는다
    if (alert.physicalAnomaly) recordPhysicalFlashInbox(alert);
    return null;
  }
  /** 후속 교차확인 — 같은 속보가 방금 일반 속보 배너로 떴어도 두 기록을 나란히 다시 띄운다 */
  const isRetro = alert.retroactive != null;
  /**
   * 물리 신호 — 같은 지역·사건·센서 이상당 한 번만(세션 + localStorage 영속 키).
   * 제목 낱말 기억(hasRecentEventAlert)은 «원인 미확인 · 물리 신호 급증» 같은 공통 문구가 겹쳐
   * 서로 다른 물리 신호를 삼킬 수 있으므로 물리 신호에는 적용하지 않고 전용 키로 막는다.
   */
  const physical = alert.physicalAnomaly ?? null;
  if (physical && !canEmitPhysicalFlash(physical.kind, physical.dedupKey, now)) return null;
  // 같은 사건은 한 번만 — 다른 매체가 이어 냈거나 제목만 고쳐 다시 올라온 글은 새 알림이 아니다.
  // (후속 교차확인은 같은 속보 제목을 달고 있어도 따로 선다 — 일반 속보가 이미 울렸다는 이유로 잃으면 안 된다)
  if (!isRetro && !physical && hasRecentEventAlert(alert, now)) return null;
  let next = state;

  // 시장 세션(장 시작·마감)은 화면 테두리와 함께 위쪽 황금 배너도 세운다
  if (alert.kind === "breaking" || alert.kind === "market_surge" || alert.kind === "market_session") {
    const current = state.banner;
    const sameStory =
      !isRetro &&
      current != null &&
      current.kind === alert.kind &&
      current.title === alert.title &&
      now - current.at < FLASH_SAME_KIND_GAP_MS;
    if (!sameStory) {
      next = { ...next, banner: alert, bannerSeq: next.bannerSeq + 1 };
    }
  }

  if (isRetro || shouldFlashEdge(alert, state.edge, now)) {
    next = { ...next, edge: alert, edgeSeq: next.edgeSeq + 1 };
  }

  if (next === state) return null;
  state = next;
  if (physical) {
    rememberPhysicalFlash(physical.kind, physical.dedupKey, now);
    recordPhysicalFlashInbox(alert);
  } else {
    rememberEventAlert(alert, now);
  }
  emit();
  return alert;
}

/** 배너만 내린다 — 그 사이에 새 배너가 섰으면 건드리지 않는다 */
export function dismissFlashBanner(id?: string): void {
  if (!state.banner) return;
  if (id != null && state.banner.id !== id) return;
  state = { ...state, banner: null };
  emit();
}

/** 테두리를 지운다 — 그리는 쪽이 펄스가 다 돈 뒤에 부른다 */
export function clearFlashEdge(id?: string): void {
  if (!state.edge) return;
  if (id != null && state.edge.id !== id) return;
  state = { ...state, edge: null };
  emit();
}

export function getFlashAlertState(): FlashAlertState {
  return state;
}

export function subscribeFlashAlert(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 부팅 로딩이 끝나기 전 — Flash를 세우지 않는다(2026-12-19 사용자 지시
 * "로딩중에 flash 속보 뜨지 않아야 함").
 *
 * 로딩 중에는 지구본·데이터가 채워지며 목록이 여러 번 바뀌엔 오탐과 묵은 소식이 섞인다.
 * 그때 배너·테두리·소리가 터지면 첫 화면이 소음이 된다. 로딩이 걷힌(Http 로딩 화면이
 * 내려가고 지구본·첫 데이터가 준비된) 뒤에 새로 들어오는 변화만 Flash로 띄운다.
 * 이 함수는 순수 모듈 상태를 안 바꿀 뿐이고, 화면(FlashAlertOverlay)은 suspended로 따로 막는다.
 */
let bootHold = false;

export function setFlashAlertBootHold(hold: boolean): void {
  bootHold = hold;
}

export function isFlashAlertBootHold(): boolean {
  return bootHold;
}

/** 테스트 전용 */
export function resetFlashAlert(): void {
  resetEventMemory();
  resetPhysicalFlashMemory();
  state = EMPTY;
  listeners.clear();
  bootHold = false;
}
