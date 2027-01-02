import { describe, expect, it } from "vitest";
import {
  adsbMilQuerySchema,
  adsbTrafficQuerySchema,
  firmsFiresQuerySchema,
  gdeltQuerySchema,
  parseSearchParams,
  shipMovementsQuerySchema,
  stockReactionQuerySchema,
  viewportPathsQuerySchema,
} from "@/lib/apiQuerySchemas";
import { PRIMARY_LIVE_SOURCES, catalogCaption, getSourceNote } from "@/data/sourceCatalog";

describe("PRIMARY_LIVE_SOURCES", () => {
  it("lists NASA satellite thermal, aircraft tracking, MarineTraffic, and Liveuamap", () => {
    const ids = PRIMARY_LIVE_SOURCES.map((s) => s.id);
    expect(ids).toEqual(["nasa-firms", "adsb", "marinetraffic", "liveuamap"]);
    expect(PRIMARY_LIVE_SOURCES[0]?.nameKo).toContain("미 항공우주국(NASA) 위성 열점");
    expect(PRIMARY_LIVE_SOURCES[1]?.nameKo).toBe("항공기 실시간 항적(ADS-B)");
    expect(PRIMARY_LIVE_SOURCES[2]?.nameKo).toBe("MarineTraffic");
    expect(PRIMARY_LIVE_SOURCES[3]?.nameKo).toBe("Liveuamap");
  });
});

describe("sourceCatalog captions", () => {
  it("attributes firms-fires to NASA satellite thermal", () => {
    const note = getSourceNote("firms-fires");
    expect(note?.attribution).toBe("미 항공우주국(NASA) 위성 열점");
    expect(catalogCaption("firms-fires")).toContain("미 항공우주국(NASA) 위성 열점");
  });

  it("attributes ais to MarineTraffic", () => {
    expect(getSourceNote("ais")?.attribution).toContain("MarineTraffic");
  });

  it("attributes military-activity to ADS-B", () => {
    expect(getSourceNote("military-activity")?.attribution).toContain("ADS-B");
  });
});

describe("apiQuerySchemas", () => {
  it("parses firms-fires defaults", () => {
    const params = new URLSearchParams();
    const result = parseSearchParams(params, firmsFiresQuerySchema);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.days).toBe(1);
      expect(result.data.max).toBe(900);
      expect(result.data.live).toBe(false);
    }
  });

  it("rejects invalid firms days", () => {
    const params = new URLSearchParams({ days: "99" });
    const result = parseSearchParams(params, firmsFiresQuerySchema);
    expect(result.ok).toBe(false);
  });

  it("allows worldwide adsb-traffic and still accepts a local bbox", () => {
    const worldwide = parseSearchParams(new URLSearchParams(), adsbTrafficQuerySchema);
    expect(worldwide.ok).toBe(true);
    if (worldwide.ok) {
      expect(worldwide.data.lat).toBeUndefined();
      expect(worldwide.data.lng).toBeUndefined();
      expect(worldwide.data.max).toBe(3000);
    }
    const oneSided = parseSearchParams(new URLSearchParams({ lat: "37.5" }), adsbTrafficQuerySchema);
    expect(oneSided.ok).toBe(false);
    const ok = parseSearchParams(
      new URLSearchParams({ lat: "37.5", lng: "127.0", dist: "100" }),
      adsbTrafficQuerySchema,
    );
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.data.lat).toBe(37.5);
      expect(ok.data.dist).toBe(100);
    }
  });

  it("adsb-mil max 를 안 주면 있는 대로(10,000) 싣는다", () => {
    const result = parseSearchParams(new URLSearchParams({ live: "1" }), adsbMilQuerySchema);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.max).toBe(10_000);
      expect(result.data.live).toBe(true);
    }
  });

  it("rejects gdelt theme=war with allowed-values message", () => {
    const result = parseSearchParams(
      new URLSearchParams({ theme: "war" }),
      gdeltQuerySchema,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const themeIssue = result.issues.find((i) => i.path.includes("theme"));
      expect(themeIssue?.message).toContain("허용값: cyber, election");
    }
  });

  it("allows gdelt without theme", () => {
    const result = parseSearchParams(new URLSearchParams(), gdeltQuerySchema);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.theme).toBeUndefined();
  });

  it("parses viewport-paths defaults", () => {
    const result = parseSearchParams(
      new URLSearchParams({ lat: "10", lng: "120" }),
      viewportPathsQuerySchema,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.layer).toBe("railroads");
      expect(result.data.radius).toBe(16);
    }
  });

  it("rejects invalid viewport lat", () => {
    expect(
      parseSearchParams(
        new URLSearchParams({ lat: "999", lng: "0" }),
        viewportPathsQuerySchema,
      ).ok,
    ).toBe(false);
  });

  it("parses ship-movements and rejects bad week", () => {
    expect(
      parseSearchParams(
        new URLSearchParams({ view: "map", lang: "en" }),
        shipMovementsQuerySchema,
      ).ok,
    ).toBe(true);
    expect(
      parseSearchParams(
        new URLSearchParams({ week: "not-a-date" }),
        shipMovementsQuerySchema,
      ).ok,
    ).toBe(false);
  });

  it("parses stock reaction query", () => {
    const result = parseSearchParams(
      new URLSearchParams({ ageMinutes: "30" }),
      stockReactionQuerySchema,
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.ageMinutes).toBe(30);
  });
});
