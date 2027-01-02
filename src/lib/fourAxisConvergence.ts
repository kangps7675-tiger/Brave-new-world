/**
 * 4축 독립 선행 신호 수렴 사다리 (Four-Axis Independent Convergence Ladder)
 *
 * 「몇 시 몇 분에 때린다」를 맞히는 예언기가 아니다. 서로 **독립적인 출처**에서 나온
 * 검증 가능한 신호 네 축이 같은 권역·최근 48시간 안에 동시에 켜졌는지만 센다.
 *
 *   축 1  diplomatic        외교·철수 공식 피드 (GOV.UK·미 국무부·외교부 여행경보 + 철수 문구)
 *   축 2  market-velocity   예측시장 확률 속도 (1h·6h·24h +%p, 보도보다 앞선 움직임)
 *   축 3  physical          물리적 전조 (UKMTO·NOTAM·군용기·AIS·수렴 경보 등 이미 수집 중인 자료)
 *   축 4  news-surge        독립 매체 다수 보도·공식 발표 교차 확인
 *
 * 사다리 (전부 결정론 — LLM 0회):
 *   NONE      활성 축 0~1개. 단일 축 소음은 조용히 지나간다.
 *   WATCH     서로 다른 2개 축이 활성. 또는 1개 축이라도 「단일 고위험」 공식 철수·여행금지 신호.
 *   ELEVATED  2개 축 + 그중 하나가 공식·물리 고위험 신호, 또는 3개 축 모두 보통 강도.
 *   IMMINENT  3개 이상 축 + 최소 하나는 외교(공식) 또는 물리 전조 축.
 *
 * 지키는 선
 *  - 확률·점수·예측 문구를 만들지 않는다. 단계 이름과 근거 목록(출처·시각·인용·URL)만 낸다.
 *  - 나라 이름으로 판정하지 않는다. 좌표(위·경도)와 시간 창만 쓴다.
 *  - 자료가 없거나 범위를 못 읽는 신호는 활성으로 세지 않는다(0으로 뭉개지도 않는다).
 *  - 순수 함수만 둔다(React·네트워크·저장소 없음).
 */

import { haversineKm } from "@/lib/convergenceScoring";

/** 수렴을 세는 시간 창(시간). 「최근 48시간」. */
export const FOUR_AXIS_WINDOW_HOURS = 48;
/**
 * 같은 권역으로 묶는 두 좌표 사이 대권 거리 상한(km).
 * 사람이 정한 시작값이다 — 페르시아만 연안(테헤란↔소하르 약 1,360km)은 한 권역으로 묶고,
 * 우크라이나↔이란처럼 떨어진 전장은 섞지 않는다.
 */
export const FOUR_AXIS_CLUSTER_RADIUS_KM = 1_500;
/** 시계 오차 허용 — 이보다 미래인 신호는 버린다. */
export const FOUR_AXIS_FUTURE_SKEW_MS = 15 * 60_000;

export const FOUR_AXIS_DISCLAIMER_KO = "독립 선행 신호 수렴 단계 (예측·확정 아님)";
export const FOUR_AXIS_DISCLAIMER_EN =
  "Independent precursor convergence stage (not a forecast or confirmation)";

export type FourAxisId = "diplomatic" | "market-velocity" | "physical" | "news-surge";

/** 축 순서 — 화면·근거 정렬에 그대로 쓴다. */
export const FOUR_AXIS_IDS: readonly FourAxisId[] = [
  "diplomatic",
  "market-velocity",
  "physical",
  "news-surge",
];

export type FourAxisLabel = { ko: string; en: string };

export const FOUR_AXIS_LABELS: Readonly<Record<FourAxisId, FourAxisLabel>> = {
  diplomatic: { ko: "외교·철수 공식", en: "Diplomatic · evacuation" },
  "market-velocity": { ko: "예측시장 속도", en: "Prediction-market velocity" },
  physical: { ko: "물리적 전조", en: "Physical precursor" },
  "news-surge": { ko: "다매체 보도", en: "Corroborated news surge" },
};

