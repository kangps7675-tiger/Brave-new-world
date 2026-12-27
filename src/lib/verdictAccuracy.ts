import type { LabelLanguage } from "@/lib/layerPrefs";
import type { HeroBreakingItem, NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";
import { FLASH_VERDICTS, flashVerdictLabel, type FlashVerdict } from "@/lib/news/flashVerdict";
import { eventTokens, isSameEventTitles, newsClusterKey } from "@/lib/news/clusterKey";

/**
 * 사건 배지 판정 적중률 — 처음 붙은 확인 배지(확인·유력·단독 보도·자료 없음)를 저장해 두고,
 * 나중에 같은 사건의 배지가 어떻게 됐는지(유지·상향·하향)와 철회·정정 문구가 나왔는지로 채점한다.
 *
 * 이 파일에는 DB도 네트워크도 없다. 저장은 `verdictAccuracyStore.ts`, API는
 * `/api/verdict-accuracy`, 화면은 `PipelineHealthStrip.tsx`·`MobileMoreTab.tsx`다.
 *
 * 지키는 선
 *  - 적중을 만들어 내지 않는다. 채점 전(시간 미경과·관측 없음)은 분모에서 뺀다.
 *  - 표본이 부족하면 비율을 말하지 않는다. 채점 완료가 `MIN_SCORED_FOR_RATE`건 미만이면
 *    「실측 누적 중 (N건 기록 · 채점 대기)」까지만 적는다.
 *  - 배지는 «사건이 사실인가»가 아니라 «독립 매체 몇 곳이 받쳐 주나»를 센 것이다. 그래서
 *    적중은 «배지가 버텼거나 올라갔다», 오보·철회는 «배지가 내려갔거나 철회·반박 문구가 잡혔다»다.
 *  - 규칙이나 창을 바꾸면 `VERDICT_ACCURACY_ALGO_VERSION`을 올린다. 다른 규칙으로 매긴 기록을
 *    섞어 적중률을 말하지 않는다.
 */

/** 채점 규칙 판. 창·임계값·문구 규칙을 바꾸면 반드시 올린다 */
export const VERDICT_ACCURACY_ALGO_VERSION = "v3";
/** 처음 배지를 저장한 때로부터 이만큼 지나야 배지가 버텼는지 채점한다 */
export const VERDICT_ACCURACY_MIN_VERIFY_HOURS = 6;
/** 이만큼 채점이 끝나야 적중률(%)을 표시한다. 그 전에는 건수만 센다 */
export const VERDICT_ACCURACY_MIN_SCORED_FOR_RATE = 5;
/** 공개 응답에 싣는 최근 채점 사례 기본·최대 수 */
export const VERDICT_ACCURACY_DEFAULT_LIMIT = 10;
export const VERDICT_ACCURACY_MAX_RECENT = 50;
/** D1에서 한 번에 읽는 기록 상한 — 시작 단계에서는 이 안에 들어온다 */
export const VERDICT_ACCURACY_MAX_READ_ROWS = 5000;
/** 아직 채점 안 된 기록을 다시 볼 기간(초). 이보다 오래된 대기 기록은 조회에 싣지 않는다 */
export const VERDICT_ACCURACY_PENDING_LOOKBACK_SEC = 7 * 86_400;
/**
 * 사건 열쇠가 달라도 제목 낱말로 같은 사건이라 보고 대기 기록에 붙이는 기간(초) — 시작값.
 * 속보 묶음 열쇠는 묶음의 가장 새 기사 제목으로 정해져서, 같은 사건에 새 기사가 붙으면 열쇠가 바뀐다.
 * 하루보다 오래된 기록은 비슷한 낱말의 다른 사건(같은 도시의 다음 공격)일 수 있어 붙이지 않는다.
 */
export const VERDICT_ACCURACY_SAME_EVENT_MATCH_SEC = 24 * 3_600;
/** 같은 사건 제목·출처를 저장하는 최대 길이 */
const MAX_TITLE = 300;
const MAX_SOURCES = 8;
const MAX_URL = 300;
const MAX_CLUSTER_ID = 300;

/** 네 칸의 서열 — 높을수록 더 확인된 배지다 */
export const VERDICT_RANK: Record<FlashVerdict, number> = {
  nodata: 0,
  solo: 1,
  likely: 2,
  confirmed: 3,
};

export function verdictRank(verdict: FlashVerdict): number {
  return VERDICT_RANK[verdict];
}

export function isFlashVerdict(value: unknown): value is FlashVerdict {
  return typeof value === "string" && (FLASH_VERDICTS as readonly string[]).includes(value);
}

export type AccuracyOutcome = "held" | "upgraded" | "retracted";
export type AccuracyOutcomeReason =
  | "same_verdict"
  | "verdict_upgraded"
  | "verdict_downgraded"
  | "retraction_text";

export const OUTCOME_LABEL: Record<AccuracyOutcome, { ko: string; en: string }> = {
  held: { ko: "유지 적중", en: "Held" },
  upgraded: { ko: "상향 확정", en: "Upgraded" },
  retracted: { ko: "오보·철회", en: "Retracted" },
};

export function outcomeLabel(outcome: AccuracyOutcome, lang: LabelLanguage): string {
  return OUTCOME_LABEL[outcome][lang === "en" ? "en" : "ko"];
}

/** D1 한 줄에 그대로 들어가는 기록 */
export type VerdictAccuracyRecord = {
  id: string;
  clusterId: string;
  algoVersion: string;
  verdict: FlashVerdict;
  independentCount: number;
  sources: string[];
  title: string;
  link: string | null;
  theater: string | null;
  /** 처음 배지를 저장한 시각 (유닉스 초) */
  firstSeenAt: number;
  recordedAt: string;
  outcome: AccuracyOutcome | null;
  outcomeReason: AccuracyOutcomeReason | null;
  observedVerdict: FlashVerdict | null;
  /** 채점 근거를 본 시각 (유닉스 초) */
  observedAt: number | null;
  evaluatedAt: string | null;
};

export function buildVerdictAccuracyId(
  clusterId: string,
  algoVersion: string = VERDICT_ACCURACY_ALGO_VERSION,
): string {
  return `${algoVersion}:${clusterId}`;
}

function clampText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  // 제어문자는 지운다 — 화면에 줄바꿈으로 들어와 표를 깨뜨리는 것을 막는다
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  return trimmed.slice(0, MAX_URL);
}

