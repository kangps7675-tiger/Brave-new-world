import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DroneTrendView } from "@/components/globe/trend/DroneTrendView";
import { buildDroneWarPayload, type DroneHour, type WarPoint } from "@/lib/droneWarStats";

const yearly: WarPoint[] = [
  { bucket: "2022", launched: 429, launchedDestroyed: 120, hitLocations: 8, uavKills: 1746, source: "airdef" },
  { bucket: "2023", launched: 3154, launchedDestroyed: 900, hitLocations: 40, uavKills: 4845, source: "airdef" },
];
const monthly: WarPoint[] = [
  { bucket: "2026-11", launched: 20526, launchedDestroyed: 4000, hitLocations: 220, uavKills: 35927, source: "mixed" },
  { bucket: "2026-12", launched: 4673, launchedDestroyed: null, hitLocations: null, uavKills: 11339, source: "mapa-site" },
];
const daily: WarPoint[] = [
  { bucket: "2026-12-07", launched: 474, launchedDestroyed: null, hitLocations: null, uavKills: 1642, source: "mapa-site" },
  { bucket: "2026-12-08", launched: 644, launchedDestroyed: null, hitLocations: null, uavKills: 1306, source: "mapa-site" },
];
const hourly: DroneHour[] = [
  {
    hour: "2026-12-08T06:00Z",
    startedAttacks: 1,
    launched: 644,
    launchedDestroyed: null,
    hitLocations: null,
    uavKills: null,
    source: "mapa-site",
  },
];

function payload() {
  return {
    war: {
      ...buildDroneWarPayload({
        days: new Map(),
        nowMs: Date.UTC(2026, 11, 9, 15, 0, 0),
      }),
      available: true,
      latestDay: "2026-12-08",
      airdefLastNight: "2026-11-07",
      yearly,
      monthly,
      daily,
      hourly,
      autoRecordEnabled: false,
    },
    global: { kind: "payment" as const, status: 402 },
  };
}

function render(en: boolean) {
  return renderToStaticMarkup(createElement(DroneTrendView, { en, data: payload() }));
}

describe("DroneTrendView", () => {
  it("발사·격추 두 모드와 년·월·일·시간 네 단위를 함께 보여 준다", () => {
    const html = render(false);
    for (const label of ["발사(폭격)", "격추", ">년<", ">월<", ">일<", ">시간<"]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("개전일 2022.02.24");
    expect(html).toContain("2026-12-08까지");
  });

  it("처음에는 발사(폭격)·월로 열리고 그 달의 값을 그린다", () => {
    const html = render(false);
    expect(html).toContain("30일 발사");
    expect(html).toContain("1,118");
    expect(html).toContain("30일 격추");
    expect(html).toContain("30일 피격 지점");
    expect(html).toContain("26/11");
    // 막대는 값이 있는 칸 수만큼 그린다
    expect((html.match(/<rect/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it("출처가 다른 지점과 자동기록 상태를 밝힌다", () => {
    const html = render(false);
    expect(html).toContain("공군 발표는 2026년 11월 7일까지만 있고");
    expect(html).toContain("시간 자동기록은 아직 켜지지 않았습니다");
    expect(html).toContain("war-tracker.com");
  });

  it("영어 화면에서도 같은 구조", () => {
    const html = render(true);
    expect(html).toContain("Launched");
    expect(html).toContain("Shot down");
    expect(html).toContain("2026-12-08");
  });
});
