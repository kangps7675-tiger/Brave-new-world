import { describe, expect, it } from "vitest";
import { isFreshNewfeedsAttack } from "@/lib/newfeeds";
import { buildConflictEventClusters } from "@/lib/conflictEvents/buildLayer";

const NOW = Date.parse("2026-12-27T11:00:00Z");

describe("35차 점검: NewFeeds 옛 공격 기사", () => {
  it("72시간 넘거나 날짜가 없으면 실황이 아니다", () => {
    expect(isFreshNewfeedsAttack({ publishedAt: "2026-03-13T00:53:34+00:00" }, NOW)).toBe(false);
    expect(isFreshNewfeedsAttack({ publishedAt: null }, NOW)).toBe(false);
    expect(isFreshNewfeedsAttack({ publishedAt: "2026-12-26T20:00:00Z" }, NOW)).toBe(true);
  });
  it("전장 이벤트 층에 3월 기사가 올라가지 않는다", () => {
    const clusters = buildConflictEventClusters({
      newfeedsAttacks: [
        {
          id: "nf-1",
          lat: 32.6,
          lng: 51.7,
          title: "Drone strike hits Isfahan",
          summary: "Explosions reported in Isfahan after drone strike",
          severity: "high",
          category: "drone",
          location: "Isfahan",
          sourceName: "NewFeeds",
          sourceUrl: null,
          publishedAt: "2026-03-13T00:53:34+00:00",
          region: "iran",
          iranRelated: true,
        },
      ],
    });
    expect(clusters).toHaveLength(0);
  });
});
