import { describe, expect, it } from "vitest";
import {
  isDeepInlandPoint,
  isMaritimeLandPoint,
  offsetNm,
  repairMaritimeAlert,
  repairMaritimeAlertCoords,
} from "./maritimeAlertCoords";

/** 실서버 /api/ukmto #248 — 원천이 경도를 50°20'E 대신 05°02'20"E로 적어 사하라에 찍힌 건 */
const CASE_248 = {
  id: "ukmto-248",
  lat: 28.25,
  lng: 5.038888888888889,
  region: "IO",
  place: "Northern Arabian Gulf",
  detail: "96NM east of Ras Al Khafji, Saudi Arabia",
};

describe("해양 경보 좌표 보정 (#248)", () => {
  it("원천 좌표(28.25, 5.04)는 사하라 내륙 깊숙한 육지로 잡힌다", () => {
    expect(isMaritimeLandPoint(CASE_248.lat, CASE_248.lng)).toBe(true);
    expect(isDeepInlandPoint(CASE_248.lat, CASE_248.lng)).toBe(true);
  });

  it("detail의 '96NM east of Ras Al Khafji'로 페르시아만 북부 해상 좌표를 복원한다", () => {
    const fixed = repairMaritimeAlert(CASE_248);
    expect(fixed.coordRepaired).toBe(true);
    expect(fixed.pinHidden).toBeUndefined();
    // 라스 알 카프지(28.43N, 48.53E)에서 동쪽 96NM ≈ 28.4N, 50.35E
    expect(fixed.lat).toBeCloseTo(28.43, 1);
    expect(fixed.lng).toBeGreaterThan(50.0);
    expect(fixed.lng).toBeLessThan(50.8);
    expect(isMaritimeLandPoint(fixed.lat, fixed.lng)).toBe(false);
    // 원천 좌표는 따로 남긴다 — 카드에 "원천 좌표 보정"으로 적기 위해
    expect(fixed.rawLat).toBe(28.25);
    expect(fixed.rawLng).toBe(CASE_248.lng);
  });

  it("offsetNm — 방향과 해리 거리대로 옮긴다(적도에서는 1° 경도 = 60NM)", () => {
    const east = offsetNm(0, 0, 60, "E");
    expect(east.lat).toBeCloseTo(0, 2);
    expect(east.lng).toBeCloseTo(1, 2);
    const ne = offsetNm(0, 0, 60, "NE");
    expect(ne.lat).toBeGreaterThan(0.6);
    expect(ne.lng).toBeGreaterThan(0.6);
  });

  it("정상 해상 좌표는 건드리지 않는다", () => {
    const sea = { lat: 12.5, lng: 47.5, region: "IO", place: "Gulf of Aden", detail: "Attack on vessel" };
    expect(isMaritimeLandPoint(sea.lat, sea.lng)).toBe(false);
    const out = repairMaritimeAlert(sea);
    expect(out.coordRepaired).toBeUndefined();
    expect(out.pinHidden).toBeUndefined();
    expect(out.lat).toBe(12.5);
    expect(out.lng).toBe(47.5);
  });

  it("복원할 수 없는 육지 좌표는 지도 핀만 숨긴다 — 좌표·원문은 그대로 둔다", () => {
    const inland = {
      lat: 23.0,
      lng: 12.0,
      region: "IO",
      place: "Somewhere",
      detail: "Vessel reported an incident",
    };
    expect(isDeepInlandPoint(inland.lat, inland.lng)).toBe(true);
    expect(repairMaritimeAlertCoords(inland)).toBeNull();
    const out = repairMaritimeAlert(inland);
    expect(out.pinHidden).toBe(true);
    expect(out.lat).toBe(23.0);
    expect(out.lng).toBe(12.0);
    expect(out.detail).toBe(inland.detail);
  });

  it("region IO 경도 범위(25~130°E) 밖이면 육지가 아니어도 보정한다", () => {
    // 기니만 바다(1N, 3E)인데 인도양(IO)으로 적혀 있다 — place로 해역을 찾는다
    const odd = { lat: 1.0, lng: 3.0, region: "IO", place: "Gulf of Aden", detail: "Small craft reported" };
    expect(isMaritimeLandPoint(odd.lat, odd.lng)).toBe(false);
    const fixed = repairMaritimeAlert(odd);
    expect(fixed.coordRepaired).toBe(true);
    expect(fixed.lat).toBeCloseTo(12.5, 1);
    expect(fixed.lng).toBeCloseTo(47.5, 1);
  });
});

