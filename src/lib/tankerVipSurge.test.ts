import { describe, expect, it } from "vitest";
import {
  TANKER_VIP_SURGE_REGIONS,
  classifyTankerVip,
  detectTankerVipSurges,
  regionForPoint,
  sameTankerVipSurgeList,
  type TankerVipSurgeInput,
} from "@/lib/tankerVipSurge";

let hexSeq = 0;

function plane(overrides: TankerVipSurgeInput): TankerVipSurgeInput {
  hexSeq += 1;
  const hex = overrides.hex ?? `ae${String(hexSeq).padStart(4, "0")}`;
  return {
    id: hex,
    hex,
    callsign: null,
    registration: null,
    type: null,
    category: null,
    lat: 26.5,
    lng: 54,
    altitude: 30000,
    onGround: false,
    dbFlags: 1,
    ...overrides,
  };
}

describe("classifyTankerVip — 공중급유기", () => {
  it.each([
    "KC135",
    "KC135R",
    "K35R",
    "KC46",
    "KC46A",
    "KC10",
    "KC767",
    "KC130",
    "KC30",
    "KC330",
    "A330",
    "A332",
    "A333",
    "MRTT",
    "A330MRTT",
    "IL78",
  ])("기종 %s는 급유기다", (type) => {
    expect(classifyTankerVip(plane({ type }))).toBe("tanker");
  });

  it.each(["LAGR11", "NCHO21", "GOLD31", "BLUE41", "SHELL51", "TEXAN61", "QID71", "HOBO81"])(
    "대표 급유기 콜사인 %s는 기종이 비어도 급유기다",
    (callsign) => {
      expect(classifyTankerVip(plane({ callsign }))).toBe("tanker");
    },
  );

  it("동맹 MRTT 전용 콜사인(TARTAN·MMF)도 급유기다", () => {
    for (const callsign of ["TARTAN11", "MMF01"]) {
      expect(classifyTankerVip(plane({ callsign }))).toBe("tanker");
    }
  });

  it("A330 계열에 붙은 RRR·ASY 콜사인은 급유기지만, 같은 콜사인의 C-17 수송기는 아니다", () => {
    expect(classifyTankerVip(plane({ type: "A332", callsign: "RRR2208" }))).toBe("tanker");
    expect(classifyTankerVip(plane({ type: "A332", callsign: "ASY123" }))).toBe("tanker");
    expect(classifyTankerVip(plane({ type: "C17", callsign: "RRR6246" }))).toBeNull();
    expect(classifyTankerVip(plane({ type: "C17", callsign: "ASY123" }))).toBeNull();
  });

  it("전투기 기종에 BLUE 콜사인이 붙어도 급유기로 세지 않는다", () => {
    expect(classifyTankerVip(plane({ type: "F16", callsign: "BLUE1" }))).toBeNull();
    expect(classifyTankerVip(plane({ type: "F15", callsign: "HOBO1" }))).toBeNull();
  });

  it("일반 여객기·수송기는 급유기가 아니다", () => {
    expect(classifyTankerVip(plane({ type: "A320", callsign: "KAL123" }))).toBeNull();
    expect(classifyTankerVip(plane({ type: "C17", callsign: "RCH2000" }))).toBeNull();
  });
});

describe("classifyTankerVip — VIP·정부기", () => {
  it.each(["SAM2", "SAM46", "EXEC12", "AF1", "AF2", "ZABEEL04", "QAF3", "JATAYU"])(
    "VIP 콜사인 %s는 VIP다",
    (callsign) => {
      expect(classifyTankerVip(plane({ callsign, type: null }))).toBe("vip");
    },
  );

  it.each(["VC25", "VC25A", "C32", "C32A", "C40", "C40B", "C37", "C37A", "E4B"])(
    "전용기 기종 %s는 RCH 콜사인이어도 VIP다",
    (type) => {
      expect(classifyTankerVip(plane({ type, callsign: "RCH1234" }))).toBe("vip");
    },
  );

  it("정부 전용 A330(ZABEEL)은 급유기보다 VIP를 먼저 본다", () => {
    expect(classifyTankerVip(plane({ type: "A332", callsign: "ZABEEL04" }))).toBe("vip");
  });

  it("GLF5·G550은 군·정부 등록일 때만 VIP다", () => {
    expect(classifyTankerVip(plane({ type: "GLF5", dbFlags: 1 }))).toBe("vip");
    expect(classifyTankerVip(plane({ type: "G550", dbFlags: 0, registration: "09-0540" }))).toBe(
      "vip",
    );
    expect(
      classifyTankerVip(plane({ type: "GLF5", dbFlags: null, bellingcatMilitary: true })),
    ).toBe("vip");
    expect(classifyTankerVip(plane({ type: "GLF5", dbFlags: 0, registration: "N123AB" }))).toBeNull();
    expect(classifyTankerVip(plane({ type: "G550", dbFlags: null }))).toBeNull();
  });

  it("일반 화물기 RCH 콜사인은 VIP가 아니다", () => {
    expect(classifyTankerVip(plane({ type: "C17", callsign: "RCH448" }))).toBeNull();
  });
});

