import { afterEach, describe, expect, it, vi } from "vitest";
import { keepAliveAfterResponse, runtimeWaitUntil } from "@/lib/server/afterResponse";

const VERCEL = Symbol.for("@vercel/request-context");
const CLOUDFLARE = Symbol.for("__cloudflare-context__");
const scope = globalThis as unknown as Record<symbol, unknown>;

afterEach(() => {
  delete scope[VERCEL];
  delete scope[CLOUDFLARE];
});

describe("keepAliveAfterResponse", () => {
  it("Vercel 요청 컨텍스트가 있으면 waitUntil에 작업을 맡긴다", async () => {
    const waitUntil = vi.fn();
    scope[VERCEL] = { get: () => ({ waitUntil }) };

    const task = Promise.resolve(7);
    await expect(keepAliveAfterResponse(task)).resolves.toBe(7);
    expect(waitUntil).toHaveBeenCalledTimes(1);
  });

  it("OpenNext Cloudflare 컨텍스트면 ctx.waitUntil을 쓴다", () => {
    const ctx = { waitUntil: vi.fn() };
    scope[CLOUDFLARE] = { ctx };

    void keepAliveAfterResponse(Promise.resolve());
    expect(ctx.waitUntil).toHaveBeenCalledTimes(1);
  });

  it("맡긴 약속은 실패해도 거부되지 않는다", async () => {
    const handed: Array<Promise<unknown>> = [];
    scope[VERCEL] = { get: () => ({ waitUntil: (p: Promise<unknown>) => handed.push(p) }) };

    const task = Promise.reject(new Error("RSS 죽음"));
    await expect(keepAliveAfterResponse(task)).rejects.toThrow("RSS 죽음");
    expect(handed).toHaveLength(1);
    await expect(handed[0]).resolves.toBeUndefined();
  });

  it("런타임 컨텍스트가 없으면(next dev·테스트) 그냥 돌게 둔다", async () => {
    expect(runtimeWaitUntil()).toBeNull();
    await expect(keepAliveAfterResponse(Promise.resolve("ok"))).resolves.toBe("ok");
  });
});
