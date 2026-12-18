import { afterEach, describe, expect, it, vi } from "vitest";
import { buildTapeRows, fetchWhaleTape, mergeTapeRows } from "@/lib/polymarket/tape";
import type { PolymarketWhaleTapeRow, PolymarketWhaleTrade } from "@/lib/polymarket/types";

/**
 * 전체 고래 테이프 — 마켓별 체결 묶음을 한 줄기로 합치는 계산만 본다.
 * 정렬은 시각 내림차순, 같은 시각이면 금액 큰 쪽 먼저. 중복 수집은 한 번만 남긴다.
 */

const CONDITION_A = "0x1111111111111111111111111111111111111111111111111111111111111111";
const CONDITION_B = "0x2222222222222222222222222222222222222222222222222222222222222222";

function trade(over: Partial<PolymarketWhaleTrade> = {}): PolymarketWhaleTrade {
  return {
    at: "2026-12-14T02:00:00.000Z",
    side: "buy",
    outcome: "Yes",
    shares: 1000,
    price: 0.5,
    usd: 500,
    wallet: "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
    alias: null,
    walletFlag: null,
    ...over,
  };
}

describe("buildTapeRows", () => {
  it("마켓 이름·주소·조건 id를 체결에 붙인다", () => {
    const rows = buildTapeRows(
      { id: "42", conditionId: CONDITION_A, question: "Will X happen?", url: "https://polymarket.com/event/x" },
      [trade()],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      conditionId: CONDITION_A,
      marketId: "42",
      question: "Will X happen?",
      url: "https://polymarket.com/event/x",
      usd: 500,
    });
  });

  it("조건 id가 없는 마켓은 테이프에 넣지 않는다", () => {
    expect(buildTapeRows({ id: "1", conditionId: null, question: "q", url: "u" }, [trade()])).toEqual([]);
    expect(buildTapeRows({ id: "1", conditionId: "bad", question: "q", url: "u" }, [trade()])).toEqual([]);
  });
});

describe("mergeTapeRows", () => {
  const a = buildTapeRows({ id: "a", conditionId: CONDITION_A, question: "A", url: "u-a" }, [
    trade({ at: "2026-12-14T01:00:00.000Z", usd: 6000 }),
    trade({ at: "2026-12-14T03:00:00.000Z", usd: 8000 }),
  ]);
  const b = buildTapeRows({ id: "b", conditionId: CONDITION_B, question: "B", url: "u-b" }, [
    trade({ at: "2026-12-14T03:00:00.000Z", usd: 12000 }),
  ]);

  it("시각 내림차순, 같은 시각이면 금액 큰 쪽 먼저", () => {
    const rows = mergeTapeRows([a, b], 10);
    expect(rows.map((row) => row.usd)).toEqual([12000, 8000, 6000]);
  });

  it("같은 체결을 두 번 받아도 한 번만 남긴다", () => {
    const rows: PolymarketWhaleTapeRow[] = mergeTapeRows([a, a, b], 10);
    expect(rows).toHaveLength(3);
  });

  it("개수 제한을 지킨다", () => {
    expect(mergeTapeRows([a, b], 2)).toHaveLength(2);
  });
});

describe("fetchWhaleTape", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("조건 id가 있는 마켓이 없으면 네트워크를 부르지 않고 ok:false", async () => {
    const payload = await fetchWhaleTape({
      markets: [{ id: "1", conditionId: null, question: "q", url: "u" }],
    });
    expect(payload.ok).toBe(false);
    expect(payload.error).toBe("no_markets");
    expect(payload.rows).toEqual([]);
  });

  it("테이프 줄의 지갑이 신규 큰손인지 붙인다", async () => {
    const wallet = "0x" + "a".repeat(40);
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/v2/trades")) {
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                proxy_wallet: wallet,
                side: "BUY",
                outcome: "Yes",
                size: 20000,
                price: 0.5,
                timestamp: 1797583090,
                transaction_hash: "0xtape",
              },
            ],
            pagination: { has_more: false },
          }),
        } as unknown as Response;
      }
      // type=TRADE 활동 조회 — 이 체결 하나뿐
      return {
        ok: true,
        json: async () => ({
          data: [{ transaction_hash: "0xtape" }],
          pagination: { has_more: false },
        }),
      } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    const payload = await fetchWhaleTape({
      markets: [{ id: "1", conditionId: CONDITION_A, question: "Will X happen?", url: "u" }],
    });
    expect(payload.ok).toBe(true);
    expect(payload.rows).toHaveLength(1);
    expect(payload.rows[0]).toMatchObject({ freshWallet: true, walletPriorTrades: 0, txHash: "0xtape" });
  });
});
