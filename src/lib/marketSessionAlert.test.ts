import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MARKET_SESSION_MEMORY_KEY,
  MARKET_SESSION_WINDOW_MS,
  buildMarketSessionFlashInput,
  detectDueMarketSessionEvents,
  easterSunday,
  hasFiredMarketSession,
  isMarketHoliday,
  loadMarketSessionMemory,
  marketSessionEventId,
  rememberMarketSession,
  resetMarketSessionMemory,
  saveMarketSessionMemory,
  zonedWallTimeToUtcMs,
  type MarketSessionAlertEvent,
} from "@/lib/marketSessionAlert";
import { flashTone } from "@/lib/flashAlert";
import { alertSoundFamily } from "@/lib/alertSoundFamily";

const at = (iso: string) => Date.parse(iso);

function due(iso: string, fired: string[] = []): MarketSessionAlertEvent[] {
  return detectDueMarketSessionEvents(at(iso), fired);
}

function eventOf(iso: string, market: MarketSessionAlertEvent["market"], event: MarketSessionAlertEvent["event"]) {
  return due(iso).find((e) => e.market === market && e.event === event) ?? null;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("증시 개장·마감 시각 — 시간대와 서머타임", () => {
  it("미국 개장 09:30 ET — 겨울(EST)은 14:30 UTC, 여름(EDT)은 13:30 UTC", () => {
    expect(eventOf("2026-12-21T14:30:00Z", "us", "market-open")).not.toBeNull();
    expect(eventOf("2026-12-21T13:30:00Z", "us", "market-open")).toBeNull();
    expect(eventOf("2026-07-14T13:30:00Z", "us", "market-open")).not.toBeNull();
    // 여름 14:30 UTC는 10:30 EDT — 개장 5분 창을 이미 지났다
    expect(eventOf("2026-07-14T14:30:00Z", "us", "market-open")).toBeNull();
  });

  it("미국 마감 16:00 ET — 겨울 21:00 UTC, 5분 창 밖은 울리지 않는다", () => {
    expect(eventOf("2026-12-21T21:00:00Z", "us", "market-close")?.localTime).toBe("16:00 ET");
    expect(eventOf("2026-12-21T20:59:59Z", "us", "market-close")).toBeNull();
    expect(eventOf("2026-12-21T21:05:00Z", "us", "market-close")).toBeNull();
  });

  it("한국 KRX 개장 09:00 / 마감 15:30 KST", () => {
    expect(eventOf("2026-12-21T00:00:00Z", "kr", "market-open")?.localTime).toBe("09:00 KST");
    expect(eventOf("2026-12-21T06:30:00Z", "kr", "market-close")?.localTime).toBe("15:30 KST");
    expect(eventOf("2026-12-21T06:35:00Z", "kr", "market-close")).toBeNull();
  });

  it("일본 TSE 09:00~15:30 JST, 홍콩 HKEX 09:30~16:00 HKT", () => {
    expect(eventOf("2026-12-21T00:00:00Z", "jp", "market-open")?.localTime).toBe("09:00 JST");
    expect(eventOf("2026-12-21T06:30:00Z", "jp", "market-close")?.localTime).toBe("15:30 JST");
    expect(eventOf("2026-12-21T01:30:00Z", "hk", "market-open")?.localTime).toBe("09:30 HKT");
    expect(eventOf("2026-12-21T08:00:00Z", "hk", "market-close")?.localTime).toBe("16:00 HKT");
  });

  it("유럽 LSE 08:00~16:30, Xetra 09:00~17:30 — 서머타임 약어가 바뀐다", () => {
    expect(eventOf("2026-12-21T08:00:00Z", "uk", "market-open")?.localTime).toBe("08:00 GMT");
    expect(eventOf("2026-07-14T07:00:00Z", "uk", "market-open")?.localTime).toBe("08:00 BST");
    expect(eventOf("2026-12-21T16:30:00Z", "uk", "market-close")?.localTime).toBe("16:30 GMT");
    expect(eventOf("2026-12-21T08:00:00Z", "de", "market-open")?.localTime).toBe("09:00 CET");
    expect(eventOf("2026-07-14T07:00:00Z", "de", "market-open")?.localTime).toBe("09:00 CEST");
    expect(eventOf("2026-12-21T16:30:00Z", "de", "market-close")?.localTime).toBe("17:30 CET");
  });

  it("창은 개장·마감 직후 5분 — 0초는 들고 정확히 5분 뒤는 아니다", () => {
    expect(MARKET_SESSION_WINDOW_MS).toBe(5 * 60_000);
    expect(eventOf("2026-12-21T14:30:00Z", "us", "market-open")?.secondsSinceEvent).toBe(0);
    expect(eventOf("2026-12-21T14:34:59Z", "us", "market-open")?.secondsSinceEvent).toBe(299);
    expect(eventOf("2026-12-21T14:35:00Z", "us", "market-open")).toBeNull();
  });

  it("현지 벽시계 → epoch ms 변환은 서머타임을 반영한다", () => {
    expect(zonedWallTimeToUtcMs(2026, 12, 21, 9, 30, "America/New_York")).toBe(at("2026-12-21T14:30:00Z"));
    expect(zonedWallTimeToUtcMs(2026, 7, 14, 9, 30, "America/New_York")).toBe(at("2026-07-14T13:30:00Z"));
    expect(zonedWallTimeToUtcMs(2026, 12, 21, 9, 0, "Asia/Seoul")).toBe(at("2026-12-21T00:00:00Z"));
  });
});

describe("주말·기본 휴장 제외", () => {
  it("주말(현지 토·일)은 울리지 않는다", () => {
    // 2026-12-19 토요일 09:30 EST
    expect(due("2026-12-19T14:30:00Z")).toHaveLength(0);
    // 2026-12-20 일요일 09:30 EST
    expect(due("2026-12-20T14:30:00Z")).toHaveLength(0);
    // 한국 토요일 09:00 KST (금요일 24:00 UTC)
    expect(eventOf("2026-12-19T00:00:00Z", "kr", "market-open")).toBeNull();
  });

  it("성탄절·추수감사절·한글날·어린이날은 휴장으로 거른다", () => {
    expect(eventOf("2026-12-25T14:30:00Z", "us", "market-open")).toBeNull();
    expect(eventOf("2026-11-26T14:30:00Z", "us", "market-open")).toBeNull(); // 추수감사절 넷째 목요일
    expect(eventOf("2026-10-09T00:00:00Z", "kr", "market-open")).toBeNull(); // 한글날
    expect(eventOf("2026-05-05T00:00:00Z", "kr", "market-open")).toBeNull(); // 어린이날
    expect(isMarketHoliday("us", 2026, 11, 26)).toBe(true);
    expect(isMarketHoliday("kr", 2026, 10, 9)).toBe(true);
  });

  it("부활절 기반 휴장(성금요일·부활절 월요일)과 영국 8월 공휴일", () => {
    expect(easterSunday(2026)).toEqual({ month: 4, day: 5 });
    expect(isMarketHoliday("us", 2026, 4, 3)).toBe(true); // 성금요일
    expect(isMarketHoliday("uk", 2026, 4, 6)).toBe(true); // 부활절 월요일
    expect(isMarketHoliday("de", 2026, 5, 14)).toBe(true); // 그리스도 승천일
    expect(eventOf("2026-04-03T13:30:00Z", "us", "market-open")).toBeNull();
    expect(eventOf("2026-08-31T07:00:00Z", "uk", "market-open")).toBeNull(); // Summer bank holiday
  });
});

describe("하루 한 번 중복 차단", () => {
  it("이미 발동한 시장·이벤트·현지 날짜는 다시 잡지 않는다", () => {
    const now = at("2026-12-21T14:32:00Z");
    const first = eventOf("2026-12-21T14:32:00Z", "us", "market-open")!;
    expect(first.id).toBe("us:market-open:2026-12-21");
    expect(detectDueMarketSessionEvents(now, [first.id]).some((e) => e.market === "us")).toBe(false);
    // 다음 날 같은 이벤트는 새 키라 다시 잡힌다
    expect(eventOf("2026-12-22T14:30:00Z", "us", "market-open")?.id).toBe("us:market-open:2026-12-22");
  });

  it("한국·일본은 09:00 KST/JST에 함께 열리지만 시장마다 따로 잡힌다", () => {
    const dueAtOpen = due("2026-12-21T00:00:00Z");
    const ids = dueAtOpen.map((e) => e.id).sort();
    expect(ids).toEqual(["jp:market-open:2026-12-21", "kr:market-open:2026-12-21"]);
  });

  it("발동 기록은 localStorage에 남고 이틀 넘은 기록은 버린다", () => {
    const store = new Map<string, string>();
    const fake = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
        removeItem: (key: string) => void store.delete(key),
      },
    };
    vi.stubGlobal("window", fake);

    const now = at("2026-12-21T14:31:00Z");
    const event = eventOf("2026-12-21T14:31:00Z", "us", "market-open")!;
    const memory = rememberMarketSession([], event, now);
    expect(memory).toHaveLength(1);
    expect(hasFiredMarketSession("us", "market-open", now, memory)).toBe(true);
    expect(hasFiredMarketSession("us", "market-close", now, memory)).toBe(false);

    saveMarketSessionMemory(memory, now);
    expect(store.get(MARKET_SESSION_MEMORY_KEY)).toContain(event.id);
    expect(loadMarketSessionMemory(now).map((entry) => entry.key)).toEqual([event.id]);
    // 이틀 뒤에는 기록이 지워진다
    expect(loadMarketSessionMemory(now + 49 * 3_600_000)).toEqual([]);
    resetMarketSessionMemory();
    expect(store.has(MARKET_SESSION_MEMORY_KEY)).toBe(false);
  });

  it("같은 키는 rememberMarketSession에서 한 번만 남는다", () => {
    const now = at("2026-12-21T14:31:00Z");
    const event = eventOf("2026-12-21T14:31:00Z", "us", "market-open")!;
    const once = rememberMarketSession([], event, now);
    const twice = rememberMarketSession(once, event, now + 1000);
    expect(twice).toHaveLength(1);
  });

  it("marketSessionEventId는 시장·이벤트·현지 날짜 세 조각이다", () => {
    expect(marketSessionEventId("kr", "market-close", "2026-12-21")).toBe("kr:market-close:2026-12-21");
  });
});

describe("Flash 입력과 톤", () => {
  it("kind market_session · 황금색(gold) 톤 · 거시 소리 갈래", () => {
    const event = eventOf("2026-12-21T14:30:00Z", "us", "market-open")!;
    const input = buildMarketSessionFlashInput(event);
    expect(input.kind).toBe("market_session");
    expect(input.marketSession).toMatchObject({
      market: "us",
      event: "market-open",
      dayKey: "2026-12-21",
      localTime: "09:30 ET",
      headlineKo: "미국 증시 장 시작 · 09:30 ET",
      headlineEn: "US market open · 09:30 ET",
    });
    expect(flashTone({ kind: "market_session", marketSession: input.marketSession })).toBe("gold");
    expect(
      alertSoundFamily({
        kind: "market_session",
        title: input.title,
        category: null,
        macro: null,
        marketSurge: null,
      }),
    ).toBe("macro");
    expect(event.marketKo).toBe("미국 증시");
    expect(event.venueEn).toContain("NASDAQ");
  });
});
