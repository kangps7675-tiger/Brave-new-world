import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  BGP_FOCUS,
  ECON_GENRE_FOCUS,
  EU_GAS_FOCUS,
  POWER_FOCUS,
  bgpFocusForCountry,
  facilityFocusForSignalId,
  powerFocusForMarket,
} from "@/lib/facilityFocus";
import { GROUND_FACILITIES } from "@/data/groundFacilities";

type CableLanding = { i: string; n: string; la: number; ln: number };

function cableLandings(): CableLanding[] {
  const raw = readFileSync("public/data/lite/cable-landings.json.gz");
  return JSON.parse(gunzipSync(raw).toString("utf8")) as CableLanding[];
}

describe("facilityFocus — 전력·BGP·가스 초점은 실제 시설 좌표", () => {
  it("전력 도매가 초점 두 곳은 이름·출처가 있는 실제 발전소다", () => {
    expect(POWER_FOCUS.uk).toMatchObject({ lat: 52.2145, lng: 1.6189, nameKo: "사이즈웰 B 원전" });
    expect(POWER_FOCUS.de).toMatchObject({ lat: 51.0375, lng: 6.6161, nameKo: "노이라트 발전소" });
    expect(powerFocusForMarket("uk")).toBe(POWER_FOCUS.uk);
    expect(powerFocusForMarket("de")).toBe(POWER_FOCUS.de);
    expect(powerFocusForMarket("fr")).toBeNull();
    expect(powerFocusForMarket(null)).toBeNull();
  });

  it("BGP 감시 6개국 초점은 모두 유효한 실제 통신 거점 좌표다", () => {
    const codes = Object.keys(BGP_FOCUS).sort();
    expect(codes).toEqual(["IL", "IR", "PS", "RU", "TW", "UA"]);
    for (const f of Object.values(BGP_FOCUS)) {
      expect(Number.isFinite(f.lat)).toBe(true);
      expect(Number.isFinite(f.lng)).toBe(true);
      expect(Math.abs(f.lat)).toBeLessThanOrEqual(85);
      expect(Math.abs(f.lng)).toBeLessThanOrEqual(180);
      expect(f.nameKo.trim().length).toBeGreaterThan(0);
      expect(f.source.trim().length).toBeGreaterThan(0);
    }
    expect(bgpFocusForCountry("ua")).toBe(BGP_FOCUS.UA);
    expect(bgpFocusForCountry("RU")).toBe(BGP_FOCUS.RU);
    expect(bgpFocusForCountry("US")).toBeNull();
  });

  it("EU 가스 저장고 초점은 레덴 가스 저장고(독일)다", () => {
    expect(EU_GAS_FOCUS.nameKo).toBe("레덴 가스 저장고");
    expect(EU_GAS_FOCUS.lat).toBeCloseTo(52.6157, 3);
    expect(EU_GAS_FOCUS.lng).toBeCloseTo(8.4925, 3);
  });

  it("거시 브리핑 경제 장르 초점은 거래소·중앙은행·핵심 시설로 박혀 있다", () => {
    expect(ECON_GENRE_FOCUS.markets).toMatchObject({ lat: 40.7069, lng: -74.0111, nameKo: "뉴욕증권거래소 (NYSE)" });
    expect(ECON_GENRE_FOCUS.macro).toMatchObject({ lat: 38.8921, lng: -77.044 });
    expect(ECON_GENRE_FOCUS.macro.nameEn).toContain("Federal Reserve");
    expect(ECON_GENRE_FOCUS.chips).toMatchObject({ lat: 24.788, lng: 120.997 });
    expect(ECON_GENRE_FOCUS.infra.nameEn).toContain("subsea cable landing");
    expect(ECON_GENRE_FOCUS.auto.nameEn).toContain("Ulsan");
    expect(ECON_GENRE_FOCUS.tech.nameEn).toContain("Apple Park");
    // 예전 도시 중심 좌표가 남아 있지 않다
    expect(ECON_GENRE_FOCUS.markets).not.toMatchObject({ lat: 40.75, lng: -74.0 });
    expect(ECON_GENRE_FOCUS.macro).not.toMatchObject({ lat: 38.9, lng: -77.04 });
  });

  it("선행신호 id 로 시설 초점을 찾는다 — 전력·EU 가스만, 해협은 null(해협 주체 좌표 유지)", () => {
    expect(facilityFocusForSignalId("power:uk")).toBe(POWER_FOCUS.uk);
    expect(facilityFocusForSignalId("power:de")).toBe(POWER_FOCUS.de);
    expect(facilityFocusForSignalId("energy:eu-gas")).toBe(EU_GAS_FOCUS);
    expect(facilityFocusForSignalId("chokepoint:choke-hormuz")).toBeNull();
    expect(facilityFocusForSignalId("frontline:1")).toBeNull();
    expect(facilityFocusForSignalId(null)).toBeNull();
  });
});

describe("facilityFocus — 저장소에 검증된 좌표와 맞물린다", () => {
  it("영국 사이즈웰 B·독일 노이라트·레덴은 지상 시설 3D 목록에 있다", () => {
    const byId = new Map(GROUND_FACILITIES.map((f) => [f.id, f]));
    const sizewell = byId.get("npp:sizewell-b");
    expect(sizewell).toBeDefined();
    expect(sizewell!.lat).toBe(POWER_FOCUS.uk.lat);
    expect(sizewell!.lng).toBe(POWER_FOCUS.uk.lng);

    const neurath = byId.get("grid:neurath-power");
    expect(neurath).toBeDefined();
    expect(neurath!.kind).toBe("power");
    expect(neurath!.lat).toBe(POWER_FOCUS.de.lat);
    expect(neurath!.lng).toBe(POWER_FOCUS.de.lng);

    const rehden = byId.get("grid:rehden-gas-storage");
    expect(rehden).toBeDefined();
    expect(rehden!.kind).toBe("energy");
    expect(rehden!.lat).toBe(EU_GAS_FOCUS.lat);
    expect(rehden!.lng).toBe(EU_GAS_FOCUS.lng);
  });

  it("해저케이블 육양지 좌표는 public/data/lite/cable-landings.json.gz 와 같다", () => {
    const landings = cableLandings();
    const tw = landings.find((x) => x.i === "cable-landing-toucheng-taiwan");
    const il = landings.find((x) => x.i === "cable-landing-tel-aviv-israel");
    const sg = landings.find((x) => x.i === "cable-landing-changi-south-singapore");
    expect(tw).toBeDefined();
    expect(tw!.la).toBe(BGP_FOCUS.TW.lat);
    expect(tw!.ln).toBe(BGP_FOCUS.TW.lng);
    expect(il).toBeDefined();
    expect(il!.la).toBe(BGP_FOCUS.IL.lat);
    expect(il!.ln).toBe(BGP_FOCUS.IL.lng);
    expect(sg).toBeDefined();
    expect(sg!.la).toBe(ECON_GENRE_FOCUS.infra.lat);
    expect(sg!.ln).toBe(ECON_GENRE_FOCUS.infra.lng);
  });

  it("TSMC 신주 좌표는 지상 시설 3D 목록의 반도체 팹과 같다", () => {
    const fab = GROUND_FACILITIES.find((f) => f.id === "cn-node:tsmc");
    expect(fab).toBeDefined();
    expect(fab!.lat).toBe(ECON_GENRE_FOCUS.chips.lat);
    expect(fab!.lng).toBe(ECON_GENRE_FOCUS.chips.lng);
  });
});
