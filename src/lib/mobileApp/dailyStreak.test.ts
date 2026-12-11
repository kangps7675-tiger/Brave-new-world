import { describe, expect, it } from "vitest";
import {
  applyDay,
  countDayList,
  COUNTRY_LEARNING_KEY,
  currentStreak,
  DAILY_STREAK_KEY,
  dayDetailLine,
  dayGap,
  localDay,
  parseStreak,
  readDaySignals,
  recordDay,
  shiftDay,
  stampLabel,
  streakHint,
  summarizeDay,
  writeStreak,
  type StreakRecord,
} from "@/lib/mobileApp/dailyStreak";
import { TODAY_READ_KEY } from "@/lib/mobileApp/todayLearning";
import { LEARNING_STORAGE_KEY } from "@/components/mobile/mobileCountryLearning";

function fakeStorage(initial: Record<string, string> = {}) {
  const map: Record<string, string> = { ...initial };
  return {
    getItem: (key: string) => (key in map ? map[key] : null),
    setItem: (key: string, value: string) => {
      map[key] = value;
    },
    dump: () => map,
  };
}

describe("날짜 계산", () => {
  it("기기 날짜를 YYYY-MM-DD로 적는다 — 자정이 지나면 다음 날", () => {
    expect(localDay(new Date(2026, 11, 10, 23, 59))).toBe("2026-12-10");
    expect(localDay(new Date(2026, 0, 1, 0, 0))).toBe("2026-01-01");
    expect(localDay(new Date("broken"))).toBe("");
  });

  it("달·해가 바뀌는 날짜도 하루씩 센다", () => {
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftDay("2028-02-28", 1)).toBe("2028-02-29");
    expect(shiftDay("2026-12-10", 0)).toBe("2026-12-10");
    expect(shiftDay("2026-13-01", 1)).toBe("");
  });

  it("두 날짜 사이 일수를 센다", () => {
    expect(dayGap("2026-12-10", "2026-12-11")).toBe(1);
    expect(dayGap("2026-12-10", "2026-12-10")).toBe(0);
    expect(dayGap("2026-12-10", "2026-12-13")).toBe(3);
    expect(dayGap("2026-12-10", "2026-12-09")).toBe(-1);
    expect(dayGap("2026-12-10", "")).toBeNull();
  });
});

describe("오늘 몫 채우기", () => {
  it("아무것도 안 했으면 도장이 찍히지 않는다", () => {
    const s = summarizeDay({});
    expect(s.goalMet).toBe(false);
    expect(s.actions).toBe(0);
  });

  it("핵심 카드 한 장만 읽어도 오늘은 채운다", () => {
    expect(summarizeDay({ readToday: 1 }).goalMet).toBe(true);
    expect(summarizeDay({ lessonsDone: 1 }).goalMet).toBe(true);
    expect(summarizeDay({ predicted: true }).goalMet).toBe(true);
  });

  it("셋을 합쳐서 센다", () => {
    const s = summarizeDay({ readToday: 2, lessonsDone: 1, predicted: true });
    expect(s.actions).toBe(4);
    expect(s.goalMet).toBe(true);
  });

  it("이상한 수는 0으로 낮춰 센다 — 음수·소수·NaN", () => {
    const s = summarizeDay({ readToday: -3, lessonsDone: Number.NaN, predicted: false });
    expect(s.actions).toBe(0);
    expect(s.goalMet).toBe(false);
    expect(summarizeDay({ readToday: 2.9 }).readToday).toBe(2);
  });
});

