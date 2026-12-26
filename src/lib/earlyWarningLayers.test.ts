import { describe, expect, it } from "vitest";
import {
  EARLY_LAYER_ENDPOINTS,
  EARLY_LAYER_TTL_MS,
  bgpFindingLine,
  buildAisGoingDarkSection,
  buildAirspaceEmptyingSection,
  buildBgpAnomalySection,
  buildEarlyLayerSections,
  buildRacetrackSection,
  earlyLayerCoords,
  earlyLayerCoordText,
  earlyLayerUtcStamp,
} from "./earlyWarningLayers";

/**
 * 「조기경보 레이어」 어댑터 — 2차 배선 ②·③ 4개 라우트 응답 매핑.
 *  - 상태(이상·주시·정상·이력 부족·응답 없음)를 지어내지 않고 그대로 옮긴다.
 *  - 좌표가 있는 항목(AIS·공역·레이스트랙)만 flyTo 대상이 되고 BGP 는 좌표가 없다.
 *  - 영문 모드에는 API 의 한국어 note·limitations 가 새지 않는다.
 */

const GEN = "2026-12-26T14:20:00.000Z";

const BGP_ANOMALY = {
  ok: true,
  status: "anomaly",
  generatedAt: GEN,
  source: "ripestat:routing-history",
  watchlist: ["AS3356", "AS1299", "AS2914"],
  baselineHours: 24,
  stats: { status: "anomaly", total: 3, anomaly: 1, watch: 1, normal: 0, insufficientHistory: 1, failed: 0 },
  count: 2,
  signals: [
    {
      resource: "AS3356",
      status: "anomaly",
      findings: [
        { code: "prefix_drop_v4", severity: "anomaly", pct: -12.5, delta: -8 },
        { code: "visibility_drop_v4", severity: "watch", pct: -4.2, delta: 6 },
      ],
    },
    {
      resource: "AS1299",
      status: "watch",
      findings: [{ code: "prefix_surge_v6", severity: "watch", pct: 6, delta: 5 }],
    },
  ],
  note: "감시 AS 3곳 중 2곳에서 기준선(24시간 전) 대비 프리픽스·가시성 변동이 기준을 넘었습니다. 원인은 미확인입니다.",
  limitations: ["RIPEstat routing-history의 스냅숏 경계는 8시간이다."],
};

const BGP_NORMAL = {
  ok: true,
  status: "normal",
  generatedAt: GEN,
  watchlist: ["AS3356", "AS1299"],
  baselineHours: 24,
  stats: { status: "normal", total: 2, anomaly: 0, watch: 0, normal: 2, insufficientHistory: 0, failed: 0 },
  count: 0,
  signals: [],
  note: "감시 AS 2곳을 기준선(24시간 전)과 비교했고 기준을 넘은 변동은 없습니다.",
  limitations: [],
};

const BGP_INSUFFICIENT = {
  ok: true,
  status: "insufficient_history",
  generatedAt: GEN,
  watchlist: ["AS3356"],
  baselineHours: 24,
  stats: { status: "insufficient_history", total: 1, anomaly: 0, watch: 0, normal: 0, insufficientHistory: 1, failed: 0 },
  count: 0,
  signals: [],
  note: "감시 AS 1곳 중 기준선·현재 스냅숏을 갖춘 곳이 없어 판정하지 않았습니다(기준선 24시간 전).",
  limitations: [],
};

