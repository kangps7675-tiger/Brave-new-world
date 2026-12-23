import { describe, expect, it } from "vitest";
import {
  deepReportOpenFromSearch,
  marketIdFromSearch,
} from "./traderTerminalDeepLink";

describe("개장 전 트레이더 노트 딥링크 파싱", () => {
  it("?market= 에서 마켓 id를 꺼낸다 — 없거나 비면 null", () => {
    expect(marketIdFromSearch("?enter=1&market=0xabc123")).toBe("0xabc123");
    expect(marketIdFromSearch("?enter=1&market=%20m2%20")).toBe("m2");
    expect(marketIdFromSearch("?enter=1")).toBeNull();
    expect(marketIdFromSearch("?market=")).toBeNull();
    expect(marketIdFromSearch(null)).toBeNull();
  });

  it("?deep=1 과 print=1 을 가른다", () => {
    expect(deepReportOpenFromSearch("?enter=1&deep=1")).toEqual({ open: true, print: false });
    expect(deepReportOpenFromSearch("?enter=1&deep=1&print=1")).toEqual({ open: true, print: true });
    expect(deepReportOpenFromSearch("?enter=1")).toEqual({ open: false, print: false });
    expect(deepReportOpenFromSearch("?print=1")).toEqual({ open: false, print: false });
  });
});