/**
 * 철회·정정으로 읽히는 문구. 정정 보도(correction/corrected), 오보·철회(retract/debunk/
 * false report/hoax)와 한국어 대응어, 그리고 «보도·주장 자체를 부인»하는 표현만 잡는다.
 * 당사자가 사건을 부인하는 일은 흔한 보도 동사라(Russia denies …) «denies» 한 낱말로는
 * 철회로 보지 않는다. 2026-12-23 점검에서 42건 중 35건이 이 낱말 때문에 거짓 철회였다.
 * 문장 표면만 보는 시작값 규칙이다 — 실제 기사 맥락까지 판별하지 않는다.
 */
export const RETRACTION_PATTERN =
  /(?:\b(?:retract(?:s|ed|ion)?|refut(?:e|es|ed|ation)|debunk(?:s|ed)?|false\s+report(?:s|ed)?|hoax|correction\b|corrected\b|(?:denies|denied)\s+(?:the\s+|that\s+|these\s+)?(?:reports?|claims?|stor(?:y|ies)|allegations?)\b|withdraw(?:s|n)?\s+(?:the\s+)?(?:report|story|claim))\b)|(?:오보|정정(?:보도|기사)?|철회|사실이\s*아님|사실무근|허위)/i;

/** 사건 열쇠로는 구분력이 없는 낱말 — 겹쳐도 같은 사건이라는 근거가 못 된다 */
const GENERIC_CLUSTER_WORDS = new Set([
  "russia", "russian", "ukraine", "ukrainian", "israel", "israeli", "iran", "iranian", "china", "chinese",
  "gaza", "says", "said", "after", "over", "with", "from", "amid", "that", "this", "report", "reports",
  "reported", "attack", "attacks", "strike", "strikes", "killed", "kills", "forces", "military", "officials",
  "news", "war", "army", "government", "minister", "president", "denies", "denied", "claims", "claim",
  "overnight", "latest", "live", "update", "updates", "breaking", "region", "city", "people",
]);

function clusterTokens(clusterId: string): string[] {
  return clusterId.split("-").filter((w) => w.length > 3 && !GENERIC_CLUSTER_WORDS.has(w));
}

function titleWords(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9가-힣\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3);
  return new Set(words);
}

/**
 * 이 글이 이 사건의 철회·정정인가 — 철회 문구가 있고, 흔한 낱말을 뺀 사건 열쇠 낱말이
 * 둘 이상이면서 60% 이상 겹쳐야 한다. 구분되는 열쇠 낱말이 둘보다 적으면 철회로 보지 않는다.
 */
export function isRetractionForCluster(clusterId: string, text: string): boolean {
  if (!RETRACTION_PATTERN.test(text)) return false;
  const tokens = clusterTokens(clusterId);
  if (tokens.length < 2) return false;
  const words = titleWords(text);
  const need = Math.max(2, Math.ceil(tokens.length * 0.6));
  let hits = 0;
  for (const token of tokens) {
    if (words.has(token)) hits += 1;
    if (hits >= need) return true;
  }
  return false;
}

function retractionForCluster(clusterId: string, texts: readonly string[]): boolean {
  for (const text of texts) {
    if (isRetractionForCluster(clusterId, text)) return true;
  }
  return false;
}

