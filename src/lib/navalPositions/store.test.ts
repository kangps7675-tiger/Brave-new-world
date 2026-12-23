import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  validateNavalPositionOverride,
  type NavalPositionOverrideDraft,
} from "./validation";

const state = vi.hoisted(() => ({
  rows: [] as unknown[],
  failSelect: false,
  failInsert: false,
  upserts: [] as Array<{ values: Record<string, unknown>; conflict: unknown }>,
}));

vi.mock("@/db", () => ({
  getDb: async () => {
    if (state.failSelect) {
      throw Object.assign(new Error("D1 unavailable"), { code: "D1_UNAVAILABLE" });
    }
    return {
      select: () => ({ from: async () => state.rows }),
      insert: () => ({
        values: (values: Record<string, unknown>) => ({
          onConflictDoUpdate: async (conflict: unknown) => {
            if (state.failInsert) throw new Error("write failed");
            state.upserts.push({ values, conflict });
          },
        }),
      }),
    };
  },
}));

import {
  applyNavalPositionDrafts,
  loadMergedForeignCarriers,
  upsertNavalPositionOverride,
} from "./store";

const NOW = Date.parse("2026-12-23T03:00:00Z");

const VALID_INPUT = {
  shipId: "gb-r08",
  status: "deployed",
  lat: 49.9,
  lng: -2.2,
  locationKo: "서부 해협 기동",
  locationEn: "Western Channel",
  statusLabelKo: "작전·배치(공개 확인)",
  statusLabelEn: "Deployed (public confirmation)",
  noteKo: "자동 확인 · HMS Queen Elizabeth departs",
  asOf: "2026-12-23",
  evidenceUrl: "https://www.royalnavy.mod.uk/news/2026/december/23/hms-qe-departs",
  sourceTier: "tier1_official",
};

function validDraft(): NavalPositionOverrideDraft {
  const result = validateNavalPositionOverride(VALID_INPUT, NOW);
  if (!result.ok) throw new Error("fixture must be valid");
  return result.value;
}

