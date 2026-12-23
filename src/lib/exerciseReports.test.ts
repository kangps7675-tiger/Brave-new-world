import { describe, expect, it } from "vitest";
import {
  EXERCISE_NEWS_QUERIES,
  exerciseCategoryFromActors,
  exerciseFeedUrl,
  isExerciseArticle,
} from "./exerciseReports";
import { inferActorsFromText } from "./militaryExercises";

describe("exercise article detection", () => {
  it("requires both a drill keyword and a recognizable actor", () => {
    expect(isExerciseArticle("Company announces new employee training program")).toBe(false);
    expect(isExerciseArticle("Random travel article about Taiwan food")).toBe(false);
    expect(isExerciseArticle("China's PLA holds live-fire military exercise near coast")).toBe(true);
    expect(isExerciseArticle("대만 국방부, 한광훈련 돌입")).toBe(true);
  });

  it("classifies category from actor combinations", () => {
    expect(exerciseCategoryFromActors(["cn"])).toBe("cn");
    expect(exerciseCategoryFromActors(["tw"])).toBe("tw");
    expect(exerciseCategoryFromActors(["ru"])).toBe("ru");
    expect(exerciseCategoryFromActors(["rok"])).toBe("rok");
    expect(exerciseCategoryFromActors(["rok", "us", "jp"])).toBe("trilateral");
    expect(exerciseCategoryFromActors(["cn", "tw"])).toBeNull();
    expect(exerciseCategoryFromActors(["us"])).toBeNull();
  });

  it("infers the new Taiwan actor from text", () => {
    expect(inferActorsFromText("Taiwan's Han Kuang exercise begins")).toContain("tw");
    expect(inferActorsFromText("대만 국방부는 한광훈련을 실시했다")).toContain("tw");
  });

  it("육상 기동·포병·상륙·해군 훈련 기사를 잡는다", () => {
    expect(isExerciseArticle("U.S. Army conducts amphibious exercise with allied troops")).toBe(true);
    expect(isExerciseArticle("U.S. Army tank drill near Orzysz")).toBe(true);
    expect(isExerciseArticle("U.S. Army artillery exercise at Fort Irwin")).toBe(true);
    expect(isExerciseArticle("U.S. Navy holds naval exercise in the Sea of Okhotsk")).toBe(true);
    expect(isExerciseArticle("한국 육군 기갑·포병 훈련 실시")).toBe(true);
  });
});

describe("exercise news queries — 해상·육상 구분 보강", () => {
  const queries = EXERCISE_NEWS_QUERIES.map((q) => q.query).join("\n");

  it("육상 기동·포병·상륙·해군 훈련 질의를 포함한다", () => {
    expect(queries).toMatch(/armored drill/i);
    expect(queries).toMatch(/artillery drill/i);
    expect(queries).toMatch(/amphibious exercise/i);
    expect(queries).toMatch(/naval exercise/i);
    expect(queries).toMatch(/육군 기갑 OR 포병 훈련/);
    expect(queries).toMatch(/상륙훈련 OR 해상훈련/);
  });

  it("NATO·유럽·인도태평양·중동 훈련 질의를 포함한다", () => {
    expect(queries).toMatch(/NATO soldiers exercise/);
    expect(queries).toMatch(/"army exercise" Europe/);
    expect(queries).toMatch(/"Indo-Pacific" military exercise/);
    expect(queries).toMatch(/"Middle East" military exercise/);
  });

  it("모든 질의가 구글뉴스 RSS 주소로 바뀌고 중복 질의가 없다", () => {
    const urls = EXERCISE_NEWS_QUERIES.map((q) => exerciseFeedUrl(q));
    for (const url of urls) expect(url.startsWith("https://news.google.com/rss/search?q=")).toBe(true);
    expect(new Set(EXERCISE_NEWS_QUERIES.map((q) => q.query)).size).toBe(EXERCISE_NEWS_QUERIES.length);
  });
});
