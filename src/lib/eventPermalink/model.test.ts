import { describe, expect, it } from "vitest";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import { PERMALINK_SOURCE_MAX, buildPermalinkEvent, buildPermalinkSources } from "./model";

const AT = Date.parse("2026-12-07T04:12:00Z");
const URL = "https://conflict-view.example/e/liveua-ukraine-1";

const article = (over: Partial<RelatedArticle> = {}): RelatedArticle => ({
  title: "러시아 미사일이 키이우를 때렸다",
  url: "https://www.reuters.com/world/a",
  source: "Reuters",
  at: Date.parse("2026-12-07T03:58:00Z"),
  tier: 1,
  label: null,
  ...over,
});

const doc = (over: Partial<OfficialDocMeta> = {}): OfficialDocMeta => ({
  id: "us-state-1",
  issuerIds: ["state-dept"],
  kind: "statement",
  weight: "unilateral",
  title: "러시아의 우크라이나 공격에 대한 성명",
  publishedAt: "2026-12-06",
  sourceUrl: "https://www.state.gov/x",
  fetchedAt: "2026-12-07",
  sha256: "0".repeat(64),
  language: "en",
  relatedTags: [],
  terms: "",
  ...over,
});

describe("eventPermalink/model", () => {
  it("원 게시물 → 기사 → 문서 순서로 출처를 세운다", () => {
    const sources = buildPermalinkSources({
      id: "liveua-ukraine-1",
      title: "제목",
      at: AT,
      verdict: "confirmed",
      originLabel: "Liveuamap",
      originUrl: "https://liveuamap.com/event/1",
      articles: [
        article(),
        article({
          title: "키이우에서 폭발음",
          url: "https://apnews.com/b",
          source: "AP",
          at: Date.parse("2026-12-07T04:05:00Z"),
        }),
      ],
      docs: [doc()],
      url: URL,
    });
    expect(sources.map((s) => s.kind)).toEqual(["origin", "report", "report", "document"]);
    expect(sources[0]?.url).toBe("https://liveuamap.com/event/1");
    // 기사는 최신순 — 04:05(AP)가 03:58(Reuters)보다 앞
    expect(sources[1]?.publisher).toBe("AP");
    expect(sources[2]?.publisher).toBe("Reuters");
    expect(sources[3]?.title).toContain("성명");
  });

  it("같은 주소와 자기 링크(/e/…)는 출처에 넣지 않는다", () => {
    const sources = buildPermalinkSources({
      id: "x",
      title: "제목",
      at: AT,
      verdict: "likely",
      originUrl: "https://www.reuters.com/world/a",
      articles: [article(), article({ title: "같은 기사 재수록" }), article({ url: URL, title: "우리 링크" })],
      url: URL,
    });
    expect(sources.filter((s) => s.url === "https://www.reuters.com/world/a")).toHaveLength(1);
    expect(sources.some((s) => s.url === URL)).toBe(false);
  });

  it("출처는 상한을 넘지 않는다", () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      article({ title: `기사 ${i}`, url: `https://example.com/${i}`, at: AT - i * 60_000 }),
    );
    const sources = buildPermalinkSources({
      id: "x",
      title: "제목",
      at: AT,
      verdict: "confirmed",
      articles: many,
      url: URL,
    });
    expect(sources).toHaveLength(PERMALINK_SOURCE_MAX);
  });

  it("사건 하나로 묶으면 판정·매체 수·인용 묶음이 같은 값을 쓴다", () => {
    const event = buildPermalinkEvent({
      id: "liveua-ukraine-1",
      title: "  러시아,   키이우 발전소에\n미사일 공격 ",
      at: AT,
      lat: 50.45,
      lng: 30.52,
      place: "ukraine",
      verdict: "confirmed",
      independentCount: 3,
      sourceNames: ["Reuters", "AP", "AFP", "BBC", "더 많은 곳"],
      originLabel: "Liveuamap",
      originUrl: "https://liveuamap.com/event/1",
      articles: [article()],
      url: URL,
    });
    expect(event.title).toBe("러시아, 키이우 발전소에 미사일 공격");
    expect(event.lat).toBe(50.45);
    expect(event.place).toBe("ukraine");
    expect(event.sourceNames).toHaveLength(4);
    expect(event.citation.verdict).toBe("confirmed");
    expect(event.citation.independentCount).toBe(3);
    expect(event.citation.sources).toBe(event.sources);
    expect(event.citation.url).toBe(URL);
  });

  it("좌표·매체 수가 없으면 0/null로 두고 NaN을 흘리지 않는다", () => {
    const event = buildPermalinkEvent({
      id: "x",
      title: "",
      at: null,
      lat: Number.NaN,
      lng: Number.NaN,
      verdict: "nodata",
      url: URL,
    });
    expect(event.lat).toBeNull();
    expect(event.lng).toBeNull();
    expect(event.at).toBeNull();
    expect(event.independentCount).toBe(0);
    expect(event.sources).toEqual([]);
    expect(event.place).toBeNull();
    expect(Number.isNaN(event.citation.at as number)).toBe(false);
  });
});
