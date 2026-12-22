/**
 * 베타 얼리버드 창의 「무료 vs 베타 Pro」 비교표 — 문구와 사실 상태를 한곳에 모은다.
 *
 * 지키는 선
 *  - 가격은 바꾸지 않는다 — 첫 2개월 $29/월 → 이후 $49/월(`BETA_FUNNEL`).
 *  - 저장소에 실제로 있는 기능만 적는다. 각 줄의 근거 모듈은 `PRO_COMPARISON_SOURCES`에 두고
 *    `proComparison.test.ts`가 파일 존재와 숫자(화약고 21곳 · 6축 · COT 6개 시장 · Form 4 90일 ·
 *    무료 규칙 2개)를 코드 상수와 대조한다.
 *  - 지금 실제로 잠긴 줄은 `gated`(ProFeatureGate — 달러 유동성·국채 입찰·COT 전체 목록, 매크로 데스크
 *    레짐 래더·1년 추이)와 `limited`(조건부 경보 무료 규칙 2개)뿐이다.
 *  - 베타 기간 중 먼저 열어 둔 Pro 기능은 `beta-open`으로 두고 화면에서 † 와 각주로 솔직하게 밝힌다.
 *    정식 전환(Polar.sh 결제 시작) 때 Pro 전용으로 잠긴다는 문장이 각주에 들어간다.
 */

export type ProCompareState = "free" | "gated" | "beta-open" | "limited";

export type ProCompareRow = {
  id: string;
  ko: string;
  en: string;
  /** 무료 칸 — 체크(✓) 또는 대시(—), 한도가 있으면 그 글자 */
  freeKo: string;
  freeEn: string;
  /** 베타 Pro 칸 — 체크(✓) 또는 한도가 없으면 그 글자 */
  proKo: string;
  proEn: string;
  /** 지금 앱에서 실제로 어느 상태인가 — 각주(†)와 테스트의 근거 */
  state: ProCompareState;
};

const YES = "✓";
const NO = "—";

/** 지금은 무료 — 무료 칸과 베타 Pro 칸이 같은 줄 */
export const PRO_COMPARISON_FREE_ROWS: readonly ProCompareRow[] = [
  {
    id: "globe-feed",
    ko: "3D 지구본 · 핵심 속보 피드 · 시그널 데스크 요약",
    en: "3D globe · breaking-news feed · Signal Desk summary",
    freeKo: YES,
    freeEn: YES,
    proKo: YES,
    proEn: YES,
    state: "free",
  },
  {
    id: "odds-a4",
    ko: "예측시장 확률 · 24h 변동 요약 · 1차 공식 원문 A4",
    en: "Prediction-market odds · 24h moves · primary-source A4",
    freeKo: YES,
    freeEn: YES,
    proKo: YES,
    proEn: YES,
    state: "free",
  },
  {
    id: "briefing-mail",
    ko: "매일 아침 07:00 브리핑 메일",
    en: "Daily 07:00 KST briefing email",
    freeKo: YES,
    freeEn: YES,
    proKo: YES,
    proEn: YES,
    state: "free",
  },
];

