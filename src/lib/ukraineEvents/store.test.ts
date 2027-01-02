import { afterEach, describe, expect, it, vi } from "vitest";
import { GRID_TYPES, gridShardKey } from "./grid";
import { loadUkraineGridShards } from "./store";

const shardJson = (month: string) =>
  JSON.stringify({ v: 1, month, types: GRID_TYPES, rows: [[1, 4850, 3700, 1, 2, 1]] });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function useRestEnv() {
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "acc");
  vi.stubEnv("CLOUDFLARE_R2_API_TOKEN", "tok");
}

describe("loadUkraineGridShards (R2 REST)", () => {
  it("없는 달은 missing, 못 읽은 달은 failed에도 적고, 달 순서를 지킨다", async () => {
    useRestEnv();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.endsWith(gridShardKey("2026-11"))) return new Response(null, { status: 404 });
        if (url.endsWith(gridShardKey("2026-12"))) return new Response("boom", { status: 500 });
        return new Response(shardJson("2027-01"), { status: 200 });
      }),
    );
    const out = await loadUkraineGridShards(["2026-11", "2026-12", "2027-01"]);
    expect(out.shards.map((s) => s.month)).toEqual(["2027-01"]);
    expect(out.missing).toEqual(["2026-11", "2026-12"]);
    expect(out.failed).toEqual(["2026-12"]);
  });

  it("응답이 멈추면 시한 안에 끊고 그 달을 failed로 돌린다", async () => {
    useRestEnv();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
          }),
      ),
    );
    const started = Date.now();
    const out = await loadUkraineGridShards(["2026-12", "2027-01"], { timeoutMs: 50 });
    expect(out.shards).toEqual([]);
    expect(out.failed).toEqual(["2026-12", "2027-01"]);
    expect(Date.now() - started).toBeLessThan(2_000);
  });
});
