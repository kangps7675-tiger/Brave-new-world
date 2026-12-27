/**
 * 베타 얼리버드 창의 「FREE / PRO」 2단 비교표 — 다니엘(싱가포르 매크로·OSINT 트레이더) 기준 구성.
 *
 * 지키는 선
 *  - 가격은 바꾸지 않는다 — 첫 2개월 $29/월 → 이후 $49/월(`BETA_FUNNEL`).
 *  - 경계는 하나다. FREE = `1 관측` 지구본 · 기본 속보/수렴 배너 · 원문 링크 · 1줄 요약 ·
 *    1클릭 16:9 브리프 카드(워터마크 포함). PRO = `3 트레이더 상황판` 전체 · 평시 대비 `Nx` 기준선 ·
 *    전역 급유기 보라색 궤적/레이스트랙/공역 텅 빔/AIS 끄기/BGP 선행 신호 · 즉시 초인종 알림 ·
 *    A4 전문 읽기 + PDF 다운로드 + 본문 인용 자료 · `72h 타임스크러버` 전체 · 워터마크 없는 브리프 카드.
 *    DESK(팀·리서치펌 문의, 월 $199~)는 결제창 없이 문의만 받는다.
 *  - 저장소에 실제로 있는 기능만 `free` · `gated` · `beta-open` · `limited` 로 적는다.
 *    각 줄의 근거 모듈은 `PRO_COMPARISON_SOURCES`에 두고 `proComparison.test.ts`가 파일 존재와
 *    숫자(화약고 21곳 · 6축 · COT 6개 시장 · Form 4 90일 · 무료 규칙 2개)를 코드 상수와 대조한다.
 *  - 지금 실제로 잠긴 줄은 `gated`(ProFeatureGate — 달러 유동성·국채 입찰·COT 전체 목록, 매크로 데스크
 *    레짐 래더·1년 추이)와 `limited`(조건부 경보 무료 규칙 2개)뿐이다.
 *  - 베타 기간 중 먼저 열어 둔 Pro 기능은 `beta-open`으로 두고 화면에서 † 와 각주로 솔직하게 밝힌다.
 *    정식 전환(Polar.sh 결제 시작) 때 Pro 전용으로 잠긴다는 문장이 각주에 들어간다.
 *  - 아직 앱에 없는 예정 항목은 `planned`로 두고 ◇ 와 각주로 밝힌다 — 유료 잠금이 걸린 것처럼 적지 않는다.
 */

export type ProCompareState = "free" | "gated" | "beta-open" | "limited" | "planned";

export type ProCompareRow = {
  id: string;
  ko: string;
  en: string;
  /** 무료 칸 — 체크(✓) 또는 대시(—), 한도·예정이 있으면 그 글자 */
  freeKo: string;
  freeEn: string;
  /** Pro 칸 — 체크(✓) 또는 한도가 없으면 그 글자 */
  proKo: string;
  proEn: string;
  /** 지금 앱에서 실제로 어느 상태인가 — 각주(† · ◇)와 테스트의 근거 */
  state: ProCompareState;
};

const YES = "✓";
const NO = "—";

