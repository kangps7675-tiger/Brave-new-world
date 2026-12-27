import { describe, expect, it } from "vitest";
import { nonMilitaryReason } from "@/lib/milAircraftSanity";
import { classifyAisVessel, isPlausibleMmsi } from "@/lib/aisVesselClass";

const base = { hex: "ae1234", callsign: null, registration: null, type: null, category: null, dbFlags: null, bellingcatMilitary: false };

describe("35차 점검: 군용기 레이어 잡음", () => {
  it("군용 근거 없는 여객기·경비행기는 뺀다", () => {
    expect(nonMilitaryReason({ ...base, hex: "8a0123", callsign: "GIA88", type: "B77W" })).toBe("airliner");
    expect(nonMilitaryReason({ ...base, hex: "780abc", callsign: "CSN3301", type: "B738" })).toBe("airliner");
    expect(nonMilitaryReason({ ...base, hex: "a1b2c3", type: "DA40" })).toBe("light-ga");
    expect(nonMilitaryReason({ ...base, hex: "a1b2c4", type: "C172" })).toBe("light-ga");
  });
  it("지상 송신기·가짜 식별번호는 근거가 있어도 뺀다", () => {
    expect(nonMilitaryReason({ ...base, callsign: "TWR", dbFlags: 1 })).toBe("ground-transmitter");
    expect(nonMilitaryReason({ ...base, hex: "000001", dbFlags: 1 })).toBe("bogus-hex");
    expect(nonMilitaryReason({ ...base, hex: "445566" })).toBe("bogus-hex");
  });
  it("군용 표시가 있는 여객기 파생형(MRTT·C-32)과 전투기는 남긴다", () => {
    expect(nonMilitaryReason({ ...base, callsign: "MMF201", type: "A332", dbFlags: 1 })).toBeNull();
    expect(nonMilitaryReason({ ...base, callsign: "SAM44", type: "B752", bellingcatMilitary: true })).toBeNull();
    expect(nonMilitaryReason({ ...base, callsign: "RHINO01", type: "F16" })).toBeNull();
    // 이력 표엔 dbFlags가 없다 — 형식만으로 여객기라 하지 않는다
    expect(nonMilitaryReason({ hex: "43c123", callsign: "RRR6543", registration: null, type: "A332" })).toBeNull();
  });
});

describe("35차 점검: 함정 레이어 잡음", () => {
  it("가짜 MMSI는 함정이 아니다", () => {
    expect(isPlausibleMmsi("200000000")).toBe(false);
    expect(isPlausibleMmsi("111111111")).toBe(false);
    expect(isPlausibleMmsi("369872000")).toBe(true);
    expect(classifyAisVessel({ shipType: 35, shipName: "USS X", mmsi: "200000000" })).toBe("other");
  });
  it("요트·화물선 선종이면 이름에 PLAN·CARRIER가 있어도 군함이 아니다", () => {
    expect(classifyAisVessel({ shipType: 37, shipName: "PLAN B" })).not.toBe("military");
    expect(classifyAisVessel({ shipType: 70, shipName: "HAGLAND CARRIER" })).not.toBe("military");
    expect(classifyAisVessel({ shipType: 60, shipName: "LADY ELIZABETH IV" })).not.toBe("military");
    expect(classifyAisVessel({ shipType: 35, shipName: "HAGLAND" })).toBe("military");
    expect(classifyAisVessel({ shipType: null, shipName: "USS ARLEIGH BURKE" })).toBe("military");
  });
});
