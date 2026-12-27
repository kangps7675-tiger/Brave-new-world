import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, POST } from "@/app/api/flash-stars/route";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";

const WORKER = "https://worker.test";
const CLIENT_KEY = "a1b2c3d4e5f6a7b8c9d0e1f2";
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";

function stubWorker(status = 200) {
  const calls: Array<{ url: string; method: string; body: Record<string, unknown> | null }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method ?? "GET",
        body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
      });
      return Response.json({ ok: status < 400 }, { status });
    }),
  );
  return calls;
}

function post(body: unknown, method = "POST") {
  return new Request("https://vg.test/api/flash-stars", {
    method,
    headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.7" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  __resetRateLimitBucketsForTests();
  process.env.TELEGRAM_INGEST_URL = WORKER;
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TELEGRAM_INGEST_URL;
});

describe("/api/flash-stars", () => {
  it("올바른 별표 구독은 워커로 넘긴다", async () => {
    const calls = stubWorker();
    const res = await POST(post({ clientKey: CLIENT_KEY, newsId: "n1", title: "항구 피격", pushEndpoint: ENDPOINT, lang: "ko" }));
    expect(res.status).toBe(200);
    expect(calls[0]!.url).toBe(`${WORKER}/flash-stars/subscribe`);
    expect(calls[0]!.body).toMatchObject({ clientKey: CLIENT_KEY, newsId: "n1" });
  });

  it("clientKey가 깨졌거나 푸시 호스트가 허용 밖이면 워커를 부르지 않는다", async () => {
    const calls = stubWorker();
    const bad = await POST(post({ clientKey: "x", newsId: "n1", title: "t", pushEndpoint: ENDPOINT }));
    expect(bad.status).toBe(400);
    const evil = await POST(post({ clientKey: CLIENT_KEY, newsId: "n1", title: "t", pushEndpoint: "https://evil.example.com/x" }));
    expect(evil.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("워커가 409를 주면 그대로 돌려준다", async () => {
    stubWorker(409);
    const res = await POST(post({ clientKey: CLIENT_KEY, newsId: "n1", title: "t", pushEndpoint: ENDPOINT }));
    expect(res.status).toBe(409);
  });

  it("GET은 clientKey를 검사하고, DELETE는 워커로 넘긴다", async () => {
    const calls = stubWorker();
    const bad = await GET(new Request("https://vg.test/api/flash-stars?clientKey=x"));
    expect(bad.status).toBe(400);
    const ok = await GET(new Request(`https://vg.test/api/flash-stars?clientKey=${CLIENT_KEY}`));
    expect(ok.status).toBe(200);
    const del = await DELETE(post({ clientKey: CLIENT_KEY, newsId: "n1" }, "DELETE"));
    expect(del.status).toBe(200);
    expect(calls.map((c) => c.method)).toEqual(["GET", "DELETE"]);
  });
});
