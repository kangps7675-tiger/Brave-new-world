import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";
import { computeVisitorHash } from "@/lib/proFunnelVisitorHash";
import { PRO_FUNNEL_EVENTS } from "@/lib/proFunnelStats";

const mocks = vi.hoisted(() => ({ getDb: vi.fn(), fetch: vi.fn() }));

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return { ...actual, getDb: mocks.getDb };
});

const SALT = "route-test-salt";
const IP = "203.0.113.55";
const UA = "Mozilla/5.0 (Macintosh) CrossCheckGlobe-Test";

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/track", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cf-connecting-ip": IP,
      "x-forwarded-for": `${IP}, 10.0.0.1`,
      "user-agent": UA,
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

function forwardedBody(call = 0): Record<string, unknown> {
  const init = mocks.fetch.mock.calls[call]?.[1] as { body?: string } | undefined;
  return JSON.parse(init?.body ?? "{}") as Record<string, unknown>;
}

beforeEach(async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("PRO_FUNNEL_HASH_SALT", SALT);
  __resetRateLimitBucketsForTests();
  mocks.getDb.mockReset();
  mocks.fetch.mockReset();
  mocks.getDb.mockRejectedValue(new Error("no D1 binding"));
  mocks.fetch.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/track — Pro 버튼 퍼널", () => {
  it("프로 퍼널 5종을 화이트리스트에 받는다", async () => {
    const { POST } = await import("./route");
    for (const event of PRO_FUNNEL_EVENTS) {
      const res = await POST(post({ event, meta: { feature: "macro-desk-x" } }));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    }
    expect(mocks.fetch).toHaveBeenCalledTimes(PRO_FUNNEL_EVENTS.length);
    const events = mocks.fetch.mock.calls.map((_, i) => forwardedBody(i).event);
    expect(events).toEqual([...PRO_FUNNEL_EVENTS]);
  });

  it("Pro 이벤트에는 서버가 만든 익명 visitorHash가 붙고, 원문 IP·UA는 나가지 않는다", async () => {
    const { POST } = await import("./route");
    await POST(post({ event: "pro_gate_click", meta: { feature: "liquidity-cot" }, lang: "ko" }));

    const [url, init] = mocks.fetch.mock.calls[0] as [string, { body: string }];
    expect(url).toMatch(/\/track$/);
    const body = forwardedBody();
    expect(body.event).toBe("pro_gate_click");
    expect(body.lang).toBe("ko");
    const meta = body.meta as Record<string, unknown>;
    expect(meta.feature).toBe("liquidity-cot");
    expect(meta.visitorHash).toMatch(/^[0-9a-f]{64}$/);
    expect(meta.visitorHash).toBe(computeVisitorHash({ ip: IP, userAgent: UA, salt: SALT }));
    expect(init.body).not.toContain(IP);
    expect(init.body).not.toContain("Mozilla");
    expect(init.body).not.toContain(SALT);
  });

  it("클라이언트가 보낸 visitorHash는 믿지 않고 서버 계산 값으로 덮어쓴다", async () => {
    const { POST } = await import("./route");
    const spoof = "0".repeat(64);
    await POST(post({ event: "pro_gate_click", meta: { feature: "x", visitorHash: spoof } }));
    const meta = forwardedBody().meta as Record<string, unknown>;
    expect(meta.visitorHash).not.toBe(spoof);
    expect(meta.visitorHash).toBe(computeVisitorHash({ ip: IP, userAgent: UA, salt: SALT }));
  });

  it("고유 인원: 같은 IP·UA는 같은 해시, 다른 IP는 다른 해시", async () => {
    const { POST } = await import("./route");
    await POST(post({ event: "pro_gate_click", meta: { feature: "a" } }));
    await POST(post({ event: "pro_gate_click", meta: { feature: "a" } }));
    await POST(post({ event: "pro_gate_click", meta: { feature: "a" } }, { "cf-connecting-ip": "198.51.100.9", "x-forwarded-for": "198.51.100.9" }));
    const h = [0, 1, 2].map((i) => (forwardedBody(i).meta as Record<string, unknown>).visitorHash);
    expect(h[0]).toBe(h[1]);
    expect(h[2]).not.toBe(h[0]);
  });

  it("Pro가 아닌 기존 이벤트에는 visitorHash를 붙이지 않는다", async () => {
    const { POST } = await import("./route");
    await POST(post({ event: "share_view_click", meta: { to: "globe" } }));
    const meta = forwardedBody().meta as Record<string, unknown>;
    expect(meta).toEqual({ to: "globe" });
    expect(meta.visitorHash).toBeUndefined();
  });

  it("화이트리스트 밖 이벤트는 조용히 ok:false — 워커로 보내지 않는다", async () => {
    const { POST } = await import("./route");
    const res = await POST(post({ event: "pro_evil_click" }));
    expect(await res.json()).toEqual({ ok: false });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("추적 실패(워커 장애)가 나도 클라이언트에는 200 ok:false 로 끝난다", async () => {
    mocks.fetch.mockRejectedValue(new Error("worker down"));
    const { POST } = await import("./route");
    const res = await POST(post({ event: "pro_free_preview_click", meta: { feature: "x" } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: false });
  });
});
