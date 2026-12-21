import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatProbabilityPercent } from "@/lib/polymarket/format";

/**
 * 속보·급변 판정 적중 기록표 — 규칙과 글자.
 *
 * 급변 알림이 울린 순간의 판정(보도 확인 / 큰손 단독 / 원인 미확인)과 그때의 확률을 남기고,
 * 24시간·7일이 지난 뒤 그 시각의 확률을 다시 읽어 "그 움직임이 남았나/되돌렸나"를 채점한다.
 *
 * 이 파일에는 DB도 네트워크도 없다. 값과 시각을 넣으면 판정이 나오는 순수 함수만 둔다
 * (단위 테스트가 닿는다). 저장은 `trackRecordStore.ts`, 화면은 `PolymarketTrackRecord.tsx`.
 *
 * 지키는 선
 *  - 적중을 만들어 내지 않는다. 아직 때가 안 됐으면 "대기 중", 값을 못 읽었으면 "미확인"이다.
 *    둘을 0이나 적중으로 세면 기록표가 아니라 광고가 된다.
 *  - 판정 글자는 입력에서 다시 뽑는다. 화면이 보낸 글자를 그대로 믿지 않는다.
 *  - 규칙을 바꾸면 `ALGO_VERSION`을 올린다. 다른 규칙으로 매긴 발화를 섞어 적중률을 말하지 않는다.
 *  - 매매를 권하지 않는다. 확률이 어디로 갔는지만 적는다.
 */

/** 판정 규칙 판. 규칙(창·임계값·글자)을 바꾸면 반드시 올린다 */
export const ALGO_VERSION = "v1";
/** 저장하는 발화의 출처 — 지금은 급변 알림 하나 */
export const TRACK_RECORD_SOURCE = "polymarket-spike";

/** 채점 시점. 24시간과 7일 */
export const TRACK_HORIZONS = [24, 168] as const;
export type TrackHorizonHours = (typeof TRACK_HORIZONS)[number];

/** 한 번에 내려 주는 최대 발화 수 */
export const MAX_ROWS = 40;
/** 한 요청에서 새로 채점하는 (발화·시점) 쌍의 상한 — 응답이 느려지지 않게 */
export const MAX_EVALUATIONS_PER_REQUEST = 4;
/** 값을 못 읽은 자리를 다시 시도하기까지 */
export const EVAL_RETRY_COOLDOWN_MS = 5 * 60_000;
/** Polymarket 시계열 요청 제한 시간 */
export const PRICE_FETCH_TIMEOUT_MS = 6_000;

/** 체크포인트 시각보다 이만큼 전부터 값을 찾는다 */
export const PRICE_WINDOW_BEFORE_SEC = 3_600;
/** 체크포인트 시각을 조금 넘긴 점도 그 시각의 값으로 본다 (5분 봉이 밀리는 경우) */
export const PRICE_TOLERANCE_AFTER_SEC = 1_800;

/** 움직임의 절반 이상이 남아 있으면 "유지" */
export const HELD_RETENTION = 0.5;
/** 20% 미만이 남았으면 "되돌림" */
export const PARTIAL_RETENTION = 0.2;
/** 알림으로 인정하는 최소 움직임(%p) — 서버가 다시 확인한다 */
export const MIN_DELTA_PP = 0.1;

export type VerdictKind = "news" | "whale" | "unknown";
export type CheckpointStatus = "held" | "partial" | "reverted" | "resolved" | "unknown";
/** 화면에 내려가는 상태 — 저장 전에는 "대기 중"이 붙는다 */
export type ShownStatus = CheckpointStatus | "waiting";
export type ResolvedOutcome = "yes" | "no";

/**
 * 판정의 입력 — 알림 카드가 «왜 그렇게 적었나»를 그대로 옮긴 것.
 *
 * 글자(보도 확인/큰손 단독)만 저장하면 나중에 규칙이 바뀌었을 때 다시 채점할 수 없다.
 * 그래서 판정에 쓴 사실만 담고, 글자는 `verdictKindOf`가 이 입력에서 뽑는다.
 */
