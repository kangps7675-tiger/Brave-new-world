import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetClientJsonCacheForTests, fetchClientJson } from "./clientJsonCache";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("clientJsonCache — 같은 주소 요청 합치기와 짧은 TTL", () => {
  beforeEach(() => {
    __resetClientJsonCacheForTests();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("같은 주소를 동시에 불러도 fetch는 한 번만 나간다", async () => {
    let release!: (res: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn().mockReturnValue(pending);
    vi.stubGlobal("fetch", fetchMock);

    const first = fetchClientJson<{ ok: boolean }>("/api/navarea", { ttlMs: 15_000 });
    const second = fetchClientJson<{ ok: boolean }>("/api/navarea", { ttlMs: 15_000 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    release(jsonResponse({ ok: true }));
    await expect(first).resolves.toEqual({ ok: true });
    await expect(second).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("TTL 안의 같은 주소는 다시 부르지 않고, 지나면 새로 받는다", async () => {
    const now = 1_000_000;
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    const fetchMock = vi.fn(async () => jsonResponse({ step: fetchMock.mock.calls.length }));
    vi.stubGlobal("fetch", fetchMock);

    await fetchClientJson("/api/bgp-routing", { ttlMs: 60_000 });
    await fetchClientJson("/api/bgp-routing", { ttlMs: 60_000 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    clock.mockReturnValue(now + 60_001);
    await fetchClientJson("/api/bgp-routing", { ttlMs: 60_000 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("TTL이 다르면 짧은 쪽이 다시 받은 값을 긴 쪽도 함께 쓴다", async () => {
    const now = 1_000_000;
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    const fetchMock = vi.fn(async () => jsonResponse({ n: fetchMock.mock.calls.length }));
    vi.stubGlobal("fetch", fetchMock);

    await fetchClientJson("/api/layers/energy-anomalies", { ttlMs: 5 * 60_000 });
    clock.mockReturnValue(now + 70_000);
    // 70초 뒤 짧은 TTL(60초) 호출은 새로 받는다
    await fetchClientJson("/api/layers/energy-anomalies", { ttlMs: 60_000 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // 받은 지 10초 — 긴 TTL 호출은 그 값을 그대로 쓴다
    await fetchClientJson("/api/layers/energy-anomalies", { ttlMs: 5 * 60_000 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("TTL을 주지 않으면 응답을 기억하지 않는다(진행 중 요청만 합친다)", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await fetchClientJson("/api/sitrep");
    await fetchClientJson("/api/sitrep");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("실패는 기억하지 않아 다음 호출이 다시 시도한다", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("nope", { status: 500 }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchClientJson("/api/notam", { ttlMs: 30_000 })).resolves.toBeNull();
    await expect(fetchClientJson("/api/notam", { ttlMs: 30_000 })).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("`{ ok: false }` 응답은 호출부에 돌려주되 성공으로 기억하지 않는다", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ ok: false, error: "upstream" }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchClientJson("/api/official-records?tier=1", { ttlMs: 60_000 })).resolves.toEqual({
      ok: false,
      error: "upstream",
    });
    await expect(fetchClientJson("/api/official-records?tier=1", { ttlMs: 60_000 })).resolves.toEqual({
      ok: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("네트워크 예외도 null로 바꾸고 기억하지 않는다", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchClientJson("/api/gps-jam", { ttlMs: 60_000 })).resolves.toBeNull();
    await expect(fetchClientJson("/api/gps-jam", { ttlMs: 60_000 })).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("주소가 다르면 따로 받는다(쿼리 포함)", async () => {
    const fetchMock = vi.fn(async (url: string) => jsonResponse({ url }));
    vi.stubGlobal("fetch", fetchMock);

    await fetchClientJson("/api/navarea", { ttlMs: 60_000 });
    await fetchClientJson("/api/navarea?x=1", { ttlMs: 60_000 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
