/**
 * Vercel CDN용 Cache-Control (s-maxage).
 * Workers `caches.default`가 아님 — 본진이 Vercel일 때 응답 헤더로 CDN 히트.
 * 폴링 간격은 liveRenderGuard와 맞춤 (대략 poll의 1/3~1/2).
 */

export type PublicCacheOpts = {
  /** CDN 캐시 초 */
  sMaxAge: number;
  /** stale-while-revalidate 초 (기본 sMaxAge*2) */
  swr?: number;
};

export function publicCacheControl({ sMaxAge, swr }: PublicCacheOpts): string {
  const revalidate = swr ?? sMaxAge * 2;
  return `public, s-maxage=${sMaxAge}, stale-while-revalidate=${revalidate}`;
}

export function publicCacheHeaders(opts: PublicCacheOpts): HeadersInit {
  return { "Cache-Control": publicCacheControl(opts) };
}

/**
 * CDN에만 붙는 캐시 — 브라우저 `Cache-Control`은 그대로 두고 Vercel 엣지만 이 값으로 잡는다.
 *
 * 같은 응답을 사용자마다 함수로 다시 만들지 않게 하는 것이 목적이다. 사용자가 늘어도
 * 함수 호출은 엣지 지역마다 `maxAge`초에 한 번 꼴로 묶인다.
 * 브라우저 `stale-while-revalidate`(예: 120초)를 엣지가 같이 쓰면 오래 조용하던 뒤
 * 첫 요청이 2분 넘게 묵은 속보를 받을 수 있어, 엣지 쪽 유예는 따로 짧게 준다.
 */
export function cdnOnlyCacheHeaders({ sMaxAge, swr }: PublicCacheOpts): Record<string, string> {
  const revalidate = swr ?? sMaxAge;
  return {
    "Vercel-CDN-Cache-Control": `public, max-age=${sMaxAge}, stale-while-revalidate=${revalidate}`,
  };
}

/** 라이브/대기 중 — CDN에 빈 응답 고정 금지 */
export const NO_STORE_HEADERS: HeadersInit = {
  "Cache-Control": "private, no-store",
};

