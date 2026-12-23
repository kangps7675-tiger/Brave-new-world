import { describe, expect, it } from "vitest";
import { issueCollectUrl } from "./issueCollect";

describe("issueCollectUrl", () => {
  it("uses the explicit url first", () => {
    expect(issueCollectUrl({ ISSUE_COLLECT_URL: "https://a.example/x", NEWS_WARM_URL: "https://b.example/api/news-stream/warm" })).toBe(
      "https://a.example/x",
    );
  });

  it("derives from the news warm url's origin", () => {
    expect(issueCollectUrl({ NEWS_WARM_URL: "https://app.example/api/news-stream/warm?x=1" })).toBe("https://app.example/api/issues/collect");
    expect(issueCollectUrl({ NEWS_WARM_URL: " ", VIDEO_NEWS_WARM_URL: "https://v.example/api/video-news/warm" })).toBe(
      "https://v.example/api/issues/collect",
    );
  });

  it("can be turned off and skips bad or missing urls", () => {
    expect(issueCollectUrl({ ISSUE_COLLECT_URL: "off", NEWS_WARM_URL: "https://app.example/w" })).toBeNull();
    expect(issueCollectUrl({ NEWS_WARM_URL: "not a url" })).toBeNull();
    expect(issueCollectUrl({})).toBeNull();
  });
});
