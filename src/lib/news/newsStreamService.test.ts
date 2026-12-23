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
  d1Gate: null as null | Promise<void>,
  needsTranslation: false,
  translateGate: null as null | Promise<void>,
  translated: 0,
}));

vi.mock("@/db", () => ({
  getDb: async () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            if (state.d1Gate) await state.d1Gate;
            return state.rows;
          },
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
  ensureLocalizedNewsPayload: async (payload: unknown) => {
    state.translated += 1;
    if (state.translateGate) await state.translateGate;
    return payload;
  },
  localizeCachedPayload: (payload: unknown) => payload,
  needsLocalization: () => state.needsTranslation,
}));

import {
  NEWS_D1_STALE_TTL_MS,
  NEWS_D1_TTL_MS,
  readNewsStreamFromD1,
} from "@/lib/news/d1NewsSnapshots";
import {
  NEWS_BUILD_STALE_MS,
  ageNewsMemoryCacheForTest,
  ageNewsStreamBuildForTest,
  buildAndCacheNewsStream,
  canonicalNewsPackages,
  isLocalizationRepairInFlight,
  isNewsStreamBuildInFlight,
  newsCacheKey,
  readNewsMemoryCache,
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
  // 빌드 안에서 다른 판의 넘김 목록과 앞 사본 번역(`translationCarry.ts`)을 D1에서 더 읽는다 — 몇 틱 더 기다린다
  for (let i = 0; i < 30; i++) await Promise.resolve();
}

beforeEach(() => {
  resetNewsStreamCacheForTest();
  state.rows = [];
  state.builds = 0;
  state.buildGate = null;
  state.failBuild = false;
  state.d1Gate = null;
  state.needsTranslation = false;
  state.translateGate = null;
  state.translated = 0;
});

afterEach(() => {
  state.buildGate = null;
  state.d1Gate = null;
  state.translateGate = null;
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
    expect(result.payload.pending).toBeUndefined();
    expect(state.builds).toBe(1);
  });
});

describe("resolveNewsStream — 첫 응답 예산", () => {
  it("새 빌드가 예산을 넘기면 「모으는 중」으로 먼저 응답한다", async () => {
    const gate = deferred();
    state.buildGate = gate.promise;

    const startedAt = Date.now();
    const result = await resolveNewsStream({ lang: "ko", budgetMs: 40 });
    const elapsed = Date.now() - startedAt;

    expect(result.source).toBe("warming");
    expect(result.payload.pending).toBe(true);
    expect(result.payload.verified).toEqual([]);
    expect(elapsed).toBeLessThan(500);
    // 빌드는 취소되지 않고 계속 돈다 — 다음 요청이 그 결과를 받는다
    expect(state.builds).toBe(1);
    expect(isNewsStreamBuildInFlight(KEY)).toBe(true);

    gate.resolve();
    await vi.waitFor(() => expect(isNewsStreamBuildInFlight(KEY)).toBe(false));
    const next = await resolveNewsStream({ lang: "ko", budgetMs: 40 });
    expect(next.source).toBe("memory");
    expect(state.builds).toBe(1);
  });

  it("D1 읽기가 예산을 넘기면 빈 사본을 기다리지 않는다", async () => {
    const gate = deferred();
    state.d1Gate = gate.promise;
    state.buildGate = gate.promise;

    const startedAt = Date.now();
    const result = await resolveNewsStream({ lang: "ko", budgetMs: 40, d1BudgetMs: 40 });
    const elapsed = Date.now() - startedAt;

    expect(elapsed).toBeLessThan(500);
    expect(result.source).toBe("warming");

    gate.resolve();
    await vi.waitFor(() => expect(isNewsStreamBuildInFlight(KEY)).toBe(false));
  });

  it("예산 안에 못 받은 D1 사본도 늦게 오면 메모리에 올려 다음 요청이 받는다", async () => {
    const d1 = deferred();
    const build = deferred();
    state.d1Gate = d1.promise;
    state.buildGate = build.promise;
    state.rows = [snapshotRow(60_000)];

    const first = await resolveNewsStream({ lang: "ko", budgetMs: 40, d1BudgetMs: 40 });
    expect(first.source).toBe("warming");
    expect(first.d1?.outcome).toBe("timeout");

    expect(readNewsMemoryCache(KEY)).toBeNull();
    d1.resolve();
    await vi.waitFor(() => expect(readNewsMemoryCache(KEY)).not.toBeNull());

    const next = await resolveNewsStream({ lang: "ko", budgetMs: 40 });
    expect(next.source).toBe("memory");

    build.resolve();
    await vi.waitFor(() => expect(isNewsStreamBuildInFlight(KEY)).toBe(false));
  });

  it("너무 오래 걸린 진행 중 빌드는 얼어붙은 것으로 보고 새로 시작한다", async () => {
    const frozen = deferred();
    state.buildGate = frozen.promise;

    const first = await resolveNewsStream({ lang: "ko", budgetMs: 40 });
    expect(first.source).toBe("warming");
    expect(state.builds).toBe(1);

    // 응답 뒤에 실행이 멈춘 인스턴스: 약속은 끝나지 않은 채 남아 있다
    ageNewsStreamBuildForTest(KEY, NEWS_BUILD_STALE_MS + 1_000);
    state.buildGate = null;

    const next = await resolveNewsStream({ lang: "ko", budgetMs: 200 });
    expect(next.source).toBe("live");
    expect(state.builds).toBe(2);

    frozen.resolve();
    await vi.waitFor(() => expect(isNewsStreamBuildInFlight(KEY)).toBe(false));
  });

  it("이미 긁어 둔 사본은 예산 안에 바로 돌려준다", async () => {
    state.buildGate = Promise.resolve();
    await buildAndCacheNewsStream({ lang: "ko" });
    state.builds = 0;

    const result = await resolveNewsStream({ lang: "ko", budgetMs: 40 });
    expect(result.source).toBe("memory");
    expect(state.builds).toBe(0);
  });
});

