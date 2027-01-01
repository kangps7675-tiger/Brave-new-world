import { describe, expect, it } from "vitest";
import { extractRawConflictEvent, type ExtractableItem } from "@/lib/conflictEvents/extractRawEvents";
import { matchConflictCategory } from "@/lib/conflictEvents/categoryKeywords";
import { buildConflictEventClusters, clusterToMarker } from "@/lib/conflictEvents/buildLayer";
import { gateConflictCluster } from "@/lib/intelContract/adapters/fromConflictCluster";
import type { NewsStreamItem, NewsTheater } from "@/lib/news/types";

function extractable(partial: Partial<ExtractableItem> & { id: string; title: string }): ExtractableItem {
  return {
    id: partial.id,
    title: partial.title,
    snippet: partial.snippet ?? "",
    sourceName: partial.sourceName ?? "Test Source",
    sourceUrl: partial.sourceUrl ?? `https://example.com/${partial.id}`,
    link: partial.link,
    category: partial.category,
    occurredAt: partial.occurredAt ?? "2026-12-29T07:00:00Z",
    trustTier: partial.trustTier ?? 1,
    channel: partial.channel ?? "rss",
  };
}

function newsStream(partial: Partial<NewsStreamItem> & { id: string; title: string }): NewsStreamItem {
  return {
    id: partial.id,
    title: partial.title,
    link: partial.link ?? `https://example.com/${partial.id}`,
    source: partial.source ?? "Test Source",
    pubDate: partial.pubDate ?? "2026-12-29T07:00:00Z",
    theater: (partial.theater ?? "global") as NewsTheater,
    trustTier: partial.trustTier ?? 1,
    summary: partial.summary ?? "",
    category: partial.category,
    feedTopic: partial.feedTopic,
  };
}

describe("상-7 해설·칼럼·예고 기사 제외", () => {
  it("해설·칼럼 표지 제목은 이벤트 후보에서 빠진다", () => {
    expect(
      extractRawConflictEvent(extractable({ id: "x1", title: "Iran's missile program: what we know" })),
    ).toBeNull();
    expect(
      extractRawConflictEvent(
        extractable({ id: "x2", title: "Analysis: What Iran's new missile means for the region" }),
      ),
    ).toBeNull();
    expect(
      extractRawConflictEvent(
        extractable({ id: "x3", title: "Why Russia's missile strikes could escalate" }),
      ),
    ).toBeNull();
    expect(
      extractRawConflictEvent(
        extractable({ id: "x4", title: "Opinion | Airstrike on Tehran was inevitable" }),
      ),
    ).toBeNull();
    expect(
      extractRawConflictEvent(
        extractable({ id: "x5", title: "Inside Iran's drone program", category: "Analysis" }),
      ),
    ).toBeNull();
    expect(
      extractRawConflictEvent(
        extractable({ id: "x6", title: "Airstrike on Tehran raises tensions", link: "https://example.com/opinion/story" }),
      ),
    ).toBeNull();
  });

  it("한국어 해설·전망 표지도 제외한다", () => {
    expect(
      extractRawConflictEvent(extractable({ id: "k1", title: "이란 미사일 공습, 전문가 해설" })),
    ).toBeNull();
    expect(
      extractRawConflictEvent(extractable({ id: "k2", title: "우크라이나 전선 전망" })),
    ).toBeNull();
  });

  it("예고 기사(예정된 훈련·시험)는 제외한다", () => {
    expect(
      extractRawConflictEvent(
        extractable({ id: "p1", title: "Russia will hold missile drills near Japan" }),
      ),
    ).toBeNull();
    expect(
      extractRawConflictEvent(
        extractable({ id: "p2", title: "North Korea plans to test a ballistic missile, official says" }),
      ),
    ).toBeNull();
    expect(
      extractRawConflictEvent(extractable({ id: "p3", title: "북한, 다음 주 미사일 발사 예정" })),
    ).toBeNull();
  });

  it("실제 군사 사건 보도는 그대로 통과한다", () => {
    const a = extractRawConflictEvent(
      extractable({ id: "ok1", title: "Russian airstrike on Odesa port" }),
    );
    expect(a).not.toBeNull();
    expect(a!.category).toBe("airstrike");
    expect(a!.matchedPlaceId).toBe("odesa");
    expect(a!.lat).toBeGreaterThan(45);

    const b = extractRawConflictEvent(
      extractable({ id: "ok2", title: "Missile barrage hits Kharkiv apartments", snippet: "Air raid sirens across the city" }),
    );
    expect(b).not.toBeNull();
    expect(b!.category).toBe("missile");
    expect(b!.matchedPlaceId).toBe("kharkiv");
  });
});

