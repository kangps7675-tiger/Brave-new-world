import { describe, expect, it } from "vitest";
import { latLngToCell } from "h3-js";
import { DPRK_STRATEGIC_SITES, dprkSitesInText, inDprkRegion } from "@/data/dprkStrategicSites";
import {
  buildDprkOsintContext,
  classifyFieldGuidance,
  dprkCyberGroupsInText,
  dprkReconAircraftNear,
  dprkStrategicAssetActivity,
  isBorderLogisticsText,
  isDprkText,
  isMarketPriceText,
  nearestDprkSite,
  needsDprkContext,
  summarizeDprkPatterns,
  westSeaGpsJamming,
} from "./dprkOsint";
import type { MilitaryAircraft } from "@/data/geoTypes";

function plane(patch: Partial<MilitaryAircraft> = {}): MilitaryAircraft {
  return {
    id: "p", hex: "ae0001", callsign: "COBRA11", registration: null,
    lat: 37.9, lng: 127.0, altitude: 30000, altitudeGeom: null, groundSpeed: 400,
    indicatedAirspeed: null, trueAirspeed: null, mach: null, track: null, trackRate: null,
    roll: null, magHeading: null, trueHeading: null, baroRate: null, geomRate: null,
    squawk: null, emergency: null, type: "RC135S", category: null, dbFlags: null,
    windDirection: null, windSpeed: null, navAltitudeMcp: null, navHeading: null,
    navModes: null, seen: null, seenPos: null, rssi: null, acasAdvisory: null,
    timestamp: null,
    ...patch,
  };
}

