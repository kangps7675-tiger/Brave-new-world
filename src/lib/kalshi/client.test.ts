import { afterEach, describe, expect, it, vi } from "vitest";
import { loadKalshiEvents, selectEventTickers } from "@/lib/kalshi/client";

/**
 * 목록에 올릴 사건 고르기와, Kalshi가 죽었을 때의 태도.
 *
 * 이 모듈은 Polymarket 목록과 따로 돈다. 여기서 실패해도 Polymarket은 그대로 떠야 하므로
 * 예외를 던지지 않고 빈 목록과 error/stale로 돌려주는지 본다.
 */

describe("selectEventTickers", () => {
  const rows = [
    { event_ticker: "KXHORMUZNORM-26MAR17", event_title: "When will traffic at the Strait of Hormuz return to normal?", category: "Politics", recent_volume: 82465 },
    { event_ticker: "KXUSAIRANAGREEMENT-27", event_title: "US-Iran nuclear deal?", category: "Politics", recent_volume: 45949 },
    { event_ticker: "KXNHL3PSPREAD-26DEC15SEANSH", event_title: "Seattle wins 3rd Period by over 4.5 goals", category: "Sports", recent_volume: 999999 },
    { event_ticker: "KXSTATELEGVT-28NOV07VTSLAM", event_title: "Vermont Senate Lamoille winner?", category: "Elections", recent_volume: 123456 },
    { event_ticker: "KXCPIYOY-26DEC", event_title: "CPI YoY in December", category: "Economics", recent_volume: 72342 },
    { event_ticker: "KXHORMUZNORM-26MAR17", event_title: "duplicate", category: "Politics", recent_volume: 1 },
  ];

  it("거래대금이 큰 순서로, 갈래·코드로 걷어낸 뒤 고른다", () => {
    expect(selectEventTickers(rows, 10)).toEqual(["KXHORMUZNORM-26MAR17", "KXCPIYOY-26DEC", "KXUSAIRANAGREEMENT-27"]);
  });

  it("사건 코드는 한 번만 남기고, 개수 상한을 지킨다", () => {
    expect(selectEventTickers(rows, 2)).toEqual(["KXHORMUZNORM-26MAR17", "KXCPIYOY-26DEC"]);
  });

  it("볼 만한 사건이 없으면 빈 배열", () => {
    expect(selectEventTickers([{ event_ticker: "KXNHL", event_title: "Seattle wins", category: "Sports" }])).toEqual([]);
  });
});

describe("loadKalshiEvents", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("목록을 못 받으면 예외를 던지지 않고 error로 돌려준다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("network down");
    }));
    const result = await loadKalshiEvents();
    expect(result.events).toEqual([]);
    expect(result.source).toBe("error");
    expect(result.notes.length).toBeGreaterThan(0);
  });

  it("목록과 마켓을 받으면 live로 돌려준다", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/v1/search/series")) {
        return new Response(
          JSON.stringify({
            current_page: [
              { event_ticker: "KXTEST-27", event_title: "Will Iran close the strait?", category: "Politics", recent_volume: 100 },
            ],
            next_cursor: "",
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          events: [
            {
              event_ticker: "KXTEST-27",
              series_ticker: "KXTEST",
              title: "Will Iran close the strait?",
              category: "Politics",
              markets: [
                {
                  ticker: "KXTEST-27-A",
                  title: "Will Iran close the strait?",
                  status: "active",
                  close_time: "2027-01-01T15:00:00Z",
                  yes_bid_dollars: "0.30",
                  yes_ask_dollars: "0.40",
                  volume_24h_fp: "10.00",
                },
              ],
            },
          ],
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await loadKalshiEvents();
    expect(result.source).toBe("live");
    expect(result.events.map((event) => event.event_ticker)).toEqual(["KXTEST-27"]);

    // 두 번째 호출은 10분 캐시를 쓴다 — Kalshi 요청 한도가 넉넉지 않다
    const second = await loadKalshiEvents();
    expect(second.source).toBe("cache");
  });
});
