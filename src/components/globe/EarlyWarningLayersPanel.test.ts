import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EarlyWarningLayersPanel, EarlyWarningLayersView } from "./EarlyWarningLayersPanel";
import { buildEarlyLayerSections, type EarlyLayerSnapshotMap } from "@/lib/earlyWarningLayers";

/**
 * 「조기경보 레이어」 패널 SSR — 2차 배선 ②(BGP 경로 이상 · AIS 끄기) · ③(공역 텅 빔 · 레이스트랙).
 *  - 서버 렌더에서는 fetch(effect)가 돌지 않으므로 네 섹션 모두 「확인 중」으로 선다.
 *  - 받은 자료가 있으면 상태 칩·정직한 상태 문장·항목을 그대로 그린다.
 *  - 좌표가 있는 항목만 flyTo 버튼(`data-early-layer-flyto-button`)이 되고 BGP 는 비활성이다.
 *  - 영문 모드에는 한글이 한 글자도 새지 않는다.
 */

const GEN = "2026-12-26T14:20:00.000Z";

const READY: EarlyLayerSnapshotMap = {
  bgp: {
    state: "ready",
    payload: {
      ok: true,
      status: "watch",
      generatedAt: GEN,
      watchlist: ["AS3356", "AS12389"],
      baselineHours: 24,
      stats: { total: 2, anomaly: 0, watch: 1, normal: 1, insufficientHistory: 0, failed: 0 },
      count: 1,
      signals: [
        {
          resource: "AS12389",
          status: "watch",
          findings: [{ code: "prefix_drop_v4", severity: "watch", pct: -4.4, delta: -4 }],
        },
      ],
      note: "감시 AS 2곳 중 1곳에서 기준선(24시간 전) 대비 변동이 기준을 넘었습니다.",
      limitations: ["스냅숏 경계는 8시간이다."],
    },
  },
  ais: {
    state: "ready",
    payload: {
      ok: true,
      status: "ok",
      reason: null,
      generatedAt: GEN,
      bucketMinutes: 30,
      lagMinutes: 5,
      receiver: { healthy: true, previousTotal: 2400, currentTotal: 2390 },
      grid: { cellDeg: 10, cellsEvaluated: 30 },
      thresholds: { minVessels: 8 },
      stats: { anomalyCells: 0, watchCells: 1, normalCells: 29, coverageGapCells: 4, darkVessels: 7 },
      count: 1,
      signals: [
        {
          status: "watch",
          previousCount: 16,
          currentCount: 9,
          darkCount: 7,
          darkRatio: 0.4375,
          breakdown: { tanker: 4, cargo: 3 },
          darkMmsiList: [],
          cluster: { lat: 12.5, lng: 45.0, radiusKm: 30, count: 7 },
          cellId: "1:4",
          cellLat: 15,
          cellLng: 45,
        },
      ],
      note: "격자 30곳 중 1곳에서 배가 동시에 사라졌습니다.",
      limitations: ["AIS 이력은 표본이다."],
    },
  },
  airspace: {
    state: "ready",
    payload: {
      ok: true,
      status: "insufficient_history",
      generatedAt: GEN,
      grid: { cellDeg: 2, cells: 40, aircraft: 1200, aircraftTruncated: false },
      baseline: { table: "airspace_cell_baseline_daily", state: "missing_table", cellsWithBaseline: 0, windowDays: 28 },
      thresholds: { minSamples: 5 },
      stats: { comparedCells: 0, alertCells: 0, watchCells: 0 },
      count: 0,
      signals: [],
      note: "평시 격자 기준선 표가 아직 없어 급감 판정을 하지 않았습니다.",
      limitations: ["한계 문장"],
    },
  },
  racetrack: {
    state: "ready",
    payload: {
      ok: true,
      status: "ok",
      generatedAt: GEN,
      windowHours: 6,
      pointsRead: 320,
      aircraftRead: 25,
      count: 1,
      patterns: [
        {
          id: "abc123:1",
          aircraftId: "abc123",
          callsign: "TANKR11",
          type: "KC46",
          center: { lat: 36.2, lng: 35.4 },
          radiusKm: 20,
          cumulativeTurnDeg: 540,
          durationMinutes: 120,
          pointCount: 6,
          confidence: "possible_orbit",
          loops: 1.5,
          startAt: "2026-12-26T10:00:00.000Z",
          endAt: "2026-12-26T12:00:00.000Z",
          minAltitudeFt: null,
          maxAltitudeFt: null,
          altitudeVerified: false,
        },
      ],
      thresholds: { minPoints: 6 },
      note: "최근 6시간 군용기 25대의 항적 320점에서 원형 체공 1건이 관측됐습니다.",
      limitations: ["한계 문장"],
    },
  },
};

