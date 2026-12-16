/**
 * 해·달·행성의 위치 — 날짜와 시각만으로 계산한다. 서버나 외부 API를 부르지 않는다.
 *
 * 해는 평균 근점이각 식(오차 약 0.01도), 달은 Meeus 『천문 알고리즘』 47장의 주요 항(경도 약 0.01도,
 * 거리 약 10km), 행성은 Schlyter의 궤도요소(수 분의 1도~1도)를 쓴다. 장식 수준을 넘어
 * 지구본 둘레의 하늘을 실제 모양으로 그릴 만큼의 정밀도다. 시간은 UTC를 TT로 보고
 * 그 차이(약 70초)는 무시한다.
 *
 * 돌려주는 `lat`·`lng`는 그 천체가 머리 위에 있는 지구 위의 점(해하점·달하점)이다.
 * 지구본 카메라가 이미 위도·경도로 움직이므로 같은 좌표계로 맞춰 두는 편이 편하다.
 * 적경·적위는 그 시각의 평균 분점 기준이다(별 목록의 J2000과 다르다).
 */

const RAD = Math.PI / 180;
export const EARTH_RADIUS_KM = 6378.137;
export const AU_KM = 149_597_870.7;
export const SUN_RADIUS_KM = 695_700;
export const MOON_RADIUS_KM = 1737.4;

export type CelestialPoint = {
  /** 그 천체가 천정에 있는 지구 위 위도(도) */
  lat: number;
  /** 그 천체가 천정에 있는 지구 위 경도(도, -180~180) */
  lng: number;
  /** 적경(도, 0~360) */
  ra: number;
  /** 적위(도) */
  dec: number;
  /** 지구 중심에서 천체까지 거리(km) */
  distanceKm: number;
};

function norm360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function normLng(deg: number): number {
  const v = norm360(deg + 180) - 180;
  return v === -180 ? 180 : v;
}

/** J2000.0(2000-01-01 12:00 TT)부터 지난 날수. UTC와의 차이(약 1분)는 무시한다. */
export function daysSinceJ2000(date: Date): number {
  return date.getTime() / 86_400_000 + 2_440_587.5 - 2_451_545;
}

/** 그리니치 항성시(도) */
function gmstDeg(n: number): number {
  return norm360(280.46061837 + 360.98564736629 * n);
}

function toSubpoint(raDeg: number, decDeg: number, n: number, distanceKm: number): CelestialPoint {
  return {
    lat: decDeg,
    lng: normLng(raDeg - gmstDeg(n)),
    ra: norm360(raDeg),
    dec: decDeg,
    distanceKm,
  };
}

/** 그 시각의 황도 기울기(도) */
function obliquityDeg(n: number): number {
  const t = n / 36525;
  return 23.439291 - 0.0130042 * t;
}

/** 황도 좌표(λ, β) → 적도 좌표(ra, dec). 단위는 도. */
function eclipticToEquatorial(
  lambdaDeg: number,
  betaDeg: number,
  n: number,
): { ra: number; dec: number } {
  const l = lambdaDeg * RAD;
  const b = betaDeg * RAD;
  const e = obliquityDeg(n) * RAD;
  const sinDec = Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l);
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  return { ra: norm360(ra / RAD), dec: Math.asin(sinDec) / RAD };
}

/** 해의 황경(도)과 지구까지 거리(AU) */
function sunEcliptic(n: number): { lambda: number; au: number } {
  const meanLongitude = norm360(280.46 + 0.9856474 * n);
  const g = norm360(357.528 + 0.9856003 * n) * RAD;
  const lambda = meanLongitude + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g);
  const au = 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g);
  return { lambda, au };
}

export function sunPoint(date: Date): CelestialPoint {
  const n = daysSinceJ2000(date);
  const { lambda, au } = sunEcliptic(n);
  const { ra, dec } = eclipticToEquatorial(lambda, 0, n);
  return toSubpoint(ra, dec, n, au * AU_KM);
}

/** 태양이 머리 위에 있는 점(직하점) — `sunAzimuthDeg`가 쓰는 좌표 */
export type SunOverheadPoint = {
  /** 적위(도) = 직하점 위도 */
  lat: number;
  /** 직하점 경도(도, -180~180) */
  lon: number;
};

/**
 * 지구 위의 한 지점에서 본 태양의 방위각(도, 0~360, 북에서 시계 방향).
 * 태양이 바로 위에 있는 점(직하점)을 향하는 대권의 초기 방위각과 같다.
 * 산맥 음영의 빛 방향을 태양 쪽으로 맞추는 데 쓴다.
 *
 * 직하점과 지점이 겹치면 방향이 정할 수 없으므로 0(북)을 돌려준다.
 */
