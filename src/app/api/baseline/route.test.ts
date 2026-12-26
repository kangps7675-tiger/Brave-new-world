import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";
import type { HourlyBaselineRow } from "@/lib/signalBaselineHourlyStore";

/**
 * 평시 기준선(10° 격자·시간별) 읽기 경로 — 저장소를 세워 두고 «무엇을 내려 주고, 실패를 어떻게 적는가»만 본다.
 *
 * 핵심 계약
 *  - 최근 시간 값을 현재로, 그 전 시간들을 표본으로 판정한다. 24시간 미만이면 「기준선 수집 중」.
 *  - 표를 못 읽으면 500이 아니라 200 · ok:false · status "unavailable"(no-store).
 *  - 같은 표를 모두가 받으므로 60초 CDN 캐시. 한 IP 분당 60회 초과는 429.
 *  - 잘못된 쿼리는 400으로 거절한다.
 */
const loadHourlyBaselineRows = vi.fn();

vi.mock("@/lib/signalBaselineHourlyStore", () => ({
  loadHourlyBaselineRows: (...args: unknown[]) => loadHourlyBaselineRows(...args),
}));

type BaselineBody = {
  ok: boolean;
  status: string;
  cellId: string;
  metric: string;
  currentValue: number | null;
  currentBucketHour: string | null;
  sampleCount: number;
  minSamples: number;
  baselineMean: number | null;
  baselineStd: number | null;
  ratio: number | null;
  zScore: number | null;
  windowDays: number;
  message: string;
  messageEn: string;
  generatedAt: string;
  error?: string;
};

/** 최근 시간 1개(현재) + 그 전 history개(지난 시간 표본) 행 */
function rowsWithHistory(history: number[], current: number): HourlyBaselineRow[] {
  const out: HourlyBaselineRow[] = [];
  const start = Date.parse("2026-12-26T09:00:00Z");
  history.forEach((value, i) => {
    const d = new Date(start - (history.length - i) * 3_600_000);
    out.push({ bucketHour: d.toISOString().slice(0, 13), value });
  });
  out.push({ bucketHour: "2026-12-26T10", value: current });
  return out;
}

function get(qs = "", ip = "203.0.113.90"): Request {
  return new Request(`http://localhost/api/baseline${qs}`, {
    headers: { "x-forwarded-for": ip },
  });
}

