/**
 * ADS-B Exchange (RapidAPI) 보강 수집 — 순수 로직. Worker(workers/cron-ingest/src/adsbxDensify.ts)가 쓴다.
 *
 * 왜 이렇게 좁게 쓰나:
 *  - RapidAPI 플랜은 월 호출 수 한도가 있고(현재 1만), 한 번에 반경 250NM 원 하나만 준다. 전 세계 일괄 조회(/all) 없음.
 *  - 전역 표본은 OpenSky 전세계 스냅숏(과 adsb.lol 12→15거점 회전)이 맡는다. 유료 쿼터는 허브가 얇게 자르는 곳만 촘촘히 채운다.
 *  - D1 항공기 위치는 군용 25분·민항 55분 안의 것만 화면에 쓴다(ADSB_D1_TTL_MS·ADSB_CIV_D1_TTL_MS).
 *    지점마다 45분 간격으로 갱신하면 두 창 안에 들어간다.
 *
 * ── 월 호출 수 계산(2026-12-15 고침) ────────────────────────────
 * 크론은 10분 간격이므로 "45분마다"는 실제로는 **50분마다** 부른다(45분이 지난 뒤 첫 틱이 50분).
 *   지점당 1,440 / 50 = 28.8회/일 → 31일이면 893회
 *   7지점 × 893 = **6,251회/월** → 상한 6,500 안(웹 조회용 3,749회 남김)
 * 예전 주석은 45분을 그대로 나눠 960회/지점으로 잡았는데, 그러면 7지점이 6,720~6,944회라
 * 상한을 넘는다. 지금 숫자는 크론 간격까지 반영한 실제값이다.
 */

/** RapidAPI 공통 키 형식: <10hex>msh<hex>p<hex>jsn<hex> (adsbClient.isRapidApiKey 와 같은 규칙) */
export function isRapidKey(key: string | null | undefined): boolean {
  return typeof key === "string" && /^[0-9a-f]{8,12}msh[0-9a-f]+p[0-9a-f]+jsn[0-9a-f]+$/i.test(key.trim());
}

export const RAPID_HOST = "adsbexchange-com1.p.rapidapi.com";
export const RAPID_MAX_DIST_NM = 250;

export function rapidHeaders(key: string): Record<string, string> {
  return {
    Accept: "application/json",
    "User-Agent": "StraitDesk/1.0",
    "x-rapidapi-key": key.trim(),
    "x-rapidapi-host": RAPID_HOST,
  };
}

export function rapidLatLonUrl(lat: number, lng: number, distNm = RAPID_MAX_DIST_NM): string {
  const d = Math.min(RAPID_MAX_DIST_NM, Math.max(25, Math.round(distNm)));
  return `https://${RAPID_HOST}/v2/lat/${lat}/lon/${lng}/dist/${d}/`;
}

export type DensifyPoint = { id: string; lat: number; lng: number; nameKo: string };

/**
 * 보강 지점 — 해운 위험 해역 3곳에서 **전 대륙 7곳**으로 넓혔다(2026-12-15).
 *
 * 앞의 셋은 원래 목적(해운 위험 해역: 허브가 구역당 80대로 자르는 곳)이고,
 * 뒤의 넷은 OpenSky 전세계 층이 막힌 회선에서도 대륙마다 촘촘한 원본을 하나씩
 * 갖게 하려고 넣었다. 좌표는 adsb.lol 250NM 실측에서 기체가 실제로 잡힌 곳이다
 * (2026-12-15 08:1x KST · 괄호는 응답 기체 수): 뉴욕 523 · 프랑크푸르트 156 ·
 * 도쿄 168 · 상파울루 89 · 카이로 20(수에즈·홍해 북부까지 250NM 안).
 *
 * 카이로는 그래서 홍해 북부(수에즈)까지 덮는다 — 예전 `red-sea-north` 를 따로 두지 않고
 * 같은 호출로 수에즈와 이집트·동지중해를 같이 가져간다(지점 수를 늘리지 않으려는 선택).
 * 서아프리카(라고스)·동아프리카(나이로비)는 그 시간대 수신기가 0대라 넣지 않았다.
 */
