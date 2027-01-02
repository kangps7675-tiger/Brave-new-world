/**
 * 수렴 경보 72시간 적중 채점 엔진 — 순수 함수.
 *
 * 수렴 경보(같은 권역에서 3개 이상 독립 축이 동시에 활성)가 울린 뒤,
 * **72시간 안에 그 경보가 가리킨 권역 안에서** 실제 후속 사건이 있었는지 자동으로 채점한다.
 *
 * 규칙 v2(2027-01-02, 필성 「오탐 완전히 없애줘」) — v1은 권역 상자 가장자리에서 600km까지 쳐 줬다.
 * 그러면 상자 북쪽 372km 밖 이란 공습이 중앙아시아·카스피해 경보의 적중이 되고, 홍해 경보가
 * 479km 밖 다른 바다의 납치 사건으로 적중이 된다. 거리만 보고 무슨 사건인지는 안 봤기 때문이다.
 *  - 시각: `0 < 사건 시각 − 경보 시각 <= 72h`. 경보보다 먼저 난 사건(dt <= 0)은 쓰지 않는다.
 *  - 장소: 사건 좌표가 **경보 권역 상자 안**이어야 한다(상자가 여럿이면 어느 하나). 상자 밖 여유는 0km다.
 *    상자가 없는 옛 기록만 중심점 150km 안을 쓴다.
 *  - 주제: 본문에서 장소를 읽어 좌표를 붙인 뉴스 사건은, 제목에 그 화약고의 키워드가 있어야 한다.
 *    같은 상자 안에 다른 나라 일이 섞여도(카스피해 상자 안의 이란 북부 등) 주제가 다르면 세지 않는다.
 *    공식 좌표를 주는 UKMTO 사건은 이 조건이 없다.
 *  - 사건 자격: **1차 공식 또는 확인된 사건만**(sourceTier 1 / verified / confirmed).
 *    Tier 3·미확인 보도는 아무리 가까워도 적중으로 세지 않는다. 사건 종류(피습·실제 타격)는
 *    후보를 만드는 쪽(`convergenceFollowupEvents`)이 거른다.
 *  - 상태 셋:
 *      hit     — 창 안에 자격 있는 사건이 하나 이상 잡혔다(가장 이른 사건을 근거로 남긴다).
 *      miss    — 창(72h)이 지났는데 자격 있는 사건이 없다.
 *      pending — 아직 72h 가 지나지 않았다(판정 보류).
 *
 * 이 규칙이 보증하는 것은 「그 권역 안에서, 그 주제로, 실제 사건이 났다」까지다. 경보가 그 사건의
 * 원인이었다거나 같은 사건의 연장이라는 뜻은 아니다. 무관한 사건이 우연히 같은 상자 안에 났어도
 * 적중으로 센다 — 오탐을 0으로 만든다고 약속하지 않고, 확인할 수 있는 세 조건으로 좁힌 것이다.
 *
 * 정직한 집계
 *  - 적중률의 분모는 「채점이 끝난 경보」(hits + misses)다. pending 은 분모에서 뺀다.
 *  - 채점 완료가 10건 미만이면 hitRate 는 null(sampleStatus "insufficient")이다.
 *    비율을 말하지 않는다 — 작은 표본의 100% 나 0% 는 그 자체로 거짓이다.
 *  - 10~29건은 "building"(참고용 비율과 95% Wilson 구간을 함께), 30건 이상 "ready".
 *
 * React·네트워크·저장소에 기대지 않는다. D1 읽기·쓰기는 `convergenceScoringStore` 가 맡는다.
 */

import { textHasKeyword } from "@/lib/keywordMatch";
import { wilsonInterval } from "@/lib/verdictAccuracy";

/* ── 상수 ─────────────────────────────────────────────────────── */