/** 뉴스 페이로드에서 배지가 붙은 사건 묶음 하나 */
export type AccuracyClusterObservation = {
  clusterId: string;
  verdict: FlashVerdict;
  independentCount: number;
  sources: string[];
  title: string;
  link: string | null;
  theater: string | null;
  /** 같은 사건으로 묶인 글에 철회·정정·반박 문구가 잡혔는가 */
  retraction: boolean;
};

function heroVerdict(hero: HeroBreakingItem | null | undefined): FlashVerdict | null {
  const verdict = hero?.verdict?.verdict;
  return isFlashVerdict(verdict) ? verdict : null;
}

/**
 * 뉴스 페이로드에서 사건 배지 묶음을 뽑는다.
 *
 * 배지는 hero·flashHeroes에만 붙어 있다(같은 판정 함수가 만든 값). 원문 제목이 아직
 * 번역되기 전인 `buildNewsStream` 결과를 넘겨야 `newsClusterKey`가 배지 계산과 같아진다.
 * 묶이지 않은 글의 제목·요약은 철회 문구를 찾는 글 목록(`texts`)으로만 돌려준다.
 */
export function buildAccuracyClusters(
  payload: Pick<NewsStreamPayload, "hero" | "flashHeroes" | "verified" | "stateMedia">,
): { clusters: AccuracyClusterObservation[]; texts: string[] } {
  const items: NewsStreamItem[] = [];
  if (payload.hero) items.push(payload.hero);
  for (const hero of payload.flashHeroes ?? []) items.push(hero);
  for (const item of payload.verified ?? []) items.push(item);
  for (const item of payload.stateMedia ?? []) items.push(item);

  const texts: string[] = [];
  for (const item of items) {
    const text = `${item.title ?? ""} ${item.summary ?? ""}`.trim();
    if (text) texts.push(text);
  }

  const heroes: HeroBreakingItem[] = [];
  if (payload.hero) heroes.push(payload.hero);
  for (const hero of payload.flashHeroes ?? []) heroes.push(hero);

  const byCluster = new Map<string, AccuracyClusterObservation>();
  for (const hero of heroes) {
    const verdict = heroVerdict(hero);
    if (!verdict) continue;
    const clusterId = clampText(hero.clusterId || newsClusterKey(hero.title || ""), MAX_CLUSTER_ID);
    if (!clusterId || byCluster.has(clusterId)) continue;
    const info = hero.verdict!;
    const sources = Array.isArray(info.sources)
      ? info.sources
          .map((name) => clampText(name, 80))
          .filter((name) => name.length > 0)
          .slice(0, MAX_SOURCES)
      : [];
    // 자기 기사 제목·요약에 “denies”가 들어 있다고 그 사건 자체를 철회로 보면 안 된다.
    // 같은 사건을 다룬 다른 글에서 철회·정정 문구가 잡힐 때만 철회로 본다.
    const ownText = `${hero.title ?? ""} ${hero.summary ?? ""}`.trim();
    const otherTexts = texts.filter((text) => text !== ownText);
    byCluster.set(clusterId, {
      clusterId,
      verdict,
      independentCount: Number.isFinite(info.independentCount)
        ? Math.max(0, Math.round(info.independentCount))
        : 0,
      sources,
      title: clampText(hero.title, MAX_TITLE),
      link: safeHttpUrl(hero.link),
      theater: typeof hero.theater === "string" ? hero.theater.slice(0, 40) : null,
      retraction: retractionForCluster(clusterId, otherTexts),
    });
  }

  return { clusters: [...byCluster.values()], texts };
}

/**
 * 사후 채점 — 처음 배지와 나중에 본 배지·철회 문구를 견준다.
 *
 *  - 철회·정정·반박 문구가 잡히면 기다리지 않고 오보·철회(철회 문구)
 *  - 처음 저장한 때로부터 최소 창(기본 6시간)이 지나기 전에는 채점하지 않는다(null)
 *  - 나중 배지가 더 높으면 상향 확정, 같으면 유지 적중, 더 낮으면 오보·철회(하향)
 *  - 관측이 없으면 채점하지 않는다(null) — 관측 없음을 적중이나 오보로 세지 않는다
 */
export function gradeVerdictAccuracy(input: {
  verdict: FlashVerdict;
  firstSeenAt: number;
  observation: { verdict: FlashVerdict; retraction?: boolean } | null;
  now: number;
  minVerifyHours?: number;
}): { outcome: AccuracyOutcome; outcomeReason: AccuracyOutcomeReason } | null {
  const observation = input.observation;
  if (!observation) return null;
  if (observation.retraction) {
    return { outcome: "retracted", outcomeReason: "retraction_text" };
  }
  const minMs = (input.minVerifyHours ?? VERDICT_ACCURACY_MIN_VERIFY_HOURS) * 3_600_000;
  if (!Number.isFinite(input.firstSeenAt)) return null;
  if (input.now - input.firstSeenAt * 1000 < minMs) return null;

  const before = verdictRank(input.verdict);
  const after = verdictRank(observation.verdict);
  if (after > before) return { outcome: "upgraded", outcomeReason: "verdict_upgraded" };
  if (after < before) return { outcome: "retracted", outcomeReason: "verdict_downgraded" };
  return { outcome: "held", outcomeReason: "same_verdict" };
}