export function sunAzimuthDeg(
  latDeg: number,
  lngDeg: number,
  overhead: SunOverheadPoint,
): number {
  const lat1 = latDeg * RAD;
  const lat2 = overhead.lat * RAD;
  const dLng = (overhead.lon - lngDeg) * RAD;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  if (Math.abs(x) < 1e-12 && Math.abs(y) < 1e-12) return 0;
  return norm360(Math.atan2(y, x) / RAD);
}

// Meeus 47장. 열 순서: D, M, M′, F, 계수(경도 항은 sin, 거리 항은 cos). 경도·위도는 1e-6도, 거리는 km.
const MOON_LON_TERMS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618],
  [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332], [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066],
  [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720],
  [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528], [0, 0, 1, -2, 10980],
  [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034], [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888],
  [2, 1, 0, 0, -6766], [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036],
  [2, 0, 2, 0, 3994], [4, 0, 0, 0, 3861], [2, 0, -3, 0, 3665],
];
const MOON_LAT_TERMS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8247], [2, 0, -2, -1, 4324],
];
const MOON_DIST_TERMS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [0, 0, 1, 0, -20905355], [2, 0, -1, 0, -3699111], [2, 0, 0, 0, -2955968], [0, 0, 2, 0, -569925],
  [0, 1, 0, 0, 48888], [0, 0, 0, 2, -3149], [2, 0, -2, 0, 246158], [2, -1, -1, 0, -152138],
  [2, 0, 1, 0, -170733], [2, -1, 0, 0, -204586], [0, 1, -1, 0, -129620], [1, 0, 0, 0, 108743],
  [0, 1, 1, 0, 104755], [2, 0, 0, -2, 10321], [0, 0, 1, -2, 79661], [4, 0, -1, 0, -34782],
  [0, 0, 3, 0, -23210], [4, 0, -2, 0, -21636], [2, 1, -1, 0, 24208], [2, 1, 0, 0, 30824],
  [1, 0, -1, 0, -8379], [1, 1, 0, 0, -16675], [2, -1, 1, 0, -12831], [2, 0, 2, 0, -10445],
  [4, 0, 0, 0, -11650], [2, 0, -3, 0, 14403],
];

/** 달의 황경·황위(도, 그 시각의 평균 분점)와 지구 중심까지 거리(km) */
function moonEcliptic(n: number): { lambda: number; beta: number; km: number } {
  const t = n / 36525;
  const lp = norm360(218.3164477 + 481267.88123421 * t);
  const d = norm360(297.8501921 + 445267.1114034 * t) * RAD;
  const m = norm360(357.5291092 + 35999.0502909 * t) * RAD;
  const mp = norm360(134.9633964 + 477198.8675055 * t) * RAD;
  const f = norm360(93.272095 + 483202.0175233 * t) * RAD;
  const e = 1 - 0.002516 * t - 0.0000074 * t * t;
  const a1 = norm360(119.75 + 131.849 * t) * RAD;
  const a2 = norm360(53.09 + 479264.29 * t) * RAD;
  const a3 = norm360(313.45 + 481266.484 * t) * RAD;
  const lpRad = lp * RAD;

  const sum = (
    terms: typeof MOON_LON_TERMS,
    fn: (x: number) => number,
  ): number => {
    let total = 0;
    for (const [td, tm, tmp, tf, c] of terms) {
      const w = tm === 0 ? 1 : Math.abs(tm) === 1 ? e : e * e;
      total += c * w * fn(td * d + tm * m + tmp * mp + tf * f);
    }
    return total;
  };

  const sl =
    sum(MOON_LON_TERMS, Math.sin) +
    3958 * Math.sin(a1) +
    1962 * Math.sin(lpRad - f) +
    318 * Math.sin(a2);
  const sb =
    sum(MOON_LAT_TERMS, Math.sin) -
    2235 * Math.sin(lpRad) +
    382 * Math.sin(a3) +
    175 * Math.sin(a1 - f) +
    175 * Math.sin(a1 + f) +
    127 * Math.sin(lpRad - mp) -
    115 * Math.sin(lpRad + mp);
  const sr = sum(MOON_DIST_TERMS, Math.cos);
  return { lambda: lp + sl / 1e6, beta: sb / 1e6, km: 385000.56 + sr / 1000 };
}

export function moonPoint(date: Date): CelestialPoint {
  const n = daysSinceJ2000(date);
  const { lambda, beta, km } = moonEcliptic(n);
  const { ra, dec } = eclipticToEquatorial(lambda, beta, n);
  return toSubpoint(ra, dec, n, km);
}

