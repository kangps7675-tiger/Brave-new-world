import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppDb } from "@/db/client";

const autoMock = vi.fn();
vi.mock("@/lib/caseFile/autoSensors", () => ({
  buildAutoSensorLinks: (...args: unknown[]) => autoMock(...args),
}));

const { computeFlashPhysicalBatch, sanitizeAnchors, __resetFlashPhysicalCache } = await import(
  "@/lib/news/flashPhysical.server"
);

const NOW = Date.parse("2026-12-20T00:00:00Z");
const db = {} as AppDb;

beforeEach(() => {
  autoMock.mockReset();
  __resetFlashPhysicalCache();
});

describe("sanitizeAnchors", () => {
  it("모양·범위가 맞는 앵커만 받는다", () => {
    const out = sanitizeAnchors(
      [
        { id: "a", lat: 50, lng: 30, at: NOW - 3_600_000, kind: "strike" },
        { id: "a", lat: 50, lng: 30, at: NOW - 3_600_000, kind: "strike" },
        { id: "b", lat: 95, lng: 30, at: NOW, kind: "strike" },
        { id: "c", lat: 50, lng: 30, at: NOW - 60 * 3_600_000, kind: "strike" },
        { id: "d", lat: 50, lng: 30, at: NOW, kind: "diplomacy" },
        { id: "e", lat: 26, lng: 56, at: NOW, kind: "maritime", selfUkmto: true },
      ],
      NOW,
    );
    expect(out.map((a) => a.id)).toEqual(["a", "e"]);
    expect(out[1]!.selfUkmto).toBe(true);
    expect(sanitizeAnchors("nope", NOW)).toEqual([]);
  });
});

describe("computeFlashPhysicalBatch", () => {
  it("뒷받침 근거만 줄여서 돌려주고, 같은 속보는 기억한다", async () => {
    autoMock.mockResolvedValue({
      links: [
        { sourceKey: "firms:f1", role: "supports", strength: "medium", relevance: { distanceKm: 3, timeDeltaMinutes: 20 } },
        { sourceKey: "neptun:t1", role: "context", strength: "weak", relevance: { distanceKm: 40, timeDeltaMinutes: 5 } },
      ],
      unavailable: [],
    });
    const anchors = [{ id: "a", lat: 50, lng: 30, at: NOW - 3_600_000, kind: "strike" as const }];
    const first = await computeFlashPhysicalBatch(db, anchors, NOW);
    expect(first.a!.evidence).toEqual([{ kind: "firms", strength: "medium", distanceKm: 3, timeDeltaMinutes: 20 }]);
    await computeFlashPhysicalBatch(db, anchors, NOW + 60_000);
    expect(autoMock).toHaveBeenCalledTimes(1);
    expect(autoMock.mock.calls[0]![2]).toMatchObject({ eventType: "strike", firmsArchive: false });
  });

  it("센서를 못 읽은 결과는 기억하지 않는다", async () => {
    autoMock.mockResolvedValue({ links: [], unavailable: ["firms"] });
    const anchors = [{ id: "a", lat: 50, lng: 30, at: NOW - 3_600_000, kind: "strike" as const }];
    const out = await computeFlashPhysicalBatch(db, anchors, NOW);
    expect(out.a!.unavailable).toEqual(["firms"]);
    await computeFlashPhysicalBatch(db, anchors, NOW + 60_000);
    expect(autoMock).toHaveBeenCalledTimes(2);
  });
});
