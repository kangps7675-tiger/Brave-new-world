import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GROUND_FIRMS_MIN_ZOOM,
  GROUND_INFRA_CACHE_MAX,
  GROUND_INFRA_CACHE_TTL_MS,
  GROUND_OSM_INFRA_MIN_ZOOM,
  GROUND_WIRING_MIN_ZOOM,
  InfraLruCache,
  __groundInfraCachesForTests,
  __resetGroundInfraCachesForTests,
  fetchPipelineLayer,
} from "./useGroundInfraData";

const readSelf = () =>
  readFileSync(new URL("./useGroundInfraData.ts", import.meta.url), "utf8");

function abortError(): Error {
  const err = new Error("The operation was aborted.");
  err.name = "AbortError";
  return err;
}

describe("InfraLruCache — 상한·LRU·TTL", () => {
  it("상한을 넘으면 가장 오래된 항목부터 밀어낸다", () => {
    const cache = new InfraLruCache<number>(3);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("c", 3);
    expect(cache.size).toBe(3);
    expect(cache.keys()).toEqual(["a", "b", "c"]);

    cache.set("d", 4);
    expect(cache.size).toBe(3);
    expect(cache.get("a")).toBeUndefined();
    expect(cache.keys()).toEqual(["b", "c", "d"]);
    expect(cache.get("b")).toBe(2);
    expect(cache.get("c")).toBe(3);
    expect(cache.get("d")).toBe(4);
  });

  it("조회한 항목은 최신 자리로 옮겨져 다음 evict에서 살아남는다", () => {
    const cache = new InfraLruCache<number>(3);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("c", 3);
    // a를 다시 보면 a가 가장 최신이 된다 (FIFO였다면 b가 아니라 a가 먼저 밀려났을 것)
    expect(cache.get("a")).toBe(1);
    expect(cache.keys()).toEqual(["b", "c", "a"]);

    cache.set("d", 4);
    expect(cache.keys()).toEqual(["c", "a", "d"]);
    expect(cache.get("b")).toBeUndefined();
    // a를 한 번 더 조회했으니 이제 a가 가장 최신, c가 가장 오래됐다
    expect(cache.get("a")).toBe(1);
    expect(cache.keys()).toEqual(["c", "d", "a"]);

    cache.set("e", 5);
    expect(cache.keys()).toEqual(["d", "a", "e"]);
    expect(cache.get("c")).toBeUndefined();
  });

  it("같은 키를 다시 넣으면 중복 없이 최신 자리와 새 시각으로 갱신된다", () => {
    let now = 0;
    const cache = new InfraLruCache<string>(2, 1000, () => now);
    cache.set("a", "old");
    cache.set("b", "b");
    now = 900;
    cache.set("a", "new");
    expect(cache.size).toBe(2);
    expect(cache.keys()).toEqual(["b", "a"]);
    expect(cache.get("a")).toBe("new");
  });

  it("TTL이 지난 항목은 hit 시 지우고 undefined를 돌려준다", () => {
    let now = 1_000;
    const cache = new InfraLruCache<string>(4, 600, () => now);
    cache.set("a", "v");
    now = 1_599;
    expect(cache.get("a")).toBe("v");
    expect(cache.size).toBe(1);

    now = 1_600;
    expect(cache.get("a")).toBeUndefined();
    expect(cache.size).toBe(0);
    expect(cache.keys()).toEqual([]);
  });

  it("TTL은 키마다 따로 흐른다 — 오래된 항목만 만료된다", () => {
    let now = 0;
    const cache = new InfraLruCache<string>(4, 1000, () => now);
    cache.set("old", "1");
    now = 600;
    cache.set("new", "2");
    now = 1000;
    expect(cache.get("old")).toBeUndefined();
    expect(cache.get("new")).toBe("2");
    expect(cache.keys()).toEqual(["new"]);
  });

  it("clear는 모든 항목을 비운다", () => {
    const cache = new InfraLruCache<number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.clear();
    expect(cache.size).toBe(0);
    expect(cache.get("a")).toBeUndefined();
  });
});

