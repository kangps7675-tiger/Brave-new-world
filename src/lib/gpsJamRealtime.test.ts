import { describe, expect, it, vi } from "vitest";
import { cellToChildren, cellToLatLng, gridDisk, latLngToCell } from "h3-js";
import type { GpsJamCell, GpsJamCsvRow } from "@/lib/gpsJam";
import {
  ADSB_LOL_MIL_URL,
  ADSB_LOL_REALTIME_SPACING_MS,
  MIN_REALTIME_AIRCRAFT,
  NACP_DEGRADED_MAX,
  NIC_DEGRADED_MAX,
  aggregateRealtimeCells,
  buildBaselineZones,
  collectRealtimeAircraft,
  collectSurgeZones,
  isLowNavAccuracy,
  isOnboardAdsbType,
  parseAdsbLolAircraft,
  realtimeAircraftUrls,
  realtimeShare,
  realtimeSpacingMs,
  selectWatchZones,
  zoneCoordLabel,
  type RealtimeAircraft,
  type WatchZone,
} from "@/lib/gpsJamRealtime";

function center(hex: string): { lat: number; lng: number } {
  const [lat, lng] = cellToLatLng(hex);
  return { lat, lng };
}

/** 한 셀 안에 들어가는 항공기 표본 — bad 대만 외에는 nic/nacp 정상 */
function aircraftIn(
  hex: string,
  count: number,
  bad: number,
  prefix = "ac",
): RealtimeAircraft[] {
  const c = center(hex);
  const out: RealtimeAircraft[] = [];
  for (let i = 0; i < count; i += 1) {
    const isBad = i < bad;
    out.push({
      hex: `${prefix}${i}`,
      lat: c.lat + (i % 5) * 0.01,
      lng: c.lng + Math.floor(i / 5) * 0.01,
      nic: isBad ? 0 : 10,
      nacp: isBad ? 0 : 10,
      type: "adsb_icao",
      seenPos: 1,
      altFt: 30000,
    });
  }
  return out;
}

function csvRow(hex: string, good: number, bad: number): GpsJamCsvRow {
  return { hex, good, bad, total: good + bad };
}

describe("NIC·NACp 저하 판정", () => {
  it("임계값: nic <= 4 또는 nac_p <= 5", () => {
    expect(NIC_DEGRADED_MAX).toBe(4);
    expect(NACP_DEGRADED_MAX).toBe(5);
    expect(isLowNavAccuracy({ nic: 4, nacp: 9 })).toBe(true);
    expect(isLowNavAccuracy({ nic: 5, nacp: 9 })).toBe(false);
    expect(isLowNavAccuracy({ nic: 8, nacp: 5 })).toBe(true);
    expect(isLowNavAccuracy({ nic: 8, nacp: 6 })).toBe(false);
    expect(isLowNavAccuracy({ nic: 5, nacp: 6 })).toBe(false);
    // 한쪽 값만 와도 그 값으로 판정한다
    expect(isLowNavAccuracy({ nic: null, nacp: 0 })).toBe(true);
    expect(isLowNavAccuracy({ nic: 0, nacp: null })).toBe(true);
    expect(isLowNavAccuracy({ nic: null, nacp: null })).toBe(false);
  });

  it("기체가 직접 보낸 ADS-B/ADS-R 위치만 쓴다 (mlat·tisb·mode_s 제외)", () => {
    expect(isOnboardAdsbType("adsb_icao")).toBe(true);
    expect(isOnboardAdsbType("adsb_icao_nt")).toBe(true);
    expect(isOnboardAdsbType("adsr_icao")).toBe(true);
    expect(isOnboardAdsbType("mlat")).toBe(false);
    expect(isOnboardAdsbType("tisb_icao")).toBe(false);
    expect(isOnboardAdsbType("mode_s")).toBe(false);
    expect(isOnboardAdsbType(undefined)).toBe(false);
  });
});

