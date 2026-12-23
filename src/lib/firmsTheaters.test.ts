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

describe("2026-12-23 4차 점검 제외 구역", () => {
  it("캄보디아·베트남 내륙, 리야드는 빼고 해안·예멘 국경·걸프 연안은 남긴다", async () => {
    const { isPointInFirmsTheater } = await import("@/lib/firmsTheaters");
    expect(isPointInFirmsTheater(12.5, 106.0)).toBe(false); // 캄보디아 동부
    expect(isPointInFirmsTheater(14.3, 108.0)).toBe(false); // 베트남 중부 고원
    expect(isPointInFirmsTheater(24.7, 46.7)).toBe(false); // 리야드
    expect(isPointInFirmsTheater(16.0, 113.0)).toBe(true); // 남중국해 해상
    expect(isPointInFirmsTheater(19.5, 109.5)).toBe(true); // 하이난
    expect(isPointInFirmsTheater(26.0, 49.7)).toBe(true); // 아브카이크
    expect(isPointInFirmsTheater(16.9, 42.6)).toBe(true); // 지잔
    expect(isPointInFirmsTheater(15.4, 44.2)).toBe(true); // 사나
  });

  it("겹친 상자의 같은 열점은 열쇠가 같다", async () => {
    const { firmsFireDedupeKey } = await import("@/lib/firmsTheaters");
    expect(firmsFireDedupeKey({ lat: 25.1234, lng: 35.5678, acqDate: "2026-12-22", acqTime: "1030" })).toBe(
      firmsFireDedupeKey({ lat: 25.12341, lng: 35.56779, acqDate: "2026-12-22", acqTime: "1030" }),
    );
  });
});

describe("전장별로 돌아가며 상한 채우기 (2026-12-23)", () => {
  const pt = (lat: number, lng: number, t: string) => ({ lat, lng, acqDate: "2026-12-22", acqTime: t });
  it("불이 많은 전장이 상한을 다 먹지 않는다", async () => {
    const { allocateFirmsByTheater } = await import("@/lib/firmsTheaters");
    const ukraine = Array.from({ length: 50 }, (_, i) => pt(48 + i * 0.01, 35, String(1000 + i)));
    const taiwan = [pt(23.5, 119.5, "0900"), pt(23.6, 119.6, "0800")];
    const { kept, truncated } = allocateFirmsByTheater([ukraine, taiwan], 10);
    expect(kept).toHaveLength(10);
    expect(kept.filter((p) => p.lng > 100)).toHaveLength(2);
    expect(truncated).toBe(true);
  });
  it("제외 구역과 겹친 같은 점은 건너뛰고, 다 들어가면 truncated가 아니다", async () => {
    const { allocateFirmsByTheater } = await import("@/lib/firmsTheaters");
    const me = [pt(25, 35, "1000"), pt(24.7, 46.7, "1001")]; // 두 번째는 리야드
    const redSea = [pt(25, 35, "1000"), pt(15, 42, "1002")];
    const { kept, truncated } = allocateFirmsByTheater([me, redSea], 100);
    expect(kept).toHaveLength(2);
    expect(truncated).toBe(false);
  });
});