const AIS_OK = {
  ok: true,
  status: "ok",
  reason: null,
  generatedAt: GEN,
  source: "d1:ais_position_history",
  bucketMinutes: 30,
  dtMinutes: 30,
  lagMinutes: 8.5,
  receiver: { healthy: true, reason: null, previousTotal: 2500, currentTotal: 2450 },
  grid: { cellDeg: 10, cellsEvaluated: 40 },
  thresholds: { minVessels: 8, watchDarkRatio: 0.25, anomalyDarkRatio: 0.5, minDarkCount: 5, receiverCollapseRatio: 0.25, maxAgeMinutes: 180 },
  stats: { anomalyCells: 1, watchCells: 0, normalCells: 30, coverageGapCells: 9, darkVessels: 12 },
  count: 1,
  signals: [
    {
      status: "anomaly",
      reason: null,
      dtMinutes: 30,
      previousCount: 20,
      currentCount: 8,
      darkCount: 12,
      movedOutCount: 0,
      newCount: 0,
      darkRatio: 0.6,
      breakdown: { military: 1, tanker: 6, cargo: 3, passenger: 0, fishing: 2, other: 0 },
      darkMmsiList: [
        { mmsi: "123456789", lat: 24.4, lng: 122.3, shipType: 80, vesselClass: "tanker", category: "commercial", shipName: "Front Altair", lastSeenAt: null },
        { mmsi: "987654321", lat: 24.6, lng: 122.7, shipType: 70, vesselClass: "cargo", category: "commercial", shipName: null, lastSeenAt: null },
      ],
      darkMmsiListTruncated: false,
      cluster: { lat: 24.5, lng: 122.5, radiusKm: 42.3, count: 12 },
      thresholds: { minVessels: 8, watchDarkRatio: 0.25, anomalyDarkRatio: 0.5, minDarkCount: 5, receiverCollapseRatio: 0.25 },
      invalidRows: 0,
      cellId: "2:12",
      cellLat: 25,
      cellLng: 125,
    },
  ],
  note: "격자 40곳 중 1곳에서 방금까지 잡히던 배가 동시에 사라졌습니다(anomaly 1 · watch 0). 원인은 미확인입니다.",
  limitations: ["AIS 이력은 10° 셀당 24척 표본이다."],
};

const AIS_STALE = {
  ok: true,
  status: "insufficient_history",
  reason: "history_stale",
  generatedAt: GEN,
  note: "가장 최근 AIS 이력 버킷이 너무 오래돼(신선도 한도 초과) 지금의 '사라짐'으로 판정하지 않았습니다.",
  limitations: ["AIS 이력은 표본이다."],
};

const AIRSPACE_ALERT = {
  ok: true,
  status: "ok",
  generatedAt: GEN,
  observedAt: GEN,
  source: "d1:adsb_aircraft",
  grid: { cellDeg: 2, cells: 120, aircraft: 6400, aircraftTruncated: false },
  baseline: { table: "airspace_cell_baseline_daily", state: "ready", cellsWithBaseline: 100, cellsWithHourlyBaseline: 50, windowDays: 28 },
  thresholds: { minSamples: 5, minBaselineCount: 8, alertDropPct: -70, watchDropPct: -40, minAbsoluteDrop: 10, utcHour: 14 },
  stats: {
    evaluatedCells: 120,
    comparedCells: 40,
    signalCells: 1,
    alertCells: 1,
    watchCells: 0,
    normalCells: 39,
    insufficientHistoryCells: 10,
    quietBaselineCells: 50,
    noBaselineCells: 20,
    hourlyBaselineCells: 30,
  },
  count: 1,
  signals: [
    {
      cellId: "17:31",
      center: { lat: 35, lng: 63 },
      currentCount: 2,
      baselineMean: 40.5,
      dropPct: -95.1,
      severity: "alert",
      status: "empty_alert",
      sampleCount: 12,
      baselineSource: "utc_hour",
      absoluteDrop: 38.5,
    },
  ],
  excluded: [],
  excludedTruncated: false,
  note: "현재 격자 120곳 중 1곳에서 평시 기준선 대비 급감이 관측됐습니다. 원인은 미확인입니다.",
  limitations: ["현재 값은 최근 수집 창 안에 수집된 민항기 스냅숏을 격자에 합산한 수다."],
};

const AIRSPACE_MISSING_TABLE = {
  ok: true,
  status: "insufficient_history",
  generatedAt: GEN,
  grid: { cellDeg: 2, cells: 50, aircraft: 3200, aircraftTruncated: false },
  baseline: { table: "airspace_cell_baseline_daily", state: "missing_table", cellsWithBaseline: 0, cellsWithHourlyBaseline: 0, windowDays: 28 },
  thresholds: { minSamples: 5, minBaselineCount: 8, alertDropPct: -70, watchDropPct: -40, minAbsoluteDrop: 10, utcHour: 14 },
  stats: { evaluatedCells: 50, comparedCells: 0, signalCells: 0, alertCells: 0, watchCells: 0, normalCells: 0, insufficientHistoryCells: 0, quietBaselineCells: 0, noBaselineCells: 0, hourlyBaselineCells: 0 },
  count: 0,
  signals: [],
  excluded: [],
  excludedTruncated: false,
  note: "평시 격자 기준선 표(airspace_cell_baseline_daily)가 아직 없어 급감 판정을 하지 않았습니다.",
  limitations: ["한계 문장"],
};

