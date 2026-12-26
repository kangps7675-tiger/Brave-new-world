import { describe, expect, it } from "vitest";
import {
  TANKER_VIP_SURGE_REGIONS,
  angularDiffDeg,
  classifyTankerVip,
  detectTankerVipSurges,
  headingOf,
  regionForPoint,
  sameTankerVipSurgeList,
  tankerVipContactLabel,
  tankerVipTypeLabel,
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

describe("전역 좌표 클러스터 — 고정 권역 밖 집결", () => {
  /** 플로리다 방면으로 모여드는 급유기 10대 — 미 남동부 반경 450 km 안, 같은 방향(85~95°) */
  function floridaConvergingTankers(count = 10) {
    const spots: Array<[number, number]> = [
      [30.5, -88.0],
      [33.0, -85.0],
      [29.0, -82.5],
      [31.0, -80.0],
      [34.0, -86.0],
      [28.5, -85.5],
      [32.0, -88.5],
      [30.0, -86.0],
      [33.5, -81.0],
      [27.5, -83.0],
      [31.5, -84.0],
      [29.5, -80.5],
    ];
    return spots.slice(0, count).map(([lat, lng], i) =>
      plane({
        hex: `ae${String(5000 + i).padStart(4, "0")}`,
        type: i % 2 === 0 ? "KC135" : "KC46",
        callsign: i === 0 ? "DECOR73" : null,
        registration: i === 0 ? null : `59-14${70 + i}`,
        lat,
        lng,
        track: 85 + (i % 5) * 2,
      }),
    );
  }

  it("플로리다형 급유기 10대가 한 방향으로 모이면 전역 클러스터로 잡는다", () => {
    const surges = detectTankerVipSurges(floridaConvergingTankers(10));
    expect(surges).toHaveLength(1);
    const surge = surges[0]!;
    expect(surge.detectionMode).toBe("global_cluster");
    expect(surge.regionId).toBe("global:us-southeast");
    expect(surge.regionName.ko).toBe("미국 남동부·플로리다");
    expect(surge.tankerCount).toBe(10);
    expect(surge.vipCount).toBe(0);
    expect(surge.triggers).toContain("tankers");
    expect(surge.headingObservedCount).toBe(10);
    expect(surge.headingConvergedCount).toBeGreaterThanOrEqual(8);
    expect(surge.headingConvergenceRatio).toBeGreaterThanOrEqual(0.6);
    expect(surge.dominantHeadingDeg).not.toBeNull();
    expect(surge.observedRadiusKm).toBeGreaterThan(0);
    expect(surge.observedRadiusKm).toBeLessThanOrEqual(700);
    expect(surge.center.lat).toBeGreaterThan(28);
    expect(surge.center.lat).toBeLessThan(34);
    expect(surge.center.lng).toBeGreaterThan(-89);
    expect(surge.center.lng).toBeLessThan(-80);
    // 콜사인·등록번호 둘 다 그대로 남는다
    expect(surge.aircraft.some((ac) => ac.callsign === "DECOR73")).toBe(true);
    expect(surge.aircraft.some((ac) => ac.registration?.startsWith("59-14"))).toBe(true);
  });

  it("평시 소수(5대)가 방향 없이 흩어져 있으면 전역 클러스터로 잡지 않는다", () => {
    const scattered = [
      plane({ type: "KC135", lat: 35.0, lng: -88.0 }),
      plane({ type: "KC135", lat: 37.0, lng: -85.0 }),
      plane({ type: "KC46", lat: 33.5, lng: -84.0 }),
      plane({ type: "KC46", lat: 36.0, lng: -81.0 }),
      plane({ type: "K35R", lat: 34.0, lng: -90.0 }),
    ];
    expect(detectTankerVipSurges(scattered)).toEqual([]);
  });

  it("같은 반경 안 4대가 같은 방향으로 수렴하면 전역 클러스터다", () => {
    const surges = detectTankerVipSurges([
      plane({ type: "KC135", lat: 30.0, lng: -87.0, track: 80 }),
      plane({ type: "KC135", lat: 31.0, lng: -85.5, track: 88 }),
      plane({ type: "KC46", lat: 29.5, lng: -85.0, track: 92 }),
      plane({ type: "KC46", lat: 32.0, lng: -83.5, track: 95 }),
    ]);
    expect(surges).toHaveLength(1);
    expect(surges[0]!.detectionMode).toBe("global_cluster");
    expect(surges[0]!.tankerCount).toBe(4);
    expect(surges[0]!.triggers).toContain("tankers_converging");
    expect(surges[0]!.triggers).not.toContain("tankers");
    expect(surges[0]!.dominantHeadingDeg).toBeGreaterThanOrEqual(75);
    expect(surges[0]!.dominantHeadingDeg).toBeLessThanOrEqual(100);
  });

  it("급유기 4대라도 방향을 아는 기체가 적으면 수렴으로 보지 않는다", () => {
    const surges = detectTankerVipSurges([
      plane({ type: "KC135", lat: 30.0, lng: -87.0, track: 90 }),
      plane({ type: "KC135", lat: 31.0, lng: -85.5 }),
      plane({ type: "KC46", lat: 29.5, lng: -85.0 }),
      plane({ type: "KC46", lat: 32.0, lng: -83.5 }),
    ]);
    expect(surges).toEqual([]);
  });

  it("급유기 4대가 방향보다 흩어져 있으면 수렴이 아니다", () => {
    const surges = detectTankerVipSurges([
      plane({ type: "KC135", lat: 30.0, lng: -87.0, track: 0 }),
      plane({ type: "KC135", lat: 31.0, lng: -85.5, track: 90 }),
      plane({ type: "KC46", lat: 29.5, lng: -85.0, track: 180 }),
      plane({ type: "KC46", lat: 32.0, lng: -83.5, track: 270 }),
    ]);
    expect(surges).toEqual([]);
  });

  it("방향 없이 급유기 6대 이상이면 더 엄격한 전역 문턱(6대)으로 잡는다", () => {
    const spots: Array<[number, number]> = [
      [30.0, -87.0],
      [31.2, -86.0],
      [32.4, -84.5],
      [29.4, -84.0],
      [33.0, -82.5],
      [28.6, -82.0],
    ];
    const surges = detectTankerVipSurges(
      spots.map(([lat, lng], i) =>
        plane({ hex: `ae${7000 + i}`, type: i % 2 ? "KC46" : "KC135", lat, lng }),
      ),
    );
    expect(surges).toHaveLength(1);
    expect(surges[0]!.detectionMode).toBe("global_cluster");
    expect(surges[0]!.tankerCount).toBe(6);
    expect(surges[0]!.triggers).toEqual(["tankers"]);
    expect(surges[0]!.dominantHeadingDeg).toBeNull();
  });

  it("전역 VIP는 2대가 아니라 3대부터 집결로 본다", () => {
    const two = detectTankerVipSurges([
      plane({ type: "C32", callsign: "SAM2", lat: 38.8, lng: -76.9 }),
      plane({ type: "C40", callsign: "EXEC1", lat: 39.5, lng: -75.0 }),
    ]);
    expect(two).toEqual([]);
    const three = detectTankerVipSurges([
      plane({ type: "C32", callsign: "SAM2", lat: 38.8, lng: -76.9 }),
      plane({ type: "C40", callsign: "EXEC1", lat: 39.5, lng: -75.0 }),
      plane({ type: "C37", callsign: "SAM3", lat: 37.5, lng: -79.0 }),
    ]);
    expect(three).toHaveLength(1);
    expect(three[0]!.detectionMode).toBe("global_cluster");
    expect(three[0]!.vipCount).toBe(3);
    expect(three[0]!.triggers).toEqual(["vip"]);
  });

  it("전략 권역 안 기체는 전역 클러스터에 다시 세지 않는다", () => {
    // 걸프 권역 안 2대(전략 문턱 3대 미만)와 권역 밖 4대 같은 방향 수렴
    const surges = detectTankerVipSurges([
      plane({ type: "KC135", lat: 26.0, lng: 52.0, track: 90 }),
      plane({ type: "KC135", lat: 27.0, lng: 54.0, track: 90 }),
      plane({ type: "KC135", lat: 30.0, lng: -87.0, track: 85 }),
      plane({ type: "KC135", lat: 31.0, lng: -85.5, track: 88 }),
      plane({ type: "KC46", lat: 29.5, lng: -85.0, track: 92 }),
      plane({ type: "KC46", lat: 32.0, lng: -83.5, track: 95 }),
    ]);
    expect(surges).toHaveLength(1);
    expect(surges[0]!.detectionMode).toBe("global_cluster");
    expect(surges[0]!.tankerCount).toBe(4);
  });

  it("여러 전역 클러스터가 떨어져 있으면 각각 따로 센다", () => {
    const surges = detectTankerVipSurges([
      // 미국 남동부 6대
      plane({ type: "KC135", lat: 30.0, lng: -87.0 }),
      plane({ type: "KC135", lat: 31.2, lng: -86.0 }),
      plane({ type: "KC46", lat: 32.4, lng: -84.5 }),
      plane({ type: "KC46", lat: 29.4, lng: -84.0 }),
      plane({ type: "KC135", lat: 33.0, lng: -82.5 }),
      plane({ type: "KC135", lat: 28.6, lng: -82.0 }),
      // 인도양 6대(반경 700 km 안, 남동부와 수천 km 떨어짐)
      plane({ type: "KC135", lat: -10.0, lng: 75.0 }),
      plane({ type: "KC135", lat: -9.0, lng: 76.0 }),
      plane({ type: "KC46", lat: -11.0, lng: 77.0 }),
      plane({ type: "KC46", lat: -12.0, lng: 74.0 }),
      plane({ type: "KC135", lat: -8.0, lng: 74.0 }),
      plane({ type: "KC135", lat: -10.5, lng: 78.0 }),
    ]);
    expect(surges).toHaveLength(2);
    expect(surges.every((s) => s.detectionMode === "global_cluster")).toBe(true);
    expect(surges.map((s) => s.regionId).sort()).toEqual([
      "global:indian-ocean",
      "global:us-southeast",
    ]);
    expect(surges.every((s) => s.tankerCount === 6)).toBe(true);
  });
});

describe("라벨·기종 표기", () => {
  it("콜사인이 있으면 콜사인, 없으면 reg: 등록번호, 그것도 없으면 hex", () => {
    expect(tankerVipContactLabel({ callsign: "DECOR73", registration: "59-1476", hex: "ae1234" })).toBe(
      "DECOR73",
    );
    expect(tankerVipContactLabel({ callsign: null, registration: "59-1476", hex: "ae1234" })).toBe(
      "reg: 59-1476",
    );
    expect(tankerVipContactLabel({ callsign: " ", registration: null, hex: "ae1234" })).toBe("AE1234");
  });

  it.each([
    ["KC135", "KC-135"],
    ["K35R", "KC-135"],
    ["KC46", "KC-46"],
    ["KC46A", "KC-46"],
    ["A332", "A330 MRTT"],
    ["A330", "A330 MRTT"],
    ["KC10", "KC-10"],
    ["C32", "C-32"],
    ["", null],
    [null, null],
  ])("기종 %s는 %s로 적는다", (raw, label) => {
    expect(tankerVipTypeLabel(raw)).toBe(label);
  });

  it("침로는 track → trueHeading → magHeading 순으로 읽고 0~359로 맞춘다", () => {
    expect(headingOf({ track: 370 })).toBe(10);
    expect(headingOf({ track: -10 })).toBe(350);
    expect(headingOf({ track: null, trueHeading: 45, magHeading: 50 })).toBe(45);
    expect(headingOf({})).toBeNull();
    expect(angularDiffDeg(350, 10)).toBe(20);
    expect(angularDiffDeg(10, 200)).toBe(170);
  });
});
