import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGammaMarketById } from "@/lib/polymarket/markets";

/**
 * Gamma 마켓 단건 조회 — 화면이 확률(p)을 빠뜨렸을 때 서버가 확률을 다시 채우는 길.
 * 실패하면 null이지 0이 아니다.
 */

const GAMMA_MARKET = {
  id: "5194534",
  question: "Will the Iranian regime fall by June 30, 2027?",
  outcomes: '["Yes","No"]',
  outcomePrices: '["0.13","0.87"]',
  conditionId: "0x5978e9f3378aac2f872df57b05c750bb21907e81f174d634c65caacbacc43d0f",
  endDate: "2027-07-01T03:59:00Z",
};

function stubFetch(response: Response | (() => Promise<Response>)) {
  const fn = typeof response === "function" ? response : async () => response;
  vi.stubGlobal("fetch", vi.fn(fn));
  return vi.mocked(fetch);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchGammaMarketById", () => {
  it("Yes 가격·질문·마감일·조건 id를 읽는다", async () => {
    const fetchMock = stubFetch(
      new Response(JSON.stringify(GAMMA_MARKET), { status: 200, headers: { "content-type": "application/json" } }),
    );
    const found = await fetchGammaMarketById("5194534");
    expect(found).toEqual({
      id: "5194534",
      question: "Will the Iranian regime fall by June 30, 2027?",
      probability: 0.13,
      endDate: "2027-07-01T03:59:00.000Z",
      conditionId: "0x5978e9f3378aac2f872df57b05c750bb21907e81f174d634c65caacbacc43d0f",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/markets/5194534");
  });

  it("배열로 오는 응답도 받는다", async () => {
    stubFetch(new Response(JSON.stringify([GAMMA_MARKET]), { status: 200 }));
    const found = await fetchGammaMarketById("5194534");
    expect(found?.probability).toBe(0.13);
  });

  it("마켓 id가 숫자가 아니면 네트워크를 부르지 않는다", async () => {
    const fetchMock = stubFetch(new Response("{}", { status: 200 }));
    expect(await fetchGammaMarketById("abc")).toBeNull();
    expect(await fetchGammaMarketById("0x1234")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("응답이 실패하거나 비어 있으면 null — 0으로 채우지 않는다", async () => {
    stubFetch(new Response("nope", { status: 500 }));
    expect(await fetchGammaMarketById("5194534")).toBeNull();

    stubFetch(() => Promise.reject(new Error("network")));
    expect(await fetchGammaMarketById("5194534")).toBeNull();

    stubFetch(new Response("null", { status: 200 }));
    expect(await fetchGammaMarketById("5194534")).toBeNull();
  });
});
