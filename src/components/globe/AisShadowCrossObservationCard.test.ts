import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { latLngToCell } from "h3-js";
import { AisShadowCrossObservationBoard } from "@/components/globe/AisShadowCrossObservationCard";
import {
  buildAisShadowCrossObservation,
  getAisShadowTarget,
} from "@/lib/aisShadowCrossObservation";

/**
 * 초크포인트 카드의 「지상 AIS 음영 · 교차 관측」 칸 — 값은 서버·공개 라우트에서 온 것만 그린다.
 * 0~1척이면 가짜 선박 없이 음영 문구를, 자료를 못 받은 갈래는 「미수신」을 그린다.
 */

const NOW = Date.parse("2026-12-20T06:00:00Z");
const BAB = getAisShadowTarget("choke-bab-el-mandeb")!;

function shadowObs() {
  return buildAisShadowCrossObservation({
    target: BAB,
    ais: { vessels: [], stale: false },
    ukmto: [{ id: "uk1", lat: 12.6, lng: 43.4, utcDateOfIncident: "2026-12-19T12:00:00Z" } as never],
    navarea: [{ id: "n1", lat: 12.5, lng: 43.3, areaHint: "BAB EL MANDEB", description: "danger area", geometry: { type: "Point", coordinates: [43.3, 12.5] } } as never],
    portwatch: { recentAvg: 10, baselineAvg: 20, changePct: -50, latestDate: "2026-12-19" },
    gpsJam: [{ hex: latLngToCell(12.6, 43.4, 4), ratio: 0.18, level: "high", total: 20 }],
    news: [],
    now: NOW,
  });
}

describe("AisShadowCrossObservationBoard", () => {
  it("음영 0척이면 「지상 AIS 음영(0척) — 교차 관측 가동 중」과 다섯 갈래를 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(AisShadowCrossObservationBoard, { obs: shadowObs(), en: false }),
    );
    expect(html).toContain('data-ais-shadow-card="choke-bab-el-mandeb"');
    expect(html).toContain('data-ais-shadow-status="shadow"');
    expect(html).toContain('data-ais-shadow-vessels="0"');
    expect(html).toContain("지상 AIS 음영(0척) — 교차 관측 가동 중");
    expect(html).toContain('data-ais-shadow-signal="ukmto"');
    expect(html).toContain('data-ais-shadow-signal="navarea"');
    expect(html).toContain('data-ais-shadow-signal="portwatch"');
    expect(html).toContain('data-ais-shadow-signal="gpsJam"');
    expect(html).toContain('data-ais-shadow-signal="reroute"');
    expect(html).toContain("최근 72시간 1건");
    expect(html).toContain("-50.0%");
    expect(html).toContain("선박을 지어내지 않습니다");
    // 선사 우회 자료는 받았고 0건이다
    expect(html).toContain('data-ais-shadow-signal-active="false"');
  });

  it("자료를 못 받으면 0이 아니라 미수신으로 적는다", () => {
    const unavailable = buildAisShadowCrossObservation({
      target: BAB,
      ais: null,
      ukmto: null,
      navarea: null,
      portwatch: null,
      gpsJam: null,
      news: null,
      now: NOW,
    });
    const html = renderToStaticMarkup(
      createElement(AisShadowCrossObservationBoard, { obs: unavailable, en: false }),
    );
    expect(html).toContain('data-ais-shadow-status="unavailable"');
    expect(html).toContain("지상 AIS 미수신 — 교차 관측만 표시");
    expect(html.match(/>미수신</g)?.length).toBe(5);
  });

  it("영어 화면에는 한글이 없다", () => {
    const html = renderToStaticMarkup(
      createElement(AisShadowCrossObservationBoard, { obs: shadowObs(), en: true }),
    );
    expect(html).toContain("Terrestrial AIS shadow (0 vessels) — cross-observation active");
    expect(html).toContain("UKMTO alerts");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("읽는 중에는 미완성 문구 대신 aria-busy 골격만 내보낸다", () => {
    const html = renderToStaticMarkup(
      createElement(AisShadowCrossObservationBoard, { obs: null, en: false, loaded: false }),
    );
    expect(html).toContain('data-ais-shadow-status="loading"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("data-chokepoint-loading-skeleton");
    expect(html).not.toContain("확인하는 중");
    expect(html).not.toContain("Checking AIS");
  });
});
