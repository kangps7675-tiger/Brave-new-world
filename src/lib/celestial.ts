/**
 * 해와 달의 위치 — 날짜와 시각만으로 계산한다. 서버나 외부 API를 부르지 않는다.
 *
 * 지구본 위에 해와 달을 띄우는 장식용이라 저정밀 식을 쓴다. 해는 약 0.01도,
 * 달은 약 0.3도 안쪽이고, 달의 거리 변화는 무시한다(그리지 않는다).
 *
 * 돌려주는 `lat`·`lng`는 그 천체가 머리 위에 있는 지구 위의 점(해하점·달하점)이다.
 * 지구본 카메라가 이미 위도·경도로 움직이므로 같은 좌표계로 맞춰 두는 편이 편하다.
 */

const RAD = Math.PI / 180;
const OBLIQUITY_AT_J2000 = 23.439;

export type CelestialPoint = {
  /** 그 천체가 천정에 있는 지구 위 위도(도) */
  lat: number;
  /** 그 천체가 천정에 있는 지구 위 경도(도, -180~180) */
  lng: number;
  /** 적경(도, 0~360) */
  ra: number;
  /** 적위(도) */
  dec: number;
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

function toSubpoint(raDeg: number, decDeg: number, n: number): CelestialPoint {
  return {
    lat: decDeg,
    lng: normLng(raDeg - gmstDeg(n)),
    ra: norm360(raDeg),
    dec: decDeg,
  };
}

/** 황도 좌표(λ, β) → 적도 좌표(ra, dec). 단위는 도. */
function eclipticToEquatorial(lambdaDeg: number, betaDeg: number): { ra: number; dec: number } {
  const l = lambdaDeg * RAD;
  const b = betaDeg * RAD;
  const e = OBLIQUITY_AT_J2000 * RAD;
  const sinDec = Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l);
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  return { ra: norm360(ra / RAD), dec: Math.asin(sinDec) / RAD };
}

export function sunPoint(date: Date): CelestialPoint {
  const n = daysSinceJ2000(date);
  const meanLongitude = norm360(280.46 + 0.9856474 * n);
  const meanAnomaly = norm360(357.528 + 0.9856003 * n) * RAD;
  const lambda =
    meanLongitude + 1.915 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly);
  const { ra, dec } = eclipticToEquatorial(lambda, 0);
  return toSubpoint(ra, dec, n);
}

export function moonPoint(date: Date): CelestialPoint {
  const n = daysSinceJ2000(date);
  const meanLongitude = norm360(218.316 + 13.176396 * n);
  const meanAnomaly = norm360(134.963 + 13.064993 * n) * RAD;
  const argLatitude = norm360(93.272 + 13.22935 * n) * RAD;
  const lambda = meanLongitude + 6.289 * Math.sin(meanAnomaly);
  const beta = 5.128 * Math.sin(argLatitude);
  const { ra, dec } = eclipticToEquatorial(lambda, beta);
  return toSubpoint(ra, dec, n);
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