/** 경보 뒤 실제 사건을 찾는 창(시간) — 72시간 */
export const CONVERGENCE_SCORE_WINDOW_HOURS = 72;
/** 경보 권역 상자 밖으로 쳐 주는 거리(km) — 0이면 상자 안만 인정한다(v1은 600km였다) */
export const CONVERGENCE_SCORE_RADIUS_KM = 0;
/** 권역 상자가 없는 옛 기록에서만 쓰는 중심점 반경(km) */
export const CONVERGENCE_SCORE_CENTER_RADIUS_KM = 150;
/** 적중률을 말할 수 있는 최소 채점 완료 수 */
export const CONVERGENCE_MIN_SAMPLE_FOR_RATE = 10;
/** 표본이 어느 정도 모이면 「ready」로 본다 */
export const CONVERGENCE_READY_SAMPLE = 30;
/** 수집 실행 사이에 이만큼 벌어지면 그 사이는 수집이 끊긴 것으로 본다 — 10분 크론의 아홉 번(90분) */
export const CONVERGENCE_CAPTURE_MAX_GAP_MS = 90 * 60_000;
/** 채점 규칙 판 — 규칙을 바꾸면 올린다 */
export const CONVERGENCE_SCORING_ALGO_VERSION = "conv-score-v3";
/** 같은 화약고 수렴 경보를 한 건으로 묶는 버킷(6시간 — 전선 수렴 Flash 쿨다운과 같은 값) */
export const CONVERGENCE_ALERT_BUCKET_MS = 6 * 3_600_000;

/* ── 타입 ─────────────────────────────────────────────────────── */

export type ConvergenceAlertCenter = { lat: number; lng: number };