export const FOUR_AXIS_AXIS_NOTE: Readonly<Record<FourAxisId, FourAxisLabel>> = {
  diplomatic: {
    ko: "영국 FCDO·미 국무부·외교부가 공개 피드에 올린 대사관 직원 철수·원격 전환·여행금지 문구",
    en: "Embassy staff withdrawal, remote operations or do-not-travel wording on official UK/US/KR travel feeds",
  },
  "market-velocity": {
    ko: "확률의 절댓값이 아니라 1시간·6시간·24시간 동안 격화 방향으로 움직인 폭(%p)과 속도",
    en: "How far and how fast odds moved toward escalation over 1h, 6h and 24h — not the absolute probability",
  },
  physical: {
    ko: "UKMTO 해상 경보·군용기·항공·해상 등 이미 수집 중인 물리 관측 신호",
    en: "UKMTO maritime warnings and other already-collected physical observations",
  },
  "news-surge": {
    ko: "서로 다른 1등급 매체 몇 곳이 같은 권역의 격화 소식을 보도했는지",
    en: "How many distinct tier-1 outlets reported escalation in the same zone",
  },
};

export type FourAxisSeverity = "low" | "moderate" | "high";

export type FourAxisSignal = {
  id: string;
  axis: FourAxisId;
  /** 축 안의 세부 종류 — 예: diplomatic: embassy-evacuation · level-4-travel-ban · level-3-advisory */
  subtype?: string;
  lat: number;
  lng: number;
  /** ISO 8601 — 자료 출처가 밝힌 시각 */
  at: string;
  severity: FourAxisSeverity;
  sourceName: string;
  sourceUrl: string | null;
  /** 출처가 실제로 적은 문구 — 지어내지 않는다 */
  evidenceQuote: string;
  /** 화면 언어가 en일 때 함께 보여 줄 원문(번역이 아닌 원어 표기가 따로 있을 때만) */
  evidenceQuoteEn?: string;
  detailKo?: string;
  detailEn?: string;
  /** 계산 근거(예: 1h·6h·24h 확률 변화). 화면·백테스트가 그대로 펼쳐 보인다 */
  meta?: Readonly<Record<string, string | number | boolean | null>>;
};

export type FourAxisStage = "NONE" | "WATCH" | "ELEVATED" | "IMMINENT";

export const FOUR_AXIS_STAGE_RANK: Readonly<Record<FourAxisStage, number>> = {
  NONE: 0,
  WATCH: 1,
  ELEVATED: 2,
  IMMINENT: 3,
};

export const FOUR_AXIS_STAGE_LABELS: Readonly<Record<FourAxisStage, FourAxisLabel>> = {
  NONE: { ko: "없음", en: "NONE" },
  WATCH: { ko: "주시", en: "WATCH" },
  ELEVATED: { ko: "경계", en: "ELEVATED" },
  IMMINENT: { ko: "수렴 임박", en: "IMMINENT" },
};

export type FourAxisStageReason =
  | "single-high-risk"
  | "two-axes"
  | "two-axes-high-official-or-physical"
  | "three-axes-moderate"
  | "three-axes-with-official-or-physical";

export const FOUR_AXIS_REASON_NOTE: Readonly<Record<FourAxisStageReason, FourAxisLabel>> = {
  "single-high-risk": {
    ko: "단일 고위험 신호 — 다른 축 없이 공식 철수·여행금지 하나만으로 주시",
    en: "Single high-risk signal — official evacuation or do-not-travel alone puts this on watch",
  },
  "two-axes": {
    ko: "서로 다른 2개 축 활성",
    en: "Two distinct axes active",
  },
  "two-axes-high-official-or-physical": {
    ko: "2개 축 + 공식·물리 고위험 신호",
    en: "Two axes including a high-severity official or physical signal",
  },
  "three-axes-moderate": {
    ko: "3개 축 활성(보통 강도)",
    en: "Three axes active at moderate severity",
  },
  "three-axes-with-official-or-physical": {
    ko: "3개 이상 축 + 외교(공식) 또는 물리 전조 축",
    en: "Three or more axes including a diplomatic (official) or physical precursor axis",
  },
};

