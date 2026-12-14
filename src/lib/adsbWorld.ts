/**
 * ADS-B 전 세계 폴링.
 *
 * 군용은 `/v2/mil` 한 번으로 전 세계.
 * 민항은 adsb.lol 격자 — 그런데 adsb.lol 은 **반경 250NM 상한**이다
 * (2026-12-14 라이브 확인: 250 을 넘기면 `403 radius exceeds 250 NM`).
 * 2026-09-24 에는 1500NM 까지 답했고 그때 1000NM 으로 넓혀 두었는데, 그 뒤로
 * 상한이 조여 모든 허브가 403 이 됐다. 그래서 지금은
 *   · 전 세계 층 = OpenSky 전세계 스냅숏 (`openSkyWorld.ts`)
 *   · 지역 밀도 층 = adsb.lol 250NM 원 (허브 1곳/회)
 * 으로 나눠 받는다. 키가 있으면 ADSBexchange `/v2/all` 한 번이 격자를 대체한다.
 * 셀 단위로 얇혀 한 지역이 상한을 다 먹지 않게 한다.
 */

/**
 * adsb.lol 이 받는 최대 반경(NM). API 스키마(`/v2/point`)가 maximum 250 이고,
 * 넘기면 403 이다 — 이 상수를 넘겨 요청하지 말 것.
 */
export const ADSB_LOL_MAX_DIST_NM = 250;
/** 격자 허브 반경 — 상한과 같은 값. 키를 받으면 넓어지지 않는다(서버 상한). */
export const ADSB_LOL_RADIUS_NM = ADSB_LOL_MAX_DIST_NM;
/** adsb.lol 무료(키 없음) 한도 — IP당 하루 500회 */
export const ADSB_LOL_FREE_DAILY_REQUESTS = 500;
/** 수집 크론 간격(`*\/10 * * * *`)에 맞춘 하루 실행 횟수 */
export const ADSB_CRON_TICKS_PER_DAY = 144;

export type AdsbWorldHub = { id: string; lat: number; lng: number };

/**
 * 250NM 원으로 대륙과 주요 대양 항로를 훑는 중심점.
 *
 * 반경이 250NM 이라 한 허브가 덮는 넓이는 예전(1000NM)의 16분의 1이다.
 * 전 세계를 이 격자만으로 채우지는 못하므로(한도·호출 수), 전 세계 층은
 * OpenSky 가 맡고 여기 허브는 **지정학적으로 보는 해역의 밀도**를 올리는 데 쓴다.
 * 목록은 대륙·대양을 골고루 남겨 두어 한도가 늘면 그대로 넓혀 쓸 수 있게 한다.
 */
export const ADSB_WORLD_HUBS: readonly AdsbWorldHub[] = [
  { id: "us-east", lat: 39, lng: -80 },
  { id: "us-west", lat: 38, lng: -118 },
  { id: "alaska", lat: 64, lng: -152 },
  { id: "hawaii", lat: 21, lng: -157 },
  { id: "mexico", lat: 23, lng: -102 },
  { id: "brazil", lat: -12, lng: -50 },
  { id: "andes", lat: -15, lng: -72 },
  { id: "south-cone", lat: -35, lng: -65 },
  { id: "europe", lat: 50, lng: 10 },
  { id: "moscow", lat: 56, lng: 40 },
  { id: "west-africa", lat: 8, lng: 0 },
  { id: "east-africa", lat: 0, lng: 35 },
  { id: "south-africa", lat: -26, lng: 26 },
  { id: "gulf", lat: 26, lng: 50 },
  { id: "india", lat: 22, lng: 78 },
  { id: "se-asia", lat: 8, lng: 108 },
  { id: "east-asia", lat: 35, lng: 128 },
  { id: "china-west", lat: 40, lng: 90 },
  { id: "siberia", lat: 60, lng: 95 },
  { id: "australia", lat: -25, lng: 135 },
  { id: "nz", lat: -41, lng: 174 },
  // 북극 — 극횡단 항공로·북극항로 위 기체 (수신기가 닿는 만큼만 잡힌다)
  { id: "arctic-canada", lat: 72, lng: -95 },
  { id: "greenland-svalbard", lat: 76, lng: 5 },
  { id: "arctic-siberia", lat: 74, lng: 100 },
  { id: "chukotka-bering", lat: 67, lng: -175 },
  // 대양 한가운데 — 섬·원양 항로 위를 지나는 기체. 수신기가 닿는 만큼만 잡힌다 (지상 수신 한계).
  { id: "north-atlantic", lat: 45, lng: -35 },
  { id: "south-atlantic", lat: -20, lng: -15 },
  { id: "central-indian", lat: -12, lng: 75 },
  { id: "north-pacific", lat: 40, lng: 175 },
  { id: "central-pacific", lat: 3, lng: -160 },
  { id: "west-central-pacific", lat: 2, lng: 170 },
  { id: "south-pacific", lat: -15, lng: -140 },
];

