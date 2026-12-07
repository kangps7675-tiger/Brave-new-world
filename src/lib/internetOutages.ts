/**
 * IODA(Georgia Tech Internet Outage Detection & Analysis) 인터넷 장애 신호 정규화.
 *
 * 상류: `GET /v2/outages/alerts?entityType=country&from=<epoch>&until=<epoch>&limit=<n>`
 *   - 키가 필요 없는 공개 API다. (`https://api.ioda.inetintel.cc.gatech.edu/v2/`)
 *   - 응답 `data[]`는 시계열 표본 하나하나다. 같은 나라가 10분 간격으로 여러 줄 나오고,
 *     `level: "normal"` 인 정상 표본도 섞여 온다(level 필터 파라미터는 없다 — 2026-12-07 확인).
 *     그래서 여기서 정상 표본을 버리고 나라별로 묶는다.
 *   - `entity.type`이 "country"인 줄만 쓴다. ASN·geoasn·region 줄은 나라 단위 장애가 아니다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·Next 의존 없음). 라우트는 `src/app/api/internet-outages/route.ts`.
 */

export const IODA_API_BASE = "https://api.ioda.inetintel.cc.gatech.edu/v2";
export const IODA_ALERTS_PATH = "/outages/alerts";
export const IODA_SITE = "https://ioda.inetintel.cc.gatech.edu";
export const IODA_ATTRIBUTION = "IODA · CAIDA/Georgia Tech";

/** IODA alert level. 원본은 "normal"도 주지만 정상은 장애가 아니라 버린다. */
export type OutageSeverity = "critical" | "warning";

export type InternetOutageAlert = {
  /** `ioda-<국가코드>-<첫 표본 epoch>` */
  id: string;
  /** ISO 3166-1 alpha-2 대문자 */
  countryCode: string;
  countryName: string;
  severity: OutageSeverity;
  /** IODA 원본 level(소문자). 지금은 critical·warning만 온다. */
  level: string;
  /** 이 창 안에서 처음 신호가 잡힌 시각(ISO 8601, UTC) */
  startTime: string;
  /** 마지막으로 신호가 잡힌 시각(ISO 8601, UTC) */
  lastSeenTime: string;
  /** 신호를 낸 IODA 데이터소스(bgp·ping-slash24·merit-nt·gtr …) */
  sources: string[];
  /** 가장 심한 표본의 조건 문자열(예: "< 0.25") */
  condition: string | null;
  /** 가장 심한 표본의 관측값 */
  observedValue: number | null;
  /** 같은 표본의 평소 기준값 */
  baselineValue: number | null;
  /** IODA 화면의 해당 국가 페이지 */
  url: string;
};

const SEVERITY_RANK: Record<OutageSeverity, number> = { critical: 2, warning: 1 };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** 응답에서 alert 표본 배열만 꺼낸다. `{ data: [...] }` 모양이고, 없으면 빈 배열. */
export function extractIodaAlertRows(json: unknown): unknown[] {
  const root = asRecord(json);
  if (!root) return [];
  const data = root.data;
  return Array.isArray(data) ? data : [];
}

/** IODA alert 표본 → 나라별 장애 신호. 정상 표본·비국가 개체·깨진 줄은 버린다. */
export function normalizeIodaAlerts(json: unknown): InternetOutageAlert[] {
  type Acc = {
    countryCode: string;
    countryName: string;
    severity: OutageSeverity;
    level: string;
    startEpoch: number;
    lastEpoch: number;
    sources: Set<string>;
    worstEpoch: number;
    condition: string | null;
    observedValue: number | null;
    baselineValue: number | null;
  };

  const byCountry = new Map<string, Acc>();

  for (const raw of extractIodaAlertRows(json)) {
    const row = asRecord(raw);
    if (!row) continue;
    const entity = asRecord(row.entity);
    if (!entity) continue;
    if (asString(entity.type) !== "country") continue;

    const code = (asString(entity.code) ?? "").toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) continue;

    const level = (asString(row.level) ?? "").toLowerCase();
    if (!level || level === "normal") continue;
    const severity: OutageSeverity = level === "critical" ? "critical" : "warning";

    const epoch = asNumber(row.time);
    if (epoch == null || epoch <= 0) continue;

    const datasource = asString(row.datasource) ?? "ioda";
    const condition = asString(row.condition);
    const observedValue = asNumber(row.value);
    const baselineValue = asNumber(row.historyValue);

    const prev = byCountry.get(code);
    if (!prev) {
      byCountry.set(code, {
        countryCode: code,
        countryName: asString(entity.name) ?? code,
        severity,
        level,
        startEpoch: epoch,
        lastEpoch: epoch,
        sources: new Set([datasource]),
        worstEpoch: epoch,
        condition,
        observedValue,
        baselineValue,
      });
      continue;
    }

    prev.startEpoch = Math.min(prev.startEpoch, epoch);
    prev.lastEpoch = Math.max(prev.lastEpoch, epoch);
    prev.sources.add(datasource);
    // 나라 이름이 빈 줄이 먼저 와도 뒤의 정식 이름으로 채운다
    if (prev.countryName === code) prev.countryName = asString(entity.name) ?? code;

    const rank = SEVERITY_RANK[severity];
    const prevRank = SEVERITY_RANK[prev.severity];
    const moreSevere = rank > prevRank;
    const sameSeverityNewer = rank === prevRank && epoch >= prev.worstEpoch;
    if (moreSevere || sameSeverityNewer) {
      prev.severity = severity;
      prev.level = level;
      prev.worstEpoch = epoch;
      prev.condition = condition;
      prev.observedValue = observedValue;
      prev.baselineValue = baselineValue;
    }
  }

  const out = Array.from(byCountry.values()).map<InternetOutageAlert>((acc) => ({
    id: `ioda-${acc.countryCode}-${acc.startEpoch}`,
    countryCode: acc.countryCode,
    countryName: acc.countryName,
    severity: acc.severity,
    level: acc.level,
    startTime: new Date(acc.startEpoch * 1000).toISOString(),
    lastSeenTime: new Date(acc.lastEpoch * 1000).toISOString(),
    sources: Array.from(acc.sources).sort(),
    condition: acc.condition,
    observedValue: acc.observedValue,
    baselineValue: acc.baselineValue,
    url: `${IODA_SITE}/country/${acc.countryCode}`,
  }));

  return out.sort((a, b) => {
    const bySeverity = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (bySeverity !== 0) return bySeverity;
    if (a.lastSeenTime !== b.lastSeenTime) return a.lastSeenTime < b.lastSeenTime ? 1 : -1;
    return a.countryCode.localeCompare(b.countryCode);
  });
}

/** 라우트가 부를 상류 주소. epoch 초 단위. */
export function buildIodaAlertsUrl(fromEpoch: number, untilEpoch: number, limit = 1000): string {
  const params = new URLSearchParams({
    entityType: "country",
    from: String(Math.floor(fromEpoch)),
    until: String(Math.floor(untilEpoch)),
    limit: String(limit),
  });
  return `${IODA_API_BASE}${IODA_ALERTS_PATH}?${params.toString()}`;
}