/** 지금 무료 — 무료 칸과 Pro 칸이 같은 줄 */
export const PRO_COMPARISON_FREE_ROWS: readonly ProCompareRow[] = [
  {
    id: "observe-globe",
    ko: "`1 관측` 야경 지구본 — 사건 핀 · 열점 · 경보",
    en: "`1 Observe` night-view globe — event pins, hotspots, alerts",
    freeKo: YES,
    freeEn: YES,
    proKo: YES,
    proEn: YES,
    state: "free",
  },
  {
    id: "feed-banners",
    ko: "기본 속보 · 수렴 배너 · 1줄 요약",
    en: "Basic breaking-news & convergence banners · one-line summary",
    freeKo: YES,
    freeEn: YES,
    proKo: YES,
    proEn: YES,
    state: "free",
  },
  {
    id: "market-odds",
    ko: "예측시장 확률 · 24h 변동 요약",
    en: "Prediction-market odds · 24h moves",
    freeKo: YES,
    freeEn: YES,
    proKo: YES,
    proEn: YES,
    state: "free",
  },
  {
    id: "source-links",
    ko: "원문 링크 — 기사 · 공식 문서 원문으로",
    en: "Source links — straight to the article or official document",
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

/** PRO — 무료 칸은 — 이거나 한도(조건부 경보 2개) · 예정(브리프 카드 워터마크) */
export const PRO_COMPARISON_PRO_ROWS: readonly ProCompareRow[] = [
  {
    id: "trader-board",
    ko: "`3 트레이더 상황판` — 4분할 차트월·글로벌 지수·S&P 500 히트맵·속보·예측시장·심층 보드",
    en: "`3 Trader` situation board — 4-panel chart wall, global indices, S&P 500 heatmap, flash news, prediction markets, deep board",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "beta-open",
  },
  {
    id: "baseline-nx",
    ko: "평시 대비 `Nx` 기준선 — 배수 · Z 점수",
    en: "`Nx` baseline vs normal — multiple · Z-score",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "beta-open",
  },
  {
    id: "tanker-trails",
    ko: "전역 급유기 보라색 궤적 · VIP 집결",
    en: "Global tanker purple trails · VIP concentration",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "beta-open",
  },
  {
    id: "racetrack-airspace",
    ko: "레이스트랙 원형 체공 · 공역 텅 빔 감지 (API 준비 · 화면 배선 예정)",
    en: "Racetrack loitering · airspace-emptying detectors (API ready · UI wiring planned)",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "planned",
  },
  {
    id: "dark-ais-bgp",
    ko: "AIS 끄기(다크 선단) · BGP 선행 신호",
    en: "AIS dark fleet · leading BGP signals",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "beta-open",
  },
  {
    id: "bell-alerts",
    ko: "즉시 초인종 알림 — Level 4 철수 · 3축 수렴",
    en: "Instant bell alerts — Level 4 evacuation · 3-axis convergence",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "planned",
  },
  {
    id: "a4-fulltext",
    ko: "A4 전문 읽기 — 1차 공식 원문 · 확인/미확인 구분",
    en: "A4 full text — primary official record, confirmed vs unconfirmed",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "beta-open",
  },
  {
    id: "a4-pdf-citations",
    ko: "A4 PDF 다운로드 · 본문 인용 자료",
    en: "A4 PDF download · cited excerpts",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "planned",
  },
  {
    id: "timeline-72h",
    ko: "`72h 타임스크러버` 전체 (지금은 우크라 전선 72시간 재생만)",
    en: "Full `72h time scrubber` (only the Ukraine front 72h replay today)",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "planned",
  },
  {
    id: "brief-card",
    ko: "1클릭 16:9 브리프 카드",
    en: "One-click 16:9 brief card",
    freeKo: "워터마크 포함",
    freeEn: "With watermark",
    proKo: "워터마크 없음",
    proEn: "No watermark",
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
    id: "conditional-alerts",
    ko: "교차 조건 경보 · 웹 푸시·이메일 알림",
    en: "Cross-condition alerts · web push & email",
    freeKo: "2개",
    freeEn: "2",
    proKo: "무제한",
    proEn: "Unlimited",
    state: "limited",
  },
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
    id: "deep-report-accuracy",
    ko: "사건 교차검증 · 논문형 6단 심층 보고서 · 배지 판정 적중률",
    en: "Cross-verification · 6-part paper deep report · case-badge verdict accuracy",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "beta-open",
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

/** ◇ 표시 — 아직 앱에 없는 예정 항목. 무료 공개 / 정식 출시 때 Pro 전환을 솔직하게 밝힌다 */
export const PRO_COMPARISON_PLANNED_NOTE = {
  ko: "◇ 표시는 아직 앱에 없는 예정 기능입니다 — 만들어지면 베타 기간 중 무료로 공개하고, 정식 출시 때 Pro 전용으로 전환합니다.",
  en: "◇ marks planned features not in the app yet — when built they open free during the beta, then move to Pro at general release.",
} as const;

/** PRO 묶음 머리줄 */
export const PRO_COMPARISON_PRO_HEADING = {
  ko: "PRO에서 열리는 것",
  en: "Unlocked on Pro",
} as const;

/** DESK — 팀·리서치펌 문의(결제창 없음). 연락처는 저장소가 공개 문의로 쓰는 주소다 */
export const PRO_COMPARISON_DESK = {
  ko: "팀·리서치펌 개별 상담 (월 $199~) · 결제창 없이 문의만 받습니다",
  en: "One-to-one for teams and research firms (from $199/mo) · no checkout, inquiries only",
  contactEmail: "contact@crosscheckglobe.com",
} as const;

/**
 * 각 줄이 실제로 가리키는 저장소 모듈 — `proComparison.test.ts`가 존재 여부를 확인한다.
 * 문구를 바꾸거나 줄을 더할 때 근거 모듈도 이 표에 남긴다.
 * 아직 앱에 없는 `planned` 줄은 빈 배열이거나 지금 있는 부분(API·라이브러리)만 적는다.
 */
export const PRO_COMPARISON_SOURCES: Readonly<Record<string, readonly string[]>> = {
  "observe-globe": ["src/lib/globeModes.ts", "src/components/GlobeDashboard.tsx"],
  "feed-banners": ["src/components/globe/LiveFlashDesk.tsx", "src/lib/preConflictConvergence.ts"],
  "market-odds": ["src/components/globe/PolymarketPanel.tsx", "src/lib/marketMovers.ts"],
  "source-links": ["src/components/globe/FlashDeskSignalBoard.tsx", "src/lib/officialRecords.ts"],
  "briefing-mail": ["workers/cron-ingest/src/emailSub.ts", "src/lib/emailConsent.ts"],
  "trader-board": [
    "src/components/globe/TraderSituationBoard.tsx",
    "src/lib/traderSituationBoard.ts",
    "src/lib/traderWall.ts",
    "src/lib/traderLiveTv.ts",
    "src/components/globe/traderWall/TraderWallCharts.tsx",
    "src/components/globe/traderWall/TraderHeatmap.tsx",
    "src/app/api/trader-live/route.ts",
  ],
  "baseline-nx": ["src/lib/signalBaseline.ts", "src/components/globe/BaselineChip.tsx"],
  "tanker-trails": ["src/lib/tankerSurgeTrails.ts", "src/components/globe/TankerVipSurgeBadge.tsx"],
  "racetrack-airspace": ["src/lib/racetrackDetector.ts", "src/lib/airspaceEmptying.ts"],
  "dark-ais-bgp": ["src/lib/globalFishingWatch.ts", "src/lib/bgpRouting.ts"],
  "bell-alerts": [],
  "a4-fulltext": ["src/components/globe/OfficialRecordA4Modal.tsx", "src/hooks/useOfficialFulltext.ts"],
  "a4-pdf-citations": [],
  "timeline-72h": ["src/components/globe/ViinaReplayHud.tsx", "src/lib/viinaReplay.ts"],
  "brief-card": ["src/lib/briefCardCanvas.ts", "src/components/globe/BriefCardDownloadButton.tsx"],
  "liquidity-cot": ["src/lib/dollarLiquidity.ts", "src/lib/cftcCot.ts", "src/components/globe/macro/LiquidityCotStrip.tsx"],
  "macro-regime": ["src/lib/macroDeskSignals.ts", "src/components/globe/macro/MacroDeskStrip.tsx"],
  "conditional-alerts": ["src/lib/conditionalAlertRules.ts", "src/lib/conditionalAlertDelivery.ts"],
  "flashpoint-radar": ["src/lib/preConflictConvergence.ts", "src/components/globe/PreConflictRadar.tsx"],
  "adsb-ais": ["src/lib/adsbClient.ts", "src/lib/aisVesselClass.ts", "src/data/disguisedVessels.ts"],
  "sec-form4": ["src/lib/secForm4.ts", "src/components/globe/markets/FlowFactPanel.tsx"],
  "deep-report-accuracy": ["src/components/globe/DeepReportSidebar.tsx", "src/lib/verdictAccuracy.ts"],
};
