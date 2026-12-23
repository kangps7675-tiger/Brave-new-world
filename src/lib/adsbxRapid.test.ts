import { describe, expect, it } from "vitest";
import { isRapidApiKey } from "./adsbClient";
import {
  DENSIFY_DEFAULT_MONTHLY_CAP,
  DENSIFY_POINTS,
  DENSIFY_REFRESH_MIN,
  RAPID_HOST,
  densifyIntervalMin,
  densifyMonthlyCalls,
  dueDensifyPoints,
  isRapidKey,
  monthFraction,
  rapidHeaders,
  rapidLatLonUrl,
} from "./adsbxRapid";

const RAPID = "0123456789msh0123456789abcdefp0123456jsn0123456789abcdef";
const GATEWAY = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
const mid = new Date("2026-10-16T12:00:00.000Z"); // 달의 약 48%
const ago = (min: number, now = mid) => new Date(now.getTime() - min * 60_000).toISOString();

describe("키·URL", () => {
  it("adsbClient.isRapidApiKey 와 판별이 같다", () => {
    for (const k of [RAPID, GATEWAY, "", "abc"]) expect(isRapidKey(k)).toBe(isRapidApiKey(k));
  });
  it("반경은 250NM 으로 제한되고 RapidAPI 호스트만 쓴다", () => {
    expect(rapidLatLonUrl(26.4, 56.4, 1000)).toBe(`https://${RAPID_HOST}/v2/lat/26.4/lon/56.4/dist/250/`);
    expect(rapidHeaders(RAPID)["x-rapidapi-host"]).toBe(RAPID_HOST);
    expect(Object.keys(rapidHeaders(RAPID))).not.toContain("x-api-key");
  });
});

describe("전 대륙 7거점", () => {
  it("해운 위험 해역 3곳을 그대로 두고 대륙 4곳을 더한다", () => {
    expect(DENSIFY_POINTS).toHaveLength(7);
    const ids = DENSIFY_POINTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    // 원래 목적(해운 위험 해역)은 유지 — 이 셋이 빠지면 홍해·호르무즈가 다시 얇아진다
    for (const keep of ["hormuz", "bab-el-mandeb"]) expect(ids).toContain(keep);
    // 수에즈·홍해 북부는 카이로 원(250NM)이 덮는다
    expect(ids).toContain("cairo");
    for (const id of ["new-york", "frankfurt", "tokyo", "saopaulo"]) expect(ids).toContain(id);
  });

  it("좌표가 RapidAPI 반경 안에 들어오도록 대륙별로 하나씩 있다", () => {
    const has = (lat: number, lng: number) =>
      DENSIFY_POINTS.some(
        (p) => Math.abs(p.lat - lat) <= 3 && Math.abs(p.lng - lng) <= 3,
      );
    expect(has(40.7, -74)).toBe(true); // 아메리카
    expect(has(50, 8.5)).toBe(true); // 유럽
    expect(has(35.7, 139.7)).toBe(true); // 아시아
    expect(has(30.1, 31.4)).toBe(true); // 아프리카·수에즈
    expect(has(-23.4, -46.5)).toBe(true); // 남미
    expect(has(13.5, 43)).toBe(true); // 아덴만
  });
});

describe("월 호출 수 (크론 10분 간격 반영)", () => {
  it("45분 기준은 실제로 50분마다 돈다 — 10분 배수로 올림한다", () => {
    expect(densifyIntervalMin(45)).toBe(50);
    expect(densifyIntervalMin(20)).toBe(20);
    expect(densifyIntervalMin(11)).toBe(20);
    expect(densifyIntervalMin(DENSIFY_REFRESH_MIN)).toBe(50);
  });

  it("7거점 × 50분 갱신이 월 상한 6,500 안에 든다 (31일 기준)", () => {
    const calls = densifyMonthlyCalls({ days: 31 });
    expect(calls).toBe(7 * 29 * 31); // 6,293
    expect(calls).toBeLessThanOrEqual(DENSIFY_DEFAULT_MONTHLY_CAP);
    // 웹 조회용으로 남는 몫 (플랜 1만)
    expect(10_000 - calls).toBeGreaterThanOrEqual(3_500);
  });

  it("45분을 그대로 나눈 값(이론값)은 상한을 넘는다 — 왜 50분인지 남긴다", () => {
    const naive = DENSIFY_POINTS.length * (1440 / 45) * 31;
    expect(naive).toBeGreaterThan(DENSIFY_DEFAULT_MONTHLY_CAP);
    expect(densifyMonthlyCalls({ days: 31 })).toBeLessThan(naive);
  });

  it("지점을 더 넣으면 상한을 넘는다 — 8곳부터는 안 된다", () => {
    expect(densifyMonthlyCalls({ points: 8, days: 31 })).toBeGreaterThan(
      DENSIFY_DEFAULT_MONTHLY_CAP,
    );
  });
});

describe("dueDensifyPoints", () => {
  it("처음엔 7곳 모두 부를 차례다 (한 틱 상한 4곳까지만 나간다)", () => {
    const due = dueDensifyPoints({}, 0, DENSIFY_DEFAULT_MONTHLY_CAP, mid);
    expect(due).toHaveLength(4);
    expect(dueDensifyPoints({}, 0, DENSIFY_DEFAULT_MONTHLY_CAP, mid, DENSIFY_POINTS, 7)).toHaveLength(7);
  });

  it("45분이 안 된 지점은 건너뛴다 (20분 갱신 시절의 20분 기준이 아니다)", () => {
    const last = {
      hormuz: ago(20),
      "bab-el-mandeb": ago(50),
      cairo: ago(10),
      "new-york": ago(46),
      frankfurt: ago(30),
      tokyo: ago(44),
      saopaulo: ago(51),
    };
    expect(dueDensifyPoints(last, 0, 6500, mid).map((p) => p.id)).toEqual([
      "saopaulo",
      "bab-el-mandeb",
      "new-york",
    ]);
  });

  it("월 상한에 닿으면 아무것도 부르지 않는다", () => {
    expect(dueDensifyPoints({}, 6500, 6500, mid)).toEqual([]);
  });

  it("남은 호출이 지점 수보다 적으면 그만큼만 (월말)", () => {
    const end = new Date("2026-10-31T23:59:00.000Z");
    expect(dueDensifyPoints({}, 6499, 6500, end)).toHaveLength(1);
  });

  it("달 중순에 상한 근처까지 이미 썼으면 페이스 규칙으로 멈춘다", () => {
    expect(dueDensifyPoints({}, 6499, 6500, mid)).toEqual([]);
  });

  it("달 초에 시간 경과보다 앞서 쓰지 않는다 (페이스)", () => {
    const early = new Date("2026-10-01T01:00:00.000Z");
    expect(monthFraction(early)).toBeLessThan(0.01);
    // 허용 = ceil(6500*0.0013)+30 = 39
    expect(dueDensifyPoints({}, 38, 6500, early)).toHaveLength(1);
    expect(dueDensifyPoints({}, 39, 6500, early)).toEqual([]);
  });
});
