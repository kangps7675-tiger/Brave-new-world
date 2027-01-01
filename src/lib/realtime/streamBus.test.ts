import { describe, expect, it, vi } from "vitest";
import {
  IDLE_STREAM_SNAPSHOT,
  createStreamChannel,
  getStreamChannel,
  resetStreamBusForTests,
  streamSignature,
  subscribeStreamActivity,
  type StreamFetcher,
  type StreamScheduler,
} from "@/lib/realtime/streamBus";

function fakeScheduler() {
  let hidden = false;
  let handler: (() => void) | null = null;
  const scheduler: StreamScheduler = {
    start(fn) {
      handler = fn;
      return () => {
        if (handler === fn) handler = null;
      };
    },
    isHidden: () => hidden,
  };
  return {
    scheduler,
    tick() {
      if (!hidden && handler) handler();
    },
    setHidden(v: boolean) {
      hidden = v;
    },
    active: () => handler !== null,
  };
}

function jsonRes(body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json", ...headers },
  });
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

describe("중앙 스트림 버스 — 채널별 1회 fetch · 구독자 브로드캐스트", () => {
  it("구독자 둘이 같은 채널을 구독하면 fetch는 한 번, 둘 다 알림을 받는다", async () => {
    const sc = fakeScheduler();
    const fetcher = vi.fn<StreamFetcher>(async () =>
      jsonRes({ tickers: [{ symbol: "NVDA", price: 100 }] }),
    );
    const channel = createStreamChannel<{ tickers: { symbol: string; price: number }[] }>({
      id: "t1",
      url: "/api/stock-tickers",
      intervalMs: 30_000,
      fetcher,
      scheduler: sc.scheduler,
    });
    const a = vi.fn();
    const b = vi.fn();
    const unA = channel.subscribe(a);
    const unB = channel.subscribe(b);
    expect(channel.subscriberCount()).toBe(2);
    expect(fetcher).toHaveBeenCalledTimes(1);

    await flush();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    expect(channel.getSnapshot().data).toEqual({ tickers: [{ symbol: "NVDA", price: 100 }] });
    expect(channel.getSnapshot().version).toBe(1);
    expect(channel.getSnapshot().status).toBe("ready");

    unA();
    unB();
    expect(channel.subscriberCount()).toBe(0);
    expect(sc.active()).toBe(false);
  });

  it("진행 중 요청이 있으면 refresh는 새 요청 없이 같은 약속을 나눠 쓴다(dedupe)", async () => {
    const sc = fakeScheduler();
    const d = deferred<Response>();
    const fetcher = vi.fn<StreamFetcher>(() => d.promise);
    const channel = createStreamChannel<{ ok: boolean }>({
      id: "t2",
      url: "/api/x",
      intervalMs: 1000,
      fetcher,
      scheduler: sc.scheduler,
    });
    channel.subscribe(() => undefined);
    const p1 = channel.refresh();
    const p2 = channel.refresh();
    expect(p1).toBe(p2);
    expect(fetcher).toHaveBeenCalledTimes(1);
    d.resolve(jsonRes({ ok: true }));
    await flush();
    expect(channel.getSnapshot().data).toEqual({ ok: true });
  });

  it("구독자가 0명이 되면 타이머를 즉시 풀고 진행 중 요청을 끊는다", async () => {
    const sc = fakeScheduler();
    const d = deferred<Response>();
    const seen: { signal: AbortSignal | null } = { signal: null };
    const fetcher = vi.fn<StreamFetcher>((_url, init) => {
      seen.signal = init.signal;
      return d.promise;
    });
    const channel = createStreamChannel<unknown>({
      id: "t3",
      url: "/api/slow",
      intervalMs: 1000,
      fetcher,
      scheduler: sc.scheduler,
    });
    const un = channel.subscribe(() => undefined);
    await flush();
    expect(sc.active()).toBe(true);
    expect(seen.signal?.aborted).toBe(false);
    un();
    expect(sc.active()).toBe(false);
    expect(seen.signal?.aborted).toBe(true);
    d.reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
    await flush();
    // 끊긴 요청을 오류로 세지 않는다
    expect(channel.getSnapshot().status).toBe("idle");
    expect(channel.getSnapshot().error).toBeNull();
  });
});

