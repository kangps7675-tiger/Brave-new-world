import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsTheater } from "@/lib/news/types";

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

export type AxisStatus = "ok" | "thin" | "none";

export type OfficialAxis = {
  status: AxisStatus;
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

export type PressAxis = {
  status: AxisStatus;
  windowHours: number;
  total: number;
  diplomacy: number;
  escalation: number;
  lead: "diplomacy" | "escalation" | "both" | "none";
  samples: Array<{ title: string; titleKo: string | null; source: string; url: string; at: string }>;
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

export type EvidenceContext = {
  news: EvidenceNewsItem[];
  docs: EvidenceDocItem[];
  signals: EvidenceSignalDay[];
  firmsByTheater: Record<string, number>;
  newsFailed: boolean;
  docsFailed: boolean;
  signalsFailed: boolean;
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