export type TriggerFacts = {
  /** 질문에 맞는 보도를 찾았는가 — 시각을 못 읽었어도 «있었다»는 사실은 남긴다 */
  hasNews: boolean;
  /** 질문에 맞는 가장 최근 보도 시각(ISO 8601). 시각을 못 읽었으면 null */
  newsAt: string | null;
  newsSource: string | null;
  /** 보도 0건을 실제로 확인했는가. 응답을 못 받았으면 null */
  pressEmpty: boolean | null;
  /** 30분 안 가장 큰 큰손 체결 금액(USD). 없으면 null */
  whaleUsd: number | null;
  whaleAt: string | null;
  whaleSide: "buy" | "sell" | null;
};

/**
 * 판정 글자 — 알림 카드가 적은 규칙과 같은 순서다.
 *   1) 질문에 맞는 보도가 있으면 news
 *   2) 보도 0건을 확인했고 30분 안 큰손 체결이 있으면 whale
 *   3) 나머지는 unknown (이유를 단정하지 않는다)
 */
export function verdictKindOf(facts: TriggerFacts | null | undefined): VerdictKind {
  if (!facts) return "unknown";
  if (facts.hasNews || facts.newsAt) return "news";
  if (facts.pressEmpty === true && facts.whaleUsd != null && facts.whaleUsd > 0) return "whale";
  return "unknown";
}

/** 저장하는 발화 — DB에 그대로 들어가는 값 */
export type VerdictSnapshot = {
  marketId: string;
  conditionId: string | null;
  tokenId: string;
  question: string;
  marketUrl: string | null;
  endDate: string | null;
  direction: "spike" | "drop";
  pFrom: number;
  pTo: number;
  /** (pTo - pFrom) * 100 */
  deltaPp: number;
  windowSec: number;
  /** 알림이 난 시각 (유닉스 초) */
  spikeAt: number;
  verdictKind: VerdictKind;
  facts: TriggerFacts;
  algoVersion: string;
};

/** 발화 id — 같은 마켓·같은 시각·같은 규칙이면 한 번만 쌓인다 */
export function buildRecordId(marketId: string, spikeAt: number, algoVersion: string = ALGO_VERSION): string {
  return `${marketId}:${spikeAt}:${algoVersion}`;
}

function clampProbability(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readProbability(value: unknown): number | null {
  if (!isFiniteNumber(value) || value < 0 || value > 1) return null;
  return clampProbability(value);
}

function readIso(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return Number.isFinite(Date.parse(trimmed)) ? trimmed : null;
}

function readText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  // 제어문자는 지운다 — 화면에 줄바꿈으로 들어와 표를 깨뜨리는 것을 막는다
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return cleaned ? cleaned.slice(0, max) : null;
}

export type ValidationOk = { ok: true; value: VerdictSnapshot };
export type ValidationFail = { ok: false; error: string };

/**
 * 알림 카드가 보낸 원문을 저장할 수 있는 값으로 다듬는다.
 *
 * 화면이 보낸 판정 글자는 읽지 않는다. 입력(사실)만 받고 글자는 `verdictKindOf`가 뽑는다.
 * 확률·시각이 말이 안 되면 버린다 — 이상한 값이 기록표에 남으면 통계가 거짓말이 된다.
 */
