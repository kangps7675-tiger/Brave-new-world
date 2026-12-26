/**
 * BGP 인터넷 경로 이상 감지 — AS별 공지 프리픽스(v4·v6)와 RIS 피어 가시성을 현재와 기준선에서
 * 맞대어 급감·급증을 결정적으로 판정하는 순수 모듈과 RIPEstat 로더.
 *
 * 실접속 검증(2026-12-26, 무인증·무료):
 *  - `routing-history`(resource=AS<번호>&starttime=...): 200 · 0.7~2.4초 · AS3356 149KB / AS12389 445KB(48시간 창).
 *    응답에 `query_starttime`·`query_endtime`(8시간 스냅숏: 00·08·16 UTC), `latest_max_ff_peers`(전체 풀피드 RIS 피어),
 *    프리픽스별 `timelines[{starttime,endtime,full_peers_seeing}]`이 온다. 한 번의 호출로 현재와 과거를 같은 기준으로
 *    재구성할 수 있어 이걸 원천으로 쓴다.
 *  - `routing-status`(현재·무timestamp): 200 · 0.7~1.9초. 다만 `timestamp`를 주는 과거 조회는 실측 13~45초·타임아웃이
 *    나와 기준선 원천으로 쓰지 않았다(기준선을 지어내지 않는다).
 *  - Cloudflare Radar 공개 API(`api.cloudflare.com/client/v4/radar/bgp/...`)는 400("Missing X-Auth-Key,
 *    X-Auth-Email or Authorization headers") — 토큰이 필요해 넣지 않았다.
 *  - RIPEstat은 요청 IP당 동시 8요청 제한이라 로더는 한 번에 최대 6개씩만 보낸다.
 *
 * 국가·지역 하드코딩 없음 — 감시 대상은 AS 번호 목록이고 기본값·쿼리(`?asns=`)·환경변수
 * (`BGP_ANOMALY_ASNS`)로 누구든 넣고 뺄 수 있다. 판정은 개별 AS의 수치 변화만 계산하며
 * 원인(하이재킹·정전·경로 누출 등)은 판정하지 않는다.
 *
 * 라이선스: RIPEstat(RIPE NCC) 데이터는 약관 3.3에서 비상업 이용만 허용한다.
 * 재포장·재배포와 유료 서비스에 얹는 것은 RIPE NCC의 서면 허가가 필요하다(stat@ripe.net).
 */

export const BGP_ANOMALY_RIPESTAT_BASE = "https://stat.ripe.net/data";
export const BGP_ANOMALY_SOURCE_URL = "https://stat.ripe.net/data/routing-history/";
export const BGP_ANOMALY_ATTRIBUTION = "RIPE NCC (RIPEstat)";
export const BGP_ANOMALY_COMMERCIAL_NOTE =
  "RIPEstat 데이터는 비상업 이용만 허용한다(약관 3.3). 유료 티어에 얹기 전 RIPE NCC 서면 허가(stat@ripe.net)가 필요하다.";

/** 한 요청에서 감시하는 최대 AS 수 — RIPEstat 동시 요청 한도(8) 안에서 캐시 1건의 비용을 묶는다 */
export const BGP_ANOMALY_MAX_RESOURCES = 12;
export const BGP_ANOMALY_BASELINE_HOURS_DEFAULT = 24;
export const BGP_ANOMALY_BASELINE_HOURS_MIN = 6;
export const BGP_ANOMALY_BASELINE_HOURS_MAX = 168;

/**
 * 기본 감시 ASN 목록 — 국가 하드코딩이 아니라 네트워크 목록이다.
 * `?asns=ASxxxx,...` 쿼리나 `BGP_ANOMALY_ASNS` 환경변수로 통째로 바꿀 수 있다.
 */
export const BGP_ANOMALY_DEFAULT_ASNS: readonly string[] = [
  "AS3356", // Lumen — 미국·글로벌 백본
  "AS1299", // Arelion — 유럽·글로벌 백본
  "AS2914", // NTT — 일본·아시아 백본
  "AS4134", // China Telecom — 중국
  "AS12389", // Rostelecom — 러시아
  "AS7018", // AT&T — 미국
];

/**
 * 판정 기준 기본값.
 * 실측(2026-12-19~26, 6개 AS 하루 간격 표본): v4/v6 프리픽스 수는 하루 변동 ±0.3% 안팎(AS12389 3141→3132 같은 수준),
 * 가시성(평균 가시 피어 ÷ 전체 풀피드 피어)은 대부분 1.0에 가깝고 가끔 1~2피어 결손(0.6% 내외)이었다.
 * 그래서 3% 미만 변동은 신호로 보지 않고, 프리픽스는 개수 하한도 함께 본다.
 */