/** D1이 돌려주는 drizzle 행 모양(snake_case 컬럼 → camelCase 객체) */
function dbRow(overrides: Record<string, unknown> = {}) {
  return {
    shipId: VALID_INPUT.shipId,
    status: VALID_INPUT.status,
    lat: VALID_INPUT.lat,
    lng: VALID_INPUT.lng,
    locationKo: VALID_INPUT.locationKo,
    locationEn: VALID_INPUT.locationEn,
    statusLabelKo: VALID_INPUT.statusLabelKo,
    statusLabelEn: VALID_INPUT.statusLabelEn,
    noteKo: VALID_INPUT.noteKo,
    asOf: VALID_INPUT.asOf,
    evidenceUrl: VALID_INPUT.evidenceUrl,
    sourceTier: VALID_INPUT.sourceTier,
    updatedBy: "test",
    updatedAt: "2026-12-23T03:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  state.rows = [];
  state.failSelect = false;
  state.failInsert = false;
  state.upserts = [];
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("D1 오버라이드 읽기 — 실패 시 조용히 시드 폴백", () => {
  it("D1 미연결·조회 실패면 예외 없이 정적 시드 12척을 돌려준다", async () => {
    state.failSelect = true;
    const loaded = await loadMergedForeignCarriers(NOW);
    expect(loaded.source).toBe("seed-fallback");
    expect(loaded.appliedIds).toEqual([]);
    expect(loaded.carriers).toHaveLength(12);
    expect(loaded.carriers.find((c) => c.id === "gb-r08")!.lat).toBe(50.8);
  });

  it("D1을 읽었는데 행이 없으면 source=d1, 시드 그대로다", async () => {
    const loaded = await loadMergedForeignCarriers(NOW);
    expect(loaded.source).toBe("d1");
    expect(loaded.appliedIds).toEqual([]);
    expect(loaded.carriers).toHaveLength(12);
  });

  it("D1의 검증 통과 행은 시드에 병합된다", async () => {
    state.rows = [dbRow()];
    const loaded = await loadMergedForeignCarriers(NOW);
    expect(loaded.source).toBe("d1");
    expect(loaded.appliedIds).toEqual(["gb-r08"]);
    const carrier = loaded.carriers.find((c) => c.id === "gb-r08")!;
    expect(carrier.lat).toBe(49.9);
    expect(carrier.status).toBe("deployed");
    expect(carrier.evidenceUrl).toBe(VALID_INPUT.evidenceUrl);
  });

  it("D1에 3요소 미달 행이 섞여 있으면 그 행만 무시하고 거부 사유를 남긴다", async () => {
    state.rows = [
      dbRow({ lat: 0, lng: 0, evidenceUrl: "http://www.royalnavy.mod.uk/x", asOf: "" }),
    ];
    const loaded = await loadMergedForeignCarriers(NOW);
    expect(loaded.appliedIds).toEqual([]);
    const reasons = loaded.rejected[0]?.reasons ?? [];
    expect(reasons).toContain("evidence_url_not_https");
    expect(reasons).toContain("invalid_as_of");
    expect(reasons).toContain("invalid_coordinates");
    expect(loaded.carriers.find((c) => c.id === "gb-r08")!.lat).toBe(50.8);
  });
});

describe("D1 오버라이드 쓰기", () => {
  it("검증된 초안을 upsert하고 ship_id를 충돌 키로 쓴다", async () => {
    const result = await applyNavalPositionDrafts([validDraft()]);
    expect(result.dbUnavailable).toBe(false);
    expect(result.applied).toEqual(["gb-r08"]);
    expect(result.storageErrors).toBe(0);
    expect(state.upserts).toHaveLength(1);
    expect(state.upserts[0]!.values).toMatchObject({
      shipId: "gb-r08",
      status: "deployed",
      lat: 49.9,
      lng: -2.2,
      asOf: "2026-12-23",
      evidenceUrl: VALID_INPUT.evidenceUrl,
      sourceTier: "tier1_official",
    });
  });

  it("D1에 더 새로운 asOf가 있으면 오래된 초안은 older_than_existing으로 거부한다", async () => {
    state.rows = [dbRow({ asOf: "2026-12-25" })];
    const result = await applyNavalPositionDrafts([validDraft()]);
    expect(result.applied).toEqual([]);
    expect(result.rejected[0]?.reasons).toContain("older_than_existing");
    expect(state.upserts).toHaveLength(0);
  });

  it("기존 행이 무효(날짜 파싱 불가)면 새 유효 초안으로 교체한다", async () => {
    state.rows = [dbRow({ asOf: "not-a-date" })];
    const result = await applyNavalPositionDrafts([validDraft()]);
    expect(result.applied).toEqual(["gb-r08"]);
    expect(state.upserts).toHaveLength(1);
  });

  it("D1 조회 실패면 dbUnavailable=true로 답하고 아무것도 쓰지 않는다", async () => {
    state.failSelect = true;
    const result = await applyNavalPositionDrafts([validDraft()]);
    expect(result.dbUnavailable).toBe(true);
    expect(result.applied).toEqual([]);
    expect(state.upserts).toHaveLength(0);
  });

  it("쓰기 실패는 storage_error로 남기고 계속 진행한다", async () => {
    state.failInsert = true;
    const result = await applyNavalPositionDrafts([validDraft()]);
    expect(result.storageErrors).toBe(1);
    expect(result.applied).toEqual([]);
    expect(result.rejected[0]?.reasons).toContain("storage_error");
  });

  it("upsertNavalPositionOverride는 updatedAt을 돌려준다", async () => {
    const updatedAt = await upsertNavalPositionOverride(validDraft());
    expect(Number.isNaN(Date.parse(updatedAt))).toBe(false);
    expect(state.upserts).toHaveLength(1);
  });
});