export function validateSnapshotInput(raw: unknown, now: number): ValidationOk | ValidationFail {
  if (!raw || typeof raw !== "object") return { ok: false, error: "json" };
  const body = raw as Record<string, unknown>;

  const marketId = typeof body.marketId === "string" ? body.marketId.trim() : "";
  if (!/^\d{1,24}$/.test(marketId)) return { ok: false, error: "market" };

  const tokenId = typeof body.tokenId === "string" ? body.tokenId.trim() : "";
  if (!/^\d{20,90}$/.test(tokenId)) return { ok: false, error: "token" };

  const rawCondition = typeof body.conditionId === "string" ? body.conditionId.trim() : "";
  const conditionId = rawCondition ? (/^0x[0-9a-fA-F]{64}$/.test(rawCondition) ? rawCondition.toLowerCase() : null) : null;
  if (rawCondition && !conditionId) return { ok: false, error: "condition" };

  const question = readText(body.question, 300);
  if (!question) return { ok: false, error: "question" };

  const pFrom = readProbability(body.from);
  const pTo = readProbability(body.to);
  if (pFrom == null || pTo == null) return { ok: false, error: "probability" };
  const deltaPp = Math.round((pTo - pFrom) * 1000) / 10;
  if (Math.abs(deltaPp) < MIN_DELTA_PP) return { ok: false, error: "delta" };

  const windowMs = isFiniteNumber(body.windowMs) ? body.windowMs : 0;
  if (windowMs < 0 || windowMs > 24 * 3_600_000) return { ok: false, error: "window" };

  // 알림이 난 시각: 지난 이틀 안이어야 하고, 미래로 5분을 넘지 않는다
  const spikeAtMs = isFiniteNumber(body.at) ? body.at : Number.NaN;
  if (!Number.isFinite(spikeAtMs)) return { ok: false, error: "time" };
  if (spikeAtMs > now + 5 * 60_000) return { ok: false, error: "time" };
  if (spikeAtMs < now - 2 * 86_400_000) return { ok: false, error: "time" };
  const spikeAt = Math.round(spikeAtMs / 1000);

  const rawFacts = body.facts;
  if (!rawFacts || typeof rawFacts !== "object") return { ok: false, error: "facts" };
  const factsIn = rawFacts as Record<string, unknown>;

  const newsAt = factsIn.newsAt == null ? null : readIso(factsIn.newsAt);
  if (factsIn.newsAt != null && !newsAt) return { ok: false, error: "facts" };
  const newsSource = readText(factsIn.newsSource, 80);
  const hasNews = typeof factsIn.hasNews === "boolean" ? factsIn.hasNews : newsAt != null;
  const pressEmpty = typeof factsIn.pressEmpty === "boolean" ? factsIn.pressEmpty : null;
  const whaleUsd = isFiniteNumber(factsIn.whaleUsd) && factsIn.whaleUsd > 0 ? Math.round(factsIn.whaleUsd) : null;
  const whaleAt = factsIn.whaleAt == null ? null : readIso(factsIn.whaleAt);
  if (factsIn.whaleAt != null && !whaleAt) return { ok: false, error: "facts" };
  const sideRaw = factsIn.whaleSide;
  const whaleSide = sideRaw === "buy" || sideRaw === "sell" ? sideRaw : null;

  const endDate = body.endDate == null ? null : readIso(body.endDate);
  if (body.endDate != null && !endDate) return { ok: false, error: "endDate" };

  const marketUrl = readText(body.url, 200);
  const facts: TriggerFacts = { hasNews, newsAt, newsSource, pressEmpty, whaleUsd, whaleAt, whaleSide };

  return {
    ok: true,
    value: {
      marketId,
      conditionId,
      tokenId,
      question,
      marketUrl: marketUrl && /^https?:\/\//.test(marketUrl) ? marketUrl : null,
      endDate,
      direction: deltaPp > 0 ? "spike" : "drop",
      pFrom,
      pTo,
      deltaPp,
      windowSec: Math.max(0, Math.round(windowMs / 1000)),
      spikeAt,
      verdictKind: verdictKindOf(facts),
      facts,
      algoVersion: ALGO_VERSION,
    },
  };
}

/** 체크포인트 시각 = 알림 시각 + 창(시간) */
export function checkpointAtOf(spikeAt: number, horizonHours: number): number {
  return spikeAt + horizonHours * 3_600;
}

/** 아직 때가 안 됐는가 — 되면 남은 시간(ms)을 같이 준다 */
export function checkpointTiming(
  spikeAt: number,
  horizonHours: number,
  now: number,
): { checkpointAt: number; elapsed: boolean; remainingMs: number } {
  const checkpointAt = checkpointAtOf(spikeAt, horizonHours);
  const remainingMs = Math.max(0, checkpointAt * 1000 - now);
  return { checkpointAt, elapsed: remainingMs === 0, remainingMs };
}

/**
 * 움직임이 얼마나 남았나 — (pAt - pFrom) / (pTo - pFrom).
 * 1이면 알림 때 폭이 그대로, 0이면 완전히 되돌림, 음수면 반대쪽으로 넘어감.
 */