export const BGP_ANOMALY_DEFAULTS = {
  /** 기준선 프리픽스 수가 이보다 작으면 그 주소족은 비율이 들쭉날쭉해 판정하지 않는다 */
  minBaselinePrefixes: 5,
  /** 기준선 전체 풀피드 피어가 이보다 적으면 가시성 비율을 판정하지 않는다 */
  minBaselinePeers: 20,
  /** 기준선 스냅숏 최소 표본 수 */
  minBaselineSamples: 1,
  /** 공지 프리픽스 감소(%) — 음수. 이 값 이하이고 개수 하한도 넘으면 watch */
  watchPrefixDropPct: -3,
  /** 공지 프리픽스 감소(%) — 음수. 이 값 이하이고 개수 하한도 넘으면 anomaly */
  anomalyPrefixDropPct: -8,
  /** 비율이 커도 실제로 이만큼(개)은 줄어야 프리픽스 감소로 본다 */
  minPrefixDrop: 3,
  /** 공지 프리픽스 급증(%) — 경로 누출·하이재킹 의심 */
  watchPrefixSurgePct: 5,
  anomalyPrefixSurgePct: 15,
  minPrefixSurge: 5,
  /** 가시성 비율(보는 피어/전체 피어) 감소(%) — 음수 */
  watchVisibilityDropPct: -3,
  anomalyVisibilityDropPct: -10,
  /** 가시성 하락 시 '못 보는 피어 수'가 기준선보다 이만큼(개) 이상 늘어야 한다 */
  minVisibilityDeficitIncrease: 3,
} as const;

export type BgpAnomalyOptions = {
  minBaselinePrefixes?: number;
  minBaselinePeers?: number;
  minBaselineSamples?: number;
  watchPrefixDropPct?: number;
  anomalyPrefixDropPct?: number;
  minPrefixDrop?: number;
  watchPrefixSurgePct?: number;
  anomalyPrefixSurgePct?: number;
  minPrefixSurge?: number;
  watchVisibilityDropPct?: number;
  anomalyVisibilityDropPct?: number;
  minVisibilityDeficitIncrease?: number;
};

export type ResolvedBgpAnomalyOptions = {
  [K in keyof typeof BGP_ANOMALY_DEFAULTS]: number;
};

/** RIPEstat `routing-history`에서 재구성한 AS 하나의 한 시점 스냅숏 */
export type BgpResourceSnapshot = {
  /** 정규화된 AS 번호 — "AS3356" */
  resource: string;
  /** 스냅숏 시각(UTC ISO) — 현재는 `query_endtime`, 기준선은 그에서 baselineHours 전 */
  observedAt: string | null;
  /** 공지 IPv4 프리픽스 수 */
  announcedPrefixesV4: number | null;
  /** 공지 IPv6 프리픽스 수 */
  announcedPrefixesV6: number | null;
  /**
   * 그 시각 활성 프리픽스들의 `full_peers_seeing` 평균 — RIS 풀피드 피어 중 이 AS의 경로를 보는 피어 수
   * (프리픽스 하나가 안 보이면 그만큼 빠지므로 부분 가시성 하락에도 반응한다)
   */
  visibilityV4: number | null;
  /** 전체 풀피드 RIS 피어 수 (`latest_max_ff_peers.v4`) */
  visibilityTotalV4: number | null;
  visibilityV6: number | null;
  visibilityTotalV6: number | null;
  observedNeighbours?: number | null;
};

export type BgpAnomalySeverity = "watch" | "anomaly";

export type BgpAnomalyFindingCode =
  | "prefix_drop_v4"
  | "prefix_drop_v6"
  | "prefix_surge_v4"
  | "prefix_surge_v6"
  | "visibility_drop_v4"
  | "visibility_drop_v6";

export type BgpAnomalyFinding = {
  code: BgpAnomalyFindingCode;
  severity: BgpAnomalySeverity;
  /** 기준선 대비 변동률(%). 음수 = 감소 */
  pct: number;
  /** 기준선 대비 절대 변동. 프리픽스는 개수, 가시성은 못 보는 피어 수의 증가 */
  delta: number;
};

export type BgpAnomalyStatus = "insufficient_history" | "normal" | "watch" | "anomaly";

export type BgpFamily = { v4: number | null; v6: number | null };

export type BgpResourceAssessment = {
  resource: string;
  status: BgpAnomalyStatus;
  /** 판정하지 못한 이유 코드 — insufficient_history일 때 채운다 */
  reasons: string[];
  observedAt: string | null;
  baselineAt: string | null;
  baselineSamples: number;
  /** 기준선과 현재 관측의 간격(시간). 시각을 읽을 수 없으면 null */
  baselineHours: number | null;
  current: {
    announcedPrefixes: BgpFamily;
    visibilityRatio: BgpFamily;
    visibilityDeficit: BgpFamily;
  } | null;
  baseline: {
    announcedPrefixes: BgpFamily;
    visibilityRatio: BgpFamily;
    visibilityDeficit: BgpFamily;
  } | null;
  metrics: {
    /** 공지 프리픽스 변동률(%) — 음수 = 급감. 기준선 0·결측이면 null */
    announcedPrefixesDropPct: BgpFamily;
    announcedPrefixesDelta: BgpFamily;
    /** 가시성 비율 변동률(%) — 음수 = 하락 */
    visibilityDropPct: BgpFamily;
    /** 지금 못 보는 RIS 피어 수 (전체 − 보는 피어) */
    visibilityDeficit: BgpFamily;
    /** 못 보는 피어 수의 기준선 대비 증가분 */
    visibilityDeficitDelta: BgpFamily;
  };
  findings: BgpAnomalyFinding[];
};

export type BgpAnomalySummary = {
  status: BgpAnomalyStatus;
  total: number;
  anomaly: number;
  watch: number;
  normal: number;
  insufficientHistory: number;
};

