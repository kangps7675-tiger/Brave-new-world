import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";
import { __resetInfraOsmCacheForTests } from "@/lib/groundOsmInfra";
import { GET } from "@/app/api/infra-osm/route";

/**
 * GET /api/infra-osm — bbox 가드, 1시간 메모리 캐시, Overpass 실패 시 조용한 502, IP 레이트리밋.
 */

const BBOX = "south=37.3&west=126.8&north=37.7&east=127.3";

const OVERPASS_OK = {
  elements: [
    {
      type: "way",
      id: 1,
      tags: { power: "line", voltage: "345000", name: "Line A" },
      geometry: [
        { lat: 37.5, lon: 127.0 },
        { lat: 37.51, lon: 127.01 },
      ],
    },
    {
      type: "node",
      id: 2,
      lat: 37.55,
      lon: 127.05,
      tags: { power: "substation", voltage: "154000" },
    },
  ],
};

function req(qs: string = BBOX, ip = "203.0.113.7") {
  return new Request(`http://localhost/api/infra-osm?${qs}`, {
    headers: { "x-forwarded-for": ip },
  });
}

describe("GET /api/infra-osm", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    __resetRateLimitBucketsForTests();
    __resetInfraOsmCacheForTests();
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Overpass 결과를 선·변전소로 정규화해 200 + 캐시 헤더로 돌려준다", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(OVERPASS_OK), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      lines: Array<{ id: string; kind: string }>;
      substations: Array<{ id: string }>;
      cached: boolean;
      attribution: string;
    };
    expect(body.lines.length).toBe(1);
    expect(body.lines[0].kind).toBe("power-line");
    expect(body.substations.length).toBe(1);
    expect(body.cached).toBe(false);
    expect(body.attribution).toContain("OpenStreetMap");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=3600");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(String(init?.body)).toContain("power%22%3D%22substation");
  });

  it("같은 bbox 두 번째 요청은 메모리 캐시로 응답하고 Overpass를 다시 부르지 않는다", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(OVERPASS_OK), { status: 200 }));
    const first = await GET(req());
    expect(first.status).toBe(200);
    const second = await GET(req());
    const body = (await second.json()) as { cached: boolean; lines: unknown[] };
    expect(body.cached).toBe(true);
    expect(body.lines.length).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("bbox가 없거나 너무 넓으면 Overpass를 부르지 않고 400", async () => {
    const missing = await GET(req("south=37.3&west=126.8"));
    expect(missing.status).toBe(400);
    const huge = await GET(req("south=20&west=100&north=28&east=110"));
    expect(huge.status).toBe(400);
    const body = (await huge.json()) as { error: string; lines: unknown[] };
    expect(body.error).toBe("bbox too large");
    expect(body.lines).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Overpass 실패·타임아웃은 빈 목록 + 502(캐시하지 않음)", async () => {
    fetchMock.mockResolvedValue(new Response("upstream error", { status: 503 }));
    const res = await GET(req());
    expect(res.status).toBe(502);
    const body = (await res.json()) as { lines: unknown[]; substations: unknown[]; error: string };
    expect(body.lines).toEqual([]);
    expect(body.substations).toEqual([]);
    expect(typeof body.error).toBe("string");
    expect(res.headers.get("Cache-Control")).toContain("no-store");

    fetchMock.mockRejectedValueOnce(new Error("network down"));
    const res2 = await GET(req());
    expect(res2.status).toBe(502);
  });

  it("IP당 분당 20회를 넘으면 429로 막는다", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(OVERPASS_OK), { status: 200 }));
    for (let i = 0; i < 20; i += 1) {
      const ok = await GET(req(BBOX, "198.51.100.9"));
      expect(ok.status).toBe(200);
    }
    const limited = await GET(req(BBOX, "198.51.100.9"));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBeTruthy();
    // 다른 IP는 영향 없음
    const other = await GET(req(BBOX, "198.51.100.10"));
    expect(other.status).toBe(200);
  });
});