export function retentionOf(pFrom: number, pTo: number, pAt: number | null): number | null {
  if (pAt == null || !Number.isFinite(pAt)) return null;
  const move = pTo - pFrom;
  if (!Number.isFinite(move) || Math.abs(move) < 1e-9) return null;
  return (pAt - pFrom) / move;
}

/**
 * 채점 — 남은 정도(또는 해석 결과)로 상태 하나를 고른다.
 * 값이 없으면 "미확인"이고, 0으로 채우지 않는다.
 */
export function judgeCheckpoint(input: {
  pFrom: number;
  pTo: number;
  pAt: number | null;
  resolved?: ResolvedOutcome | null;
}): { status: CheckpointStatus; retention: number | null } {
  const retention = retentionOf(input.pFrom, input.pTo, input.pAt);
  if (input.resolved) return { status: "resolved", retention };
  if (input.pAt == null || !Number.isFinite(input.pAt)) return { status: "unknown", retention: null };
  if (retention == null) return { status: "unknown", retention: null };
  if (retention >= HELD_RETENTION) return { status: "held", retention };
  if (retention >= PARTIAL_RETENTION) return { status: "partial", retention };
  return { status: "reverted", retention };
}

/** 시계열에서 «그 시각의 값» 하나 — 기준 시각을 넘지 않는 마지막 점, 없으면 조금 뒤의 첫 점 */
export function pickPriceAt(
  points: readonly { t: number; p: number }[],
  targetSec: number,
  toleranceAfterSec: number = PRICE_TOLERANCE_AFTER_SEC,
): { p: number; t: number } | null {
  let before: { p: number; t: number } | null = null;
  let after: { p: number; t: number } | null = null;
  for (const point of points) {
    if (!Number.isFinite(point.t) || !Number.isFinite(point.p)) continue;
    if (point.p < 0 || point.p > 1) continue;
    if (point.t <= targetSec) {
      if (!before || point.t >= before.t) before = { p: point.p, t: point.t };
    } else if (point.t <= targetSec + toleranceAfterSec) {
      if (!after || point.t <= after.t) after = { p: point.p, t: point.t };
    }
  }
  return before ?? after;
}

/**
 * 마켓 해석 결과 읽기 — gamma 응답에서 «닫혔는가»와 «어느 쪽으로 끝났는가»만 본다.
 * 끝나지 않았거나 어느 쪽도 확정이 아니면 outcome은 null이다(짐작하지 않는다).
 */
export function parseResolution(json: unknown): { closed: boolean; outcome: ResolvedOutcome | null } {
  if (!json || typeof json !== "object") return { closed: false, outcome: null };
  const rec = json as Record<string, unknown>;
  const closed = rec.closed === true || rec.closed === "true";
  if (!closed) return { closed: false, outcome: null };

  const outcomes = parseJsonArray(rec.outcomes);
  // gamma는 가격을 문자열("1")로도 숫자로도 싣는다
  const prices = parseJsonArray(rec.outcomePrices).map((v) => (typeof v === "number" ? v : Number(v)));
  if (prices.length === 0) return { closed: true, outcome: null };
  const yesIndex = outcomes.findIndex((name) => String(name).trim().toLowerCase() === "yes");
  const noIndex = outcomes.findIndex((name) => String(name).trim().toLowerCase() === "no");
  const yes = prices[yesIndex >= 0 ? yesIndex : 0];
  const no = prices[noIndex >= 0 ? noIndex : 1];
  if (Number.isFinite(yes) && yes >= 0.999) return { closed: true, outcome: "yes" };
  if (Number.isFinite(no) && no >= 0.999) return { closed: true, outcome: "no" };
  return { closed: true, outcome: null };
}

/** gamma는 배열을 문자열로 싣기도 하고 배열로 싣기도 한다 */
function parseJsonArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export type TrackTally = {
  total: number;
  held: number;
  partial: number;
  reverted: number;
  resolved: number;
  unknown: number;
  waiting: number;
  /** 상태가 정해진 수 (유지·일부·되돌림·해석). 이 수가 분모다 */
  decided: number;
};

export function emptyTally(): TrackTally {
  return { total: 0, held: 0, partial: 0, reverted: 0, resolved: 0, unknown: 0, waiting: 0, decided: 0 };
}

