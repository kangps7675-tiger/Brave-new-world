import type { GlobeModeId } from "@/lib/globeModes";

/**
 * 모드별 콜아웃·배너·패널 격리 표 — 「관련 있는 것들만 각 창에 뜨는걸로」(2027-01-01 필성 지시).
 *
 * 4모드(`1 시장 · 2 예측 · 3 전황 · 4 인프라`)마다 지도 위에 뜨는 감시자·배너·서랍·범례를
 * 한 표로 못 박는다. 컴포넌트마다 조건문을 흩어 두면 새 모드를 붙일 때 한 곳을 빠뜨리게 되므로,
 * 「어느 모드에서 보이는가」는 이 파일만 정한다. GlobeDashboard는 이 함수로 렌더 여부를 가른다.
 *
 *  · 1 시장(trader)    — 금융·거시·기업 속보, 시장 급변·수렴 알림, 예측시장 24h 요약.
 *  · 2 예측(prediction) — 예측시장 국가 강조, 계약 상세, 확률 급변 콜아웃.
 *  · 3 전황(tactical)   — 교전·군사 핀, 항모·핵잠(공개 위치), 전황 속보·사건 파일.
 *  · 4 인프라(observe)  — 해저케이블·항로·초크포인트·에너지·데이터센터·GPS/AIS 물리 레이어.
 *
 * 레이어 자체(지도에 그리는 점·선)는 `globeModes.ts`의 프리셋 patch가 켜고 끈다. 이 표는
 * 레이어와 별개로 화면에 붙는 **감시자·배너·서랍·범례·콜아웃**의 표시 조건을 다룬다.
 */

export type ModeSurfaceId =
  /** 거시 Flash 배너(금리·국채· CPI 같은 시장 이벤트) — MacroBannerWatcher */
  | "macro-banner"
  /** 실물시장(자산) 급변 배너 — 금리·유가·금·환율 등 */
  | "asset-flash"
  /** 장 시작·장 마감 Flash */
  | "market-session-flash"
  /** 전력 도매가·BGP 프리픽스 급변 배너 (물리 인프라) */
  | "grid-bgp-flash"
  /** GPS 재밍 급증·위성 열점·천층 지진·항공기 비상 스쿽 배너 (물리 신호) */
  | "physical-anomaly-flash"
  /** 전선 수렴 Flash (화약고 3개 이상 독립 축 동시 활성) */
  | "theater-convergence-flash"
  /** 3축 이상 수렴 집중 조명 — 지구본 디밍 + 전술 링 */
  | "convergence-spotlight"
  /** 교차 조건 경보 — 트레이더가 세운 규칙 판정 */
  | "conditional-alerts"
  /** GPS 재밍 급증 권역 카드 (좌측 기둥) */
  | "gps-jam-card"
  /** 지도 위 속보 점을 누르면 뜨는 보도·신호 목록 */
  | "news-spot-sidebar"
  /** 첫 3초 핵심 선행 신호 히어로 */
  | "first-signal-hero"
  /** 「사건의 전야」 72시간 타임스크러버 */
  | "pre-event-scrubber"
  /** 여행경보 긴급 배너(철수·대피·Level 4) */
  | "travel-advisory-beacon"
  /** 작전반경·사거리 범례 칩 */
  | "carrier-range-chip"
  /** 왼쪽 기둥 「내 나라 영향」 국가 칩 */
  | "country-impact-panel"
  /** 관측창(인프라) 우측 토글 범례 */
  | "observe-legend"
  /** 전술창(분쟁) 우측 전쟁 범례 */
  | "tactical-legend"
  /** 시장 보드 상단 FLASH 배너 */
  | "trader-flash-banner"
  /** 예측시장 확률 급변 콜아웃 */
  | "prediction-spike-callout"
  /** 예측 모드 지도 위 관련 국가·지역 강조 */
  | "prediction-country-highlight"
  /** 예측 모드 우측 다크 글라스 예측시장 패널 */
  | "prediction-panel"
  /** 예측 계약 상세 카드(확률 바·24h 변동·스파크라인) */
  | "prediction-contract-card";

type SurfaceRule = {
  /** 이 표면이 뜨는 모드 — 여기 없는 모드에서는 렌더하지 않는다 */
  modes: readonly GlobeModeId[];
};

