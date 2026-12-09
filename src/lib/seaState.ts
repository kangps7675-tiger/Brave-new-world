/**
 * 우회 항로·주요 해역의 지금 바다 · Open-Meteo Marine(파고·너울) + 10m 바람.
 *
 * 무료·키 없음. Datalastic 키가 없어도 항로 판단에 파고와 강풍을 붙일 수 있다.
 * 전구 모델 격자(약 9~28km) 값이라 해협 안쪽 좁은 물길은 실제와 다를 수 있다.
 * 그래서 화면에는 "모델값"과 관측 시각을 같이 적는다.
 */

export type SeaStatePoint = {
  lat: number;
  lng: number;
  /** 유의파고(m) */
  hsM: number | null;
  /** 파주기(s) */
  periodS: number | null;
  /** 너울 높이(m) */
  swellM: number | null;
  /** 10m 평균 풍속(m/s) */
  windMs: number | null;
  /** 10m 돌풍(m/s) */
  gustMs: number | null;
  windDirDeg: number | null;
  /** 모델 시각 (UTC ISO) */
  at: string | null;
};

export type SeaStateBand = "calm" | "moderate" | "rough" | "very-rough";

/** 파고 구간. 해상 실무에서 쓰는 대략의 경계(1.25m / 2.5m / 4m)를 따른다. */
export function seaStateBand(hsM: number | null): SeaStateBand | null {
  if (hsM === null || !Number.isFinite(hsM)) return null;
  if (hsM < 1.25) return "calm";
  if (hsM < 2.5) return "moderate";
  if (hsM < 4) return "rough";
  return "very-rough";
}

/** WMO 보퍼트 풍력계급 (m/s) */
export function beaufortFromMs(ms: number | null): number | null {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return null;
  const limits = [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7];
  let scale = 0;
  for (const limit of limits) {
    if (ms < limit) return scale;
    scale += 1;
  }
  return 12;
}

export type WindRisk = "gale" | "strong" | null;

/**
 * 강풍 주의. 평균 13.9m/s(7B) 이상이면 주의, 돌풍 20.8m/s(8B) 이상이면 강풍 경보로 읽는다.
 * 선박 크기·적재에 따라 체감이 달라 참고값이다.
 */
export function windRisk(p: Pick<SeaStatePoint, "windMs" | "gustMs">): WindRisk {
  const gust = p.gustMs ?? 0;
  const wind = p.windMs ?? 0;
  if (gust >= 20.8 || wind >= 17.2) return "gale";
  if (gust >= 17.2 || wind >= 13.9) return "strong";
  return null;
}

type OpenMeteoCurrent = {
  current?: Record<string, unknown> | null;
};

function asList(json: unknown): OpenMeteoCurrent[] {
  if (Array.isArray(json)) return json.filter((x): x is OpenMeteoCurrent => Boolean(x) && typeof x === "object");
  if (json && typeof json === "object") return [json as OpenMeteoCurrent];
  return [];
}

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function iso(v: unknown): string | null {
  if (typeof v !== "string" || !v) return null;
  // Open-Meteo는 timezone=GMT 로 받아도 "2026-12-09T01:45"처럼 Z 없이 준다. UTC로 읽는다.
  const withZone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(v) ? `${v}Z` : v;
  const t = Date.parse(withZone);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** Open-Meteo Marine 응답(위치 1곳 또는 여러 곳) → 파고 값 목록 */
export function parseMarineCurrent(json: unknown): Array<
  Pick<SeaStatePoint, "hsM" | "periodS" | "swellM" | "at">
> {
  return asList(json).map((item) => {
    const c = item.current ?? {};
    return {
      hsM: num(c.wave_height),
      periodS: num(c.wave_period),
      swellM: num(c.swell_wave_height),
      at: iso(c.time),
    };
  });
}

/** Open-Meteo Forecast 응답 → 10m 바람 목록 */
export function parseWindCurrent(json: unknown): Array<
  Pick<SeaStatePoint, "windMs" | "gustMs" | "windDirDeg">
> {
  return asList(json).map((item) => {
    const c = item.current ?? {};
    return {
      windMs: num(c.wind_speed_10m),
      gustMs: num(c.wind_gusts_10m),
      windDirDeg: num(c.wind_direction_10m),
    };
  });
}

/** 파고·바람을 한 점으로 합친다. 두 호출의 위치 순서가 같다는 전제(같은 좌표 목록). */
export function mergeSeaState(
  points: ReadonlyArray<{ lat: number; lng: number }>,
  marine: ReturnType<typeof parseMarineCurrent>,
  wind: ReturnType<typeof parseWindCurrent>,
): SeaStatePoint[] {
  return points.map((p, i) => {
    const m = marine[i] ?? { hsM: null, periodS: null, swellM: null, at: null };
    const w = wind[i] ?? { windMs: null, gustMs: null, windDirDeg: null };
    return { ...p, ...m, ...w };
  });
}

/** 화면·검증용 좌표 문자열: "lat,lng;lat,lng" */
export function formatPointQuery(points: ReadonlyArray<{ lat: number; lng: number }>): string {
  return points.map((p) => `${p.lat.toFixed(2)},${p.lng.toFixed(2)}`).join(";");
}

export type ParsedPointQuery = { points: Array<{ lat: number; lng: number }>; invalid: boolean };

/** 요청 좌표 파싱. 최대 maxPoints개, 범위를 벗어난 값은 버린다. */
export function parsePointQuery(raw: string | null, maxPoints = 12): ParsedPointQuery {
  if (!raw) return { points: [], invalid: true };
  const out: Array<{ lat: number; lng: number }> = [];
  for (const chunk of raw.split(";")) {
    const [latRaw, lngRaw] = chunk.split(",");
    const lat = Number(latRaw);
    const lng = Number(lngRaw);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { points: [], invalid: true };
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return { points: [], invalid: true };
    out.push({ lat, lng });
    if (out.length >= maxPoints) break;
  }
  if (out.length === 0) return { points: [], invalid: true };
  return { points: out, invalid: false };
}
