import { describe, expect, it } from "vitest";
import { filterFirmsToTheaters, isPointInFirmsTheater } from "@/lib/firmsTheaters";

describe("FIRMS 홍해 묶음 (2026-12-20 점검)", () => {
  it("에티오피아 고원 농경지 열점(북위 10°, 동경 35~37°)은 홍해 묶음에 넣지 않는다", () => {
    expect(isPointInFirmsTheater(10.2, 35.4)).toBe(false);
    expect(isPointInFirmsTheater(10.6, 36.9)).toBe(false);
    expect(isPointInFirmsTheater(13.0, 40.0)).toBe(false);
  });

  it("홍해·바브엘만데브·아덴만 연안은 남긴다", () => {
    expect(isPointInFirmsTheater(15.6, 39.45)).toBe(true); // 마사와
    expect(isPointInFirmsTheater(13.0, 42.7)).toBe(true); // 아사브
    expect(isPointInFirmsTheater(14.8, 42.95)).toBe(true); // 호데이다
    expect(isPointInFirmsTheater(12.79, 45.02)).toBe(true); // 아덴
    expect(isPointInFirmsTheater(19.6, 37.2)).toBe(true); // 포트수단
  });

  it("목록 거르기도 같은 기준이다", () => {
    const fires = [
      { lat: 10.2, lng: 35.4 },
      { lat: 14.8, lng: 42.95 },
    ];
    expect(filterFirmsToTheaters(fires)).toEqual([{ lat: 14.8, lng: 42.95 }]);
  });
});