const RACETRACK_OK = {
  ok: true,
  status: "ok",
  generatedAt: GEN,
  source: "d1:adsb_track_history",
  windowHours: 6,
  coverage: "D1 adsb_track_history · 군용기(mode='mil')만 · 30분 버킷당 기체 1점",
  pointsRead: 512,
  aircraftRead: 40,
  count: 1,
  patterns: [
    {
      id: "ae1234:1",
      aircraftId: "ae1234",
      callsign: "REACH01",
      type: "KC135",
      center: { lat: 36.2, lng: 35.4 },
      radiusKm: 24.5,
      cumulativeTurnDeg: 720.5,
      durationMinutes: 180,
      pointCount: 7,
      confidence: "observed_orbit",
      loops: 2,
      returnKm: 5.2,
      startAt: "2026-12-26T10:00:00.000Z",
      endAt: "2026-12-26T13:00:00.000Z",
      minAltitudeFt: 26000,
      maxAltitudeFt: 27000,
      altitudeVerified: true,
    },
  ],
  thresholds: {
    minPoints: 6,
    minDurationMinutes: 20,
    minAltitudeFt: 8000,
    minCumulativeTurnDeg: 360,
    observedTurnDeg: 540,
    maxRadiusKm: 150,
    minRadiusKm: 3,
    maxGapMinutes: 90,
  },
  note: "최근 6시간 군용기 40대의 항적 512점을 봤고, 원형 체공 1건이 관측됐습니다.",
  limitations: ["읽는 항적은 adsb_track_history의 군용기뿐이다."],
};

const RACETRACK_EMPTY = {
  ok: true,
  status: "no_track_history",
  generatedAt: GEN,
  windowHours: 6,
  pointsRead: 0,
  aircraftRead: 0,
  count: 0,
  patterns: [],
  thresholds: { minPoints: 6 },
  note: "최근 6시간 안에 6점 이상 관측된 군용기 항적이 없어 판정하지 않았습니다.",
  limitations: ["한계 문장"],
};

function noHangul(value: unknown): void {
  expect(JSON.stringify(value)).not.toMatch(/[가-힣]/);
}

describe("earlyWarningLayers — 좌표·시각 유틸", () => {
  it("유효한 좌표만 통과시키고 범위 밖은 null 이다", () => {
    expect(earlyLayerCoords(24.5, 122.5)).toEqual({ lat: 24.5, lng: 122.5 });
    expect(earlyLayerCoords(0, 0)).toEqual({ lat: 0, lng: 0 });
    expect(earlyLayerCoords(91, 0)).toBeNull();
    expect(earlyLayerCoords(0, -181)).toBeNull();
    expect(earlyLayerCoords(null, 10)).toBeNull();
    expect(earlyLayerCoords(undefined, undefined)).toBeNull();
    expect(earlyLayerCoords(Number.NaN, 1)).toBeNull();
  });

  it("좌표 문구는 「24.50°N 122.50°E」 형식이고 남·서는 S·W 로 쓴다", () => {
    expect(earlyLayerCoordText({ lat: 24.5, lng: 122.5 })).toBe("24.50°N 122.50°E");
    expect(earlyLayerCoordText({ lat: -12.345, lng: -70.1 })).toBe("12.35°S 70.10°W");
    expect(earlyLayerCoordText(null)).toBeNull();
  });

  it("UTC 시각은 시간대와 무관하게 MM-DD HH:MM UTC 로 적는다", () => {
    expect(earlyLayerUtcStamp(GEN)).toBe("12-26 14:20 UTC");
    expect(earlyLayerUtcStamp("not-a-date")).toBeNull();
    expect(earlyLayerUtcStamp(null)).toBeNull();
  });

  it("BGP finding 문장은 언어별로 다르고 숫자는 그대로다", () => {
    expect(bgpFindingLine("prefix_drop_v4", -12.5, -8, false)).toBe("IPv4 공지 프리픽스 -12.5% · -8개");
    expect(bgpFindingLine("prefix_drop_v4", -12.5, -8, true)).toBe("IPv4 announced prefixes -12.5% · -8 prefixes");
    expect(bgpFindingLine("visibility_drop_v6", -4.2, 6, true)).toBe("IPv6 visibility -4.2% · unseen peers +6");
    expect(bgpFindingLine("prefix_surge_v6", 6, 5, false)).toBe("IPv6 공지 프리픽스 급증 +6% · +5개");
  });

  it("엔드포인트 4종은 기존 라우트이고 TTL 은 양수다", () => {
    expect(EARLY_LAYER_ENDPOINTS).toEqual({
      bgp: "/api/layers/bgp-anomaly",
      ais: "/api/layers/ais-going-dark",
      airspace: "/api/layers/airspace-emptying",
      racetrack: "/api/layers/racetrack-patterns",
    });
    for (const ttl of Object.values(EARLY_LAYER_TTL_MS)) expect(ttl).toBeGreaterThan(0);
  });
});

