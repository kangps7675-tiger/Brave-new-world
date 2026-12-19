import { describe, expect, it } from "vitest";
import {
  EXERCISE_DOMAIN_STYLE,
  exerciseAnchor,
  exerciseFlyTarget,
  findMilitaryExercise,
  militaryExercisesToPaths,
} from "@/lib/militaryExerciseHatch";
import type { MilitaryExercise } from "@/lib/militaryExercises";

function baseEx(partial: Partial<MilitaryExercise> = {}): MilitaryExercise {
  return {
    id: "ex-hatch-1",
    title: "시험 훈련",
    summary: null,
    actors: ["us"],
    coalition: null,
    theater: null,
    lat: 24.0,
    lng: 120.0,
    geojson: {
      type: "Polygon",
      coordinates: [[[119.3, 21.8], [122.1, 21.8], [122.1, 25.4], [119.3, 25.4], [119.3, 21.8]]],
    },
    startsAt: "2026-12-15",
    endsAt: "2026-12-21",
    announcedAt: "2026-12-14T00:00:00.000Z",
    confidence: "announced",
    sources: [],
    rfGapNote: null,
    active: true,
    ingestedAt: "2026-12-14T00:00:00.000Z",
    ...partial,
  };
}

describe("militaryExercisesToPaths — 해상·육상·합동 구분 색", () => {
  it("해상 훈련은 청록 외곽선·빗금, 해상 구분 메타를 단다", () => {
    const paths = militaryExercisesToPaths([baseEx({ domain: "maritime" })]);
    expect(paths.length).toBeGreaterThan(0);
    const outline = paths.find((p) => p.id.startsWith("dispute-zone-exercise-ex-hatch-1"));
    const hatch = paths.find((p) => p.kind === "conflict-hatch");
    expect(outline?.accentColor).toBe(EXERCISE_DOMAIN_STYLE.maritime.outline);
    expect(hatch?.accentColor).toBe(EXERCISE_DOMAIN_STYLE.maritime.hatch);
    expect(paths.every((p) => p.meta?.exerciseDomain === "maritime")).toBe(true);
    expect(paths.every((p) => p.meta?.exerciseId === "ex-hatch-1")).toBe(true);
  });

  it("육상 훈련은 주황 #f59e0b 계열, 합동 훈련은 보라 계열로 그린다", () => {
    const [land] = militaryExercisesToPaths([baseEx({ domain: "land" })]);
    const [joint] = militaryExercisesToPaths([baseEx({ domain: "joint" })]);
    expect(land!.accentColor).toBe(EXERCISE_DOMAIN_STYLE.land.outline);
    expect(EXERCISE_DOMAIN_STYLE.land.color).toBe("#f59e0b");
    expect(joint!.accentColor).toBe(EXERCISE_DOMAIN_STYLE.joint.outline);
    expect(EXERCISE_DOMAIN_STYLE.joint.color).toBe("#a78bfa");
    expect(EXERCISE_DOMAIN_STYLE.maritime.color).toBe("#22d3ee");
  });

  it("첫 화면이 지저분해지지 않게 빗금 톤을 반투명(알파 0.3 이하)으로 낮춘다", () => {
    for (const style of Object.values(EXERCISE_DOMAIN_STYLE)) {
      const alpha = Number(style.hatch.match(/,\s*([\d.]+)\)$/)?.[1] ?? "1");
      expect(alpha).toBeLessThanOrEqual(0.3);
    }
  });

  it("좌표만 있는 훈련은 반경 12해리 원으로 그린다", () => {
    const paths = militaryExercisesToPaths([
      baseEx({ geojson: null, lat: 32.6, lng: 128.3, domain: "maritime" }),
    ]);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.every((p) => p.meta?.exerciseId === "ex-hatch-1")).toBe(true);
  });

  it("비활성 훈련은 그리지 않는다", () => {
    expect(militaryExercisesToPaths([baseEx({ active: false })])).toEqual([]);
  });

  it("경로에서 원래 훈련을 되찾는다", () => {
    const ex = baseEx({ domain: "land" });
    const paths = militaryExercisesToPaths([ex]);
    expect(findMilitaryExercise([ex], paths[0])?.id).toBe("ex-hatch-1");
    expect(findMilitaryExercise([ex], null)).toBeNull();
  });

  it("다각형 훈련도 중심 좌표를 앵커로 잡는다", () => {
    const anchor = exerciseAnchor(
      baseEx({ lat: null, lng: null, geojson: { type: "Polygon", coordinates: [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]] } }),
    );
    expect(anchor).not.toBeNull();
    expect(anchor!.lat).toBeCloseTo(0.8, 1);
    expect(anchor!.lng).toBeCloseTo(0.8, 1);
    expect(exerciseFlyTarget(baseEx({ lat: null, lng: null, geojson: null }))).toBeNull();
  });
});