export type AccuracyUpdate = {
  id: string;
  outcome: AccuracyOutcome;
  outcomeReason: AccuracyOutcomeReason;
  observedVerdict: FlashVerdict;
  observedAt: number;
  evaluatedAt: string;
};

export type AccuracyPlan = {
  /** 처음 보는 사건 — 초기 판정 스냅샷으로 저장한다 */
  inserts: VerdictAccuracyRecord[];
  /** 채점이 끝난 대기 기록 — 처음 채점 값만 적는다(뒤에 덮어쓰지 않음) */
  updates: AccuracyUpdate[];
};

/**
 * 저장할 것을 한 번에 정한다(순수 함수). D1 읽기·쓰기는 저장소가 맡는다.
 *
 *  - 처음 보는 사건은 초기 판정·시각·규칙 판·출처·제목을 남긴다.
 *  - 이미 있는 사건은 채점 전(`outcome === null`)일 때만 채점한다.
 *    같은 사건이 다시 배지와 함께 들어오면 그 배지로, 배지 없이 철회 문구만 들어오면
 *    철회 문구로 채점한다.
 *  - 창이 안 지났거나 관측이 없으면 아무것도 쓰지 않는다.
 */
export function planVerdictAccuracy(input: {
  existing: readonly VerdictAccuracyRecord[];
  observations: readonly AccuracyClusterObservation[];
  /** 현재 페이로드의 모든 글(제목+요약) — 철회 문구 대조용 */
  payloadTexts: readonly string[];
  now: number;
  algoVersion?: string;
  minVerifyHours?: number;
}): AccuracyPlan {
  const algoVersion = input.algoVersion ?? VERDICT_ACCURACY_ALGO_VERSION;
  const nowIso = new Date(input.now).toISOString();
  const nowSec = Math.floor(input.now / 1000);

  const existingById = new Map<string, VerdictAccuracyRecord>();
  for (const row of input.existing) {
    if (row.algoVersion !== algoVersion) continue;
    existingById.set(row.id, row);
  }

  const inserts: VerdictAccuracyRecord[] = [];
  const updates: AccuracyUpdate[] = [];
  const seen = new Set<string>();

  // 열쇠가 그대로인 사건이 먼저 제 기록을 갖는다. 낱말로 붙이는 것은 그다음이다.
  const exactIds = new Set<string>();
  for (const obs of input.observations) {
    const clusterId = clampText(obs.clusterId, MAX_CLUSTER_ID);
    if (!clusterId) continue;
    const id = buildVerdictAccuracyId(clusterId, algoVersion);
    if (existingById.has(id)) exactIds.add(id);
  }
  // 열쇠는 달라졌지만 같은 사건일 수 있는 대기 기록 — 제목 낱말로 견준다
  const pendingByTitle: Array<{ row: VerdictAccuracyRecord; tokens: Set<string> }> = [];
  for (const row of existingById.values()) {
    if (row.outcome !== null || exactIds.has(row.id)) continue;
    if (nowSec - row.firstSeenAt > VERDICT_ACCURACY_SAME_EVENT_MATCH_SEC) continue;
    pendingByTitle.push({ row, tokens: eventTokens(row.title) });
  }

  for (const obs of input.observations) {
    const clusterId = clampText(obs.clusterId, MAX_CLUSTER_ID);
    if (!clusterId || !isFlashVerdict(obs.verdict)) continue;
    const id = buildVerdictAccuracyId(clusterId, algoVersion);
    if (seen.has(id)) continue;
    seen.add(id);

    let existing = existingById.get(id);
    if (!existing) {
      // 같은 사건에 새 기사가 붙어 열쇠만 바뀐 경우 — 새로 저장하지 않고 처음 기록으로 채점한다.
      // 이렇게 안 하면 처음 기록은 다시 관측되지 않아 철회 문구로만 채점될 수 있다(철회 쪽으로 쏠림).
      const obsTokens = eventTokens(obs.title);
      const match = pendingByTitle.find(
        (candidate) => !seen.has(candidate.row.id) && isSameEventTitles(obsTokens, candidate.tokens),
      );
      if (match) {
        existing = match.row;
        seen.add(match.row.id);
      }
    }
    if (!existing) {
      inserts.push({
        id,
        clusterId,
        algoVersion,
        verdict: obs.verdict,
        independentCount: Math.max(0, Math.round(obs.independentCount)),
        sources: obs.sources.slice(0, MAX_SOURCES),
        title: clampText(obs.title, MAX_TITLE),
        link: safeHttpUrl(obs.link),
        theater: obs.theater,
        firstSeenAt: nowSec,
        recordedAt: nowIso,
        outcome: null,
        outcomeReason: null,
        observedVerdict: null,
        observedAt: null,
        evaluatedAt: null,
      });
      continue;
    }
    if (existing.outcome !== null) continue;

    const graded = gradeVerdictAccuracy({
      verdict: existing.verdict,
      firstSeenAt: existing.firstSeenAt,
      observation: { verdict: obs.verdict, retraction: obs.retraction },
      now: input.now,
      minVerifyHours: input.minVerifyHours,
    });
    if (!graded) continue;
    updates.push({
      id: existing.id,
      outcome: graded.outcome,
      outcomeReason: graded.outcomeReason,
      observedVerdict: obs.verdict,
      observedAt: nowSec,
      evaluatedAt: nowIso,
    });
  }

  // 지금 페이로드에 배지로는 안 보이지만 철회·반박 기사가 올라온 경우
  for (const row of input.existing) {
    if (row.algoVersion !== algoVersion) continue;
    if (row.outcome !== null) continue;
    if (seen.has(row.id)) continue;
    const retracted = retractionForCluster(row.clusterId, input.payloadTexts);
    if (!retracted) continue;
    const graded = gradeVerdictAccuracy({
      verdict: row.verdict,
      firstSeenAt: row.firstSeenAt,
      observation: { verdict: row.verdict, retraction: true },
      now: input.now,
      minVerifyHours: input.minVerifyHours,
    });
    if (!graded) continue;
    updates.push({
      id: row.id,
      outcome: graded.outcome,
      outcomeReason: graded.outcomeReason,
      observedVerdict: row.verdict,
      observedAt: nowSec,
      evaluatedAt: nowIso,
    });
  }

  return { inserts, updates };
}

