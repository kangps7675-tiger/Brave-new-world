import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";
import { __resetInfraOsmCacheForTests, INFRA_OSM_OVERPASS_MIRRORS } from "@/lib/groundOsmInfra";
import { GET } from "@/app/api/infra-osm/route";

/**
 * GET /api/infra-osm — bbox 가드, 1시간 메모리 캐시, Overpass 미러 폴백,
 * 4축(전력·배관·통신·철도) 정규화, 실패 시 조용한 502, IP 레이트리밋.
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
    {
      type: "way",
      id: 3,
      tags: { communication: "line" },
      geometry: [
        { lat: 37.5, lon: 127.0 },
        { lat: 37.52, lon: 127.02 },
      ],
    },
    {
      type: "way",
      id: 4,
      tags: { railway: "rail", service: "spur" },
      geometry: [
        { lat: 37.48, lon: 126.98 },
        { lat: 37.49, lon: 126.99 },
      ],
    },
    {
      type: "node",
      id: 5,
      lat: 37.56,
      lon: 127.06,
      tags: { telecom: "data_center" },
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

  it("Overpass 결과를 4축 선·변전소·통신 거점으로 정규화해 200 + 캐시 헤더로 돌려준다", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(OVERPASS_OK), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      lines: Array<{ id: string; kind: string; axis: string }>;
      substations: Array<{ id: string }>;
      telecomSites: Array<{ id: string; kind: string }>;
      cached: boolean;
      mirror: string;
      attribution: string;
    };
    expect(body.lines.length).toBe(3);
    expect(body.lines[0].kind).toBe("power-line");
    expect(body.lines.map((l) => l.axis)).toEqual(["power", "telecom", "rail"]);
    expect(body.substations.length).toBe(1);
    expect(body.telecomSites.length).toBe(1);
    expect(body.telecomSites[0].kind).toBe("data-center");
    expect(body.cached).toBe(false);
    expect(body.mirror).toBe(INFRA_OSM_OVERPASS_MIRRORS[0]);
    expect(body.attribution).toContain("OpenStreetMap");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=3600");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(INFRA_OSM_OVERPASS_MIRRORS[0]);
    // Overpass 공개 인스턴스는 의미 있는 User-Agent가 없으면 429를 준다
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(String(headers["User-Agent"])).toContain("CrossCheckGlobe");
    expect(String(init?.body)).toContain("power%22%3D%22substation");
    expect(String(init?.body)).toContain("telecom_exchange");
    expect(String(init?.body)).toContain("railway");
  });

  it("미러가 200이어도 HTML 오류 페이지를 주면 다음 미러로 넘어간다", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response("<html><body><p>Error: runtime error</p></body></html>", {
          status: 200,
          headers: { "Content-Type": "text/html" },
        }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(OVERPASS_OK), { status: 200 }));
    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { mirror: string; lines: unknown[] };
    expect(body.mirror).toBe(INFRA_OSM_OVERPASS_MIRRORS[1]);
    expect(body.lines.length).toBe(3);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("첫 미러가 타임아웃·오류면 다음 공개 미러로 넘어가 200을 돌려준다", async () => {
    fetchMock
      .mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce(new Response(JSON.stringify(OVERPASS_OK), { status: 200 }));
    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { mirror: string; lines: unknown[]; cached: boolean };
    expect(body.mirror).toBe(INFRA_OSM_OVERPASS_MIRRORS[1]);
    expect(body.lines.length).toBe(3);
    expect(body.cached).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(INFRA_OSM_OVERPASS_MIRRORS[0]);
    expect(fetchMock.mock.calls[1][0]).toBe(INFRA_OSM_OVERPASS_MIRRORS[1]);
  });

  it("레이트리밋(429)도 다음 미러로 넘긴다", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(OVERPASS_OK), { status: 200 }));
    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { mirror: string };
    expect(body.mirror).toBe(INFRA_OSM_OVERPASS_MIRRORS[1]);
  });

  it("모든 미러가 실패하면 세 곳을 모두 시도한 뒤 502(캐시하지 않음)", async () => {
    fetchMock.mockResolvedValue(new Response("upstream error", { status: 503 }));
    const res = await GET(req());
    expect(res.status).toBe(502);
    const body = (await res.json()) as {
      lines: unknown[];
      substations: unknown[];
      telecomSites: unknown[];
      error: string;
    };
    expect(body.lines).toEqual([]);
    expect(body.substations).toEqual([]);
    expect(body.telecomSites).toEqual([]);
    expect(typeof body.error).toBe("string");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(fetchMock).toHaveBeenCalledTimes(INFRA_OSM_OVERPASS_MIRRORS.length);
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([...INFRA_OSM_OVERPASS_MIRRORS]);
  });

  it("같은 bbox 두 번째 요청은 메모리 캐시로 응답하고 Overpass를 다시 부르지 않는다", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(OVERPASS_OK), { status: 200 }));
    const first = await GET(req());
    expect(first.status).toBe(200);
    const second = await GET(req());
    const body = (await second.json()) as { cached: boolean; lines: unknown[] };
    expect(body.cached).toBe(true);
    expect(body.lines.length).toBe(3);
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

  it("Overpass 타임아웃·네트워크 오류도 빈 목록 + 502(캐시하지 않음)", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));
    const res = await GET(req());
    expect(res.status).toBe(502);
    const body = (await res.json()) as { lines: unknown[]; substations: unknown[]; error: string };
    expect(body.lines).toEqual([]);
    expect(body.substations).toEqual([]);
    expect(typeof body.error).toBe("string");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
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
