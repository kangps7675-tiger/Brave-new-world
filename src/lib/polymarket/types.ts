import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsTheater } from "@/lib/news/types";
import type {
  ResolvedOutcome,
  ShownStatus,
  TrackTally,
  TriggerFacts,
  VerdictKind,
} from "@/lib/polymarket/trackRecord";

/** 마켓을 묶는 갈래. 화면의 칩과 같다. */
export type PolymarketTopic = "maritime" | "conflict" | "leadership" | "other";

/** 그래프 기간. Polymarket data-api의 interval 값과 같다. */
export type PolymarketInterval = "1d" | "1w" | "1m";

/** 지구본에서 이 마켓을 볼 좌표. 질문에 나온 지명에서 고른다. */
export type PolymarketFocus = {
  lat: number;
  lng: number;
  labelKo: string;
  labelEn: string;
};

/** 목록 한 줄. 확률은 0~1의 Yes 가격이다. */
export type PolymarketMarket = {
  id: string;
  eventId: string;
  eventSlug: string;
  eventTitle: string;
  question: string;
  /** 사건에 붙은 태그 이름 (핵심어를 다시 뽑을 때 쓴다) */
  tags: string;
  topic: PolymarketTopic;
  /** 0~1. Yes 쪽 마지막 가격 */
  probability: number;
  /** 24시간 변동(0~1 비율). 거래가 없어 값이 없으면 null */
  change24h: number | null;
  /** 1주 변동(0~1 비율). 못 받았으면 없다 */
  change1w?: number | null;
  volume24h: number | null;
  liquidity: number | null;
  /** 마켓 마감(ISO 8601) */
  endDate: string | null;
  /** 마감까지 남은 날. 이미 지났으면 0 */
  daysToClose: number | null;
  /** 시계열을 받을 때 쓰는 Yes 토큰 */
  tokenId: string;
  /** No 쪽 토큰 — 포지션 보유자 코멘트에서 어느 쪽에 걸었는지 가릴 때 쓴다 */
  noTokenId: string | null;
  /** 온체인 컨디션 id — 큰손 체결(data-api)을 조회할 때 쓴다. 없으면 null */
  conditionId: string | null;
  url: string;
  focus: PolymarketFocus | null;
  theater: NewsTheater | null;
  /** 질문·사건 제목·태그에서 잡은 핵심어 id */
  keywordIds: string[];
  /** 화면에 보여 줄 주체 이름 (이란, 호르무즈 …) */
  subjects: { ko: string[]; en: string[] };
  /** 최근 뉴스·공식문서에서 이 질문에 닿는 건수. 자료를 못 받았으면 null */
  evidence: { news: number; official: number; total: number } | null;
  /** 판정 조건 원문 (Polymarket description). 길면 잘라서 준다 */
  resolution: string | null;
  /**
   * 목록 한 줄의 미니 그래프 기준선 — Polymarket이 알려 준 1시간·1일·1주 변동에서
   * 되짚은 확률 점(오래된 것 → 지금). 화면이 실시간 값을 이 뒤에 이어 붙인다.
   * 변동 값을 하나도 못 받으면 지금 확률 한 점만 온다.
   */
  spark?: number[];
};

export type PolymarketListPayload = {
  ok: boolean;
  fetchedAt: string;
  source: "gamma" | "cache" | "stale" | "error";
  markets: PolymarketMarket[];
  counts: {
    events: number;
    liveMarkets: number;
    shown: number;
    byTopic: Record<PolymarketTopic, number>;
  };
  notes: string[];
  error?: string;
};

export type PolymarketHistoryPoint = { t: number; p: number };

export type PolymarketInflection = {
  /** 변곡점 시각 (유닉스 초) */
  t: number;
  /** 급변 시작 가격 */
  from: number;
  /** 급변 끝 가격 */
  to: number;
  /** to - from */
  delta: number;
  direction: "up" | "down";
};

export type PolymarketPinItem = {
  kind: "news" | "official";
  title: string;
  titleKo: string | null;
  source: string;
  url: string;
  /** ISO 8601 */
  at: string;
  /** 함께 맞은 핵심어 id */
  matched: string[];
  /** minute = 기사 발행 시각까지, date = 날짜까지만 확인됨 */
  timePrecision: "minute" | "date";
};

export type PolymarketPin = PolymarketInflection & { items: PolymarketPinItem[] };

export type PolymarketHistoryPayload = {
  ok: boolean;
  interval: PolymarketInterval;
  tokenId: string;
  points: PolymarketHistoryPoint[];
  inflections: PolymarketInflection[];
  pins: PolymarketPin[];
  /** 변곡점에 근거를 붙일 때 쓴 시간 창(시간 단위) */
  windowHours: number;
  source: "data-api" | "cache" | "stale" | "error";
  fetchedAt: string;
  notes: string[];
  error?: string;
};

