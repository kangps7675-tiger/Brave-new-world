import { describe, expect, it } from "vitest";
import {
  CRINK_WATCH_FEEDS,
  CRINK_WATCH_SOURCES,
  crinkWatchFeedById,
  crinkWatchFeedDefs,
  crinkWatchFeedsVerifiedOn,
} from "./crinkWatchFeeds";
import { ALL_NEWS_FEEDS, isFeedItemRelevant } from "@/lib/news/feedCatalog";
import { CRINK_SOURCES } from "./crinkSourceRegistry";
import { DEEP_REPORT_FEEDS } from "@/lib/deepReport/sources";

describe("crinkWatchFeeds — CRINK 횡단 RSS 강화", () => {
  it("id와 URL이 겹치지 않고 모두 https다", () => {
    const ids = CRINK_WATCH_FEEDS.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    const urls = CRINK_WATCH_FEEDS.map((f) => f.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const f of CRINK_WATCH_FEEDS) {
      expect(f.url.startsWith("https://"), f.id).toBe(true);
      expect(f.name.trim().length, f.id).toBeGreaterThan(0);
      expect(f.labelKo.trim().length, f.id).toBeGreaterThan(0);
    }
  });

  it("직접 확인한 날짜가 2026-12-20으로 붙어 있다", () => {
    expect(crinkWatchFeedsVerifiedOn("2026-12-20").length).toBe(CRINK_WATCH_FEEDS.length);
    expect(CRINK_WATCH_FEEDS.every((f) => f.verifiedAt === "2026-12-20")).toBe(true);
  });

  it("싱크탱크·공식 기관·외교 질의가 모두 들어 있다", () => {
    const ids = new Set(CRINK_WATCH_FEEDS.map((f) => f.id));
    for (const id of [
      "crink-csis-missile-threat",
      "crink-csis-chinapower",
      "crink-csis-beyond-parallel",
      "crink-csis-amti",
      "crink-38-north",
      "crink-rusi",
      "crink-bellingcat",
      "crink-iaea-topnews",
      "crink-un-press",
      "crink-doj-press",
      "crink-fbi-press",
      "crink-cisa-news",
      "crink-gn-kr-kp",
      "crink-gn-eu-ru",
      "crink-gn-us-cn",
      "crink-gn-il-ir",
      "crink-gn-cyber",
      "crink-gn-sanctions",
      "crink-gn-nuclear-quake",
      "crink-gn-alignment",
      "crink-gn-bis-site",
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
    const categories = new Set(CRINK_WATCH_FEEDS.map((f) => f.category));
    for (const c of ["think-tank", "official", "cyber", "diplomacy", "nuclear", "sanctions"]) {
      expect(categories.has(c as never), c).toBe(true);
    }
  });

  it("feedCatalog의 ALL_NEWS_FEEDS에 모든 CRINK 횡단 피드가 실제로 들어간다", () => {
    const urls = new Set(ALL_NEWS_FEEDS.map((f) => f.url));
    for (const def of crinkWatchFeedDefs()) {
      expect(urls.has(def.url), def.name).toBe(true);
    }
    // 전선 질의는 방어 주제로 표시되고 이름으로 찾힌다
    const names = ALL_NEWS_FEEDS.map((f) => f.name);
    expect(names).toContain("CSIS Missile Threat");
    expect(names).toContain("38 North");
    expect(names).toContain("Google News · CRINK · 남북 대화");
  });

  it("새 피드는 제목 필터를 통과한다 — 사이버·외교·핵 제목이 걸린다", () => {
    const cyber = ALL_NEWS_FEEDS.find((f) => f.name === "Google News · CRINK · 사이버 귀속")!;
    expect(isFeedItemRelevant("CISA advisory: Sandworm hackers target Ukraine energy grid", undefined, cyber)).toBe(true);
    const dip = ALL_NEWS_FEEDS.find((f) => f.name === "Google News · CRINK · 남북 대화")!;
    expect(isFeedItemRelevant("Lee Jae-myung proposes inter-Korean talks with Kim Jong Un", undefined, dip)).toBe(true);
  });

  it("crinkSourceRegistry에 합쳐지고 모든 소스가 never-source-asset이다", () => {
    const ids = new Set(CRINK_SOURCES.map((s) => s.id));
    for (const src of CRINK_WATCH_SOURCES) {
      expect(ids.has(src.id), src.id).toBe(true);
      expect(src.imagePolicy, src.id).toBe("never-source-asset");
      expect(src.blockHosts.length, src.id).toBeGreaterThanOrEqual(0);
    }
  });

  it("심층 보고서 피드에도 CRINK 횡단 기관이 들어간다", () => {
    const ids = new Set(DEEP_REPORT_FEEDS.map((f) => f.id));
    for (const id of ["missilethreat", "amti", "bellingcat", "iaea", "un-press", "doj-press", "fbi-press", "cisa-news", "ofac"]) {
      expect(ids.has(id), id).toBe(true);
    }
    const added = DEEP_REPORT_FEEDS.filter((f) => f.verifiedAt === "2026-12-20");
    expect(added.length).toBeGreaterThanOrEqual(9);
  });

  it("id로 찾는다", () => {
    expect(crinkWatchFeedById("crink-iaea-topnews")?.kind).toBe("rss");
    expect(crinkWatchFeedById("nope")).toBeUndefined();
  });
});
