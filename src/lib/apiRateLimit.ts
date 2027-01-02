/**
 * 인메모리 IP rate limit — Workers/Node 단일 인스턴스 기준.
 * 엣지 다중 인스턴스에서는 대략적 보호(쿼터 고갈 완화)용.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export type RateLimitConfig = {
  /** 버킷 네임스페이스 (라우트별) */
  key: string;
  limit: number;
  windowMs: number;
};

/** 쿼터 민감 공개 API 기본값 */
export const RATE_PRESETS = {
  freight: { key: "freight", limit: 30, windowMs: 60_000 },
  radar: { key: "radar", limit: 20, windowMs: 60_000 },
  internetOutages: { key: "internet-outages", limit: 20, windowMs: 60_000 },
  /** 전력 도매가 — 서버 캐시(2분)가 1차 방어, 이 한도는 남용 방지용 */
  powerGrid: { key: "power-grid", limit: 30, windowMs: 60_000 },
  /** RIPEstat BGP — 서버 캐시(5분)가 1차 방어, 상류 동시 8요청 제한을 넘지 않게 */
  bgpRouting: { key: "bgp-routing", limit: 20, windowMs: 60_000 },
  notam: { key: "notam", limit: 20, windowMs: 60_000 },
  /** 사건 파일 천층 진동 — 서버 캐시(10분)가 1차 방어, 이 한도는 남용 방지용 */
  /** 인물 조직도 동향 보고서 — 서버 캐시(30분)가 1차 방어 */
  leadershipReports: { key: "leadership-reports", limit: 20, windowMs: 60_000 },
  leadershipLatest: { key: "leadership-latest", limit: 40, windowMs: 60_000 },
  usgsQuakes: { key: "usgs-quakes", limit: 20, windowMs: 60_000 },
  /** 사건 파일 물리적 교차 근거 — 서버 기억(2분)이 1차 방어, 이 한도는 남용 방지용 */
  physicalCorroboration: { key: "physical-corroboration", limit: 30, windowMs: 60_000 },
  /** 속보 배지 물리 근거 — 서버 기억(10분)이 1차 방어. 화면 하나가 몇 분마다 한두 번 묶어 보낸다 */
  flashPhysical: { key: "flash-physical", limit: 20, windowMs: 60_000 },
  stock: { key: "stock", limit: 40, windowMs: 60_000 },
  /** 종목 차트 이력(기간 10단) — 기간·심볼별 3~60분 서버 캐시가 1차 방어, 이 한도는 Yahoo 남용 방지용 */
  stockHistory: { key: "stock-history", limit: 60, windowMs: 60_000 },
  /** SEC EDGAR 공식 재무 요약 — 6시간 서버·CDN 캐시가 1차 방어, 이 한도는 SEC 요청 남용 방지용 */
  secFinancials: { key: "sec-financials", limit: 30, windowMs: 60_000 },
  /** SEC EDGAR Form 4 내부자 거래 요약 — 6시간 서버·CDN 캐시가 1차 방어, 이 한도는 SEC 요청 남용 방지용 */
  secForm4: { key: "sec-form4", limit: 30, windowMs: 60_000 },
  /** 기업 뉴스(Google News·Bing News RSS) — 30분 서버 캐시가 1차 방어. 한도는 바깥 요청 남용 방지용 */
  companyNews: { key: "company-news", limit: 30, windowMs: 60_000 },
  /** 심층 보고서 연구기관 RSS 근거 — 서버 캐시(30분)가 1차 방어 */
  deepReportSources: { key: "deep-report-sources", limit: 20, windowMs: 60_000 },
  /** 사건 파일 아래 「더 읽을거리」 — 서버 캐시(30분)가 1차 방어, 계산은 메모리 안 */
  dossierReading: { key: "dossier-reading", limit: 30, windowMs: 60_000 },
  /** 보고서 명시 좌표 핀 — 서버 기억(10분)·CDN 캐시가 1차 방어, 이 한도는 남용 방지용 */
  reportExplicitCoords: { key: "report-explicit-coords", limit: 30, windowMs: 60_000 },
  /** 초단위 선물 SPIKE 폴링 (~1req/s) */
  stockFuturesLive: { key: "stock-futures-live", limit: 120, windowMs: 60_000 },
  stockReaction: { key: "stock-reaction", limit: 30, windowMs: 60_000 },
  newsReaction: { key: "news-reaction", limit: 60, windowMs: 60_000 },
  sovereignRates: { key: "sovereign-rates", limit: 30, windowMs: 60_000 },
  reefwatch: { key: "reefwatch", limit: 20, windowMs: 60_000 },
  crossStrait: { key: "cross-strait", limit: 20, windowMs: 60_000 },
  shipMovements: { key: "ship-movements", limit: 60, windowMs: 60_000 },
  /** 5대양 군사 해양활동 — CDN 캐시(5분)가 1차 방어, 이 한도는 남용 방지용 */
  navalActivity: { key: "naval-activity", limit: 40, windowMs: 60_000 },
  /** 국방부 계약(war.gov + USAspending + SAM.gov 상태) — 서버 캐시(10분)가 1차 방어, 이 한도는 남용 방지용 */
  dodContracts: { key: "dod-contracts", limit: 30, windowMs: 60_000 },
  worldStats: { key: "world-stats", limit: 60, windowMs: 60_000 },
  /** 사건 파일 쟁점 분해 — 서버 캐시(6시간)가 1차 방어, 이 한도는 남용 방지용 */
  dossierClaims: { key: "dossier-claims", limit: 30, windowMs: 60_000 },
  /** 공식 문서 브리핑 — 서버 캐시(12시간)가 1차 방어, 이 한도는 남용 방지용 */
  officialDocBrief: { key: "official-doc-brief", limit: 30, windowMs: 60_000 },
  /** A4 원문 전문 추출 — 서버 캐시(30분)가 1차 방어, 이 한도는 상류 페이지 남용 방지용 */
  officialDocFulltext: { key: "official-doc-fulltext", limit: 30, windowMs: 60_000 },
  /** 웹 심층 보고서 줄글 — 서버 캐시(30분)가 1차 방어, 이 한도는 남용 방지용 */
  deepReportBrief: { key: "deep-report-brief", limit: 12, windowMs: 60_000 },
  /** 장기 사안 짧은 요약 — D1 저장(6시간)이 1차 방어, 이 한도는 남용 방지용 */
  issueSummary: { key: "issue-summary", limit: 20, windowMs: 60_000 },
  /** 동맹국 핵 임계 감시 — 정적 검증 데이터, CDN 캐시(5분)가 1차 방어 */
  alliedNuclear: { key: "allied-nuclear", limit: 60, windowMs: 60_000 },
  /** OSM 인프라(줌 11+ 송전선·변전소·배관) — 1시간 서버·CDN 캐시가 1차 방어, Overpass 남용 방지용 */
  infraOsm: { key: "infra-osm", limit: 20, windowMs: 60_000 },
  /** 적중 기록표 읽기 — 패널을 열 때마다 부르고, 때가 지난 칸을 채우는 쓰기가 같이 돈다 */
  polymarketTrackRecordRead: { key: "pm-track-record-read", limit: 30, windowMs: 60_000 },
  /** 적중 기록표 쓰기 — 급변 알림이 울릴 때만 불린다(마켓당 3분 쉼이 이미 있다) */
  /** 화면 번역 프록시 — 요청 하나가 최대 40건이라 한 IP가 분당 이만큼이면 사람이 읽는 속도를 넘는다 */
  translateText: { key: "translate-text", limit: 30, windowMs: 60_000 },
  /** 교차 조건 경보 서버 구독 — 규칙 저장·목록·해지. 남용·D1 증식 방지용 */
  conditionalAlerts: { key: "conditional-alerts", limit: 30, windowMs: 60_000 },
  polymarketTrackRecordWrite: { key: "pm-track-record-write", limit: 20, windowMs: 60_000 },
  /** 1차 출처 생존 상태 — 5분 서버 캐시가 1차 방어, 이 한도는 남용 방지용 */
  pipelineHealth: { key: "pipeline-health", limit: 30, windowMs: 60_000 },
  /** Global Fishing Watch 다크 선단 이벤트 — 10분 서버 캐시가 1차 방어, GFW 하루 한도(50,000) 보호용 */
  darkFleet: { key: "dark-fleet", limit: 30, windowMs: 60_000 },
  /** 선행 적중 기록(공개 Track Record) — 60초 서버·CDN 캐시가 1차 방어, 이 한도는 남용 방지용 */
  leadTimeRecord: { key: "lead-time-record", limit: 30, windowMs: 60_000 },
  /** 사건 배지 판정 적중률(공개) — 60초 서버·CDN 캐시가 1차 방어, 이 한도는 남용 방지용 */
  verdictAccuracy: { key: "verdict-accuracy", limit: 30, windowMs: 60_000 },
  /** 평시 기준선(10° 격자·시간별) 읽기 — 60초 CDN 캐시가 1차 방어, 이 한도는 남용 방지용 */
  baselineHourly: { key: "baseline-hourly", limit: 60, windowMs: 60_000 },
  /** 재무부 TGA·연준 ON RRP·SOFR — 30분 서버 캐시가 1차 방어, 이 한도는 남용 방지용 */
  dollarLiquidity: { key: "dollar-liquidity", limit: 30, windowMs: 60_000 },
  /** CFTC COT — 6시간 서버 캐시가 1차 방어, 이 한도는 남용 방지용 */
  cftcCot: { key: "cftc-cot", limit: 30, windowMs: 60_000 },
  easaCzib: { key: "easa-czib", limit: 30, windowMs: 60_000 },
  /** GIE AGSI+ 유럽 가스 저장고 — 30분 서버 캐시가 1차 방어, 이 한도는 남용 방지용 */
  euGasStorage: { key: "eu-gas-storage", limit: 30, windowMs: 60_000 },
  /** 미 국채 입찰 — 30분 서버 캐시가 1차 방어, 이 한도는 남용 방지용 */
  treasuryAuctions: { key: "treasury-auctions", limit: 30, windowMs: 60_000 },
  /** 기관 매크로 데스크(FRED·Yahoo·TGA·RRP) — 30분 서버 캐시가 1차 방어, 이 한도는 남용 방지용 */
  macroDesk: { key: "macro-desk", limit: 30, windowMs: 60_000 },
  /** 공습경보 AI 브리핑 — 서버 키 Claude·30분 캐시가 1차 방어, 이 한도는 남용 방지용 */
  airRaidBrief: { key: "air-raid-brief", limit: 20, windowMs: 60_000 },
  /** 레이어 질문 — 규칙 응답은 무료, LLM 은 별도 하루 상한이 있다. 이 한도는 요청 폭주 방어 */
  askLayers: { key: "ask-layers", limit: 30, windowMs: 60_000 },
  /** 패닉 지수 투표 — D1 쓰기, 남용 방지용 */
  bunkerSentiment: { key: "bunker-sentiment", limit: 30, windowMs: 60_000 },
  /** 이메일 구독 신청 — 확인 메일 발송 증폭 방지 */
  emailSubscribe: { key: "email-subscribe", limit: 10, windowMs: 60_000 },
  /** 웹 푸시 구독 등록 — D1 구독 테이블 증식 방지 */
  pushSubscribe: { key: "push-subscribe", limit: 20, windowMs: 60_000 },
  /** 네이티브 FCM 토큰 등록 — D1 토큰 테이블 증식 방지 */
  pushNative: { key: "push-native", limit: 20, windowMs: 60_000 },
  /** UI 이벤트 로거 — 화면 한 번에 여러 번 불린다, 넉넉히 */
  trackEvent: { key: "track", limit: 120, windowMs: 60_000 },
  /** 교차 조건 경보 원클릭 해지 — 메일 서버가 대신 부른다, 넉넉히 */
  conditionalAlertsUnsubscribe: { key: "conditional-alerts-unsubscribe", limit: 60, windowMs: 60_000 },
  /** 관리자 전용 라우트 — 시크릿 추측 폭주·비인가 조회 남용 차단 */
  adminSensitive: { key: "admin-sensitive", limit: 30, windowMs: 60_000 },
} as const satisfies Record<string, RateLimitConfig>;

