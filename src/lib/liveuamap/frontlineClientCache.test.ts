import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetFrontlineRegionCacheForTests,
  fetchLiveuamapRegionOccupied,
} from "./frontlineClientCache";

describe("전선 통제면 브라우저 요청 공유 캐시", () => {
  beforeEach(() => {
    __resetFrontlineRegionCacheForTests();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("같은 지역을 동시에 불러도 요청 하나만 나간다", async () => {
    let release!: (res: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn().mockReturnValue(pending);
    vi.stubGlobal("fetch", fetchMock);

    const first = fetchLiveuamapRegionOccupied("ukraine");
    const second = fetchLiveuamapRegionOccupied("ukraine");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    release(new Response(JSON.stringify({ source: "liveuamap", occupied: { features: [{ a: 1 }] } })));
    const [a, b] = await Promise.all([first, second]);
    expect(a?.source).toBe("liveuamap");
    expect(b?.occupied?.features).toEqual([{ a: 1 }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("30초 안의 같은 지역 호출은 캐시로 답한다", async () => {
    const now = 1_000_000;
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ source: "liveuamap", occupied: { features: [] } })));
    vi.stubGlobal("fetch", fetchMock);

    await fetchLiveuamapRegionOccupied("yemen");
    await fetchLiveuamapRegionOccupied("yemen");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    clock.mockReturnValue(now + 30_001);
    await fetchLiveuamapRegionOccupied("yemen");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("실패한 요청은 캐시하지 않아 다음 호출이 다시 시도한다", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("nope", { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ source: "liveuamap", occupied: { features: [] } })));
    vi.stubGlobal("fetch", fetchMock);

    expect(await fetchLiveuamapRegionOccupied("lebanon")).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const second = await fetchLiveuamapRegionOccupied("lebanon");
    expect(second?.source).toBe("liveuamap");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