export type ConvergenceAlertBounds = {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

export type ConvergenceAlertInput = {
  id: string;
  /** epoch ms(또는 초) · ISO 문자열 */
  triggeredAt: number | string;
  center?: ConvergenceAlertCenter | null;
  bounds?: ConvergenceAlertBounds | null;
  /** 화약고가 상자를 여러 개 가질 때(사헬·그린란드/GIUK) 전부. 없으면 `bounds` 하나만 쓴다 */
  boxes?: readonly ConvergenceAlertBounds[] | null;
  /** 화약고 키워드(소문자). 뉴스 사건의 주제 조건에 쓴다 */
  keywords?: readonly string[] | null;
  axes?: readonly string[];
  flashpointId?: string | null;
};

export type FollowupEventInput = {
  id?: string | null;
  timestamp: number | string;
  lat?: number | null;
  lng?: number | null;
  title: string;
  /** 1 = 1차 공식·Tier 1 매체 */
  sourceTier?: number | string | null;
  /** true · "confirmed" · "verified" */
  verified?: boolean | string | null;
  confirmed?: boolean | null;
  source?: string | null;
  url?: string | null;
  /** 실제 타격·피습(kinetic)인지 훈련·발사 같은 무력 시위(show-of-force)인지. 비우면 kinetic */
  kind?: FollowupKind | null;
  /**
   * 있으면 「본문에서 장소를 읽어 좌표를 붙인 사건」이라는 뜻이고, 이 글에 경보 화약고의 키워드가
   * 있어야 적중으로 센다. 공식 좌표를 주는 사건(UKMTO)은 비워 둔다.
   */
  topicText?: string | null;
};

/** 후속 사건의 종류 — 실제 타격·피습은 kinetic, 훈련·미사일 발사 같은 무력 시위는 show-of-force */
export type FollowupKind = "kinetic" | "show-of-force";

/**
 * hit · miss · pending 은 규칙대로, unscored 는 사건 수집이 그 경보의 72시간 창을 덮지 못해 채점하지 않은 것이다.
 * unscored 는 적중률의 분자·분모에 들어가지 않는다(못 찾은 것을 미적중으로 세지 않는다).
 */
export type ConvergenceAlertState = "hit" | "miss" | "pending" | "unscored";

export type ConvergenceMatchedEvent = {
  id: string | null;
  kind: FollowupKind;
  title: string;
  at: number;
  distanceKm: number;
  source: string | null;
  url: string | null;
};

export type ConvergenceAlertScore = {
  id: string;
  flashpointId: string | null;
  triggeredAt: number;
  state: ConvergenceAlertState;
  axes: string[];
  /** hit 일 때 근거가 된 사건 */
  matchedEvent: ConvergenceMatchedEvent | null;
  /** 경보 시각부터 경과한 시간(시간 단위, 소수 둘째 자리까지) */
  elapsedHours: number;
  windowHours: number;
  radiusKm: number;
};

export type ConvergenceSampleStatus = "insufficient" | "building" | "ready";

export type ConvergenceAccuracySummary = {
  /** 채점을 시도한 경보 전체 (hits + misses + pending) */
  totalEvaluated: number;
  hits: number;
  /** 적중 중 실제 타격·피습이 근거인 것 */
  hitsKinetic: number;
  /** 적중 중 훈련·미사일 발사 같은 무력 시위가 근거인 것 */
  hitsShowOfForce: number;
  misses: number;
  pending: number;
  /** 사건 수집이 72시간 창을 덮지 못해 채점하지 않은 경보 — 분자·분모에서 뺀다 */
  unscored: number;
  /** 채점 완료 = hits + misses — 적중률의 분모 */
  resolved: number;
  /** resolved 가 minSampleForRate 미만이면 null */
  hitRate: number | null;
  /** 적중률의 95% Wilson 구간 (hitRate 가 null 이면 null) */
  hitInterval: [number, number] | null;
  sampleStatus: ConvergenceSampleStatus;
  minSampleForRate: number;
  readySample: number;
  windowHours: number;
  radiusKm: number;
};

export type ConvergenceAccuracyPayload = {
  ok: boolean;
  /** live = 경보 기록 있음 / collecting = 표만 있고 0건 / unavailable = 저장소를 못 읽음 */
  status: "live" | "collecting" | "unavailable";
  generatedAt: string;
  algoVersion: string;
  windowHours: number;
  radiusKm: number;
  minSampleForRate: number;
  summary: ConvergenceAccuracySummary;
  recent: ConvergenceAlertScore[];
  sources: {
    alertsRecorded: number;
    alertsScored: number;
    eventsConsidered: number;
    officialEvents: number;
    newsEvents: number;
    /** 사건 기록장에서 읽은 뉴스 사건 수 */
    loggedEvents: number;
    /** 사건 수집(크론)이 처음 돈 시각(ISO). 아직 없으면 null */
    captureSince: string | null;
    /** 기록장을 읽은 범위 안의 수집 실행 횟수 */
    captureRuns: number;
  };
  note: { ko: string; en: string };
};

/* ── 시각·좌표 도우미 ─────────────────────────────────────────── */

/** epoch ms 로 맞춘다. 1e11 미만 숫자는 초로 본다. 해석 불가면 null */
export function toEpochMs(value: number | string | null | undefined): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    return value >= 1e11 ? value : value * 1000;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

export function isValidLatLng(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

const EARTH_RADIUS_KM = 6_371.0088;

/** 두 지점 사이 대권 거리(km) */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** 범위 상자 정규화 — 숫자 네 개가 유한하고 순서가 맞을 때만 */
export function normalizeBounds(bounds: ConvergenceAlertBounds | null | undefined): ConvergenceAlertBounds | null {
  if (!bounds) return null;
  const { minLat, maxLat, minLng, maxLng } = bounds;
  for (const v of [minLat, maxLat, minLng, maxLng]) {
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
  }
  if (minLat > maxLat || minLng > maxLng) return null;
  if (minLat < -90 || maxLat > 90 || minLng < -180 || maxLng > 180) return null;
  return { minLat, maxLat, minLng, maxLng };
}

export type ConvergenceAlertGeometry = {
  center: ConvergenceAlertCenter;
  /** 첫 상자. 상자가 없으면 null */
  bounds: ConvergenceAlertBounds | null;
  /** 경보 권역 상자 전부(하나 이상이거나 비어 있다) */
  boxes: ConvergenceAlertBounds[];
};

/**
 * 경보의 중심·권역 — 상자는 `boxes`(여럿) 다음 `bounds`(하나) 순으로 쓴다.
 * 중심이 없으면 첫 상자의 한가운데를 쓴다. 중심도 상자도 없으면 null.
 */
export function resolveAlertGeometry(
  alert: Pick<ConvergenceAlertInput, "center" | "bounds" | "boxes">,
): ConvergenceAlertGeometry | null {
  const boxes: ConvergenceAlertBounds[] = [];
  for (const candidate of [...(alert.boxes ?? []), alert.bounds]) {
    const box = normalizeBounds(candidate);
    if (box && !boxes.some((b) => b.minLat === box.minLat && b.maxLat === box.maxLat && b.minLng === box.minLng && b.maxLng === box.maxLng)) {
      boxes.push(box);
    }
  }
  const first = boxes[0] ?? null;
  if (alert.center && isValidLatLng(alert.center.lat, alert.center.lng)) {
    return { center: { lat: alert.center.lat, lng: alert.center.lng }, bounds: first, boxes };
  }
  if (first) {
    return {
      center: {
        lat: (first.minLat + first.maxLat) / 2,
        lng: (first.minLng + first.maxLng) / 2,
      },
      bounds: first,
      boxes,
    };
  }
  return null;
}

function distanceToBoxKm(box: ConvergenceAlertBounds, lat: number, lng: number): number {
  if (lat >= box.minLat && lat <= box.maxLat && lng >= box.minLng && lng <= box.maxLng) return 0;
  const clampedLat = Math.min(box.maxLat, Math.max(box.minLat, lat));
  const clampedLng = Math.min(box.maxLng, Math.max(box.minLng, lng));
  return haversineKm(lat, lng, clampedLat, clampedLng);
}

/** 경보 권역에서 사건 지점까지의 거리(km). 상자 안이면 0, 상자가 여럿이면 가장 가까운 상자, 상자가 없으면 중심점 기준 */
export function distanceToAlertKm(geometry: ConvergenceAlertGeometry, lat: number, lng: number): number {
  if (geometry.boxes.length === 0) {
    return haversineKm(lat, lng, geometry.center.lat, geometry.center.lng);
  }
  let best = Number.POSITIVE_INFINITY;
  for (const box of geometry.boxes) {
    const d = distanceToBoxKm(box, lat, lng);
    if (d < best) best = d;
    if (best === 0) break;
  }
  return best;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/* ── 사건 자격 ────────────────────────────────────────────────── */

/**
 * 「1차 공식 또는 검증된(confirmed/tier1) 사건」인가.
 *  - sourceTier 1 (숫자 1 · "1" · "tier1" · "T1")
 *  - verified true / "confirmed" / "verified"
 *  - confirmed true
 * 그 밖(Tier 2·3, 미확인, 값 없음)은 자격 없다.
 */
export function isVerifiedFollowup(event: Pick<FollowupEventInput, "sourceTier" | "verified" | "confirmed">): boolean {
  const tier = event.sourceTier;
  if (tier === 1) return true;
  if (typeof tier === "string") {
    const t = tier.trim().toLowerCase();
    if (t === "1" || t === "tier1" || t === "tier-1" || t === "t1") return true;
  }
  if (event.verified === true) return true;
  if (typeof event.verified === "string") {
    const v = event.verified.trim().toLowerCase();
    if (v === "confirmed" || v === "verified" || v === "true") return true;
  }
  if (event.confirmed === true) return true;
  return false;
}

/* ── 채점 ─────────────────────────────────────────────────────── */

/**
 * 사건이 경보의 주제(화약고)와 맞는가. `topicText`가 없는 사건(공식 좌표를 주는 UKMTO)은 조건이 없고,
 * 있으면 경보에 키워드가 있어야 하며 그 키워드가 글에 걸려야 한다. 키워드를 모르면 통과시키지 않는다.
 */
export function eventMatchesAlertTopic(
  event: Pick<FollowupEventInput, "topicText">,
  keywords: readonly string[] | null | undefined,
): boolean {
  if (event.topicText == null) return true;
  if (!keywords || keywords.length === 0) return false;
  return textHasKeyword(event.topicText, keywords) !== null;
}

export type ConvergenceScoreOptions = {
  windowHours?: number;
  /** 권역 상자 밖으로 쳐 주는 거리(km). 기본 0 — 상자 안만 */
  radiusKm?: number;
  /** 상자가 없는 옛 기록의 중심점 반경(km) */
  centerRadiusKm?: number;
  /**
   * 72시간이 지난 뒤 미적중을 확정하기까지 더 기다리는 시간(ms). 마지막 수집이 창 끝 직전 사건을 담을 때까지
   * 기다리려는 것이다. 기다리는 동안은 pending. 기본 0.
   */
  missGraceMs?: number;
};

/**
 * 경보 하나를 채점한다. 좌표·시각이 깨진 경보는 null(집계에서 뺀다 — 0으로 뭉개지 않는다).
 */
export function scoreConvergenceAlert(
  alert: ConvergenceAlertInput,
  events: readonly FollowupEventInput[],
  now: number,
  options: ConvergenceScoreOptions = {},
): ConvergenceAlertScore | null {
  const windowHours = options.windowHours ?? CONVERGENCE_SCORE_WINDOW_HOURS;
  const radiusKm = options.radiusKm ?? CONVERGENCE_SCORE_RADIUS_KM;
  const triggeredAt = toEpochMs(alert.triggeredAt);
  const geometry = resolveAlertGeometry(alert);
  if (triggeredAt == null || !geometry) return null;

  const windowMs = windowHours * 3_600_000;
  const deadline = triggeredAt + windowMs;
  // 권역 상자가 있으면 그 밖 여유(기본 0), 상자가 없는 옛 기록만 중심점 반경을 쓴다
  const allowedKm =
    geometry.boxes.length > 0 ? radiusKm : (options.centerRadiusKm ?? CONVERGENCE_SCORE_CENTER_RADIUS_KM);

  type Candidate = { event: FollowupEventInput; at: number; distanceKm: number; dtMs: number };
  const bestByKind: Record<FollowupKind, Candidate | null> = { kinetic: null, "show-of-force": null };
  for (const event of events) {
    if (!isVerifiedFollowup(event)) continue;
    const at = toEpochMs(event.timestamp);
    if (at == null) continue;
    const dtMs = at - triggeredAt;
    if (!(dtMs > 0) || dtMs > windowMs) continue;
    if (!isValidLatLng(event.lat, event.lng)) continue;
    const eventLat: number = event.lat;
    const eventLng = event.lng as number;
    const distanceKm = distanceToAlertKm(geometry, eventLat, eventLng);
    if (distanceKm > allowedKm) continue;
    if (!eventMatchesAlertTopic(event, alert.keywords)) continue;
    const kind: FollowupKind = event.kind === "show-of-force" ? "show-of-force" : "kinetic";
    const current = bestByKind[kind];
    if (
      !current ||
      dtMs < current.dtMs ||
      (dtMs === current.dtMs && distanceKm < current.distanceKm)
    ) {
      bestByKind[kind] = { event, at, distanceKm, dtMs };
    }
  }
  // 실제 타격·피습이 있으면 그것을 근거로, 없으면 가장 이른 무력 시위를 근거로 남긴다
  const best = bestByKind.kinetic ?? bestByKind["show-of-force"];
  const bestKind: FollowupKind = bestByKind.kinetic ? "kinetic" : "show-of-force";

  let state: ConvergenceAlertState;
  if (best) state = "hit";
  else if (now >= deadline + Math.max(0, options.missGraceMs ?? 0)) state = "miss";
  else state = "pending";

  const axes = Array.isArray(alert.axes)
    ? alert.axes.filter((axis): axis is string => typeof axis === "string").slice(0, 12)
    : [];

  return {
    id: alert.id,
    flashpointId: alert.flashpointId ?? null,
    triggeredAt,
    state,
    axes,
    matchedEvent: best
      ? {
          id: best.event.id ?? null,
          kind: bestKind,
          title: best.event.title,
          at: best.at,
          distanceKm: round2(best.distanceKm),
          source: best.event.source ?? null,
          url: best.event.url ?? null,
        }
      : null,
    elapsedHours: round2(Math.max(0, now - triggeredAt) / 3_600_000),
    windowHours,
    radiusKm,
  };
}

/**
 * 사건 수집(크론)이 경보의 72시간 창을 빠짐없이 덮었는가.
 *
 * 수집 실행 시각(`runs`, 오름차순)이 창 시작 뒤 `maxGapMs` 안에 처음 있고, 이어서 실행 사이가 `maxGapMs`를
 * 넘게 벌어지지 않아야 한다. 창 끝은 「지금 − maxGapMs」까지만 본다 — 마지막 수집이 아직 오지 않은 최근 구간은
 * 확인할 수 없어서다. 그 구간이 비어 있으면(경보가 막 울렸다) 아직 어긋난 것이 없으니 true다.
 * 수집 기록이 하나도 없으면 false다(수집이 시작되기 전 경보는 사건을 쌓아 둔 적이 없다).
 */
export function captureCoversWindow(
  runs: readonly number[],
  startMs: number,
  endMs: number,
  nowMs: number,
  maxGapMs: number = CONVERGENCE_CAPTURE_MAX_GAP_MS,
): boolean {
  if (runs.length === 0) return false;
  const until = Math.min(endMs, nowMs - maxGapMs);
  if (until < startMs) {
    // 확인할 구간이 없다. 그래도 수집이 경보보다 먼저 시작돼 있어야 한다(경보 뒤에 시작한 수집은 앞부분을 못 담는다)
    return runs[0]! <= startMs + maxGapMs;
  }
  let cursor = startMs;
  let i = 0;
  for (;;) {
    while (i < runs.length && runs[i]! < cursor) i += 1;
    if (i >= runs.length) return false;
    const run = runs[i]!;
    if (run - cursor > maxGapMs) return false;
    if (run >= until) return true;
    cursor = run + 1;
  }
}

/** 채점 완료 수(resolved)로 표본 상태를 가른다 */
export function convergenceSampleStatusFor(resolved: number): ConvergenceSampleStatus {
  if (resolved < CONVERGENCE_MIN_SAMPLE_FOR_RATE) return "insufficient";
  if (resolved < CONVERGENCE_READY_SAMPLE) return "building";
  return "ready";
}

/** 채점 결과 목록 → 정직한 집계 */
export function summarizeConvergenceCases(
  cases: readonly ConvergenceAlertScore[],
  options: ConvergenceScoreOptions = {},
): ConvergenceAccuracySummary {
  const windowHours = options.windowHours ?? CONVERGENCE_SCORE_WINDOW_HOURS;
  const radiusKm = options.radiusKm ?? CONVERGENCE_SCORE_RADIUS_KM;
  let hits = 0;
  let hitsKinetic = 0;
  let hitsShowOfForce = 0;
  let misses = 0;
  let pending = 0;
  let unscored = 0;
  for (const c of cases) {
    if (c.state === "hit") {
      hits += 1;
      if (c.matchedEvent?.kind === "show-of-force") hitsShowOfForce += 1;
      else hitsKinetic += 1;
    } else if (c.state === "miss") misses += 1;
    else if (c.state === "unscored") unscored += 1;
    else pending += 1;
  }
  const resolved = hits + misses;
  const sampleStatus = convergenceSampleStatusFor(resolved);
  const hitRate = resolved >= CONVERGENCE_MIN_SAMPLE_FOR_RATE && resolved > 0 ? hits / resolved : null;
  return {
    totalEvaluated: cases.length,
    hits,
    hitsKinetic,
    hitsShowOfForce,
    misses,
    pending,
    unscored,
    resolved,
    hitRate: hitRate == null ? null : Math.round(hitRate * 10_000) / 10_000,
    hitInterval: hitRate == null ? null : wilsonInterval(hits, resolved),
    sampleStatus,
    minSampleForRate: CONVERGENCE_MIN_SAMPLE_FOR_RATE,
    readySample: CONVERGENCE_READY_SAMPLE,
    windowHours,
    radiusKm,
  };
}

export function scoreConvergenceAlerts(
  alerts: readonly ConvergenceAlertInput[],
  events: readonly FollowupEventInput[],
  now: number,
  options: ConvergenceScoreOptions = {},
): { cases: ConvergenceAlertScore[]; summary: ConvergenceAccuracySummary } {
  const cases: ConvergenceAlertScore[] = [];
  for (const alert of alerts) {
    const scored = scoreConvergenceAlert(alert, events, now, options);
    if (scored) cases.push(scored);
  }
  cases.sort((a, b) => b.triggeredAt - a.triggeredAt || a.id.localeCompare(b.id));
  return { cases, summary: summarizeConvergenceCases(cases, options) };
}

/* ── 응답 모델 ────────────────────────────────────────────────── */

export const CONVERGENCE_ACCURACY_NOTE = {
  ko: "수렴 경보가 울린 뒤 72시간 안에, 경보가 가리킨 권역(지도 상자) 안에서 1차 공식 또는 확인된(confirmed·Tier 1) 실제 사건이 잡히면 적중, 72시간이 지나도록 없으면 미적중으로 셉니다. 권역 밖은 아무리 가까워도 세지 않습니다. 뉴스 사건은 제목에 그 권역의 키워드가 있어야 하고, 해상 사건(UKMTO)은 피습·나포 유형만 셉니다. 근거는 실제 타격·피습을 먼저 쓰고, 없으면 훈련·미사일 발사 같은 무력 시위를 쓰며, 적중 안에서 두 종류를 따로 셉니다. 무력 시위는 경보를 일으킨 활동을 다시 보도한 것일 수 있습니다. 적중은 같은 권역·같은 주제에서 사건이 났다는 기록이며 경보가 그 원인이라는 판정은 아닙니다. 사건 수집(10분 간격)이 경보의 72시간 창을 빠짐없이 덮지 못한 경보는 미채점으로 두고 적중률의 분자·분모에서 뺍니다. 아직 72시간이 지나지 않은 경보는 대기로 두고 분모에서 뺍니다. 채점이 끝난 경보가 10건 미만이면 적중률을 표시하지 않습니다. 규칙은 2027-01-02에 v2(권역 안만)와 v3(사건 수집 범위)로 바뀌었고, 그 전 기록도 새 규칙으로 다시 검증합니다.",
  en: "A convergence alert counts as a hit when an official or confirmed (Tier 1) real event appears inside the alert's own zone (its map box) within 72 hours; it counts as a miss when 72 hours pass with none. Events outside the zone do not count, however close. A news event must carry the zone's keywords in its headline, and maritime events (UKMTO) count only as attacks or seizures. Real strikes and attacks are used as the evidence first; if there are none, a show of force such as a drill or missile launch is used, and the two kinds are counted separately within the hits. A show of force may be a re-report of the very activity that triggered the alert. A hit records that something happened in the same zone on the same subject; it does not say the alert caused it. An alert whose 72-hour window our event capture (every 10 minutes) did not fully cover is left unscored and kept out of the rate's numerator and denominator. Alerts still inside the 72-hour window stay pending and out of the denominator. No hit rate is shown under 10 scored alerts. The rules changed on 2027-01-02 to v2 (zone only) and v3 (capture coverage), and earlier records are re-checked against them.",
} as const;

export const CONVERGENCE_ACCURACY_DEFAULT_LIMIT = 20;
export const CONVERGENCE_ACCURACY_MAX_RECENT = 50;

export function normalizeConvergenceAccuracyLimit(raw: unknown): number {
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number.parseInt(raw, 10) : NaN;
  if (!Number.isFinite(n) || n <= 0) return CONVERGENCE_ACCURACY_DEFAULT_LIMIT;
  return Math.min(Math.floor(n), CONVERGENCE_ACCURACY_MAX_RECENT);
}

export function emptyConvergenceSummary(
  options: ConvergenceScoreOptions = {},
): ConvergenceAccuracySummary {
  return summarizeConvergenceCases([], options);
}

export function buildConvergenceAccuracyPayload(options: {
  alertsRecorded: number;
  cases: readonly ConvergenceAlertScore[];
  eventsConsidered: number;
  officialEvents: number;
  newsEvents: number;
  loggedEvents?: number;
  captureSince?: number | null;
  captureRuns?: number;
  now: number;
  limit?: number;
}): ConvergenceAccuracyPayload {
  const limit = normalizeConvergenceAccuracyLimit(options.limit);
  const summary = summarizeConvergenceCases(options.cases);
  return {
    ok: true,
    status: options.alertsRecorded > 0 ? "live" : "collecting",
    generatedAt: new Date(options.now).toISOString(),
    algoVersion: CONVERGENCE_SCORING_ALGO_VERSION,
    windowHours: summary.windowHours,
    radiusKm: summary.radiusKm,
    minSampleForRate: summary.minSampleForRate,
    summary,
    recent: options.cases.slice(0, limit),
    sources: {
      alertsRecorded: options.alertsRecorded,
      alertsScored: options.cases.length,
      eventsConsidered: options.eventsConsidered,
      officialEvents: options.officialEvents,
      newsEvents: options.newsEvents,
      loggedEvents: options.loggedEvents ?? 0,
      captureSince:
        typeof options.captureSince === "number" && Number.isFinite(options.captureSince)
          ? new Date(options.captureSince).toISOString()
          : null,
      captureRuns: options.captureRuns ?? 0,
    },
    note: { ...CONVERGENCE_ACCURACY_NOTE },
  };
}

export function unavailableConvergenceAccuracy(now: number = Date.now()): ConvergenceAccuracyPayload {
  return {
    ok: false,
    status: "unavailable",
    generatedAt: new Date(now).toISOString(),
    algoVersion: CONVERGENCE_SCORING_ALGO_VERSION,
    windowHours: CONVERGENCE_SCORE_WINDOW_HOURS,
    radiusKm: CONVERGENCE_SCORE_RADIUS_KM,
    minSampleForRate: CONVERGENCE_MIN_SAMPLE_FOR_RATE,
    summary: emptyConvergenceSummary(),
    recent: [],
    sources: {
      alertsRecorded: 0,
      alertsScored: 0,
      eventsConsidered: 0,
      officialEvents: 0,
      newsEvents: 0,
      loggedEvents: 0,
      captureSince: null,
      captureRuns: 0,
    },
    note: { ...CONVERGENCE_ACCURACY_NOTE },
  };
}