/**
 * 시장 vs 현장 괴리 — 숫자만 나란히 두고, 어긋날 때만 표시한다.
 * 근거가 모자라면 none이 아니라 unknown으로 남긴다(추정으로 판정하지 않는다).
 */
export type PolymarketGapKind = "opposite" | "market-only" | "field-only" | "none" | "unknown";

export type PolymarketGap = {
  kind: PolymarketGapKind;
  /** 화면에 배지를 달지 */
  detected: boolean;
  /** 짧은 제목 — 「괴리 포착」 */
  headline: string;
  /** 한 줄 요약. 수치와 방향만 적고 매매 판단은 쓰지 않는다 */
  summary: string;
  /** 판정에 실제로 쓴 숫자·상태 (화면 접힘/검증용) */
  basis: string[];
};

/** 큰손 체결 한 건 — data-api `/v2/trades` 원본 값 그대로. 금액(usd)=주식 수(size)×체결가(price) */
export type PolymarketWhaleTrade = {
  /** 체결 시각 ISO 8601 (원본 timestamp는 초 단위 유닉스) */
  at: string;
  side: "buy" | "sell";
  /** 체결한 토큰의 결과 라벨 — 보통 Yes / No */
  outcome: string;
  /** 주식 수 (USD 아님) */
  shares: number;
  /** 주당 체결가 (USDC, 0~1) */
  price: number;
  /** 체결 금액 = shares × price (USDC) */
  usd: number;
  /** 지갑 주소 — 앞 6·뒤 4자만 화면에 쓴다 */
  wallet: string;
  /** 프로필 이름·별칭. 없으면 null */
  alias: string | null;
  /** 이 지갑의 최근 활동이 극히 적거나 이 마켓에 몰려 있는지. 확인 못 했으면 null */
  walletFlag: "new" | "concentrated" | null;
  /** 신규 큰손 — 최근 3년 거래가 5건 이하이고 더 없음. 확인 못 했으면 undefined(추측하지 않는다) */
  freshWallet?: boolean;
  /** 이 체결 전 최근 3년 거래 건수 — 창을 끝까지 본 경우에만 채운다 */
  walletPriorTrades?: number;
  /** 원본 체결 해시 — 신규 지갑 판정에서 현재 체결 한 건을 빼는 데만 쓴다 */
  txHash?: string;
};

export type PolymarketWhalesPayload = {
  ok: boolean;
  conditionId: string;
  /** 실제로 건 필터 금액(USDC) */
  minUsd: number;
  trades: PolymarketWhaleTrade[];
  /** 화면에 올린 체결의 합계 */
  totalUsd: number;
  yesUsd: number;
  noUsd: number;
  fetchedAt: string;
  source: "data-api" | "cache" | "error";
  notes: string[];
  error?: string;
};

export type AxisStatus = "ok" | "thin" | "none";

/**
 * 근거를 어떤 기준으로 맞췄는지.
 * strict = 질문의 주체와 행위어가 둘 다 걸림, fallback = 행위어가 없어 같은 무대·주체까지 넓혀 셈.
 * 화면은 fallback을 「넓혀 셈」으로 적는다 — 정확히 맞은 건수와 섞지 않는다.
 */
export type AxisMatch = "strict" | "fallback" | "none";

export type OfficialAxis = {
  status: AxisStatus;
  /** 매칭 기준 (없으면 strict로 본다) */
  match?: AxisMatch;
  closeDate: string | null;
  daysToClose: number | null;
  docCount: number;
  docWindowDays: number;
  docs: Array<{ title: string; titleKo: string | null; url: string; publishedAt: string; issuerId: string }>;
  upcoming: Array<{ labelKo: string; labelEn: string; start: string; daysAway: number; sourceUrl: string }>;
};

export type PhysicalAxis = {
  status: AxisStatus;
  theater: NewsTheater | null;
  windowDays: number;
  days: number;
  mentions: number | null;
  mentionsLast3d: number | null;
  mentionsPrevDays: number | null;
  changePct: number | null;
  fireCount: number | null;
  telegramCount: number | null;
  firmsFires: number | null;
  trend: "rising" | "easing" | "flat" | "none";
};

export type PressAxisItem = {
  title: string;
  titleKo: string | null;
  source: string;
  url: string;
  /** ISO 8601 */
  at: string;
};