beforeEach(() => {
  __resetRateLimitBucketsForTests();
  loadHourlyBaselineRows.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/baseline", () => {
  it("평소 2대인데 지금 10대면 5배 surge — 60초 CDN 캐시로 내려 준다", async () => {
    loadHourlyBaselineRows.mockResolvedValue(rowsWithHistory(Array(24).fill(2), 10));
    const { GET } = await import("./route");
    const res = await GET(get("?lat=35.7&lng=129.1&metric=adsb_mil"));
    expect(res.status).toBe(200);
    const cacheControl = res.headers.get("Cache-Control") ?? "";
    expect(cacheControl).toContain("public");
    expect(cacheControl).toContain("s-maxage=60");
    expect(cacheControl).toContain("stale-while-revalidate=120");
    const body = (await res.json()) as BaselineBody;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("surge");
    expect(body.cellId).toBe("g10:30:120");
    expect(body.metric).toBe("adsb_mil");
    expect(body.currentValue).toBe(10);
    expect(body.currentBucketHour).toBe("2026-12-26T10");
    expect(body.sampleCount).toBe(24);
    expect(body.minSamples).toBe(24);
    expect(body.baselineMean).toBe(2);
    expect(body.ratio).toBe(5);
    expect(body.windowDays).toBe(14);
    expect(body.message).toContain("5배 급증");
    expect(body.messageEn).toContain("surge");
    expect(loadHourlyBaselineRows).toHaveBeenCalledWith({
      cellId: "g10:30:120",
      metric: "adsb_mil",
      windowDays: 14,
    });
  });

  it("cellId를 직접 주면 그 칸을 읽고 metric·windowDays를 넘긴다", async () => {
    loadHourlyBaselineRows.mockResolvedValue(rowsWithHistory(Array(30).fill(1), 2));
    const { GET } = await import("./route");
    const res = await GET(get("?cellId=g10:50:-10&metric=tanker&windowDays=7"));
    expect(res.status).toBe(200);
    expect(loadHourlyBaselineRows).toHaveBeenCalledWith({
      cellId: "g10:50:-10",
      metric: "tanker",
      windowDays: 7,
    });
    const body = (await res.json()) as BaselineBody;
    // 현재 2대는 3 미만이라 비율이 2배여도 surge로 부르지 않는다
    expect(body.status).toBe("normal");
    expect(body.currentValue).toBe(2);
  });

  it("표본이 24시간 미만이면 숫자를 지어내지 않고 「기준선 수집 중」", async () => {
    loadHourlyBaselineRows.mockResolvedValue(rowsWithHistory(Array(9).fill(3), 12));
    const { GET } = await import("./route");
    const res = await GET(get("?cellId=g10:30:120"));
    const body = (await res.json()) as BaselineBody;
    expect(res.status).toBe(200);
    expect(body.status).toBe("insufficient_history");
    expect(body.sampleCount).toBe(9);
    expect(body.baselineMean).toBeNull();
    expect(body.baselineStd).toBeNull();
    expect(body.ratio).toBeNull();
    expect(body.zScore).toBeNull();
    expect(body.message).toBe("기준선 수집 중 (표본 9시간, 최소 24시간 필요)");
  });

  it("행이 하나도 없으면 표본 0시간 · currentValue null", async () => {
    loadHourlyBaselineRows.mockResolvedValue([]);
    const { GET } = await import("./route");
    const res = await GET(get("?cellId=g10:30:120&metric=ais_vessel"));
    const body = (await res.json()) as BaselineBody;
    expect(res.status).toBe(200);
    expect(body.status).toBe("insufficient_history");
    expect(body.sampleCount).toBe(0);
    expect(body.currentValue).toBeNull();
    expect(body.message).toBe("기준선 수집 중 (표본 0시간, 최소 24시간 필요)");
  });

  it("평시 평균이 0이면 0 나눗셈 없이 ratio null — 표본이 충분하고 현재 3 이상이면 surge", async () => {
    loadHourlyBaselineRows.mockResolvedValue(rowsWithHistory(Array(24).fill(0), 5));
    const { GET } = await import("./route");
    const res = await GET(get("?cellId=g10:10:10&metric=firms_hotspot"));
    const body = (await res.json()) as BaselineBody;
    expect(res.status).toBe(200);
    expect(body.status).toBe("surge");
    expect(body.baselineMean).toBe(0);
    expect(body.ratio).toBeNull();
    expect(body.zScore).toBeNull();
    expect(body.message).toContain("평시 0건");
  });

  it("저장소를 못 읽으면 500 대신 200 · ok:false · unavailable(no-store)", async () => {
    loadHourlyBaselineRows.mockResolvedValue(null);
    const { GET } = await import("./route");
    const res = await GET(get("?cellId=g10:30:120&metric=navarea"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as BaselineBody;
    expect(body.ok).toBe(false);
    expect(body.status).toBe("unavailable");
    expect(body.sampleCount).toBe(0);
    expect(body.ratio).toBeNull();
    expect(body.message).toBe("기준선 데이터를 지금 읽을 수 없음");
  });

  it("저장소가 던져도 unavailable로 답한다", async () => {
    loadHourlyBaselineRows.mockRejectedValue(new Error("D1 down"));
    const { GET } = await import("./route");
    const res = await GET(get("?cellId=g10:30:120"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as BaselineBody;
    expect(body.status).toBe("unavailable");
  });

  it("잘못된 쿼리는 400으로 거절한다", async () => {
    const { GET } = await import("./route");
    const cases: Array<[string, string]> = [
      ["?cellId=g10:30:120&metric=foo", "invalid_metric"],
      ["?cellId=g10:35:125", "invalid_location"],
      ["?lat=35.7", "invalid_location"],
      ["?lat=999&lng=10", "invalid_location"],
      ["?cellId=g10:30:120&windowDays=99", "invalid_window_days"],
      ["?cellId=g10:30:120&windowDays=abc", "invalid_window_days"],
    ];
    for (const [qs, error] of cases) {
      const res = await GET(get(qs));
      expect(res.status).toBe(400);
      const body = (await res.json()) as BaselineBody;
      expect(body.error).toBe(error);
    }
    expect(loadHourlyBaselineRows).not.toHaveBeenCalled();
  });

  it("한 IP 분당 60회를 넘기면 429", async () => {
    loadHourlyBaselineRows.mockResolvedValue(rowsWithHistory(Array(24).fill(2), 3));
    const { GET } = await import("./route");
    for (let i = 0; i < 60; i += 1) {
      const res = await GET(get("?cellId=g10:30:120", "198.51.100.7"));
      expect(res.status).toBe(200);
    }
    const blocked = await GET(get("?cellId=g10:30:120", "198.51.100.7"));
    expect(blocked.status).toBe(429);
  });
});
