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
  const NOW = Date.parse("2026-12-26T12:00:00Z");
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  const daysBefore = (days: number) => NOW - days * DAY;

  function urgentItem(id: string, country: string, over: Partial<TravelAdvisoryItem> = {}, publishedAtMs: number = daysBefore(2)): TravelAdvisoryItem {
    return item({
      id,
      country,
      publishedAt: new Date(publishedAtMs).toISOString(),
      publishedAtMs,
      ...over,
    });
  }

  const lvl3 = urgentItem(
    "us-state:uae",
    "United Arab Emirates",
    { severity: "level_3_elevated", urgent: false, escalated: true, level: 3 },
    daysBefore(1),
  );
  const lvl4 = urgentItem("us-state:haiti", "Haiti", {}, daysBefore(2));
  const lvl4Newer = urgentItem("us-state:iran", "Iran", {}, daysBefore(1));
  const evac = urgentItem(
    "us-state:lebanon",
    "Lebanon",
    { severity: "evacuation_or_departure", urgent: true, level: 4 },
    daysBefore(2),
  );

  it("활성 긴급이 없으면 null — 빈 결과에서는 배너를 띄우지 않는다", () => {
    expect(pickUrgentAdvisory([], [], NOW)).toBeNull();
  });

  it("긴급이 아닌 일반 경보(Level 3)는 배너 대상이 아니다", () => {
    expect(pickUrgentAdvisory([lvl3], [], NOW)).toBeNull();
  });

  it("철수·대피를 Level 4 보다 먼저, 같은 급이면 최신순으로 1건만", () => {
    expect(pickUrgentAdvisory([lvl4, lvl3, evac], [], NOW)?.id).toBe("us-state:lebanon");
    expect(pickUrgentAdvisory([lvl4, lvl4Newer], [], NOW)?.id).toBe("us-state:iran");
  });

  it("이미 본 건은 건너뛴다 — 모두 보면 null", () => {
    expect(pickUrgentAdvisory([evac, lvl4], ["us-state:lebanon"], NOW)?.id).toBe("us-state:haiti");
    expect(pickUrgentAdvisory([evac, lvl4], ["us-state:lebanon", "us-state:haiti"], NOW)).toBeNull();
  });

  it("오래된 긴급(7일 창 초과)은 배너로 고르지 않는다", () => {
    const stale = urgentItem("us-state:afghanistan", "Afghanistan", {}, daysBefore(8));
    expect(pickUrgentAdvisory([stale], [], NOW)).toBeNull();
    expect(pickUrgentAdvisory([stale, lvl4], [], NOW)?.id).toBe("us-state:haiti");
  });

  it("만료(validUntil·expiresAt)된 긴급은 배너로 고르지 않는다", () => {
    const expired = urgentItem(
      "us-state:colombia",
      "Colombia",
      { validUntil: new Date(NOW - HOUR).toISOString() },
      daysBefore(1),
    );
    const expiresAtPast = urgentItem(
      "us-state:ukraine",
      "Ukraine",
      { expiresAt: new Date(NOW - 1).toISOString() },
      daysBefore(1),
    );
    expect(pickUrgentAdvisory([expired, expiresAtPast], [], NOW)).toBeNull();
  });

  it("같은 국가의 최신 기록이 Level 3 로 내려가면 예전 Level 4 는 배너로 고르지 않는다", () => {
    const oldL4 = urgentItem("us-state:colombia", "Colombia", {}, daysBefore(2));
    const newL3 = urgentItem(
      "us-state:colombia",
      "Colombia",
      { severity: "level_3_elevated", urgent: false, level: 3 },
      daysBefore(1),
    );
    expect(pickUrgentAdvisory([oldL4, newL3], [], NOW)).toBeNull();
  });

  it("같은 국가의 최신 기록이 해제(downgrade)면 예전 Level 4 는 배너로 고르지 않는다", () => {
    const oldL4 = urgentItem("kr-mofa:ATC1", "인도네시아", { source: "kr-mofa" }, daysBefore(2));
    const lifted = urgentItem(
      "kr-mofa:ATC2",
      "인도네시아",
      { source: "kr-mofa", severity: "downgrade", urgent: false, escalated: false, level: null },
      daysBefore(1),
    );
    expect(pickUrgentAdvisory([oldL4, lifted], [], NOW)).toBeNull();
  });

  it("같은 국가에 긴급이 여러 건이면 최신 1건만 — 예전 것은 띄우지 않는다", () => {
    const older = urgentItem("us-state:lebanon", "Lebanon", {}, daysBefore(3));
    const newer = urgentItem(
      "us-state:lebanon",
      "Lebanon",
      { severity: "evacuation_or_departure", urgent: true, level: 4 },
      daysBefore(1),
    );
    expect(pickUrgentAdvisory([older, newer], [], NOW)?.severity).toBe("evacuation_or_departure");
  });
});