describe("대북한 전략 거점 지명사전", () => {
  it("16곳이 넘고 모든 좌표가 북한·서해 NLL 권역 안에 있다", () => {
    expect(DPRK_STRATEGIC_SITES.length).toBeGreaterThanOrEqual(16);
    for (const site of DPRK_STRATEGIC_SITES) {
      expect(inDprkRegion(site.lat, site.lng), site.id).toBe(true);
      expect(site.precisionKm).toBeGreaterThan(0);
      expect(site.aliases.length).toBeGreaterThan(0);
      expect(site.sourceUrl.startsWith("https://"), site.id).toBe(true);
    }
    const ids = DPRK_STRATEGIC_SITES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("영변·풍계리·동창리·신포·마양도·순안·나진·남포·서해 NLL을 제목에서 잡는다", () => {
    expect(dprkSitesInText("Yongbyon enrichment site").map((s) => s.id)).toContain("yongbyon");
    expect(dprkSitesInText("Punggye-ri tunnel activity").map((s) => s.id)).toContain("punggye-ri");
    expect(dprkSitesInText("Tongchang-ri launch pad").map((s) => s.id)).toContain("sohae");
    expect(dprkSitesInText("Sinpo shipyard submarine").map((s) => s.id)).toContain("sinpo");
    expect(dprkSitesInText("Mayang-do SLBM test").map((s) => s.id)).toContain("mayang-do");
    expect(dprkSitesInText("Sunan airport launch").map((s) => s.id)).toContain("sunan");
    expect(dprkSitesInText("Rajin port container").map((s) => s.id)).toContain("rajin");
    expect(dprkSitesInText("Nampo port shipment").map((s) => s.id)).toContain("nampo");
    expect(dprkSitesInText("Northern Limit Line jamming").map((s) => s.id)).toContain("nll-west");
  });

  it("사건 좌표로 가장 가까운 거점을 찾는다", () => {
    expect(nearestDprkSite(37.66, 125.7)?.site.id).toBe("yeonpyeong");
    expect(nearestDprkSite(34.73, 36.72, 60)).toBeNull();
  });
});

describe("대북한 특화 컨텍스트", () => {
  it("북한 사안만 북한 컨텍스트를 필요로 한다", () => {
    expect(isDprkText("North Korea missile test")).toBe(true);
    expect(isDprkText("북한, 동해로 미사일 발사")).toBe(true);
    expect(isDprkText("Airstrike hits depot in Syria")).toBe(false);
    expect(needsDprkContext({ text: "Airstrike hits depot near Homs", lat: 34.73, lng: 36.72 })).toBe(false);
    expect(needsDprkContext({ text: "Missile launch reported", lat: 39.2, lng: 125.67 })).toBe(true);
  });

  it("한반도 주변 정찰기만 골라낸다", () => {
    const found = dprkReconAircraftNear([
      plane(),
      plane({ hex: "ae0002", callsign: "KAL123", type: "B77W" }),
      plane({ hex: "ae0003", callsign: "REACH1", type: "C17", lat: 30.0, lng: 120.0 }),
      plane({ hex: "ae0004", callsign: "RONIN1", type: "RQ4", lat: 38.5, lng: 128.0 }),
    ]);
    expect(found.map((row) => row.plane.hex).sort()).toEqual(["ae0001", "ae0004"]);
  });

  it("서해 NLL 권역 GPS 교란 셀을 센다", () => {
    const west = latLngToCell(37.7, 125.4, 4);
    const far = latLngToCell(31.0, 100.0, 4);
    const hit = westSeaGpsJamming([
      { hex: west, ratio: 0.31, level: "high", total: 40 },
      { hex: far, ratio: 0.5, level: "high", total: 40 },
    ]);
    expect(hit?.count).toBe(1);
    expect(hit?.worst?.hex).toBe(west);
    expect(westSeaGpsJamming(null)).toBeNull();
  });

  it("요약 문구는 항상 인과 미확인을 함께 적는다", () => {
    const ctx = buildDprkOsintContext({
      text: "North Korea fires ballistic missile from Sunan",
      lat: 39.2,
      lng: 125.67,
      aircraft: [plane()],
      heat: true,
    });
    expect(ctx.sites.map((s) => s.id)).toContain("sunan");
    expect(ctx.facts.some((f) => f.kind === "recon" && f.hit)).toBe(true);
    expect(ctx.facts.some((f) => f.kind === "heat" && f.hit)).toBe(true);
    expect(ctx.summaryKo).toContain("직접 인과는 미확인");
    expect(ctx.summaryEn).toContain("direct causal link is unconfirmed");
  });

  it("북한 연계 해킹 조직과 자금줄 보도를 잡는다", () => {
    const groups = dprkCyberGroupsInText("Lazarus group tied to crypto exchange heist in North Korea advisory");
    expect(groups.map((g) => g.id)).toEqual(["lazarus"]);
    const ctx = buildDprkOsintContext({
      text: "FBI and KISA advisory on Andariel crypto theft tied to North Korea",
      lat: NaN,
      lng: NaN,
    });
    const fact = ctx.facts.find((f) => f.kind === "cyber");
    expect(fact?.hit).toBe(true);
    expect(fact?.ko).toContain("안다리엘");
    expect(fact?.ko).toContain("직접 인과는 미확인");
  });

  it("오산·군산·평택·가데나·앤더슨 주변 정찰기·공중급유기·전략자산을 역추적한다", () => {
    const hits = dprkStrategicAssetActivity([
      plane({ hex: "ae1001", callsign: "DUDE11", type: "KC135R", lat: 37.15, lng: 127.0 }),
      plane({ hex: "ae1002", callsign: "CLOSEOUT", type: "KC46", lat: 36.0, lng: 126.7 }),
      plane({ hex: "ae1003", callsign: "TOPCAT", type: "B52H", lat: 13.6, lng: 144.9 }),
      plane({ hex: "ae1004", callsign: "KAL123", type: "B77W", lat: 37.1, lng: 127.0 }),
      plane({ hex: "ae1005", callsign: "REACH1", type: "C17", lat: 45.0, lng: 120.0 }),
    ]);
    expect(hits.map((row) => row.base.id).sort()).toEqual(["andersen", "gunsan", "osan"]);
    expect(hits.find((row) => row.base.id === "osan")?.kind).toBe("tanker");
    expect(hits.find((row) => row.base.id === "andersen")?.kind).toBe("strategic");
    const ctx = buildDprkOsintContext({
      text: "North Korea missile test",
      lat: 39.2,
      lng: 125.67,
      aircraft: [plane({ hex: "ae1001", callsign: "DUDE11", type: "KC135R", lat: 37.15, lng: 127.0 })],
    });
    expect(ctx.facts.some((f) => f.kind === "strategic" && f.hit)).toBe(true);
  });

  it("현지지도 군사·민생 비중과 북중 국경 물류·장마당 물가를 센다", () => {
    expect(classifyFieldGuidance("김정은 미사일 시험 현지지도")).toBe("military");
    expect(classifyFieldGuidance("김정은 지방공장 현지지도")).toBe("economy");
    expect(classifyFieldGuidance("김정은 현지지도")).toBeNull();
    expect(isBorderLogisticsText("단둥-신의주 국경 통관 화물 증가")).toBe(true);
    expect(isMarketPriceText("북한 장마당 쌀값 상승")).toBe(true);
    const summary = summarizeDprkPatterns([
      "김정은 미사일 현지지도",
      "김정은 시험발사 현지지도",
      "김정은 지방공장 건설 현지지도",
      "북한 장마당 쌀값 상승",
      "단둥 신의주 국경 물류 재개",
    ]);
    expect(summary.guidanceMilitary).toBe(2);
    expect(summary.guidanceEconomy).toBe(1);
    expect(summary.guidanceShare?.military).toBeCloseTo(0.67, 2);
    expect(summary.borderLogistics).toBe(1);
    expect(summary.marketPrice).toBe(1);
  });
});
