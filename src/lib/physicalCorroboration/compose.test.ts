import { describe, expect, it } from "vitest";
import type { FirmsFire } from "@/data/geoTypes";
import { buildPhysicalCorroboration } from "@/lib/physicalCorroboration/compose";
import { SNAPSHOT_OUT_OF_WINDOW } from "@/lib/physicalCorroboration/copy";
import type { PhysicalFeeds, SensorFeed } from "@/lib/physicalCorroboration/types";

const EVENT_AT = Date.parse("2026-12-10T21:00:00Z");
const LAT = 33.5;
const LNG = 126.9;

function emptyFeed<T>(): SensorFeed<T> {
  return { status: "ok", items: [], fetchedAt: "2026-12-10T21:02:00.000Z" };
}

function downFeed<T>(ko: string): SensorFeed<T> {
  return { status: "unavailable", items: [], fetchedAt: null, note: { ko, en: ko } };
}

function feeds(over: Partial<PhysicalFeeds> = {}): PhysicalFeeds {
  return {
    fires: emptyFeed<FirmsFire>(),
    airspace: emptyFeed(),
    military: emptyFeed(),
    emergency: emptyFeed(),
    disguisedVessels: emptyFeed(),
    quakes: emptyFeed(),
    ...over,
  };
}

describe("buildPhysicalCorroboration", () => {
  it("좌표가 없으면 결과를 만들지 않는다", () => {
    expect(buildPhysicalCorroboration({ lat: Number.NaN, lng: LNG, at: EVENT_AT }, feeds())).toEqual({
      ok: false,
      reason: "invalid-coordinates",
    });
  });

  it("사건 시각이 없으면 결과를 만들지 않는다", () => {
    expect(buildPhysicalCorroboration({ lat: LAT, lng: LNG, at: Number.NaN }, feeds())).toEqual({
      ok: false,
      reason: "invalid-time",
    });
  });

  it("센서가 응답했고 기록이 없으면 `clear`다 — `수신 안 됨`과 가른다", () => {
    const result = buildPhysicalCorroboration({ lat: LAT, lng: LNG, at: EVENT_AT, now: EVENT_AT + 60_000 }, feeds());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const firms = result.sensors.find((sensor) => sensor.sensor === "firms")!;
    expect(firms.state).toBe("clear");
    expect(firms.note?.ko).toContain("관측된 기록이 없습니다");
    expect(result.counts.clear).toBeGreaterThan(0);
    expect(result.counts.observed).toBe(0);
  });

  it("센서가 죽으면 `unavailable`로 남고 0건으로 속이지 않는다", () => {
    const result = buildPhysicalCorroboration(
      { lat: LAT, lng: LNG, at: EVENT_AT, now: EVENT_AT },
      feeds({ fires: downFeed("FIRMS 응답 없음"), quakes: downFeed("USGS 응답 없음") }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const firms = result.sensors.find((sensor) => sensor.sensor === "firms")!;
    expect(firms.state).toBe("unavailable");
    expect(firms.note?.ko).toBe("FIRMS 응답 없음");
    expect(firms.signals).toEqual([]);
    expect(firms.fetchedAt).toBeNull();
  });

  it("지난 사건은 현재 위치 센서로 대조하지 않고 `unavailable`로 둔다", () => {
    const result = buildPhysicalCorroboration(
      { lat: LAT, lng: LNG, at: EVENT_AT, now: EVENT_AT + 10 * 3_600_000 },
      feeds(),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const military = result.sensors.find((sensor) => sensor.sensor === "adsb-mil")!;
    expect(military.state).toBe("unavailable");
    expect(military.note).toEqual(SNAPSHOT_OUT_OF_WINDOW);
  });

  it("관측이 있으면 센서 상태가 `observed`이고 신호가 가까운 순으로 모인다", () => {
    const near: FirmsFire = {
      id: "near",
      lat: LAT + 0.05,
      lng: LNG,
      frp: 12,
      brightness: 320,
      confidence: "h",
      acqDate: "2026-12-10",
      acqTime: "2100",
      satellite: "N20",
      daynight: "D",
    };
    const far: FirmsFire = { ...near, id: "far", lat: LAT + 0.6, lng: LNG + 0.6 };
    const result = buildPhysicalCorroboration(
      { lat: LAT, lng: LNG, at: EVENT_AT, now: EVENT_AT },
      feeds({ fires: { status: "ok", items: [far, near], fetchedAt: "2026-12-10T21:02:00.000Z" } }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const firms = result.sensors.find((sensor) => sensor.sensor === "firms")!;
    expect(firms.state).toBe("observed");
    expect(firms.signals.map((signal) => signal.id)).toEqual(["near", "far"]);
    expect(result.counts.observed).toBe(1);
    expect(result.signals[0]!.id).toBe("near");
  });

  it("사건일 위성 카드를 함께 만든다", () => {
    const result = buildPhysicalCorroboration({ lat: LAT, lng: LNG, at: EVENT_AT, now: EVENT_AT }, feeds());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.satellite?.date).toBe("2026-12-10");
    expect(result.satellite?.sourceName).toContain("VIIRS");
    expect(result.satellite?.url).toContain("wvs.earthdata.nasa.gov");
  });

  it("기억에 남은 좌표·시각을 그대로 돌려준다", () => {
    const result = buildPhysicalCorroboration({ lat: LAT, lng: LNG, at: EVENT_AT, now: EVENT_AT }, feeds());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lat).toBe(LAT);
    expect(result.lng).toBe(LNG);
    expect(result.at).toBe(EVENT_AT);
    expect(result.checkedAt).toBe(new Date(EVENT_AT).toISOString());
  });
});
