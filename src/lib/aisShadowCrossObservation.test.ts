import { describe, expect, it } from "vitest";
import { latLngToCell } from "h3-js";
import type { AisVessel } from "@/data/geoTypes";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  AIS_SHADOW_MAX_VESSELS,
  AIS_SHADOW_SIGNAL_ORDER,
  AIS_SHADOW_TARGETS,
  aisShadowCrossBrief,
  aisShadowHeadlineFor,
  aisShadowSignalRows,
  aisShadowTargetForStraitId,
  buildAisShadowCrossObservation,
  classifyTerrestrialAis,
  countAisVesselsInBox,
  getAisShadowTarget,
  selectAisShadowRerouteNews,
  summarizeChokepointShadow,
  terrestrialAisHeadline,
} from "@/lib/aisShadowCrossObservation";

/**
 * 핵심 해역 지상 AIS 음영 · 교차 관측 — 지어내지 않는지, 받은 것만 적는지.
 *
 * 핵심 계약
 *  - 0~1척이거나 스테일이면 「지상 AIS 음영(N척) — 교차 관측 가동 중」이고 배를 만들지 않는다.
 *  - 자료를 못 받은 갈래는 0이 아니라 「미수신」이다.
 *  - 선사 우회 트리거는 이 해역 제목이 붙은 것만 센다(홍해 우회가 호르무즈로 안 넘어간다).
 */

const NOW = Date.parse("2026-12-20T06:00:00Z");

const HORMUZ = getAisShadowTarget("choke-hormuz")!;
const BAB = getAisShadowTarget("choke-bab-el-mandeb")!;
const TAIWAN = getAisShadowTarget("choke-taiwan")!;

function vessel(lat: number, lng: number, over: Partial<AisVessel> = {}): AisVessel {
  return { id: `v-${lat}-${lng}`, mmsi: "123456789", lat, lng, category: "commercial", ...over } as AisVessel;
}

function ukmto(lat: number, lng: number, at: string, over: Partial<UkmtoIncidentPoint> = {}): UkmtoIncidentPoint {
  return {
    id: `uk-${lat}-${lng}-${at}`,
    incidentNumber: 1,
    incidentTypeName: "Attack",
    pinColour: null,
    lat,
    lng,
    region: null,
    place: null,
    vesselName: null,
    vesselType: null,
    detail: null,
    utcDateOfIncident: at,
    ...over,
  } as UkmtoIncidentPoint;
}

function navarea(lat: number, lng: number, hint: string): NavareaFeaturePoint {
  return {
    id: `nav-${hint}`,
    region: "IX",
    source: "jhod",
    date: "2026-12-19",
    areaHint: hint,
    description: `NAVAREA warning ${hint}`,
    geometryType: "Point",
    radiusNm: 10,
    lat,
    lng,
    geometry: { type: "Point", coordinates: [lng, lat] },
  } as NavareaFeaturePoint;
}

function news(id: string, title: string, pubDate: string, over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id,
    title,
    titleKo: undefined,
    link: `https://www.reuters.com/world/middle-east/${id}`,
    source: "Reuters",
    publisher: "Reuters",
    pubDate,
    theater: "global",
    trustTier: 1,
    ...over,
  } as NewsStreamItem;
}

describe("classifyTerrestrialAis — 0~1척·스테일은 지상 AIS 음영", () => {
  it("0척·1척은 음영, 2척 이상은 관측, null은 미수신", () => {
    expect(AIS_SHADOW_MAX_VESSELS).toBe(1);
    expect(classifyTerrestrialAis({ vesselCount: 0 })).toBe("shadow");
    expect(classifyTerrestrialAis({ vesselCount: 1 })).toBe("shadow");
    expect(classifyTerrestrialAis({ vesselCount: 2 })).toBe("observed");
    expect(classifyTerrestrialAis({ vesselCount: 0, stale: true })).toBe("stale");
    expect(classifyTerrestrialAis({ vesselCount: 12, stale: true })).toBe("stale");
    expect(classifyTerrestrialAis({ vesselCount: null })).toBe("unavailable");
    expect(classifyTerrestrialAis({ vesselCount: undefined })).toBe("unavailable");
  });

  it("상태 문구가 정확히 「지상 AIS 음영(0척) — 교차 관측 가동 중」이다", () => {
    expect(terrestrialAisHeadline("shadow", 0, false, false)).toBe("지상 AIS 음영(0척) — 교차 관측 가동 중");
    expect(terrestrialAisHeadline("shadow", 1, false, false)).toBe("지상 AIS 음영(1척) — 교차 관측 가동 중");
    expect(terrestrialAisHeadline("shadow", 0, false, true)).toBe(
      "Terrestrial AIS shadow (0 vessels) — cross-observation active",
    );
    expect(terrestrialAisHeadline("stale", 5, true, false)).toBe("지상 AIS 갱신 지연(5척) — 교차 관측 가동 중");
    expect(terrestrialAisHeadline("observed", 8, false, false)).toBe("지상 AIS 8척 관측");
    expect(terrestrialAisHeadline("unavailable", null, false, false)).toBe("지상 AIS 미수신 — 교차 관측만 표시");
    // 영어 문구에는 한글이 없다
    for (const status of ["shadow", "stale", "observed", "unavailable"] as const) {
      expect(terrestrialAisHeadline(status, 0, false, true)).not.toMatch(/[가-힣]/);
    }
  });
});

