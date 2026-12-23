import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GFW_ATTRIBUTION,
  GFW_DATASETS,
  GFW_LICENSE_NOTE,
  buildGfwEventsUrl,
  clearGfwEventsCache,
  fetchGfwDarkFleetEvents,
  formatGfwEventTime,
  gfwEventsToAisVessels,
  gfwKindLabel,
  isValidGfwCoord,
  normalizeGfwEvents,
  normalizeGfwKinds,
  parseGfwKindsParam,
  resolveGfwDateRange,
} from "@/lib/globalFishingWatch";

const NOW = Date.parse("2026-12-24T01:00:00.000Z");

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockFetch(handler: (url: string) => Response | Promise<Response>) {
  return vi.fn(async (input: RequestInfo | URL) => handler(String(input))) as unknown as typeof fetch;
}

afterEach(() => {
  clearGfwEventsCache();
  vi.restoreAllMocks();
});

describe("globalFishingWatch — 정규화", () => {
  it("encounter 응답을 표준 포맷으로 바꾼다", () => {
    const payload = {
      total: 1,
      entries: [
        {
          id: "da55e5723374f99f91887d4f51256d5a.2",
          type: "encounter",
          start: "2016-07-23T00:00:00.000Z",
          end: "2016-07-23T11:50:00.000Z",
          position: { lat: 72.0866, lon: 8.0857 },
          regions: { eez: [], highSeas: ["63203"], rfmo: ["NEAFC"], fao: ["27"], mpa: [] },
          vessel: { id: "v1", name: "FRIOFORWIN", ssvid: "210631000" },
          encounter: {
            vessel: { id: "v2", flag: "rus", name: "FORPOST", type: "Fishing", ssvid: 273355780 },
            medianDistanceKilometers: 0.065,
            medianSpeedKnots: 0.5,
            type: "carrier-fishing",
            potentialRisk: false,
          },
        },
      ],
    };
    const events = normalizeGfwEvents(payload, { kind: "encounter" });
    expect(events).not.toBeNull();
    expect(events).toHaveLength(1);
    const e = events![0];
    expect(e.kind).toBe("encounter");
    expect(e.lat).toBeCloseTo(72.0866);
    expect(e.lng).toBeCloseTo(8.0857);
    expect(e.durationHours).toBeCloseTo(11.8, 1);
    expect(e.vessel.name).toBe("FRIOFORWIN");
    expect(e.vessel.ssvid).toBe("210631000");
    expect(e.counterpart).toMatchObject({
      name: "FORPOST",
      flag: "RUS",
      ssvid: "273355780",
      vesselType: "fishing",
    });
    expect(e.encounterType).toBe("carrier-fishing");
    expect(e.distanceKm).toBe(0.065);
    expect(e.speedKnots).toBe(0.5);
    expect(e.potentialRisk).toBe(false);
    expect(e.regions?.highSeas).toEqual(["63203"]);
    expect(e.attribution).toBe(GFW_ATTRIBUTION);
    expect(e.dataset).toBe(GFW_DATASETS.encounter);
  });

  it("문자열 좌표를 읽고, loitering·gap 타입을 응답에서 알아본다", () => {
    const payload = {
      entries: [
        {
          id: "l1",
          type: "loitering",
          start: "2026-12-20T10:00:00.000Z",
          // 문서 샘플처럼 좌표가 문자열로 오는 경우
          position: { lat: "12.14587", lon: "125.2089" },
          vessel: { id: "v3", name: "Don tito", ssvid: "12345789", flag: "esp", type: "fishing" },
        },
        {
          id: "g1",
          type: "gap",
          start: "2026-12-19T00:00:00.000Z",
          end: "2026-12-19T18:00:00.000Z",
          position: { lat: 1.25, lon: 103.8 },
          vessel: { id: "v4", name: "DARK ONE", ssvid: "999000111" },
        },
      ],
    };
    const events = normalizeGfwEvents(payload, { kind: "loitering" })!;
    expect(events).toHaveLength(2);
    // start 내림차순
    expect(events[0].id).toBe("l1");
    expect(events[0].kind).toBe("loitering");
    expect(events[0].lat).toBeCloseTo(12.14587);
    expect(events[0].lng).toBeCloseTo(125.2089);
    expect(events[0].end).toBeNull();
    expect(events[0].durationHours).toBeNull();
    expect(events[0].vessel.flag).toBe("ESP");
    expect(events[1].kind).toBe("ais_disabling");
    expect(events[1].durationHours).toBe(18);
  });

  it("좌표 (0,0)·NaN·범위 밖·시작 시각 불량 항목은 버린다", () => {
    const payload = {
      entries: [
        { id: "zero", type: "gap", start: "2026-12-20T00:00:00.000Z", position: { lat: 0, lon: 0 } },
        { id: "zero-str", type: "gap", start: "2026-12-20T00:00:00.000Z", position: { lat: "0.0", lon: "0.0" } },
        { id: "nan", type: "gap", start: "2026-12-20T00:00:00.000Z", position: { lat: "NaN", lon: 120 } },
        { id: "lat-range", type: "gap", start: "2026-12-20T00:00:00.000Z", position: { lat: 125.2, lon: 12.1 } },
        { id: "lng-range", type: "gap", start: "2026-12-20T00:00:00.000Z", position: { lat: 12.1, lon: 190 } },
        { id: "no-start", type: "gap", position: { lat: 12.1, lon: 120.2 } },
        { id: "ok", type: "gap", start: "2026-12-20T00:00:00.000Z", position: { lat: 12.1, lon: 120.2 } },
        { id: "ok", type: "gap", start: "2026-12-20T00:00:00.000Z", position: { lat: 12.1, lon: 120.2 } },
      ],
    };
    const events = normalizeGfwEvents(payload, { kind: "ais_disabling" })!;
    expect(events.map((e) => e.id)).toEqual(["ok"]);
  });

  it("entries 가 없으면 null 을 돌려준다", () => {
    expect(normalizeGfwEvents({ error: "Unauthorized" }, { kind: "encounter" })).toBeNull();
    expect(normalizeGfwEvents(null, { kind: "encounter" })).toBeNull();
  });

  it("좌표 가드", () => {
    expect(isValidGfwCoord(35.1, 129.2)).toBe(true);
    expect(isValidGfwCoord(0, 0)).toBe(false);
    expect(isValidGfwCoord(Number.NaN, 120)).toBe(false);
    expect(isValidGfwCoord(91, 10)).toBe(false);
  });
});

