import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { __resetRateLimitBucketsForTests, RATE_PRESETS } from "@/lib/apiRateLimit";

/**
 * 공개 POST 라우트에 레이트리밋이 붙었는지 확인한다.
 * 같은 IP(cf-connecting-ip)로 한도를 넘겨 부르면 마지막 호출이 429 를 받아야 한다.
 */

const SAVED = { ...process.env };

const CASES: Array<{
  name: string;
  load: () => Promise<{ POST: (r: never) => Promise<Response> }>;
  url: string;
  ip: string;
  limit: number;
  body: string;
  contentType?: string;
}> = [
  {
    name: "bunker-sentiment",
    load: () => import("./bunker-sentiment/route"),
    url: "/api/bunker-sentiment",
    ip: "203.0.113.101",
    limit: RATE_PRESETS.bunkerSentiment.limit,
    body: "{}",
  },
  {
    name: "email/subscribe",
    load: () => import("./email/subscribe/route"),
    url: "/api/email/subscribe",
    ip: "203.0.113.102",
    limit: RATE_PRESETS.emailSubscribe.limit,
    body: "{}",
  },
  {
    name: "push/subscribe",
    load: () => import("./push/subscribe/route"),
    url: "/api/push/subscribe",
    ip: "203.0.113.103",
    limit: RATE_PRESETS.pushSubscribe.limit,
    body: "{}",
  },
  {
    name: "push/native",
    load: () => import("./push/native/route"),
    url: "/api/push/native",
    ip: "203.0.113.104",
    limit: RATE_PRESETS.pushNative.limit,
    body: "{}",
  },
  {
    name: "track",
    load: () => import("./track/route"),
    url: "/api/track",
    ip: "203.0.113.105",
    limit: RATE_PRESETS.trackEvent.limit,
    body: "{}",
  },
  {
    name: "conditional-alerts/unsubscribe",
    load: () => import("./conditional-alerts/unsubscribe/route"),
    url: "/api/conditional-alerts/unsubscribe",
    ip: "203.0.113.106",
    limit: RATE_PRESETS.conditionalAlertsUnsubscribe.limit,
    body: "List-Unsubscribe=One-Click",
    contentType: "application/x-www-form-urlencoded",
  },
  {
    name: "air-raid-brief",
    load: () => import("./air-raid-brief/route"),
    url: "/api/air-raid-brief",
    ip: "203.0.113.107",
    limit: RATE_PRESETS.airRaidBrief.limit,
    body: "{}",
  },
  {
    name: "ask-layers",
    load: () => import("./ask-layers/route"),
    url: "/api/ask-layers",
    ip: "203.0.113.108",
    limit: RATE_PRESETS.askLayers.limit,
    body: "{}",
  },
];

function post(url: string, ip: string, body: string, contentType = "application/json"): Request {
  return new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": contentType, "cf-connecting-ip": ip },
    body,
  });
}

describe("공개 POST 라우트 레이트리밋", () => {
  beforeEach(() => {
    process.env.API_STUB_MODE = "true";
    __resetRateLimitBucketsForTests();
  });
  afterEach(() => {
    process.env = { ...SAVED };
  });

  for (const c of CASES) {
    it(`${c.name} — 한도(${c.limit}회/분)를 넘으면 429`, async () => {
      const { POST } = await c.load();
      for (let i = 0; i < c.limit; i += 1) {
        const res = await POST(post(c.url, c.ip, c.body, c.contentType) as never);
        expect(res.status, `${c.name} 호출 ${i + 1}번째`).not.toBe(429);
      }
      const blocked = await POST(post(c.url, c.ip, c.body, c.contentType) as never);
      expect(blocked.status).toBe(429);
      expect(blocked.headers.get("retry-after")).toBeTruthy();
      const json = (await blocked.json()) as { error: string };
      expect(json.error).toBe("rate_limited");
    });
  }

  it("다른 IP 는 자기 한도를 따로 쓴다", async () => {
    const { POST } = await import("./email/subscribe/route");
    const send = POST as unknown as (r: never) => Promise<Response>;
    for (let i = 0; i < RATE_PRESETS.emailSubscribe.limit; i += 1) {
      await send(post("/api/email/subscribe", "203.0.113.150", "{}") as never);
    }
    expect((await send(post("/api/email/subscribe", "203.0.113.150", "{}") as never)).status).toBe(429);
    expect((await send(post("/api/email/subscribe", "203.0.113.151", "{}") as never)).status).not.toBe(429);
  });
});