export function resolveBgpAnomalyOptions(options: BgpAnomalyOptions = {}): ResolvedBgpAnomalyOptions {
  const pick = (value: number | undefined, fallback: number): number =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return {
    minBaselinePrefixes: pick(options.minBaselinePrefixes, BGP_ANOMALY_DEFAULTS.minBaselinePrefixes),
    minBaselinePeers: pick(options.minBaselinePeers, BGP_ANOMALY_DEFAULTS.minBaselinePeers),
    minBaselineSamples: Math.max(1, Math.floor(pick(options.minBaselineSamples, BGP_ANOMALY_DEFAULTS.minBaselineSamples))),
    watchPrefixDropPct: pick(options.watchPrefixDropPct, BGP_ANOMALY_DEFAULTS.watchPrefixDropPct),
    anomalyPrefixDropPct: pick(options.anomalyPrefixDropPct, BGP_ANOMALY_DEFAULTS.anomalyPrefixDropPct),
    minPrefixDrop: pick(options.minPrefixDrop, BGP_ANOMALY_DEFAULTS.minPrefixDrop),
    watchPrefixSurgePct: pick(options.watchPrefixSurgePct, BGP_ANOMALY_DEFAULTS.watchPrefixSurgePct),
    anomalyPrefixSurgePct: pick(options.anomalyPrefixSurgePct, BGP_ANOMALY_DEFAULTS.anomalyPrefixSurgePct),
    minPrefixSurge: pick(options.minPrefixSurge, BGP_ANOMALY_DEFAULTS.minPrefixSurge),
    watchVisibilityDropPct: pick(options.watchVisibilityDropPct, BGP_ANOMALY_DEFAULTS.watchVisibilityDropPct),
    anomalyVisibilityDropPct: pick(options.anomalyVisibilityDropPct, BGP_ANOMALY_DEFAULTS.anomalyVisibilityDropPct),
    minVisibilityDeficitIncrease: pick(
      options.minVisibilityDeficitIncrease,
      BGP_ANOMALY_DEFAULTS.minVisibilityDeficitIncrease,
    ),
  };
}

/** "AS3356" / "as3356" / " AS003356 " → "AS3356". 형식이 어긋나면 null (SSRF 가드) */
export function normalizeBgpResource(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const match = raw.trim().toUpperCase().match(/^AS(\d{1,10})$/);
  if (!match) return null;
  const n = Number(match[1]);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  return `AS${n}`;
}

/** 쉼표·공백으로 이어진 AS 목록 → 정규화·중복 제거. 형식 오류·상한 초과는 ignored로 돌려준다 */
export function parseBgpResourceList(raw: string | null | undefined): {
  resources: string[];
  ignored: string[];
} {
  const resources: string[] = [];
  const ignored: string[] = [];
  if (typeof raw !== "string") return { resources, ignored };
  const seen = new Set<string>();
  for (const token of raw.split(/[\s,;]+/)) {
    const trimmed = token.trim();
    if (!trimmed) continue;
    const normalized = normalizeBgpResource(trimmed);
    if (!normalized) {
      ignored.push(trimmed.slice(0, 32));
      continue;
    }
    if (seen.has(normalized)) continue;
    if (resources.length >= BGP_ANOMALY_MAX_RESOURCES) {
      ignored.push(trimmed.slice(0, 32));
      continue;
    }
    seen.add(normalized);
    resources.push(normalized);
  }
  return { resources, ignored };
}

/** 환경변수 `BGP_ANOMALY_ASNS` → 목록. 비어 있으면 빈 배열 */
export function parseBgpAnomalyEnvList(raw: string | null | undefined): string[] {
  return parseBgpResourceList(raw ?? "").resources;
}

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function nonNegative(value: unknown): number | null {
  const n = finiteNumber(value);
  if (n == null || n < 0) return null;
  return n;
}