describe("resolveNewsStream — 번역은 뒤에서", () => {
  it("캐시 사본에 번역이 빠져 있어도 응답을 붙잡지 않는다", async () => {
    const gate = deferred();
    state.needsTranslation = true;
    state.translateGate = gate.promise;
    state.rows = [snapshotRow(60_000)];

    const startedAt = Date.now();
    const result = await resolveNewsStream({ lang: "ko", budgetMs: 40 });
    const elapsed = Date.now() - startedAt;

    expect(result.source).toBe("d1");
    expect(elapsed).toBeLessThan(500);
    expect(isLocalizationRepairInFlight(KEY)).toBe(true);

    gate.resolve();
    await vi.waitFor(() => expect(isLocalizationRepairInFlight(KEY)).toBe(false));
    expect(state.translated).toBe(1);
  });

  it("번역이 필요 없는 사본은 번역 작업을 걸지 않는다", async () => {
    state.rows = [snapshotRow(60_000)];
    await resolveNewsStream({ lang: "ko", budgetMs: 40 });
    expect(state.translated).toBe(0);
  });
});

describe("resolveNewsStream — D1을 못 읽을 때 (2026-12-23)", () => {
  it("90초 지난 메모리 사본이라도 빈 화면 대신 내려보내고 뒤에서 새로 긁는다", async () => {
    state.buildGate = Promise.resolve();
    await buildAndCacheNewsStream({ lang: "ko" });
    state.builds = 0;
    ageNewsMemoryCacheForTest(KEY, 5 * 60_000);
    const d1 = deferred();
    const build = deferred();
    state.d1Gate = d1.promise;
    state.buildGate = build.promise;

    const result = await resolveNewsStream({ lang: "ko", budgetMs: 40, d1BudgetMs: 40 });
    expect(result.source).toBe("memory");
    expect(result.stale).toBe(true);
    expect(result.payload.pending).toBeUndefined();
    expect(result.d1?.outcome).toBe("timeout");
    expect(isNewsStreamBuildInFlight(KEY)).toBe(true);

    d1.resolve();
    build.resolve();
    await vi.waitFor(() => expect(isNewsStreamBuildInFlight(KEY)).toBe(false));
  });

  it("2시간 넘은 메모리 사본은 쓰지 않는다", async () => {
    state.buildGate = Promise.resolve();
    await buildAndCacheNewsStream({ lang: "ko" });
    ageNewsMemoryCacheForTest(KEY, NEWS_D1_STALE_TTL_MS + 60_000);
    const gate = deferred();
    state.d1Gate = gate.promise;
    state.buildGate = gate.promise;

    const result = await resolveNewsStream({ lang: "ko", budgetMs: 40, d1BudgetMs: 40 });
    expect(result.source).toBe("warming");

    gate.resolve();
    await vi.waitFor(() => expect(isNewsStreamBuildInFlight(KEY)).toBe(false));
  });

  it("D1 읽기는 첫 응답 예산보다 길게 기다려 사본을 받는다", async () => {
    const d1 = deferred();
    state.d1Gate = d1.promise;
    state.rows = [snapshotRow(60_000)];
    setTimeout(() => d1.resolve(), 120);

    const result = await resolveNewsStream({ lang: "ko", budgetMs: 40, d1BudgetMs: 1_000 });
    expect(result.source).toBe("d1");
    expect(result.d1?.outcome).toBe("hit");
  });
});

describe("기본 판과 같은 빌드는 한 사본을 쓴다", () => {
  it("분쟁 감시·전선 판은 기본 판 키로 접는다", () => {
    expect(newsCacheKey(["conflict-watch"], "en")).toBe("default:en");
    expect(newsCacheKey(["frontline-live"], "ko")).toBe("default:ko");
    expect(canonicalNewsPackages(["conflict-watch"])).toBeUndefined();
  });

  it("경제 피드를 부르는 판은 따로 둔다", () => {
    expect(newsCacheKey(["geo-trader"], "ko")).toBe("geo-trader:ko");
    expect(newsCacheKey(["maritime"], "en")).toBe("maritime:en");
    expect(newsCacheKey(["conflict-watch", "geo-trader"], "ko")).toBe("conflict-watch,geo-trader:ko");
  });
});