describe("parseAdsbLolAircraft", () => {
  const good = {
    hex: "abc123",
    type: "adsb_icao",
    lat: 25.1,
    lon: 55.2,
    nic: 0,
    nac_p: 0,
    seen_pos: 1.5,
    alt_baro: 35000,
  };

  it("품질값이 있는 비행 중 ADS-B 기체만 남긴다", () => {
    const list = parseAdsbLolAircraft({
      ac: [
        good,
        // mlat — 수신기가 계산한 위치라 nic 0이 정상적으로 붙는다
        { ...good, hex: "m1", type: "mlat" },
        // 지상 차량·활주로 기체
        { ...good, hex: "g1", alt_baro: "ground" },
        { ...good, hex: "g2", alt_baro: 100 },
        // 품질값 없음
        { ...good, hex: "q1", nic: undefined, nac_p: undefined },
        // 오래된 위치
        { ...good, hex: "s1", seen_pos: 999 },
        // 좌표 없음
        { ...good, hex: "n1", lat: undefined },
      ],
    });
    expect(list.map((a) => a.hex)).toEqual(["abc123"]);
    expect(list[0]).toMatchObject({ nic: 0, nacp: 0, altFt: 35000, type: "adsb_icao" });
  });

  it("alt_geom만 있어도 고도를 쓴다", () => {
    const list = parseAdsbLolAircraft({
      ac: [{ ...good, hex: "geom1", alt_baro: undefined, alt_geom: 32000 }],
    });
    expect(list).toHaveLength(1);
    expect(list[0]!.altFt).toBe(32000);
  });

  it("응답 모양이 아니면 빈 목록", () => {
    expect(parseAdsbLolAircraft(null)).toEqual([]);
    expect(parseAdsbLolAircraft({ ac: "nope" })).toEqual([]);
    expect(parseAdsbLolAircraft({ ac: [] })).toEqual([]);
  });
});

describe("realtimeShare — 이상 1대를 빼고 센다", () => {
  it("1대만 이상이면 0, 나머지는 (bad-1)/total", () => {
    expect(realtimeShare(0, 10)).toBe(0);
    expect(realtimeShare(1, 10)).toBe(0);
    expect(realtimeShare(3, 10)).toBeCloseTo(0.2, 6);
    expect(realtimeShare(0, 0)).toBe(0);
  });
});

describe("aggregateRealtimeCells", () => {
  const zone = latLngToCell(25.4, 55.4, 2);

  it("최소 표본 미만 셀은 비율을 만들지 않는다", () => {
    const cells = aggregateRealtimeCells(aircraftIn(zone, MIN_REALTIME_AIRCRAFT - 1, 4));
    expect(cells).toEqual([]);
  });

  it("표본 5대·이상 2대 → 비율 20% high 셀", () => {
    const cells = aggregateRealtimeCells(aircraftIn(zone, 5, 2));
    expect(cells).toHaveLength(1);
    expect(cells[0]).toMatchObject({ hex: zone, total: 5, bad: 2, level: "high", ratio: 0.2 });
    const c = center(zone);
    expect(cells[0]!.lat).toBeCloseTo(c.lat, 1);
    expect(cells[0]!.lng).toBeCloseTo(c.lng, 1);
  });

  it("이상 1대만 있는 셀은 감산 보정으로 0이 되어 빠진다", () => {
    expect(aggregateRealtimeCells(aircraftIn(zone, 5, 1))).toEqual([]);
    expect(aggregateRealtimeCells(aircraftIn(zone, 10, 1))).toEqual([]);
    // 10대 중 2대면 (2-1)/10 = 10% medium — 남는다
    const tenWithTwo = aggregateRealtimeCells(aircraftIn(zone, 10, 2));
    expect(tenWithTwo).toHaveLength(1);
    expect(tenWithTwo[0]).toMatchObject({ ratio: 0.1, level: "medium" });
  });

  it("어제 기준선이 있으면 권역 비율과 델타(%p)를 붙인다", () => {
    const children = cellToChildren(zone, 4);
    const baseline = buildBaselineZones([
      csvRow(children[0]!, 100, 1),
      csvRow(children[1]!, 50, 5),
    ]);
    const base = baseline.get(zone);
    expect(base).toBeTruthy();
    expect(base!.good).toBe(150);
    expect(base!.bad).toBe(6);
    // (6-1)/156
    expect(base!.ratio).toBeCloseTo(5 / 156, 4);

    const cells = aggregateRealtimeCells(aircraftIn(zone, 6, 4), baseline);
    expect(cells).toHaveLength(1);
    expect(cells[0]!.ratio).toBeCloseTo(0.5, 4);
    expect(cells[0]!.baselineRatio).toBeCloseTo(5 / 156, 4);
    expect(cells[0]!.deltaPp).toBeCloseTo(Math.round((0.5 - 5 / 156) * 1000) / 10, 1);
  });

  it("어제 기준선이 없는 권역은 델타를 만들지 않는다", () => {
    const cells = aggregateRealtimeCells(aircraftIn(zone, 6, 4), new Map());
    expect(cells[0]!.baselineRatio).toBeNull();
    expect(cells[0]!.deltaPp).toBeNull();
  });
});

