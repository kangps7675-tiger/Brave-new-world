import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import {
  REPLAY_DAY_MS,
  replayDayIndexAt,
  replayDayLabel,
  replayDotPaint,
  replayRevealMs,
  replaySeed,
  replayTotalMs,
} from "./viinaReplay";
import { buildViinaDotGeoJson } from "./viinaEventDots";
import {
  getViinaReplayState,
  resetViinaReplayStore,
  setViinaReplayAvailability,
  startViinaReplay,
  stopViinaReplay,
  updateViinaReplayProgress,
} from "./viinaReplayStore";
import { ViinaReplayHudView } from "@/components/globe/ViinaReplayHud";

describe("재생 시각 계산", () => {
  it("오래된 날이 먼저, 가장 새 날이 마지막에 터진다", () => {
    const old = replayRevealMs(2, 3, 0.5);
    const mid = replayRevealMs(1, 3, 0.5);
    const fresh = replayRevealMs(0, 3, 0.5);
    expect(old).toBeLessThan(mid);
    expect(mid).toBeLessThan(fresh);
  });

  it("점은 자기 날 구간 안에서만 터진다", () => {
    for (const age of [0, 1, 2]) {
      for (const seed of [0, 0.3, 0.99]) {
        const t = replayRevealMs(age, 3, seed);
        const dayStart = (2 - age) * REPLAY_DAY_MS;
        expect(t).toBeGreaterThanOrEqual(dayStart);
        expect(t).toBeLessThan(dayStart + REPLAY_DAY_MS);
      }
    }
  });

  it("같은 좌표는 늘 같은 순서값을 낸다", () => {
    expect(replaySeed(50.45, 30.52)).toBe(replaySeed(50.45, 30.52));
    const s = replaySeed(48.1, 37.8);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThan(1);
  });

  it("날 번호와 날짜 이름", () => {
    expect(replayDayIndexAt(0, 3)).toBe(0);
    expect(replayDayIndexAt(REPLAY_DAY_MS + 1, 3)).toBe(1);
    expect(replayDayIndexAt(replayTotalMs(3) - 1, 3)).toBe(2);
    expect(replayDayIndexAt(replayTotalMs(3), 3)).toBeNull();
    expect(replayDayLabel("2026-12-25", 3, 0)).toBe("2026-12-23");
    expect(replayDayLabel("2026-12-25", 3, 2)).toBe("2026-12-25");
  });

  it("모션 줄이기에서는 터지는 순간의 흰색 번쩍임이 없다", () => {
    const normal = JSON.stringify(replayDotPaint(1000));
    const reduced = JSON.stringify(replayDotPaint(1000, { reduced: true }));
    expect(normal).toContain("#ffffff");
    expect(reduced).not.toContain("#ffffff");
  });
});

describe("점 자료에 재생 값이 붙는다", () => {
  const data = {
    latestDay: "2026-12-25",
    days: ["2026-12-25", "2026-12-24", "2026-12-23"],
    truncated: false,
    dots: [
      { lat: 50, lng: 30, age: 0, day: "2026-12-25", types: [], reports: 9 },
      { lat: 49, lng: 31, age: 2, day: "2026-12-23", types: [], reports: 3 },
    ],
  };
  it("rt와 ring을 달고 새 날 점이 더 늦게 터진다", () => {
    const fc = buildViinaDotGeoJson(data as never);
    const [a, b] = fc.features.map((f) => f.properties as { rt: number; ring: number });
    expect(a.rt).toBeGreaterThan(b.rt);
    expect(a.ring).toBe(1);
  });
});

describe("재생 저장소와 표시줄", () => {
  beforeEach(() => resetViinaReplayStore());

  it("점이 없으면 시작하지 않는다", () => {
    startViinaReplay(0);
    expect(getViinaReplayState().running).toBe(false);
  });

  it("시작·진행·중지, 점이 사라지면 같이 멈춘다", () => {
    setViinaReplayAvailability(true, "2026-12-25", 3);
    startViinaReplay(100);
    expect(getViinaReplayState().running).toBe(true);
    updateViinaReplayProgress(1, 0);
    expect(getViinaReplayState().dayIndex).toBe(1);
    stopViinaReplay();
    expect(getViinaReplayState().running).toBe(false);
    startViinaReplay(200);
    setViinaReplayAvailability(false, null, 3);
    expect(getViinaReplayState().running).toBe(false);
  });

  it("표시줄은 날짜와 날짜 단위 자료 한계를 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(ViinaReplayHudView, {
        en: false,
        state: { available: true, latestDay: "2026-12-25", windowDays: 3, running: true, startedAt: 0, dayIndex: 1, revealed: 0 },
      }),
    );
    expect(html).toContain("2026-12-24");
    expect(html).toContain("2 / 3");
    expect(html).toContain("하루 안의 순서는 알 수 없습니다");
  });

  it("재생 중이 아니면 아무것도 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(ViinaReplayHudView, {
        en: false,
        state: { available: true, latestDay: "2026-12-25", windowDays: 3, running: false, startedAt: 0, dayIndex: null, revealed: 0 },
      }),
    );
    expect(html).toBe("");
  });
});

describe("배선", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  it("지도·대시보드·단추가 재생에 연결돼 있다", () => {
    expect(read("src/components/MapGlobeView.tsx")).toContain("<ViinaReplayController");
    expect((read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardWatchers.tsx"))).toContain("<ViinaReplayHud");
    expect((read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardWatchers.tsx"))).toContain("setViinaReplayAvailability");
    expect(read("src/components/globe/ExternalLayerChips.tsx")).toContain("data-viina-replay-button");
  });
  it("컨트롤러는 끝나면 평소 페인트로 되돌린다", () => {
    const src = read("src/components/globe/ViinaReplayController.tsx");
    expect(src).toContain("restore(map)");
    expect(src).toContain("VIINA_DOT_PAINT");
  });
});