function cleanIp(raw: string | null | undefined): string {
  const first = (raw ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
  return first ? first.slice(0, 64) : "";
}

/**
 * 레이트리밋 키로 쓸 클라이언트 IP.
 *
 * 프록시가 직접 덮어쓰는 헤더만 신뢰한다:
 *  - `cf-connecting-ip` (Cloudflare) → `x-vercel-forwarded-for` / `x-real-ip` (Vercel)
 *  - `x-forwarded-for` 는 클라이언트가 넣은 값이 섞일 수 있어 `TRUST_PROXY_HEADERS=true`
 *    이거나 로컬(비프로덕션)일 때만 본다.
 * 이전 구현은 `x-forwarded-for` 를 `x-real-ip` 보다 먼저봤고 프로덕션에서도 위조 값을 그대로
 * 받아 IP당 한도를 헤더 하나로 우회할 수 있었다.
 */
export function clientIpFromRequest(request: Request): string {
  const cf = cleanIp(request.headers.get("cf-connecting-ip"));
  if (cf) return cf;
  const vercel = cleanIp(request.headers.get("x-vercel-forwarded-for"));
  if (vercel) return vercel;
  const real = cleanIp(request.headers.get("x-real-ip"));
  if (real) return real;
  if (process.env.TRUST_PROXY_HEADERS === "true" || process.env.NODE_ENV !== "production") {
    const xff = cleanIp(request.headers.get("x-forwarded-for"));
    if (xff) return xff;
  }
  return "unknown";
}

/** 만료 버킷 정리 — IP를 바꿔가며 Map을 무한히 키우는 메모리 고갈 방지 */
function sweepExpiredBuckets(now: number): void {
  if (buckets.size < 512) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export type RateLimitOk = {
  ok: true;
  remaining: number;
  resetAt: number;
};

export type RateLimitDenied = {
  ok: false;
  remaining: 0;
  resetAt: number;
  retryAfterSec: number;
};

export function checkIpRateLimit(
  request: Request,
  config: RateLimitConfig,
): RateLimitOk | RateLimitDenied {
  const ip = clientIpFromRequest(request);
  const mapKey = `${config.key}:${ip}`;
  const now = Date.now();
  sweepExpiredBuckets(now);
  let bucket = buckets.get(mapKey);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 1, resetAt: now + config.windowMs };
    buckets.set(mapKey, bucket);
    return { ok: true, remaining: Math.max(0, config.limit - 1), resetAt: bucket.resetAt };
  }
  if (bucket.count >= config.limit) {
    return {
      ok: false,
      remaining: 0,
      resetAt: bucket.resetAt,
      retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  bucket.count += 1;
  return {
    ok: true,
    remaining: Math.max(0, config.limit - bucket.count),
    resetAt: bucket.resetAt,
  };
}

export function rateLimitJsonResponse(
  denied: RateLimitDenied,
  message = "Too many requests",
): Response {
  return Response.json(
    { error: "rate_limited", message },
    {
      status: 429,
      headers: {
        "Retry-After": String(denied.retryAfterSec),
        "Cache-Control": "no-store",
        "X-RateLimit-Remaining": "0",
      },
    },
  );
}

/** 한도 초과 시 429 Response, 통과 시 null */
export function enforceIpRateLimit(
  request: Request,
  config: RateLimitConfig,
): Response | null {
  const result = checkIpRateLimit(request, config);
  if (result.ok) return null;
  return rateLimitJsonResponse(result);
}

/** vitest 전용 */
export function __resetRateLimitBucketsForTests(): void {
  buckets.clear();
}

/** vitest 전용 — 버킷 수 확인 */
export function __rateLimitBucketCountForTests(): number {
  return buckets.size;
}