/* ── 집계·공개 응답 ───────────────────────────────────────────── */

export type VerdictAccuracyVerdictSummary = {
  verdict: FlashVerdict;
  total: number;
  decided: number;
  held: number;
  upgraded: number;
  retracted: number;
  pending: number;
  /** 채점 완료가 최소 표본에 못 미치거나 없으면 null */
  hitRate: number | null;
  /** 적중률의 95% 신뢰구간(Wilson). 적중률이 null이면 null */
  hitInterval: [number, number] | null;
};

/** 전장별 채점 현황 — 한 전장에서 오보·철회가 몰리는지 보려는 칸 */
export type VerdictAccuracyTheaterSummary = {
  theater: string;
  decided: number;
  hits: number;
  retracted: number;
  hitRate: number | null;
  hitInterval: [number, number] | null;
};

export type VerdictAccuracySummary = {
  totalRecords: number;
  scoredRecords: number;
  pendingRecords: number;
  held: number;
  upgraded: number;
  retracted: number;
  /** 오보·철회 중 정정·철회·반박 문구가 잡혀 센 건수 */
  retractedByText: number;
  /** 오보·철회 중 나중 배지가 처음보다 낮아져 센 건수 */
  retractedByDowngrade: number;
  hitRate: number | null;
  /** 적중률의 95% 신뢰구간(Wilson). 적중률이 null이면 null */
  hitInterval: [number, number] | null;
  byVerdict: VerdictAccuracyVerdictSummary[];
  /** 채점 건수가 많은 전장 순, 최대 5곳 */
  byTheater: VerdictAccuracyTheaterSummary[];
};

function emptyVerdictSummary(verdict: FlashVerdict): VerdictAccuracyVerdictSummary {
  return {
    verdict,
    total: 0,
    decided: 0,
    held: 0,
    upgraded: 0,
    retracted: 0,
    pending: 0,
    hitRate: null,
    hitInterval: null,
  };
}

function hitRateOrNull(hits: number, decided: number, minScored: number): number | null {
  if (decided === 0 || decided < minScored) return null;
  return hits / decided;
}

/**
 * 적중률의 95% 신뢰구간(Wilson). 표본이 작으면 구간이 넓어서 «80%»가 실제로는 얼마나
 * 흔들리는 값인지 같이 보이게 한다. 표본이 없으면 null.
 */
export function wilsonInterval(hits: number, n: number): [number, number] | null {
  if (!Number.isFinite(hits) || !Number.isFinite(n) || n <= 0 || hits < 0 || hits > n) return null;
  const z = 1.96;
  const p = hits / n;
  const denom = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [Math.max(0, center - half), Math.min(1, center + half)];
}

const MAX_THEATER_ROWS = 5;