export type PlanetName = "mercury" | "venus" | "mars" | "jupiter" | "saturn";

export type PlanetPoint = {
  name: PlanetName;
  /** 적경(도, 그 시각의 평균 분점) */
  ra: number;
  dec: number;
  /** 지구까지 거리(AU) */
  au: number;
  /** 겉보기 등급(작을수록 밝다) */
  mag: number;
};

type Elements = {
  N: [number, number];
  i: [number, number];
  w: [number, number];
  a: number;
  e: [number, number];
  M: [number, number];
};

// Paul Schlyter, "How to compute planetary positions". d는 1999-12-31 0시(UT)부터 지난 날수.
const ELEMENTS: Record<PlanetName, Elements> = {
  mercury: { N: [48.3313, 3.24587e-5], i: [7.0047, 5e-8], w: [29.1241, 1.01444e-5], a: 0.387098, e: [0.205635, 5.59e-10], M: [168.6562, 4.0923344368] },
  venus: { N: [76.6799, 2.4659e-5], i: [3.3946, 2.75e-8], w: [54.891, 1.38374e-5], a: 0.72333, e: [0.006773, -1.302e-9], M: [48.0052, 1.6021302244] },
  mars: { N: [49.5574, 2.11081e-5], i: [1.8497, -1.78e-8], w: [286.5016, 2.92961e-5], a: 1.523688, e: [0.093405, 2.516e-9], M: [18.6021, 0.5240207766] },
  jupiter: { N: [100.4542, 2.76854e-5], i: [1.303, -1.557e-7], w: [273.8777, 1.64505e-5], a: 5.20256, e: [0.048498, 4.469e-9], M: [19.895, 0.0830853001] },
  saturn: { N: [113.6634, 2.3898e-5], i: [2.4886, -1.081e-7], w: [339.3939, 2.97661e-5], a: 9.55475, e: [0.055546, -9.499e-9], M: [316.967, 0.0334442282] },
};

function kepler(mDeg: number, e: number): number {
  const m = norm360(mDeg) * RAD;
  let big = m + e * Math.sin(m) * (1 + e * Math.cos(m));
  for (let k = 0; k < 8; k++) {
    const d = (big - e * Math.sin(big) - m) / (1 - e * Math.cos(big));
    big -= d;
    if (Math.abs(d) < 1e-9) break;
  }
  return big;
}

