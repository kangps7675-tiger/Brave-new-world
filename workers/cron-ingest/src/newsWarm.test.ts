import { describe, expect, it } from "vitest";
import { NEWS_WARM_JOBS, newsWarmUrls } from "./newsWarm";

describe("뉴스 데우기 주소 쪼개기", () => {
  it("판마다 한 주소, 기본 한국어 판이 맨 앞", () => {
    const urls = newsWarmUrls("https://app.example/api/news-stream/warm");
    expect(urls).toHaveLength(NEWS_WARM_JOBS.length);
    expect(urls[0]).toBe("https://app.example/api/news-stream/warm?packages=default&lang=ko");
    expect(urls[1]).toBe("https://app.example/api/news-stream/warm?packages=default&lang=en");
  });

  it("이미 판을 정한 주소는 그대로 한 번", () => {
    expect(newsWarmUrls("https://app.example/w?lang=ko")).toEqual(["https://app.example/w?lang=ko"]);
  });

  it("비었으면 부르지 않는다", () => {
    expect(newsWarmUrls(" ")).toEqual([]);
    expect(newsWarmUrls(undefined)).toEqual([]);
  });
});
