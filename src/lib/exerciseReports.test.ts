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
    expect(isExerciseArticle("U.S. Army begins tank drill near Orzysz")).toBe(true);
    expect(isExerciseArticle("U.S. Army conducts artillery exercise at Fort Irwin")).toBe(true);
    expect(isExerciseArticle("U.S. Navy holds naval exercise in the Sea of Okhotsk")).toBe(true);
    expect(isExerciseArticle("한국 육군 기갑·포병 훈련 실시")).toBe(true);
  });
});

describe("상-1 오탐 차단 — 해설·장비 소개·동사 없는 제목·요약만 통과 금지", () => {
  it("SCMP 해설 제목(How …)을 훈련 기사로 보지 않는다", () => {
    expect(
      isExerciseArticle("How China is boosting combat edge with new PLA joint drill data-sharing system"),
    ).toBe(false);
  });

  it("what … reveals/shows/signal·explainer·takeaways·칼럼 제목을 뺀다", () => {
    expect(isExerciseArticle("What China's new PLA drill reveals about its data-sharing")).toBe(false);
    expect(isExerciseArticle("PLA drill: what the new data-sharing system means")).toBe(false);
    expect(isExerciseArticle("Why the PLA's new exercise is a warning to Taiwan")).toBe(false);
    expect(isExerciseArticle("China's PLA drill — five takeaways for Taiwan")).toBe(false);
    expect(isExerciseArticle("Analysis: China's PLA exercise near Taiwan")).toBe(false);
    expect(isExerciseArticle("중국군 훈련의 비결과 역량 분석")).toBe(false);
  });

  it("장비·시스템·기술 소개 기사를 뺀다", () => {
    expect(isExerciseArticle("PLA joint drill tests new data-sharing system")).toBe(false);
    expect(isExerciseArticle("China's PLA drill boosts combat capability with new network software")).toBe(false);
  });

  it("실제 훈련 실시·발표 동사도 훈련 고유명도 없으면 통과하지 않는다", () => {
    expect(isExerciseArticle("Chinese PLA drill in the South China Sea")).toBe(false);
    expect(isExerciseArticle("U.S. Army tank drill near Orzysz")).toBe(false);
  });

  it("요약의 훈련 낱말만으로는 통과하지 않는다", () => {
    expect(
      isExerciseArticle("China PLA news update", "China's PLA holds live-fire military exercise near coast"),
    ).toBe(false);
  });

  it("정상 훈련 기사는 계속 통과한다 — 오차단 0", () => {
    expect(isExerciseArticle("China's PLA wraps up live-fire drill near Taiwan")).toBe(true);
    expect(isExerciseArticle("U.S. Army begins Freedom Shield exercise in South Korea")).toBe(true);
    expect(isExerciseArticle("Taiwan's Han Kuang exercise begins")).toBe(true);
    expect(isExerciseArticle("대만 국방부, 한광훈련 개시")).toBe(true);
    expect(isExerciseArticle("Japan's navy starts annual naval exercise with US forces")).toBe(true);
    expect(isExerciseArticle("Russian Ministry of Defence announces military exercise in the Arctic")).toBe(
      true,
    );
  });
});

describe("system 등 장비 낱말 예외 — 실제 훈련 실시 동사 + 훈련 표지가 있으면 통과", () => {
  it("장비·시스템 낱말이 있어도 훈련 실시 동사가 분명하면 훈련 기사다", () => {
    expect(isExerciseArticle("U.S. Army holds live-fire exercise with new THAAD system")).toBe(true);
    expect(isExerciseArticle("NATO conducts live-fire exercise with new air defense system")).toBe(true);
  });

  it("SCMP 해설·장비 소개 기사는 여전히 100% 차단한다", () => {
    expect(
      isExerciseArticle("How China is boosting combat edge with new PLA joint drill data-sharing system"),
    ).toBe(false);
    expect(isExerciseArticle("PLA joint drill tests new data-sharing system")).toBe(false);
    expect(isExerciseArticle("China's PLA drill boosts combat capability with new network software")).toBe(
      false,
    );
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
