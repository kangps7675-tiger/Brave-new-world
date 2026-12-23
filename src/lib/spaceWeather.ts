/**
 * NOAA SWPC — 행성 K 지수(3시간)로 지자기 폭풍을 읽고, GPS 재밍 레이어의 오탐 가능성을
 * 중립적으로 안내한다.
 *
 * 출처: NOAA SWPC `noaa-planetary-k-index.json` (미 정부 저작물 · 퍼블릭 도메인 · 키 없음).
 * 이 모듈은 원인을 단정하지 않는다. Kp · NOAA G 등급과 "가능/혼재" 문구만 돌려준다.
 */

export const SPACE_WEATHER_SOURCE_URL =
  "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json";
export const SPACE_WEATHER_ATTRIBUTION = "Space weather: NOAA SWPC (planetary K-index)";
/** 3시간 관측이 세 번 비면 지연으로 본다 */
export const SPACE_WEATHER_STALE_AFTER_MS = 9 * 60 * 60 * 1000;

export type GScale = 0 | 1 | 2 | 3 | 4 | 5;
export type GScaleText = "none" | "minor" | "moderate" | "strong" | "severe" | "extreme";

const G_SCALE_TEXT: Record<GScale, GScaleText> = {
  0: "none",
  1: "minor",
  2: "moderate",
  3: "strong",
  4: "severe",
  5: "extreme",
};

export type KpObservation = {
  /** ISO UTC 로 정규화한 시각 (예: 2026-12-23T12:00:00Z) */
  timeTag: string;
  kp: number;
  aRunning: number | null;
  stationCount: number | null;
};

export type SpaceWeatherAvailable = {
  available: true;
  /** 최신 3시간 행성 Kp */
  kp: number;
  gScale: GScale;
  gLabel: `G${GScale}`;
  gText: GScaleText;
  /** ISO UTC — NOAA 3시간 Kp 행의 time_tag */
  observedAt: string;
  aRunning: number | null;
  stationCount: number | null;
  stale: boolean;
  attribution: string;
  sourceUrl: string;
  fetchedAt: string;
};

export type SpaceWeatherUnavailable = {
  available: false;
  reason: string;
  attribution: string;
  sourceUrl: string;
  fetchedAt: string;
};

export type SpaceWeatherSnapshot = SpaceWeatherAvailable | SpaceWeatherUnavailable;

export type GpsJamContextKind = "storm" | "active" | "unsettled" | "quiet" | "unavailable";

export type GpsJamContext = {
  kind: GpsJamContextKind;
  kp: number | null;
  gScale: GScale | null;
  /** "G0"~"G5" */
  gLabel: string | null;
  /** ISO UTC 관측 시각 */
  observedAt: string | null;
  stale: boolean;
  /** 배지 한 줄 — "Kp 5.7 · G1" / "NOAA 미수신" */
  badgeKo: string;
  badgeEn: string;
  /** 오탐 주의 한 줄 — 원인을 단정하지 않는다 */
  warningKo: string;
  warningEn: string;
};

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** "2026-12-23T12:00:00" → "2026-12-23T12:00:00Z". 이미 Z·오프셋이 있으면 그대로 맞춘다. */
export function normalizeUtcTimestamp(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const iso = hasZone ? trimmed : `${trimmed.replace(" ", "T")}Z`;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().replace(".000Z", "Z");
}

/**
 * NOAA 행성 K 지수 응답을 읽는다.
 *
 * 2026-12-23 실측 응답: `[{ time_tag, Kp, a_running, station_count }, …]` (3시간 간격).
 * NOAA 가 예전에 내던 `[["time_tag","Kp",…], […]]` 배열-행 꼴도 같이 읽는다.
 */
export function parsePlanetaryKIndex(json: unknown): KpObservation[] {
  if (!Array.isArray(json)) return [];
  let timeIdx = 0;
  let kpIdx = 1;
  let aIdx = 2;
  let stationIdx = 3;
  let headerChecked = false;
  const rows: KpObservation[] = [];

  for (const raw of json) {
    if (Array.isArray(raw)) {
      if (!headerChecked) {
        headerChecked = true;
        const header = raw.map((cell) => String(cell).toLowerCase());
        if (header.some((cell) => cell.includes("time"))) {
          const ti = header.findIndex((cell) => cell.includes("time"));
          const ki = header.findIndex((cell) => cell === "kp" || cell.includes("kp"));
          const ai = header.findIndex((cell) => cell.includes("a_running"));
          const si = header.findIndex((cell) => cell.includes("station"));
          if (ti >= 0) timeIdx = ti;
          if (ki >= 0) kpIdx = ki;
          if (ai >= 0) aIdx = ai;
          if (si >= 0) stationIdx = si;
          continue;
        }
      }
      const timeTag = normalizeUtcTimestamp(raw[timeIdx]);
      const kp = finiteNumber(raw[kpIdx]);
      if (!timeTag || kp == null || kp < 0 || kp > 9.5) continue;
      rows.push({
        timeTag,
        kp,
        aRunning: finiteNumber(raw[aIdx]),
        stationCount: finiteNumber(raw[stationIdx]),
      });
      continue;
    }
    if (raw && typeof raw === "object") {
      const obj = raw as Record<string, unknown>;
      const timeTag = normalizeUtcTimestamp(obj.time_tag ?? obj.timeTag ?? obj.time);
      const kp = finiteNumber(obj.Kp ?? obj.kp ?? obj.kp_index ?? obj.estimated_kp);
      if (!timeTag || kp == null || kp < 0 || kp > 9.5) continue;
      rows.push({
        timeTag,
        kp,
        aRunning: finiteNumber(obj.a_running ?? obj.aRunning),
        stationCount: finiteNumber(obj.station_count ?? obj.stationCount),
      });
    }
  }
  rows.sort((a, b) => Date.parse(a.timeTag) - Date.parse(b.timeTag));
  return rows;
}

