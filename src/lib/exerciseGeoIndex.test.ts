import { describe, expect, it } from "vitest";
import { EXERCISE_PLACES, findExercisePlace } from "@/lib/exerciseGeoIndex";

describe("findExercisePlace — 주요국 해상·육상 훈련장 매칭", () => {
  it("모든 지명은 해상 또는 육상 성격을 가진다", () => {
    for (const place of EXERCISE_PLACES) {
      expect(["maritime", "land"]).toContain(place.domain);
      expect(Number.isFinite(place.lat)).toBe(true);
      expect(Number.isFinite(place.lng)).toBe(true);
    }
  });

  it("대표 육상 훈련장을 찾는다", () => {
    expect(findExercisePlace("US Army artillery drill at Fort Irwin")).toMatchObject({
      id: "fort-irwin",
      domain: "land",
    });
    expect(findExercisePlace("NATO troops train at Grafenwoehr")).toMatchObject({
      id: "grafenwoehr",
      domain: "land",
    });
    expect(findExercisePlace("Polish armoured brigade drill near Orzysz")).toMatchObject({
      id: "orzysz",
      domain: "land",
    });
    expect(findExercisePlace("US Marines land in Darwin for exercise")).toMatchObject({
      id: "darwin",
      domain: "land",
    });
    expect(findExercisePlace("영국 솔즈베리 플레인 기갑 훈련")).toMatchObject({
      id: "salisbury-plain",
      domain: "land",
    });
  });

  it("대표 해상 훈련 해역을 찾는다", () => {
    expect(findExercisePlace("Russian Pacific Fleet drill in the Sea of Okhotsk")).toMatchObject({
      id: "sea-of-okhotsk",
      domain: "maritime",
    });
    expect(findExercisePlace("NATO naval exercise in the Norwegian Sea")).toMatchObject({
      id: "norwegian-sea",
      domain: "maritime",
    });
    expect(findExercisePlace("Chinese coast guard drills near Scarborough Shoal")).toMatchObject({
      id: "scarborough-shoal",
      domain: "maritime",
    });
    expect(findExercisePlace("US Navy exercise in the Gulf of Oman")).toMatchObject({
      id: "gulf-of-oman",
      domain: "maritime",
    });
    expect(findExercisePlace("한미 해군 대한해협 훈련")).toMatchObject({
      id: "korea-strait",
      domain: "maritime",
    });
  });

  it("해역 지명은 국가명보다 좁은 지명으로 고른다", () => {
    // "Russia"만으로 러시아 전역(육상)으로 가지 않고 오호츠크해를 고른다
    const place = findExercisePlace("Russia holds naval exercise in the Sea of Okhotsk");
    expect(place?.id).toBe("sea-of-okhotsk");
  });

  it("새 육상 훈련장은 성격 메모로 무엇을 기준으로 잡은 점인지 밝힌다", () => {
    const fortIrwin = EXERCISE_PLACES.find((p) => p.id === "fort-irwin");
    expect(fortIrwin?.noteKo).toContain("국립훈련센터");
    expect(fortIrwin?.noteEn).toContain("National Training Center");
  });
});
