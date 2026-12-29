import { describe, expect, it } from "vitest";
import {
  exerciseDomain,
  inferExerciseDomain,
  type MilitaryExercise,
} from "@/lib/militaryExercises";

function baseEx(partial: Partial<MilitaryExercise> = {}): MilitaryExercise {
  return {
    id: "ex-domain-1",
    title: "Test exercise",
    summary: null,
    actors: ["us"],
    coalition: null,
    theater: null,
    lat: 35,
    lng: 129,
    geojson: null,
    startsAt: null,
    endsAt: null,
    announcedAt: null,
    confidence: "announced",
    sources: [],
    rfGapNote: null,
    active: true,
    ingestedAt: "2026-12-19T00:00:00.000Z",
    ...partial,
  };
}

describe("inferExerciseDomain — 해상·육상·합동 구분", () => {
  it("해군·함정·해역 단어는 해상", () => {
    expect(inferExerciseDomain("한미 해군 동해 연합훈련")).toBe("maritime");
    expect(inferExerciseDomain("US Navy destroyer conducts naval exercise")).toBe("maritime");
    expect(inferExerciseDomain("Russian fleet drill in the Black Sea")).toBe("maritime");
  });

  it("육군·기갑·포병·전차 단어는 육상", () => {
    expect(inferExerciseDomain("US Army artillery drill at Fort Irwin")).toBe("land");
    expect(inferExerciseDomain("Polish armored brigade tank exercise")).toBe("land");
    expect(inferExerciseDomain("육군 기갑·포병 기동훈련")).toBe("land");
  });

  it("상륙·amphibious처럼 두 영역에 걸친 말은 합동", () => {
    expect(inferExerciseDomain("한미 상륙훈련 실시")).toBe("joint");
    expect(inferExerciseDomain("US and Philippine marines amphibious exercise")).toBe("joint");
    expect(inferExerciseDomain("다영역 통합훈련")).toBe("joint");
  });

  it("단서가 없으면 fallback(기본 해상)을 쓴다", () => {
    expect(inferExerciseDomain("군사훈련 실시")).toBe("maritime");
    expect(inferExerciseDomain("", "land")).toBe("land");
  });

  it("fallback을 null로 주면 단서가 없을 때 육상·해상 어느 쪽도 지어내지 않는다", () => {
    expect(inferExerciseDomain("군사훈련 실시", null)).toBeNull();
    expect(inferExerciseDomain("PLA drill", null)).toBeNull();
    expect(inferExerciseDomain("US Army artillery drill", null)).toBe("land");
  });
});

describe("exerciseDomain", () => {
  it("명시값이 있으면 그대로 쓴다", () => {
    expect(exerciseDomain(baseEx({ domain: "land", title: "해군 훈련" }))).toBe("land");
  });

  it("명시값이 없으면 제목·요약·위치·분류에서 추정한다", () => {
    expect(exerciseDomain(baseEx({ title: "한미 연합 상륙훈련" }))).toBe("joint");
    expect(exerciseDomain(baseEx({ title: "훈련", summary: "US Army tank drill" }))).toBe("land");
    expect(
      exerciseDomain(baseEx({ title: "훈련", locationLabel: "오호츠크해", exerciseKind: "naval" })),
    ).toBe("maritime");
  });
});