export type PressAxis = {
  status: AxisStatus;
  /** 매칭 기준 (없으면 strict로 본다) */
  match?: AxisMatch;
  windowHours: number;
  total: number;
  diplomacy: number;
  escalation: number;
  lead: "diplomacy" | "escalation" | "both" | "none";
  /** 목록·보고서의 짧은 칸이 쓰는 두 건 */
  samples: Array<{ title: string; titleKo: string | null; source: string; url: string; at: string }>;
  /**
   * 실제로 걸린 보도 — 보고서 창이 제목을 그대로 읽고 원문으로 나갈 수 있게 여러 건을 싣는다.
   * `samples`의 두 건을 넘어선 목록이라, 예전에 캐시된 응답에는 없을 수 있다(없으면 samples를 쓴다).
   */
  items?: PressAxisItem[];
};

export type PolymarketEvidencePayload = {
  ok: boolean;
  marketId: string;
  lang: LabelLanguage;
  official: OfficialAxis;
  physical: PhysicalAxis;
  press: PressAxis;
  /** 규칙 엔진이 만든 1~2문장 결론. 근거가 없으면 그렇다고 쓴다 */
  conclusion: string | null;
  /** 시장과 현장 지표가 어긋나는지 — 근거가 모자라면 unknown */
  gap: PolymarketGap;
  /** 이 마켓에 맞는 고래 알람 채널 글 (최근 48시간) */
  whalePosts: EvidenceWhalePost[];
  /** full = 세 축 모두 값 있음, partial = 일부만, none = 전부 없음 */
  dataState: "full" | "partial" | "none";
  fetchedAt: string;
  notes: string[];
};

/** 마켓 판정에 쓰는 자료 묶음. D1에서 한 번 읽고 캐시한다. */
export type EvidenceNewsItem = {
  title: string;
  titleKo: string | null;
  summary: string;
  source: string;
  url: string;
  /** ISO 8601 */
  at: string;
  theater: NewsTheater | null;
};

export type EvidenceDocItem = {
  title: string;
  titleKo: string | null;
  summary: string;
  /** 맞춤 확인용 한국어 요약. 화면에는 싣지 않는다 */
  summaryKo: string;
  url: string;
  /** YYYY-MM-DD (발행일까지만 확인됨) */
  publishedAt: string;
  issuerId: string;
};

export type EvidenceSignalDay = {
  date: string;
  theater: string;
  mentions: number;
  fireCount: number;
  telegramCount: number;
};

/** Polymarket 큰손 알람 텔레그램 글 — 공개 채널(t.me/s/)에서 수집한 것 */
export type EvidenceWhalePost = {
  channel: string;
  text: string;
  /** ISO 8601 */
  at: string;
  url: string | null;
};

export type EvidenceContext = {
  news: EvidenceNewsItem[];
  docs: EvidenceDocItem[];
  signals: EvidenceSignalDay[];
  firmsByTheater: Record<string, number>;
  /** 고래 알람 채널 글 — 실패하면 빈 배열 + failed 플래그 */
  whalePosts: EvidenceWhalePost[];
  newsFailed: boolean;
  docsFailed: boolean;
  signalsFailed: boolean;
  whalePostsFailed: boolean;
  newsAsOf: string | null;
  docsAsOf: string | null;
};

export type PolymarketHolderPosition = {
  /** 이 질문의 Yes/No 중 어느 쪽을 들고 있는지. 다른 마켓 포지션뿐이면 other */
  side: "yes" | "no" | "other";
  shares: number;
  /** 이 마켓 가격으로 환산한 대략의 달러. 가격을 모르면 null */
  usd: number | null;
};

export type PolymarketHolderNote = {
  id: string;
  body: string;
  author: string;
  /** ISO 8601 */
  at: string;
  reactions: number;
  position: PolymarketHolderPosition | null;
  /** 코멘트가 달린 사건 페이지 */
  url: string;
};

export type PolymarketHoldersPayload = {
  ok: boolean;
  eventId: string;
  /** 포지션을 들고 쓴 코멘트만, 이 질문 쪽 비중이 큰 순서 */
  notes: PolymarketHolderNote[];
  /** 이 질문의 Yes/No 포지션을 들고 코멘트한 사람 수 */
  holderCount: number;
  /** 이 질문에서 확인된 보유 주식 수 합 */
  totalShares: number;
  fetchedAt: string;
  source: "gamma" | "cache" | "stale" | "error";
  messages: string[];
  error?: string;
};