/** 단일 축이라도 WATCH로 올리는 고위험 외교 세부 종류. */
export const FOUR_AXIS_SINGLE_HIGH_RISK_SUBTYPES: readonly string[] = [
  "embassy-evacuation",
  "embassy-remote-ops",
  "level-4-travel-ban",
];

export type FourAxisCluster = {
  /** 중심 좌표가 속한 10도 격자 칸 — 나라 이름 대신 쓰는 위치 표기 */
  cellId: string;
  centerLat: number;
  centerLng: number;
  stage: Exclude<FourAxisStage, "NONE">;
  reason: FourAxisStageReason;
  /** 2개 축 이상 없이 단일 고위험 외교 신호만으로 WATCH인가 */
  singleHighRisk: boolean;
  /** 활성 축 수(0~4) — 같은 축 신호가 여러 건이어도 1로 센다 */
  axisCount: number;
  axes: readonly FourAxisId[];
  /** 근거 전체 — 최신순. 출처·시각·인용·원문 주소가 붙는다 */
  evidence: readonly FourAxisSignal[];
};

export type FourAxisEvaluation = {
  generatedAt: number;
  windowHours: number;
  radiusKm: number;
  /** NONE을 뺀 경보 클러스터 — 높은 단계 → 축 많은 순 */
  clusters: readonly FourAxisCluster[];
  /** 활성 축이 1개 이하로 조용히 지나간 클러스터 수 */
  silentClusterCount: number;
  /** 창 안에서 실제로 쓴 신호 수 */
  activeSignalCount: number;
  /** 형식이 깨졌거나 시각·좌표가 없는 신호 — 세지 않는다 */
  ignoredSignals: readonly string[];
  disclaimer: FourAxisLabel;
};

