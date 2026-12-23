import { describe, expect, it } from "vitest";
import type { PolymarketMarket } from "../polymarket/types";
import { buildTraderIntel } from "./traderBrief";
import { loadTraderIntelRaw } from "./traderBriefLoad";

const NOW = Date.parse("2026-12-19T06:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

const market = (id: string, change24h: number, volume24h: number, conditionId: string | null = `0x${id}`): PolymarketMarket => ({
  id,
  eventId: `e${id}`,
  eventSlug: `s${id}`,
  eventTitle: `Event ${id}`,
  question: `Question ${id}?`,
  tags: "Geopolitics",
  topic: "conflict",
  probability: 0.3,
  change24h,
  volume24h,
  liquidity: 50_000,
  endDate: "2027-01-01T00:00:00.000Z",
  daysToClose: 13,
  tokenId: "1",
  noTokenId: "2",
  conditionId,
  url: `https://polymarket.com/event/${id}`,
  focus: null,
  theater: null,
  keywordIds: [],
  subjects: { ko: [], en: [] },
  evidence: null,
  resolution: null,
});

const press = (withNews: boolean) => ({
  status: withNews ? "ok" : "none",
  match: "strict",
  windowHours: 48,
  total: withNews ? 1 : 0,
  diplomacy: withNews ? 1 : 0,
  escalation: 0,
  lead: withNews ? "diplomacy" : "none",
  samples: withNews
    ? [
        {
          title: `Headline for ${withNews}`,
          titleKo: `제목`,
          source: "Reuters",
          url: "https://news.test/a",
          at: iso(NOW - 2 * 3_600_000),
        },
      ]
    : [],
});

const evidencePayload = (withNews: boolean) => ({
  ok: true,
  marketId: "x",
  lang: "en",
  official: { status: "none", closeDate: null, daysToClose: null, docCount: 0, docWindowDays: 14, docs: [], upcoming: [] },
  physical: { status: "none", theater: null, windowDays: 14, days: 0, mentions: null, mentionsLast3d: null, mentionsPrevDays: null, changePct: null, fireCount: null, telegramCount: null, firmsFires: null, trend: "none" },
  press: press(withNews),
  conclusion: null,
  gap: { kind: "none", detected: false, headline: "", summary: "", basis: [] },
  whalePosts: [],
  dataState: "full",
  fetchedAt: iso(NOW),
  notes: [],
});

const whalesPayload = {
  ok: true,
  conditionId: "0xm3",
  minUsd: 10_000,
  trades: [{ at: iso(NOW - 60_000), side: "buy", outcome: "Yes", shares: 50_000, price: 0.3, usd: 50_000, wallet: "0xabc", alias: null, walletFlag: null }],
  totalUsd: 50_000,
  yesUsd: 50_000,
  noUsd: 0,
  fetchedAt: iso(NOW),
  source: "data-api",
  notes: [],
};

describe("트레이더 브리핑 원재료 받기", () => {
  it("한 번에 모든 읽기 API를 부르고, 상위 급변 3건만 근거를 더 읽는다 — 보도가 비었을 때만 큰손", async () => {
    const calls: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      calls.push(url.pathname + url.search);
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
      if (url.pathname === "/api/polymarket") {
        return json({ ok: true, markets: [market("m1", 0.044, 265_000), market("m2", 0.041, 201_000), market("m3", -0.125, 15_000), market("m4", 0.01, 92_000)] });
      }
      if (url.pathname === "/api/kalshi") return json({ ok: true, matches: [] });
      if (url.pathname === "/api/polymarket/evidence") {
        const id = url.searchParams.get("id");
        return json(evidencePayload(id === "m1")); // m1만 보도 있음 → m2·m3는 큰손까지 확인
      }
      if (url.pathname === "/api/polymarket/whales") return json(whalesPayload);
      if (url.pathname === "/api/portwatch") return json({ transits: {} });
      if (url.pathname === "/api/eu-gas-storage") return json({ ok: true, eu: { ok: true, fillPct: 56.16, fillChangePctPt: -0.33, netWithdrawalGwhD: 4319.2, gasDay: "2026-12-17" } });
      if (url.pathname === "/api/power-grid") return json({ ok: true, markets: [] });
      if (url.pathname === "/api/treasury-auctions") return json({ ok: true, auctions: [] });
      if (url.pathname === "/api/dollar-liquidity") return json({ ok: true, net: { ok: true, weeklyDrainBn: 97.5, direction: "drain" }, tga: { ok: true, value: 902.9 }, rrp: { ok: true, value: 0.47 } });
      if (url.pathname === "/api/macro-desk") return json({ ok: true, indicators: [] });
      if (url.pathname === "/api/official-records") return json({ ok: true, records: [] });
      return new Response("not found", { status: 404 });
    }) as unknown as typeof fetch;

    const raw = await loadTraderIntelRaw({ base: "https://site.test", now: NOW, fetchImpl: fake, retryDelayMs: 0 });
    const paths = calls.map((c) => c.split("?")[0]);
    // main 9 + evidence 3 (상위 3건만; 4위 m4는 안 부른다) + whales 2 (보도가 빈 m2·m3)
    expect(paths.filter((p) => p === "/api/polymarket/evidence")).toHaveLength(3);
    expect(paths.filter((p) => p === "/api/polymarket/whales")).toHaveLength(2);
    expect(calls.some((c) => c.startsWith("/api/polymarket/evidence") && c.includes("id=m1"))).toBe(true);

    const intel = buildTraderIntel(raw, { lang: "ko", now: NOW, publicBase: "https://site.test" });
    expect(intel.moversState).toBe("ok");
    expect(intel.movers.map((m) => m.id)).toEqual(["m3", "m1", "m2"]);
    expect(intel.movers.find((m) => m.id === "m1")!.cause.kind).toBe("news");
    expect(intel.movers.find((m) => m.id === "m1")!.cause.text).toContain("Reuters");
    expect(intel.movers.find((m) => m.id === "m2")!.cause.kind).toBe("whale");
    expect(intel.movers.find((m) => m.id === "m3")!.cause.kind).toBe("whale");
    // 매크로 데스크를 못 읽은 날 — 달러 유동성(TGA·ON RRP)으로 대신 사실만 적는다
    expect(intel.anomalies.some((a) => a.id === "us-dollar-liquidity")).toBe(true);
    expect(intel.anomalies.find((a) => a.id === "eu-gas")!.value).toBe("56.2%");
  });

  it("읽기 API 하나가 죽어도 나머지로 만든다 — 죽은 칸은 unavailable", async () => {
    let polymarketHits = 0;
    const fake = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/polymarket") {
        polymarketHits += 1;
        return new Response("upstream down", { status: 503 });
      }
      if (url.pathname === "/api/official-records") {
        return new Response(
          JSON.stringify({
            ok: true,
            records: [
              {
                id: "iaea:380",
                docNumber: "380",
                agency: "International Atomic Energy Agency (IAEA)",
                source: "IAEA",
                sourceId: "iaea",
                publishedAt: iso(NOW - 20 * 3_600_000),
                tier: 1,
                importanceTier: 1,
                title: "IAEA Director General Statement on Ukraine",
                summary: "",
                excerpt: "",
                sourceUrl: "https://www.iaea.org/newscenter/pressreleases/update-380",
                countries: [],
                matchedKeywords: [],
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.pathname === "/api/eu-gas-storage") return new Response(JSON.stringify({ ok: false }), { status: 200 });
      return new Response(JSON.stringify({ ok: false }), { status: 200 });
    }) as unknown as typeof fetch;

    const raw = await loadTraderIntelRaw({ base: "https://site.test", now: NOW, fetchImpl: fake, retryDelayMs: 0 });
    expect(polymarketHits).toBe(2); // 5xx는 한 번 더 시도한다
    const intel = buildTraderIntel(raw, { lang: "en", now: NOW, publicBase: "https://site.test" });
    expect(intel.moversState).toBe("unavailable");
    expect(intel.dispatchesState).toBe("ok");
    expect(intel.dispatches[0]!.badge).toBe("IAEA");
    expect(intel.dispatches[0]!.a4Url).toBe("https://site.test/?enter=1&record=iaea%3A380");
  });
});

describe("내부 워커 인증 — 트레이더 원재료 로더", () => {
  it("internalApiSecret 을 넘기면 모든 사이트 읽기 API 호출에 Authorization: Bearer 를 붙인다", async () => {
    const seen: { path: string; authorization: string | null }[] = [];
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      seen.push({ path: url.pathname, authorization: headers.get("authorization") });
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
      if (url.pathname === "/api/polymarket") return json({ ok: true, markets: [market("m1", 0.044, 265_000), market("m2", 0.041, 201_000)] });
      if (url.pathname === "/api/polymarket/evidence") return json(evidencePayload(false));
      if (url.pathname === "/api/polymarket/whales") return json(whalesPayload);
      return json({ ok: true });
    }) as unknown as typeof fetch;

    await loadTraderIntelRaw({
      base: "https://site.test",
      now: NOW,
      fetchImpl: fake,
      retryDelayMs: 0,
      internalApiSecret: "trader-secret",
    });

    expect(seen.map((c) => c.path)).toEqual(
      expect.arrayContaining([
        "/api/polymarket",
        "/api/kalshi",
        "/api/portwatch",
        "/api/eu-gas-storage",
        "/api/power-grid",
        "/api/treasury-auctions",
        "/api/dollar-liquidity",
        "/api/macro-desk",
        "/api/official-records",
        "/api/polymarket/evidence",
        "/api/polymarket/whales",
      ]),
    );
    expect(seen.every((c) => c.authorization === "Bearer trader-secret")).toBe(true);
  });

  it("시크릿이 없으면 Authorization 헤더를 붙이지 않는다(브라우저 호출은 쿠키·Referer 로 통과)", async () => {
    const seen: (string | null)[] = [];
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      seen.push(new Headers(init?.headers).get("authorization"));
      if (url.pathname === "/api/polymarket") {
        return new Response(JSON.stringify({ ok: true, markets: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as unknown as typeof fetch;

    await loadTraderIntelRaw({ base: "https://site.test", now: NOW, fetchImpl: fake, retryDelayMs: 0 });
    expect(seen.length).toBeGreaterThanOrEqual(9);
    expect(seen.every((value) => value === null)).toBe(true);
  });

  it("4xx 응답은 상태 코드와 경로를 log 로 남긴다 — 시크릿 값은 남기지 않는다", async () => {
    const logs: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/polymarket") {
        return Response.json({ error: "api_access_denied" }, { status: 403, headers: { "X-Api-Guard": "read-session" } });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as unknown as typeof fetch;

    await loadTraderIntelRaw({
      base: "https://site.test",
      now: NOW,
      fetchImpl: fake,
      retryDelayMs: 0,
      internalApiSecret: "trader-secret-do-not-log",
      log: (message) => logs.push(message),
    });

    expect(logs).toContain("trader brief: feed 403 /api/polymarket");
    expect(logs.join("\n")).not.toContain("trader-secret-do-not-log");
  });
});
