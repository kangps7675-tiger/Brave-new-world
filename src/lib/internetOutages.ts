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
 * 레이어용 국가 단위 차단 경보(`/api/layers/internet-outages`)는 이 파일 아래쪽에 따로 있다.
 */

import { countryCentroid, countryDisplayName } from "@/lib/countryCentroids";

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

/* ── 국가 단위 차단 경보 레이어 (/api/layers/internet-outages) ─────────────
 *
 * 위의 alerts 정규화는 사건 파일의 신호 카드용이라 국가별로 묶어 모든 critical·warning을
 * 남긴다. 레이어는 지구본 옆 상황판에 "지금 어디가 끊겼나"만 올리므로 잡음과 오래된 표본을
 * 걷어 내고, 국가 좌표와 점수를 붙인다.
 *
 * 잡음의 실체(2026-12-18 7일치 실측): IODA 의 bgp 자료는 BGP 경로가 몇 개 안 되는 작은
 * 나라에서 한 줄만 빠져도 critical 로 뜬다. critical 표본 대부분이 value/historyValue ≥ 0.77
 * 이었고, 실제로 크게 떨어진 나라는 value/historyValue 0.12~0.19 뿐이었다
 * (GE merit-nt 0.12 · DE merit-nt 0.15 · IL merit-nt 0.16). 그래서 level 만 믿지 않고
 * 관측값이 평소값의 절반 아래로 떨어진 경우만 남긴다.
 */

export const IODA_LAYER_SOURCE = "IODA (Georgia Tech)";
/** 레이어 경보가 훑는 상류 창 — 지금 진행 중인 차단을 보려면 하루면 충분하다. */
export const IODA_LAYER_WINDOW_MS = 24 * 60 * 60_000;
/** 이보다 오래된 표본만 남은 경보는 지난 일로 보고 뺀다. */
export const OUTAGE_STALE_MS = 6 * 60 * 60_000;
/** 관측값/평소값이 이보다 낮아야 "급락"으로 본다. */
export const OUTAGE_MAX_DROP_RATIO = 0.5;
export const OUTAGE_MIN_BASELINE = 20;

/** 주요 지정학·거시 관심국. 이 나라들은 경계를 조금 낮춰 잡는다. */
export const WATCH_COUNTRY_CODES: ReadonlySet<string> = new Set([
  "US", "CA", "MX", "BR", "AR", "CL", "CO", "PE", "VE", "CU",
  "GB", "FR", "DE", "IT", "ES", "NL", "BE", "CH", "AT", "SE", "NO", "FI", "DK", "PL", "PT", "GR", "RO", "CZ", "HU", "SK", "BG", "RS", "UA", "BY", "MD", "GE", "AM", "AZ", "KZ", "UZ", "TM", "TJ", "KG", "TR", "CY",
  "RU", "CN", "TW", "JP", "KR", "KP", "MN", "IN", "PK", "BD", "LK", "NP", "AF", "MM", "TH", "VN", "MY", "SG", "ID", "PH", "KH", "LA",
  "IR", "IQ", "IL", "PS", "LB", "SY", "JO", "SA", "AE", "QA", "KW", "BH", "OM", "YE", "EG", "LY", "TN", "DZ", "MA", "SD", "SS", "ET", "SO", "ER", "NG", "GH", "KE", "TZ", "CD", "ZA", "ML", "BF", "NE", "TD", "CM", "AO", "MZ", "ZW", "MG",
  "AU", "NZ", "XK",
]);

export type InternetOutageLevel = "critical" | "warning";

export type InternetOutage = {
  /** `ioda-<국가코드>-<데이터소스>-<첫 표본 epoch>` */
  id: string;
  countryCode: string;
  /** 영문 표기 이름(모르는 코드면 IODA entity 이름) */
  countryName: string;
  countryNameKo: string;
  countryNameEn: string;
  /** IODA 원본 entity.name */
  entityName: string;
  level: InternetOutageLevel;
  datasource: string;
  /** 0~100. 급락 폭(1 − 관측/평소)을 바탕으로 하고 warning 은 0.6배, 여러 소스가 같은 나라를 짚으면 +5 */
  score: number;
  startedAt: string;
  lastSeenAt: string;
  lat: number;
  lng: number;
  sourceUrl: string;
  observedValue: number;
  baselineValue: number;
  /** 관측값 / 평소값 (0에 가까울수록 크게 떨어졌다) */
  dropRatio: number;
  condition: string | null;
};

export type NormalizeOutageOptions = {
  /** 기준 시각(ms). 오래된 표본을 거르는 데 쓴다. 기본 Date.now() */
  now?: number;
  /** 이보다 오래된 표본만 남은 경보는 뺀다. 기본 OUTAGE_STALE_MS */
  maxAgeMs?: number;
};

function isSignificantOutage(input: {
  level: InternetOutageLevel;
  dropRatio: number;
  baselineValue: number;
  countryCode: string;
}): boolean {
  const watch = WATCH_COUNTRY_CODES.has(input.countryCode);
  if (input.level === "critical") {
    if (watch) return input.dropRatio <= 0.6 && input.baselineValue >= 10;
    return input.dropRatio <= OUTAGE_MAX_DROP_RATIO && input.baselineValue >= OUTAGE_MIN_BASELINE;
  }
  // warning 은 확실히 크게 떨어진 관심국만 남긴다
  return watch && input.dropRatio <= 0.3 && input.baselineValue >= 50;
}