export const DENSIFY_POINTS: readonly DensifyPoint[] = [
  { id: "hormuz", lat: 26.4, lng: 56.4, nameKo: "호르무즈·오만만" },
  { id: "bab-el-mandeb", lat: 13.5, lng: 43.0, nameKo: "바브엘만데브·아덴만" },
  { id: "cairo", lat: 30.1, lng: 31.4, nameKo: "이집트·수에즈·홍해 북부" },
  { id: "new-york", lat: 40.7, lng: -74.0, nameKo: "미국 동부·뉴욕" },
  { id: "frankfurt", lat: 50.0, lng: 8.5, nameKo: "중부 유럽·프랑크푸르트" },
  { id: "tokyo", lat: 35.7, lng: 139.7, nameKo: "동아시아·도쿄" },
  { id: "saopaulo", lat: -23.4, lng: -46.5, nameKo: "남미·상파울루" },
];

/** 지점 갱신 기준(분) — 크론이 10분 간격이라 실제로는 50분마다 돈다(위 계산 참조) */
export const DENSIFY_REFRESH_MIN = 45;
/** 지점당 한 번에 받는 기체 상한 (D1 쓰기량 보호) */
export const DENSIFY_MAX_AIRCRAFT_PER_POINT = 600;
/** 월 상한 기본값 — 플랜 1만에서 웹 사용자 조회용으로 약 3,500을 남긴다 */
export const DENSIFY_DEFAULT_MONTHLY_CAP = 6_500;
/** 달 초에 몰아 쓰지 않도록 허용하는 선행 여유 */
export const DENSIFY_PACE_BURST = 30;
/**
 * 한 틱에 부를 수 있는 지점 수.
 *
 * 지점이 7개라 3개로 막으면 밀린 지점이 다음 틱으로 넘어가 갱신 간격이 50분을 넘고,
 * 민항 D1 신선도(55분) 밖으로 밀린다. 4로 두면 밀린 것이 한 틱 안에서 거의 다 소화된다.
 */
export const DENSIFY_MAX_PER_TICK = 4;
/** 수집 크론 간격(분) — 실제 갱신 간격을 계산할 때 쓴다 */
export const DENSIFY_CRON_TICK_MIN = 10;

export function monthKeyUtc(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * 실제 갱신 간격(분). 크론이 10분 간격이라 45분 기준은 50분이 된다.
 * 월 호출 수를 셀 때 45 로 나누면 5분의 차이가 한 달에 지점당 67회, 7지점이면 470회 넘게 틀린다.
 */
export function densifyIntervalMin(
  refreshMin: number = DENSIFY_REFRESH_MIN,
  tickMin: number = DENSIFY_CRON_TICK_MIN,
): number {
  const tick = Math.max(1, tickMin);
  return Math.max(tick, Math.ceil(Math.max(1, refreshMin) / tick) * tick);
}

/** 이 설정으로 한 달에 나가는 호출 수(지점 수 × 하루 회차 × 일수) */
export function densifyMonthlyCalls(options?: {
  points?: number;
  refreshMin?: number;
  tickMin?: number;
  days?: number;
}): number {
  const points = options?.points ?? DENSIFY_POINTS.length;
  const interval = densifyIntervalMin(options?.refreshMin, options?.tickMin);
  const days = options?.days ?? 31; // 가장 긴 달 기준 — 상한이 여기서 가장 빡빡하다
  return points * Math.ceil((24 * 60) / interval) * days;
}

/** 이번 달 경과 비율 (UTC, 0~1) */
export function monthFraction(now: Date): number {
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  return Math.min(1, Math.max(0, (now.getTime() - start) / (end - start)));
}

/**
 * 이번 틱에 부를 지점. 월 상한을 넘지 않고, 시간 경과에 비해 앞서 쓰지 않으며(페이스),
 * 마지막 호출이 DENSIFY_REFRESH_MIN 보다 오래된 지점만, 오래된 순으로.
 */
export function dueDensifyPoints(
  lastAt: Record<string, string | undefined>,
  callsThisMonth: number,
  cap: number,
  now: Date,
  points: readonly DensifyPoint[] = DENSIFY_POINTS,
  max = DENSIFY_MAX_PER_TICK,
): DensifyPoint[] {
  if (callsThisMonth >= cap) return [];
  const allowedByPace = Math.ceil(cap * monthFraction(now)) + DENSIFY_PACE_BURST;
  const room = Math.min(cap - callsThisMonth, allowedByPace - callsThisMonth);
  if (room <= 0) return [];
  const nowMs = now.getTime();
  const due = points
    .map((p) => {
      const t = Date.parse(lastAt[p.id] ?? "");
      return { p, t: Number.isFinite(t) ? t : 0 };
    })
    .filter((x) => nowMs - x.t >= DENSIFY_REFRESH_MIN * 60_000)
    .sort((a, b) => a.t - b.t)
    .map((x) => x.p);
  return due.slice(0, Math.min(max, room));
}