describe("buildAisShadowCrossObservation — 다섯 갈래 교차 관측을 지어내지 않고 모은다", () => {
  it("AIS가 0척이면 가짜 선박 없이 음영으로 적고, UKMTO·NAVAREA·PortWatch·GPS·선사 우회를 모두 받는다", () => {
    const obs = buildAisShadowCrossObservation({
      target: BAB,
      ais: { vessels: [vessel(24.5, 119.5)], stale: false }, // 대만해협 배 하나 — 홍해 상자 밖
      ukmto: [
        ukmto(12.6, 43.4, "2026-12-19T12:00:00Z"),
        ukmto(15.0, 42.0, "2026-12-20T03:00:00Z"),
        ukmto(12.6, 43.4, "2026-12-01T00:00:00Z"), // 72시간 밖
      ],
      navarea: [navarea(12.5, 43.3, "BAB EL MANDEB danger area"), navarea(35.0, 140.0, "JAPAN far")],
      portwatch: { recentAvg: 10, baselineAvg: 20, changePct: -50, latestDate: "2026-12-19" },
      gpsJam: [{ hex: latLngToCell(12.6, 43.4, 4), ratio: 0.18, level: "high", total: 20 }],
      news: [
        news("a", "Maersk suspends all Red Sea transits after attacks on vessels", "2026-12-20T01:00:00Z"),
        news("b", "Tanker seized by Iran in Strait of Hormuz, says MSC operator", "2026-12-20T02:00:00Z"),
      ],
      now: NOW,
    });

    expect(obs.ais.status).toBe("shadow");
    expect(obs.ais.vesselCount).toBe(0);
    expect(aisShadowHeadlineFor(obs, false)).toBe("지상 AIS 음영(0척) — 교차 관측 가동 중");
    expect(obs.signals.ukmto).toMatchObject({ received: true, count: 2 });
    expect(obs.signals.navarea).toMatchObject({ received: true, count: 1 });
    expect(obs.signals.portwatch).toMatchObject({ received: true, changePct: -50, latestDate: "2026-12-19" });
    expect(obs.signals.gpsJam).toMatchObject({ received: true, cells: 1, maxLevel: "high" });
    expect(obs.signals.reroute).toMatchObject({ received: true, count: 1 });
    expect(obs.signals.reroute.latestTitle).toContain("Red Sea");
    expect(obs.activeSignalCount).toBe(5);
    expect(obs.receivedSignalCount).toBe(5);
  });

  it("자료를 못 받은 갈래는 0이 아니라 미수신(받음=false·값=null)으로 둔다", () => {
    const obs = buildAisShadowCrossObservation({
      target: HORMUZ,
      ais: null,
      ukmto: null,
      navarea: null,
      portwatch: null,
      gpsJam: null,
      news: null,
      now: NOW,
    });
    expect(obs.ais.status).toBe("unavailable");
    expect(obs.ais.vesselCount).toBeNull();
    expect(obs.signals).toEqual({
      ukmto: { received: false, count: null, latestAt: null },
      navarea: { received: false, count: null },
      portwatch: { received: false, changePct: null, latestDate: null },
      gpsJam: { received: false, cells: null, maxLevel: null },
      reroute: { received: false, count: null, latestTitle: null, latestAt: null },
    });
    expect(obs.activeSignalCount).toBe(0);
    expect(obs.receivedSignalCount).toBe(0);
    const rows = aisShadowSignalRows(obs, false);
    expect(rows.map((r) => r.key)).toEqual([...AIS_SHADOW_SIGNAL_ORDER]);
    for (const row of rows) expect(row.value).toBe("미수신");
    for (const row of aisShadowSignalRows(obs, true)) expect(row.value).not.toMatch(/[가-힣]/);
  });

  it("스테일 AIS는 척수가 있어도 갱신 지연으로 적는다", () => {
    const obs = buildAisShadowCrossObservation({
      target: TAIWAN,
      ais: { vessels: [vessel(24.5, 119.5), vessel(24.6, 119.6), vessel(24.4, 119.7)], stale: true },
      ukmto: [],
      navarea: [],
      portwatch: null,
      gpsJam: [],
      news: [],
      now: NOW,
    });
    expect(obs.ais.status).toBe("stale");
    expect(obs.ais.vesselCount).toBe(3);
    expect(aisShadowHeadlineFor(obs, false)).toBe("지상 AIS 갱신 지연(3척) — 교차 관측 가동 중");
    expect(aisShadowCrossBrief(obs, true)).toContain("PortWatch not received");
  });

  it("선사 우회·중단 트리거는 그 해역 제목이 붙은 것만 센다", () => {
    const items = [
      news("red", "Maersk suspends all Red Sea transits after attacks on vessels", "2026-12-20T01:00:00Z"),
      news("hormuz", "Tanker seized by Iran in Strait of Hormuz, says MSC operator", "2026-12-20T02:00:00Z"),
      news("taiwan", "Hapag-Lloyd reroutes vessels around Taiwan Strait after warning", "2026-12-20T03:00:00Z"),
      news("old", "Maersk suspends Red Sea transits", "2026-12-10T00:00:00Z"), // 72시간 밖
    ];
    expect(selectAisShadowRerouteNews(items, BAB, NOW).map((h) => h.item.id)).toEqual(["red"]);
    expect(selectAisShadowRerouteNews(items, HORMUZ, NOW).map((h) => h.item.id)).toEqual(["hormuz"]);
    expect(selectAisShadowRerouteNews(items, TAIWAN, NOW).map((h) => h.item.id)).toEqual(["taiwan"]);
  });

  it("AIS 척수는 상자 안의 배만 센다", () => {
    const vessels = [vessel(26.5, 56.3), vessel(26.6, 56.2), vessel(24.5, 119.5)];
    expect(countAisVesselsInBox(vessels, HORMUZ.box)).toBe(2);
    expect(countAisVesselsInBox(vessels, TAIWAN.box)).toBe(1);
    expect(countAisVesselsInBox(vessels, BAB.box)).toBe(0);
  });

  it("/api/ais 요약 — F관측·음영을 실제 척수만으로 표시하고 bbox가 있으면 그 안의 해역만 낸다", () => {
    const vessels = [vessel(26.5, 56.3), vessel(26.6, 56.2), vessel(12.6, 43.4)];
    const all = summarizeChokepointShadow(vessels, { stale: false });
    expect(all.map((e) => e.id)).toEqual(AIS_SHADOW_TARGETS.map((t) => t.id));
    expect(all.find((e) => e.id === "choke-hormuz")).toMatchObject({ vesselCount: 2, terrestrialShadow: false });
    expect(all.find((e) => e.id === "choke-bab-el-mandeb")).toMatchObject({ vesselCount: 1, terrestrialShadow: true });
    expect(all.find((e) => e.id === "choke-taiwan")).toMatchObject({ vesselCount: 0, terrestrialShadow: true });
    // demo(null)은 아무것도 단정하지 않는다
    expect(summarizeChokepointShadow(null)).toEqual([]);
    // 스테일이면 척수와 상관없이 음영 쪽으로 본다
    expect(summarizeChokepointShadow(vessels, { stale: true }).every((e) => e.terrestrialShadow && e.stale)).toBe(true);
    // bbox 밖 해역은 내지 않는다
    const onlyHormuz = summarizeChokepointShadow(vessels, {
      bbox: { west: 50, south: 20, east: 60, north: 30 },
    });
    expect(onlyHormuz.map((e) => e.id)).toEqual(["choke-hormuz"]);
  });

  it("해협 id → 대상 매핑은 해협 카드의 네 해역을 모두 덮는다", () => {
    for (const straitId of ["hormuz", "bab-el-mandeb", "suez", "malacca"]) {
      expect(aisShadowTargetForStraitId(straitId)?.straitId).toBe(straitId);
    }
    expect(aisShadowTargetForStraitId("none")).toBeNull();
  });
});
