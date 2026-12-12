import { describe, expect, it } from "vitest";
import { NEWS_PENDING_LIVE_AFTER, shouldFetchNewsLive } from "@/lib/news/newsPendingRetry";

describe("shouldFetchNewsLive", () => {
  it("첫 「모으는 중」 뒤에는 평소처럼 다시 묻는다", () => {
    expect(shouldFetchNewsLive(0)).toBe(false);
    expect(shouldFetchNewsLive(1)).toBe(false);
  });

  it("두 번 연달아 「모으는 중」이면 live로 받는다", () => {
    expect(NEWS_PENDING_LIVE_AFTER).toBe(2);
    expect(shouldFetchNewsLive(2)).toBe(true);
    expect(shouldFetchNewsLive(5)).toBe(true);
  });
});
