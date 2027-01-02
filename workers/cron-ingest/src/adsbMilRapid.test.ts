import { afterEach, describe, expect, it, vi } from "vitest";
import { runAdsbMilRapid } from "./adsbMilRapid";
import type { IngestEnv } from "./env";

const KEY = "0123456789msh0123456789abcdefp0123456jsn0123456789abcdef";

function env(counter: { n: number } | null, key = KEY): IngestEnv {
  const statement = { bind: () => statement, first: async () => counter, run: async () => ({}) };
  return {
    ADSBEXCHANGE_API_KEY: key,
    DB: { prepare: () => statement, batch: async () => [] },
  } as unknown as IngestEnv;
}

afterEach(() => vi.unstubAllGlobals());

describe("RapidAPI 전 세계 군용기", () => {
  it("/v2/mil/ 만 부르고 받은 군용기를 모두 싣는다", async () => {
    const urls: string[] = [];
    // 한 격자에 몰린 120대 — 예전 상한(40)이면 잘렸다
    const ac = Array.from({ length: 120 }, (_, i) => ({ hex: `ae${1000 + i}`, lat: 38, lon: -77, dbFlags: 1 }));
    vi.stubGlobal("fetch", vi.fn(async (u: string) => { urls.push(u); return new Response(JSON.stringify({ ac })); }));
    const result = await runAdsbMilRapid(env({ n: 1 }));
    expect(urls).toEqual(["https://adsbexchange-com1.p.rapidapi.com/v2/mil/"]);
    expect(result.count).toBe(120);
  });

  it("월 상한에 닿거나 RapidAPI 키가 아니면 부르지 않는다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await runAdsbMilRapid(env(null))).called).toBe(false);
    expect((await runAdsbMilRapid(env({ n: 1 }, "gateway-key"))).called).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