/** 기록 목록을 판정별·전체로 센다. 분모(채점 완료)를 숨기지 않는다 */
export function summarizeVerdictAccuracy(
  records: readonly VerdictAccuracyRecord[],
  minScoredForRate: number = VERDICT_ACCURACY_MIN_SCORED_FOR_RATE,
): VerdictAccuracySummary {
  const byVerdict = new Map<FlashVerdict, VerdictAccuracyVerdictSummary>();
  for (const verdict of FLASH_VERDICTS) byVerdict.set(verdict, emptyVerdictSummary(verdict));

  let held = 0;
  let upgraded = 0;
  let retracted = 0;
  let retractedByText = 0;
  let retractedByDowngrade = 0;
  let pending = 0;
  const theaters = new Map<string, { decided: number; hits: number; retracted: number }>();

  for (const row of records) {
    const bucket = byVerdict.get(row.verdict) ?? emptyVerdictSummary(row.verdict);
    byVerdict.set(row.verdict, bucket);
    bucket.total += 1;
    if (row.outcome !== null) {
      const key = row.theater && row.theater.trim() ? row.theater.trim() : "unknown";
      const t = theaters.get(key) ?? { decided: 0, hits: 0, retracted: 0 };
      t.decided += 1;
      if (row.outcome === "retracted") t.retracted += 1;
      else t.hits += 1;
      theaters.set(key, t);
    }
    if (row.outcome === "held") {
      bucket.held += 1;
      bucket.decided += 1;
      held += 1;
    } else if (row.outcome === "upgraded") {
      bucket.upgraded += 1;
      bucket.decided += 1;
      upgraded += 1;
    } else if (row.outcome === "retracted") {
      bucket.retracted += 1;
      bucket.decided += 1;
      retracted += 1;
      if (row.outcomeReason === "retraction_text") retractedByText += 1;
      else if (row.outcomeReason === "verdict_downgraded") retractedByDowngrade += 1;
    } else {
      bucket.pending += 1;
      pending += 1;
    }
  }

  const list = FLASH_VERDICTS.map((verdict) => {
    const bucket = byVerdict.get(verdict)!;
    bucket.hitRate = hitRateOrNull(bucket.held + bucket.upgraded, bucket.decided, minScoredForRate);
    bucket.hitInterval =
      bucket.hitRate == null ? null : wilsonInterval(bucket.held + bucket.upgraded, bucket.decided);
    return bucket;
  });

  const byTheater: VerdictAccuracyTheaterSummary[] = [...theaters.entries()]
    .map(([theater, t]) => {
      const hitRate = hitRateOrNull(t.hits, t.decided, minScoredForRate);
      return {
        theater,
        decided: t.decided,
        hits: t.hits,
        retracted: t.retracted,
        hitRate,
        hitInterval: hitRate == null ? null : wilsonInterval(t.hits, t.decided),
      };
    })
    .sort((a, b) => b.decided - a.decided || a.theater.localeCompare(b.theater))
    .slice(0, MAX_THEATER_ROWS);

  const totalRecords = records.length;
  const scoredRecords = held + upgraded + retracted;
  const hitRate = hitRateOrNull(held + upgraded, scoredRecords, minScoredForRate);
  return {
    totalRecords,
    scoredRecords,
    pendingRecords: pending,
    held,
    upgraded,
    retracted,
    retractedByText,
    retractedByDowngrade,
    hitRate,
    hitInterval: hitRate == null ? null : wilsonInterval(held + upgraded, scoredRecords),
    byVerdict: list,
    byTheater,
  };
}

export function emptyVerdictAccuracySummary(): VerdictAccuracySummary {
  return summarizeVerdictAccuracy([]);
}

export type VerdictAccuracyRecentCase = {
  id: string;
  clusterId: string;
  verdict: FlashVerdict;
  outcome: AccuracyOutcome;
  outcomeReason: AccuracyOutcomeReason;
  observedVerdict: FlashVerdict | null;
  title: string;
  sources: string[];
  firstSeenAt: number;
  evaluatedAt: string | null;
};

export type VerdictAccuracyPayload = {
  ok: boolean;
  fetchedAt: string;
  /** live = 기록 있음 · collecting = 표는 있으나 0건 · unavailable = 저장소를 못 읽음 */
  status: "live" | "collecting" | "unavailable";
  algoVersion: string;
  minVerifyHours: number;
  minScoredForRate: number;
  summary: VerdictAccuracySummary;
  recent: VerdictAccuracyRecentCase[];
  note?: string;
  error?: string;
};

export function normalizeVerdictAccuracyLimit(raw: unknown): number {
  const value =
    typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() ? Number(raw) : NaN;
  if (!Number.isFinite(value) || value <= 0) return VERDICT_ACCURACY_DEFAULT_LIMIT;
  return Math.max(1, Math.min(VERDICT_ACCURACY_MAX_RECENT, Math.floor(value)));
}

