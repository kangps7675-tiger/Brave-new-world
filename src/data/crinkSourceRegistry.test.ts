import { describe, expect, it } from "vitest";
import {
  CRINK_SOURCES,
  crinkBlockedImageHosts,
  crinkHubMonitorSources,
  crinkOutboundChips,
  crinkSourcesForHub,
  isCrinkAnalysisUrl,
  isCrinkBlockedImageHost,
} from "./crinkSourceRegistry";

describe("crinkSourceRegistry", () => {
  it("허브별 primary가 있다", () => {
    for (const hub of ["PRK", "CHN", "RUS", "IRN"] as const) {
      const primaries = crinkSourcesForHub(hub).filter((s) => s.role === "primary");
      expect(primaries.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("hub-monitor 소스는 outbound/counterLens가 아니다", () => {
    for (const s of crinkHubMonitorSources()) {
      expect(s.ingest).not.toBe("outbound");
      expect(s.role).not.toBe("counterLens");
    }
  });

  it("SCSPI·DeepState는 아웃바운드/카운터렌즈만", () => {
    const chn = crinkOutboundChips("CHN");
    expect(chn.some((s) => s.id === "scspi")).toBe(true);
    const rus = crinkOutboundChips("RUS");
    expect(rus.some((s) => s.id === "deepstate-map")).toBe(true);
  });

  it("isis-wisconsin id는 IS와 분리된다", () => {
    const row = CRINK_SOURCES.find((s) => s.id === "isis-wisconsin");
    expect(row).toBeTruthy();
    expect(row!.blockHosts).toContain("isis-online.org");
  });

  it("CSIS·38North·ISW 호스트를 이미지 차단한다", () => {
    expect(isCrinkBlockedImageHost("www.38north.org")).toBe(true);
    expect(isCrinkBlockedImageHost("amti.csis.org")).toBe(true);
    expect(isCrinkBlockedImageHost("understandingwar.org")).toBe(true);
    expect(isCrinkBlockedImageHost("reuters.com")).toBe(false);
    expect(isCrinkAnalysisUrl("https://beyondparallel.csis.org/foo/")).toBe(true);
    expect(crinkBlockedImageHosts().size).toBeGreaterThan(5);
  });

  it("모든 소스가 never-source-asset이다", () => {
    for (const s of CRINK_SOURCES) {
      expect(s.imagePolicy).toBe("never-source-asset");
    }
  });

  it("AI 사이버 해킹 소스 6개 직접 RSS와 6개 질의가 등록돼 있다", () => {
    const ids = new Set(CRINK_SOURCES.map((s) => s.id));
    for (const id of [
      "ai-cyber-gti",
      "ai-cyber-microsoft-security",
      "ai-cyber-the-record",
      "ai-cyber-bleepingcomputer",
      "ai-cyber-krebs",
      "ai-cyber-hackernews",
      "ai-cyber-gn-cn",
      "ai-cyber-gn-ru",
      "ai-cyber-gn-ir",
      "ai-cyber-gn-kp",
      "ai-cyber-gn-advisories",
      "ai-cyber-gn-kr",
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
    const rows = CRINK_SOURCES.filter((s) => s.id.startsWith("ai-cyber-"));
    expect(rows.length).toBe(12);
    for (const s of rows) {
      expect(s.stream, s.id).toBe("hub-monitor");
      expect(s.feedUrl?.startsWith("https://"), s.id).toBe(true);
      expect(s.commercialNote.length, s.id).toBeGreaterThan(10);
      expect(s.imagePolicy, s.id).toBe("never-source-asset");
    }
    // 4국 허브에 각각 AI 사이버 질의가 붙는다
    for (const hub of ["PRK", "CHN", "RUS", "IRN"] as const) {
      expect(
        crinkSourcesForHub(hub).some((s) => s.id.startsWith("ai-cyber-")),
        hub,
      ).toBe(true);
    }
    // CISA·NCSC 공개 권고는 기존 소스와 함께 공식 권고 질의로도 받는다
    const adv = CRINK_SOURCES.find((s) => s.id === "ai-cyber-gn-advisories")!;
    expect(adv.ingest).toBe("google-site");
    expect(adv.googleQuery).toContain("site:cisa.gov");
    expect(adv.googleQuery).toContain("site:ncsc.gov.uk");
    expect(isCrinkBlockedImageHost("www.microsoft.com")).toBe(true);
  });
});
