import { describe, expect, it } from "vitest";
import { nonUsMilitaryBaseFacilities } from "@/lib/groundMilitaryBases";

/** military-bases.json 컴팩트 형식 { i, k, n, la, ln, s, m } */
function compact(
  i: string,
  n: string,
  la: number,
  ln: number,
  m: Record<string, string | number | null>,
) {
  return { i, k: "military-base", n, la, ln, s: 1, m };
}

describe("nonUsMilitaryBaseFacilities — 미군기지 제외", () => {
  it("미국(us)·분류 불명 기지는 빼고 비미국 기지만 돌려준다", () => {
    const raw = [
      compact("us-1", "Camp Humphreys", 36.96, 127.03, { country: "United States", iso: "US", branch: "army" }),
      compact("us-2", "Andersen AFB", 13.58, 144.93, { country: "Guam", iso: "GU", branch: "airfield" }),
      compact("us-3", "Yokosuka Base", 35.29, 139.67, { country: "United States", iso: "JP", branch: "naval_base" }),
      compact("kr-1", "Chiktong Airport", 38.71, 126.68, { country: "South Korea", iso: "KR", branch: "airfield" }),
      compact("jp-1", "Nyutabaru Air Base", 32.08, 131.45, { country: "Japan", iso: "JP", operator: "JASDF", branch: "airfield" }),
      compact("ee-1", "Ämari Air Base", 59.26, 24.21, { country: "Estonia", iso: "EE", operator: "Estonian Air Force", branch: "airfield" }),
      compact("tw-1", "Hsinchu Air Base", 24.81, 120.94, { country: "Taiwan", iso: "TW", branch: "airfield" }),
      compact("ph-1", "Basa Air Base", 14.79, 120.6, { country: "Philippines", iso: "PH", branch: "airfield" }),
      compact("au-1", "RAAF Base Darwin", -12.41, 130.88, { country: "Australia", iso: "AU", branch: "airfield" }),
    ];
    const out = nonUsMilitaryBaseFacilities(raw);
    const ids = out.map((f) => f.id);
    expect(ids).not.toContain("mb:us-1");
    expect(ids).not.toContain("mb:us-2");
    expect(ids).not.toContain("mb:us-3");
    expect(ids).toContain("mb:kr-1");
    expect(ids).toContain("mb:jp-1");
    expect(ids).toContain("mb:ee-1");
    expect(out.find((f) => f.id === "mb:ee-1")!.typeLabelKo).toContain("나토");
    expect(ids).toContain("mb:tw-1");
    expect(ids).toContain("mb:ph-1");
    expect(ids).toContain("mb:au-1");
    expect(out.every((f) => f.kind === "military")).toBe(true);
    const kr = out.find((f) => f.id === "mb:kr-1")!;
    expect(kr.subtype).toBe("airbase");
    expect(kr.typeLabelKo).toContain("한국");
    expect(out.find((f) => f.id === "mb:jp-1")!.typeLabelKo).toContain("일본");
  });

  it("같은 이름·가까운 좌표의 OSM 중복 항목은 한 번만 남긴다", () => {
    const raw = [
      compact("a1", "Camp Mobile", 37.921, 127.051, { country: "South Korea", iso: "KR", branch: "airfield" }),
      compact("a2", "Camp Mobile", 37.922, 127.052, { country: "South Korea", iso: "KR", branch: "airfield" }),
      compact("a3", "Camp Mobile Annex", 37.921, 127.051, { country: "South Korea", iso: "KR", branch: "airfield" }),
    ];
    const out = nonUsMilitaryBaseFacilities(raw);
    expect(out.length).toBe(2);
  });

  it("빈 입력·잘못된 입력은 빈 목록(예외 없음)", () => {
    expect(nonUsMilitaryBaseFacilities([])).toEqual([]);
    expect(nonUsMilitaryBaseFacilities(null as unknown as unknown[])).toEqual([]);
  });

  it("실제 저장소 military-bases.json에서 미군을 뺀 기지가 나온다", async () => {
    const mod = await import("../../public/data/lite/military-bases.json");
    const raw = (mod.default ?? mod) as unknown[];
    const out = nonUsMilitaryBaseFacilities(raw);
    expect(out.length).toBeGreaterThan(100);
    // 미군기지(성조기 심볼 대상)가 섞이지 않았는지 — seed-overseas/military-bases-csv 출처는 US
    for (const f of out) {
      expect(f.id.startsWith("mb:base-")).toBe(false);
      expect(f.source).not.toContain("military-bases-csv");
      expect(f.source).not.toContain("seed-overseas");
    }
  });
});