/** 공개 응답 한 벌 — 최근 채점 사례는 채점이 끝난 것만, 최신 채점 순으로 싣는다 */
export function buildVerdictAccuracyPayload(
  records: readonly VerdictAccuracyRecord[],
  opts: { now?: number; limit?: number | string | null; algoVersion?: string } = {},
): VerdictAccuracyPayload {
  const now = opts.now ?? Date.now();
  const limit = normalizeVerdictAccuracyLimit(opts.limit ?? undefined);
  const algoVersion = opts.algoVersion ?? VERDICT_ACCURACY_ALGO_VERSION;
  const summary = summarizeVerdictAccuracy(records);

  const recent = records
    .filter((row) => row.outcome !== null)
    .slice()
    .sort((a, b) => {
      const ae = a.evaluatedAt ? Date.parse(a.evaluatedAt) : 0;
      const be = b.evaluatedAt ? Date.parse(b.evaluatedAt) : 0;
      if (be !== ae) return be - ae;
      return b.firstSeenAt - a.firstSeenAt;
    })
    .slice(0, limit)
    .map((row) => ({
      id: row.id,
      clusterId: row.clusterId,
      verdict: row.verdict,
      outcome: row.outcome as AccuracyOutcome,
      outcomeReason: row.outcomeReason ?? "same_verdict",
      observedVerdict: row.observedVerdict,
      title: row.title,
      sources: row.sources,
      firstSeenAt: row.firstSeenAt,
      evaluatedAt: row.evaluatedAt,
    }));

  return {
    ok: true,
    fetchedAt: new Date(now).toISOString(),
    status: records.length > 0 ? "live" : "collecting",
    algoVersion,
    minVerifyHours: VERDICT_ACCURACY_MIN_VERIFY_HOURS,
    minScoredForRate: VERDICT_ACCURACY_MIN_SCORED_FOR_RATE,
    summary,
    recent,
  };
}

export function unavailableVerdictAccuracy(now: number = Date.now()): VerdictAccuracyPayload {
  return {
    ok: false,
    fetchedAt: new Date(now).toISOString(),
    status: "unavailable",
    algoVersion: VERDICT_ACCURACY_ALGO_VERSION,
    minVerifyHours: VERDICT_ACCURACY_MIN_VERIFY_HOURS,
    minScoredForRate: VERDICT_ACCURACY_MIN_SCORED_FOR_RATE,
    summary: emptyVerdictAccuracySummary(),
    recent: [],
    error: "unavailable",
  };
}

/* ── 화면 문구 ────────────────────────────────────────────────── */

/** 0건·표본 부족일 때 화면·API가 쓰는 정직한 문구 — 비율은 지어내지 않는다 */
export function verdictAccuracyCollectingText(totalRecords: number, lang: LabelLanguage): string {
  const n = Number.isFinite(totalRecords) ? Math.max(0, Math.round(totalRecords)) : 0;
  return lang === "en"
    ? `Collecting live measurements (${n} recorded · awaiting scoring)`
    : `실측 누적 중 (${n}건 기록 · 채점 대기)`;
}

export function verdictAccuracyCountsText(
  summary: Pick<
    VerdictAccuracySummary,
    "totalRecords" | "scoredRecords" | "pendingRecords" | "held" | "upgraded" | "retracted"
  >,
  lang: LabelLanguage,
): string {
  if (lang === "en") {
    return `Recorded ${summary.totalRecords} · scored ${summary.scoredRecords} · pending ${summary.pendingRecords}`;
  }
  return `누적 ${summary.totalRecords}건 · 채점 ${summary.scoredRecords}건 · 대기 ${summary.pendingRecords}건`;
}

function intervalText(interval: [number, number] | null | undefined, lang: LabelLanguage): string {
  if (!interval) return "";
  const lo = Math.round(interval[0] * 100);
  const hi = Math.round(interval[1] * 100);
  return lang === "en" ? ` · 95% range ${lo}–${hi}%` : ` · 95% 구간 ${lo}~${hi}%`;
}

/** 한 줄 요약 — 표본이 모자라면 비율을 말하지 않고 「실측 누적 중 (N건 기록 · 채점 대기)」 */
export function verdictAccuracyHeadline(
  summary: Pick<
    VerdictAccuracySummary,
    "totalRecords" | "scoredRecords" | "held" | "upgraded" | "retracted" | "hitRate"
  > & { hitInterval?: [number, number] | null },
  lang: LabelLanguage,
): string {
  if (summary.totalRecords === 0 || summary.hitRate == null) {
    return verdictAccuracyCollectingText(summary.totalRecords, lang);
  }
  const pct = Math.round(summary.hitRate * 100);
  if (lang === "en") {
    return `Hit rate ${pct}%${intervalText(summary.hitInterval, lang)} (${summary.scoredRecords} scored: held ${summary.held} · upgraded ${summary.upgraded} · retracted ${summary.retracted})`;
  }
  return `적중률 ${pct}%${intervalText(summary.hitInterval, lang)} (채점 ${summary.scoredRecords}건: 유지 ${summary.held} · 상향 ${summary.upgraded} · 오보·철회 ${summary.retracted})`;
}

