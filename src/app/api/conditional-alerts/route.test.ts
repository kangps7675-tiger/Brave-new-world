import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, POST } from "@/app/api/conditional-alerts/route";
import { GET as UNSUB_GET, POST as UNSUB_POST } from "@/app/api/conditional-alerts/unsubscribe/route";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";

const WORKER = "https://worker.test";
const CLIENT_KEY = "a1b2c3d4e5f6a7b8c9d0e1f2";

const RULE = {
  id: "rule-hormuz",
  label: "호르무즈 봉쇄 신호",
  enabled: true,
  createdAt: 1_800_000_000_000,
  cooldownMs: 4 * 3600_000,
  lastTriggeredAt: null,
  triggerCount: 0,
  presetId: "hormuz-close",
  legs: [
    { kind: "strait", straitId: "hormuz", op: "<=", thresholdPct: -20 },
    { kind: "market", marketId: null, keywords: ["iran", "hormuz"], op: ">=", thresholdPct: 55 },
  ],
};

type Forwarded = { url: string; method: string; body: Record<string, unknown> | null; accept: string | null };

function stubWorker(response: { status?: number; body: Record<string, unknown> | string; contentType?: string } = { body: { ok: true } }) {
  const forwarded: Forwarded[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      forwarded.push({
        url: String(input),
        method: init?.method ?? "GET",
        body,
        accept: headers.Accept ?? headers.accept ?? null,
      });
      const payload = response.body;
      if (typeof payload === "string") {
        return new Response(payload, {
          status: response.status ?? 200,
          headers: { "content-type": response.contentType ?? "text/html; charset=utf-8" },
        });
      }
      return Response.json(payload, { status: response.status ?? 200 });
    }),
  );
  return forwarded;
}

beforeEach(() => {
  __resetRateLimitBucketsForTests();
  process.env.TELEGRAM_INGEST_URL = WORKER;
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TELEGRAM_INGEST_URL;
});