/**
 * adsb.lol 원 조회 주소. 반경은 서버 상한(250NM)으로 자른다 —
 * 상한을 넘긴 값이 나가면 그 허브는 403 으로 통째로 비고, 화면에는 그 지역만 사라진다.
 */
export function adsbLolPointUrl(
  lat: number,
  lng: number,
  distNm: number = ADSB_LOL_RADIUS_NM,
): string {
  const dist = Math.min(ADSB_LOL_MAX_DIST_NM, Math.max(25, Math.round(distNm)));
  return `https://api.adsb.lol/v2/point/${lat}/${lng}/${dist}`;
}

/**
 * 이번 실행에서 부를 허브 수.
 *
 * 키가 없으면 IP당 하루 500회(공유 egress 라 더 빨리 준다)라 144번 도는 크론에서
 * 3곳 남짓이 한계다. 키(feeder 7,200회/일 등)가 있으면 허브 전체를 매번 돌 수 있다.
 */
export function adsbLolHubsPerTick(options: {
  hasKey: boolean;
  dailyBudget?: number;
  ticksPerDay?: number;
}): number {
  const ticks = Math.max(1, options.ticksPerDay ?? ADSB_CRON_TICKS_PER_DAY);
  const budget = options.hasKey
    ? Number.POSITIVE_INFINITY
    : Math.max(1, options.dailyBudget ?? ADSB_LOL_FREE_DAILY_REQUESTS);
  return Math.max(1, Math.floor(budget / ticks));
}

/**
 * 허브를 실행마다 돌려 가며 `batchSize` 개만 고른다.
 *
 * 고정 순서로 앞에서 자르면 매번 같은 대륙만 갱신되고 나머지는 신선도(TTL)에서
 * 빠진다 — 예전에 피드 앞쪽만 잘라 한 지역만 남던 것과 같은 실수다.
 */
export function pickHubBatch<T>(
  hubs: readonly T[],
  tickIndex: number,
  batchSize: number,
): T[] {
  const total = hubs.length;
  if (total === 0) return [];
  const size = Math.min(Math.max(1, Math.floor(batchSize)), total);
  if (size >= total) return [...hubs];
  const start = ((Math.floor(tickIndex) * size) % total + total) % total;
  const out: T[] = [];
  for (let i = 0; i < size; i += 1) out.push(hubs[(start + i) % total]!);
  return out;
}

export async function mapPool<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Math.min(Math.max(1, limit), items.length);
  async function run(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      out[index] = await fn(items[index]!);
    }
  }
  await Promise.all(Array.from({ length: workers }, () => run()));
  return out;
}

/**
 * 피드 앞쪽(ICAO hex 순)만 자르면 한 나라로 몰린다.
 * 위경도 셀에 상한을 두고 라운드로빈으로 전 세계에 나눠 담는다.
 */
export function thinWorldwide<T extends { lat: number; lng: number }>(
  items: readonly T[],
  options: { cellDeg: number; perCell: number; max: number },
): T[] {
  const cell = options.cellDeg;
  if (cell <= 0 || options.max <= 0) return [];
  const cells = new Map<string, T[]>();
  for (const item of items) {
    if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) continue;
    const key = `${Math.floor(item.lat / cell)}:${Math.floor(item.lng / cell)}`;
    const bucket = cells.get(key);
    if (!bucket) cells.set(key, [item]);
    else if (bucket.length < options.perCell) bucket.push(item);
  }
  const buckets = [...cells.values()];
  const out: T[] = [];
  for (let round = 0; out.length < options.max; round += 1) {
    let added = false;
    for (const bucket of buckets) {
      const item = bucket[round];
      if (!item) continue;
      out.push(item);
      added = true;
      if (out.length >= options.max) break;
    }
    if (!added) break;
  }
  return out;
}