/** 행 목록을 상태별로 센다 — 종류(판정)로 좁힐 수 있다 */
export function tallyRows(
  rows: readonly { kind: VerdictKind; status: ShownStatus }[],
  kind?: VerdictKind,
): TrackTally {
  const tally = emptyTally();
  for (const row of rows) {
    if (kind && row.kind !== kind) continue;
    tally.total += 1;
    switch (row.status) {
      case "held":
        tally.held += 1;
        tally.decided += 1;
        break;
      case "partial":
        tally.partial += 1;
        tally.decided += 1;
        break;
      case "reverted":
        tally.reverted += 1;
        tally.decided += 1;
        break;
      case "resolved":
        tally.resolved += 1;
        tally.decided += 1;
        break;
      case "unknown":
        tally.unknown += 1;
        break;
      default:
        tally.waiting += 1;
    }
  }
  return tally;
}

/** 절반 이상 남은 비율 — 분모는 상태가 정해진 건수뿐이다. 없으면 null(0%가 아니다) */
export function heldShare(tally: TrackTally): number | null {
  if (tally.decided === 0) return null;
  return (tally.held + tally.resolved) / tally.decided;
}

export const VERDICT_LABEL: Record<VerdictKind, { ko: string; en: string }> = {
  news: { ko: "보도 확인", en: "News confirmed" },
  whale: { ko: "큰손 단독", en: "Whale only" },
  unknown: { ko: "원인 미확인", en: "No trigger found" },
};

export const STATUS_LABEL: Record<ShownStatus, { ko: string; en: string }> = {
  held: { ko: "유지", en: "Held" },
  partial: { ko: "일부 되돌림", en: "Partly faded" },
  reverted: { ko: "되돌림", en: "Faded back" },
  resolved: { ko: "마감", en: "Resolved" },
  unknown: { ko: "미확인", en: "Unconfirmed" },
  waiting: { ko: "대기 중", en: "Waiting" },
};

/** %p 값 → "+4.2%p" · "-0.5%p" · "—". 폭이 0.05%p 아래면 "0.0%p" */
export function formatPp(deltaPp: number | null | undefined): string {
  if (deltaPp == null || !Number.isFinite(deltaPp)) return "—";
  if (Math.abs(deltaPp) < 0.05) return "0.0%p";
  return `${deltaPp > 0 ? "+" : ""}${deltaPp.toFixed(1).replace(/\.0$/, "")}%p`;
}

export function verdictLabel(kind: VerdictKind, lang: LabelLanguage): string {
  return VERDICT_LABEL[kind][lang === "en" ? "en" : "ko"];
}

export function statusLabel(status: ShownStatus, lang: LabelLanguage): string {
  return STATUS_LABEL[status][lang === "en" ? "en" : "ko"];
}

/** 남은 시간 — "18시간 남음" / "18h left" */
export function remainingText(remainingMs: number, lang: LabelLanguage): string {
  const en = lang === "en";
  const minutes = Math.max(0, Math.round(remainingMs / 60_000));
  if (minutes < 60) return en ? `${minutes} min left` : `${minutes}분 남음`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return en ? `${hours}h left` : `${hours}시간 남음`;
  const days = Math.round(hours / 24);
  return en ? `${days}d left` : `${days}일 남음`;
}

/**
 * 체크포인트 한 줄 — 상태와 숫자.
 * 숫자는 읽은 값이 있을 때만 적는다. "유지"라고만 적고 폭을 지어내지 않는다.
 * 때가 지났는데 아직 읽지 못한 칸(not_evaluated)은 «값을 못 읽음»과 구분해 적는다 —
 * 둘을 같이 쓰면 다음에 열었을 때 채워질 칸이 영영 못 읽은 것처럼 보인다.
 */
