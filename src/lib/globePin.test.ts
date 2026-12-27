import { beforeEach, describe, expect, it } from "vitest";
import type { FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import {
  OBSERVE_INFRA_PIN_KINDS,
  __resetGlobePinForTests,
  clearGlobePin,
  getGlobePin,
  globePinFromFirmsFire,
  globePinFromGpsJamCell,
  globePinFromMilitaryAircraft,
  globePinFromStaticPoint,
  isPinnableInfraKind,
  setGlobePin,
  subscribeGlobePin,
} from "@/lib/globePin";

const FIRE: FirmsFire = {
  id: "f1",
  lat: 48.2,
  lng: 37.5,
  frp: 12.4,
  brightness: null,
  confidence: "high",
  acqDate: "2026-12-27",
  acqTime: "0612",
  satellite: "VIIRS",
  daynight: "D",
};

const MIL = {
  id: "ae1234",
  hex: "ae1234",
  callsign: "RCH123",
  registration: null,
  lat: 35.1,
  lng: 129.0,
  altitude: 31000,
  groundSpeed: 420,
  squawk: "1234",
  type: "C-17",
} as unknown as MilitaryAircraft;

describe("globePin — 인프라·신호 점 클릭 핀", () => {
  it("관측창 11개 범례의 인프라 정적 종류(+대형 댐)만 핀 대상이다", () => {
    expect(isPinnableInfraKind("oil-refinery")).toBe(true);
    expect(isPinnableInfraKind("dam")).toBe(true);
    expect(isPinnableInfraKind("lng-terminal")).toBe(true);
    expect(isPinnableInfraKind("ai-data-center")).toBe(true);
    expect(isPinnableInfraKind("internet-exchange")).toBe(true);
    expect(isPinnableInfraKind("gem-coal-plant")).toBe(true);
    expect(isPinnableInfraKind("gem-hydro")).toBe(true);
    // 범례 11개 밖의 다른 점은 기존 동작(공항·항구·해협 등)을 그대로 둔다
    expect(isPinnableInfraKind("airport")).toBe(false);
    expect(isPinnableInfraKind("port")).toBe(false);
    expect(isPinnableInfraKind("chokepoint")).toBe(false);
    expect([...OBSERVE_INFRA_PIN_KINDS].length).toBe(13);
  });

  it("정유시설은 실제 이름·종류·사실·출처로 핀을 만든다(지어낸 값 없음)", () => {
    const pin = globePinFromStaticPoint(
      {
        id: "r1",
        kind: "oil-refinery",
        name: "RPL Jamnagar Refinery",
        lat: 22.35,
        lng: 69.75,
        meta: { country: "IND", capacityBpd: 1240000 },
      },
      "ko",
    );
    expect(pin.category).toBe("infra");
    expect(pin.title).toBe("RPL Jamnagar Refinery");
    expect(pin.detail).toContain("정유공장");
    expect(pin.facts.join(" ")).toContain("공습·가동 중단");
    expect(pin.facts.join(" ")).toContain("1,240,000");
    expect(pin.source).toContain("Climate TRACE");
    expect(pin.lat).toBe(22.35);
    expect(pin.lng).toBe(69.75);
  });

  it("LNG 터미널 같은 일반 인프라는 종류·국가와 있는 메타만 싣는다", () => {
    const pin = globePinFromStaticPoint(
      { id: "l1", kind: "lng-terminal", name: "Sabine Pass", lat: 29.7, lng: -93.87, meta: { country: "USA" } },
      "ko",
    );
    expect(pin.title).toBe("Sabine Pass");
    expect(pin.detail).toContain("액화가스 터미널");
    expect(pin.facts.join(" ")).toContain("미국");
    expect(pin.source).toBeUndefined();
  });

  it("FIRMS 화재·군용기·GPS 교란 셀은 신호 핀으로 만든다", () => {
    const fire = globePinFromFirmsFire(FIRE, "ko");
    expect(fire.category).toBe("signal");
    expect(fire.id).toBe("firms:f1");
    expect(fire.facts.join(" ")).toContain("FRP 12 MW");
    expect(fire.facts.join(" ")).toContain("관측 2026-12-27 0612");

    const mil = globePinFromMilitaryAircraft(MIL, "ko");
    expect(mil.category).toBe("signal");
    expect(mil.title).toBe("RCH123");
    expect(mil.facts).toContain("C-17");
    expect(mil.facts).toContain("31000 ft");

    const jam = globePinFromGpsJamCell(
      { hex: "8831", name: "흑해 서부", level: "high", ratio: 0.22, total: 50, center: { lat: 43, lng: 31 } },
      "ko",
    );
    expect(jam.category).toBe("signal");
    expect(jam.title).toBe("흑해 서부");
    expect(jam.facts.join(" ")).toContain("22%");
  });
});

describe("globePin 저장소 — 하나만 유지, ESC·닫기로 해제", () => {
  beforeEach(() => __resetGlobePinForTests());

  it("새 점을 누르면 핀이 그 자리로 옮겨 가고, 구독자가 알림을 받는다", () => {
    let hits = 0;
    const off = subscribeGlobePin(() => {
      hits += 1;
    });
    setGlobePin(globePinFromFirmsFire(FIRE, "ko"));
    expect(getGlobePin()?.id).toBe("firms:f1");
    expect(hits).toBe(1);
    // 같은 점을 다시 눌러도 알리지 않는다
    setGlobePin(globePinFromFirmsFire(FIRE, "ko"));
    expect(hits).toBe(1);
    setGlobePin(globePinFromMilitaryAircraft(MIL, "ko"));
    expect(getGlobePin()?.id).toBe("mil:ae1234");
    expect(hits).toBe(2);
    clearGlobePin();
    expect(getGlobePin()).toBeNull();
    expect(hits).toBe(3);
    off();
  });

  it("좌표가 없는 핀은 꽂지 않는다", () => {
    setGlobePin({ id: "x", lat: Number.NaN, lng: 0, title: "x", detail: "", category: "signal", facts: [] });
    expect(getGlobePin()).toBeNull();
  });
});
