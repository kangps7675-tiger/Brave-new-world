import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 속보 캐시 — 신선하지 않아도 최근 스냅샷을 먼저 내려보내고, 새 RSS는 뒤에서 긁는다.
 * (/api/news-stream 이 20~60초 멈추던 자리)
 */

const state = vi.hoisted(() => ({
  rows: [] as Array<{ payloadJson: string; fetchedAt: string }>,
  builds: 0,
  buildGate: null as null | Promise<void>,
  failBuild: false,
}));

vi.mock("@/db", () => ({
  getDb: async () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => state.rows,
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/news/pipeline", () => ({
  buildNewsStream: async () => {
    state.builds += 1;
    if (state.buildGate) await state.buildGate;
    if (state.failBuild) throw new Error("RSS 죽음");
    return {
      fetchedAt: new Date().toISOString(),
      hero: null,
      flashHeroes: [],
      verified: [],
      stateMedia: [],
      stats: { total: 0, tier1: 0, tier2: 0, tier3: 0, economy: 0, theaters: {} },
    };
  },
}));

vi.mock("@/lib/news/translateNews", () => ({
  translateNewsStreamPayload: async (payload: unknown) => payload,
  ensureLocalizedNewsPayload: async (payload: unknown) => payload,
}));

import {
  NEWS_D1_STALE_TTL_MS,
  NEWS_D1_TTL_MS,
  readNewsStreamFromD1,
} from "@/lib/news/d1NewsSnapshots";
import {
  buildAndCacheNewsStream,
  isNewsStreamBuildInFlight,
  newsCacheKey,
  resetNewsStreamCacheForTest,
  resolveNewsStream,
} from "@/lib/news/newsStreamService";

const KEY = newsCacheKey(undefined, "ko");

function snapshotRow(ageMs: number) {
  return {
    payloadJson: JSON.stringify({
      fetchedAt: new Date(Date.now() - ageMs).toISOString(),
      hero: null,
      flashHeroes: [],
      verified: [],
      stateMedia: [],
      stats: { total: 0, tier1: 0, tier2: 0, tier3: 0, economy: 0, theaters: {} },
    }),
    fetchedAt: new Date(Date.now() - ageMs).toISOString(),
  };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  resetNewsStreamCacheForTest();
  state.rows = [];
  state.builds = 0;
  state.buildGate = null;
  state.failBuild = false;
});

afterEach(() => {
  state.buildGate = null;
});

describe("D1 스냅샷 읽기", () => {
  it("10분 안쪽이면 신선한 사본으로 돌려준다", async () => {
    state.rows = [snapshotRow(60_000)];
    const snap = await readNewsStreamFromD1(KEY, NEWS_D1_TTL_MS);
    expect(snap?.stale).toBe(false);
    expect(snap?.ageMs).toBeGreaterThanOrEqual(50_000);
  });

  it("TTL이 지나도 2시간 안쪽이면 stale로 표시해 돌려준다", async () => {
    state.rows = [snapshotRow(30 * 60_000)];
    const snap = await readNewsStreamFromD1(KEY, NEWS_D1_TTL_MS);
    expect(snap).not.toBeNull();
    expect(snap?.stale).toBe(true);
    expect(snap?.payload.verified).toEqual([]);
  });

  it("2시간이 넘으면 버린다", async () => {
    state.rows = [snapshotRow(NEWS_D1_STALE_TTL_MS + 60_000)];
    expect(await readNewsStreamFromD1(KEY, NEWS_D1_TTL_MS)).toBeNull();
  });

  it("깨진 JSON은 버린다", async () => {
    state.rows = [{ payloadJson: "{", fetchedAt: new Date().toISOString() }];
    expect(await readNewsStreamFromD1(KEY, NEWS_D1_TTL_MS)).toBeNull();
  });
});

describe("resolveNewsStream — 지난 사본 먼저, 새 RSS는 뒤에서", () => {
  it("stale 스냅샷이 있으면 빌드가 끝나기 전에 바로 돌려준다", async () => {
    const gate = deferred();
    state.buildGate = gate.promise;
    state.rows = [snapshotRow(40 * 60_000)];

    const result = await resolveNewsStream({ lang: "ko" });

    expect(result.source).toBe("d1");
    expect(result.stale).toBe(true);
    expect(state.builds).toBe(1);
    expect(isNewsStreamBuildInFlight(KEY)).toBe(true);

    gate.resolve();
    await vi.waitFor(() => expect(isNewsStreamBuildInFlight(KEY)).toBe(false));
  });

  it("신선한 스냅샷이면 새로 긁지 않는다", async () => {
    state.rows = [snapshotRow(60_000)];
    const result = await resolveNewsStream({ lang: "ko" });
    expect(result.source).toBe("d1");
    expect(result.stale).toBe(false);
    expect(state.builds).toBe(0);
  });

  it("같은 키로 요청이 몰려도 빌드는 한 번만 돈다", async () => {
    const gate = deferred();
    state.buildGate = gate.promise;
    state.rows = [snapshotRow(30 * 60_000)];

    const [a, b] = await Promise.all([
      resolveNewsStream({ lang: "ko" }),
      resolveNewsStream({ lang: "ko" }),
    ]);

    expect(a.payload).toEqual(b.payload);
    expect(state.builds).toBe(1);

    gate.resolve();
    await vi.waitFor(() => expect(isNewsStreamBuildInFlight(KEY)).toBe(false));
  });

  it("같은 키를 동시에 빌드하면 한 약속을 함께 기다린다", async () => {
    const gate = deferred();
    state.buildGate = gate.promise;

    const first = buildAndCacheNewsStream({ lang: "ko" });
    const second = buildAndCacheNewsStream({ lang: "ko" });
    expect(state.builds).toBe(1);

    gate.resolve();
    const [p1, p2] = await Promise.all([first, second]);
    expect(p1).toBe(p2);
    expect(isNewsStreamBuildInFlight(KEY)).toBe(false);
  });

  it("갱신이 끝나면 메모리 사본이 신선한 것으로 바뀐다", async () => {
    const gate = deferred();
    state.buildGate = gate.promise;
    state.rows = [snapshotRow(30 * 60_000)];

    const stale = await resolveNewsStream({ lang: "ko" });
    expect(stale.stale).toBe(true);

    gate.resolve();
    await flush();

    const fresh = await resolveNewsStream({ lang: "ko" });
    expect(fresh.source).toBe("memory");
    expect(fresh.stale).toBe(false);
    expect(state.builds).toBe(1);
  });

  it("백그라운드 갱신이 실패해도 응답은 그대로 나간다", async () => {
    state.failBuild = true;
    state.rows = [snapshotRow(30 * 60_000)];

    const result = await resolveNewsStream({ lang: "ko" });
    expect(result.source).toBe("d1");
    expect(result.stale).toBe(true);

    await flush();
    expect(isNewsStreamBuildInFlight(KEY)).toBe(false);
  });

  it("사본이 아예 없으면 지금처럼 새로 긁어서 준다", async () => {
    const result = await resolveNewsStream({ lang: "ko" });
    expect(result.source).toBe("live");
    expect(result.stale).toBeUndefined();
    expect(state.builds).toBe(1);
  });
});
