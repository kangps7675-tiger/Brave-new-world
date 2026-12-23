import { describe, expect, it } from "vitest";
import {
  BEFORE_DAYS,
  GIBS_DATA_PRESENT_HEADER,
  GIBS_LAYER_MODIS,
  GIBS_LAYER_VIIRS_NOAA20,
  SNAPSHOT_HALF_SPAN_KM,
  VIIRS_NOAA20_FIRST_DAY,
  addUtcDays,
  bboxAround,
  buildSatelliteSnapshots,
  copernicusBrowserUrl,
  copernicusZoom,
  gibsSnapshotUrl,
  hasDailyTrueColor,
  parseGibsDataPresent,
  probeGibsDataPresent,
  toUtcDay,
  trueColorLayerForDay,
} from "@/lib/satelliteSnapshot";

const NOW = Date.parse("2026-12-07T08:27:25.000Z");

/** [서,남,동,북] → WVS GetSnapshot의 BBOX 값(위도 우선 minLat,minLon,maxLat,maxLon) */
function wvsBbox([west, south, east, north]: [number, number, number, number]): string {
  return [south, west, north, east].join(",");
}

describe("bboxAround", () => {
  it("사건 지점을 가운데 두고 남북으로 일정한 km 를 잡는다", () => {
    const [west, south, east, north] = bboxAround(35, 129, 15);
    expect(south).toBeCloseTo(35 - 15 / 110.574, 4);
    expect(north).toBeCloseTo(35 + 15 / 110.574, 4);
    expect((west + east) / 2).toBeCloseTo(129, 4);
    expect(west).toBeLessThan(east);
    expect(south).toBeLessThan(north);
  });

  it("경도 폭은 위도가 높을수록 넓어진다 (같은 km 를 담으려면)", () => {
    const equator = bboxAround(0, 0, 15);
    const polar = bboxAround(70, 0, 15);
    const equatorWidth = equator[2] - equator[0];
    const polarWidth = polar[2] - polar[0];
    expect(polarWidth).toBeGreaterThan(equatorWidth * 2);
  });

  it("날짜변경선을 넘으면 상자를 180도에서 자른다", () => {
    const [west, , east] = bboxAround(0, 179.9, 15);
    expect(east).toBeLessThanOrEqual(180);
    expect(west).toBeLessThan(180);
    expect(east).toBeGreaterThan(west);
  });

  it("상자는 [서, 남, 동, 북] 순서로 돌려준다 (GIBS에 넣을 때 URL 쪽에서 위도 우선으로 바꾼다)", () => {
    const [west, south, east, north] = bboxAround(48.5, 37.5, 15);
    expect(west).toBeLessThan(east);
    expect(south).toBeLessThan(north);
    expect(west).toBeCloseTo(37.5, 0);
    expect(south).toBeCloseTo(48.5, 0);
  });

  it("극점에서도 폭이 0이 되거나 위도가 90을 넘지 않는다", () => {
    const [west, south, east, north] = bboxAround(89.95, 0, 15);
    expect(west).toBe(-180);
    expect(east).toBe(180);
    expect(north).toBeLessThanOrEqual(89.9);
    expect(south).toBeLessThanOrEqual(north);
  });

  it("값이 없는 반경은 기본값으로 돌아간다", () => {
    expect(bboxAround(35, 129, Number.NaN)).toEqual(bboxAround(35, 129, SNAPSHOT_HALF_SPAN_KM));
    expect(bboxAround(35, 129, -5)).toEqual(bboxAround(35, 129, SNAPSHOT_HALF_SPAN_KM));
  });
});