describe("BGP 경로 이상 어댑터", () => {
  it("신호가 있으면 AS별 finding 과 상태를 그대로 옮기고 좌표는 없다", () => {
    const s = buildBgpAnomalySection({ state: "ready", payload: BGP_ANOMALY }, "ko");
    expect(s.id).toBe("bgp");
    expect(s.state).toBe("anomaly");
    expect(s.chip).toBe("이상");
    expect(s.tone).toBe("alert");
    expect(s.headline).toBe(BGP_ANOMALY.note);
    expect(s.meta).toContain("감시 AS 3곳");
    expect(s.meta).toContain("판정 불가 AS 1곳");
    expect(s.meta).toContain("12-26 14:20 UTC");
    expect(s.items).toHaveLength(2);
    expect(s.items[0]!.title).toBe("AS3356");
    expect(s.items[0]!.badge).toBe("이상");
    expect(s.items[0]!.lines).toEqual([
      "IPv4 공지 프리픽스 -12.5% · -8개",
      "IPv4 가시성 -4.2% · 못 보는 피어 +6",
    ]);
    expect(s.items[0]!.coords).toBeNull();
    expect(s.items[0]!.coordText).toBeNull();
    expect(s.items[1]!.title).toBe("AS1299");
    expect(s.items[1]!.badge).toBe("주시");
    expect(s.notes[0]).toContain("지도 좌표가 없습니다");
    expect(s.limitations).toEqual(BGP_ANOMALY.limitations);
  });

  it("정상이면 빈 상태 문구를 정직하게 남긴다", () => {
    const s = buildBgpAnomalySection({ state: "ready", payload: BGP_NORMAL }, "ko");
    expect(s.state).toBe("normal");
    expect(s.chip).toBe("정상");
    expect(s.items).toEqual([]);
    expect(s.emptyText).toBe("기준을 넘은 AS가 없습니다.");
  });

  it("이력 부족은 지어내지 않고 API note 그대로 적는다", () => {
    const ko = buildBgpAnomalySection({ state: "ready", payload: BGP_INSUFFICIENT }, "ko");
    expect(ko.state).toBe("insufficient_history");
    expect(ko.chip).toBe("이력 부족");
    expect(ko.headline).toBe(BGP_INSUFFICIENT.note);
    expect(ko.items).toEqual([]);
    const en = buildBgpAnomalySection({ state: "ready", payload: BGP_INSUFFICIENT }, "en");
    expect(en.chip).toBe("INSUFFICIENT HISTORY");
    expect(en.headline).toContain("no verdict made");
    noHangul(en);
  });

  it("ok:false 응답과 요청 실패를 구분해 적는다", () => {
    const un = buildBgpAnomalySection(
      { state: "ready", payload: { ok: false, status: "unavailable", error: "upstream_failed", note: "RIPEstat routing-history에 닿지 못해 판정하지 않았습니다." } },
      "ko",
    );
    expect(un.state).toBe("unavailable");
    expect(un.chip).toBe("응답 없음");
    expect(un.headline).toContain("닿지 못해");
    const err = buildBgpAnomalySection({ state: "error", payload: null }, "ko");
    expect(err.state).toBe("error");
    expect(err.headline).toBe("응답 없음 — BGP 경로 이상 자료를 불러오지 못했습니다.");
  });

  it("불러오는 중이면 확인 중으로 선다", () => {
    const s = buildBgpAnomalySection({ state: "loading", payload: null }, "ko");
    expect(s.state).toBe("loading");
    expect(s.chip).toBe("확인 중");
    expect(s.headline).toBe("BGP 경로 이상 자료를 불러오는 중…");
  });
});