/** RIPEstat 시각("2026-12-26T00:00:00", 타임존 없음 → UTC) → ms */
export function parseRipeTimeMs(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(value);
  const ms = Date.parse(hasZone ? value : `${value}Z`);
  return Number.isFinite(ms) ? ms : null;
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** `routing-history` 요청 URL. starttime은 UTC ISO 문자열만 받는다 */
export function routingHistoryUrl(resource: string, startIso: string): string {
  const normalized = normalizeBgpResource(resource);
  if (!normalized) throw new Error("invalid_bgp_resource");
  const ms = Date.parse(startIso);
  if (!Number.isFinite(ms)) throw new Error("invalid_timestamp");
  const params = new URLSearchParams({
    resource: normalized,
    starttime: new Date(ms).toISOString().slice(0, 16),
  });
  return `${BGP_ANOMALY_RIPESTAT_BASE}/routing-history/data.json?${params.toString()}`;
}

export type RoutingHistoryWindow = {
  /** 응답의 query_starttime */
  startMs: number | null;
  /** 응답의 query_endtime — 현재 스냅숏 시각 */
  endMs: number | null;
  /** 전체 풀피드 RIS 피어 수 (v4/v6) */
  maxFullFeedPeers: { v4: number | null; v6: number | null };
};

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

/** `routing-history` 응답의 창(시작·끝)과 전체 피어 수. 형식이 어긋나면 null */
export function parseRoutingHistoryWindow(json: unknown): RoutingHistoryWindow | null {
  const root = recordOf(json);
  if (!root || root.status !== "ok") return null;
  const data = recordOf(root.data);
  if (!data) return null;
  const maxFf = recordOf(data.latest_max_ff_peers);
  const window: RoutingHistoryWindow = {
    startMs: parseRipeTimeMs(data.query_starttime),
    endMs: parseRipeTimeMs(data.query_endtime),
    maxFullFeedPeers: { v4: nonNegative(maxFf?.v4), v6: nonNegative(maxFf?.v6) },
  };
  if (window.endMs == null) return null;
  return window;
}

/**
 * `routing-history` JSON → 시각 `atMs`의 AS 스냅숏.
 * - 그 시각 타임라인이 덮는 프리픽스를 v4/v6로 센다(공지 프리픽스 수).
 * - 가시성은 그 시각 활성 프리픽스들의 `full_peers_seeing` 평균 — 부분 가시성 하락에도 반응한다.
 * - 전체 피어 수는 `latest_max_ff_peers`(최신 전체 풀피드 피어).
 * - 그 시각 활성 프리픽스가 하나도 없거나 응답이 ok가 아니면 null.
 */
export function parseRoutingHistorySnapshot(
  json: unknown,
  resource: string,
  atMs: number,
): BgpResourceSnapshot | null {
  const normalized = normalizeBgpResource(resource);
  const root = recordOf(json);
  if (!root || !normalized || root.status !== "ok" || !Number.isFinite(atMs)) return null;
  const data = recordOf(root.data);
  if (!data) return null;
  const byOrigin = data.by_origin;
  if (!Array.isArray(byOrigin)) return null;

  const asnDigits = normalized.slice(2);
  const originEntries = byOrigin
    .map((entry) => recordOf(entry))
    .filter((entry): entry is Record<string, unknown> => entry != null);

  let prefixesV4 = 0;
  let prefixesV6 = 0;
  const seeingV4: number[] = [];
  const seeingV6: number[] = [];

  for (const entry of originEntries) {
    const origin = entry.origin == null ? "" : String(entry.origin).replace(/^AS/i, "");
    if (origin !== asnDigits) continue;
    const prefixes = entry.prefixes;
    if (!Array.isArray(prefixes)) continue;
    for (const prefixRow of prefixes) {
      const p = recordOf(prefixRow);
      if (!p || typeof p.prefix !== "string") continue;
      const timelines = Array.isArray(p.timelines) ? p.timelines : [];
      // 그 시각을 덮는 타임라인 중 가장 늦게 시작한 것 = 그 시각의 상태.
      // 경계 시각에 앞 구간 [.., T] 과 다음 구간 [T, ..] 이 둘 다 덮으면 다음 구간을 고른다.
      let covering = false;
      let bestStart = -Infinity;
      let coveringFf: number | null = null;
      for (const timeline of timelines) {
        const t = recordOf(timeline);
        if (!t) continue;
        const start = parseRipeTimeMs(t.starttime);
        const end = parseRipeTimeMs(t.endtime);
        if (start == null || end == null) continue;
        if (start <= atMs && atMs <= end && start > bestStart) {
          covering = true;
          bestStart = start;
          coveringFf = nonNegative(t.full_peers_seeing);
        }
      }
      if (!covering) continue;
      const isV6 = p.prefix.includes(":");
      if (isV6) {
        prefixesV6 += 1;
        if (coveringFf != null) seeingV6.push(coveringFf);
      } else {
        prefixesV4 += 1;
        if (coveringFf != null) seeingV4.push(coveringFf);
      }
    }
  }

  if (prefixesV4 === 0 && prefixesV6 === 0) return null;

  const window = parseRoutingHistoryWindow(json);
  const meanV4 = mean(seeingV4);
  const meanV6 = mean(seeingV6);

  return {
    resource: normalized,
    observedAt: new Date(atMs).toISOString(),
    announcedPrefixesV4: prefixesV4,
    announcedPrefixesV6: prefixesV6,
    visibilityV4: meanV4 == null ? null : Math.round(meanV4 * 100) / 100,
    visibilityTotalV4: window?.maxFullFeedPeers.v4 ?? null,
    visibilityV6: meanV6 == null ? null : Math.round(meanV6 * 100) / 100,
    visibilityTotalV6: window?.maxFullFeedPeers.v6 ?? null,
    observedNeighbours: null,
  };
}

/* ── 순수 판정 ─────────────────────────────────────────── */

function visibilityRatio(seeing: number | null, total: number | null): number | null {
  if (seeing == null || total == null || total <= 0) return null;
  return Math.max(0, Math.min(1, seeing / total));
}

function visibilityDeficit(seeing: number | null, total: number | null): number | null {
  if (seeing == null || total == null || total <= 0) return null;
  return Math.max(0, total - seeing);
}

function observedMs(snapshot: { observedAt: string | null }): number {
  if (!snapshot.observedAt) return -Infinity;
  const ms = Date.parse(snapshot.observedAt);
  return Number.isFinite(ms) ? ms : -Infinity;
}

type BaselineAggregate = {
  samples: number;
  v4: number | null;
  v6: number | null;
  visibilityRatioV4: number | null;
  visibilityRatioV6: number | null;
  visibilityDeficitV4: number | null;
  visibilityDeficitV6: number | null;
  visibilityTotalV4: number | null;
  visibilityTotalV6: number | null;
  latestObservedAt: string | null;
};

function aggregateBaselines(snapshots: BgpResourceSnapshot[]): BaselineAggregate | null {
  if (snapshots.length === 0) return null;
  const v4: number[] = [];
  const v6: number[] = [];
  const ratioV4: number[] = [];
  const ratioV6: number[] = [];
  const deficitV4: number[] = [];
  const deficitV6: number[] = [];
  const totalV4: number[] = [];
  const totalV6: number[] = [];
  let samples = 0;
  let latest: { ms: number; iso: string | null } = { ms: -Infinity, iso: null };

  for (const s of snapshots) {
    const hasAny =
      s.announcedPrefixesV4 != null ||
      s.announcedPrefixesV6 != null ||
      s.visibilityV4 != null ||
      s.visibilityV6 != null;
    if (!hasAny) continue;
    samples += 1;
    if (s.announcedPrefixesV4 != null) v4.push(s.announcedPrefixesV4);
    if (s.announcedPrefixesV6 != null) v6.push(s.announcedPrefixesV6);
    const r4 = visibilityRatio(s.visibilityV4, s.visibilityTotalV4);
    const r6 = visibilityRatio(s.visibilityV6, s.visibilityTotalV6);
    const d4 = visibilityDeficit(s.visibilityV4, s.visibilityTotalV4);
    const d6 = visibilityDeficit(s.visibilityV6, s.visibilityTotalV6);
    if (r4 != null) ratioV4.push(r4);
    if (r6 != null) ratioV6.push(r6);
    if (d4 != null) deficitV4.push(d4);
    if (d6 != null) deficitV6.push(d6);
    if (s.visibilityTotalV4 != null) totalV4.push(s.visibilityTotalV4);
    if (s.visibilityTotalV6 != null) totalV6.push(s.visibilityTotalV6);
    const ms = observedMs(s);
    if (ms > latest.ms) latest = { ms, iso: s.observedAt };
  }

  if (samples === 0) return null;
  return {
    samples,
    v4: mean(v4),
    v6: mean(v6),
    visibilityRatioV4: mean(ratioV4),
    visibilityRatioV6: mean(ratioV6),
    visibilityDeficitV4: mean(deficitV4),
    visibilityDeficitV6: mean(deficitV6),
    visibilityTotalV4: mean(totalV4),
    visibilityTotalV6: mean(totalV6),
    latestObservedAt: latest.iso,
  };
}

type FamilyEvaluation = {
  dropPct: number | null;
  delta: number | null;
  evaluated: boolean;
  reason: string | null;
};

function evaluatePrefixFamily(
  current: number | null,
  baseline: number | null,
  opts: ResolvedBgpAnomalyOptions,
): FamilyEvaluation {
  if (current == null || baseline == null) {
    return { dropPct: null, delta: null, evaluated: false, reason: "missing_prefix_count" };
  }
  if (baseline < opts.minBaselinePrefixes) {
    return { dropPct: null, delta: null, evaluated: false, reason: "baseline_prefixes_too_small" };
  }
  const delta = current - baseline;
  const pct = (delta / baseline) * 100;
  return { dropPct: pct, delta, evaluated: true, reason: null };
}

function evaluateVisibilityFamily(
  current: { seeing: number | null; total: number | null },
  baseline: { ratio: number | null; deficit: number | null; total: number | null },
  opts: ResolvedBgpAnomalyOptions,
): { dropPct: number | null; deficitDelta: number | null; deficit: number | null; evaluated: boolean; reason: string | null } {
  const curRatio = visibilityRatio(current.seeing, current.total);
  const curDeficit = visibilityDeficit(current.seeing, current.total);
  if (curRatio == null || curDeficit == null || baseline.ratio == null || baseline.deficit == null) {
    return { dropPct: null, deficitDelta: null, deficit: curDeficit, evaluated: false, reason: "missing_visibility" };
  }
  if ((current.total ?? 0) < opts.minBaselinePeers || (baseline.total ?? 0) < opts.minBaselinePeers) {
    return { dropPct: null, deficitDelta: null, deficit: curDeficit, evaluated: false, reason: "baseline_peers_too_small" };
  }
  if (baseline.ratio <= 0) {
    return { dropPct: null, deficitDelta: null, deficit: curDeficit, evaluated: false, reason: "baseline_visibility_zero" };
  }
  const pct = ((curRatio - baseline.ratio) / baseline.ratio) * 100;
  return {
    dropPct: pct,
    deficitDelta: curDeficit - baseline.deficit,
    deficit: curDeficit,
    evaluated: true,
    reason: null,
  };
}

function classifyPrefixFinding(
  family: "v4" | "v6",
  evaluation: FamilyEvaluation,
  opts: ResolvedBgpAnomalyOptions,
): BgpAnomalyFinding[] {
  if (!evaluation.evaluated || evaluation.dropPct == null || evaluation.delta == null) return [];
  const out: BgpAnomalyFinding[] = [];
  const pct = evaluation.dropPct;
  const delta = evaluation.delta;

  if (pct <= opts.anomalyPrefixDropPct && delta <= -opts.minPrefixDrop) {
    out.push({ code: `prefix_drop_${family}`, severity: "anomaly", pct, delta });
  } else if (pct <= opts.watchPrefixDropPct && delta <= -opts.minPrefixDrop) {
    out.push({ code: `prefix_drop_${family}`, severity: "watch", pct, delta });
  }

  if (pct >= opts.anomalyPrefixSurgePct && delta >= opts.minPrefixSurge) {
    out.push({ code: `prefix_surge_${family}`, severity: "anomaly", pct, delta });
  } else if (pct >= opts.watchPrefixSurgePct && delta >= opts.minPrefixSurge) {
    out.push({ code: `prefix_surge_${family}`, severity: "watch", pct, delta });
  }
  return out;
}

function classifyVisibilityFinding(
  family: "v4" | "v6",
  evaluation: { dropPct: number | null; deficitDelta: number | null; evaluated: boolean },
  opts: ResolvedBgpAnomalyOptions,
): BgpAnomalyFinding[] {
  if (!evaluation.evaluated || evaluation.dropPct == null || evaluation.deficitDelta == null) return [];
  const pct = evaluation.dropPct;
  const delta = evaluation.deficitDelta;
  if (pct > 0) return [];
  if (delta < opts.minVisibilityDeficitIncrease) return [];
  if (pct <= opts.anomalyVisibilityDropPct) {
    return [{ code: `visibility_drop_${family}`, severity: "anomaly", pct, delta }];
  }
  if (pct <= opts.watchVisibilityDropPct) {
    return [{ code: `visibility_drop_${family}`, severity: "watch", pct, delta }];
  }
  return [];
}

/**
 * 현재 스냅숏과 기준선 스냅숏들을 AS별로 맞대어 이상 여부를 판정한다.
 *
 * - 같은 AS의 현재 스냅숏이 여러 개면 `observedAt`이 가장 늦은 것을 쓴다.
 * - 기준선 스냅숏이 여러 개면 각 수치의 평균을 기준선으로 쓴다(없는 항목은 빼고 평균).
 * - 기준선이 없거나 표본이 모자라면 판정하지 않고 `status: "insufficient_history"`.
 * - 기준선이 0이면 비율을 나누지 않고 null로 둔다(0 나누기 방지).
 * - 프리픽스 급감/급증과 가시성 급락 모두에 비율과 개수 하한을 함께 걸어 작은 AS의 잡음을 줄인다.
 */
export function detectBgpAnomalies(
  currentSnapshots: ReadonlyArray<BgpResourceSnapshot>,
  baselineSnapshots: ReadonlyArray<BgpResourceSnapshot>,
  options: BgpAnomalyOptions = {},
): BgpResourceAssessment[] {
  const opts = resolveBgpAnomalyOptions(options);

  const currentByResource = new Map<string, BgpResourceSnapshot>();
  const resourceOrder: string[] = [];
  const seenResources = new Set<string>();
  const remember = (resource: string) => {
    if (seenResources.has(resource)) return;
    seenResources.add(resource);
    resourceOrder.push(resource);
  };

  for (const snapshot of currentSnapshots) {
    const key = normalizeBgpResource(snapshot?.resource);
    if (!key) continue;
    remember(key);
    const existing = currentByResource.get(key) ?? null;
    if (!existing || observedMs(snapshot) >= observedMs(existing)) {
      currentByResource.set(key, snapshot);
    }
  }

  const baselinesByResource = new Map<string, BgpResourceSnapshot[]>();
  for (const snapshot of baselineSnapshots) {
    const key = normalizeBgpResource(snapshot?.resource);
    if (!key) continue;
    remember(key);
    const list = baselinesByResource.get(key) ?? [];
    list.push(snapshot);
    baselinesByResource.set(key, list);
  }

  const results: BgpResourceAssessment[] = [];

  for (const resource of resourceOrder) {
    const currentSnapshot = currentByResource.get(resource) ?? null;
    const baselineList = baselinesByResource.get(resource) ?? [];
    const baseline = aggregateBaselines(baselineList);
    const reasons: string[] = [];

    const emptyMetrics = {
      announcedPrefixesDropPct: { v4: null, v6: null },
      announcedPrefixesDelta: { v4: null, v6: null },
      visibilityDropPct: { v4: null, v6: null },
      visibilityDeficit: { v4: null, v6: null },
      visibilityDeficitDelta: { v4: null, v6: null },
    };

    if (!currentSnapshot) {
      reasons.push("no_current_snapshot");
    }
    if (!baseline || baseline.samples < opts.minBaselineSamples) {
      reasons.push("no_baseline_snapshot");
    }

    if (!currentSnapshot || !baseline || baseline.samples < opts.minBaselineSamples) {
      results.push({
        resource,
        status: "insufficient_history",
        reasons,
        observedAt: currentSnapshot?.observedAt ?? null,
        baselineAt: baseline?.latestObservedAt ?? null,
        baselineSamples: baseline?.samples ?? 0,
        baselineHours: null,
        current: currentSnapshot
          ? {
              announcedPrefixes: {
                v4: currentSnapshot.announcedPrefixesV4,
                v6: currentSnapshot.announcedPrefixesV6,
              },
              visibilityRatio: {
                v4: visibilityRatio(currentSnapshot.visibilityV4, currentSnapshot.visibilityTotalV4),
                v6: visibilityRatio(currentSnapshot.visibilityV6, currentSnapshot.visibilityTotalV6),
              },
              visibilityDeficit: {
                v4: visibilityDeficit(currentSnapshot.visibilityV4, currentSnapshot.visibilityTotalV4),
                v6: visibilityDeficit(currentSnapshot.visibilityV6, currentSnapshot.visibilityTotalV6),
              },
            }
          : null,
        baseline: baseline
          ? {
              announcedPrefixes: { v4: baseline.v4, v6: baseline.v6 },
              visibilityRatio: { v4: baseline.visibilityRatioV4, v6: baseline.visibilityRatioV6 },
              visibilityDeficit: { v4: baseline.visibilityDeficitV4, v6: baseline.visibilityDeficitV6 },
            }
          : null,
        metrics: emptyMetrics,
        findings: [],
      });
      continue;
    }

    const v4Eval = evaluatePrefixFamily(currentSnapshot.announcedPrefixesV4, baseline.v4, opts);
    const v6Eval = evaluatePrefixFamily(currentSnapshot.announcedPrefixesV6, baseline.v6, opts);
    const visV4Eval = evaluateVisibilityFamily(
      { seeing: currentSnapshot.visibilityV4, total: currentSnapshot.visibilityTotalV4 },
      { ratio: baseline.visibilityRatioV4, deficit: baseline.visibilityDeficitV4, total: baseline.visibilityTotalV4 },
      opts,
    );
    const visV6Eval = evaluateVisibilityFamily(
      { seeing: currentSnapshot.visibilityV6, total: currentSnapshot.visibilityTotalV6 },
      { ratio: baseline.visibilityRatioV6, deficit: baseline.visibilityDeficitV6, total: baseline.visibilityTotalV6 },
      opts,
    );

    const evaluatedCount = [v4Eval, v6Eval, visV4Eval, visV6Eval].filter((e) => e.evaluated).length;
    if (evaluatedCount === 0) {
      const firstReason = [v4Eval, v6Eval, visV4Eval, visV6Eval].find((e) => e.reason)?.reason;
      reasons.push(firstReason ?? "no_usable_metric");
    }

    const findings: BgpAnomalyFinding[] = [
      ...classifyPrefixFinding("v4", v4Eval, opts),
      ...classifyPrefixFinding("v6", v6Eval, opts),
      ...classifyVisibilityFinding("v4", visV4Eval, opts),
      ...classifyVisibilityFinding("v6", visV6Eval, opts),
    ];

    const status: BgpAnomalyStatus = findings.some((f) => f.severity === "anomaly")
      ? "anomaly"
      : findings.length > 0
        ? "watch"
        : evaluatedCount > 0
          ? "normal"
          : "insufficient_history";

    const curMs = observedMs(currentSnapshot);
    const baseMs = baseline.latestObservedAt ? Date.parse(baseline.latestObservedAt) : NaN;
    const baselineHours =
      Number.isFinite(curMs) && Number.isFinite(baseMs) ? Math.abs(curMs - baseMs) / 3_600_000 : null;

    results.push({
      resource,
      status,
      reasons,
      observedAt: currentSnapshot.observedAt,
      baselineAt: baseline.latestObservedAt,
      baselineSamples: baseline.samples,
      baselineHours,
      current: {
        announcedPrefixes: {
          v4: currentSnapshot.announcedPrefixesV4,
          v6: currentSnapshot.announcedPrefixesV6,
        },
        visibilityRatio: {
          v4: visibilityRatio(currentSnapshot.visibilityV4, currentSnapshot.visibilityTotalV4),
          v6: visibilityRatio(currentSnapshot.visibilityV6, currentSnapshot.visibilityTotalV6),
        },
        visibilityDeficit: {
          v4: visibilityDeficit(currentSnapshot.visibilityV4, currentSnapshot.visibilityTotalV4),
          v6: visibilityDeficit(currentSnapshot.visibilityV6, currentSnapshot.visibilityTotalV6),
        },
      },
      baseline: {
        announcedPrefixes: { v4: baseline.v4, v6: baseline.v6 },
        visibilityRatio: { v4: baseline.visibilityRatioV4, v6: baseline.visibilityRatioV6 },
        visibilityDeficit: { v4: baseline.visibilityDeficitV4, v6: baseline.visibilityDeficitV6 },
      },
      metrics: {
        announcedPrefixesDropPct: { v4: v4Eval.dropPct, v6: v6Eval.dropPct },
        announcedPrefixesDelta: { v4: v4Eval.delta, v6: v6Eval.delta },
        visibilityDropPct: { v4: visV4Eval.dropPct, v6: visV6Eval.dropPct },
        visibilityDeficit: { v4: visV4Eval.deficit, v6: visV6Eval.deficit },
        visibilityDeficitDelta: { v4: visV4Eval.deficitDelta, v6: visV6Eval.deficitDelta },
      },
      findings,
    });
  }

  return results;
}

/** 판정 결과들 → 전체 상태와 개수 요약 */
export function summarizeBgpAnomalies(results: ReadonlyArray<BgpResourceAssessment>): BgpAnomalySummary {
  let anomaly = 0;
  let watch = 0;
  let normal = 0;
  let insufficientHistory = 0;
  for (const r of results) {
    if (r.status === "anomaly") anomaly += 1;
    else if (r.status === "watch") watch += 1;
    else if (r.status === "normal") normal += 1;
    else insufficientHistory += 1;
  }
  const status: BgpAnomalyStatus =
    anomaly > 0 ? "anomaly" : watch > 0 ? "watch" : normal > 0 ? "normal" : "insufficient_history";
  return { status, total: results.length, anomaly, watch, normal, insufficientHistory };
}

/* ── RIPEstat 로더 ─────────────────────────────────────── */

export type BgpAnomalyFetchFailure = {
  resource: string;
  phase: "current" | "baseline";
  error: string;
};

export type BgpAnomalyScan = {
  fetchedAt: string;
  watchlist: string[];
  baselineHours: number;
  currentSnapshots: BgpResourceSnapshot[];
  baselineSnapshots: BgpResourceSnapshot[];
  failures: BgpAnomalyFetchFailure[];
};

export type LoadBgpAnomalyScanOptions = {
  fetchImpl?: typeof fetch;
  nowMs?: number;
  timeoutMs?: number;
  resources?: ReadonlyArray<string>;
  baselineHours?: number;
  /** 한 번에 RIPEstat에 보내는 요청 수 — 상류 동시 8요청 제한 아래로 묶는다 */
  concurrency?: number;
};

const FETCH_TIMEOUT_MS = 20_000;
const UPSTREAM_CONCURRENCY = 6;
/**
 * routing-history 창은 [요청시각 − (baselineHours + 여유)] 로 연다.
 * 응답의 `query_endtime`(최신 스냅숏)은 지금보다 몇 시간 늦을 수 있어(실측 3~16시간) 여유를 넉넉히 둔다.
 */
const WINDOW_MARGIN_HOURS = 24;

function reasonOf(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "AbortError") return "timeout";
    return error.message || "fetch_failed";
  }
  return String(error);
}

