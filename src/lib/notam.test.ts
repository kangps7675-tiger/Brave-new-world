import { describe, expect, it } from "vitest";
import {
  compareAirspaceAlerts,
  dropExpiredAlerts,
  indexTfrGeometry,
  normalizeTfrAlerts,
  parseClockInZone,
  parseNasStatusXml,
  parseNasUpdateTime,
  parseNotamStamp,
  parseNotamWindow,
  parseTfrTitle,
  tfrCategoryLabel,
  type AirspaceAlert,
} from "@/lib/notam";

/** 실측 응답에서 그대로 가져온 시각. 테스트가 오늘 날짜에 흔들리지 않게 고정한다. */
const NOW = Date.parse("2026-12-07T02:34:30.000Z");

const TFR_LIST = [
  {
    notam_id: "6/1403",
    facility: "ZDC",
    state: "VA",
    type: "VIP",
    description:
      "MIDDLEBURG, VA, Sunday, December 6, 2026 through Monday, December 7, 2026 Local",
    mod_date: "12/06/2026 20:56:00",
    mod_abs_time: "202612062056",
    gid: "6/1403",
  },
  {
    notam_id: "6/1207",
    facility: "ZHU",
    state: "TX",
    type: "SECURITY",
    description:
      "U.S MEXICO BORDER, TX, Friday, December 4, 2026 through Saturday, November 13, 2027 UTC",
    mod_abs_time: "202612041729",
    gid: "6/1207",
  },
  {
    notam_id: "6/9001",
    facility: "ZFW",
    state: "TX",
    type: "SPECIAL",
    description: "DALLAS, TX",
    mod_abs_time: "202612011200",
    gid: "6/9001",
  },
  {
    notam_id: "5/6914",
    facility: "ZHU",
    state: "TX",
    type: "SECURITY",
    description: "South Padre Island, TX, Tuesday, May 6, 2025 Local",
    mod_abs_time: "202505062316",
    gid: "5/6914",
  },
  {
    notam_id: "6/9100",
    facility: "ZLA",
    state: "CA",
    type: "AIRSHOW",
    description: "RIVERSIDE, CA, Saturday, December 12, 2026 through Sunday, December 13, 2026 Local",
    mod_abs_time: "202612051010",
    gid: "6/9100",
  },
  { facility: "ZDC", type: "VIP", description: "번호 없는 줄" },
];

function square(lng: number, lat: number, size = 0.1): number[][][] {
  return [
    [
      [lng, lat],
      [lng + size, lat],
      [lng + size, lat + size],
      [lng, lat + size],
      [lng, lat],
    ],
  ];
}

const TFR_GEOMETRY = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      geometry: { type: "Polygon", coordinates: square(-77.7, 39.0) },
      properties: { NOTAM_KEY: "6/1403-1-FDC-F", CNS_LOCATION_ID: "ZDC", LEGAL: "VIP" },
    },
    {
      type: "Feature",
      geometry: { type: "Polygon", coordinates: square(-98.0, 26.0) },
      properties: { NOTAM_KEY: "6/1371-1-FDC-F", CNS_LOCATION_ID: "ZJX", LEGAL: "SECURITY" },
    },
    {
      type: "Feature",
      geometry: { type: "Polygon", coordinates: square(-98.2, 26.2) },
      properties: { NOTAM_KEY: "6/1371-1-FDC-F", CNS_LOCATION_ID: "ZJX", LEGAL: "SECURITY" },
    },
    {
      type: "Feature",
      geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] },
      properties: { NOTAM_KEY: "6/0000-1-FDC-F" },
    },
  ],
};

const NAS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<AIRPORT_STATUS_INFORMATION>
  <Update_Time>Mon Dec 7 02:34:30 2026 GMT</Update_Time>
  <Delay_type><Name>Ground Stop Programs</Name>
    <Ground_Stop_List>
      <Program><ARPT>CLT</ARPT><Reason>thunderstorms</Reason><End_Time>10:00 pm EST</End_Time></Program>
    </Ground_Stop_List>
  </Delay_type>
  <Delay_type><Name>Ground Delay Programs</Name>
    <Ground_Delay_List>
      <Ground_Delay><ARPT>ATL</ARPT><Reason>thunderstorms</Reason><Avg>1 hour and 24 minutes</Avg></Ground_Delay>
    </Ground_Delay_List>
  </Delay_type>
  <Delay_type><Name>Airport Closures</Name>
    <Airport_Closure_List>
      <Airport><ARPT>EWR</ARPT>
        <Reason>!EWR 12/036 EWR AD AP CLSD TO TRANSIENT GA ACFT 2612061221-2612070300</Reason>
        <Start>Dec 06 at 12:21 UTC.</Start><Reopen>Dec 07 at 03:00 UTC.</Reopen>
      </Airport>
      <Airport><ARPT>LAX</ARPT>
        <Reason>!LAX 05/277 LAX AD AP CLSD TO NON SKED TRANSIENT GA ACFT 2605271826-2705281600</Reason>
      </Airport>
    </Airport_Closure_List>
  </Delay_type>