describe("globalFishingWatch — 마커 변환", () => {
  it("GFW 이벤트를 위장선 마커(AisVessel)로 바꾸고 원천 메타를 붙인다", () => {
    const events = normalizeGfwEvents(
      {
        entries: [
          {
            id: "e1",
            type: "encounter",
            start: "2026-12-22T03:00:00.000Z",
            end: "2026-12-22T06:30:00.000Z",
            position: { lat: 26.5, lon: 56.3 },
            vessel: { id: "v1", name: "TANKER A", ssvid: "111222333", flag: "pan", type: "tanker" },
            encounter: {
              vessel: { id: "v2", name: "CARRIER B", flag: "cmr", ssvid: "444555666" },
              type: "tanker-fishing",
              medianSpeedKnots: 1.2,
              potentialRisk: true,
            },
          },
        ],
      },
      { kind: "encounter" },
    )!;
    const vessels = gfwEventsToAisVessels(events);
    expect(vessels).toHaveLength(1);
    const v = vessels[0];
    expect(v.disguised).toBe(true);
    expect(v.disguisedKind).toBe("dark-fleet");
    expect(v.mmsi).toBe("gfw:encounter:e1");
    expect(v.shipName).toBe("TANKER A");
    expect(v.lat).toBeCloseTo(26.5);
    expect(v.lng).toBeCloseTo(56.3);
    expect(v.category).toBe("other");
    expect(v.gfwEvent).toMatchObject({
      kind: "encounter",
      vesselSsvid: "111222333",
      vesselFlag: "PAN",
      counterpartName: "CARRIER B",
      counterpartFlag: "CMR",
      encounterType: "tanker-fishing",
      potentialRisk: true,
    });
    expect(v.gfwEvent?.attribution).toBe(GFW_ATTRIBUTION);
  });

  it("같은 선박의 여러 이벤트도 서로 다른 마커 키를 쓴다", () => {
    const events = normalizeGfwEvents(
      {
        entries: [
          { id: "a", type: "gap", start: "2026-12-20T00:00:00.000Z", position: { lat: 1, lon: 120 }, vessel: { ssvid: "77" } },
          { id: "b", type: "gap", start: "2026-12-21T00:00:00.000Z", position: { lat: 2, lon: 121 }, vessel: { ssvid: "77" } },
        ],
      },
      { kind: "ais_disabling" },
    )!;
    const vessels = gfwEventsToAisVessels(events);
    expect(new Set(vessels.map((v) => v.mmsi)).size).toBe(2);
  });
});