/** 고래 지갑 인스펙터 — 이 지갑이 지금 들고 있는 포지션 한 칸 (data-api `/v2/positions`) */
export type PolymarketWalletPosition = {
  /** 마켓 질문 */
  market: string;
  /** 들고 있는 쪽 (Yes / No / 그 밖의 결과 라벨) */
  outcome: string;
  /** 주식 수 */
  shares: number;
  /** 지금 가격 (0~1). 모르면 null */
  price: number | null;
  /** 지금 평가액 (달러). 모르면 null */
  valueUsd: number | null;
  /** 평균 진입가 (0~1). 모르면 null */
  avgPrice: number | null;
  /** 미실현 손익 (달러). 모르면 null */
  unrealizedPnl: number | null;
  conditionId: string | null;
  /** Polymarket 마켓 페이지 */
  url: string | null;
  /** OPEN / REDEEMABLE / CLOSED … */
  status: string;
  /** 이번 마켓의 보고서 창을 열 때 쓰는 키 (조건 id와 마켓 제목) */
  eventTitle: string | null;
};

/** 고래 지갑 인스펙터 — 최근 활동 한 건 (data-api `/v2/activity`) */
export type PolymarketWalletActivity = {
  at: string;
  /** TRADE / SPLIT / MERGE / REDEEM / YIELD … */
  kind: string;
  side: "buy" | "sell" | null;
  outcome: string | null;
  shares: number | null;
  usd: number | null;
  price: number | null;
  market: string;
  conditionId: string | null;
  url: string | null;
};

export type PolymarketWalletPayload = {
  ok: boolean;
  address: string;
  /** 프로필 이름·별칭. 없으면 null */
  alias: string | null;
  positions: PolymarketWalletPosition[];
  activity: PolymarketWalletActivity[];
  totals: {
    /** 열린 포지션 평가액 합 (달러) */
    openValueUsd: number;
    /** 평가액을 아는 포지션 수 */
    valuedPositions: number;
    /** 가장 큰 포지션 비중 0~1 — 한 마켓에 몰렸는지 본다 */
    topShare: number | null;
  };
  fetchedAt: string;
  source: "data-api" | "cache" | "error";
  notes: string[];
  error?: string;
};

/** 전체 고래 테이프 한 줄 — 마켓 이름과 주소를 붙인 큰손 체결 */
export type PolymarketWhaleTapeRow = PolymarketWhaleTrade & {
  conditionId: string;
  /** 목록에서 같은 마켓을 찾을 때 쓰는 id */
  marketId: string | null;
  question: string;
  /** 마켓 페이지 */
  url: string;
};

export type PolymarketWhaleTapePayload = {
  ok: boolean;
  minUsd: number;
  rows: PolymarketWhaleTapeRow[];
  /** 테이프를 만들 때 훑은 마켓 수 */
  scanned: number;
  /** 응답을 받지 못한 마켓 수 */
  failed: number;
  fetchedAt: string;
  source: "data-api" | "cache" | "error";
  notes: string[];
  error?: string;
};

/** 적중 기록표 — 체크포인트 한 칸. 값이 없으면 status가 waiting/unknown이고 숫자는 null이다 */
export type PolymarketTrackCheckpoint = {
  horizonHours: number;
  /** 채점 기준 시각 (유닉스 초) */
  checkpointAt: number;
  status: ShownStatus;
  /** 그 시각의 확률. 못 읽었으면 null */
  pAt: number | null;
  /** 실제로 읽은 점의 시각 (유닉스 초) */
  priceAt: number | null;
  /** (pAt - pFrom) * 100 — %p */
  deltaPp: number | null;
  /** 움직임이 얼마나 남았나. 1이면 그대로, 0이면 완전히 되돌림 */
  retention: number | null;
  resolvedOutcome: ResolvedOutcome | null;
  source: "data-api" | "gamma" | "none";
  note: string | null;
  evaluatedAt: string | null;
};

/** 적중 기록표 한 줄 — 알림 한 번 */
export type PolymarketTrackRecordRow = {
  id: string;
  marketId: string;
  question: string;
  url: string | null;
  direction: "spike" | "drop";
  pFrom: number;
  pTo: number;
  deltaPp: number;
  /** 알림이 난 시각 (유닉스 초) */
  spikeAt: number;
  verdictKind: VerdictKind;
  facts: TriggerFacts;
  algoVersion: string;
  checkpoints: PolymarketTrackCheckpoint[];
};

/** 한 시점(24시간·7일)의 셈 — 분모(decided)를 숨기지 않는다 */
export type PolymarketTrackHorizonSummary = {
  horizonHours: number;
  overall: TrackTally;
  byKind: Record<VerdictKind, TrackTally>;
};

export type PolymarketTrackRecordPayload = {
  ok: boolean;
  fetchedAt: string;
  algoVersion: string;
  rows: PolymarketTrackRecordRow[];
  summary: PolymarketTrackHorizonSummary[];
  /** D1이 붙지 않은 환경 — 「기록 없음」과 구분한다 */
  dbUnavailable?: boolean;
  note?: string;
  error?: string;
};
