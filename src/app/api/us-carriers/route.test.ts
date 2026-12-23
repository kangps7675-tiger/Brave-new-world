import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FOREIGN_CARRIERS_SEED } from "@/data/foreignCarriers";

const mergedState = vi.hoisted(() => ({
  value: null as unknown,
  shouldThrow: false,
}));

vi.mock("@/lib/usCarriers/snapshotStore", () => ({
  loadUsCarrierSnapshot: async () => null,
}));
vi.mock("@/lib/cloudStaticJson", () => ({
  loadCloudStaticJson: async () => null,
}));
vi.mock("@/lib/usCarriers/refreshFromNews", () => ({
  refreshCarriersFromUsniNews: async () => ({
    ok: false,
    updatedIds: [],
    carriers: [],
    updatedAt: "2026-12-23T00:00:00.000Z",
    source: "error",
  }),
}));
vi.mock("@/lib/navalPositions/store", () => ({
  loadMergedForeignCarriers: async () => {
    if (mergedState.shouldThrow) throw new Error("boom");
    return mergedState.value;
  },
}));

function mergedPayload() {
  const carriers = FOREIGN_CARRIERS_SEED.map((carrier) =>
    carrier.id === "gb-r08"
      ? {
          ...carrier,
          lat: 49.9,
          lng: -2.2,
          status: "deployed" as const,
          foreign: { ...carrier.foreign, statusLabelKo: "작전·배치(공개 확인)" },
        }
      : carrier,
  );
  return {
    carriers,
    appliedIds: ["gb-r08"],
    rejected: [],
    source: "d1" as const,
  };
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("API_STUB_MODE", "false");
  mergedState.value = mergedPayload();
  mergedState.shouldThrow = false;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/us-carriers — 외국 항모 D1 병합 목록을 함께 내려 준다", () => {
  it("loadMergedForeignCarriers 결과를 foreignCarriers 필드로 싣는다", async () => {
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/us-carriers"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      foreignCarriers: Array<{ id: string; lat: number; status: string }>;
      foreignCarriersSource: string;
      foreignCarrierOverrideIds: string[];
    };
    const gb = body.foreignCarriers.find((c) => c.id === "gb-r08")!;
    expect(gb.lat).toBe(49.9);
    expect(gb.status).toBe("deployed");
    expect(body.foreignCarriers).toHaveLength(12);
    expect(body.foreignCarriersSource).toBe("d1");
    expect(body.foreignCarrierOverrideIds).toEqual(["gb-r08"]);
  });

  it("D1 병합 로더가 실패해도 정적 시드 12척으로 응답한다", async () => {
    mergedState.shouldThrow = true;
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/us-carriers"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      foreignCarriers: Array<{ id: string; lat: number }>;
      foreignCarriersSource: string;
    };
    expect(body.foreignCarriers).toHaveLength(12);
    expect(body.foreignCarriers.find((c) => c.id === "gb-r08")!.lat).toBe(50.8);
    expect(body.foreignCarriersSource).toBe("seed-fallback");
  });

  it("store가 seed-fallback을 돌려주면 그대로 시드를 싣는다", async () => {
    mergedState.value = {
      carriers: FOREIGN_CARRIERS_SEED,
      appliedIds: [],
      rejected: [],
      source: "seed-fallback",
    };
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/us-carriers"));
    const body = (await res.json()) as {
      foreignCarriersSource: string;
      foreignCarrierOverrideIds: string[];
    };
    expect(body.foreignCarriersSource).toBe("seed-fallback");
    expect(body.foreignCarrierOverrideIds).toEqual([]);
  });
});