describe("globalFishingWatch — 날짜·쿼리", () => {
  it("기본 범위는 최근 14일(오늘 포함)이고 end-date 는 내일(제외 구간)", () => {
    const range = resolveGfwDateRange(NOW);
    expect(range).toEqual({ startDate: "2026-12-11", endDate: "2026-12-25" });
  });

  it("명시 범위가 올바르면 그대로 쓰고, 뒤집히거나 형식이 틀리면 기본값으로 돌아간다", () => {
    expect(resolveGfwDateRange(NOW, "2026-12-01", "2026-12-10")).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-10",
    });
    expect(resolveGfwDateRange(NOW, "2026-12-10", "2026-12-01")).toEqual({
      startDate: "2026-12-11",
      endDate: "2026-12-25",
    });
    expect(resolveGfwDateRange(NOW, "12/01/2026", "x")).toEqual({
      startDate: "2026-12-11",
      endDate: "2026-12-25",
    });
  });

  it("AIS 꺼짐 쿼리에는 의도적 차단 갭 필터를 붙이고, 다른 종류에는 붙이지 않는다", () => {
    const gap = new URL(
      buildGfwEventsUrl("ais_disabling", { startDate: "2026-12-11", endDate: "2026-12-25", limit: 50 }),
    );
    expect(gap.origin + gap.pathname).toBe("https://gateway.api.globalfishingwatch.org/v3/events");
    expect(gap.searchParams.get("datasets[0]")).toBe("public-global-gaps-events:latest");
    expect(gap.searchParams.get("gap-intentional-disabling")).toBe("true");
    expect(gap.searchParams.get("start-date")).toBe("2026-12-11");
    expect(gap.searchParams.get("end-date")).toBe("2026-12-25");
    expect(gap.searchParams.get("limit")).toBe("50");

    const enc = new URL(
      buildGfwEventsUrl("encounter", { startDate: "2026-12-11", endDate: "2026-12-25", limit: 50 }),
    );
    expect(enc.searchParams.get("datasets[0]")).toBe("public-global-encounters-events:latest");
    expect(enc.searchParams.get("gap-intentional-disabling")).toBeNull();
  });

  it("kinds 파싱과 정규화", () => {
    expect(parseGfwKindsParam("gap,encounter")).toEqual(["ais_disabling", "encounter"]);
    expect(parseGfwKindsParam("loitering")).toEqual(["loitering"]);
    expect(parseGfwKindsParam("unknown")).toBeNull();
    expect(parseGfwKindsParam(null)).toBeNull();
    expect(normalizeGfwKinds(undefined)).toEqual(["ais_disabling", "encounter", "loitering"]);
    expect(normalizeGfwKinds(["loitering", "loitering"])).toEqual(["loitering"]);
  });
});