describe("collectSurgeZones", () => {
  const zoneA = latLngToCell(25.4, 55.4, 2);
  const neighborHex = gridDisk(zoneA, 1).find((h) => h !== zoneA)!;
  const zoneB = neighborHex;
  const zoneFar = latLngToCell(4.7, -74.1, 2);

  function baselineFor(zones: string[], badPerChild: number, goodPerChild = 100) {
    const rows: GpsJamCsvRow[] = [];
    for (const z of zones) {
      const child = cellToChildren(z, 4)[0]!;
      rows.push(csvRow(child, goodPerChild, badPerChild));
    }
    return buildBaselineZones(rows);
  }

  it("어제 대비 +20%p 이상 오른 이웃 셀을 한 권역으로 묶는다", () => {
    const baseline = baselineFor([zoneA, zoneB], 1); // 각 권역 (1-1)/101 = 0
    const aircraft = [
      ...aircraftIn(zoneA, 6, 4, "a"), // (4-1)/6 = 50%
      ...aircraftIn(zoneB, 6, 4, "b"), // 50%
      ...aircraftIn(zoneFar, 6, 4, "f"), // 기준선에 없는 권역 — 델타 없음
    ];
    const cells = aggregateRealtimeCells(aircraft, baseline);
    const farCell = cells.find((c) => c.hex === zoneFar);
    expect(farCell?.deltaPp).toBeNull();
    const zones = collectSurgeZones(cells, baseline);
    expect(zones).toHaveLength(1);
    expect(zones[0]).toMatchObject({ name: null, nameEn: null, cells: 2, total: 12, bad: 8 });
    expect(zones[0]!.ratio).toBeCloseTo(7 / 12, 4);
    // 기준선은 두 셀의 이상 2대를 합쳐 (2-1)/(100+1+100+1)
    const baseRatio = realtimeShare(2, 202);
    expect(zones[0]!.baselineRatio).toBeCloseTo(baseRatio, 4);
    expect(zones[0]!.deltaPp).toBeCloseTo(Math.round((7 / 12 - baseRatio) * 1000) / 10, 1);
  });

  it("경계값: 딱 +20.0%p 면 급증, 19.9%p 면 빠진다", () => {
    const baseline = baselineFor([zoneA], 1); // 0%
    // 5대 중 2대 이상 → (2-1)/5 = 20%
    const atThreshold = aggregateRealtimeCells(aircraftIn(zoneA, 5, 2), baseline);
    expect(collectSurgeZones(atThreshold, baseline)).toHaveLength(1);
    // 기준선 1%대 권역에서 20%가 되면 델타가 20%p 아래로 내려간다
    const withBase = baselineFor([zoneA], 3, 197); // 2/200 = 1%
    const cells = aggregateRealtimeCells(aircraftIn(zoneA, 5, 2), withBase);
    expect(cells[0]!.deltaPp!).toBeLessThan(20);
    expect(collectSurgeZones(cells, withBase)).toEqual([]);
  });

  it("서로 떨어진 급증 셀은 따로 세고, 델타가 큰 순으로 자른다", () => {
    const farB = latLngToCell(56, 37.2, 2);
    const baseline = baselineFor([zoneA, farB], 1);
    const aircraft = [
      ...aircraftIn(zoneA, 6, 4, "a"), // 50%
      ...aircraftIn(farB, 10, 3, "b"), // 20% (2/10)
    ];
    const cells = aggregateRealtimeCells(aircraft, baseline);
    const zones = collectSurgeZones(cells, baseline);
    expect(zones.map((z) => z.cells)).toEqual([1, 1]);
    expect(zones[0]!.deltaPp).toBeGreaterThan(zones[1]!.deltaPp);
    expect(collectSurgeZones(cells, baseline, { maxZones: 1 })).toHaveLength(1);
  });

  it("기준선이 없으면 급증 목록은 비어 있다 — 델타를 지어내지 않는다", () => {
    const cells = aggregateRealtimeCells(aircraftIn(zoneA, 6, 6), new Map());
    expect(collectSurgeZones(cells, new Map())).toEqual([]);
  });
});

describe("selectWatchZones", () => {
  it("어제 핫스팟 점수(비율×표본) 순으로, 450km 안 중복은 건너뛴다", () => {
    const cell = (lat: number, lng: number, ratio: number, total: number): GpsJamCell => ({
      hex: latLngToCell(lat, lng, 4),
      ratio,
      level: ratio > 0.1 ? "high" : "medium",
      total,
    });
    const cells = [
      cell(25.4, 55.4, 0.3, 100), // 점수 30 — 먼저 고르면 아래와 가까워 뺀다
      cell(25.6, 55.7, 0.5, 100), // 점수 50 — 가장 높다
      cell(40.0, 32.5, 0.2, 100), // 점수 20 — 1000km 밖
      cell(56.0, 37.2, 0.1, 20), // 점수 2
      cell(31.4, 74.2, 0.23, 25), // 점수 5.75
    ];
    const picked = selectWatchZones(cells, 3);
    expect(picked).toHaveLength(3);
    // 25.6/55.7 과 25.4/55.4 는 약 30km 거리라 하나만 남는다
    const near = picked.filter((p) => p.lat < 30).length;
    expect(near).toBeLessThanOrEqual(1);
    expect(picked.some((p) => Math.abs(p.lat - 40) < 0.5)).toBe(true);
    // 40(20점) 다음은 31.4(5.75점) — 56(2점)은 max 3 밖으로 밀린다
    expect(picked.some((p) => Math.abs(p.lat - 31.4) < 0.5)).toBe(true);
    expect(picked.some((p) => Math.abs(p.lat - 56) < 0.5)).toBe(false);
  });
});