describe("AIS 끄기 어댑터", () => {
  it("사라진 격자 신호는 cluster 중심으로 flyTo 좌표를 잡고 선종·배 목록을 적는다", () => {
    const s = buildAisGoingDarkSection({ state: "ready", payload: AIS_OK }, "ko");
    expect(s.state).toBe("anomaly");
    expect(s.chip).toBe("이상");
    expect(s.headline).toBe(AIS_OK.note);
    expect(s.items).toHaveLength(1);
    const item = s.items[0]!;
    expect(item.title).toBe("격자 2:12");
    expect(item.coords).toEqual({ lat: 24.5, lng: 122.5 });
    expect(item.coordText).toBe("24.50°N 122.50°E");
    expect(item.lines[0]).toBe("직전 20척 → 현재 8척 · 사라짐 12척 (60%)");
    expect(item.lines[1]).toContain("유조선 6");
    expect(item.lines[1]).not.toContain("여객선");
    expect(item.lines[2]).toBe("사라진 배 직전 위치 중심 24.50°N 122.50°E · 반경 42.3km · 12척");
    expect(item.lines[3]).toContain("Front Altair");
    expect(item.lines[3]).toContain("MMSI 987654321");
    expect(s.meta).toContain("격자 10°");
    expect(s.meta).toContain("버킷 지연 8.5분");
    expect(s.notes.some((n) => n.includes("coverage_gap") && n.includes("9곳"))).toBe(true);
    expect(s.limitations).toEqual(AIS_OK.limitations);
  });

  it("cluster 가 없으면 격자 중심 좌표로 flyTo 한다", () => {
    const payload = {
      ...AIS_OK,
      signals: [{ ...AIS_OK.signals[0]!, cluster: null }],
    };
    const s = buildAisGoingDarkSection({ state: "ready", payload }, "ko");
    expect(s.items[0]!.coords).toEqual({ lat: 25, lng: 125 });
  });

  it("신선도 초과 이력 부족은 영문에서도 상태 사유를 그대로 말한다", () => {
    const en = buildAisGoingDarkSection({ state: "ready", payload: AIS_STALE }, "en");
    expect(en.state).toBe("insufficient_history");
    expect(en.chip).toBe("INSUFFICIENT HISTORY");
    expect(en.headline).toBe("The latest AIS history bucket is older than the freshness limit — no current 'going dark' verdict.");
    noHangul(en);
    const ko = buildAisGoingDarkSection({ state: "ready", payload: AIS_STALE }, "ko");
    expect(ko.headline).toBe(AIS_STALE.note);
  });

  it("수신이 무너지면 판정 보류(coverage_gap) 문장을 따로 적는다", () => {
    const payload = {
      ...AIS_OK,
      status: "ok",
      stats: { anomalyCells: 0, watchCells: 0, normalCells: 0, coverageGapCells: 40, darkVessels: 0 },
      grid: { cellDeg: 10, cellsEvaluated: 0 },
      receiver: { healthy: false, reason: "collapse", previousTotal: 2500, currentTotal: 300 },
      count: 0,
      signals: [],
      note: "직전 버킷에서 8척 이상이던 격자가 없어 판정하지 않았습니다(전역 수신 장애).",
    };
    const ko = buildAisGoingDarkSection({ state: "ready", payload }, "ko");
    expect(ko.state).toBe("normal");
    expect(ko.items).toEqual([]);
    expect(ko.notes.some((n) => n.includes("전역 수신 상태가 무너져"))).toBe(true);
    expect(ko.notes.some((n) => n.includes("coverage_gap") && n.includes("40곳"))).toBe(true);
    const en = buildAisGoingDarkSection({ state: "ready", payload }, "en");
    expect(en.notes.some((n) => n.includes("Global receiver collapsed"))).toBe(true);
    expect(en.headline).toContain("No cell had at least 8 vessels");
    expect(en.chip).toBe("NORMAL");
    noHangul(en);
  });

  it("응답 실패는 응답 없음으로 선다", () => {
    const s = buildAisGoingDarkSection({ state: "error", payload: null }, "ko");
    expect(s.state).toBe("error");
    expect(s.headline).toBe("응답 없음 — AIS 끄기 자료를 불러오지 못했습니다.");
  });
});