describe("해안 바로 앞 해상 좌표는 맞는 좌표라 옮기지 않는다 (2026-12-23 점검, #258·#260)", () => {
  it("소하르 앞바다(24.5N, 56.9E)는 1° 격자에서 육지 칸이어도 그대로 둔다", () => {
    const sohar = { lat: 24.5, lng: 56.9, region: "IO", place: "Gulf of Oman", detail: "20NM NE of Sohar, Oman. Vessel reported suspicious approach." };
    expect(isMaritimeLandPoint(sohar.lat, sohar.lng)).toBe(true);
    expect(isDeepInlandPoint(sohar.lat, sohar.lng)).toBe(false);
    const out = repairMaritimeAlert(sohar);
    expect(out.coordRepaired).toBeUndefined();
    expect(out.pinHidden).toBeUndefined();
    expect(out.lat).toBe(24.5);
    expect(out.lng).toBe(56.9);
  });

  it("지잔 앞바다(17.1N, 42.3E)도 그대로 둔다", () => {
    const jazan = { lat: 17.1, lng: 42.3, region: "RED", place: "Southern Red Sea", detail: "Incident 30NM west of Jazan, Saudi Arabia." };
    expect(isMaritimeLandPoint(jazan.lat, jazan.lng)).toBe(true);
    const out = repairMaritimeAlert(jazan);
    expect(out.coordRepaired).toBeUndefined();
    expect(out.lat).toBe(17.1);
    expect(out.lng).toBe(42.3);
  });
});

describe("원천 좌표가 상세 문구와 크게 어긋나면 문구를 믿는다 (261번)", () => {
  it("«7NM southeast of Khor Fakkan»인데 좌표가 파키스탄 앞바다면 코르파칸 앞바다로 옮긴다", () => {
    const out = repairMaritimeAlert({
      lat: 25.27,
      lng: 65.48,
      region: "IO",
      place: "Gulf of Oman",
      detail: "Incident 7NM southeast of Khor Fakkan, UAE. Vessel struck by unknown projectile.",
    });
    expect(out.coordRepaired).toBe(true);
    expect(out.rawLng).toBe(65.48);
    expect(out.lng).toBeGreaterThan(56);
    expect(out.lng).toBeLessThan(57);
    expect(out.lat).toBeGreaterThan(25);
    expect(out.lat).toBeLessThan(25.4);
  });

  it("문구와 맞는 원좌표(258번 소하르 북쪽 8NM)는 그대로 둔다", () => {
    const out = repairMaritimeAlert({
      lat: 24.55,
      lng: 56.7,
      region: "IO",
      place: "Gulf of Oman",
      detail: "Incident 8NM north of Sohar, Oman. Suspicious approach reported.",
    });
    expect(out.coordRepaired).toBeUndefined();
    expect(out.lat).toBe(24.55);
    expect(out.lng).toBe(56.7);
  });

  it("문구와 맞는 원좌표(260번 지잔 북서 35NM)는 그대로 둔다", () => {
    const out = repairMaritimeAlert({
      lat: 17.3,
      lng: 42.13,
      region: "RED",
      place: "Southern Red Sea",
      detail: "Incident 35NM northwest of Jazan, Saudi Arabia, near Jazan oil terminal.",
    });
    expect(out.coordRepaired).toBeUndefined();
    expect(out.lat).toBe(17.3);
  });
});

describe("259번 알파우 남동 32NM (2026-12-23 5차 점검)", () => {
  const CASE_259 = {
    lat: 21.15,
    lng: 48.93333333333333,
    region: "IO",
    place: "Northern Arabian Gulf",
    detail:
      "UKMTO has received a time-late report of an incident 32NM southeast of Al Faw, Iraq. The Master of a Tanker has reported being struck on the starboard side by two unknown projectiles.",
  };

  it("내륙 원좌표를 해역 한가운데가 아니라 알파우 남동 32NM로 옮긴다", () => {
    const out = repairMaritimeAlert(CASE_259);
    expect(out.coordRepaired).toBe(true);
    expect(out.lat).toBeCloseTo(29.59, 1);
    expect(out.lng).toBeCloseTo(48.91, 1);
    expect(out.rawLat).toBe(21.15);
  });

  it("문구와 맞는 255번(알파우 남쪽 22.5NM)은 그대로 둔다", () => {
    const out = repairMaritimeAlert({
      lat: 29.6,
      lng: 48.75,
      region: "IO",
      place: "Northern Arabian Gulf",
      detail: "UKMTO has received a report of an incident 22.5NM south of Al Faw, Iraq.",
    });
    expect(out.coordRepaired).toBeUndefined();
    expect(out.lat).toBe(29.6);
  });

  it("호르무즈 지명(카사브·리마·디바)이 붙어도 맞는 원좌표는 옮기지 않는다", () => {
    for (const c of [
      { lat: 26.416666666666668, lng: 56.483333333333334, detail: "time-late report 17NM northeast of Khasab, Oman." },
      { lat: 26.25, lng: 56.55, detail: "an incident 11NM northeast of Limah, Oman." },
      { lat: 25.6, lng: 56.65, detail: "an incident 15NM east of Dibba, UAE." },
    ]) {
      const out = repairMaritimeAlert({ ...c, region: "IO", place: "Strait of Hormuz" });
      expect(out.coordRepaired).toBeUndefined();
    }
  });
});