</AIRPORT_STATUS_INFORMATION>`;

describe("parseTfrTitle — FAA TFR 설명에서 장소·날짜", () => {
  it("요일이 붙은 두 날짜 범위를 Local 표기와 함께 읽는다", () => {
    expect(
      parseTfrTitle(
        "MIDDLEBURG, VA, Sunday, December 6, 2026 through Monday, December 7, 2026 Local",
      ),
    ).toEqual({
      areaName: "MIDDLEBURG",
      state: "VA",
      startDate: "2026-12-06",
      endDate: "2026-12-07",
      dateZone: "local",
    });
  });

  it("UTC 표기를 구분한다", () => {
    const info = parseTfrTitle(
      "U.S MEXICO BORDER, TX, Friday, December 4, 2026 through Saturday, November 13, 2027 UTC",
    );
    expect(info.areaName).toBe("U.S MEXICO BORDER");
    expect(info.state).toBe("TX");
    expect(info.startDate).toBe("2026-12-04");
    expect(info.endDate).toBe("2027-11-13");
    expect(info.dateZone).toBe("UTC");
  });

  it("날짜가 없는 상설 TFR은 장소만 남고 날짜는 null", () => {
    const info = parseTfrTitle("DISNEY WORLD THEME PARK, ORLANDO, FL");
    expect(info).toEqual({
      areaName: "DISNEY WORLD THEME PARK, ORLANDO",
      state: "FL",
      startDate: null,
      endDate: null,
      dateZone: null,
    });
  });

  it("하루짜리는 시작·만료가 같은 날", () => {
    const info = parseTfrTitle("ANDERSEN AFB, GU, December 9, 2026 Local");
    expect(info.startDate).toBe("2026-12-09");
    expect(info.endDate).toBe("2026-12-09");
  });

  it("주 코드가 없으면 state 는 null 이고 장소는 그대로 남는다", () => {
    expect(parseTfrTitle("06 ZAB AZ, TX, December 4, 2026 UTC")).toMatchObject({
      areaName: "06 ZAB AZ",
      state: "TX",
    });
    expect(parseTfrTitle("U.S MEXICO BORDER")).toMatchObject({
      areaName: "U.S MEXICO BORDER",
      state: null,
    });
  });

  it("빈 문자열은 전부 null", () => {
    expect(parseTfrTitle("")).toEqual({
      areaName: null,
      state: null,
      startDate: null,
      endDate: null,
      dateZone: null,
    });
    expect(parseTfrTitle(null).areaName).toBeNull();
  });
});

describe("indexTfrGeometry — WFS 폴리곤", () => {
  it("NOTAM_KEY 앞부분으로 묶고 중심·반경을 계산한다", () => {
    const index = indexTfrGeometry(TFR_GEOMETRY);
    expect([...index.keys()].sort()).toEqual(["6/1371", "6/1403"]);

    const vip = index.get("6/1403");
    expect(vip?.geometry.type).toBe("Polygon");
    expect(vip?.lat).toBeCloseTo(39.05, 3);
    expect(vip?.lng).toBeCloseTo(-77.65, 3);
    expect(vip?.radiusNm).toBeGreaterThan(1);
    expect(vip?.radiusNm).toBeLessThan(10);
  });

  it("같은 NOTAM의 조각 두 개는 하나의 MultiPolygon 으로 합친다", () => {
    const merged = indexTfrGeometry(TFR_GEOMETRY).get("6/1371");
    expect(merged?.geometry.type).toBe("MultiPolygon");
    if (merged?.geometry.type === "MultiPolygon") {
      expect(merged.geometry.coordinates).toHaveLength(2);
    }
  });

  it("모르는 도형 타입·깨진 응답은 버린다", () => {
    const index = indexTfrGeometry(TFR_GEOMETRY);
    expect(index.has("6/0000")).toBe(false);
    expect(indexTfrGeometry(null).size).toBe(0);
    expect(indexTfrGeometry({ features: "nope" }).size).toBe(0);
  });
});

describe("normalizeTfrAlerts — 상태·도형·정렬 재료", () => {
  const alerts = normalizeTfrAlerts(TFR_LIST, indexTfrGeometry(TFR_GEOMETRY), NOW);

  it("번호가 없거나 중복인 줄은 버린다", () => {
    expect(alerts).toHaveLength(5);
    expect(new Set(alerts.map((a) => a.notamId)).size).toBe(5);
  });

  it("오늘 범위면 active, 도형이 있으면 좌표를 붙인다", () => {
    const vip = alerts.find((a) => a.notamId === "6/1403");
    expect(vip).toMatchObject({
      kind: "tfr",
      category: "VIP",
      categoryLabel: "VIP 이동",
      status: "active",
      timePrecision: "day",
      effectiveAt: "2026-12-06T00:00:00.000Z",
      expiresAt: "2026-12-07T23:59:59.000Z",
      source: "faa-tfr",
      sourceUrl: "https://tfr.faa.gov/tfr3/",
      updatedAt: "2026-12-06T20:56:00.000Z",
    });
    expect(vip?.area).toMatchObject({ name: "MIDDLEBURG", state: "VA", center: "ZDC" });
    expect(vip?.area.lat).toBeCloseTo(39.05, 3);
    expect(vip?.geometry?.type).toBe("Polygon");
  });

  it("날짜가 지난 TFR은 expired, 도형이 없으면 좌표 null", () => {
    const old = alerts.find((a) => a.notamId === "5/6914");
    expect(old?.status).toBe("expired");
    expect(old?.area.lat).toBeNull();
    expect(alerts.find((a) => a.notamId === "6/1207")?.status).toBe("active");
  });

  it("날짜가 없으면 standing, 미래면 upcoming", () => {
    expect(alerts.find((a) => a.notamId === "6/9001")?.status).toBe("standing");
    expect(alerts.find((a) => a.notamId === "6/9001")?.timePrecision).toBe("unknown");
    expect(alerts.find((a) => a.notamId === "6/9100")?.status).toBe("upcoming");
  });

  it("목록이 배열이 아니면 빈 배열", () => {
    expect(normalizeTfrAlerts({}, new Map(), NOW)).toEqual([]);
    expect(normalizeTfrAlerts(null, new Map(), NOW)).toEqual([]);
  });
});

describe("parseNotamStamp / parseNotamWindow", () => {
  it("YYYMMDDHHMM(UTC)을 ISO 로", () => {
    expect(parseNotamStamp("202612062056")).toBe("2026-12-06T20:56:00.000Z");
    expect(parseNotamStamp("nope")).toBeNull();
    expect(parseNotamStamp(null)).toBeNull();
  });

  it("NOTAM 원문 끝 유효기간을 분 단위로 읽는다", () => {
    expect(
      parseNotamWindow("!EWR 12/036 EWR AD AP CLSD TO TRANSIENT GA ACFT 2612061221-2612070300"),
    ).toEqual({ start: "2026-12-06T12:21:00.000Z", end: "2026-12-07T03:00:00.000Z" });
    expect(parseNotamWindow("!HNL 11/427 HNL AD AP CLSD TO V-22 VTOL")).toEqual({
      start: null,
      end: null,
    });
  });
});

describe("parseClockInZone — 날짜 없는 시각", () => {
  it("EST 시각을 문서 기준일로 해석한다", () => {
    expect(parseClockInZone("10:00 pm EST", "2026-12-07T02:34:30.000Z")).toBe(
      "2026-12-07T03:00:00.000Z",
    );
  });

  it("자정을 넘긴 시각은 이미 지난 시각이므로 다음 날로 민다", () => {
    expect(parseClockInZone("1:00 am UTC", "2026-12-07T20:00:00.000Z")).toBe(
      "2026-12-08T01:00:00.000Z",
    );
  });

  it("시간대·기준시각을 모르면 null", () => {
    expect(parseClockInZone("10:00 pm XYZ", "2026-12-07T02:34:30.000Z")).toBeNull();
    expect(parseClockInZone("10:00 pm EST", null)).toBeNull();
    expect(parseClockInZone(null, "2026-12-07T02:34:30.000Z")).toBeNull();
  });
});

describe("parseNasStatusXml — 공항 폐쇄·Ground Stop", () => {
  const alerts = parseNasStatusXml(NAS_XML, NOW);

  it("문서 갱신 시각을 읽는다", () => {
    expect(parseNasUpdateTime(NAS_XML)).toBe("2026-12-07T02:34:30.000Z");
  });

  it("Ground Stop 은 만료 시각까지 분 단위로 채운다", () => {
    const stop = alerts.find((a) => a.category === "ground-stop");
    expect(stop).toMatchObject({
      kind: "airport-status",
      categoryLabel: "Ground Stop (출발·도착 중지)",
      title: "Ground stop — CLT",
      effectiveAt: null,
      expiresAt: "2026-12-07T03:00:00.000Z",
      timePrecision: "minute",
      status: "active",
    });
    expect(stop?.summary).toBe("thunderstorms · until 10:00 pm EST");
  });

  it("폐쇄는 사유 원문에서 NOTAM 번호·유효기간을 뽑는다", () => {
    const ewr = alerts.find((a) => a.facility === "EWR");
    expect(ewr).toMatchObject({
      category: "airport-closure",
      notamId: "12/036",
      effectiveAt: "2026-12-06T12:21:00.000Z",
      expiresAt: "2026-12-07T03:00:00.000Z",
      timePrecision: "minute",
      status: "active",
    });
    expect(ewr?.summary).toContain("EWR AD AP CLSD");
  });

  it("운영 지연 프로그램은 공역 경보가 아니라 넣지 않는다", () => {
    expect(alerts.some((a) => /ATL/.test(a.title))).toBe(false);
    expect(alerts).toHaveLength(3);
  });

  it("유효기간이 지난 폐고지는 뺀다", () => {
    const expired = `<AIRPORT_STATUS_INFORMATION>
      <Update_Time>Mon Dec 7 02:34:30 2026 GMT</Update_Time>
      <Delay_type><Name>Airport Closures</Name><Airport_Closure_List>
        <Airport><ARPT>ORD</ARPT><Reason>!ORD 10/001 ORD AD AP CLSD 2610011200-2611011800</Reason></Airport>
      </Airport_Closure_List></Delay_type>
    </AIRPORT_STATUS_INFORMATION>`;
    expect(parseNasStatusXml(expired, NOW)).toEqual([]);
  });

  it("빈 문서·비문자열은 빈 배열", () => {
    expect(parseNasStatusXml("", NOW)).toEqual([]);
    expect(parseNasStatusXml("<AIRPORT_STATUS_INFORMATION/>", NOW)).toEqual([]);
  });
});

describe("dropExpiredAlerts / 정렬", () => {
  const make = (partial: Partial<AirspaceAlert>): AirspaceAlert => ({
    id: "x",
    kind: "tfr",
    category: "SECURITY",
    categoryLabel: "안보 구역",
    title: "t",
    summary: null,
    area: { name: null, state: null, center: null, lat: null, lng: null, radiusNm: null },
    geometry: null,
    effectiveAt: null,
    expiresAt: null,
    timePrecision: "unknown",
    status: "active",
    notamId: null,
    facility: null,
    source: "faa-tfr",
    sourceUrl: "https://tfr.faa.gov/tfr3/",
    updatedAt: null,
    ...partial,
  });

  it("expired 는 빼고 개수를 센다", () => {
    const result = dropExpiredAlerts([
      make({ id: "a", status: "active" }),
      make({ id: "b", status: "expired" }),
      make({ id: "c", status: "standing" }),
    ]);
    expect(result.droppedExpired).toBe(1);
    expect(result.alerts.map((a) => a.id)).toEqual(["a", "c"]);
  });

  it("active → upcoming → standing 순, 같은 상태면 발효일 늦은 것부터", () => {
    const alerts = [
      make({ id: "standing", status: "standing" }),
      make({ id: "upcoming", status: "upcoming", effectiveAt: "2026-12-12T00:00:00.000Z" }),
      make({ id: "active-early", status: "active", effectiveAt: "2026-12-06T00:00:00.000Z" }),
      make({ id: "active-late", status: "active", effectiveAt: "2026-12-07T00:00:00.000Z" }),
    ];
    expect(alerts.sort(compareAirspaceAlerts).map((a) => a.id)).toEqual([
      "active-late",
      "active-early",
      "upcoming",
      "standing",
    ]);
  });
});

describe("tfrCategoryLabel", () => {
  it("모르는 유형은 원문 코드를 그대로 쓴다", () => {
    expect(tfrCategoryLabel("HAZARDS")).toBe("위험 구역 (재난·화재·구조)");
    expect(tfrCategoryLabel("SPACE OPERATIONS")).toBe("우주 발사");
    expect(tfrCategoryLabel("NEW-TYPE")).toBe("NEW-TYPE");
  });
});