const TRADER: readonly GlobeModeId[] = ["trader"];
const PREDICTION: readonly GlobeModeId[] = ["prediction"];
const TACTICAL: readonly GlobeModeId[] = ["tactical"];
const OBSERVE: readonly GlobeModeId[] = ["observe"];

/**
 * 표면별 허용 모드. 한 표면은 한 모드에만 붙는 것이 기본이다 — 두 모드에 같은 배너가 뜨면
 * 「관련 있는 것만」이라는 규칙이 흐려진다. 예외는 분쟁 속보 목록(`news-spot-sidebar`)처럼
 * 지도 기반 모드 둘(분쟁·인프라)이 똑같이 쓰는 것뿐이다.
 */
export const MODE_SURFACES: Readonly<Record<ModeSurfaceId, SurfaceRule>> = {
  // ── 1 시장 ────────────────────────────────────────────────
  "macro-banner": { modes: TRADER },
  "asset-flash": { modes: TRADER },
  "market-session-flash": { modes: TRADER },
  "conditional-alerts": { modes: TRADER },
  "trader-flash-banner": { modes: TRADER },

  // ── 2 예측 ────────────────────────────────────────────────
  "prediction-spike-callout": { modes: PREDICTION },
  "prediction-country-highlight": { modes: PREDICTION },
  "prediction-panel": { modes: PREDICTION },
  "prediction-contract-card": { modes: PREDICTION },

  // ── 3 전황 ────────────────────────────────────────────────
  "theater-convergence-flash": { modes: TACTICAL },
  "convergence-spotlight": { modes: TACTICAL },
  "carrier-range-chip": { modes: TACTICAL },
  "tactical-legend": { modes: TACTICAL },
  "news-spot-sidebar": { modes: ["tactical", "observe"] },

  // ── 4 인프라 ──────────────────────────────────────────────
  "grid-bgp-flash": { modes: OBSERVE },
  "physical-anomaly-flash": { modes: OBSERVE },
  "gps-jam-card": { modes: OBSERVE },
  "observe-legend": { modes: OBSERVE },
  "first-signal-hero": { modes: ["tactical", "observe"] },
  "pre-event-scrubber": { modes: ["tactical", "observe"] },
  "travel-advisory-beacon": { modes: ["tactical", "observe"] },
  "country-impact-panel": { modes: ["tactical", "observe"] },
};

export const MODE_SURFACE_IDS = Object.keys(MODE_SURFACES) as ModeSurfaceId[];

/** 이 모드에서 이 표면(배너·감시자·서랍·범례)을 그리는가 */
export function isModeSurfaceVisible(surface: ModeSurfaceId, mode: GlobeModeId): boolean {
  return MODE_SURFACES[surface].modes.includes(mode);
}

/** 이 모드에서 보이는 표면 전체 */
export function visibleSurfacesForMode(mode: GlobeModeId): ModeSurfaceId[] {
  return MODE_SURFACE_IDS.filter((id) => isModeSurfaceVisible(id, mode));
}

/** 이 표면이 뜨는 모드 전체 — 테스트·문서용 */
export function modesForSurface(surface: ModeSurfaceId): readonly GlobeModeId[] {
  return MODE_SURFACES[surface].modes;
}

/**
 * 모드별 「지도 위에 남는 것」 요약 — PR 본문·문서·테스트가 같은 문장을 쓰도록 한 곳에 둔다.
 * 새 표면을 추가하면 여기에도 한 줄 더한다(테스트가 4모드 모두를 덮는지 확인한다).
 */
export const MODE_ISOLATION_SUMMARY: Readonly<Record<GlobeModeId, readonly string[]>> = {
  trader: [
    "금융·거시·기업 속보와 시장 급변 Flash",
    "장 시작·마감 Flash · 교차 조건 경보",
    "폴리마켓 24h 요약(시장 보드 안)",
  ],
  prediction: [
    "예측시장 관련 국가·지역 강조",
    "계약 상세 카드(확률·24h 변동·스파크라인)",
    "확률 급변 콜아웃",
  ],
  tactical: [
    "교전·군사 핀과 항모·핵잠 공개 위치",
    "전선 수렴 Flash · 3축 수렴 집중 조명",
    "분쟁 속보·사건 파일과 지도 속보 점",
  ],
  observe: [
    "해저케이블·항로·초크포인트·LNG·데이터센터·GPS 재밍",
    "물리 이상 신호 배너(열점·지진·스쿽)",
    "전력·BGP 급변과 GPS 재밍 권역 카드",
  ],
};