export function checkpointText(
  checkpoint: {
    status: ShownStatus;
    deltaPp: number | null;
    pAt: number | null;
    resolvedOutcome: ResolvedOutcome | null;
    note: string | null;
  },
  lang: LabelLanguage,
  remainingMs: number,
): string {
  const en = lang === "en";
  const label = statusLabel(checkpoint.status, lang);
  if (checkpoint.status === "waiting") return `${label} · ${remainingText(remainingMs, lang)}`;
  if (checkpoint.status === "unknown") {
    if (checkpoint.note === "not_evaluated") {
      return `${label} · ${en ? "check due, not read yet" : "채점 전"}`;
    }
    return `${label} · ${en ? "no price at that hour" : "그 시각 값을 못 읽음"}`;
  }
  const parts: string[] = [label];
  if (checkpoint.status === "resolved" && checkpoint.resolvedOutcome) {
    parts.push(checkpoint.resolvedOutcome === "yes" ? "Yes" : "No");
  }
  if (checkpoint.pAt != null) parts.push(formatProbabilityPercent(checkpoint.pAt));
  if (checkpoint.deltaPp != null) parts.push(formatPp(checkpoint.deltaPp));
  return parts.join(" · ");
}

/** 요약 한 줄 — 분모를 숨기지 않는다 */
export function tallyText(tally: TrackTally, lang: LabelLanguage): string {
  const en = lang === "en";
  if (tally.total === 0) return en ? "No alerts yet." : "아직 알림이 없습니다.";
  const parts = [
    `${en ? "held" : "유지"} ${tally.held + tally.resolved}`,
    `${en ? "partly faded" : "일부"} ${tally.partial}`,
    `${en ? "faded" : "되돌림"} ${tally.reverted}`,
  ];
  const tail: string[] = [];
  if (tally.waiting > 0) tail.push(`${en ? "waiting" : "대기"} ${tally.waiting}`);
  if (tally.unknown > 0) tail.push(`${en ? "unconfirmed" : "미확인"} ${tally.unknown}`);
  const head = `${en ? "of" : "판정"} ${tally.decided}${en ? " judged" : "건"}`;
  return `${head}: ${parts.join(" · ")}${tail.length > 0 ? ` (${tail.join(" · ")})` : ""}`;
}

/** 유지 비율 — 분모가 0이면 말하지 않는다 */
export function heldShareText(tally: TrackTally, lang: LabelLanguage): string | null {
  const share = heldShare(tally);
  if (share == null) return null;
  const pct = Math.round(share * 100);
  return lang === "en" ? `${pct}% kept half or more` : `${pct}%가 절반 이상 남음`;
}

/** 비율을 말하기 전에 필요한 최소 채점 수 — 표본이 모자라면 「실측 누적 중」으로 둔다 */
export const TRACK_MIN_DECIDED_FOR_SHARE = 5;

/** 0건·표본 부족일 때 화면이 쓰는 정직한 문구 — 비율을 지어내지 않는다 */
export function trackRecordCollectingText(total: number, lang: LabelLanguage): string {
  const n = Number.isFinite(total) ? Math.max(0, Math.round(total)) : 0;
  return lang === "en"
    ? `Collecting live measurements (${n} recorded · awaiting scoring)`
    : `실측 누적 중 (${n}건 기록 · 채점 대기)`;
}

/**
 * 모바일 카드의 한 줄 요약.
 * 기록이 없거나 채점이 모자라면 적중률(비율)을 말하지 않고 「실측 누적 중」으로 둔다.
 * 표본이 찬 뒤에는 분모(판정 건수)를 숨기지 않는 tallyText와 유지 비율을 함께 적는다.
 */
export function trackRecordHeadline(
  tally: TrackTally,
  lang: LabelLanguage,
): { collecting: boolean; text: string } {
  if (tally.total === 0) return { collecting: true, text: trackRecordCollectingText(0, lang) };
  if (tally.decided === 0) return { collecting: true, text: trackRecordCollectingText(tally.total, lang) };
  if (tally.decided < TRACK_MIN_DECIDED_FOR_SHARE) {
    const en = lang === "en";
    return {
      collecting: true,
      text: en
        ? `Collecting live measurements (${tally.total} recorded · ${tally.decided} judged · under ${TRACK_MIN_DECIDED_FOR_SHARE} sample, no rate shown)`
        : `실측 누적 중 (${tally.total}건 기록 · 채점 ${tally.decided}건 · 표본 ${TRACK_MIN_DECIDED_FOR_SHARE}건 미만이라 비율 미표시)`,
    };
  }
  const share = heldShareText(tally, lang);
  const head = tallyText(tally, lang);
  return { collecting: false, text: share ? `${head} · ${share}` : head };
}