describe("연속 확인일", () => {
  it("처음 찍으면 1일", () => {
    expect(applyDay(null, "2026-12-10", true)).toEqual({ day: "2026-12-10", streak: 1 });
  });

  it("같은 날 두 번 찍어도 늘지 않는다", () => {
    const once = applyDay(null, "2026-12-10", true);
    expect(applyDay(once, "2026-12-10", true)).toEqual({ day: "2026-12-10", streak: 1 });
  });

  it("어제에 이어 오늘 찍으면 하루 는다", () => {
    const record: StreakRecord = { day: "2026-12-09", streak: 3 };
    expect(applyDay(record, "2026-12-10", true)).toEqual({ day: "2026-12-10", streak: 4 });
  });

  it("달이 바뀌어도 이어지면 는다", () => {
    expect(applyDay({ day: "2026-12-31", streak: 7 }, "2027-01-01", true)).toEqual({
      day: "2027-01-01",
      streak: 8,
    });
  });

  it("하루를 건너뛰면 1일부터 다시 센다", () => {
    expect(applyDay({ day: "2026-12-08", streak: 5 }, "2026-12-10", true)).toEqual({
      day: "2026-12-10",
      streak: 1,
    });
    expect(applyDay({ day: "2026-07-01", streak: 40 }, "2026-12-10", true)).toEqual({
      day: "2026-12-10",
      streak: 1,
    });
  });

  it("오늘 몫을 못 채우면 기록을 건드리지 않는다", () => {
    const record: StreakRecord = { day: "2026-12-09", streak: 2 };
    expect(applyDay(record, "2026-12-10", false)).toEqual(record);
    expect(applyDay(null, "2026-12-10", false)).toBeNull();
  });

  it("기기 시계를 뒤로 돌려도 저장된 기록을 덮지 않는다", () => {
    const record: StreakRecord = { day: "2026-12-11", streak: 6 };
    expect(applyDay(record, "2026-12-10", true)).toEqual(record);
  });

  it("보여 줄 연속일은 오늘·어제까지 살아 있고 그 앞은 끊긴 것으로 본다", () => {
    expect(currentStreak(null, "2026-12-10")).toBe(0);
    expect(currentStreak({ day: "2026-12-10", streak: 4 }, "2026-12-10")).toBe(4);
    expect(currentStreak({ day: "2026-12-09", streak: 4 }, "2026-12-10")).toBe(4);
    expect(currentStreak({ day: "2026-12-08", streak: 4 }, "2026-12-10")).toBe(0);
    expect(currentStreak({ day: "2026-12-11", streak: 4 }, "2026-12-10")).toBe(0);
  });
});

describe("저장된 기록 읽기", () => {
  it("정상 값은 그대로 읽는다", () => {
    expect(parseStreak(JSON.stringify({ day: "2026-12-10", streak: 3 }))).toEqual({
      day: "2026-12-10",
      streak: 3,
    });
  });

  it("깨진 값·이상한 값은 기록 없음으로 본다", () => {
    expect(parseStreak(null)).toBeNull();
    expect(parseStreak("{not json")).toBeNull();
    expect(parseStreak("[]")).toBeNull();
    expect(parseStreak(JSON.stringify({ day: "12/10", streak: 3 }))).toBeNull();
    expect(parseStreak(JSON.stringify({ day: "2026-12-10", streak: 0 }))).toBeNull();
    expect(parseStreak(JSON.stringify({ day: "2026-12-10", streak: "3" }))).toBeNull();
  });

  it("오늘 몫을 채우면 저장하고, 못 채우면 아무것도 쓰지 않는다", () => {
    const storage = fakeStorage();
    const empty = summarizeDay({});
    expect(recordDay(storage, "2026-12-10", empty)).toBeNull();
    expect(storage.dump()[DAILY_STREAK_KEY]).toBeUndefined();

    const done = summarizeDay({ readToday: 1 });
    expect(recordDay(storage, "2026-12-10", done)).toEqual({ day: "2026-12-10", streak: 1 });
    expect(JSON.parse(storage.dump()[DAILY_STREAK_KEY])).toEqual({
      day: "2026-12-10",
      streak: 1,
    });
  });

  it("저장할 때만 쓴다 — 같은 날 다시 열어도 저장소를 두 번 건드리지 않는다", () => {
    const storage = fakeStorage({
      [DAILY_STREAK_KEY]: JSON.stringify({ day: "2026-12-10", streak: 2 }),
    });
    let writes = 0;
    const counting = {
      getItem: storage.getItem,
      setItem: (key: string, value: string) => {
        writes += 1;
        storage.setItem(key, value);
      },
    };
    const record = recordDay(counting, "2026-12-10", summarizeDay({ lessonsDone: 1 }));
    expect(record).toEqual({ day: "2026-12-10", streak: 2 });
    expect(writes).toBe(0);
  });

  it("저장 공간이 막혀도 계산은 돌려준다", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => writeStreak(broken, { day: "2026-12-10", streak: 1 })).not.toThrow();
    expect(recordDay(broken, "2026-12-10", summarizeDay({ readToday: 1 }))).toEqual({
      day: "2026-12-10",
      streak: 1,
    });
  });
});