const visibleText = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

describe("EarlyWarningLayersPanel — SSR", () => {
  it("서버 렌더에서는 4개 섹션이 모두 「확인 중」으로 서고 라우트를 부르지 않는다", () => {
    const html = renderToStaticMarkup(createElement(EarlyWarningLayersPanel, { lang: "ko" }));
    expect(html).toContain("data-early-warning-layers");
    expect(html).toContain("data-early-warning-layers-lang=\"ko\"");
    expect(html.match(/data-early-layer-state="loading"/g)).toHaveLength(4);
    expect(html).toContain("data-early-layer=\"bgp\"");
    expect(html).toContain("data-early-layer=\"ais\"");
    expect(html).toContain("data-early-layer=\"airspace\"");
    expect(html).toContain("data-early-layer=\"racetrack\"");
    expect(html).toContain("BGP 경로 이상 · RIS 피어 가시성");
    expect(html).toContain("AIS 끄기 · 30분 버킷 대비 동시 소실");
    expect(html).toContain("공역 텅 빔 · 민항기 기준선 대비 급감");
    expect(html).toContain("레이스트랙 원형 체공 · 군용기 항적");
    expect(html.match(/확인 중/g)).toHaveLength(4);
    expect(html).toContain("data-early-layers-refresh");
    expect(html).toContain("새로고침");
  });

  it("영문 모드에는 한글이 새지 않는다", () => {
    const html = renderToStaticMarkup(createElement(EarlyWarningLayersPanel, { lang: "en" }));
    expect(html).toContain("Loading BGP path anomaly data…");
    expect(visibleText(html)).not.toMatch(/[가-힣]/);
  });

  it("받은 자료가 있으면 상태 칩·문장·항목을 그리고, 좌표가 있는 항목만 flyTo 버튼이 된다", () => {
    const sections = buildEarlyLayerSections("ko", READY);
    const onFly = vi.fn();
    const html = renderToStaticMarkup(
      createElement(EarlyWarningLayersView, { lang: "ko", sections, onFlyToCoords: onFly }),
    );
    expect(html).toContain("data-early-layer=\"bgp\" data-early-layer-state=\"watch\"");
    expect(html).toContain("data-early-layer=\"ais\" data-early-layer-state=\"watch\"");
    expect(html).toContain("data-early-layer=\"airspace\" data-early-layer-state=\"insufficient_history\"");
    expect(html).toContain("data-early-layer=\"racetrack\" data-early-layer-state=\"observed\"");
    expect(html).toContain("관측");
    expect(html).toContain("이력 부족");
    expect(html).toContain("주시");
    // BGP 항목은 좌표가 없어 flyTo 대상이 아니다
    expect(html).toContain("data-early-layer-item=\"AS12389\" data-early-layer-flyto=\"false\"");
    // AIS·레이스트랙 두 항목만 flyTo 버튼이다(공역은 신호 0건)
    expect(html.match(/data-early-layer-flyto-button/g)).toHaveLength(2);
    expect(html).toContain("data-early-layer-item=\"1:4\" data-early-layer-flyto=\"true\"");
    expect(html).toContain("data-early-layer-item=\"abc123:1\" data-early-layer-flyto=\"true\"");
    expect(html).toContain("12.50°N 45.00°E");
    expect(html).toContain("36.20°N 35.40°E");
    expect(html).toContain("지도로 이동");
    expect(html).toContain("평시 격자 기준선 표가 아직 없어 급감 판정을 하지 않았습니다.");
    expect(html).toContain("data-early-layer-limitations");
  });

  it("flyTo 핸들러가 없으면 좌표가 있어도 버튼을 만들지 않는다", () => {
    const sections = buildEarlyLayerSections("ko", READY);
    const html = renderToStaticMarkup(createElement(EarlyWarningLayersView, { lang: "ko", sections }));
    expect(html).not.toContain("data-early-layer-flyto-button");
    expect(html).toContain("data-early-layer-flyto=\"true\"");
  });

  it("영문 모드에서 자료가 있어도 한글이 없다", () => {
    const sections = buildEarlyLayerSections("en", READY);
    const html = renderToStaticMarkup(
      createElement(EarlyWarningLayersView, {
        lang: "en",
        sections,
        onFlyToCoords: () => {},
        onRefresh: () => {},
      }),
    );
    expect(visibleText(html)).not.toMatch(/[가-힣]/);
    expect(html).toContain("Fly to ↗");
    expect(html).toContain("WATCH");
    expect(html).toContain("OBSERVED");
    expect(html).toContain("INSUFFICIENT HISTORY");
  });
});
