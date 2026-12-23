import { beforeEach, describe, expect, it, vi } from "vitest";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

const NOW = Date.parse("2026-12-19T13:30:00Z");

const AMUAY_ANOMALY = {
  id: "thermal:amuay:firms-1",
  kind: "thermal" as const,
  facilityId: "amuay",
  facilityNameKo: "아무아이 정유",
  facilityName: "Amuay refinery",
  facilityType: "refinery",
  countryCode: "VE",
  severity: "warning" as const,
  magnitudeOrFrp: 36.7,
  distanceKm: 4.2,
  lat: 11.74,
  lng: -70.2,
  occurredAt: "2026-12-19T12:00:00Z",
  sourceUrl: "https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@-70.2,11.74,8z",
};

function makeWindow() {
  const localStorage = memoryStorage();
  vi.stubGlobal("window", { localStorage });
  return localStorage;
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
});

describe("후속 교차확인 대기열 저장소 — 새로고침 뒤에도 이어진다", () => {
  it("담은 신호를 localStorage에 남기고, 새 속보로 발동하면 fired로 바꿔 다시 울리지 않는다", async () => {
    const storage = makeWindow();
    const { energyAnomalyEntry } = await import("@/lib/retroactiveFollowup");
    const store = await import("@/lib/retroactiveFollowupStore");

    store.hydrateRetroFollowup(NOW);
    const entry = energyAnomalyEntry(AMUAY_ANOMALY, NOW);
    expect(store.trackRetroSignal(entry, NOW)).toBe(true);
    // 같은 신호를 다시 담지 않는다
    expect(store.trackRetroSignal(entry, NOW + 1_000)).toBe(false);
    expect(JSON.parse(storage.getItem("vg_retroactive_followup_v1") ?? "[]")).toHaveLength(1);

    const fired = store.noteRetroNews(
      [
        {
          id: "n-fire",
          title: "아무아이 정유에서 화재 발생",
          text: "아무아이 정유에서 화재 발생",
          at: NOW + 30 * 60_000,
          source: "Reuters",
          verdict: "confirmed",
          tier1Confirmed: true,
          independentCount: 2,
          trustTier: 1,
          outletVetted: true,
          url: "https://news.test/fire",
          lat: null,
          lng: null,
        },
      ],
      NOW + 30 * 60_000,
    );
    expect(fired).toHaveLength(1);
    expect(fired[0].entry.status).toBe("fired");
    const saved = JSON.parse(storage.getItem("vg_retroactive_followup_v1") ?? "[]");
    expect(saved[0].status).toBe("fired");
    expect(saved[0].firedNews.title).toBe("아무아이 정유에서 화재 발생");

    // 두 번째 속보로 다시 울리지 않는다
    const again = store.noteRetroNews(
      [
        {
          id: "n-fire-2",
          title: "아무아이 정유 화재 진화 중",
          text: "아무아이 정유 화재 진화 중",
          at: NOW + 40 * 60_000,
          source: "AP",
          verdict: "confirmed",
          tier1Confirmed: true,
          independentCount: 2,
          trustTier: 1,
          outletVetted: true,
          url: null,
          lat: null,
          lng: null,
        },
      ],
      NOW + 40 * 60_000,
    );
    expect(again).toHaveLength(0);
  });

  it("저장된 pending 대기열은 새로고침(모듈 재로드) 뒤에도 이어져 후속 속보로 발동한다", async () => {
    const storage = makeWindow();
    const engine = await import("@/lib/retroactiveFollowup");
    const first = await import("@/lib/retroactiveFollowupStore");
    first.hydrateRetroFollowup(NOW);
    first.trackRetroSignal(engine.energyAnomalyEntry(AMUAY_ANOMALY, NOW), NOW);
    expect(storage.getItem("vg_retroactive_followup_v1")).toContain("thermal:amuay:firms-1");

    // 새로고침 — 모듈을 다시 불러 저장소가 비어 있는 새 세션처럼 만든다
    vi.resetModules();
    const second = await import("@/lib/retroactiveFollowupStore");
    second.hydrateRetroFollowup(NOW + 10 * 60_000);
    expect(second.getRetroFollowupEntries()).toHaveLength(1);
    expect(second.getRetroFollowupEntries()[0].status).toBe("pending");

    const fired = second.noteRetroNews(
      [
        {
          id: "n-blast",
          title: "Explosion at Amuay refinery",
          text: "Explosion at Amuay refinery",
          at: NOW + 15 * 60_000,
          source: "Reuters",
          verdict: "confirmed",
          tier1Confirmed: true,
          independentCount: 2,
          trustTier: 1,
          outletVetted: true,
          url: "https://news.test/blast",
          lat: null,
          lng: null,
        },
      ],
      NOW + 15 * 60_000,
    );
    expect(fired).toHaveLength(1);
    expect(fired[0].entry.firedNews?.title).toBe("Explosion at Amuay refinery");
  });

  it("평시 생산 기사는 저장소가 담아 둔 신호를 발동시키지 않는다", async () => {
    makeWindow();
    const engine = await import("@/lib/retroactiveFollowup");
    const store = await import("@/lib/retroactiveFollowupStore");
    store.hydrateRetroFollowup(NOW);
    store.trackRetroSignal(engine.energyAnomalyEntry(AMUAY_ANOMALY, NOW), NOW);
    const fired = store.noteRetroNews(
      [
        {
          id: "n-routine",
          title: "아무아이 정유, 반도체 수요로 풀가동… 생산 확대",
          text: "아무아이 정유, 반도체 수요로 풀가동… 생산 확대",
          at: NOW + 20 * 60_000,
          source: "Reuters",
          verdict: "confirmed",
          tier1Confirmed: true,
          independentCount: 2,
          trustTier: 1,
          outletVetted: true,
          url: "https://news.test/routine",
          lat: 11.75,
          lng: -70.21,
        },
      ],
      NOW + 20 * 60_000,
    );
    expect(fired).toHaveLength(0);
    expect(store.getRetroFollowupEntries()[0].status).toBe("pending");
  });
});
