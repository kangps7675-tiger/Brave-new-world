import { describe, expect, it } from "vitest";
import {
  MEDIAZONA_CASUALTY_MARKER_ID,
  buildMediazonaCasualtyMarker,
  isMediazonaCasualtyId,
} from "@/lib/casualtySkullMarkers";
import { MEDIAZONA_CASUALTY_SEED } from "@/lib/mediazonaCasualties";

describe("buildMediazonaCasualtyMarker", () => {
  it("exposes named KIA plus CSIS wounded", () => {
    const m = buildMediazonaCasualtyMarker(MEDIAZONA_CASUALTY_SEED, "ko");
    expect(m.id).toBe(MEDIAZONA_CASUALTY_MARKER_ID);
    expect(isMediazonaCasualtyId(m.id)).toBe(true);
    expect(m.killed).toBe(MEDIAZONA_CASUALTY_SEED.confirmedNamedDeaths);
    expect(m.wounded).toBe(MEDIAZONA_CASUALTY_SEED.estimatedWounded);
    expect(m.hideWounded).toBe(false);
    expect(m.killedLabel).toMatch(/전사|확인/);
  });
});
