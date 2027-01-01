/**
 * 「FREE / PRO」 2단 비교표 — 2026-12-27 필성 님 확정 임시 경계.
 *
 * 지키는 선
 *  - 가격은 그대로 — 첫 2개월 $29/월(얼리버드) → 이후 $49/월(`BETA_FUNNEL`).
 *  - 실제 결제(Polar.sh)는 아직 열리지 않았다 — 가짜 결제 버튼·링크를 만들지 않고
 *    「출시 준비 중 · Polar.sh 연동 대기」로 적는다(`PRO_COMPARISON_PAYMENT_STATUS`).
 *  - FREE = `1` 키 관측창 지구본(11개 핵심 인프라 11/11) · 공식 `LIVE` 방송(`방송`+스피커, 유료 잠금 없음) ·
 *    속보 헤드라인 · 원문 링크 · A4 브리프 3줄 요약 · `3` 키 트레이딩 월 맛보기(수동 · 제한).
 *  - PRO = `3` 키 풀스크린 트레이딩 월(글로벌 8국 지수 · 4분할 차트 · 실시간 색 전환 히트맵 · 자동 갱신 ·
 *    관심종목) · 교차확인(`FIRMS` + 보도 25km·24h) · 수렴 `FLASH` 즉시 알림(텔레그램 · 메일) ·
 *    A4 심층 보고서 전문 읽기 + PDF 다운로드 · `72h` 타임라인 리플레이 · 연례보고서.
 *  - 각 줄의 상태는 지금 앱에 실제로 어디까지 있는지만 적는다.
 *    `beta-open`(†) = 베타 기간 중 먼저 열어 둔 Pro 기능 — 지금은 누구나 쓸 수 있고 Polar.sh 결제가 열리면 Pro 전용.
 *    `planned`(◇) = 아직 앱에 없는 예정 기능 — 유료 잠금이 걸린 것처럼 적지 않는다.
 *  - 저장소에 실제로 있는 기능만 줄로 세우고, 각 줄의 근거 모듈은 `PRO_COMPARISON_SOURCES`에 둔다.
 *    `proComparison.test.ts`가 파일 존재를 확인한다.
 */

import { ANNUAL_REPORTS } from "@/data/annualReports";

export type ProCompareState = "free" | "beta-open" | "planned";

export type ProCompareRow = {
  id: string;
  ko: string;
  en: string;
  /** 무료 칸 — 체크(✓) 또는 대시(—), 한도·맛보기가 있으면 그 글자 */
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
    ko: "`1` 키 인프라 지구본 — 11개 핵심 인프라 (`11/11`) 기본 체험",
    en: "`1` Infra globe — 11 core infrastructure layers on by default (11/11)",
    freeKo: YES,
    freeEn: YES,
    proKo: YES,
    proEn: YES,
    state: "free",
  },
  {
    id: "live-tv",
    ko: "공식 `LIVE` 방송 — `방송` + 스피커 (무료 · 유료 잠금 없음)",
    en: "Official `LIVE` broadcast — `TV` + speaker (free · never paywalled)",
    freeKo: YES,
    freeEn: YES,
    proKo: YES,
    proEn: YES,
    state: "free",
  },
  {
    id: "flash-headlines",
    ko: "속보 헤드라인",
    en: "Breaking-news headlines",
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
    id: "a4-brief",
    ko: "A4 브리프 3줄 요약 (`3줄 팩트`)",
    en: "A4 brief — 3-line facts",
    freeKo: YES,
    freeEn: YES,
    proKo: YES,
    proEn: YES,
    state: "free",
  },
];

