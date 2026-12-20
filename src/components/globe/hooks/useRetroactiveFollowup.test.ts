import { describe, expect, it } from "vitest";
import { toRetroNews } from "@/components/globe/hooks/useRetroactiveFollowup";
import { isRetroNewsVerified } from "@/lib/retroactiveFollowup";

/**
 * 후속 교차확인 감시자로 들어오는 속보 한 건 — 검증 근거가 그대로 옮겨지고,
 * 근거가 없는 속보(LiveUA·옛 기록)는 미검증으로 남는지만 본다.
 */

const NOW = Date.parse("2026-12-20T00:00:00Z");

function feed(over: Record<string, unknown> = {}) {
  return {
    id: "n-1",
    title: "Fire at Amuay refinery",
    text: "Fire at Amuay refinery",
    at: NOW,
    source: "Reuters",
    url: "https://news.test/n-1",
    lat: 11.7,
    lng: -70.2,
    publishedAt: new Date(NOW).toISOString(),
    ...over,
  };
}

describe("toRetroNews — 검증 근거를 그대로 옮긴다", () => {
  it("속보 데스크의 확인 상태·출처 등급을 옮겨 검증 게이트를 통과한다", () => {
    const [item] = toRetroNews([
      feed({ verdict: "confirmed", tier1Confirmed: true, independentCount: 2, trustTier: 1, outletVetted: true }),
    ]);
    expect(item).toMatchObject({
      verdict: "confirmed",
      tier1Confirmed: true,
      independentCount: 2,
      trustTier: 1,
      outletVetted: true,
    });
    expect(isRetroNewsVerified(item)).toBe(true);
  });

  it("검증 근거가 없는 LiveUA·전언 속보는 미검증으로 남는다", () => {
    const [item] = toRetroNews([feed({ source: "Liveuamap", lat: null, lng: null })]);
    expect(item.verdict).toBeNull();
    expect(item.trustTier).toBeNull();
    expect(isRetroNewsVerified(item)).toBe(false);
  });

  it("단독 보도·Tier 3은 미검증이다", () => {
    const [solo] = toRetroNews([
      feed({ verdict: "solo", tier1Confirmed: false, independentCount: 1, trustTier: 2 }),
    ]);
    expect(isRetroNewsVerified(solo)).toBe(false);
    const [tier3] = toRetroNews([feed({ verdict: "likely", tier1Confirmed: false, trustTier: 3 })]);
    expect(isRetroNewsVerified(tier3)).toBe(false);
  });
});
