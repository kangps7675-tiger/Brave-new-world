import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * D1이 붙지 않은 환경(Vercel)에서 공식 문서 경로가 어떻게 답하는지.
 *
 * 이 경로는 예전에 요청마다 console.error를 두 번씩 찍었다(D1 없음 → 전체 칸 실패 → 옛 칸 재시도 → 또 실패).
 * 배포 로그에 같은 오류가 수십 건 쌓였고, 화면에는 아무 차이가 없었다.
 * 지금은 빈 목록 + `dbUnavailable` 플래그로 조용히 넘어간다 — 그 계약을 여기서 고정한다.
 */
vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return {
    ...actual,
    getDb: vi.fn(async () => {
      throw new actual.D1UnavailableError();
    }),
  };
});

describe("공식 문서 경로 — D1 미연결 환경", () => {
  beforeEach(() => {
    process.env.API_STUB_MODE = "false";
    vi.resetModules();
  });

  afterEach(() => {
    delete process.env.API_STUB_MODE;
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("500도 error 로그도 없이 빈 목록과 안내 플래그로 답한다", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/official-docs"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { docs: unknown[]; dbUnavailable?: boolean; note?: string };
    expect(body.docs).toEqual([]);
    expect(body.dbUnavailable).toBe(true);
    expect(body.note).toContain("D1");
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("status=1 점검 응답도 같은 이유를 밝힌다", async () => {
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/official-docs?status=1"));
    const body = (await res.json()) as { feeds: unknown[]; dbUnavailable?: boolean };
    expect(res.status).toBe(200);
    expect(body.feeds).toEqual([]);
    expect(body.dbUnavailable).toBe(true);
  });

  it("같은 프로세스에서는 경고를 한 번만 남긴다", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { GET } = await import("./route");
    await GET(new Request("http://localhost/api/official-docs"));
    await GET(new Request("http://localhost/api/official-docs"));
    await GET(new Request("http://localhost/api/official-docs"));
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });
});
