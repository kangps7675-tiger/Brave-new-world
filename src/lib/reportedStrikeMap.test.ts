import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildGreatCircleArc,
  buildReportedStrikeArcFeatureCollection,
  buildReportedStrikeMap,
  classifyReportedStrikeActivity,
  reportedStrikeRegionSubLabel,
  type ReportedStrikeEvent,
} from "@/lib/reportedStrikeMap";
import { resolveOriginPlace } from "@/lib/telegramPlaceMatch";

const AT = Date.parse("2027-01-02T09:00:00Z");

function ev(over: Partial<ReportedStrikeEvent> & { id: string; lat: number; lng: number }): ReportedStrikeEvent {
  return {
    title: "Missile attack reported",
    body: "",
    source: "Liveuamap",
    url: `https://example.com/${over.id}`,
    publishedAt: new Date(AT).toISOString(),
    verdict: "likely",
    ...over,
  };
}

describe("reportedStrikeMap — 발사·표적 지도 순수 빌더", () => {
  it("미사일·드론·공습·요격 활동을 가려낸다", () => {
    expect(classifyReportedStrikeActivity({ title: "Missiles hit the port", body: "" })).toBe("missile");
    expect(classifyReportedStrikeActivity({ title: "Drone strike on depot", body: "" })).toBe("drone");
    expect(classifyReportedStrikeActivity({ title: "Airstrike reported near airport", body: "" })).toBe("airstrike");
    expect(classifyReportedStrikeActivity({ title: "Air defences intercepted the drones", body: "" })).toBe("interception");
    expect(classifyReportedStrikeActivity({ title: "Central bank holds rates", body: "" })).toBeNull();
  });

  it("원점이 없는 사건은 표적 점만 찍고 «발사 원점 미확인»으로 적는다", () => {
    const model = buildReportedStrikeMap([
      ev({ id: "e1", lat: 25.1173, lng: 51.315, title: "Missile strike hits Al Udeid air base" }),
    ]);
    expect(model.regions.length).toBe(1);
    expect(model.regions[0]!.label).toBe("Al Udeid");
    expect(model.regions[0]!.originKnown).toBe(false);
    expect(reportedStrikeRegionSubLabel(model.regions[0]!, false)).toBe("발사 원점 미확인");
    expect(reportedStrikeRegionSubLabel(model.regions[0]!, true)).toBe("launch origin not stated");
    expect(model.arcs).toEqual([]);
    expect(model.stats.originUnknownRegions).toBe(1);
  });

  it("글이 발사 원점과 표적을 둘 다 분명히 말할 때만 점선 호를 만든다", () => {
    const model = buildReportedStrikeMap([
      ev({
        id: "e2",
        lat: 25.1173,
        lng: 51.315,
        title: "Missiles launched from Iran toward Al Udeid air base",
        verdict: "confirmed",
      }),
    ]);
    expect(model.regions[0]!.label).toBe("Al Udeid");
    expect(model.regions[0]!.originKnown).toBe(true);
    expect(model.regions[0]!.originLabels).toContain("Iran");
    expect(reportedStrikeRegionSubLabel(model.regions[0]!, false)).toContain("발사원");
    expect(model.arcs.length).toBe(1);
    const arc = model.arcs[0]!;
    expect(arc.from.label).toBe("Iran");
    expect(arc.to.label).toBe("Al Udeid");
    expect(arc.eventId).toBe("e2");

    const fc = buildReportedStrikeArcFeatureCollection(model);
    expect(fc.features.length).toBe(1);
    const coords = (fc.features[0]!.geometry as GeoJSON.LineString).coordinates;
    expect(coords.length).toBeGreaterThan(10);
    expect(coords[0]![0]).toBeCloseTo(arc.from.lng, 1);
    expect(coords[0]![1]).toBeCloseTo(arc.from.lat, 1);
    expect(coords[coords.length - 1]![0]).toBeCloseTo(arc.to.lng, 1);
    expect(coords[coords.length - 1]![1]).toBeCloseTo(arc.to.lat, 1);
  });

  it("같은 표적 권역의 사건은 하나로 묶고 건수·최신 시각·확인 상태를 모은다", () => {
    const model = buildReportedStrikeMap([
      ev({ id: "a", lat: 25.1173, lng: 51.315, title: "Drone strike on Al Udeid air base", verdict: "solo", publishedAt: new Date(AT).toISOString() }),
      ev({ id: "b", lat: 25.12, lng: 51.32, title: "Missile hits Al Udeid air base", verdict: "confirmed", publishedAt: new Date(AT + 3600_000).toISOString() }),
    ]);
    expect(model.regions.length).toBe(1);
    expect(model.regions[0]!.count).toBe(2);
    expect(model.regions[0]!.verdict).toBe("confirmed");
    expect(model.regions[0]!.latestAt).toBe(AT + 3600_000);
    expect(model.regions[0]!.headlines.map((h) => h.id)).toEqual(["b", "a"]);
    expect(model.stats.events).toBe(2);
  });

  it("활동이 없는 글·좌표 없는 사건은 넣지 않는다", () => {
    const model = buildReportedStrikeMap([
      ev({ id: "noise", lat: 25.1, lng: 51.3, title: "Oil prices rise after OPEC meeting" }),
      { ...ev({ id: "nocoord", lat: Number.NaN, lng: Number.NaN, title: "Missile strike reported" }) },
    ]);
    expect(model.regions).toEqual([]);
    expect(model.arcs).toEqual([]);
    expect(model.stats.events).toBe(0);
  });

  it("발사 원점 문법은 어느 지역에나 같다 — 수동태·피격 표현은 원점이 아니다", () => {
    expect(resolveOriginPlace("Missiles were launched from Iran toward Al Udeid air base")?.label).toBe("Iran");
    expect(resolveOriginPlace("Drones were launched from Iran at Kyiv")?.label).toBe("Iran");
    expect(resolveOriginPlace("Tel Aviv was attacked by drones overnight")).toBeNull();
    expect(resolveOriginPlace("텔아비브가 드론 공격을 받았다")).toBeNull();
    expect(resolveOriginPlace("이란이 미사일을 발사했다")?.label).toBe("Iran");
  });

  it("코드에 특정 국가 목록이 없다", () => {
    const src = readFileSync(new URL("./reportedStrikeMap.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/\b(iraq|iran|israel|ukraine|russia|taiwan|korea|hormuz|qatar)\b/i);
  });

  it("대권 호 보간은 양 끝점을 지나고 경도가 넘어가도 이어진다", () => {
    const arc = buildGreatCircleArc({ lat: 35, lng: 51 }, { lat: 39, lng: -77 }, 12);
    expect(arc.length).toBe(13);
    expect(arc[0]).toEqual([51, 35]);
    expect(arc[12]![1]).toBeCloseTo(39, 3);
    // 지구 반대편을 넘는 호도 끊기지 않고 12칸을 채운다
    expect(arc.every(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat))).toBe(true);
  });

  it("같은 입력이면 같은 결과(결정론적)", () => {
    const input: ReportedStrikeEvent[] = [
      ev({ id: "x", lat: 32.6546, lng: 51.668, title: "Airstrike on Isfahan" }),
    ];
    expect(buildReportedStrikeMap(input)).toEqual(buildReportedStrikeMap(input));
  });
});