function clampBaselineHours(raw: number | undefined): number {
  const n = typeof raw === "number" && Number.isFinite(raw) ? raw : BGP_ANOMALY_BASELINE_HOURS_DEFAULT;
  return Math.min(BGP_ANOMALY_BASELINE_HOURS_MAX, Math.max(BGP_ANOMALY_BASELINE_HOURS_MIN, Math.round(n)));
}

function sanitizeWatchlist(resources: ReadonlyArray<string> | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of resources ?? []) {
    const normalized = normalizeBgpResource(raw);
    if (!normalized || seen.has(normalized)) continue;
    if (out.length >= BGP_ANOMALY_MAX_RESOURCES) break;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

async function fetchRoutingHistoryJson(
  fetchImpl: typeof fetch,
  resource: string,
  startIso: string,
  timeoutMs: number,
): Promise<unknown> {
  const url = routingHistoryUrl(resource, startIso);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "CrossCheckGlobe/1.0 RIPEstat routing-history BGP anomaly bridge",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`upstream_http_${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function runChunked<T, R>(
  items: ReadonlyArray<T>,
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const chunk = items.slice(i, i + concurrency);
    const settled = await Promise.allSettled(chunk.map((item) => worker(item)));
    out.push(...settled);
  }
  return out;
}

/**
 * 감시 AS마다 `routing-history`를 한 번 읽어(창: 요청시각 − baselineHours − 24h) 현재 스냅숏(`query_endtime`)과
 * 기준선 스냅숏(`query_endtime` − baselineHours)을 같은 응답에서 재구성한다.
 * 실패·판정 불가 AS는 빼고 `failures`에 남긴다 — 값을 지어내지 않는다.
 */
export async function loadBgpAnomalyScan(options: LoadBgpAnomalyScanOptions = {}): Promise<BgpAnomalyScan> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const nowMs = options.nowMs ?? Date.now();
  const timeoutMs =
    typeof options.timeoutMs === "number" && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : FETCH_TIMEOUT_MS;
  const baselineHours = clampBaselineHours(options.baselineHours);
  const watchlist = sanitizeWatchlist(options.resources);
  const concurrency = Math.min(
    UPSTREAM_CONCURRENCY,
    Math.max(1, Math.floor(options.concurrency ?? UPSTREAM_CONCURRENCY)),
  );
  const startIso = new Date(nowMs - (baselineHours + WINDOW_MARGIN_HOURS) * 3_600_000).toISOString();

  const currentSnapshots: BgpResourceSnapshot[] = [];
  const baselineSnapshots: BgpResourceSnapshot[] = [];
  const failures: BgpAnomalyFetchFailure[] = [];

  const settled = await runChunked(watchlist, concurrency, async (resource) => {
    const json = await fetchRoutingHistoryJson(fetchImpl, resource, startIso, timeoutMs);
    return { resource, json };
  });

  settled.forEach((result, index) => {
    const resource = watchlist[index]!;
    if (result.status === "rejected") {
      failures.push({ resource, phase: "current", error: reasonOf(result.reason) });
      return;
    }
    const { json } = result.value;
    const window = parseRoutingHistoryWindow(json);
    if (!window || window.endMs == null) {
      failures.push({ resource, phase: "current", error: "invalid_payload" });
      return;
    }
    const current = parseRoutingHistorySnapshot(json, resource, window.endMs);
    if (!current) {
      failures.push({ resource, phase: "current", error: "no_announced_prefixes" });
      return;
    }
    currentSnapshots.push(current);

    const baselineMs = window.endMs - baselineHours * 3_600_000;
    if (window.startMs != null && baselineMs < window.startMs) {
      failures.push({ resource, phase: "baseline", error: "baseline_outside_window" });
      return;
    }
    const baseline = parseRoutingHistorySnapshot(json, resource, baselineMs);
    if (!baseline) {
      failures.push({ resource, phase: "baseline", error: "no_prefixes_at_baseline" });
      return;
    }
    baselineSnapshots.push(baseline);
  });

  return {
    fetchedAt: new Date(nowMs).toISOString(),
    watchlist,
    baselineHours,
    currentSnapshots,
    baselineSnapshots,
    failures,
  };
}