/** PRO — 무료 칸은 대시(—)이거나 맛보기(`3` 키 트레이딩 월) */
export const PRO_COMPARISON_PRO_ROWS: readonly ProCompareRow[] = [
  {
    id: "trader-wall",
    ko: "`3` 키 풀스크린 시장 보드 — 글로벌 8국 지수 · 4분할 차트 · 실시간 색 전환 히트맵 · 자동 갱신 · 관심종목",
    en: "`3` Full-screen Markets board — 8-market global indices, 4-panel charts, live colour-shift heatmap, auto-refresh, watchlist",
    freeKo: "맛보기 (수동 · 제한)",
    freeEn: "Preview (manual · limited)",
    proKo: YES,
    proEn: YES,
    state: "beta-open",
  },
  {
    id: "crosscheck",
    ko: "교차확인 — 위성 열점(`FIRMS`) + 보도 25km · 24h 겹침",
    en: "Cross-check — satellite heat (`FIRMS`) + reporting within 25 km · 24 h",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "planned",
  },
  {
    id: "flash-alerts",
    ko: "수렴 `FLASH` 즉시 알림 — 텔레그램 · 메일",
    en: "Convergence `FLASH` instant alerts — Telegram · email",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "planned",
  },
  {
    id: "a4-deep-report",
    ko: "A4 심층 보고서 전문 읽기 + PDF 다운로드",
    en: "A4 deep report full text + PDF download",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "beta-open",
  },
  {
    id: "timeline-72h",
    ko: "`72h` 타임라인 리플레이",
    en: "`72h` timeline replay",
    freeKo: NO,
    freeEn: NO,
    proKo: YES,
    proEn: YES,
    state: "beta-open",
  },
  {
    id: "annual-report",
    ko: `연·월례보고서 — 싱크탱크 연례·월례 기획보고서 노트 ${ANNUAL_REPORTS.length}종`,
    en: `Annual & monthly reports — think-tank annual and feature report notes (${ANNUAL_REPORTS.length})`,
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

/** 결제 상태 — Polar.sh 계정 전이라 결제는 아직 열리지 않았다. 가짜 결제 버튼을 만들지 않는다 */
export const PRO_COMPARISON_PAYMENT_STATUS = {
  ko: "출시 준비 중 · Polar.sh 연동 대기 — 지금은 얼리버드 예약만 받습니다 (청구 없음)",
  en: "Launch preparation · awaiting Polar.sh billing — early-bird reservations only for now (no charge)",
} as const;

/** 표 아래 각주 — † 표시의 뜻과 베타 기간 중 먼저 열어 둔 기능을 솔직하게 밝힌다 */
export const PRO_COMPARISON_BETA_NOTE = {
  ko: "† 표시는 베타 기간 중 먼저 열어 둔 Pro 기능입니다 — 지금은 누구나 쓸 수 있고, Polar.sh 결제가 열리면 Pro 전용으로 잠깁니다.",
  en: "† marks Pro features opened early during the beta — anyone can use them now; they lock to Pro when Polar.sh billing opens.",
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
 * 아직 앱에 없는 `planned` 줄은 지금 있는 부분(사건 파일 교차검증 · 수렴 감지 라이브러리)만 적는다.
 */
export const PRO_COMPARISON_SOURCES: Readonly<Record<string, readonly string[]>> = {
  "observe-globe": ["src/lib/observeLegend.ts", "src/components/globe/ObserveLegend.tsx"],
  "live-tv": ["src/lib/traderLiveTv.ts", "src/components/globe/traderWall/TraderLiveTvSwitch.tsx"],
  "flash-headlines": ["src/components/globe/LiveFlashDesk.tsx", "src/lib/news/breakingFlash.ts"],
  "source-links": ["src/components/globe/FlashDeskSignalBoard.tsx", "src/lib/officialRecords.ts"],
  "a4-brief": ["src/lib/officialRecordA4Fact.ts", "src/components/globe/OfficialRecordA4Modal.tsx"],
  "trader-wall": [
    "src/components/globe/TraderSituationBoard.tsx",
    "src/lib/traderWall.ts",
    "src/components/globe/traderWall/TraderWallCharts.tsx",
    "src/components/globe/traderWall/TraderHeatmap.tsx",
    "src/components/globe/traderWall/TraderNewsColumns.tsx",
    "src/components/globe/traderWall/useTraderWallQuotes.ts",
    "src/components/globe/TraderWatchlistStrip.tsx",
  ],
  crosscheck: ["src/lib/dossierCrossVerify.ts", "src/lib/dossierSignals.ts"],
  "flash-alerts": [
    "src/lib/convergenceScoring.ts",
    "src/components/globe/TheaterConvergenceFlashWatcher.tsx",
    "src/lib/conditionalAlertDelivery.ts",
  ],
  "a4-deep-report": [
    "src/components/globe/OfficialRecordA4Modal.tsx",
    "src/hooks/useOfficialFulltext.ts",
    "src/components/globe/DeepReportSidebar.tsx",
  ],
  "timeline-72h": [
    "src/lib/unifiedPreEventTimeline.ts",
    "src/components/globe/PreEventTimeScrubber.tsx",
    "src/components/globe/UnifiedPreEventTimelinePanel.tsx",
  ],
  "annual-report": [
    "src/data/annualReports/index.ts",
    "src/components/globe/AnnualReportNoteModal.tsx",
    "src/components/globe/AnnualReportShelf.tsx",
  ],
};
