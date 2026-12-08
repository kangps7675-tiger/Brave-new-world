import { describe, expect, it } from "vitest";
import { resolveRssFlashPlace } from "@/lib/news/rssFlashPlace";

describe("resolveRssFlashPlace", () => {
  it("prefers a city in the title over the theater", () => {
    const place = resolveRssFlashPlace(
      "Missile barrage hits Kyiv",
      "Air defenses engaged across the country",
      "russia-ukraine",
    );
    expect(place?.precision).toBe("city");
    expect(place?.lat).toBeCloseTo(50.45, 1);
    expect(place?.lng).toBeCloseTo(30.52, 1);
  });

  it("reads a Korean city name", () => {
    const place = resolveRssFlashPlace("테헤란을 공습", "이란이 대응을 경고했다", "middle-east");
    expect(place?.precision).toBe("city");
    expect(place?.lat).toBeCloseTo(35.69, 1);
    expect(place?.lng).toBeCloseTo(51.39, 1);
  });

  it("uses a village name from the impact gazetteer", () => {
    const place = resolveRssFlashPlace("Rocket hits Sderot", "", "middle-east");
    expect(place?.precision).toBe("city");
    expect(place?.lat).toBeCloseTo(31.52, 1);
    expect(place?.lng).toBeCloseTo(34.6, 1);
  });

  it("takes a city from the body when the title has none", () => {
    const place = resolveRssFlashPlace(
      "Frontline update",
      "Explosions were reported in Pokrovsk overnight",
      "russia-ukraine",
    );
    expect(place?.label).toMatch(/포크로우스크|Pokrovsk/i);
    expect(place?.lat).toBeCloseTo(48.28, 1);
  });

  it("does not fly to a country centroid when only a country is named", () => {
    expect(
      resolveRssFlashPlace("Iran vows a response", "No city was named", "middle-east"),
    ).toBeNull();
  });

  it("keeps a named strait in the title", () => {
    const place = resolveRssFlashPlace(
      "Tankers pause at the Strait of Hormuz",
      "",
      "middle-east",
    );
    expect(place?.precision).toBe("region");
    expect(place?.lat).toBeCloseTo(26.57, 1);
  });

  it("reads the sea lane named in the body — a vessel incident has no city to name", () => {
    const bab = resolveRssFlashPlace(
      "Cargo ship reports being boarded",
      "The vessel was stopped in the Bab el-Mandeb, the agency said",
      "middle-east",
    );
    expect(bab?.precision).toBe("region");
    expect(bab?.lat).toBeCloseTo(12.58, 1);
    expect(bab?.lng).toBeCloseTo(43.33, 1);
  });

  it("reads the Taiwan Strait as its own place, not as the island", () => {
    const place = resolveRssFlashPlace("Chinese warships cross the Taiwan Strait", "", "china-taiwan");
    expect(place?.precision).toBe("region");
    expect(place?.lat).toBeCloseTo(24.5, 1);
    expect(place?.lng).toBeCloseTo(119.5, 1);
  });

  it("reads Gaza and Rafah as the towns they are", () => {
    expect(resolveRssFlashPlace("Strike hits a school in Gaza", "", "middle-east")?.lat).toBeCloseTo(31.5, 1);
    expect(resolveRssFlashPlace("Convoy turns back at the Rafah crossing", "", "middle-east")?.lng).toBeCloseTo(34.25, 1);
  });

  it("still refuses a body that names only a country", () => {
    expect(
      resolveRssFlashPlace("Border talks resume", "Officials from Iran and Iraq met on Tuesday", "middle-east"),
    ).toBeNull();
  });
});