describe("공역 텅 빔 어댑터", () => {
  it("급감 격자는 중심 좌표를 flyTo 대상으로 잡고 기준선 출처를 적는다", () => {
    const s = buildAirspaceEmptyingSection({ state: "ready", payload: AIRSPACE_ALERT }, "ko");
    expect(s.state).toBe("alert");
    expect(s.chip).toBe("경보");
    expect(s.tone).toBe("alert");
    expect(s.headline).toBe(AIRSPACE_ALERT.note);
    expect(s.items).toHaveLength(1);
    expect(s.items[0]!.title).toBe("격자 17:31");
    expect(s.items[0]!.badge).toBe("급감 경보");
    expect(s.items[0]!.coords).toEqual({ lat: 35, lng: 63 });
    expect(s.items[0]!.coordText).toBe("35.00°N 63.00°E");
    expect(s.items[0]!.lines[0]).toBe("현재 2대 · 기준선 40.5대 · -95.1% (38.5대 감소)");
    expect(s.items[0]!.lines[1]).toBe("UTC 시간별 기준선 · 표본 12일");
    expect(s.meta).toContain("현재 민항기 6400대");
    expect(s.meta).toContain("비교 격자 40곳");
  });

  it("기준선 표가 없으면 급감 판정을 하지 않았음을 그대로 적는다", () => {
    const ko = buildAirspaceEmptyingSection({ state: "ready", payload: AIRSPACE_MISSING_TABLE }, "ko");
    expect(ko.state).toBe("insufficient_history");
    expect(ko.headline).toBe(AIRSPACE_MISSING_TABLE.note);
    expect(ko.items).toEqual([]);
    const en = buildAirspaceEmptyingSection({ state: "ready", payload: AIRSPACE_MISSING_TABLE }, "en");
    expect(en.headline).toContain("does not exist yet");
    expect(en.state).toBe("insufficient_history");
    noHangul(en);
  });

  it("ok:false 는 응답 없음이고 영어는 한글을 쓰지 않는다", () => {
    const en = buildAirspaceEmptyingSection({ state: "ready", payload: { ok: false, status: "unavailable", note: "D1을 읽지 못해 계산하지 않았습니다 (timeout)." } }, "en");
    expect(en.state).toBe("unavailable");
    expect(en.headline).toBe("Could not read D1 — nothing calculated.");
    noHangul(en);
  });
});

describe("레이스트랙 원형 체공 어댑터", () => {
  it("관측된 체공은 중심 좌표로 flyTo 하고 선회·반경·고도를 적는다", () => {
    const s = buildRacetrackSection({ state: "ready", payload: RACETRACK_OK }, "ko");
    expect(s.state).toBe("observed");
    expect(s.chip).toBe("관측");
    expect(s.tone).toBe("watch");
    expect(s.headline).toBe(RACETRACK_OK.note);
    expect(s.items).toHaveLength(1);
    const item = s.items[0]!;
    expect(item.title).toBe("REACH01");
    expect(item.badge).toBe("관측 궤도");
    expect(item.coords).toEqual({ lat: 36.2, lng: 35.4 });
    expect(item.coordText).toBe("36.20°N 35.40°E");
    expect(item.lines).toContain("기종 KC135");
    expect(item.lines[1]).toBe("선회 720.5° (2바퀴) · 반경 24.5km · 180분 · 점 7개");
    expect(item.lines[2]).toBe("고도 26000~27000 ft");
    expect(item.lines[4]).toBe("선회 중심 36.20°N 35.40°E · ae1234");
  });

  it("항적 이력이 없으면 no_track_history 를 지어내지 않고 적는다", () => {
    const ko = buildRacetrackSection({ state: "ready", payload: RACETRACK_EMPTY }, "ko");
    expect(ko.state).toBe("no_track_history");
    expect(ko.chip).toBe("항적 이력 없음");
    expect(ko.headline).toBe(RACETRACK_EMPTY.note);
    expect(ko.items).toEqual([]);
    const en = buildRacetrackSection({ state: "ready", payload: RACETRACK_EMPTY }, "en");
    expect(en.headline).toBe("No military track with at least 6 points in the last 6h — no verdict.");
    expect(en.chip).toBe("NO TRACK HISTORY");
    noHangul(en);
  });

  it("응답 실패는 응답 없음으로 선다", () => {
    const s = buildRacetrackSection({ state: "error", payload: null }, "ko");
    expect(s.state).toBe("error");
    expect(s.chip).toBe("응답 없음");
    expect(s.headline).toBe("응답 없음 — 레이스트랙 원형 체공 자료를 불러오지 못했습니다.");
  });
});