describe("이 폰에 남은 오늘의 흔적", () => {
  it("두 저장소의 오늘 목록만 센다", () => {
    const storage = fakeStorage({
      [TODAY_READ_KEY]: JSON.stringify({ day: "2026-12-10", ids: ["a", "b", "a"] }),
      [COUNTRY_LEARNING_KEY]: JSON.stringify({ day: "2026-12-10", done: ["economy"] }),
    });
    const s = readDaySignals(storage, "2026-12-10");
    expect(s.readToday).toBe(2);
    expect(s.lessonsDone).toBe(1);
    expect(s.actions).toBe(3);
    expect(s.goalMet).toBe(true);
  });

  it("어제 기록은 오늘 도장을 대신 채우지 않는다", () => {
    const storage = fakeStorage({
      [TODAY_READ_KEY]: JSON.stringify({ day: "2026-12-09", ids: ["a", "b"] }),
      [COUNTRY_LEARNING_KEY]: JSON.stringify({ day: "2026-12-09", done: ["economy"] }),
    });
    expect(readDaySignals(storage, "2026-12-10").goalMet).toBe(false);
  });

  it("예측은 인자로 받아 바로 반영한다", () => {
    const storage = fakeStorage();
    const s = readDaySignals(storage, "2026-12-10", true);
    expect(s.predicted).toBe(true);
    expect(s.goalMet).toBe(true);
  });

  it("깨진 값·저장소 없음은 0건", () => {
    expect(countDayList("{not json", "2026-12-10", "ids")).toBe(0);
    expect(countDayList(JSON.stringify({ day: "2026-12-10", ids: "a" }), "2026-12-10", "ids")).toBe(0);
    expect(countDayList(null, "2026-12-10", "done")).toBe(0);
    expect(readDaySignals(null, "2026-12-10").actions).toBe(0);
  });

  it("내 나라 키가 컴포넌트의 상수와 같은 값이다", () => {
    expect(COUNTRY_LEARNING_KEY).toBe(LEARNING_STORAGE_KEY);
  });

  it("키 이름은 한 번 정한 그대로 둔다", () => {
    expect(DAILY_STREAK_KEY).toBe("cv.mobile.daily.streak.v1");
    expect(TODAY_READ_KEY).toBe("straitdesk-mobile-today-read-v1");
  });
});

describe("화면 문구", () => {
  it("확인 문구는 표시가 남았는지에 따라 달라진다", () => {
    expect(stampLabel(true, false)).toBe("오늘 브리핑 확인");
    expect(stampLabel(false, false)).toBe("오늘 확인 전");
    expect(stampLabel(true, true)).toBe("Briefing checked");
    expect(stampLabel(false, true)).toBe("Not checked yet");
  });

  it("연속일 안내는 오늘 채우면 몇 일이 되는지 말한다", () => {
    expect(streakHint(3, false, false)).toBe("오늘 한 건 채우면 4일이 됩니다.");
    expect(streakHint(3, true, false)).toBe("내일 한 장 더 읽으면 이어집니다.");
    expect(streakHint(0, false, false)).toBe("오늘 한 장 읽으면 다시 시작합니다.");
    expect(streakHint(3, false, true)).toBe("One today makes it 4.");
  });

  it("오늘 한 일을 0 없이 적는다", () => {
    expect(dayDetailLine(summarizeDay({}), false)).toBe("한 장만 읽어도 오늘 확인으로 칩니다.");
    expect(dayDetailLine(summarizeDay({ readToday: 2, lessonsDone: 1 }), false)).toBe(
      "오늘 핵심 2장 · 내 나라 1건",
    );
    expect(dayDetailLine(summarizeDay({ predicted: true }), false)).toBe("예측 참여");
    expect(dayDetailLine(summarizeDay({}), true)).toBe("One card is enough to check off today.");
    expect(dayDetailLine(summarizeDay({ readToday: 1, predicted: true }), true)).toBe(
      "1 card read · call made",
    );
  });
});
