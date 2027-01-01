import { describe, expect, it } from "vitest";
import {
  buildNewsStreamMapTags,
  classifyNewsKind,
  resolveNewsCoords,
} from "@/lib/news/newsStreamMapTags";
import type { NewsStreamItem, NewsTheater } from "@/lib/news/types";

function newsItem(partial: Partial<NewsStreamItem> & { title: string }): NewsStreamItem {
  return {
    id: partial.id ?? `n-${Math.random().toString(36).slice(2)}`,
    title: partial.title,
    link: partial.link ?? "https://example.com/news/1",
    source: partial.source ?? "Reuters",
    pubDate: partial.pubDate ?? new Date().toISOString(),
    theater: (partial.theater ?? "global") as NewsTheater,
    trustTier: partial.trustTier ?? 1,
    summary: partial.summary,
    category: partial.category,
    feedTopic: partial.feedTopic,
  };
}

describe("상-6 classifyNewsKind — 기본값 'tension' 제거", () => {
  it("군사·긴장 낱말이 없는 일반 기사는 null (지도 점 대상 아님)", () => {
    expect(classifyNewsKind("Iran unveils new university ranking, officials say")).toBeNull();
    expect(classifyNewsKind("Taiwan chip export record")).toBeNull();
    expect(classifyNewsKind("이란, 새 대학 순위 발표")).toBeNull();
    expect(classifyNewsKind("Seoul opens new public library")).toBeNull();
  });

  it("긴장·위협 낱말이 실제로 있을 때만 tension이다", () => {
    expect(classifyNewsKind("Iran voices concern over regional tensions")).toBe("tension");
    expect(classifyNewsKind("North Korea threatens new provocation")).toBe("tension");
  });

  it("trade war·workers strike 같은 일반어는 전쟁(war)이 아니다", () => {
    expect(classifyNewsKind("Trade war escalates as tariffs surge")).toBe("market");
    expect(classifyNewsKind("US and China agree to talks to end trade war")).toBe("market");
    expect(classifyNewsKind("Workers strike enters second week in Paris")).toBeNull();
    expect(classifyNewsKind("미·중 무역전쟁 격화에 관세 인상")).toBe("market");
    expect(classifyNewsKind("전선 화재로 아파트 정전")).toBeNull();
  });

  it("실제 군사 공격·미사일 발사는 war로 남는다", () => {
    expect(classifyNewsKind("Airstrike on Kharkiv")).toBe("war");
    expect(classifyNewsKind("Russian drone attack on Odesa port")).toBe("war");
    expect(classifyNewsKind("Russia strikes Kyiv with missiles")).toBe("war");
    expect(classifyNewsKind("Iran fires ballistic missiles at Israel")).toBe("war");
    expect(classifyNewsKind("우크라이나 동부 전선에서 격전")).toBe("war");
    expect(classifyNewsKind("미사일 발사로 공습 경보")).toBe("war");
  });

  it("면역 문맥(항공산업·스포츠)의 단어는 war가 아니다", () => {
    expect(classifyNewsKind("Airbus unveils new aircraft with a strike range record")).toBeNull();
    expect(classifyNewsKind("Climate strike draws thousands")).toBeNull();
    expect(classifyNewsKind("Football championship final set")).toBeNull();
  });
});

describe("상-6 resolveNewsCoords — 국가 중심 좌표 거부, 도시만", () => {
  it("제목에 나라 이름만 있으면 null (국가 정밀도 거부)", () => {
    expect(resolveNewsCoords(newsItem({ title: "Iran vows retaliation after strikes" }))).toBeNull();
    expect(resolveNewsCoords(newsItem({ title: "Israel says operation will continue" }))).toBeNull();
    expect(resolveNewsCoords(newsItem({ title: "Taiwan raises defense budget" }))).toBeNull();
  });

  it("제목의 도시는 채택한다", () => {
    const coords = resolveNewsCoords(newsItem({ title: "Explosion hits Tehran overnight" }));
    expect(coords).not.toBeNull();
    expect(coords!.label).toBe("Tehran");
    expect(coords!.lat).toBeCloseTo(35.6892, 2);
    expect(coords!.lng).toBeCloseTo(51.389, 2);
  });

  it("제목이 국가뿐이면 요약의 도시를 본다 (도시 정밀도만)", () => {
    const coords = resolveNewsCoords(
      newsItem({
        title: "Iran vows retaliation after strikes",
        summary: "Residents in Tehran reported loud explosions, witnesses said.",
      }),
    );
    expect(coords).not.toBeNull();
    expect(coords!.label).toBe("Tehran");
  });

  it("일반 기사는 도시가 있어도 좌표를 만들지 않고 classify가 null이다", () => {
    expect(classifyNewsKind("Tehran unveils new university ranking")).toBeNull();
  });
});

describe("상-6 buildNewsStreamMapTags — 일반 기사 점 제거·실제 전쟁 점 유지", () => {
  it("일반 기사(대학 순위·칩 수출)는 지도 네온 점이 되지 않는다", () => {
    const tags = buildNewsStreamMapTags([
      newsItem({ id: "a", title: "Iran unveils new university ranking", summary: "Tehran ceremony" }),
      newsItem({ id: "b", title: "Taiwan chip export record", summary: "Taipei officials said" }),
      newsItem({ id: "c", title: "Seoul opens new public library" }),
    ]);
    expect(tags).toHaveLength(0);
  });

  it("실제 공습 보도는 도시 좌표에 빨간 war 점으로 남는다 (국가 중심이 아니라)", () => {
    const tags = buildNewsStreamMapTags([
      newsItem({ id: "w1", title: "Russian airstrike hits Kharkiv apartments" }),
      newsItem({ id: "w2", title: "Explosion in Tehran after missile attack", summary: "" }),
    ]);
    expect(tags).toHaveLength(2);
    const kharkiv = tags.find((t) => t.placeLabel === "Kharkiv");
    expect(kharkiv).toBeDefined();
    expect(kharkiv!.kind).toBe("war");
    expect(kharkiv!.accent).toBe("red");
    // 하르키우 도시 좌표(약 49.99, 36.23) — 러시아·우크라이나 같은 나라 중심이 아니다
    expect(kharkiv!.lat).toBeGreaterThan(49);
    expect(kharkiv!.lat).toBeLessThan(51);
    expect(kharkiv!.lng).toBeGreaterThan(35);
    expect(kharkiv!.lng).toBeLessThan(38);
  });

  it("나라 이름만 있는 전쟁 보도는 지도에 찍지 않는다", () => {
    const tags = buildNewsStreamMapTags([
      newsItem({ id: "c1", title: "Iran vows retaliation after missile strikes" }),
    ]);
    expect(tags).toHaveLength(0);
  });

  it("trade war는 conflict 모드에서 전쟁 점이 아니다", () => {
    const tags = buildNewsStreamMapTags(
      [newsItem({ id: "m1", title: "Trade war hits Seoul exporters as tariffs surge" })],
      { mode: "conflict" },
    );
    expect(tags).toHaveLength(0);
  });
});