describe("지상 인프라 모듈 캐시 4종", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-30T00:00:00Z"));
    __resetGroundInfraCachesForTests();
  });

  afterEach(() => {
    __resetGroundInfraCachesForTests();
    vi.useRealTimers();
  });

  it("상한은 예전 48에서 12~16으로 줄었다", () => {
    expect(GROUND_INFRA_CACHE_MAX).toEqual({
      pipeline: 12,
      osm: 12,
      telecomExtras: 16,
      fires: 16,
    });
    expect(GROUND_INFRA_CACHE_TTL_MS).toBe(10 * 60 * 1000);
  });

  it("pipelineCache는 12개, osmCache는 12개에서 가장 오래된 키를 밀어낸다", () => {
    const { pipelineCache, osmCache } = __groundInfraCachesForTests;
    for (let i = 0; i < 13; i += 1) pipelineCache.set(`p${i}`, []);
    expect(pipelineCache.size).toBe(12);
    expect(pipelineCache.get("p0")).toBeUndefined();
    expect(pipelineCache.get("p1")).toBeDefined();

    for (let i = 0; i < 13; i += 1) {
      osmCache.set(`o${i}`, { lines: [], substations: [], telecomSites: [], fetchedAt: i });
    }
    expect(osmCache.size).toBe(12);
    expect(osmCache.get("o0")).toBeUndefined();
    expect(osmCache.get("o12")?.fetchedAt).toBe(12);
  });

  it("telecomExtrasCache·firesCache는 16개에서 가장 오래된 키를 밀어낸다", () => {
    const { telecomExtrasCache, firesCache } = __groundInfraCachesForTests;
    for (let i = 0; i < 17; i += 1) {
      telecomExtrasCache.set(`t${i}`, { cableLandings: [], submarinePaths: [] });
    }
    expect(telecomExtrasCache.size).toBe(16);
    expect(telecomExtrasCache.get("t0")).toBeUndefined();
    expect(telecomExtrasCache.get("t16")).toBeDefined();

    for (let i = 0; i < 17; i += 1) firesCache.set(`f${i}`, []);
    expect(firesCache.size).toBe(16);
    expect(firesCache.get("f0")).toBeUndefined();
    expect(firesCache.get("f1")).toBeDefined();
  });

  it("모듈 캐시도 조회한 항목은 LRU로 살려 두고, 10분이 지나면 재조회 대상이 된다", () => {
    const { firesCache } = __groundInfraCachesForTests;
    for (let i = 0; i < 16; i += 1) firesCache.set(`f${i}`, []);
    // 가장 오래된 f0을 다시 조회하면 최신 자리로 옮겨진다
    expect(firesCache.get("f0")).toEqual([]);
    firesCache.set("f16", []);
    expect(firesCache.get("f1")).toBeUndefined();
    expect(firesCache.get("f0")).toEqual([]);

    vi.advanceTimersByTime(GROUND_INFRA_CACHE_TTL_MS - 1);
    expect(firesCache.get("f0")).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(firesCache.get("f0")).toBeUndefined();
    // 만료된 항목은 hit 시 캐시에서 지워진다(다음 조회는 fetch로 간다)
    expect(firesCache.keys()).not.toContain("f0");
  });

  it("__resetGroundInfraCachesForTests는 네 캐시를 모두 비운다", () => {
    const caches = __groundInfraCachesForTests;
    caches.pipelineCache.set("p", []);
    caches.osmCache.set("o", { lines: [], substations: [], telecomSites: [], fetchedAt: 0 });
    caches.telecomExtrasCache.set("t", { cableLandings: [], submarinePaths: [] });
    caches.firesCache.set("f", []);
    __resetGroundInfraCachesForTests();
    expect(caches.pipelineCache.size).toBe(0);
    expect(caches.osmCache.size).toBe(0);
    expect(caches.telecomExtrasCache.size).toBe(0);
    expect(caches.firesCache.size).toBe(0);
  });
});

