import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AisVessel } from "@/data/geoTypes";

/**
 * GET /api/ais — max=3000 경계 회피와 스테일 폴백.
 *
 * 2026-12-23 실서버 장애: 전지구 `?max=3000` 요청만 19시간 전 싱가포르 23척(stale)을
 * 돌려주고 `max=2999` 이하는 888척 신선 데이터를 돌려줬다.
 *  - 요청 max는 안전 상한(2500)으로 클램프해 D1·워커 어디에도 3000이 나가지 않는다.
 *  - D1이 스테일 폴백이면 그 응답을 바로 내보내지 않고 ingest 워커로 1회 폴백한다.
 *  - 워커도 실패하면(빈 결과·요청 필터 안 0척) 기존 D1 스테일 응답을 그대로 돌려준다.
 */

const readAisFromD1 = vi.fn();
const readAisFromIngestWorker = vi.fn();

vi.mock("@/lib/d1MaritimeAir", () => ({
  readAisFromD1: (...args: unknown[]) => readAisFromD1(...args),
  readAisFromIngestWorker: (...args: unknown[]) => readAisFromIngestWorker(...args),
}));

function vessel(
  id: string,
  lat = 25.5,
  lng = 55.5,
  category: AisVessel["category"] = "commercial",
): AisVessel {
  return {
    id,
    mmsi: id,
    shipName: `SHIP ${id}`,
    lat,
    lng,
    speedOverGround: 10,
    courseOverGround: 90,
    trueHeading: 90,
    timestamp: "2026-12-22T16:00:00Z",
    shipType: 70,
    shipTypeLabel: "Cargo",
    category,
  };
}

function staleD1Feed(lat = 1.05, lng = 103.65) {
  return {
    vessels: [vessel("stale-1", lat, lng)],
    count: 1,
    receivedAt: "2026-12-21T20:31:23.853Z",
    asOf: "2026-12-21T20:31:09Z",
    stale: true,
    source: "d1" as const,
  };
}

function freshWorkerFeed() {
  return {
    vessels: [vessel("fresh-1", 26.2, 56.4), vessel("fresh-2", 35.1, 130.2)],
    count: 2,
    receivedAt: "2026-12-22T16:01:00.000Z",
    asOf: "2026-12-22T16:01:10.000Z",
    stale: false,
    source: "d1" as const,
  };
}

function get(qs: string): Request {
  return new Request(`http://localhost/api/ais${qs}`);
}

type AisBody = {
  count: number;
  stale: boolean;
  source: string;
  receivedAt: string;
  vessels: AisVessel[];
  chokepointShadow: unknown[];
};

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  readAisFromD1.mockReset();
  readAisFromIngestWorker.mockReset();
  vi.stubEnv("API_STUB_MODE", "false");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/ais — max=3000 경계 회피", () => {
  it("max=3000 요청은 안전 상한(2500)으로 클램프해 D1에 넘기고 신선하면 워커는 부르지 않는다", async () => {
    readAisFromD1.mockResolvedValue({
      vessels: [vessel("d1-1"), vessel("d1-2", 35.1, 130.2)],
      count: 2,
      receivedAt: "2026-12-22T16:00:00.000Z",
      asOf: "2026-12-22T16:00:00.000Z",
      stale: false,
      source: "d1",
    });
    const { GET } = await import("./route");
    const res = await GET(get("?seconds=8&max=3000&class=all&provider=auto"));
    expect(res.status).toBe(200);
    expect(readAisFromD1).toHaveBeenCalledWith(
      expect.objectContaining({ max: 2500, category: "all" }),
    );
    expect(readAisFromIngestWorker).not.toHaveBeenCalled();
    const body = (await res.json()) as AisBody;
    expect(body.source).toBe("d1");
    expect(body.stale).toBe(false);
    expect(body.count).toBe(2);
  });

  it("안전 상한 이하의 max는 그대로 넘긴다", async () => {
    readAisFromD1.mockResolvedValue(null);
    readAisFromIngestWorker.mockResolvedValue(null);
    const { GET } = await import("./route");
    await GET(get("?max=900&class=all"));
    expect(readAisFromD1).toHaveBeenCalledWith(expect.objectContaining({ max: 900 }));
    expect(readAisFromIngestWorker).toHaveBeenCalledWith({ category: "all", max: 900 });
  });
});