/** IODA alert 표본 → 레이어용 국가 차단 경보. 잡음·오래된 표본·좌표 없는 나라는 뺀다. */
export function normalizeIodaOutageLayer(
  json: unknown,
  options: NormalizeOutageOptions = {},
): InternetOutage[] {
  type Acc = {
    countryCode: string;
    entityName: string;
    datasource: string;
    hasCritical: boolean;
    startEpoch: number;
    lastEpoch: number;
    worstEpoch: number;
    worstRatio: number;
    observedValue: number;
    baselineValue: number;
    condition: string | null;
  };

  const now = options.now ?? Date.now();
  const maxAgeMs = options.maxAgeMs ?? OUTAGE_STALE_MS;
  const groups = new Map<string, Acc>();

  for (const raw of extractIodaAlertRows(json)) {
    const row = asRecord(raw);
    if (!row) continue;
    const entity = asRecord(row.entity);
    if (!entity) continue;
    if (asString(entity.type) !== "country") continue;

    const code = (asString(entity.code) ?? "").toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) continue;

    const level = (asString(row.level) ?? "").toLowerCase();
    if (level !== "critical" && level !== "warning") continue;

    const epoch = asNumber(row.time);
    if (epoch == null || epoch <= 0) continue;

    const observedValue = asNumber(row.value);
    const baselineValue = asNumber(row.historyValue);
    if (observedValue == null || observedValue < 0 || baselineValue == null || baselineValue <= 0) {
      continue;
    }
    const ratio = observedValue / baselineValue;
    const datasource = asString(row.datasource) ?? "ioda";
    const entityName = asString(entity.name) ?? code;
    const condition = asString(row.condition);
    const key = `${code}|${datasource}`;
    const prev = groups.get(key);

    if (!prev) {
      groups.set(key, {
        countryCode: code,
        entityName,
        datasource,
        hasCritical: level === "critical",
        startEpoch: epoch,
        lastEpoch: epoch,
        worstEpoch: epoch,
        worstRatio: ratio,
        observedValue,
        baselineValue,
        condition,
      });
      continue;
    }

    prev.startEpoch = Math.min(prev.startEpoch, epoch);
    prev.lastEpoch = Math.max(prev.lastEpoch, epoch);
    if (level === "critical") prev.hasCritical = true;
    if (prev.entityName === code && entityName !== code) prev.entityName = entityName;
    if (ratio < prev.worstRatio || (ratio === prev.worstRatio && epoch >= prev.worstEpoch)) {
      prev.worstRatio = ratio;
      prev.worstEpoch = epoch;
      prev.observedValue = observedValue;
      prev.baselineValue = baselineValue;
      prev.condition = condition;
    }
  }

  type Kept = Acc & { level: InternetOutageLevel; centroid: { lat: number; lng: number } };
  const kept: Kept[] = [];
  for (const acc of groups.values()) {
    const level: InternetOutageLevel = acc.hasCritical ? "critical" : "warning";
    if (
      !isSignificantOutage({
        level,
        dropRatio: acc.worstRatio,
        baselineValue: acc.baselineValue,
        countryCode: acc.countryCode,
      })
    ) {
      continue;
    }
    if (now - acc.lastEpoch * 1000 > maxAgeMs) continue;
    const centroid = countryCentroid(acc.countryCode);
    if (!centroid) continue;
    kept.push({ ...acc, level, centroid });
  }

  // 같은 나라를 두 데이터소스 이상이 함께 짚으면 서로 보강된 것으로 보고 점수를 올린다
  const sourcesByCountry = new Map<string, Set<string>>();
  for (const item of kept) {
    const set = sourcesByCountry.get(item.countryCode) ?? new Set<string>();
    set.add(item.datasource);
    sourcesByCountry.set(item.countryCode, set);
  }

  const out = kept.map<InternetOutage>((item) => {
    const countryNameEn = countryDisplayName(item.countryCode, "en");
    const countryNameKo = countryDisplayName(item.countryCode, "ko");
    const fallback = item.entityName;
    const enName = countryNameEn === item.countryCode && fallback !== item.countryCode ? fallback : countryNameEn;
    const koName = countryNameKo === item.countryCode && fallback !== item.countryCode ? fallback : countryNameKo;
    const corroborated = (sourcesByCountry.get(item.countryCode)?.size ?? 0) >= 2;
    const base = Math.round((1 - item.worstRatio) * 100);
    const weighted = item.level === "critical" ? base : Math.round(base * 0.6);
    const score = Math.max(0, Math.min(100, weighted + (corroborated ? 5 : 0)));
    return {
      id: `ioda-${item.countryCode}-${item.datasource}-${item.startEpoch}`,
      countryCode: item.countryCode,
      countryName: enName,
      countryNameKo: koName,
      countryNameEn: enName,
      entityName: item.entityName,
      level: item.level,
      datasource: item.datasource,
      score,
      startedAt: new Date(item.startEpoch * 1000).toISOString(),
      lastSeenAt: new Date(item.lastEpoch * 1000).toISOString(),
      lat: item.centroid.lat,
      lng: item.centroid.lng,
      sourceUrl: `${IODA_SITE}/country/${item.countryCode}`,
      observedValue: item.observedValue,
      baselineValue: item.baselineValue,
      dropRatio: Number(item.worstRatio.toFixed(4)),
      condition: item.condition,
    };
  });

  return out.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.lastSeenAt !== b.lastSeenAt) return a.lastSeenAt < b.lastSeenAt ? 1 : -1;
    if (a.countryCode !== b.countryCode) return a.countryCode.localeCompare(b.countryCode);
    return a.datasource.localeCompare(b.datasource);
  });
}
