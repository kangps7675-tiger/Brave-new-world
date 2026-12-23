import { describe, expect, it } from "vitest";
import { orderBookLiveNotice } from "./PolymarketOrderBook";

describe("주문서 연결 안내", () => {
  it("붙어 있거나 연결 중이면 안내하지 않는다", () => {
    expect(orderBookLiveNotice("live", false)).toBeNull();
    expect(orderBookLiveNotice("connecting", true)).toBeNull();
    expect(orderBookLiveNotice("idle", true)).toBeNull();
  });
  it("폴링으로 내려가면 갱신 주기와 이유를 적는다", () => {
    expect(orderBookLiveNotice("polling", false)).toContain("15초마다");
    expect(orderBookLiveNotice("polling", false, 20)).toContain("20초마다");
    expect(orderBookLiveNotice("polling", true)).toContain("every 15 s");
    expect(orderBookLiveNotice("polling", true)).toContain("blocks Polymarket");
  });
  it("끊기면 마지막 값만 보인다고 적는다", () => {
    expect(orderBookLiveNotice("offline", false)).toContain("마지막으로 받은 값");
    expect(orderBookLiveNotice("offline", true)).toContain("last values");
  });
});