describe("regionForPoint — 전략 권역", () => {
  it.each([
    ["gulf", 26.5, 54],
    ["red-sea", 16, 40],
    ["east-med", 34, 30],
    ["black-sea", 48, 35],
    ["korea", 37.5, 127],
    ["okinawa", 26, 128],
    ["guam", 13.5, 144.8],
  ])("%s 권역 안의 좌표를 찾는다", (id, lat, lng) => {
    expect(regionForPoint(lat, lng)?.id).toBe(id);
  });

  it("권역 밖(미국 본토 등)과 잘못된 좌표는 null이다", () => {
    expect(regionForPoint(39, -77)).toBeNull();
    expect(regionForPoint(Number.NaN, 54)).toBeNull();
    expect(regionForPoint(26.5, Number.POSITIVE_INFINITY)).toBeNull();
  });

  it("권역 경계는 위도 상한이 열린 구간이라 서로 겹치지 않는다", () => {
    // 오키나와·대만 상자 상한(32)과 한반도 상자 하한(32)이 맞닿는다
    expect(regionForPoint(31.999, 127)?.id).toBe("okinawa");
    expect(regionForPoint(32, 127)?.id).toBe("korea");
    expect(TANKER_VIP_SURGE_REGIONS.filter((r) => r.id === "korea")).toHaveLength(1);
  });
});