describe("GET /api/ais — fromD1.stale === true → 워커 폴백", () => {
  it("D1이 스테일이면 워커로 1회 폴백해 신선한 선박을 돌려준다", async () => {
    readAisFromD1.mockResolvedValue(staleD1Feed());
    readAisFromIngestWorker.mockResolvedValue(freshWorkerFeed());
    const { GET } = await import("./route");
    const res = await GET(get("?seconds=8&max=3000&class=all&provider=auto"));
    expect(res.status).toBe(200);
    expect(readAisFromIngestWorker).toHaveBeenCalledTimes(1);
    expect(readAisFromIngestWorker).toHaveBeenCalledWith({ category: "all", max: 2500 });
    const body = (await res.json()) as AisBody;
    expect(body.source).toBe("ingest-worker");
    expect(body.stale).toBe(false);
    expect(body.count).toBe(2);
    expect(body.vessels.map((v) => v.id)).toEqual(["fresh-1", "fresh-2"]);
    expect(body.receivedAt).toBe("2026-12-22T16:01:00.000Z");
  });

  it("워커도 실패하면(빈 결과) 기존 D1 스테일 응답을 그대로 돌려준다", async () => {
    readAisFromD1.mockResolvedValue(staleD1Feed());
    readAisFromIngestWorker.mockResolvedValue(null);
    const { GET } = await import("./route");
    const res = await GET(get("?seconds=8&max=3000&class=all&provider=auto"));
    expect(res.status).toBe(200);
    expect(readAisFromIngestWorker).toHaveBeenCalledTimes(1);
    const body = (await res.json()) as AisBody;
    expect(body.source).toBe("d1");
    expect(body.stale).toBe(true);
    expect(body.count).toBe(1);
    expect(body.vessels.map((v) => v.id)).toEqual(["stale-1"]);
    expect(body.receivedAt).toBe("2026-12-21T20:31:23.853Z");
  });

  it("워커가 응답해도 이 요청의 bbox 안에 0척이면 기존 D1 스테일 응답을 유지한다", async () => {
    // D1 스테일 선박은 이 bbox(터키 주변) 안에 있고, 워커 선박은 전부 호르무즈 — bbox 밖
    readAisFromD1.mockResolvedValue(staleD1Feed(40.6, 33.8));
    readAisFromIngestWorker.mockResolvedValue(freshWorkerFeed());
    const { GET } = await import("./route");
    const res = await GET(get("?lat=40.58&lng=33.81&dist=60&max=3000&class=all"));
    expect(res.status).toBe(200);
    expect(readAisFromD1).toHaveBeenCalledWith(
      expect.objectContaining({ max: 2500, west: expect.any(Number), south: expect.any(Number) }),
    );
    const body = (await res.json()) as AisBody;
    expect(body.source).toBe("d1");
    expect(body.stale).toBe(true);
    expect(body.count).toBe(1);
  });

  it("D1이 신선이면 워커 폴백은 일어나지 않는다", async () => {
    readAisFromD1.mockResolvedValue({
      vessels: [vessel("d1-1")],
      count: 1,
      receivedAt: "2026-12-22T16:00:00.000Z",
      asOf: "2026-12-22T16:00:00.000Z",
      stale: false,
      source: "d1",
    });
    readAisFromIngestWorker.mockResolvedValue(freshWorkerFeed());
    const { GET } = await import("./route");
    const res = await GET(get("?max=3000&class=all"));
    const body = (await res.json()) as AisBody;
    expect(body.source).toBe("d1");
    expect(readAisFromIngestWorker).not.toHaveBeenCalled();
  });
});
