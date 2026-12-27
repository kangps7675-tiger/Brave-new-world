import { describe, expect, it } from "vitest";
import { newsSpotCluster, newsStreamPerspectiveItems, toNewsSpotItem, type NewsSpotSource } from "@/lib/newsSpotCluster";

const NOW = Date.parse("2026-12-27T03:00:00Z");
const H = 3_600_000;

function row(id: string, lat: number, lng: number, hoursAgo: number, extra: Partial<NewsSpotSource> = {}): NewsSpotSource {
  return { id, lat, lng, at: NOW - hoursAgo * H, title: `title ${id}`, ...extra };
}

describe("newsSpotCluster — 한 자리에 겹친 속보 묶음", () => {
  it("누른 속보 + 250km·7일 안의 최근 속보를 최신순으로 돌려준다", () => {
    const anchor = row("me", 48.0, 37.8, 5);
    const all = [
      anchor,
      row("near-old", 48.1, 37.7, 30),
      row("near-new", 48.2, 37.9, 1),
      row("far", 10.0, 20.0, 2),
      row("stale", 48.0, 37.8, 24 * 9),
    ];
    const cluster = newsSpotCluster(anchor, all, NOW);
    expect(cluster.map((r) => r.id)).toEqual(["near-new", "me", "near-old"]);
  });

  it("같은 지역에 다른 속보가 없으면 누른 것 하나만 남는다", () => {
    const anchor = row("me", -33.9, 151.2, 1);
    const all = [anchor, row("other", 35.6, 139.7, 1)];
    expect(newsSpotCluster(anchor, all, NOW).map((r) => r.id)).toEqual(["me"]);
  });

  it("전 세계 어디든 같은 기준으로 묶는다(지역 하드코딩 없음)", () => {
    for (const [lat, lng] of [
      [37.5, 127.0],
      [40.7, -74.0],
      [-1.3, 36.8],
      [64.1, -21.9],
    ] as const) {
      const anchor = row("a", lat, lng, 1);
      const near = row("b", lat + 0.05, lng + 0.05, 2);
      expect(newsSpotCluster(anchor, [anchor, near], NOW)).toHaveLength(2);
    }
  });

  it("최대 6건까지만 — 누른 항목 포함", () => {
    const anchor = row("me", 48.0, 37.8, 1);
    const all = [anchor, ...Array.from({ length: 10 }, (_, i) => row(`n${i}`, 48.0 + i * 0.001, 37.8, 2 + i))];
    expect(newsSpotCluster(anchor, all, NOW)).toHaveLength(6);
  });
});

describe("toNewsSpotItem — 실제 필드만 옮긴다", () => {
  it("판정·독립 매체·확인 매체·등급이 있으면 이름을 붙이고 없으면 null/false", () => {
    const item = toNewsSpotItem(
      row("a", 48, 37, 1, {
        title: "Air strike reported",
        place: "Kharkiv",
        sourceLabel: "Reuters",
        flashVerdict: "confirmed",
        flashIndependentCount: 3,
        outletVetted: true,
        trustTier: 1,
      }),
      false,
    );
    expect(item.verdict).toBe("확인");
    expect(item.verdictKey).toBe("confirmed");
    expect(item.independentCount).toBe(3);
    expect(item.vetted).toBe(true);
    expect(item.tier).toBe(1);

    const bare = toNewsSpotItem(row("b", 48, 37, 1), true);
    expect(bare.verdict).toBeNull();
    expect(bare.independentCount).toBeNull();
    expect(bare.vetted).toBe(false);
    expect(bare.tier).toBeNull();
    expect(bare.url).toBeNull();
  });

  it("flameVerdict만 있는 속보는 그 판정을 쓴다", () => {
    const item = toNewsSpotItem(row("a", 48, 37, 1, { flameVerdict: "likely" }), true);
    expect(item.verdict).toBe("Likely");
  });
});

describe("newsStreamPerspectiveItems — 속보 점 숫자 배지 목록", () => {
  it("배지 숫자(perspectives.length)와 목록 길이가 정확히 같다", () => {
    const marker = {
      kind: "war" as const,
      ageMinutes: 30,
      perspectives: [
        { title: "Airstrike reported", link: "https://a.example/1", source: "Reuters", trustTier: 1 },
        { title: "Strike hits port", link: "https://b.example/2", source: "AP", trustTier: 1 },
        { title: "Ukraine front update", link: "https://c.example/3", source: "Kyiv Independent", trustTier: 2 },
      ],
    };
    const items = newsStreamPerspectiveItems(marker, false, NOW);
    expect(items).toHaveLength(marker.perspectives.length);
    expect(items.every((i) => i.heading === "전쟁·전선")).toBe(true);
    expect(items[0]!.source).toBe("Reuters");
    expect(items[0]!.url).toBe("https://a.example/1");
    expect(items[0]!.at).toBe(NOW - 30 * 60_000);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  it("관점이 없으면 빈 목록 — 숫자 배지도 안 붙는다", () => {
    expect(newsStreamPerspectiveItems({ kind: "tension", perspectives: [] }, true, NOW)).toEqual([]);
  });
});