describe("globalFishingWatch — 가져오기", () => {
  it("토큰이 없으면 fetch 를 부르지 않고 token_missing 을 돌려준다", async () => {
    const fetchImpl = mockFetch(() => jsonResponse({}));
    const result = await fetchGfwDarkFleetEvents({ token: "   ", now: () => NOW, fetchImpl });
    expect(result.available).toBe(false);
    expect(result.reason).toBe("token_missing");
    expect(result.events).toEqual([]);
    expect(result.count).toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.attribution).toBe(GFW_ATTRIBUTION);
    expect(result.licenseNote).toBe(GFW_LICENSE_NOTE);
  });

  it("Bearer 헤더로만 토큰을 보내고, 응답 본문에는 토큰을 싣지 않는다", async () => {
    const token = "gfw-secret-token-value";
    const seen: Array<{ url: string; auth: string | null }> = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      seen.push({ url: String(input), auth: headers.get("Authorization") });
      const url = new URL(String(input));
      const dataset = url.searchParams.get("datasets[0]");
      if (dataset === GFW_DATASETS.ais_disabling) {
        return jsonResponse({
          entries: [
            {
              id: "g1",
              type: "gap",
              start: "2026-12-22T00:00:00.000Z",
              position: { lat: 10, lon: 115 },
              vessel: { id: "v1", name: "GAP SHIP", ssvid: "123" },
            },
          ],
        });
      }
      if (dataset === GFW_DATASETS.encounter) {
        return jsonResponse({
          entries: [
            {
              id: "e1",
              type: "encounter",
              start: "2026-12-23T00:00:00.000Z",
              position: { lat: 11, lon: 116 },
              vessel: { id: "v2", name: "ENC SHIP", ssvid: "456" },
            },
          ],
        });
      }
      return jsonResponse({ entries: [] });
    }) as unknown as typeof fetch;

    const result = await fetchGfwDarkFleetEvents({ token, now: () => NOW, fetchImpl });
    expect(result.available).toBe(true);
    if (!result.available) return;
    expect(result.count).toBe(2);
    expect(result.countsByKind.ais_disabling).toBe(1);
    expect(result.countsByKind.encounter).toBe(1);
    expect(result.failedKinds).toEqual([]);
    expect(result.events[0].id).toBe("e1"); // start 내림차순
    expect(seen).toHaveLength(3);
    for (const s of seen) expect(s.auth).toBe(`Bearer ${token}`);
    expect(JSON.stringify(result)).not.toContain(token);
    expect(result.cached).toBe(false);
  });

  it("성공 결과는 TTL 캐시하고, 만료되면 다시 받는다", async () => {
    let calls = 0;
    const fetchImpl = mockFetch(() => {
      calls += 1;
      return jsonResponse({ entries: [] });
    });
    let nowMs = NOW;
    const first = await fetchGfwDarkFleetEvents({
      token: "t",
      now: () => nowMs,
      fetchImpl,
      kinds: ["encounter"],
      cacheTtlMs: 60_000,
    });
    expect(first.available).toBe(true);
    expect(first.cached).toBe(false);
    const afterFirst = calls;

    nowMs += 30_000;
    const second = await fetchGfwDarkFleetEvents({
      token: "t",
      now: () => nowMs,
      fetchImpl,
      kinds: ["encounter"],
      cacheTtlMs: 60_000,
    });
    expect(second.available).toBe(true);
    expect(second.cached).toBe(true);
    expect(calls).toBe(afterFirst);

    nowMs += 31_000;
    const third = await fetchGfwDarkFleetEvents({
      token: "t",
      now: () => nowMs,
      fetchImpl,
      kinds: ["encounter"],
      cacheTtlMs: 60_000,
    });
    expect(third.available).toBe(true);
    expect(third.cached).toBe(false);
    expect(calls).toBeGreaterThan(afterFirst);
  });

  it("업스트림 HTTP 오류는 가짜 데이터 없이 upstream_error 를 돌려준다", async () => {
    const fetchImpl = mockFetch(() => jsonResponse({ error: "Unauthorized", statusCode: 401 }, 401));
    const result = await fetchGfwDarkFleetEvents({
      token: "bad",
      now: () => NOW,
      fetchImpl,
      kinds: ["encounter"],
    });
    expect(result.available).toBe(false);
    expect(result.reason).toBe("upstream_error");
    expect(result.events).toEqual([]);
  });

  it("응답 구조가 어긋나면 invalid_response", async () => {
    const fetchImpl = mockFetch(() => jsonResponse({ unexpected: true }));
    const result = await fetchGfwDarkFleetEvents({
      token: "t",
      now: () => NOW,
      fetchImpl,
      kinds: ["encounter"],
    });
    expect(result.available).toBe(false);
    expect(result.reason).toBe("invalid_response");
  });

  it("타임아웃이면 timeout", async () => {
    const fetchImpl = vi.fn(
      () => new Promise<Response>(() => {}),
    ) as unknown as typeof fetch;
    const result = await fetchGfwDarkFleetEvents({
      token: "t",
      now: () => NOW,
      fetchImpl,
      kinds: ["encounter"],
      timeoutMs: 20,
    });
    expect(result.available).toBe(false);
    expect(result.reason).toBe("timeout");
    expect(result.events).toEqual([]);
  });

  it("일부 종류만 실패하면 성공분을 살리고 failedKinds 로 밝힌다", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const dataset = new URL(String(input)).searchParams.get("datasets[0]");
      if (dataset === GFW_DATASETS.encounter) {
        return jsonResponse({
          entries: [
            {
              id: "e1",
              type: "encounter",
              start: "2026-12-23T00:00:00.000Z",
              position: { lat: 11, lon: 116 },
              vessel: { id: "v2", name: "ENC SHIP", ssvid: "456" },
            },
          ],
        });
      }
      return jsonResponse({ error: "boom" }, 500);
    }) as unknown as typeof fetch;
    const result = await fetchGfwDarkFleetEvents({
      token: "t",
      now: () => NOW,
      fetchImpl,
      kinds: ["ais_disabling", "encounter"],
    });
    expect(result.available).toBe(true);
    if (!result.available) return;
    expect(result.count).toBe(1);
    expect(result.failedKinds).toEqual(["ais_disabling"]);
  });
});

describe("globalFishingWatch — 라벨", () => {
  it("종류별 한·영 라벨과 시각 표기", () => {
    expect(gfwKindLabel("ais_disabling")).toContain("AIS 꺼짐");
    expect(gfwKindLabel("encounter", "en")).toContain("encounter");
    expect(gfwKindLabel("loitering")).toContain("표류");
    expect(formatGfwEventTime("2026-12-22T03:05:00.000Z")).toBe("12-22 03:05 UTC");
    expect(formatGfwEventTime("not-a-date")).toBe("");
  });
});