describe("fetchPipelineLayer — signal 전달과 abort 조용한 무시", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("fetch에 AbortController.signal과 cache:no-store를 그대로 넘긴다", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ paths: [{ id: "p1" }, { id: "p2" }] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const params = new URLSearchParams({ lat: "33.4", lng: "126.5", radius: "8", tier: "near" });
    const paths = await fetchPipelineLayer("gas-pipelines", params, controller.signal);

    expect(paths).toEqual([{ id: "p1" }, { id: "p2" }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`/api/layers/viewport-paths?lat=33.4&lng=126.5&radius=8&tier=near&layer=gas-pipelines`);
    expect(init).toEqual({ cache: "no-store", signal: controller.signal });
    expect(init?.signal).toBe(controller.signal);
  });

  it("원래 params 객체를 바꾸지 않는다(layer만 얹은 사본으로 요청)", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ paths: [] }) }));
    vi.stubGlobal("fetch", fetchMock);
    const params = new URLSearchParams({ lat: "1", lng: "2" });
    await fetchPipelineLayer("oil-pipelines", params, new AbortController().signal);
    expect(params.has("layer")).toBe(false);
    expect(params.has("viewerMode")).toBe(false);
  });

  it("AbortError로 끝나면 던지지 않고 빈 목록으로 조용히 돌려준다", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn(async () => {
      throw abortError();
    });
    vi.stubGlobal("fetch", fetchMock);
    controller.abort();

    await expect(
      fetchPipelineLayer("subsea-pipelines", new URLSearchParams({ lat: "1", lng: "2" }), controller.signal),
    ).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.signal?.aborted).toBe(true);
  });

  it("이미 abort된 signal이면 fetch가 거절해도 빈 목록이고 다시 부르지 않는다", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (init?.signal?.aborted) return Promise.reject(abortError());
      return Promise.resolve({ ok: true, json: async () => ({ paths: [{ id: "x" }] }) });
    });
    vi.stubGlobal("fetch", fetchMock);

    const paths = await fetchPipelineLayer(
      "oil-pipelines",
      new URLSearchParams({ lat: "1", lng: "2" }),
      controller.signal,
    );
    expect(paths).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("네트워크 오류·비정상 응답도 조용한 폴백(빈 목록)이다", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ paths: [{ id: "x" }] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ paths: "nope" }) });
    vi.stubGlobal("fetch", fetchMock);
    const parent = new AbortController();
    const params = new URLSearchParams({ lat: "1", lng: "2" });

    await expect(fetchPipelineLayer("oil-pipelines", params, parent.signal)).resolves.toEqual([]);
    await expect(fetchPipelineLayer("gas-pipelines", params, parent.signal)).resolves.toEqual([]);
    await expect(fetchPipelineLayer("subsea-pipelines", params, parent.signal)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe("호출부 배선과 기존 기준값 고정", () => {
  it("파이프라인 3개 레이어 호출 모두 controller.signal을 넘긴다", () => {
    const src = readSelf();
    expect(src).toContain('fetchPipelineLayer("oil-pipelines", base, controller.signal)');
    expect(src).toContain('fetchPipelineLayer("gas-pipelines", base, controller.signal)');
    expect(src).toContain('fetchPipelineLayer("subsea-pipelines", base, controller.signal)');
    // 상한 48짜리 옛 FIFO 헬퍼는 남아 있지 않다
    expect(src).not.toContain("const MAX_CACHE = 48");
    expect(src).not.toContain("putCache(");
  });

  it("줌 임계값은 그대로다", () => {
    expect(GROUND_WIRING_MIN_ZOOM).toBe(5.5);
    expect(GROUND_OSM_INFRA_MIN_ZOOM).toBe(9);
    expect(GROUND_FIRMS_MIN_ZOOM).toBe(6.5);
  });
});