/** NOAA G 등급 — Kp 5=G1(minor), 6=G2, 7=G3, 8=G4, 9=G5. Kp 5 미만은 G0. */
export function kpToGScale(kp: number | null | undefined): GScale {
  if (kp == null || !Number.isFinite(kp)) return 0;
  if (kp >= 9) return 5;
  if (kp >= 8) return 4;
  if (kp >= 7) return 3;
  if (kp >= 6) return 2;
  if (kp >= 5) return 1;
  return 0;
}

export function spaceWeatherUnavailable(
  reason: string,
  fetchedAt = new Date().toISOString(),
): SpaceWeatherUnavailable {
  return {
    available: false,
    reason,
    attribution: SPACE_WEATHER_ATTRIBUTION,
    sourceUrl: SPACE_WEATHER_SOURCE_URL,
    fetchedAt,
  };
}

export function buildSpaceWeatherSnapshot(
  kpFeed: unknown,
  fetchedAt = new Date().toISOString(),
  nowMs = Date.parse(fetchedAt),
): SpaceWeatherSnapshot {
  const rows = parsePlanetaryKIndex(kpFeed);
  if (rows.length === 0) {
    return spaceWeatherUnavailable("NOAA planetary K-index feed had no usable rows", fetchedAt);
  }
  const latest = rows[rows.length - 1]!;
  const gScale = kpToGScale(latest.kp);
  const observedMs = Date.parse(latest.timeTag);
  const stale =
    Number.isFinite(nowMs) && Number.isFinite(observedMs)
      ? nowMs - observedMs > SPACE_WEATHER_STALE_AFTER_MS
      : false;
  return {
    available: true,
    kp: Math.round(latest.kp * 100) / 100,
    gScale,
    gLabel: `G${gScale}` as `G${GScale}`,
    gText: G_SCALE_TEXT[gScale],
    observedAt: latest.timeTag,
    aRunning: latest.aRunning,
    stationCount: latest.stationCount,
    stale,
    attribution: SPACE_WEATHER_ATTRIBUTION,
    sourceUrl: SPACE_WEATHER_SOURCE_URL,
    fetchedAt,
  };
}

/**
 * GPS 재밍 레이어에 붙일 문구를 만든다.
 *
 * - Kp ≥ 5 (G1 이상): 지자기 폭풍 활성 — 항공기 GNSS 이상이 자연 요인으로도 늘 수 있음을 알린다.
 * - Kp 4: 활동 증가, Kp 3: 불안정, Kp < 3: 평온 — 자연 요인보다는 국지 이상 쪽으로 읽되 단정하지 않는다.
 * - 자료 없음: "NOAA 미수신" 으로만 적는다.
 */
export function classifyGpsJamContext(
  snapshot: SpaceWeatherSnapshot | null | undefined,
): GpsJamContext {
  if (!snapshot || snapshot.available !== true || !Number.isFinite(snapshot.kp)) {
    return {
      kind: "unavailable",
      kp: null,
      gScale: null,
      gLabel: null,
      observedAt: null,
      stale: false,
      badgeKo: "NOAA 미수신",
      badgeEn: "NOAA unavailable",
      warningKo: "NOAA 미수신 — 자연 요인 여부 미확인",
      warningEn: "NOAA unavailable — geomagnetic contribution unknown",
    };
  }
  const kp = snapshot.kp;
  const kpText = kp.toFixed(1);
  const gScale = kpToGScale(kp);
  const gLabel = `G${gScale}`;
  const badge = `Kp ${kpText} · ${gLabel}`;
  const base = {
    kp,
    gScale,
    gLabel,
    observedAt: snapshot.observedAt ?? null,
    stale: snapshot.stale === true,
    badgeKo: badge,
    badgeEn: badge,
  };

  if (gScale >= 1 || kp >= 5) {
    return {
      ...base,
      kind: "storm",
      warningKo: `지자기 폭풍 활성(Kp ${kpText} · ${gLabel}) — 자연 요인 혼입 가능`,
      warningEn: `Geomagnetic storm active (Kp ${kpText} · ${gLabel}) — natural causes may contribute`,
    };
  }
  if (kp >= 4) {
    return {
      ...base,
      kind: "active",
      warningKo: `지자기 활동 증가(Kp ${kpText}) — 국지 이상과 혼재 가능`,
      warningEn: `Geomagnetic activity elevated (Kp ${kpText}) — may mix with local interference`,
    };
  }
  if (kp >= 3) {
    return {
      ...base,
      kind: "unsettled",
      warningKo: `지자기 불안정(Kp ${kpText}) — 국지 이상 가능`,
      warningEn: `Geomagnetic field unsettled (Kp ${kpText}) — local interference possible`,
    };
  }
  return {
    ...base,
    kind: "quiet",
    warningKo: `지자기 평온(Kp ${kpText}) — 국지 이상 가능`,
    warningEn: `Geomagnetic field quiet (Kp ${kpText}) — local interference possible`,
  };
}

/** Kp 관측 시각을 "HH:MM UTC" 로 짧게 */
export function formatKpObservedUtc(observedAt: string | null | undefined): string | null {
  if (!observedAt) return null;
  const d = new Date(observedAt);
  if (!Number.isFinite(d.getTime())) return null;
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC`;
}