describe("buildEarlyLayerSections — 4개 섹션 조립과 언어 분리", () => {
  it("스냅숏이 없으면 4개 섹션이 모두 확인 중으로 선다", () => {
    const sections = buildEarlyLayerSections("ko");
    expect(sections.map((s) => s.id)).toEqual(["bgp", "ais", "airspace", "racetrack"]);
    for (const s of sections) {
      expect(s.state).toBe("loading");
      expect(s.chip).toBe("확인 중");
      expect(s.items).toEqual([]);
    }
  });

  it("영문 모드에서는 한국어 note·limitations·coverage 가 한 글자도 새지 않는다", () => {
    const ready = (payload: unknown) => ({ state: "ready" as const, payload });
    const snapshots = {
      bgp: ready(BGP_ANOMALY),
      ais: ready(AIS_OK),
      airspace: ready(AIRSPACE_ALERT),
      racetrack: ready(RACETRACK_OK),
    };
    const en = buildEarlyLayerSections("en", snapshots);
    noHangul(en);
    // 한국어 모드에서는 API note 를 그대로 보여 준다
    const ko = buildEarlyLayerSections("ko", snapshots);
    expect(ko[0]!.headline).toBe(BGP_ANOMALY.note);
    expect(ko[1]!.headline).toBe(AIS_OK.note);
    expect(ko[2]!.headline).toBe(AIRSPACE_ALERT.note);
    expect(ko[3]!.headline).toBe(RACETRACK_OK.note);
    expect(ko[0]!.limitations.length).toBeGreaterThan(0);
  });

  it("영문 모드의 이력 부족·항적 없음·응답 없음 상태에도 한글이 없다", () => {
    const ready = (payload: unknown) => ({ state: "ready" as const, payload });
    const sections = buildEarlyLayerSections("en", {
      bgp: ready(BGP_INSUFFICIENT),
      ais: ready(AIS_STALE),
      airspace: ready(AIRSPACE_MISSING_TABLE),
      racetrack: ready(RACETRACK_EMPTY),
    });
    noHangul(sections);
    for (const s of sections) {
      expect(s.limitations).toEqual([]);
      expect(s.items).toEqual([]);
      expect(s.headline.length).toBeGreaterThan(10);
    }
  });

  it("네 스냅숏이 모두 error 면 네 섹션이 모두 응답 없음으로 선다", () => {
    const err = { state: "error" as const, payload: null };
    const sections = buildEarlyLayerSections("ko", { bgp: err, ais: err, airspace: err, racetrack: err });
    for (const s of sections) {
      expect(s.state).toBe("error");
      expect(s.chip).toBe("응답 없음");
      expect(s.headline.startsWith("응답 없음 —")).toBe(true);
    }
  });

  it("좌표가 있는 항목은 AIS·공역·레이스트랙뿐이고 BGP 는 없다", () => {
    const snapshots = {
      bgp: { state: "ready" as const, payload: BGP_ANOMALY },
      ais: { state: "ready" as const, payload: AIS_OK },
      airspace: { state: "ready" as const, payload: AIRSPACE_ALERT },
      racetrack: { state: "ready" as const, payload: RACETRACK_OK },
    };
    const byId = Object.fromEntries(buildEarlyLayerSections("ko", snapshots).map((s) => [s.id, s]));
    expect(byId.bgp!.items.every((i) => i.coords === null)).toBe(true);
    expect(byId.ais!.items.every((i) => i.coords != null)).toBe(true);
    expect(byId.airspace!.items.every((i) => i.coords != null)).toBe(true);
    expect(byId.racetrack!.items.every((i) => i.coords != null)).toBe(true);
  });
});