describe("날짜 계산", () => {
  it("UTC 날짜로 자른다 — 한국 시각 07시는 전날 UTC다", () => {
    expect(toUtcDay(Date.parse("2026-12-07T07:00:00+09:00"))).toBe("2026-12-06");
  });

  it("일수 더하기는 월·연 경계를 넘는다", () => {
    expect(addUtcDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addUtcDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(addUtcDays("2026-12-07", -BEFORE_DAYS)).toBe("2026-12-05");
  });
});

describe("buildSatelliteSnapshots", () => {
  it("전은 사건일 −2일, 후는 사건일이다", () => {
    const s = buildSatelliteSnapshots({
      lat: 48.5,
      lng: 37.5,
      occurredAt: "2026-12-06T21:10:00.000Z",
      now: NOW,
    });
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    expect(s.afterDate).toBe("2026-12-06");
    expect(s.beforeDate).toBe(addUtcDays("2026-12-06", -BEFORE_DAYS));
    expect(s.bbox).toHaveLength(4);
    expect(s.dailyTrueColorAvailable).toBe(true);
  });

  it("사건일이 오늘보다 뒤면 오늘에서 멈춘다 (미래 장면 없음)", () => {
    const s = buildSatelliteSnapshots({
      lat: 33.3,
      lng: 44.4,
      occurredAt: "2027-03-01T00:00:00.000Z",
      now: NOW,
    });
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    expect(s.afterDate).toBe("2026-12-07");
    expect(s.beforeDate).toBe("2026-12-05");
    expect(Date.parse(`${s.afterDate}T00:00:00.000Z`)).toBeLessThanOrEqual(
      Date.parse("2026-12-07T00:00:00.000Z"),
    );
  });

  it("오늘 사건이면 전은 이틀 전, 후는 오늘이다 (둘은 겹치지 않는다)", () => {
    const s = buildSatelliteSnapshots({ lat: 35, lng: 129, occurredAt: NOW, now: NOW });
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    expect(s.afterDate).toBe("2026-12-07");
    expect(s.beforeDate).toBe("2026-12-05");
    expect(s.beforeDate < s.afterDate).toBe(true);
  });

  it("epoch ms 와 Date 입력도 같은 결과를 준다", () => {
    const ms = Date.parse("2026-11-20T12:00:00.000Z");
    const a = buildSatelliteSnapshots({ lat: 10, lng: 20, occurredAt: ms, now: NOW });
    const b = buildSatelliteSnapshots({ lat: 10, lng: 20, occurredAt: new Date(ms), now: NOW });
    expect(a).toMatchObject({ ok: true });
    expect(b).toMatchObject({ ok: true });
    if (!a.ok || !b.ok) return;
    expect(a.afterUrl).toBe(b.afterUrl);
    expect(a.beforeDate).toBe(b.beforeDate);
  });

  it("좌표가 없거나 범위를 벗어나면 ok:false 다", () => {
    const bad = [
      { lat: Number.NaN, lng: 129 },
      { lat: 35, lng: Number.POSITIVE_INFINITY },
      { lat: 91, lng: 129 },
      { lat: 35, lng: 181 },
    ];
    for (const coords of bad) {
      expect(buildSatelliteSnapshots({ ...coords, occurredAt: NOW, now: NOW })).toEqual({
        ok: false,
        reason: "invalid-coordinates",
      });
    }
  });

  it("시각을 읽을 수 없으면 ok:false 다", () => {
    expect(buildSatelliteSnapshots({ lat: 35, lng: 129, occurredAt: "not-a-date", now: NOW })).toEqual({
      ok: false,
      reason: "invalid-time",
    });
    expect(buildSatelliteSnapshots({ lat: 35, lng: 129, occurredAt: Number.NaN, now: NOW })).toEqual({
      ok: false,
      reason: "invalid-time",
    });
  });

  it("2000년 이전 사건은 일별 트루컬러가 없다고 표시한다", () => {
    const s = buildSatelliteSnapshots({
      lat: 44.8,
      lng: 20.5,
      occurredAt: "1999-03-24T00:00:00.000Z",
      now: NOW,
    });
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    expect(s.dailyTrueColorAvailable).toBe(false);
    expect(hasDailyTrueColor(s.afterDate)).toBe(false);
  });
});

describe("GIBS 스냅샷 URL", () => {
  it("GetSnapshot · 레이어 · 날짜 · bbox · 크기를 담는다", () => {
    const bbox: [number, number, number, number] = [36.65, 48.35, 37.35, 48.65];
    const url = gibsSnapshotUrl({ date: "2026-12-06", bbox, size: 512 });
    expect(url.startsWith("https://wvs.earthdata.nasa.gov/api/v1/snapshot?")).toBe(true);
    expect(url).toContain("REQUEST=GetSnapshot");
    expect(url).toContain("LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor");
    expect(url).toContain("TIME=2026-12-06");
    // WVS는 위도 우선이다 — BBOX=[south, west, north, east]
    expect(url).toContain("BBOX=48.35,36.65,48.65,37.35");
    expect(url).toContain("CRS=EPSG:4326");
    expect(url).toContain("FORMAT=image/jpeg");
    expect(url).toContain("WIDTH=512");
    expect(url).toContain("HEIGHT=512");
    // GetMap 은 Worldview Snapshots 가 받지 않는다 (XML 오류가 온다)
    expect(url).not.toContain("REQUEST=GetMap");
  });

  it("BBOX 를 WMS 순서(경도 우선)로 보내지 않는다", () => {
    // 타이베이 — 경도 121.5를 위도 자리에 넣으면 90을 넘어 빈 장이 온다
    const bbox = bboxAround(25.03, 121.56, 15);
    const url = gibsSnapshotUrl({ date: "2026-12-06", bbox });
    const value = url.match(/BBOX=([^&]+)/)?.[1] ?? "";
    const nums = value.split(",").map(Number);
    expect(nums).toHaveLength(4);
    // minLat,minLon,maxLat,maxLon — 위도 자리(1·3번째)는 반드시 90 이하
    expect(Math.abs(nums[0])).toBeLessThanOrEqual(90);
    expect(Math.abs(nums[2])).toBeLessThanOrEqual(90);
    expect(nums[0]).toBeCloseTo(25.03, 0);
    expect(nums[1]).toBeCloseTo(121.56, 0);
    expect(nums[0]).toBeLessThan(nums[2]);
    // 경도 우선(WMS)으로 나가면 이 문자열이 된다 — 절대 아니어야 한다
    expect(value).not.toBe(bbox.join(","));
  });

  it("2018-01-01 이전은 MODIS, 이후는 NOAA-20 VIIRS 로 떨어진다", () => {
    expect(VIIRS_NOAA20_FIRST_DAY).toBe("2018-01-01");
    expect(trueColorLayerForDay("2011-12-31")).toBe(GIBS_LAYER_MODIS);
    expect(trueColorLayerForDay("2012-01-25")).toBe(GIBS_LAYER_MODIS);
    expect(trueColorLayerForDay("2005-06-01")).toBe(GIBS_LAYER_MODIS);
    expect(trueColorLayerForDay("2017-12-31")).toBe(GIBS_LAYER_MODIS);
    expect(trueColorLayerForDay("2018-01-01")).toBe(GIBS_LAYER_VIIRS_NOAA20);
    // SNPP VIIRS 는 2026-11-03 이후 GIBS 에 장면이 없다 — SNPP 레이어는 쓰지 않는다
    expect(trueColorLayerForDay("2026-12-06")).toBe(GIBS_LAYER_VIIRS_NOAA20);
    const oldUrl = gibsSnapshotUrl({ date: "2005-06-01", bbox: [0, 0, 1, 1] });
    expect(oldUrl).toContain(`LAYERS=${GIBS_LAYER_MODIS}`);
    const recentUrl = gibsSnapshotUrl({ date: "2026-12-06", bbox: [0, 0, 1, 1] });
    expect(recentUrl).toContain(`LAYERS=${GIBS_LAYER_VIIRS_NOAA20}`);
    expect(recentUrl).not.toContain("VIIRS_SNPP_");
  });

  it("전·후 두 장은 같은 bbox·크기, 다른 날짜를 쓴다", () => {
    const s = buildSatelliteSnapshots({ lat: 48.5, lng: 37.5, occurredAt: "2026-12-06T00:00:00Z", now: NOW });
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    const box = `BBOX=${wvsBbox(s.bbox)}`;
    expect(s.beforeUrl).toContain(box);
    expect(s.afterUrl).toContain(box);
    expect(s.beforeUrl).toContain(`TIME=${s.beforeDate}`);
    expect(s.afterUrl).toContain(`TIME=${s.afterDate}`);
    expect(s.beforeUrl).not.toBe(s.afterUrl);
    expect(s.afterLayer).toBe(GIBS_LAYER_VIIRS_NOAA20);
  });
});

describe("Copernicus Browser 링크", () => {
  it("좌표·데이터셋·전후 날짜 범위를 담고 visualizationUrl 은 넣지 않는다", () => {
    const url = copernicusBrowserUrl({
      lat: 48.5,
      lng: 37.5,
      beforeDate: "2026-12-04",
      afterDate: "2026-12-06",
    });
    expect(url.startsWith("https://browser.dataspace.copernicus.eu/?")).toBe(true);
    expect(url).toContain("lat=48.50000");
    expect(url).toContain("lng=37.50000");
    expect(url).toContain("datasetId=S2_L2A_CDAS");
    expect(url).toContain("layerId=1_TRUE_COLOR");
    expect(url).toContain("fromTime=2026-12-04T00%3A00%3A00.000Z");
    expect(url).toContain("toTime=2026-12-06T23%3A59%3A59.999Z");
    // Browser 는 dateMode 값의 공백을 그대로 읽는다 — "+"가 아니라 %20
    expect(url).toContain("dateMode=TIME%20RANGE");
    expect(url).not.toContain("visualizationUrl");
    expect(url).toMatch(/zoom=\d+/);
  });

  it("줌은 상자를 한 화면에 담는 값으로 계산한다", () => {
    expect(copernicusZoom(35, 15)).toBe(11);
    // 웹 메르카토르는 고위도에서 픽셀당 실제 거리가 짧다 — 같은 km 를 담으려면 줌이 내려간다
    expect(copernicusZoom(70, 15)).toBeLessThan(copernicusZoom(0, 15));
    expect(copernicusZoom(35, 0.1)).toBeGreaterThan(copernicusZoom(35, 200));
    expect(copernicusZoom(35, 200)).toBeGreaterThanOrEqual(5);
  });

  it("서경 좌표도 그대로 넘긴다", () => {
    const url = copernicusBrowserUrl({ lat: 40.7, lng: -74.0, beforeDate: "2026-12-05", afterDate: "2026-12-07" });
    expect(url).toContain("lng=-74.00000");
  });
});

describe("GIBS Data-Present 확인 — 당일 검은 타일 방지", () => {
  it("헤더 이름은 소문자 data-present 로 맞춘다(CORS 노출 헤더)", () => {
    expect(GIBS_DATA_PRESENT_HEADER).toBe("data-present");
  });

  it("Data-Present 값을 bool/null 로 읽는다", () => {
    expect(parseGibsDataPresent("true")).toBe(true);
    expect(parseGibsDataPresent("TRUE")).toBe(true);
    expect(parseGibsDataPresent("false")).toBe(false);
    expect(parseGibsDataPresent(" False ")).toBe(false);
    expect(parseGibsDataPresent(null)).toBeNull();
    expect(parseGibsDataPresent("")).toBeNull();
    expect(parseGibsDataPresent("maybe")).toBeNull();
  });

  it("장면이 아직 없는 날은 false(200 OK 검은 JPEG), 있는 날은 true", async () => {
    const make = (value: string | null, status = 200) =>
      (async () =>
        new Response(null, {
          status,
          headers: value == null ? {} : { [GIBS_DATA_PRESENT_HEADER]: value },
        })) as unknown as typeof fetch;

    await expect(probeGibsDataPresent("https://example.test/a", { fetchImpl: make("true") })).resolves.toBe(true);
    await expect(probeGibsDataPresent("https://example.test/a", { fetchImpl: make("false") })).resolves.toBe(false);
    await expect(probeGibsDataPresent("https://example.test/a", { fetchImpl: make(null) })).resolves.toBeNull();
    await expect(probeGibsDataPresent("https://example.test/a", { fetchImpl: make("false", 500) })).resolves.toBeNull();
  });

  it("요청은 HEAD로 보내고, 네트워크 오류면 null을 돌려준다", async () => {
    let seenMethod = "";
    const okFetch = (async (_url: string, init?: RequestInit) => {
      seenMethod = init?.method ?? "";
      return new Response(null, { status: 200, headers: { [GIBS_DATA_PRESENT_HEADER]: "false" } });
    }) as unknown as typeof fetch;
    await expect(probeGibsDataPresent("https://example.test/a", { fetchImpl: okFetch })).resolves.toBe(false);
    expect(seenMethod).toBe("HEAD");

    const boom = (async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;
    await expect(probeGibsDataPresent("https://example.test/a", { fetchImpl: boom })).resolves.toBeNull();
  });
});
