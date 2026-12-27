/**
 * 제목에 나라 이름만 있고 도시가 없을 때, 본문에서 찾은 도시가 그 나라 안에 있는지 본다.
 *
 * 2026-12-23 4차 점검: 「Drone strike hits US base in Iraq」 본문의 «Tehran denied involvement»에서
 * 테헤란이 사건 자리로 잡혔다. 본문 도시는 발표·배후 주체의 수도인 경우가 많아, 제목이 가리킨 나라
 * 밖이면 쓰지 않는다. 상자는 대략이며 겹치는 쪽(이라크 동쪽∩이란 서쪽)은 받아들이는 방향으로 틀린다.
 */
type Bounds = { west: number; south: number; east: number; north: number };

const COUNTRIES: Array<{ re: RegExp; box: Bounds }> = [
  { re: /\biraq\w*\b|이라크/i, box: { west: 38.7, south: 29, east: 48.8, north: 37.5 } },
  { re: /\biran(?!ian-backed|-backed)\w*\b|이란/i, box: { west: 44, south: 25, east: 63.4, north: 39.8 } },
  { re: /\bsyria\w*\b|시리아/i, box: { west: 35.6, south: 32.3, east: 42.4, north: 37.4 } },
  { re: /\blebanon\b|\blebanese\b|레바논/i, box: { west: 35.1, south: 33, east: 36.7, north: 34.7 } },
  { re: /\bisrael\w*\b|이스라엘/i, box: { west: 34.2, south: 29.4, east: 35.95, north: 33.4 } },
  { re: /\bgaza\b|가자/i, box: { west: 34.2, south: 31.2, east: 34.6, north: 31.6 } },
  { re: /\byemen\w*\b|예멘/i, box: { west: 42.5, south: 12.1, east: 54, north: 19 } },
  { re: /\bkuwait\w*\b|쿠웨이트/i, box: { west: 46.5, south: 28.5, east: 48.5, north: 30.1 } },
  { re: /\bjordan\w*\b|요르단/i, box: { west: 34.9, south: 29.2, east: 39.3, north: 33.4 } },
  { re: /\bqatar\w*\b|카타르/i, box: { west: 50.7, south: 24.4, east: 51.7, north: 26.2 } },
  { re: /\bbahrain\w*\b|바레인/i, box: { west: 50.3, south: 25.8, east: 50.8, north: 26.4 } },
  { re: /\bukrain\w*\b|우크라이나/i, box: { west: 22, south: 44.3, east: 40.3, north: 52.4 } },
  { re: /\btaiwan\w*\b|대만/i, box: { west: 118, south: 21.8, east: 122.1, north: 26.5 } },
  // 2026-12-26 점검: 미얀마 기사의 「tyre」(타이어)가 레바논 티레로 찍혔다. 전선 피드가 자주 다루는 나라를 더한다.
  // 「수단」은 한국어에서 「방법」이라는 흔한 낱말이라 영어 꼴만 본다
  { re: /\bmyanmar\b|\bburm(?:a|ese)\b|미얀마/i, box: { west: 92.1, south: 9.6, east: 101.2, north: 28.6 } },
  { re: /\bsudan\w*\b/i, box: { west: 21.8, south: 3.4, east: 38.7, north: 22.3 } },
  { re: /\bafghan\w*\b|아프가니스탄/i, box: { west: 60.4, south: 29.3, east: 75.1, north: 38.6 } },
  { re: /\bpakistan\w*\b|파키스탄/i, box: { west: 60.8, south: 23.6, east: 77.9, north: 37.1 } },
];

/** 제목이 가리키는 나라 상자들. 나라 이름이 없으면 빈 배열. */
export function titleCountryBoxes(title: string): Bounds[] {
  return COUNTRIES.filter((c) => c.re.test(title)).map((c) => c.box);
}

/** 제목이 나라를 가리키는데 이 점이 그 어느 나라 상자에도 없으면 false */
export function pointFitsTitleCountries(title: string, lat: number, lng: number): boolean {
  const boxes = titleCountryBoxes(title);
  if (boxes.length === 0) return true;
  return boxes.some((b) => lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east);
}