/** 위·경도를 10도 격자 칸 이름으로. 나라 이름을 쓰지 않고 같은 칸인지만 본다. */
export function fourAxisGeoCell(lat: number, lng: number): string {
  const latBand = Math.floor(lat / 10) * 10;
  const lngBand = Math.floor(lng / 10) * 10;
  const ns = latBand >= 0 ? "n" : "s";
  const ew = lngBand >= 0 ? "e" : "w";
  return `${ns}${String(Math.abs(latBand)).padStart(2, "0")}${ew}${String(Math.abs(lngBand)).padStart(3, "0")}`;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function isFourAxisId(v: unknown): v is FourAxisId {
  return typeof v === "string" && (FOUR_AXIS_IDS as readonly string[]).includes(v);
}

function isSeverity(v: unknown): v is FourAxisSeverity {
  return v === "low" || v === "moderate" || v === "high";
}

type ValidSignal = {
  signal: FourAxisSignal;
  atMs: number;
};

function validateSignal(signal: FourAxisSignal): { ok: true; value: ValidSignal } | { ok: false; id: string } {
  const id = typeof signal?.id === "string" && signal.id ? signal.id : "(id 없음)";
  if (!signal || typeof signal !== "object") return { ok: false, id };
  if (!isFourAxisId(signal.axis)) return { ok: false, id };
  if (!isSeverity(signal.severity)) return { ok: false, id };
  if (!isFiniteNum(signal.lat) || !isFiniteNum(signal.lng)) return { ok: false, id };
  if (signal.lat < -90 || signal.lat > 90 || signal.lng < -180 || signal.lng > 180) return { ok: false, id };
  const atMs = Date.parse(signal.at);
  if (!Number.isFinite(atMs)) return { ok: false, id };
  if (typeof signal.sourceName !== "string" || !signal.sourceName.trim()) return { ok: false, id };
  if (typeof signal.evidenceQuote !== "string" || !signal.evidenceQuote.trim()) return { ok: false, id };
  return { ok: true, value: { signal, atMs } };
}

function axisOrder(axes: readonly FourAxisId[]): FourAxisId[] {
  const set = new Set(axes);
  return FOUR_AXIS_IDS.filter((id) => set.has(id));
}

type StageDecision = {
  stage: FourAxisStage;
  reason: FourAxisStageReason | null;
  singleHighRisk: boolean;
};

function decideStage(axes: readonly FourAxisId[], clusterSignals: readonly FourAxisSignal[]): StageDecision {
  const official = clusterSignals.filter((s) => s.axis === "diplomatic");
  const physical = clusterSignals.filter((s) => s.axis === "physical");
  const hasOfficialOrPhysical = official.length > 0 || physical.length > 0;
  const highOfficialOrPhysical =
    official.some((s) => s.severity === "high") || physical.some((s) => s.severity === "high");

  if (axes.length >= 3 && hasOfficialOrPhysical) {
    return { stage: "IMMINENT", reason: "three-axes-with-official-or-physical", singleHighRisk: false };
  }
  if (axes.length >= 2 && highOfficialOrPhysical) {
    return { stage: "ELEVATED", reason: "two-axes-high-official-or-physical", singleHighRisk: false };
  }
  if (axes.length >= 3) {
    return { stage: "ELEVATED", reason: "three-axes-moderate", singleHighRisk: false };
  }
  if (axes.length >= 2) {
    return { stage: "WATCH", reason: "two-axes", singleHighRisk: false };
  }
  if (
    axes.length === 1 &&
    axes[0] === "diplomatic" &&
    official.some((s) => s.severity === "high" && FOUR_AXIS_SINGLE_HIGH_RISK_SUBTYPES.includes(s.subtype ?? ""))
  ) {
    return { stage: "WATCH", reason: "single-high-risk", singleHighRisk: true };
  }
  return { stage: "NONE", reason: null, singleHighRisk: false };
}

type UnionFind = {
  find: (i: number) => number;
  union: (a: number, b: number) => void;
};

function makeUnionFind(n: number): UnionFind {
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => {
    let root = i;
    while (parent[root] !== root) root = parent[root]!;
    let cur = i;
    while (parent[cur] !== cur) {
      const next = parent[cur]!;
      parent[cur] = root;
      cur = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    if (ra < rb) parent[rb] = ra;
    else parent[ra] = rb;
  };
  return { find, union };
}

function clusterSort(a: FourAxisCluster, b: FourAxisCluster): number {
  const rank = FOUR_AXIS_STAGE_RANK[b.stage] - FOUR_AXIS_STAGE_RANK[a.stage];
  if (rank !== 0) return rank;
  if (b.axisCount !== a.axisCount) return b.axisCount - a.axisCount;
  // 가장 최근 근거가 뒤에 있는 쪽을 먼저
  const aLatest = a.evidence[0] ? Date.parse(a.evidence[0].at) : 0;
  const bLatest = b.evidence[0] ? Date.parse(b.evidence[0].at) : 0;
  if (bLatest !== aLatest) return bLatest - aLatest;
  return a.cellId.localeCompare(b.cellId);
}

/**
 * 신호 목록을 좌표·시간 창으로 묶어 수렴 단계를 매긴다.
 * 「지금」 기준 [now − windowHours, now + 15분] 밖의 신호는 쓰지 않는다.
 */
export function evaluateFourAxisConvergence(
  signals: readonly FourAxisSignal[],
  options: { now?: number; windowHours?: number; radiusKm?: number } = {},
): FourAxisEvaluation {
  const now = isFiniteNum(options.now) ? options.now : Date.now();
  const windowHours = isFiniteNum(options.windowHours) && options.windowHours > 0 ? options.windowHours : FOUR_AXIS_WINDOW_HOURS;
  const radiusKm =
    isFiniteNum(options.radiusKm) && options.radiusKm > 0 ? options.radiusKm : FOUR_AXIS_CLUSTER_RADIUS_KM;
  const sinceMs = now - windowHours * 3_600_000;
  const untilMs = now + FOUR_AXIS_FUTURE_SKEW_MS;

  const valid: ValidSignal[] = [];
  const ignored: string[] = [];
  for (const signal of signals ?? []) {
    const checked = validateSignal(signal);
    if (!checked.ok) {
      ignored.push(checked.id);
      continue;
    }
    const { atMs } = checked.value;
    if (atMs < sinceMs || atMs > untilMs) continue;
    valid.push(checked.value);
  }

  const n = valid.length;
  if (n === 0) {
    return {
      generatedAt: now,
      windowHours,
      radiusKm,
      clusters: [],
      silentClusterCount: 0,
      activeSignalCount: 0,
      ignoredSignals: ignored,
      disclaimer: { ko: FOUR_AXIS_DISCLAIMER_KO, en: FOUR_AXIS_DISCLAIMER_EN },
    };
  }

  const uf = makeUnionFind(n);
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const a = valid[i]!.signal;
      const b = valid[j]!.signal;
      if (haversineKm(a.lat, a.lng, b.lat, b.lng) <= radiusKm) uf.union(i, j);
    }
  }

  const groups = new Map<number, ValidSignal[]>();
  for (let i = 0; i < n; i += 1) {
    const root = uf.find(i);
    const list = groups.get(root);
    if (list) list.push(valid[i]!);
    else groups.set(root, [valid[i]!]);
  }

  const clusters: FourAxisCluster[] = [];
  let silentClusterCount = 0;

  for (const members of groups.values()) {
    const clusterSignals = members
      .map((m) => m.signal)
      .sort((a, b) => {
        const diff = Date.parse(b.at) - Date.parse(a.at);
        if (diff !== 0) return diff;
        const ai = FOUR_AXIS_IDS.indexOf(a.axis);
        const bi = FOUR_AXIS_IDS.indexOf(b.axis);
        if (ai !== bi) return ai - bi;
        return a.id.localeCompare(b.id);
      });
    const axes = axisOrder(clusterSignals.map((s) => s.axis));
    const decision = decideStage(axes, clusterSignals);
    if (decision.stage === "NONE" || !decision.reason) {
      silentClusterCount += 1;
      continue;
    }
    const centerLat = members.reduce((sum, m) => sum + m.signal.lat, 0) / members.length;
    const centerLng = members.reduce((sum, m) => sum + m.signal.lng, 0) / members.length;
    clusters.push({
      cellId: fourAxisGeoCell(centerLat, centerLng),
      centerLat: Math.round(centerLat * 1000) / 1000,
      centerLng: Math.round(centerLng * 1000) / 1000,
      stage: decision.stage,
      reason: decision.reason,
      singleHighRisk: decision.singleHighRisk,
      axisCount: axes.length,
      axes,
      evidence: clusterSignals,
    });
  }

  clusters.sort(clusterSort);

  return {
    generatedAt: now,
    windowHours,
    radiusKm,
    clusters,
    silentClusterCount,
    activeSignalCount: n,
    ignoredSignals: ignored,
    disclaimer: { ko: FOUR_AXIS_DISCLAIMER_KO, en: FOUR_AXIS_DISCLAIMER_EN },
  };
}

/** 가장 높은 단계 — 클러스터가 없으면 NONE. */
export function highestFourAxisStage(evaluation: Pick<FourAxisEvaluation, "clusters">): FourAxisStage {
  let best: FourAxisStage = "NONE";
  for (const c of evaluation.clusters) {
    if (FOUR_AXIS_STAGE_RANK[c.stage] > FOUR_AXIS_STAGE_RANK[best]) best = c.stage;
  }
  return best;
}

/** 근거 한 줄 — 화면·로그가 그대로 쓴다. 「출처 · 시각 · 인용」. */
export function formatFourAxisEvidence(signal: FourAxisSignal, lang: "ko" | "en" = "ko"): string {
  const axis = FOUR_AXIS_LABELS[signal.axis];
  const label = lang === "ko" ? axis.ko : axis.en;
  const sourceText = lang === "en" ? signal.evidenceQuoteEn ?? signal.evidenceQuote : signal.evidenceQuote;
  const quote = sourceText.replace(/\s+/g, " ").trim();
  const clipped = quote.length > 200 ? `${quote.slice(0, 199).trimEnd()}…` : quote;
  return `[${label}] ${signal.sourceName} · ${signal.at} — “${clipped}”`;
}
