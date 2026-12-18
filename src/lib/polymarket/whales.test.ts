import { afterEach, describe, expect, it, vi } from "vitest";
import {
  annotateFreshWallets,
  classifyFreshWallet,
  fetchWhales,
  FRESH_WHALE_MAX_PRIOR_TRADES,
  freshWalletFor,
  parseTradeRows,
  type FreshWalletWindow,
} from "@/lib/polymarket/whales";

/**
 * 신규 큰손(Fresh Whale) — 최근 3년 거래가 이 체결 전 5건 이하이고 더 없을 때만 true.
 * 응답이 없거나 타임아웃이면 undefined로 두고, true/false를 지어내지 않는다.
 */

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, json: async () => body } as unknown as Response;
}

function address(last: string): string {
  return `0x${last.padStart(40, "0")}`;
}

function okWindow(txHashes: string[], hasMore = false): { data: { transaction_hash: string }[]; pagination: { has_more: boolean } } {
  return {
    data: txHashes.map((hash) => ({ transaction_hash: hash })),
    pagination: { has_more: hasMore },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("classifyFreshWallet", () => {
  it("응답이 없으면 undefined — true/false를 지어내지 않는다", () => {
    expect(classifyFreshWallet({ window: null })).toEqual({ freshWallet: undefined });
  });

  it("창을 끝까지 봤고 이 체결을 뺀 거래가 5건 이하면 신규 큰손", () => {
    const window: FreshWalletWindow = {
      count: FRESH_WHALE_MAX_PRIOR_TRADES + 1,
      hasMore: false,
      txHashes: ["0xaa", "0xbb", "0xcc", "0xdd", "0xee", "0xff"],
    };
    expect(classifyFreshWallet({ window, currentTxHash: "0xff" })).toEqual({ freshWallet: true, walletPriorTrades: 5 });
  });

  it("이 체결을 빼고 6건이면 신규 큰손이 아니다", () => {
    const window: FreshWalletWindow = {
      count: FRESH_WHALE_MAX_PRIOR_TRADES + 2,
      hasMore: false,
      txHashes: ["0x01", "0x02", "0x03", "0x04", "0x05", "0x06", "0x07"],
    };
    expect(classifyFreshWallet({ window, currentTxHash: "0x07" })).toEqual({ freshWallet: false, walletPriorTrades: 6 });
  });

  it("더 있으면(has_more) 신규가 아니고 정확한 건수는 비운다", () => {
    const window: FreshWalletWindow = { count: 7, hasMore: true, txHashes: ["0x01"] };
    expect(classifyFreshWallet({ window, currentTxHash: "0x01" })).toEqual({ freshWallet: false });
  });

  it("현재 체결 해시를 모르면 한 건을 빼지 않은 보수적 수로 센다", () => {
    const window: FreshWalletWindow = { count: 2, hasMore: false, txHashes: ["0xaa", "0xbb"] };
    expect(classifyFreshWallet({ window })).toEqual({ freshWallet: true, walletPriorTrades: 2 });
  });

  it("한 체결 해시가 여러 행이면 그 행을 모두 빼고 센다", () => {
    const window: FreshWalletWindow = {
      count: 6,
      hasMore: false,
      txHashes: ["0xcur", "0xcur", "0xcur", "0xa", "0xb", "0xc"],
    };
    expect(classifyFreshWallet({ window, currentTxHash: "0xCUR" })).toEqual({ freshWallet: true, walletPriorTrades: 3 });
  });
});

describe("freshWalletFor", () => {
  it("활동 응답을 type=TRADE로 읽어 신규 큰손을 확인한다", async () => {
    const wallet = address("a1");
    const fetchMock = vi.fn(async () => jsonResponse(okWindow(["0xabc"])));
    vi.stubGlobal("fetch", fetchMock);
    const verdict = await freshWalletFor(wallet, "0xabc");
    expect(verdict).toEqual({ freshWallet: true, walletPriorTrades: 0 });
    const url = String((fetchMock.mock.calls[0] as unknown[])[0]);
    expect(url).toContain("/v2/activity");
    expect(url).toContain("type=TRADE");
    expect(url).toContain(wallet);
  });

  it("조회 실패·타임아웃이면 undefined", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("timeout");
      }),
    );
    await expect(freshWalletFor(address("a2"), "0xabc")).resolves.toEqual({ freshWallet: undefined });
  });

  it("HTTP 오류 응답이면 undefined", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: "boom" }, false)));
    await expect(freshWalletFor(address("a3"))).resolves.toEqual({ freshWallet: undefined });
  });

  it("잘못된 주소는 네트워크를 부르지 않고 undefined", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(freshWalletFor("not-a-wallet")).resolves.toEqual({ freshWallet: undefined });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("성공한 창은 10분 캐시되어 같은 지갑을 다시 부르지 않는다", async () => {
    const wallet = address("a4");
    const fetchMock = vi.fn(async () => jsonResponse(okWindow(["0x111", "0x222"])));
    vi.stubGlobal("fetch", fetchMock);
    expect(await freshWalletFor(wallet, "0x111")).toEqual({ freshWallet: true, walletPriorTrades: 1 });
    expect(await freshWalletFor(wallet, "0x222")).toEqual({ freshWallet: true, walletPriorTrades: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("실패는 캐시하지 않는다", async () => {
    const wallet = address("a5");
    const fetchMock = vi.fn(async () => jsonResponse(null, false));
    vi.stubGlobal("fetch", fetchMock);
    await freshWalletFor(wallet);
    await freshWalletFor(wallet);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("annotateFreshWallets", () => {
  it("지갑 중복을 빼고 상한 5개까지만 확인한다 — 상한 밖은 undefined", async () => {
    const wallets = ["b1", "b2", "b3", "b4", "b5", "b6"].map(address);
    const trades: Array<{ wallet: string; txHash?: string; freshWallet?: boolean; walletPriorTrades?: number }> = wallets.map(
      (wallet, i) => ({ wallet, txHash: `0xtx${i}` }),
    );
    trades.push({ wallet: wallets[0]!, txHash: "0xtx0b" });
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = new URL(String(input));
      const user = url.searchParams.get("user")!;
      const index = wallets.indexOf(user);
      return jsonResponse(okWindow([`0xtx${index}`, "0xtx0b"]));
    });
    vi.stubGlobal("fetch", fetchMock);

    await annotateFreshWallets(trades);

    expect(fetchMock).toHaveBeenCalledTimes(5);
    for (const trade of trades.slice(0, 5)) {
      expect(trade.freshWallet).toBe(true);
      expect(trade.walletPriorTrades).toBe(1);
    }
    // 같은 지갑의 두 번째 체결도 같은 창에서 자기 해시를 빼고 센다
    expect(trades[6]).toMatchObject({ freshWallet: true, walletPriorTrades: 1 });
    // 상한 밖 지갑
    expect(trades[5].freshWallet).toBeUndefined();
    expect(trades[5].walletPriorTrades).toBeUndefined();
  });

  it("조회가 실패한 지갑은 undefined로 남고 예외를 던지지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, false)));
    const trades: Array<{ wallet: string; txHash?: string; freshWallet?: boolean; walletPriorTrades?: number }> = [
      { wallet: address("c1"), txHash: "0x1" },
    ];
    await expect(annotateFreshWallets(trades)).resolves.toBeUndefined();
    expect(trades[0].freshWallet).toBeUndefined();
  });
});

describe("fetchWhales — 신규 큰손 조회가 실패해도 큰손 체결은 그대로 돌려준다", () => {
  it("활동 조회가 모두 실패하면 freshWallet은 undefined, ok는 true", async () => {
    const conditionId = "0x" + "1".repeat(64);
    const wallet = address("d1");
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes("/v2/trades")) {
        return jsonResponse({
          data: [
            {
              proxy_wallet: wallet,
              side: "BUY",
              outcome: "Yes",
              size: 10000,
              price: 0.8,
              timestamp: 1797583090,
              transaction_hash: "0xtrade",
            },
          ],
          pagination: { has_more: false },
        });
      }
      // activity·positions 등 나머지 조회 실패
      throw new Error("upstream down");
    });
    vi.stubGlobal("fetch", fetchMock);

    const payload = await fetchWhales({ conditionId, minUsd: 5000, limit: 5 });
    expect(payload.ok).toBe(true);
    expect(payload.trades).toHaveLength(1);
    expect(payload.trades[0]?.txHash).toBe("0xtrade");
    expect(payload.trades[0]?.freshWallet).toBeUndefined();
    expect(payload.trades[0]?.walletFlag).toBeNull();
  });
});

describe("parseTradeRows — 체결 해시", () => {
  it("원본 transaction_hash를 txHash로 남기고, 없으면 넣지 않는다", () => {
    const [withHash, without] = parseTradeRows(
      [
        {
          proxy_wallet: address("e1"),
          side: "BUY",
          outcome: "Yes",
          size: 10000,
          price: 0.8,
          timestamp: 1797583090,
          transaction_hash: " 0xhash ",
        },
        {
          proxy_wallet: address("e2"),
          side: "SELL",
          outcome: "No",
          size: 10000,
          price: 0.8,
          timestamp: 1797583090,
        },
      ],
      5000,
    );
    expect(withHash?.txHash).toBe("0xhash");
    expect(without && "txHash" in without).toBe(false);
  });
});
