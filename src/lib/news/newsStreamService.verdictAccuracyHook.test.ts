import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NewsStreamPayload } from "@/lib/news/types";

/**
 * 뉴스 스트림 빌드가 사건 배지 판정 기록 훅을 부르는지 — 번역 전 원문 페이로드로 한 번.
 * 기록은 best-effort라 빌드·응답을 막지 않는다.
 */
const state = vi.hoisted(() => ({
  payload: null as NewsStreamPayload | null,
  calls: [] as NewsStreamPayload[],
  failRecord: false,
  writes: [] as string[],
  releaseWrite: null as null | (() => void),
}));

vi.mock("@/lib/verdictAccuracyStore", () => ({
  recordNewsVerdicts: async (payload: NewsStreamPayload) => {
    state.calls.push(payload);
    if (state.failRecord) throw new Error("store should never throw, but if it did the build survives");
    return { ok: true, inserted: 1, updated: 0 };
  },
}));

vi.mock("@/lib/news/pipeline", () => ({
  buildNewsStream: async () => state.payload,
}));

vi.mock("@/lib/news/translateNews", () => ({
  translateNewsStreamPayload: async (payload: unknown) => payload,
  ensureLocalizedNewsPayload: async (payload: unknown) => payload,
  localizeCachedPayload: (payload: unknown) => payload,
  needsLocalization: () => false,
}));

vi.mock("@/lib/news/d1NewsSnapshots", () => ({
  NEWS_D1_TTL_MS: 600_000,
  readNewsStreamFromD1: async () => null,
  writeNewsStreamToD1: async (options: { cacheKey: string }) => {
    if (state.releaseWrite === null) {
      state.writes.push(options.cacheKey);
      return true;
    }
    await new Promise<void>((resolve) => {
      state.releaseWrite = resolve;
    });
    state.writes.push(options.cacheKey);
    return true;
  },
  noteNewsBuild: () => undefined,
}));

function basePayload(): NewsStreamPayload {
  return {
    fetchedAt: "2026-12-21T00:00:00.000Z",
    hero: {
      id: "news-1",
      title: "Iran seizes tanker near Strait of Hormuz",
      link: "https://example.com/news/1",
      source: "Reuters",
      publisher: "Reuters",
      pubDate: "2026-12-21T00:00:00.000Z",
      theater: "middle-east",
      trustTier: 1,
      heroStatus: "confirmed",
      urgencyScore: 80,
      breakingGrade: 8,
      breakingRank: "A",
      ageMinutes: 5,
      clusterId: "hormuz-iran-seizes-strait-tanker",
      verdict: {
        verdict: "likely",
        independentCount: 1,
        sources: ["Reuters"],
        partyOnly: false,
        tier1Confirmed: true,
      },
    },
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: { total: 1, tier1: 1, tier2: 0, tier3: 0, theaters: {} as never },
  };
}

beforeEach(async () => {
  state.payload = basePayload();
  state.calls = [];
  state.failRecord = false;
  state.writes = [];
  state.releaseWrite = null;
  const mod = await import("./newsStreamService");
  mod.resetNewsStreamCacheForTest();
});

describe("사건 배지 판정 기록 훅", () => {
  it("뉴스 빌드가 끝나면 원문 페이로드로 recordNewsVerdicts를 한 번 부른다", async () => {
    const { buildAndCacheNewsStream } = await import("./newsStreamService");
    await buildAndCacheNewsStream({ lang: "ko" });
    expect(state.calls).toHaveLength(1);
    expect(state.calls[0]).toBe(state.payload);
    expect(state.calls[0]!.hero?.clusterId).toBe("hormuz-iran-seizes-strait-tanker");
    expect(state.calls[0]!.hero?.verdict?.verdict).toBe("likely");
  });
});

describe("빌드가 D1 쓰기까지 기다린다 (2026-12-23)", () => {
  it("쓰기가 끝나기 전에는 빌드 약속이 풀리지 않는다", async () => {
    const mod = await import("./newsStreamService");
    state.releaseWrite = () => undefined;
    let done = false;
    const task = mod.buildAndCacheNewsStream({ lang: "ko" }).then(() => {
      done = true;
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(done).toBe(false);
    state.releaseWrite?.();
    await task;
    expect(done).toBe(true);
    expect(state.writes).toEqual(["default:ko"]);
  });
});
