import { describe, expect, it } from "vitest";
import {
  buildFirmsEventCrossChecks,
  FIRMS_CROSSCHECK_RADIUS_KM,
  FIRMS_CROSSCHECK_WINDOW_HOURS,
  haversineKm,
  parseFirmsObservedAtMs,
  type CrossCheckEventInput,
  type CrossCheckFireInput,
} from "@/lib/firmsEventCrossCheck";

const fire = (over: Partial<CrossCheckFireInput> = {}): CrossCheckFireInput => ({
  id: "f1",
  lat: 33.5,
  lng: 35.5,
  acqDate: "2026-12-27",
  acqTime: "1015",
  ...over,
});

const event = (over: Partial<CrossCheckEventInput> = {}): CrossCheckEventInput => ({
  id: "e1",
  lat: 33.5,
  lng: 35.5,
  atIso: "2026-12-27T12:00:00Z",
  category: "airstrike",
  headingKo: "공습·포격",
  headingEn: "Airstrike · Shelling",
  title: "Strike reported",
  sourceName: "Reuters",
  sourceUrl: "https://example.com/a",
  ...over,
});

describe("FIRMS × 보도 교차확인 — 실제로 25km · 24h 안에 겹칠 때만", () => {
  it("상수는 25km · 24h 다", () => {
    expect(FIRMS_CROSSCHECK_RADIUS_KM).toBe(25);
    expect(FIRMS_CROSSCHECK_WINDOW_HOURS).toBe(24);
  });

  it("FIRMS 관측 시각은 UTC 로만 해석하고 형식이 깨지면 null(추정 금지)", () => {
    expect(parseFirmsObservedAtMs("2026-12-27", "1015")).toBe(Date.UTC(2026, 11, 27, 10, 15));
    expect(parseFirmsObservedAtMs("2026-12-27", "10:15")).toBe(Date.UTC(2026, 11, 27, 10, 15));
    expect(parseFirmsObservedAtMs("2026-12-27", null)).toBe(Date.UTC(2026, 11, 27, 0, 0));
    expect(parseFirmsObservedAtMs("27/12/2026", "1015")).toBeNull();
    expect(parseFirmsObservedAtMs("2026-12-27", "99:99")).toBeNull();
  });

  it("같은 자리·2시간 차이는 겹침 1건", () => {
    const out = buildFirmsEventCrossChecks([fire()], [event()]);
    expect(out).toHaveLength(1);
    expect(out[0]!.fireId).toBe("f1");
    expect(out[0]!.eventId).toBe("e1");
    expect(out[0]!.distanceKm).toBeLessThan(0.01);
    expect(out[0]!.hoursApart).toBeCloseTo(1.75, 5);
    expect(out[0]!.lat).toBe(33.5);
    expect(out[0]!.lng).toBe(35.5);
  });

  it("25km 밖이거나 24시간 밖이면 교차확인 0건 — 가짜 0건", () => {
    // 위도 0.3° ≈ 33km
    expect(buildFirmsEventCrossChecks([fire()], [event({ lat: 33.8 })])).toHaveLength(0);
    // 25시간 차이
    expect(
      buildFirmsEventCrossChecks([fire()], [event({ atIso: "2026-12-28T11:20:00Z" })]),
    ).toHaveLength(0);
  });

  it("경계 — 25km 안·24h 안은 통과", () => {
    const near = haversineKm({ lat: 33.5, lng: 35.5 }, { lat: 33.7, lng: 35.5 }); // ≈22.2km
    expect(near).toBeLessThan(25);
    expect(buildFirmsEventCrossChecks([fire()], [event({ lat: 33.7 })])).toHaveLength(1);
    expect(
      buildFirmsEventCrossChecks([fire()], [event({ atIso: "2026-12-28T10:14:59Z" })]),
    ).toHaveLength(1);
  });

  it("시각·좌표가 없는 입력은 지어내지 않고 건너뛴다", () => {
    expect(buildFirmsEventCrossChecks([fire({ acqTime: null, acqDate: null })], [event()])).toHaveLength(0);
    expect(buildFirmsEventCrossChecks([fire()], [event({ atIso: null })])).toHaveLength(0);
    expect(buildFirmsEventCrossChecks([fire({ lat: Number.NaN })], [event()])).toHaveLength(0);
  });

  it("같은 열점·사건 조합은 한 번만 — 중복 금지", () => {
    const out = buildFirmsEventCrossChecks([fire(), fire()], [event()]);
    expect(out).toHaveLength(1);
  });
});
