import { describe, expect, it } from "vitest";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import {
  TRAVEL_ADVISORY_SEEN_MAX,
  TRAVEL_ADVISORY_SEEN_STORAGE_KEY,
  markAdvisorySeen,
  pickUrgentAdvisory,
  readSeenAdvisoryIds,
  type AdvisoryStorageLike,
} from "./travelAdvisorySeen";

/**
 * 긴급 배너 「이미 본 건」 기억 — 같은 건을 두 번 띄우지 않는다.
 */

function memoryStorage(initial: Record<string, string> = {}): AdvisoryStorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => (key in data ? data[key]! : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

function item(over: Partial<TravelAdvisoryItem> = {}): TravelAdvisoryItem {
  return {
    id: "us-state:afghanistan",
    source: "us-state",
    agencyKo: "미국 국무부",
    agencyEn: "U.S. Department of State",
    country: "Afghanistan",
    title: "Afghanistan - Level 4: Do Not Travel",
    summary: "Do not travel.",
    url: null,
    publishedAt: "2026-11-24T00:00:00.000Z",
    publishedAtMs: Date.parse("2026-11-24T00:00:00.000Z"),
    publishedPrecision: "date",
    level: 4,
    levelLabelKo: "Level 4 · 여행 금지",
    levelLabelEn: "Level 4 · Do not travel",
    severity: "level_4_do_not_travel",
    escalated: true,
    urgent: true,
    matchedTerms: ["Level 4: Do Not Travel"],
    ...over,
  };
}

describe("본 건 기억 (localStorage)", () => {
  it("본 id 를 적고 다시 읽는다 — 같은 id 는 한 번만", () => {
    const storage = memoryStorage();
    expect(readSeenAdvisoryIds(storage)).toEqual([]);
    markAdvisorySeen("a", storage);
    markAdvisorySeen("a", storage);
    markAdvisorySeen("b", storage);
    expect(readSeenAdvisoryIds(storage)).toEqual(["a", "b"]);
    expect(JSON.parse(storage.data[TRAVEL_ADVISORY_SEEN_STORAGE_KEY]!)).toEqual(["a", "b"]);
  });

  it("깨진 저장소·없는 저장소는 빈 기억", () => {
    expect(readSeenAdvisoryIds(memoryStorage({ [TRAVEL_ADVISORY_SEEN_STORAGE_KEY]: "{broken" }))).toEqual([]);
    expect(readSeenAdvisoryIds(memoryStorage({ [TRAVEL_ADVISORY_SEEN_STORAGE_KEY]: "{}" }))).toEqual([]);
    expect(readSeenAdvisoryIds(null)).toEqual([]);
    // 저장소가 없어도 이번 화면에서 기억할 값은 돌려준다(저장은 못 한다)
    expect(markAdvisorySeen("a", null)).toEqual(["a"]);
  });

  it("최근 200건만 남긴다", () => {
    const storage = memoryStorage();
    for (let i = 0; i < TRAVEL_ADVISORY_SEEN_MAX + 5; i += 1) markAdvisorySeen(`id-${i}`, storage);
    const seen = readSeenAdvisoryIds(storage);
    expect(seen).toHaveLength(TRAVEL_ADVISORY_SEEN_MAX);
    expect(seen[0]).toBe("id-5");
  });
});

describe("pickUrgentAdvisory", () => {
  const lvl3 = item({ id: "lvl3", severity: "level_3_elevated", urgent: false, level: 3 });
  const lvl4 = item({ id: "lvl4", level: 4 });
  const lvl4Newer = item({ id: "lvl4-newer", publishedAtMs: Date.parse("2026-12-01T00:00:00.000Z") });
  const evac = item({ id: "evac", severity: "evacuation_or_departure", urgent: true, level: 4 });

  it("긴급이 아닌 일반 경보(Level 3)는 배너 대상이 아니다", () => {
    expect(pickUrgentAdvisory([lvl3], [])).toBeNull();
  });

  it("철수·대피를 Level 4 보다 먼저, 같은 급이면 최신순", () => {
    expect(pickUrgentAdvisory([lvl4, lvl3, evac], [])?.id).toBe("evac");
    expect(pickUrgentAdvisory([lvl4, lvl4Newer], [])?.id).toBe("lvl4-newer");
  });

  it("이미 본 건은 건너뛴다 — 모두 보면 null", () => {
    expect(pickUrgentAdvisory([evac, lvl4], ["evac"])?.id).toBe("lvl4");
    expect(pickUrgentAdvisory([evac, lvl4], ["evac", "lvl4"])).toBeNull();
  });
});