describe("detectTankerVipSurges — 권역별 집결", () => {
  it("빈 입력·미수신은 빈 목록이다", () => {
    expect(detectTankerVipSurges([])).toEqual([]);
    expect(detectTankerVipSurges(undefined)).toEqual([]);
    expect(detectTankerVipSurges(null)).toEqual([]);
  });

  it("급유기 3대가 한 권역에 모이면 집결이다", () => {
    const surges = detectTankerVipSurges([
      plane({ type: "KC135", callsign: "GOLD11", lat: 26.0, lng: 52.0 }),
      plane({ type: "K35R", callsign: "SHELL21", lat: 27.0, lng: 54.0 }),
      plane({ type: "KC46", callsign: "TEXAN31", lat: 28.0, lng: 56.0 }),
    ]);
    expect(surges).toHaveLength(1);
    expect(surges[0]).toMatchObject({
      regionId: "gulf",
      tankerCount: 3,
      vipCount: 0,
      totalCount: 3,
      triggers: ["tankers"],
    });
    expect(surges[0]!.aircraft.map((ac) => ac.callsign)).toEqual(["GOLD11", "SHELL21", "TEXAN31"]);
    expect(surges[0]!.aircraft.every((ac) => ac.kind === "tanker")).toBe(true);
  });

  it("급유기 2대는 아직 집결이 아니다", () => {
    expect(
      detectTankerVipSurges([
        plane({ type: "KC135", lat: 26, lng: 52 }),
        plane({ type: "KC46", lat: 27, lng: 54 }),
      ]),
    ).toEqual([]);
  });

  it("VIP 2대가 한 권역에 모이면 집결이다", () => {
    const surges = detectTankerVipSurges([
      plane({ type: "C32", callsign: "SAM2", lat: 34, lng: 31 }),
      plane({ type: "C40", callsign: "EXEC1", lat: 35, lng: 33 }),
    ]);
    expect(surges).toHaveLength(1);
    expect(surges[0]).toMatchObject({
      regionId: "east-med",
      tankerCount: 0,
      vipCount: 2,
      totalCount: 2,
      triggers: ["vip"],
    });
  });

  it("VIP 1대는 아직 집결이 아니다", () => {
    expect(
      detectTankerVipSurges([plane({ type: "C32", callsign: "SAM2", lat: 34, lng: 31 })]),
    ).toEqual([]);
  });

  it("급유기 2대와 VIP 2대가 함께 오면 합산 4대 조건도 붙는다", () => {
    const surges = detectTankerVipSurges([
      plane({ type: "KC135", lat: 26, lng: 52 }),
      plane({ type: "KC46", lat: 27, lng: 54 }),
      plane({ type: "C32", callsign: "SAM2", lat: 28, lng: 55 }),
      plane({ type: "C40", callsign: "SAM3", lat: 29, lng: 53 }),
    ]);
    expect(surges).toHaveLength(1);
    expect(surges[0]!.tankerCount).toBe(2);
    expect(surges[0]!.vipCount).toBe(2);
    expect(surges[0]!.totalCount).toBe(4);
    expect(surges[0]!.triggers).toEqual(["vip", "combined"]);
  });

  it("권역이 다르면 합치지 않는다", () => {
    expect(
      detectTankerVipSurges([
        plane({ type: "KC135", lat: 26, lng: 52 }),
        plane({ type: "KC135", lat: 34, lng: 31 }),
        plane({ type: "KC135", lat: 48, lng: 35 }),
      ]),
    ).toEqual([]);
  });

  it("여러 권역이 동시에 집결이면 큰 쪽부터 정렬한다", () => {
    const surges = detectTankerVipSurges([
      plane({ type: "C32", callsign: "SAM2", lat: 34, lng: 31 }),
      plane({ type: "C40", callsign: "SAM3", lat: 35, lng: 33 }),
      plane({ type: "KC135", callsign: "GOLD11", lat: 26, lng: 52 }),
      plane({ type: "KC135", callsign: "GOLD12", lat: 27, lng: 53 }),
      plane({ type: "KC46", callsign: "GOLD13", lat: 28, lng: 54 }),
      plane({ type: "KC46", callsign: "GOLD14", lat: 29, lng: 55 }),
    ]);
    expect(surges.map((s) => s.regionId)).toEqual(["gulf", "east-med"]);
    expect(surges[0]!.totalCount).toBe(4);
    expect(surges[0]!.triggers).toContain("tankers");
    expect(surges[1]!.totalCount).toBe(2);
  });

  it("미국 본토처럼 권역 밖에 급유기가 많아도 신호로 뽑지 않는다", () => {
    const surges = detectTankerVipSurges([
      plane({ type: "KC135", lat: 39, lng: -77 }),
      plane({ type: "KC135", lat: 40, lng: -75 }),
      plane({ type: "KC135", lat: 38, lng: -79 }),
      plane({ type: "KC46", lat: 41, lng: -73 }),
    ]);
    expect(surges).toEqual([]);
  });

  it("좌표가 없거나 잘못된 기체는 세지 않는다", () => {
    const surges = detectTankerVipSurges([
      plane({ type: "KC135", lat: 26, lng: 52 }),
      plane({ type: "KC135", lat: 27, lng: 53 }),
      plane({ type: "KC135", lat: undefined, lng: undefined }),
      plane({ type: "KC135", lat: Number.NaN, lng: 54 }),
      plane({ type: "KC135", lat: 200, lng: 54 }),
      plane({ type: "KC135", lat: 0, lng: 0 }),
    ]);
    expect(surges).toEqual([]);
  });

  it("지상에 있거나 고도 0인 기체는 뜬 기체가 아니라서 세지 않는다", () => {
    const surges = detectTankerVipSurges([
      plane({ type: "KC135", lat: 26, lng: 52 }),
      plane({ type: "KC135", lat: 27, lng: 53 }),
      plane({ type: "KC135", lat: 28, lng: 54, onGround: true }),
      plane({ type: "KC135", lat: 29, lng: 55, altitude: 0 }),
    ]);
    expect(surges).toEqual([]);
  });

  it("같은 기체(hex)가 여러 행으로 와도 한 번만 센다", () => {
    const surges = detectTankerVipSurges([
      plane({ hex: "ae0001", type: "KC135", lat: 26, lng: 52 }),
      plane({ hex: "ae0001", type: "KC135", lat: 26.1, lng: 52.1 }),
      plane({ hex: "ae0002", type: "KC135", lat: 27, lng: 53 }),
      plane({ hex: "ae0003", type: "KC135", lat: 28, lng: 54 }),
    ]);
    expect(surges).toHaveLength(1);
    expect(surges[0]!.tankerCount).toBe(3);
  });

  it("콜사인·등록번호가 없으면 hex로 기체를 보여 준다", () => {
    const surges = detectTankerVipSurges([
      plane({ hex: "ae0101", type: "KC135", lat: 26, lng: 52 }),
      plane({ hex: "ae0102", type: "KC135", lat: 27, lng: 53 }),
      plane({ hex: "ae0103", type: "KC135", lat: 28, lng: 54 }),
    ]);
    expect(surges[0]!.aircraft.map((ac) => ac.hex)).toEqual(["ae0101", "ae0102", "ae0103"]);
    expect(surges[0]!.aircraft[0]!.callsign).toBeNull();
  });

  it("같은 자료인데 새 배열이어도 sameTankerVipSurgeList는 같다고 본다", () => {
    const input = [
      plane({ hex: "ae0201", type: "KC135", callsign: "GOLD11", lat: 26, lng: 52 }),
      plane({ hex: "ae0202", type: "KC135", callsign: "GOLD12", lat: 27, lng: 53 }),
      plane({ hex: "ae0203", type: "KC135", callsign: "GOLD13", lat: 28, lng: 54 }),
    ];
    const first = detectTankerVipSurges(input);
    const second = detectTankerVipSurges(input.map((ac) => ({ ...ac })));
    expect(sameTankerVipSurgeList(first, second)).toBe(true);

    const changed = detectTankerVipSurges([
      ...input.slice(0, 2),
      plane({ hex: "ae0204", type: "KC46", callsign: "GOLD14", lat: 28, lng: 54 }),
    ]);
    expect(sameTankerVipSurgeList(first, changed)).toBe(false);
    expect(sameTankerVipSurgeList([], first)).toBe(false);
  });
});