describe("변경이 없으면 구독자 리렌더를 건너뛴다", () => {
  it("같은 본문(서명 동일)이 반복되면 알림·version이 오르지 않고 데이터 참조도 그대로다", async () => {
    const sc = fakeScheduler();
    const fetcher = vi.fn<StreamFetcher>(async () => jsonRes({ n: 1 }));
    const channel = createStreamChannel<{ n: number }>({
      id: "t4",
      url: "/api/same",
      intervalMs: 1000,
      fetcher,
      scheduler: sc.scheduler,
    });
    const listener = vi.fn();
    channel.subscribe(listener);
    await flush();
    expect(listener).toHaveBeenCalledTimes(1);
    const firstData = channel.getSnapshot().data;
    const firstChecked = channel.getSnapshot().checkedAt;

    sc.tick();
    await flush();
    sc.tick();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(channel.getSnapshot().version).toBe(1);
    expect(channel.getSnapshot().data).toBe(firstData);
    expect(channel.getSnapshot().checkedAt).not.toBeNull();
    expect(channel.getSnapshot().checkedAt!).toBeGreaterThanOrEqual(firstChecked ?? 0);
  });

  it("ETag가 같으면 If-None-Match를 보내고 304에서는 알리지 않는다", async () => {
    const sc = fakeScheduler();
    const seen: Array<Record<string, string>> = [];
    const fetcher = vi.fn<StreamFetcher>(async (_url, init) => {
      seen.push(init.headers);
      if (seen.length === 1) return jsonRes({ n: 2 }, { etag: '"v1"' });
      return new Response(null, { status: 304 });
    });
    const channel = createStreamChannel<{ n: number }>({
      id: "t5",
      url: "/api/etag",
      intervalMs: 1000,
      fetcher,
      scheduler: sc.scheduler,
    });
    const listener = vi.fn();
    channel.subscribe(listener);
    await flush();
    expect(listener).toHaveBeenCalledTimes(1);
    sc.tick();
    await flush();
    expect(seen[1]["If-None-Match"]).toBe('"v1"');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(channel.getSnapshot().version).toBe(1);
  });

  it("본문이 실제로 바뀌면 version이 오르고 한 번 알리며 활동 이벤트를 낸다", async () => {
    const sc = fakeScheduler();
    let n = 1;
    const fetcher = vi.fn<StreamFetcher>(async () => jsonRes({ n }));
    const channel = createStreamChannel<{ n: number }>({
      id: "t6",
      url: "/api/change",
      intervalMs: 1000,
      fetcher,
      scheduler: sc.scheduler,
    });
    const listener = vi.fn();
    const activity = vi.fn();
    const offActivity = subscribeStreamActivity(activity);
    channel.subscribe(listener);
    await flush();
    n = 2;
    sc.tick();
    await flush();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(channel.getSnapshot().version).toBe(2);
    expect(channel.getSnapshot().data).toEqual({ n: 2 });
    expect(activity).toHaveBeenCalledTimes(2);
    expect(activity.mock.calls[1][0]).toMatchObject({ channelId: "t6", version: 2 });
    offActivity();
  });

  it("streamSignature는 같은 본문에 같은 지문, 다른 본문에 다른 지문", () => {
    expect(streamSignature('{"a":1}')).toBe(streamSignature('{"a":1}'));
    expect(streamSignature('{"a":1}')).not.toBe(streamSignature('{"a":2}'));
  });
});

describe("숨은 탭 일시정지 · 실패 백오프 · 정리", () => {
  it("숨은 탭에서는 즉시 확인·주기 확인 모두 요청하지 않는다", async () => {
    const sc = fakeScheduler();
    sc.setHidden(true);
    const fetcher = vi.fn<StreamFetcher>(async () => jsonRes({ ok: true }));
    const channel = createStreamChannel<{ ok: boolean }>({
      id: "t7",
      url: "/api/hidden",
      intervalMs: 1000,
      fetcher,
      scheduler: sc.scheduler,
    });
    channel.subscribe(() => undefined);
    await flush();
    expect(fetcher).not.toHaveBeenCalled();
    sc.tick();
    await flush();
    expect(fetcher).not.toHaveBeenCalled();
    expect(channel.getSnapshot()).toBe(IDLE_STREAM_SNAPSHOT);

    sc.setHidden(false);
    await channel.refresh();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("실패하면 지수 백오프 — 간격을 건너뛴 tick은 요청하지 않고, 성공하면 초기화한다", async () => {
    const sc = fakeScheduler();
    let now = 1_000_000;
    let fail = true;
    const fetcher = vi.fn<StreamFetcher>(async () => {
      if (fail) throw new Error("HTTP 503");
      return jsonRes({ ok: true });
    });
    const channel = createStreamChannel<{ ok: boolean }>({
      id: "t8",
      url: "/api/flaky",
      intervalMs: 1000,
      fetcher,
      scheduler: sc.scheduler,
      now: () => now,
    });
    const listener = vi.fn();
    channel.subscribe(listener);
    await flush();
    expect(channel.getSnapshot().status).toBe("error");
    expect(channel.getSnapshot().error).toBe("HTTP 503");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledTimes(1);

    // 첫 실패 백오프 = interval × 2^0 = 1000ms → 그 전 tick은 건너뛴다
    now += 500;
    sc.tick();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);

    // 두 번째 실패 → 백오프 2000ms
    now += 500;
    sc.tick();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(2);
    now += 1500;
    sc.tick();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(2);
    now += 500;
    sc.tick();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(3);

    // 성공하면 백오프 초기화 + 오류 상태 회복을 알린다
    fail = false;
    now += 5000;
    sc.tick();
    await flush();
    expect(channel.getSnapshot().status).toBe("ready");
    expect(channel.getSnapshot().error).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2); // 첫 오류 1 + 회복 1
    now += 1000;
    sc.tick();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(5);
  });

  it("같은 id의 채널은 레지스트리에서 하나로 모이고, reset으로 정리한다", () => {
    resetStreamBusForTests();
    const a = getStreamChannel({ id: "shared", url: "/api/s", intervalMs: 1000 });
    const b = getStreamChannel({ id: "shared", url: "/api/s", intervalMs: 1000 });
    expect(a).toBe(b);
    resetStreamBusForTests();
    const c = getStreamChannel({ id: "shared", url: "/api/s", intervalMs: 1000 });
    expect(c).not.toBe(a);
    resetStreamBusForTests();
  });

  it("dispose 뒤에는 구독해도 타이머가 서지 않는다", () => {
    const sc = fakeScheduler();
    const channel = createStreamChannel<unknown>({
      id: "t9",
      url: "/api/x",
      intervalMs: 1000,
      fetcher: vi.fn<StreamFetcher>(async () => jsonRes({})),
      scheduler: sc.scheduler,
    });
    channel.dispose();
    const un = channel.subscribe(() => undefined);
    expect(sc.active()).toBe(false);
    un();
  });
});
