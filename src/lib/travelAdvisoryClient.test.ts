import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  TRAVEL_ADVISORY_CLIENT_TTL_MS,
  __resetTravelAdvisoryClientForTests,
  getTravelAdvisoryState,
  refreshTravelAdvisories,
  selectTravelAdvisory,
  subscribeTravelAdvisories,
} from "./travelAdvisoryClient";
import type { TravelAdvisoryItem, TravelAdvisoryPayload } from "./travelAdvisorySignal";

/**
 * 여행경보 클라이언트 저장소 — 10분 기억·동시 요청 합치기·실패는 지어내지 않는다.
 */

const NOW = Date.parse("2026-12-26T12:00:00Z");

function item(): TravelAdvisoryItem {
  return {
    id: "us-state:uae",
    source: "us-state",
    agencyKo: "미국 국무부",
    agencyEn: "U.S. Department of State",
    country: "United Arab Emirates",
    title: "United Arab Emirates - Level 3: Reconsider Travel",
    summary: "Reconsider travel.",
    url: null,
    publishedAt: "2026-12-21T00:00:00.000Z",
    publishedAtMs: Date.parse("2026-12-21T00:00:00.000Z"),
    publishedPrecision: "date",
    level: 3,
    levelLabelKo: "Level 3 · 여행 재고",
    levelLabelEn: "Level 3 · Reconsider travel",
    severity: "level_3_elevated",
    escalated: true,
    urgent: false,
    matchedTerms: ["Level 3: Reconsider Travel"],
  };
}

function payload(): TravelAdvisoryPayload {
  return {
    ok: true,
    status: "live",
    generatedAt: new Date(NOW).toISOString(),
    items: [item()],
    counts: {
      parsed: 1,
      escalated: 1,
      bySeverity: { evacuation_or_departure: 0, level_4_do_not_travel: 0, level_3_elevated: 1, advisory: 0, downgrade: 0 },
    },
    sources: [],
    unavailableSources: [],
    maxItems: 80,
    note: { ko: "x", en: "x" },
  };
}

beforeEach(() => {
  __resetTravelAdvisoryClientForTests();
});

describe("travelAdvisoryClient", () => {
  it("한 번 받으면 10분 동안 다시 부르지 않는다", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(payload()), { status: 200 }));
    await refreshTravelAdvisories({ fetchImpl: fetchImpl as unknown as typeof fetch, now: NOW });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(getTravelAdvisoryState().payload?.items).toHaveLength(1);

    await refreshTravelAdvisories({ fetchImpl: fetchImpl as unknown as typeof fetch, now: NOW + 60_000 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    await refreshTravelAdvisories({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: NOW + TRAVEL_ADVISORY_CLIENT_TTL_MS + 1,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("응답이 실패하면 지난 사본을 지우지 않고 지어내지 않는다", async () => {
    const okFetch = vi.fn(async () => new Response(JSON.stringify(payload()), { status: 200 }));
    await refreshTravelAdvisories({ fetchImpl: okFetch as unknown as typeof fetch, now: NOW });
    const badFetch = vi.fn(async () => new Response("no", { status: 503 }));
    await refreshTravelAdvisories({ fetchImpl: badFetch as unknown as typeof fetch, now: NOW + 11 * 60_000 });
    expect(getTravelAdvisoryState().payload?.items).toHaveLength(1);

    __resetTravelAdvisoryClientForTests();
    const broken = vi.fn(async () => new Response(JSON.stringify({ ok: false, status: "unavailable", items: [] }), { status: 503 }));
    await refreshTravelAdvisories({ fetchImpl: broken as unknown as typeof fetch, now: NOW });
    expect(getTravelAdvisoryState().payload).toBeNull();
    expect(getTravelAdvisoryState().loading).toBe(false);
  });

  it("네트워크 예외에도 loading 을 내리고 예외를 삼킨다", async () => {
    const boom = vi.fn(async () => {
      throw new Error("offline");
    });
    await refreshTravelAdvisories({ fetchImpl: boom as unknown as typeof fetch, now: NOW });
    expect(getTravelAdvisoryState().loading).toBe(false);
    expect(getTravelAdvisoryState().payload).toBeNull();
  });

  it("구독자에게 바뀜을 알리고 A4 문서 선택 상태를 들고 있다", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeTravelAdvisories(listener);
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(payload()), { status: 200 }));
    await refreshTravelAdvisories({ fetchImpl: fetchImpl as unknown as typeof fetch, now: NOW });
    expect(listener).toHaveBeenCalled();

    selectTravelAdvisory(item());
    expect(getTravelAdvisoryState().selected?.id).toBe("us-state:uae");
    selectTravelAdvisory(null);
    expect(getTravelAdvisoryState().selected).toBeNull();
    unsubscribe();
  });
});