/** 베타 Pro — 무료 칸은 — 이거나 한도(조건부 경보 2개) */
export const PRO_COMPARISON_PRO_ROWS: readonly ProCompareRow[] = [
  {
    id: "flashpoint-radar",
    ko: "화약고 동시 징후 레이더 — 6축 · 잠재 화약고 21곳 (한반도 서해 NLL·대만해협 등)",
    en: "Flashpoint convergence radar — 6 axes · 21 latent flashpoints (Korea West Sea NLL, Taiwan Strait …)",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "beta-open",
  },
  {
    id: "adsb-ais",
    ko: "실시간 군용기 ADS-B (adsb.lol·ADSBexchange) · AIS 군함·위장선박",
    en: "Live military ADS-B (adsb.lol · ADSBexchange) · AIS warship & disguised-vessel layers",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "beta-open",
  },
  {
    id: "liquidity-cot",
    ko: "달러 유동성(TGA·ON RRP·SOFR) · 국채 입찰 · CFTC COT 6개 시장 전체 목록",
    en: "Dollar liquidity (TGA · ON RRP · SOFR) · Treasury auctions · full CFTC COT for 6 markets",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "gated",
  },
  {
    id: "sec-form4",
    ko: "SEC Form 4 내부자 거래 최근 90일 집계",
    en: "SEC Form 4 insider transactions — 90-day aggregate",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "beta-open",
  },
  {
    id: "macro-regime",
    ko: "매크로 데스크 레짐 래더 · 1년 추이 다중 시계열 차트",
    en: "Macro desk regime ladder · 1Y multi-series trend chart",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "gated",
  },
  {
    id: "deep-report-accuracy",
    ko: "사건 교차검증 · 논문형 6단 심층 보고서 · 배지 판정 적중률",
    en: "Cross-verification · 6-part paper deep report · case-badge verdict accuracy",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "beta-open",
  },
  {
    id: "conditional-alerts",
    ko: "교차 조건 경보 · 웹 푸시·이메일 알림",
    en: "Cross-condition alerts · web push & email",
    freeKo: "2개",
    freeEn: "2",
    proKo: "무제한",
    proEn: "Unlimited",
    state: "limited",
  },
];

export const PRO_COMPARISON_ROWS: readonly ProCompareRow[] = [
  ...PRO_COMPARISON_FREE_ROWS,
  ...PRO_COMPARISON_PRO_ROWS,
];

/** 표 아래 각주 — † 표시의 뜻과 베타 기간 중 먼저 열어 둔 기능을 솔직하게 밝힌다 */
export const PRO_COMPARISON_BETA_NOTE = {
  ko: "† 표시는 베타 기간 중 먼저 열어 둔 Pro 기능입니다 — 지금은 누구나 쓸 수 있고, Polar.sh 결제가 열리면 Pro 전용으로 잠깁니다. 표시가 없는 줄은 지금 베타 Pro 잠금이 걸려 있습니다(베타 테스터 무료 열기로 열 수 있음).",
  en: "† marks Pro features opened early during the beta — anyone can use them now; they lock to Pro when Polar.sh billing opens. Unmarked rows are behind the beta Pro lock today (beta testers can open them free).",
} as const;

/** 베타 Pro 묶음 머리줄 */
export const PRO_COMPARISON_PRO_HEADING = {
  ko: "베타 Pro에서 열리는 것",
  en: "Unlocked on Beta Pro",
} as const;

/**
 * 각 줄이 실제로 가리키는 저장소 모듈 — `proComparison.test.ts`가 존재 여부를 확인한다.
 * 문구를 바꾸거나 줄을 더할 때 근거 모듈도 이 표에 남긴다.
 */
export const PRO_COMPARISON_SOURCES: Readonly<Record<string, readonly string[]>> = {
  "globe-feed": ["src/components/GlobeDashboard.tsx", "src/components/globe/DeskInboxToggle.tsx"],
  "odds-a4": ["src/components/globe/PolymarketPanel.tsx", "src/components/globe/OfficialRecordA4Modal.tsx"],
  "briefing-mail": ["workers/cron-ingest/src/emailSub.ts", "src/lib/emailConsent.ts"],
  "flashpoint-radar": ["src/lib/preConflictConvergence.ts", "src/components/globe/PreConflictRadar.tsx"],
  "adsb-ais": ["src/lib/adsbClient.ts", "src/lib/aisVesselClass.ts", "src/data/disguisedVessels.ts"],
  "liquidity-cot": ["src/lib/dollarLiquidity.ts", "src/lib/cftcCot.ts", "src/components/globe/macro/LiquidityCotStrip.tsx"],
  "sec-form4": ["src/lib/secForm4.ts", "src/components/globe/markets/FlowFactPanel.tsx"],
  "macro-regime": ["src/lib/macroDeskSignals.ts", "src/components/globe/macro/MacroDeskStrip.tsx"],
  "deep-report-accuracy": ["src/components/globe/DeepReportSidebar.tsx", "src/lib/verdictAccuracy.ts"],
  "conditional-alerts": ["src/lib/conditionalAlertRules.ts", "src/lib/conditionalAlertDelivery.ts"],
};
