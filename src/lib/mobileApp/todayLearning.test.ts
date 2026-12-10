import { describe, expect, it } from "vitest";
import {
  addReadId,
  countRead,
  readTodayRead,
  removeReadId,
  TODAY_READ_KEY,
  todayKey,
  todayProgressLabel,
  verdictLearningHint,
  writeTodayRead,
} from "@/lib/mobileApp/todayLearning";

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

describe("오늘 읽은 카드 세기", () => {
  it("기기 날짜를 YYYY-MM-DD로 적는다 — 자정이 지나면 다음 날", () => {
    const lateNight = new Date(2026, 11, 10, 23, 30).getTime();
    expect(todayKey(lateNight)).toBe("2026-12-10");
    expect(todayKey(lateNight + 60 * 60_000)).toBe("2026-12-11");
  });

  it("같은 날 저장한 카드만 읽는다", () => {
    const storage = fakeStorage({
      [TODAY_READ_KEY]: JSON.stringify({ day: "2026-12-10", ids: ["a", "b"] }),
    });
    expect(readTodayRead(storage, "2026-12-10")).toEqual(["a", "b"]);
    expect(readTodayRead(storage, "2026-12-11")).toEqual([]);
  });

  it("깨진 값·이상한 값은 버리고 빈 목록으로 돌려준다", () => {
    expect(readTodayRead(fakeStorage({ [TODAY_READ_KEY]: "{not json" }), "2026-12-10")).toEqual([]);
    expect(readTodayRead(fakeStorage({ [TODAY_READ_KEY]: JSON.stringify({ day: "2026-12-10", ids: "a" }) }), "2026-12-10")).toEqual([]);
    expect(readTodayRead(fakeStorage(), "2026-12-10")).toEqual([]);
    expect(readTodayRead(null, "2026-12-10")).toEqual([]);
  });

  it("같은 카드를 두 번 넣어도 한 번만 센다", () => {
    const storage = fakeStorage({
      [TODAY_READ_KEY]: JSON.stringify({ day: "2026-12-10", ids: ["a", "a", "", 7] }),
    });
    expect(readTodayRead(storage, "2026-12-10")).toEqual(["a"]);
  });

  it("저장할 때 오늘 날짜를 같이 적는다", () => {
    const storage = fakeStorage();
    writeTodayRead(storage, "2026-12-10", ["a", "b", "a"]);
    expect(JSON.parse(storage.dump()[TODAY_READ_KEY])).toEqual({ day: "2026-12-10", ids: ["a", "b"] });
  });

  it("읽음 표시를 켜고 끈다 — 원래 배열은 건드리지 않는다", () => {
    const before = ["a"];
    expect(addReadId(before, "b")).toEqual(["a", "b"]);
    expect(addReadId(before, "a")).toEqual(["a"]);
    expect(removeReadId(["a", "b"], "a")).toEqual(["b"]);
    expect(before).toEqual(["a"]);
  });

  it("화면에 없는 카드는 진도에 넣지 않는다", () => {
    const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(countRead(["a", "z"], rows)).toBe(1);
    expect(countRead(["a", "b", "c"], rows)).toBe(3);
    expect(countRead([], rows)).toBe(0);
  });

  it("진도 줄 말은 읽은 수와 전체 수를 그대로 쓴다", () => {
    expect(todayProgressLabel(0, 3, false)).toBe("오늘 핵심 3장 중 0장 읽음");
    expect(todayProgressLabel(2, 3, false)).toBe("오늘 핵심 3장 중 2장 읽음");
    expect(todayProgressLabel(2, 3, true)).toBe("2 of 3 cards read today");
  });
});

describe("왜 이 상태인가요 — 카드가 들고 온 숫자만 말한다", () => {
  it("확인: 서로 다른 매체 수를 그대로 말한다", () => {
    const ko = verdictLearningHint({ verdict: "confirmed", sourceCount: 3, docCount: 0 }, false);
    expect(ko).toBe("서로 다른 매체 3곳이 같은 일을 따로 보도했어요.");
    const en = verdictLearningHint({ verdict: "confirmed", sourceCount: 3, docCount: 0 }, true);
    expect(en).toBe("3 different outlets each reported it.");
  });

  it("확인: 정부 문서가 붙었으면 몇 건인지 말한다", () => {
    expect(verdictLearningHint({ verdict: "confirmed", sourceCount: 2, docCount: 1 }, false)).toContain(
      "정부 문서 1건도 붙어 있고요.",
    );
    expect(verdictLearningHint({ verdict: "confirmed", sourceCount: 2, docCount: 2 }, true)).toContain(
      "2 official government documents attached.",
    );
  });

  it("유력: 한 곳뿐이면 다음에 무엇이면 확인이 되는지 알려 준다", () => {
    const ko = verdictLearningHint({ verdict: "likely", sourceCount: 1, docCount: 0 }, false);
    expect(ko).toContain("한 매체만");
    expect(ko).toContain("확인");
    expect(verdictLearningHint({ verdict: "likely", sourceCount: 1, docCount: 0 }, true)).toContain(
      "Only one outlet",
    );
  });

  it("자료 없음: 매체 보도가 없다는 것과 남은 근거를 나눠 말한다", () => {
    const withDoc = verdictLearningHint({ verdict: "nodata", sourceCount: 0, docCount: 1 }, false);
    expect(withDoc).toBe("매체 보도는 아직 없고, 정부 문서 1건만 붙어 있어요.");
    const bare = verdictLearningHint({ verdict: "nodata", sourceCount: 0, docCount: 0 }, false);
    expect(bare).toBe("매체 보도는 아직 없어요. 당사자나 그 나라 정부 쪽 말만 있는 상태예요.");
  });

  it("없는 숫자를 만들지 않는다 — 0은 문장에 쓰지 않는다", () => {
    for (const verdict of ["confirmed", "likely", "nodata"] as const) {
      const ko = verdictLearningHint({ verdict, sourceCount: 0, docCount: 0 }, false);
      const en = verdictLearningHint({ verdict, sourceCount: 0, docCount: 0 }, true);
      expect(ko).not.toMatch(/0곳|0건/);
      expect(en).not.toMatch(/\b0 (outlets?|documents?|government)/);
    }
  });

  it("이상한 수는 0으로 낮춰 읽는다", () => {
    const ko = verdictLearningHint({ verdict: "confirmed", sourceCount: Number.NaN, docCount: -3 }, false);
    expect(ko).toBe("서로 다른 매체가 같은 일을 따로 보도했어요.");
  });
});
