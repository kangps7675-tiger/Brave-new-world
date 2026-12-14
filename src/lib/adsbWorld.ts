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
 *
 * 허브는 무료 한도(하루 500회)에 맞춰 **전 대륙 12거점**만 4틱(40분)에 한 바퀴 돈다
 * (`ADSB_CORE_HUBS`). 예전처럼 32거점을 3곳씩 돌면 한 바퀴가 110분이라, D1 신선도
 * 안에서 동아시아·호주·남미가 만료돼 지구본에 한 지역만 남았다.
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
 * 무료 한도(하루 500회) 안에서 전 대륙을 24시간 돌리는 12거점.
 *
 * 반경이 250NM(adsb.lol 상한)이라 원 하나가 덮는 넓이는 좁다. 허브를 많이 두고
 * 드문드문 도는 대신 **사람과 항로가 몰린 12곳**을 4틱(40분)에 한 바퀴 돈다.
 * 목록 순서가 곧 회전 순서이고 한 틱에 3곳씩 나가므로, 묶음마다 대륙을 섞어 두었다 —
 * 한 틱이 429·403 으로 비어도 지구가 한쪽으로 쏠리지 않는다.
 *
 * 좌표는 라이브로 재 본 값이다(2026-12-15 UTC 17시대, adsb.lol 반경 250NM, 괄호는 응답 기체 수):
 * 프랑크푸르트 618 · 미국 서부 628 · 미국 동부 541 · 런던 495 · 상파울루 115 · 걸프 72 ·
 * 도쿄 46 · 뭄바이 43 · 대만 32 · 싱가포르 24 · 한국 16 · 시드니 16.
 * 남반구·동아시아 심야에는 원 하나가 10여 대까지 줄어든다 — 그 시간대의 실제 교통량이다.
 */
export const ADSB_CORE_HUBS: readonly AdsbWorldHub[] = [
  { id: "east-asia", lat: 36.5, lng: 127 }, // 한국·서해·동해
  { id: "us-east", lat: 39, lng: -77 }, // 미국 동부 (뉴욕·워싱턴)
  { id: "central-europe", lat: 50, lng: 8.5 }, // 프랑크푸르트·중부 유럽
  { id: "tokyo", lat: 35.5, lng: 139.5 }, // 일본·서태평양
  { id: "brazil", lat: -23, lng: -46 }, // 상파울루·남미
  { id: "uk", lat: 51.5, lng: -0.5 }, // 런던·북대서양 동편
  { id: "taiwan", lat: 24, lng: 120.5 }, // 대만·남중국해
  { id: "us-west", lat: 37, lng: -120 }, // 미국 서부 (LA·샌프란시스코)
  { id: "gulf", lat: 26, lng: 52 }, // 호르무즈·걸프
  { id: "singapore", lat: 2, lng: 104 }, // 싱가포르·말라카
  { id: "india", lat: 19, lng: 73 }, // 뭄바이·인도
  { id: "sydney", lat: -33.9, lng: 151.2 }, // 시드니·호주
];

/**
 * 키가 있을 때 넓히는 추가 거점 — 극지·대양·저밀도 지역.
 *
 * 무료 회전에는 넣지 않는다. 한 바퀴가 길어지면 D1 신선도 안에서 허브가 만료돼
 * 지구본에서 그 대륙이 사라진다 — 거점을 늘리려면 `ADSB_LOL_DAILY_REQUESTS` 도 같이 올려야 한다.
 */
export const ADSB_EXTRA_HUBS: readonly AdsbWorldHub[] = [
  { id: "alaska", lat: 64, lng: -152 },
  { id: "hawaii", lat: 21, lng: -157 },
  { id: "mexico", lat: 23, lng: -102 },
  { id: "andes", lat: -15, lng: -72 },
  { id: "south-cone", lat: -35, lng: -65 },
  { id: "amazon", lat: -12, lng: -50 },
  { id: "moscow", lat: 56, lng: 40 },
  { id: "west-africa", lat: 8, lng: 0 },
  { id: "east-africa", lat: 0, lng: 35 },
  { id: "south-africa", lat: -26, lng: 26 },
  { id: "china-west", lat: 40, lng: 90 },
  { id: "siberia", lat: 60, lng: 95 },
  { id: "australia-outback", lat: -25, lng: 135 },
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

/** 전체 거점 — 키(또는 넉넉한 예산)가 있어 한 바퀴에 다 돌 수 있을 때만 쓴다. */
export const ADSB_WORLD_HUBS: readonly AdsbWorldHub[] = [
  ...ADSB_CORE_HUBS,
  ...ADSB_EXTRA_HUBS,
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
 * 허브 회전 한 바퀴에 걸리는 시간(ms).
 *
 * D1 민항 신선도(`ADSB_CIV_D1_TTL_MS`)가 이 값보다 길어야, 한 바퀴 도는 동안 먼저 돈
 * 허브가 신선도에서 빠지지 않는다. 거점을 늘리거나 예산을 줄이면 여기가 같이 늘어난다.
 */
export function adsbRotationCycleMs(
  hubsPerTick: number,
  hubCount: number = ADSB_CORE_HUBS.length,
): number {
  const size = Math.max(1, Math.floor(hubsPerTick));
  const ticks = Math.ceil(Math.max(0, hubCount) / size);
  return ticks * ((24 * 60 * 60_000) / ADSB_CRON_TICKS_PER_DAY);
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