describe("collectRealtimeAircraft", () => {
  const zones: WatchZone[] = [
    { hex: "a", lat: 25.4, lng: 55.4 },
    { hex: "b", lat: 40.0, lng: 32.5 },
  ];
  const payload = (hex: string, extra: Record<string, unknown> = {}) =>
    new Response(
      JSON.stringify({
        ac: [
          {
            hex,
            type: "adsb_icao",
            lat: 25.5,
            lon: 55.5,
            nic: 0,
            nac_p: 0,
            seen_pos: 2,
            alt_baro: 30000,
            ...extra,
          },
        ],
      }),
      { status: 200 },
    );

  it("전 세계 군용 + 감시 권역별 250NM 원을 순서대로, 간격을 두고 부른다", async () => {
    const urls = realtimeAircraftUrls(zones);
    expect(urls[0]).toBe(ADSB_LOL_MIL_URL);
    expect(urls[1]).toBe("https://api.adsb.lol/v2/point/25.4/55.4/250");
    expect(urls[2]).toBe("https://api.adsb.lol/v2/point/40/32.5/250");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(payload("aaa111"))
      .mockResolvedValueOnce(payload("bbb222"))
      .mockResolvedValueOnce(payload("ccc333"));
    const sleep = vi.fn().mockResolvedValue(undefined);
    const result = await collectRealtimeAircraft({
      watchZones: zones,
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleep,
      spacingMs: ADSB_LOL_REALTIME_SPACING_MS,
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([
      ADSB_LOL_REALTIME_SPACING_MS,
      ADSB_LOL_REALTIME_SPACING_MS,
    ]);
    expect(result.aircraft.map((a) => a.hex).sort()).toEqual(["aaa111", "bbb222", "ccc333"]);
    expect(result).toMatchObject({ requested: 3, failed: 0, rateLimited: false });
  });

  it("같은 기체가 두 응답에 있으면 더 최신 위치(seen_pos)를 남긴다", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(payload("same", { lat: 25.5, seen_pos: 9 }))
      .mockResolvedValueOnce(payload("same", { lat: 25.9, seen_pos: 1 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ac: [] })));
    const result = await collectRealtimeAircraft({
      watchZones: zones,
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleep: vi.fn().mockResolvedValue(undefined),
      spacingMs: 0,
    });
    expect(result.aircraft).toHaveLength(1);
    expect(result.aircraft[0]!.lat).toBe(25.9);
  });

  it("429가 오면 남은 요청을 멈추고 그때까지 받은 표본만 돌려준다", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(payload("aaa111"))
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }));
    const result = await collectRealtimeAircraft({
      watchZones: zones,
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleep: vi.fn().mockResolvedValue(undefined),
      spacingMs: 0,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.aircraft.map((a) => a.hex)).toEqual(["aaa111"]);
    expect(result).toMatchObject({ requested: 2, failed: 1, rateLimited: true });
  });

  it("모든 요청이 실패하면 빈 표본 — 가짜 항공기를 만들지 않는다", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("offline"));
    const result = await collectRealtimeAircraft({
      watchZones: zones,
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleep: vi.fn().mockResolvedValue(undefined),
      spacingMs: 0,
    });
    expect(result.aircraft).toEqual([]);
    expect(result.requested).toBe(3);
    expect(result.failed).toBe(3);
    expect(result.rateLimited).toBe(false);
  });
});

describe("realtimeSpacingMs", () => {
  it("빈 값은 기본값, 0~5000 범위로 자른다", () => {
    expect(realtimeSpacingMs(undefined)).toBe(ADSB_LOL_REALTIME_SPACING_MS);
    expect(realtimeSpacingMs("")).toBe(ADSB_LOL_REALTIME_SPACING_MS);
    expect(realtimeSpacingMs("  ")).toBe(ADSB_LOL_REALTIME_SPACING_MS);
    expect(realtimeSpacingMs("abc")).toBe(ADSB_LOL_REALTIME_SPACING_MS);
    expect(realtimeSpacingMs("0")).toBe(0);
    expect(realtimeSpacingMs("1200")).toBe(1200);
    expect(realtimeSpacingMs("9999")).toBe(5000);
  });
});

describe("zoneCoordLabel", () => {
  it("남북·동서를 붙여 적는다", () => {
    expect(zoneCoordLabel(25.42, 55.4)).toBe("25.4°N · 55.4°E");
    expect(zoneCoordLabel(-33.9, -70.6)).toBe("33.9°S · 70.6°W");
  });
});