/** 판정 한 칸 줄 — 기록이 없으면 null */
export function verdictAccuracyVerdictLine(
  entry: VerdictAccuracyVerdictSummary,
  lang: LabelLanguage,
): string | null {
  if (entry.total === 0) return null;
  const label = flashVerdictLabel(entry.verdict, lang === "en" ? "en" : "ko");
  if (entry.hitRate == null) {
    if (entry.decided === 0) {
      return lang === "en"
        ? `${label} · ${entry.total} recorded · awaiting scoring`
        : `${label} · ${entry.total}건 기록 · 채점 대기`;
    }
    return lang === "en"
      ? `${label} · ${entry.decided} scored (held ${entry.held} · upgraded ${entry.upgraded} · retracted ${entry.retracted}) · under ${VERDICT_ACCURACY_MIN_SCORED_FOR_RATE} sample, no rate`
      : `${label} · 채점 ${entry.decided}건(유지 ${entry.held} · 상향 ${entry.upgraded} · 오보·철회 ${entry.retracted}) · 표본 ${VERDICT_ACCURACY_MIN_SCORED_FOR_RATE}건 미만이라 적중률 미표시`;
  }
  const pct = Math.round(entry.hitRate * 100);
  if (lang === "en") {
    return `${label} · ${pct}%${intervalText(entry.hitInterval, lang)} (${entry.decided} scored: held ${entry.held} · upgraded ${entry.upgraded} · retracted ${entry.retracted})`;
  }
  return `${label} · ${pct}%${intervalText(entry.hitInterval, lang)} (채점 ${entry.decided}건: 유지 ${entry.held} · 상향 ${entry.upgraded} · 오보·철회 ${entry.retracted})`;
}

/** 오보·철회가 어떤 근거로 셌는지 — 철회가 없으면 null */
export function verdictAccuracyReasonLine(
  summary: Pick<VerdictAccuracySummary, "retracted" | "retractedByText" | "retractedByDowngrade">,
  lang: LabelLanguage,
): string | null {
  if (summary.retracted === 0) return null;
  return lang === "en"
    ? `Retracted ${summary.retracted}: correction or denial text ${summary.retractedByText} · badge dropped ${summary.retractedByDowngrade}`
    : `오보·철회 ${summary.retracted}건: 정정·철회·반박 문구 ${summary.retractedByText} · 배지 하향 ${summary.retractedByDowngrade}`;
}

/** 전장 한 칸 줄 — 채점이 없으면 null. 표본이 모자라면 비율을 말하지 않는다 */
export function verdictAccuracyTheaterLine(
  entry: VerdictAccuracyTheaterSummary,
  lang: LabelLanguage,
): string | null {
  if (entry.decided === 0) return null;
  const name = entry.theater === "unknown" ? (lang === "en" ? "Unassigned" : "전장 미분류") : entry.theater;
  if (entry.hitRate == null) {
    return lang === "en"
      ? `${name} · ${entry.decided} scored (retracted ${entry.retracted}) · under ${VERDICT_ACCURACY_MIN_SCORED_FOR_RATE} sample, no rate`
      : `${name} · 채점 ${entry.decided}건(오보·철회 ${entry.retracted}) · 표본 ${VERDICT_ACCURACY_MIN_SCORED_FOR_RATE}건 미만이라 적중률 미표시`;
  }
  const pct = Math.round(entry.hitRate * 100);
  return lang === "en"
    ? `${name} · ${pct}%${intervalText(entry.hitInterval, lang)} (${entry.decided} scored, retracted ${entry.retracted})`
    : `${name} · ${pct}%${intervalText(entry.hitInterval, lang)} (채점 ${entry.decided}건, 오보·철회 ${entry.retracted})`;
}

export function verdictAccuracyNote(lang: LabelLanguage): string {
  if (lang === "en") {
    return `A badge counts as a hit when it holds or moves up after ${VERDICT_ACCURACY_MIN_VERIFY_HOURS}h, and as retracted when it drops or a correction, retraction or denial shows up. Unscored records stay out of the denominator. No rate is shown under ${VERDICT_ACCURACY_MIN_SCORED_FOR_RATE} scored records. The 95% range is wide while the sample is small.`;
  }
  return `처음 배지가 ${VERDICT_ACCURACY_MIN_VERIFY_HOURS}시간 뒤에도 그대로이거나 올라가면 적중, 내려가거나 정정·철회·반박 문구가 잡히면 오보·철회로 셉니다. 채점 전 기록은 분모에서 빼고, 채점 ${VERDICT_ACCURACY_MIN_SCORED_FOR_RATE}건 미만이면 적중률을 표시하지 않습니다. 표본이 작을수록 95% 구간이 넓습니다.`;
}