/** 피드별 프리셋 — liveRenderGuard poll과 정렬 */
export const CDN_CACHE = {
  /** FIRMS poll ~5min */
  firms: { sMaxAge: 90, swr: 180 } satisfies PublicCacheOpts,
  /** GDELT poll ~20min */
  gdelt: { sMaxAge: 300, swr: 600 } satisfies PublicCacheOpts,
  /** AIS poll ~90s — 유료 원천 응답은 엣지가 60초 이상 흡수한다 */
  ais: { sMaxAge: 60, swr: 180 } satisfies PublicCacheOpts,
  /** ADS-B mil/civ ~55–75s — 상한·과금 방어로 엣지에 45초 둔다 */
  adsb: { sMaxAge: 45, swr: 90 } satisfies PublicCacheOpts,
  /**
   * news-stream·시장 거시 뉴스 — 화면은 150초마다 묻고 서버 사본은 크론·백그라운드 빌드가 바꾼다.
   * 엣지는 20초만 들고 있다(속보가 늦어지는 폭을 20초 안쪽으로 둔다).
   */
  newsStream: { sMaxAge: 20, swr: 20 } satisfies PublicCacheOpts,
  /** 등불 사진 뉴스 — 6시간 슬롯 브리핑, og:image 긁기가 비싸서 5분 엣지·15분 유예 */
  lampNews: { sMaxAge: 300, swr: 900 } satisfies PublicCacheOpts,
  /** 동영상 뉴스 메타 ~10분 poll */
  videoNews: { sMaxAge: 120, swr: 300 } satisfies PublicCacheOpts,
  officialVideos: { sMaxAge: 600, swr: 1200 } satisfies PublicCacheOpts,
  thinkTankVideos: { sMaxAge: 1800, swr: 3600 } satisfies PublicCacheOpts,
  /** CSIS 새 분석 글 탐지 — 구글 뉴스 RSS 한 곳, 서버 메모리도 15분 */
  csisNewAnalysis: { sMaxAge: 900, swr: 1800 } satisfies PublicCacheOpts,
  /** 북한 미사일 보도 후보 — 상류 RSS는 5분 데이터 캐시 */
  missileReports: { sMaxAge: 120, swr: 300 } satisfies PublicCacheOpts,
  /** 텔레그램 수집 상태(수집 방식·속보 수) — 거의 안 바뀐다 */
  telegramStatus: { sMaxAge: 60, swr: 120 } satisfies PublicCacheOpts,
  /** Telegram ~30s */
  telegram: { sMaxAge: 12, swr: 30 } satisfies PublicCacheOpts,
  /** Tzeva ~15s */
  tzeva: { sMaxAge: 8, swr: 15 } satisfies PublicCacheOpts,
  /**
   * LiveUA ~15s — 응답은 모두 같은 피드다. 엣지에 10초 두어 방문자 수만큼 D1 하이드레이트와
   * 서버 함수가 돌지 않게 한다(폴링보다 짧게 잡아 속보 지연은 10초 안쪽).
   */
  liveuamap: { sMaxAge: 10, swr: 20 } satisfies PublicCacheOpts,
  /**
   * 판정 적중 기록표 — 누구에게나 같은 표다. 읽을 때 채우는 채점 칸이 있어
   * (Polymarket 시계열 조회) 요청마다 함수가 도는 자리를 엣지 60초로 묶는다.
   */
  trackRecord: { sMaxAge: 60, swr: 120 } satisfies PublicCacheOpts,
  /** NewFeeds ~5min */
  newfeeds: { sMaxAge: 120, swr: 300 } satisfies PublicCacheOpts,
  /** Yahoo 증시 티커 ~15min poll */
  stock: { sMaxAge: 300, swr: 600 } satisfies PublicCacheOpts,
  /** SEC EDGAR 공식 재무 요약 — 공시는 하루 단위로만 바뀐다, CDN 6시간·12시간 */
  secFinancials: { sMaxAge: 6 * 3600, swr: 12 * 3600 } satisfies PublicCacheOpts,
  /** SEC EDGAR Form 4 내부자 거래 요약 — 공시는 하루 단위로만 바뀐다, CDN 6시간·12시간 */
  secForm4: { sMaxAge: 6 * 3600, swr: 12 * 3600 } satisfies PublicCacheOpts,
  /** 기업 뉴스 RSS — 30분 서버 캐시와 맞춰 CDN 15분·30분 */
  companyNews: { sMaxAge: 15 * 60, swr: 30 * 60 } satisfies PublicCacheOpts,
  /** 주요국 금리 · FRED 일간/월간 */
  sovereignRates: { sMaxAge: 900, swr: 1800 } satisfies PublicCacheOpts,
  /** SOTW / world-stats */
  worldStats: { sMaxAge: 600, swr: 1800 } satisfies PublicCacheOpts,
  /** 정적 레이어 JSON 파생 */
  staticLayer: { sMaxAge: 300, swr: 900 } satisfies PublicCacheOpts,
  /** briefing */
  briefing: { sMaxAge: 60, swr: 180 } satisfies PublicCacheOpts,
  /** 공개 선행 적중 기록 — 5분 크론이 쓰는 표를 60초 기억·CDN 캐시 */
  leadTimeRecord: { sMaxAge: 60, swr: 120 } satisfies PublicCacheOpts,
  /** 사건 배지 판정 적중률 — 뉴스 빌드가 쓰는 표를 60초 기억·CDN 캐시 */
  verdictAccuracy: { sMaxAge: 60, swr: 120 } satisfies PublicCacheOpts,
  /** 평시 기준선(10° 격자·시간별) — 크론이 1시간에 한 번 바꾸는 표를 60초 기억·CDN 캐시 */
  baselineHourly: { sMaxAge: 60, swr: 120 } satisfies PublicCacheOpts,
  /** 진행형 분쟁 — 일일 갱신, CDN 짧게 */
  livingConflict: { sMaxAge: 120, swr: 600 } satisfies PublicCacheOpts,
  carriers: { sMaxAge: 120, swr: 300 } satisfies PublicCacheOpts,
  /** 5대양 군사 해양활동 — 항행경보 스냅샷(하루 2회 교체) + 항모 스냅샷, 5분 */
  navalActivity: { sMaxAge: 300, swr: 600 } satisfies PublicCacheOpts,
  /** CelesTrak TLE — 하루 단위 갱신, CDN 6–12h */
  satellites: { sMaxAge: 6 * 3600, swr: 12 * 3600 } satisfies PublicCacheOpts,
  /** OSM Overpass pipelines — 줌인 보강, 1h */
  pipelinesOsm: { sMaxAge: 3600, swr: 7200 } satisfies PublicCacheOpts,
  /** OSM Overpass 전력선·변전소·배관 — 줌 11+ 온디맨드, 1h */
  infraOsm: { sMaxAge: 3600, swr: 7200 } satisfies PublicCacheOpts,
  /** IMF PortWatch 초크 통과량 — 주간(화) 갱신, CDN 6–12h (초·분 폴링 금지) */
  portwatch: { sMaxAge: 6 * 3600, swr: 12 * 3600 } satisfies PublicCacheOpts,
  /** GPSJam 일별 CSV — 하루 1회 갱신, CDN 6–12h */
  gpsjam: { sMaxAge: 6 * 3600, swr: 12 * 3600 } satisfies PublicCacheOpts,
  /** GPSJam CSV + adsb.lol 실시간 NIC·NACp 표본(서버 30분 캐시) — CDN 15분 */
  gpsjamRealtime: { sMaxAge: 15 * 60, swr: 30 * 60 } satisfies PublicCacheOpts,
  /** NOAA SWPC — scales/Kp, CDN 10–20min */
  swpc: { sMaxAge: 600, swr: 1200 } satisfies PublicCacheOpts,
  /** Safecast near nuclear — 1–2h */
  safecast: { sMaxAge: 3600, swr: 7200 } satisfies PublicCacheOpts,
  tunnels: { sMaxAge: 300, swr: 900 } satisfies PublicCacheOpts,
  /** CSIS Beyond Parallel · NTI 레퍼런스 감시 — cron 6h 폴링, CDN 30–60min */
  referenceMonitor: { sMaxAge: 1800, swr: 3600 } satisfies PublicCacheOpts,
  /** DeepState 점령 좌표 — 3일 스냅샷, LIVEUAMAP 전 임시 */
  deepstateOccupied: { sMaxAge: 3 * 24 * 3600, swr: 24 * 3600 } satisfies PublicCacheOpts,
} as const;