function postReq(body: unknown): Request {
  return new Request("https://vg.test/api/conditional-alerts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/conditional-alerts", () => {
  it("검증한 규칙을 worker로 넘긴다 — 화면 발동 기록·끄기 상태는 빼고", async () => {
    const forwarded = stubWorker({ body: { ok: true, id: "sub-1" } });
    const res = await POST(
      postReq({
        clientKey: CLIENT_KEY,
        rule: { ...RULE, enabled: false, triggerCount: 7, lastTriggeredAt: 123 },
        channel: "email",
        email: "Trader@Example.com",
        lang: "ko",
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, id: "sub-1" });
    expect(forwarded).toHaveLength(1);
    expect(forwarded[0]).toMatchObject({ url: `${WORKER}/conditional-alerts/subscribe`, method: "POST" });
    expect(forwarded[0]!.body).toMatchObject({
      clientKey: CLIENT_KEY,
      channel: "email",
      email: "trader@example.com",
      lang: "ko",
      pushEndpoint: null,
    });
    expect(forwarded[0]!.body!.rule).toMatchObject({ id: "rule-hormuz", enabled: true, triggerCount: 0, lastTriggeredAt: null });
  });

  it("푸시는 허용된 푸시 서비스 endpoint만 받는다", async () => {
    const forwarded = stubWorker();
    const bad = await POST(
      postReq({ clientKey: CLIENT_KEY, rule: RULE, channel: "push", pushEndpoint: "https://evil.example/push" }),
    );
    expect(bad.status).toBe(400);
    expect(forwarded).toHaveLength(0);

    const ok = await POST(
      postReq({
        clientKey: CLIENT_KEY,
        rule: RULE,
        channel: "push",
        pushEndpoint: "https://fcm.googleapis.com/fcm/send/abc",
      }),
    );
    expect(ok.status).toBe(200);
    expect(forwarded[0]!.body).toMatchObject({ channel: "push", pushEndpoint: "https://fcm.googleapis.com/fcm/send/abc", email: null });
  });

  it("잘못된 규칙·clientKey·채널·이메일은 400이고 worker를 부르지 않는다", async () => {
    const forwarded = stubWorker();
    const cases = [
      { clientKey: "short", rule: RULE, channel: "email", email: "a@b.co" },
      { clientKey: CLIENT_KEY, rule: { id: "x", label: "x", legs: [] }, channel: "email", email: "a@b.co" },
      { clientKey: CLIENT_KEY, rule: RULE, channel: "sms", email: "a@b.co" },
      { clientKey: CLIENT_KEY, rule: RULE, channel: "email", email: "nope" },
    ];
    for (const body of cases) {
      const res = await POST(postReq(body));
      expect(res.status).toBe(400);
    }
    expect(forwarded).toHaveLength(0);
  });

  it("worker의 409 한도 응답은 그대로 전한다", async () => {
    stubWorker({ status: 409, body: { ok: false, error: "limit_reached", limit: 5 } });
    const res = await POST(postReq({ clientKey: CLIENT_KEY, rule: RULE, channel: "email", email: "a@b.co" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ ok: false, error: "limit_reached" });
  });
});

describe("GET · DELETE /api/conditional-alerts", () => {
  it("GET은 clientKey의 활성 구독을 worker에서 읽는다", async () => {
    const forwarded = stubWorker({ body: { ok: true, subscriptions: [{ ruleId: "rule-hormuz", channel: "email" }] } });
    const res = await GET(new Request(`https://vg.test/api/conditional-alerts?clientKey=${CLIENT_KEY}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, subscriptions: [{ ruleId: "rule-hormuz" }] });
    expect(forwarded[0]).toMatchObject({ url: `${WORKER}/conditional-alerts/subscribe?clientKey=${CLIENT_KEY}`, method: "GET" });

    expect((await GET(new Request("https://vg.test/api/conditional-alerts?clientKey=bad"))).status).toBe(400);
  });

  it("DELETE는 규칙 하나(또는 전부)를 내린다", async () => {
    const forwarded = stubWorker({ body: { ok: true, changes: 1 } });
    const res = await DELETE(
      new Request("https://vg.test/api/conditional-alerts", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientKey: CLIENT_KEY, ruleId: "rule-hormuz", channel: "email" }),
      }),
    );
    expect(res.status).toBe(200);
    expect(forwarded[0]).toMatchObject({ url: `${WORKER}/conditional-alerts/subscribe`, method: "DELETE" });
    expect(forwarded[0]!.body).toMatchObject({ clientKey: CLIENT_KEY, ruleId: "rule-hormuz", channel: "email" });
  });
});

describe("/api/conditional-alerts/unsubscribe", () => {
  it("모르는 열쇠는 worker를 부르지 않고 404 쪽지를 준다", async () => {
    const forwarded = stubWorker();
    const res = await UNSUB_GET(new Request("https://vg.test/api/conditional-alerts/unsubscribe?token=nope"));
    expect(res.status).toBe(404);
    expect(forwarded).toHaveLength(0);
  });

  it("GET은 worker의 안내 쪽지를 그대로 전한다", async () => {
    const forwarded = stubWorker({ body: "<html>uk</html>", contentType: "text/html; charset=utf-8" });
    const token = "a".repeat(64);
    const res = await UNSUB_GET(new Request(`https://vg.test/api/conditional-alerts/unsubscribe?token=${token}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(await res.text()).toContain("uk");
    expect(forwarded[0]!.url).toBe(`${WORKER}/conditional-alerts/unsubscribe?token=${token}`);
    expect(forwarded[0]!.accept).toBe("text/html");
  });

  it("POST 원클릭 해지는 JSON으로 돌려준다", async () => {
    const forwarded = stubWorker({ body: { ok: true, state: "unsubscribed" } });
    const token = "b".repeat(64);
    const res = await UNSUB_POST(
      new Request(`https://vg.test/api/conditional-alerts/unsubscribe?token=${token}`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "List-Unsubscribe=One-Click",
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, state: "unsubscribed" });
    expect(forwarded[0]).toMatchObject({ url: `${WORKER}/conditional-alerts/unsubscribe?token=${token}`, method: "POST" });
  });
});