/** 수성~토성의 지구 중심 적도 좌표와 등급 */
export function planetPoints(date: Date): PlanetPoint[] {
  const n = daysSinceJ2000(date);
  const d = n + 1.5;
  const at = (pair: [number, number]) => pair[0] + pair[1] * d;
  const sun = sunEcliptic(n);
  const sunLon = sun.lambda * RAD;
  // 태양의 지구 중심 직교 좌표(황도면)
  const xs = sun.au * Math.cos(sunLon);
  const ys = sun.au * Math.sin(sunLon);
  const mj = at(ELEMENTS.jupiter.M);
  const ms = at(ELEMENTS.saturn.M);
  const ecl = obliquityDeg(n) * RAD;

  const result: PlanetPoint[] = [];
  for (const name of Object.keys(ELEMENTS) as PlanetName[]) {
    const el = ELEMENTS[name];
    const node = at(el.N) * RAD;
    const incl = at(el.i) * RAD;
    const peri = at(el.w);
    const ecc = at(el.e);
    const big = kepler(at(el.M), ecc);
    const xv = el.a * (Math.cos(big) - ecc);
    const yv = el.a * Math.sqrt(1 - ecc * ecc) * Math.sin(big);
    const r = Math.hypot(xv, yv);
    const v = Math.atan2(yv, xv);
    const vw = v + peri * RAD;
    let xh = r * (Math.cos(node) * Math.cos(vw) - Math.sin(node) * Math.sin(vw) * Math.cos(incl));
    let yh = r * (Math.sin(node) * Math.cos(vw) + Math.cos(node) * Math.sin(vw) * Math.cos(incl));
    let zh = r * Math.sin(vw) * Math.sin(incl);

    // 목성·토성의 서로 끌어당김
    let dLon = 0;
    let dLat = 0;
    if (name === "jupiter") {
      dLon =
        -0.332 * Math.sin((2 * mj - 5 * ms - 67.6) * RAD) -
        0.056 * Math.sin((2 * mj - 2 * ms + 21) * RAD) +
        0.042 * Math.sin((3 * mj - 5 * ms + 21) * RAD) -
        0.036 * Math.sin((mj - 2 * ms) * RAD) +
        0.022 * Math.cos((mj - ms) * RAD) +
        0.023 * Math.sin((2 * mj - 3 * ms + 52) * RAD) -
        0.016 * Math.sin((mj - 5 * ms - 69) * RAD);
    } else if (name === "saturn") {
      dLon =
        0.812 * Math.sin((2 * mj - 5 * ms - 67.6) * RAD) -
        0.229 * Math.cos((2 * mj - 4 * ms - 2) * RAD) +
        0.119 * Math.sin((mj - 2 * ms - 3) * RAD) +
        0.046 * Math.sin((2 * mj - 6 * ms - 69) * RAD) +
        0.014 * Math.sin((mj - 3 * ms + 32) * RAD);
      dLat = -0.02 * Math.cos((2 * mj - 4 * ms - 2) * RAD) + 0.018 * Math.sin((2 * mj - 6 * ms - 49) * RAD);
    }
    if (dLon !== 0 || dLat !== 0) {
      const lon = Math.atan2(yh, xh) + dLon * RAD;
      const lat = Math.atan2(zh, Math.hypot(xh, yh)) + dLat * RAD;
      const rr = Math.hypot(xh, yh, zh);
      xh = rr * Math.cos(lat) * Math.cos(lon);
      yh = rr * Math.cos(lat) * Math.sin(lon);
      zh = rr * Math.sin(lat);
    }

    // 지구 중심 황도 좌표 → 적도 좌표
    const xg = xh + xs;
    const yg = yh + ys;
    const zg = zh;
    const xe = xg;
    const ye = yg * Math.cos(ecl) - zg * Math.sin(ecl);
    const ze = yg * Math.sin(ecl) + zg * Math.cos(ecl);
    const au = Math.hypot(xg, yg, zg);
    const ra = norm360(Math.atan2(ye, xe) / RAD);
    const dec = Math.atan2(ze, Math.hypot(xe, ye)) / RAD;

    // 위상각과 등급
    const rSun = Math.hypot(xh, yh, zh);
    const cosFv = (rSun * rSun + au * au - sun.au * sun.au) / (2 * rSun * au);
    const fv = Math.acos(Math.min(1, Math.max(-1, cosFv))) / RAD;
    const base = 5 * Math.log10(rSun * au);
    let mag: number;
    if (name === "mercury") mag = -0.36 + base + 0.027 * fv + 2.2e-13 * fv ** 6;
    else if (name === "venus") mag = -4.34 + base + 0.013 * fv + 4.2e-7 * fv ** 3;
    else if (name === "mars") mag = -1.51 + base + 0.016 * fv;
    else if (name === "jupiter") mag = -9.25 + base + 0.014 * fv;
    else {
      const ringI = 28.06 * RAD;
      const ringNode = (169.51 + 3.82e-5 * d) * RAD;
      const glat = Math.atan2(zg, Math.hypot(xg, yg));
      const glon = Math.atan2(yg, xg);
      const sinB = Math.sin(glat) * Math.cos(ringI) - Math.cos(glat) * Math.sin(ringI) * Math.sin(glon - ringNode);
      mag = -9.0 + base + 0.044 * fv + (-2.6 * Math.abs(sinB) + 1.2 * sinB * sinB);
    }
    result.push({ name, ra, dec, au, mag });
  }
  return result;
}

/** 적도 좌표(그 시각의 평균 분점)의 해당 시각 경도(도, -180~180): 그 방향이 머리 위에 오는 경도 */
export function subpointLongitude(raDeg: number, date: Date): number {
  return normLng(raDeg - gmstDeg(daysSinceJ2000(date)));
}

/** 그리니치 항성시(도, 0~360) */
export function greenwichSiderealDeg(date: Date): number {
  return gmstDeg(daysSinceJ2000(date));
}

/**
 * 지구에서 본 해와 달 사이의 각도(도, 0~180).
 * 0에 가까우면 삭(신월), 180에 가까우면 망(보름달)이다.
 */
export function moonSunSeparation(date: Date): number {
  const sun = sunPoint(date);
  const moon = moonPoint(date);
  const cos =
    Math.sin(sun.dec * RAD) * Math.sin(moon.dec * RAD) +
    Math.cos(sun.dec * RAD) * Math.cos(moon.dec * RAD) * Math.cos((sun.ra - moon.ra) * RAD);
  return Math.acos(Math.min(1, Math.max(-1, cos))) / RAD;
}

/** 달이 밝게 보이는 면적의 비율(0~1) */
export function moonLitFraction(date: Date): number {
  return (1 - Math.cos(moonSunSeparation(date) * RAD)) / 2;
}