describe("상-7 국가 정밀도 gazetteer 좌표 거부", () => {
  it("나라 이름만 나온 이벤트는 좌표가 null — 지도 마커가 되지 않는다", () => {
    const ev = extractRawConflictEvent(
      extractable({ id: "c1", title: "Iran fires missiles at Israel after strikes" }),
    );
    expect(ev).not.toBeNull();
    expect(ev!.lat).toBeNull();
    expect(ev!.lng).toBeNull();
    expect(ev!.matchedPlaceId).toBeNull();
  });

  it("도시·해역 좌표는 그대로 받는다", () => {
    const tehran = extractRawConflictEvent(
      extractable({ id: "c2", title: "Airstrike hits Tehran" }),
    );
    expect(tehran!.matchedPlaceId).toBe("tehran");
    expect(tehran!.lat).toBeCloseTo(35.6892, 2);

    const hormuz = extractRawConflictEvent(
      extractable({ id: "c3", title: "Drone attack near Strait of Hormuz" }),
    );
    expect(hormuz!.matchedPlaceId).toBe("hormuz");
  });
});

describe("상-7 일반어 최소 맥락 가드", () => {
  it("항공산업 airspace·우주발사 rocket은 월선·미사일 이벤트가 아니다", () => {
    expect(matchConflictCategory("Airbus says new airspace system boosts airline efficiency")).toBeNull();
    expect(matchConflictCategory("Airlines reroute flights as Iran airspace closure drags on")).toBeNull();
    expect(matchConflictCategory("SpaceX rocket launch sends satellite into orbit")).toBeNull();
    expect(matchConflictCategory("우주 로켓 발사 성공")).toBeNull();
  });

  it("산업재해 폭발·배달 드론·스포츠 clash는 교전·미사일 이벤트가 아니다", () => {
    expect(matchConflictCategory("Gas explosion at steel plant kills 3")).toBeNull();
    expect(matchConflictCategory("제주 공장 가스 폭발로 3명 부상")).toBeNull();
    expect(matchConflictCategory("Delivery drones begin parcel service in Seoul")).toBeNull();
    expect(matchConflictCategory("Clashes between football fans in Marseille")).toBeNull();
    expect(matchConflictCategory("Police clash with protesters in Seoul")).toBeNull();
    expect(matchConflictCategory("서울 도심 차량 충돌로 3명 부상")).toBeNull();
  });

  it("무기 프로그램·방어체계 주제어는 타격 이벤트가 아니다", () => {
    expect(matchConflictCategory("Iran's missile program advances, satellite images show")).toBeNull();
    expect(matchConflictCategory("Missile defense budget passes parliament")).toBeNull();
  });

  it("군사 맥락이 있으면 일반어도 통과한다", () => {
    expect(matchConflictCategory("Explosion reported at military base in Tehran")?.category).toBe("explosion");
    expect(matchConflictCategory("Russian drone attack on Odesa port")?.category).toBe("drone");
    expect(matchConflictCategory("Chinese fighter jets violate Taiwan airspace")?.category).toBe("incursion");
    expect(matchConflictCategory("중국군, 대만 영공 침범")).not.toBeNull();
    expect(matchConflictCategory("Drone swarm over Persian Gulf shipping lanes")?.category).toBe("drone");
  });
});

describe("상-7 두 매체 동시 보도 클러스터 회귀", () => {
  it("같은 실제 공습을 두 매체가 보도하면 도시 좌표 클러스터·게이트 통과", () => {
    const clusters = buildConflictEventClusters({
      newsItems: [
        newsStream({
          id: "a",
          title: "Russian airstrike hits Odesa port facilities",
          source: "Reuters",
          link: "https://reuters.com/world/odesa-strike",
          pubDate: "2026-12-29T07:10:00Z",
          theater: "russia-ukraine",
        }),
        newsStream({
          id: "b",
          title: "Airstrike on Odesa port reported by officials",
          source: "AP",
          link: "https://apnews.com/article/odesa-airstrike",
          pubDate: "2026-12-29T07:40:00Z",
          theater: "russia-ukraine",
        }),
      ],
    });
    expect(clusters).toHaveLength(1);
    const cluster = clusters[0];
    expect(cluster.sources).toHaveLength(2);
    expect(cluster.confidence).toBe("corroborated");
    expect(cluster.matchedPlaceId).toBe("odesa");
    // 오데사 도시 좌표(약 46.48, 30.73) — 우크라이나 중심(48.38, 31.17)이 아니다
    expect(cluster.lat).toBeCloseTo(46.48, 1);
    expect(cluster.lng).toBeCloseTo(30.73, 1);

    const marker = clusterToMarker(cluster);
    expect(marker.category).toBe("airstrike");
    expect(marker.lat).toBeCloseTo(46.48, 1);

    const gate = gateConflictCluster(cluster);
    expect(gate.grade).not.toBe("drop");
    expect(gate.grade).not.toBe("hold");
  });

  it("해설 두 건은 클러스터를 만들지 않는다", () => {
    const clusters = buildConflictEventClusters({
      newsItems: [
        newsStream({
          id: "a1",
          title: "Iran's missile program: what we know",
          source: "Reuters",
          link: "https://reuters.com/explainer/iran-missiles",
          pubDate: "2026-12-29T07:10:00Z",
        }),
        newsStream({
          id: "a2",
          title: "Analysis: What Iran's new missile means for the region",
          source: "AP",
          link: "https://apnews.com/analysis/iran-missile",
          pubDate: "2026-12-29T07:40:00Z",
        }),
      ],
    });
    expect(clusters).toHaveLength(0);
  });
});
