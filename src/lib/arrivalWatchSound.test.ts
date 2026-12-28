import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sound = vi.hoisted(() => ({ breaking: vi.fn<(...args: unknown[]) => boolean>(() => true), tick: vi.fn(() => true) }));
vi.mock("@/lib/arrivalSound", () => ({
  playArrivalVoice: sound.breaking,
  playArrivalTick: sound.tick,
}));

import { ARRIVAL_SETTLE_MS, noteArrivalSnapshot, resetArrivalWatch } from "./arrivalWatch";
import { resetFlashAlert } from "./flashAlert";
import { setLandingCurtainActive } from "./landingCurtainState";

const counts = () => ({ adsb: 0, ais: 0, firms: 0 });
const news = (id: string, title: string) => ({ id, title, lat: null, lng: null });

/** 소리는 화면에 배너가 선 속보에만 난다. 소리만 나고 배너가 없는 일이 없어야 한다. */
describe("속보 도착음과 배너의 짝", () => {
  const BASE = 1_000;
  const later = BASE + ARRIVAL_SETTLE_MS;

  beforeEach(() => {
    resetArrivalWatch();
    resetFlashAlert();
    setLandingCurtainActive(false);
    sound.breaking.mockClear();
    sound.tick.mockClear();
  });
  afterEach(() => {
    resetArrivalWatch();
    resetFlashAlert();
    setLandingCurtainActive(false);
  });

  it("배너가 서는 속보에는 속보음이 한 번 난다", () => {
    noteArrivalSnapshot({ news: [news("a", "기존 소식")], db: counts() }, BASE);
    noteArrivalSnapshot(
      { news: [news("b", "키이우에 미사일 공습으로 5명 사망"), news("a", "기존 소식")], db: counts() },
      later,
    );
    expect(sound.breaking).toHaveBeenCalledTimes(1);
    expect(sound.breaking.mock.calls[0]![0]).toBe("geo");
    // 직접 공습 속보 — 초긴급이라 군용 비상경보를 함께 울리라고 알린다
    expect(sound.breaking.mock.calls[0]![1]).toMatchObject({ criticalMilitaryAlarm: true });
    expect(sound.tick).not.toHaveBeenCalled();
  });

  it("초긴급이 아닌 지정학 속보는 모스만 — criticalMilitaryAlarm=false로 넘긴다", () => {
    noteArrivalSnapshot({ news: [news("a", "기존 소식")], db: counts() }, BASE);
    noteArrivalSnapshot(
      { news: [news("b", "Russia tests new hypersonic missile"), news("a", "기존 소식")], db: counts() },
      later,
    );
    expect(sound.breaking).toHaveBeenCalledTimes(1);
    expect(sound.breaking.mock.calls[0]![0]).toBe("geo");
    expect(sound.breaking.mock.calls[0]![1]).toMatchObject({ criticalMilitaryAlarm: false });
  });

  it("거시경제 큰 속보는 입금음 갈래로 울린다", () => {
    noteArrivalSnapshot({ news: [news("a", "기존 소식")], db: counts() }, BASE);
    noteArrivalSnapshot(
      { news: [news("b", "Fed cuts rates by 50 basis points"), news("a", "기존 소식")], db: counts() },
      later,
    );
    expect(sound.breaking).toHaveBeenCalledTimes(1);
    expect(sound.breaking.mock.calls[0]![0]).toBe("macro");
  });

  it("랜딩 막이 덮고 있어 배너가 안 서면 소리도 없다", () => {
    setLandingCurtainActive(true);
    noteArrivalSnapshot({ news: [news("a", "기존 소식")], db: counts() }, BASE);
    noteArrivalSnapshot(
      { news: [news("b", "키이우에 미사일 공습으로 5명 사망"), news("a", "기존 소식")], db: counts() },
      later,
    );
    expect(sound.breaking).not.toHaveBeenCalled();
  });

  it("금융 시황만 다룬 기사는 배너가 없으므로 속보음 대신 데이터 알림음이 난다", () => {
    noteArrivalSnapshot({ news: [news("a", "기존 소식")], db: counts() }, BASE);
    noteArrivalSnapshot(
      {
        news: [
          news("b", "Wall Street stocks close lower as Fed minutes weigh on Nasdaq"),
          news("a", "기존 소식"),
        ],
        db: counts(),
      },
      later,
    );
    expect(sound.breaking).not.toHaveBeenCalled();
    expect(sound.tick).toHaveBeenCalledTimes(1);
  });
});
