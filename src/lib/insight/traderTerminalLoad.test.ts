import { describe, expect, it } from "vitest";
import type { PolymarketMarket } from "../polymarket/types";
import { loadTraderTerminalRaw } from "./traderTerminalLoad";
import { buildTraderTerminalIntel } from "./traderTerminalMail";

const NOW = Date.parse("2026-12-19T06:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

const market = (id: string, change24h: number, volume24h: number): PolymarketMarket => ({
  id,
  eventId: `e${id}`,
  eventSlug: `s${id}`,
  eventTitle: `Event ${id}`,
  question: `Will Iran close the Strait of Hormuz? (${id})`,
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
  conditionId: `0x${id}`,
  url: `https://polymarket.com/event/${id}`,
  focus: null,
  theater: null,
  keywordIds: ["hormuz", "iran"],
  subjects: { ko: [], en: [] },
  evidence: null,
  resolution: null,
});

const emptyEvidence = (match: "strict" | "none") => ({
  ok: true,
  marketId: "m1",
  lang: "en",
  official: { status: "none", closeDate: null, daysToClose: null, docCount: 0, docWindowDays: 14, docs: [], upcoming: [] },
  physical: { status: "none", theater: null, windowDays: 14, days: 0, mentions: null, mentionsLast3d: null, mentionsPrevDays: null, changePct: null, fireCount: null, telegramCount: null, firmsFires: null, trend: "none" },
  press: { status: match === "strict" ? "ok" : "none", match, windowHours: 48, total: 0, diplomacy: 0, escalation: 0, lead: "none", samples: [] },
  conclusion: null,
  gap: { kind: "none", detected: false, headline: "", summary: "", basis: [] },
  whalePosts: [],
  dataState: "full",
  fetchedAt: iso(NOW),
  notes: [],
});

const whales = (marketId: string) => ({
  ok: true,
  conditionId: `0x${marketId}`,
  minUsd: 5000,
  trades: [
    { at: iso(NOW - 60_000), side: "buy", outcome: "Yes", shares: 50_000, price: 0.3, usd: 15_000, wallet: "0xabc", alias: null, walletFlag: null },
  ],
  totalUsd: 15_000,
  yesUsd: 15_000,
  noUsd: 0,
  fetchedAt: iso(NOW),
  source: "data-api",
  notes: [],
});

describe("개장 전 트레이더 노트 원재료 로더", () => {
  it("기존 트레이더 원재료 + 공개 시세 + 상위 마켓 큰손 체결을 한 아침에 한 번만 부른다", async () => {
    const calls: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      calls.push(url.pathname + url.search);
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
      if (url.pathname === "/api/polymarket") return json({ ok: true, markets: [market("m1", 0.044, 265_000), market("m2", 0.03, 120_000)] });
      if (url.pathname === "/api/kalshi") return json({ ok: true, matches: [] });
      if (url.pathname === "/api/polymarket/evidence") {
        // m1은 보도 있음 → 큰손을 따로 부르지 않는다. m2는 보도 없음 → 근거 응답에 큰손이 이미 실려 온다
        const id = url.searchParams.get("id");
        return json(emptyEvidence(id === "m1" ? "strict" : "none"));
      }
      if (url.pathname === "/api/polymarket/whales") return json(whales(url.searchParams.get("conditionId") ?? "m1"));
      if (url.pathname === "/api/stock-tickers") {
        return json({
          tickers: [
            { symbol: "CL=F", label: "WTI crude", price: 70, changePercent: -1.2 },
            { symbol: "NG=F", label: "Natural Gas", price: 3.4, changePercent: 0.4 },
            { symbol: "TSM", label: "TSMC ADR", price: 200, changePercent: 2.1 },
            { symbol: "ITA", label: "Defense ETF", price: 180, changePercent: 0.1 },
            { symbol: "KRW=X", label: "USD/KRW", price: 1470, changePercent: -0.2 },
          ],
        });
      }
      if (url.pathname === "/api/portwatch") return json({ transits: { "choke-hormuz": { recentAvg: 3.7, baselineAvg: 2.6, changePct: 41.05, latestDate: "2026-12-18" } } });
      if (url.pathname === "/api/eu-gas-storage") return json({ ok: true, eu: { ok: true, fillPct: 56.16, fillChangePctPt: -0.33, netWithdrawalGwhD: 4319.2, gasDay: "2026-12-18" } });
      if (url.pathname === "/api/official-records") return json({ ok: true, records: [] });
      if (url.pathname === "/api/layers/energy-anomalies") {
        return json({
          anomalies: [
            { id: "e1", kind: "thermal", facilityName: "Ras Tanura" },
            { id: "e2", kind: "seismic", facilityName: "Bushehr" },
          ],
          thermalAvailable: true,
        });
      }
      if (url.pathname === "/api/gps-jam") {
        return json({ surgeZones: [{ id: "z1", nameEn: "Black Sea", deltaPp: 22 }] });
      }
      return json({ ok: false });
    }) as unknown as typeof fetch;

    const raw = await loadTraderTerminalRaw({ base: "https://site.test", now: NOW, fetchImpl: fake, retryDelayMs: 0 });
    const paths = calls.map((c) => c.split("?")[0]);
    expect(paths.filter((p) => p === "/api/polymarket/evidence")).toHaveLength(2);
    // 기존 로더가 보도가 빈 상위 2건의 큰손을 한 번씩 묻고(2회),
    // 트레이더 노트 로더는 그 응답을 재사용한다 → 추가 whales 호출 없음
    expect(paths.filter((p) => p === "/api/polymarket/whales")).toHaveLength(2);
    expect(paths.filter((p) => p === "/api/stock-tickers")).toHaveLength(1);

    const intel = buildTraderTerminalIntel(raw, { lang: "ko", now: NOW, publicBase: "https://site.test" });
    expect(intel.assetsState).toBe("ok");
    expect(intel.assets.find((a) => a.id === "semis")!.changeText).toBe("+2.1%");
    expect(intel.whaleState).toBe("ok");
    expect(intel.whaleBets.length).toBeGreaterThan(0);
    expect(intel.leadLagState).toBe("ok");
    expect(intel.leadLag[0]!.signalLabel).toContain("호르무즈");
    expect(intel.sensors).toEqual({
      thermal: 1,
      seismic: 1,
      gpsSurgeCount: 1,
      gpsSurgeZones: ["Black Sea"],
      state: "ok",
    });
  });

  it("시세·큰손 응답이 죽어도 나머지로 만든다 — 죽은 칸만 unavailable", async () => {
    const fake = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      if (url.pathname === "/api/polymarket") return json({ ok: true, markets: [market("m1", 0.044, 265_000)] });
      if (url.pathname === "/api/stock-tickers") return json({ error: "boom" }, 503);
      if (url.pathname === "/api/official-records") {
        return json({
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
        });
      }
      return json({ ok: false });
    }) as unknown as typeof fetch;

    const raw = await loadTraderTerminalRaw({ base: "https://site.test", now: NOW, fetchImpl: fake, retryDelayMs: 0 });
    expect(raw.stockTickers).toBeNull();
    const intel = buildTraderTerminalIntel(raw, { lang: "en", now: NOW, publicBase: "https://site.test" });
    expect(intel.assetsState).toBe("unavailable");
    expect(intel.whaleState).toBe("unavailable");
    expect(intel.sensors.state).toBe("unavailable");
    expect(intel.trader.dispatchesState).toBe("ok");
    expect(intel.trader.dispatches[0]!.badge).toBe("IAEA");
  });
});

describe("내부 워커 인증 — 개장 전 트레이더 노트 로더", () => {
  it("internalApiSecret 을 넘기면 시세·센서·큰손·트레이더 원재료 호출 전부에 Bearer 를 붙인다", async () => {
    const seen: { path: string; authorization: string | null }[] = [];
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      seen.push({ path: url.pathname, authorization: headers.get("authorization") });
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
      if (url.pathname === "/api/polymarket") return json({ ok: true, markets: [market("m1", 0.044, 265_000)] });
      if (url.pathname === "/api/polymarket/evidence") return json(emptyEvidence("none"));
      if (url.pathname === "/api/polymarket/whales") return json(whales("m1"));
      if (url.pathname === "/api/stock-tickers") return json({ tickers: [] });
      if (url.pathname === "/api/layers/energy-anomalies") return json({ anomalies: [], thermalAvailable: false });
      if (url.pathname === "/api/gps-jam") return json({ surgeZones: [] });
      return json({ ok: true });
    }) as unknown as typeof fetch;

    await loadTraderTerminalRaw({
      base: "https://site.test",
      now: NOW,
      fetchImpl: fake,
      retryDelayMs: 0,
      internalApiSecret: "terminal-secret",
    });

    expect(seen.map((c) => c.path)).toEqual(
      expect.arrayContaining([
        "/api/stock-tickers",
        "/api/layers/energy-anomalies",
        "/api/gps-jam",
        "/api/polymarket",
        "/api/polymarket/evidence",
        "/api/polymarket/whales",
      ]),
    );
    expect(seen.every((c) => c.authorization === "Bearer terminal-secret")).toBe(true);
  });

  it("시크릿이 없으면 Authorization 헤더를 붙이지 않는다(브라우저 호출은 쿠키·Referer 로 통과)", async () => {
    const seen: (string | null)[] = [];
    const fake = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seen.push(new Headers(init?.headers).get("authorization"));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as unknown as typeof fetch;

    await loadTraderTerminalRaw({ base: "https://site.test", now: NOW, fetchImpl: fake, retryDelayMs: 0 });
    expect(seen.length).toBeGreaterThanOrEqual(3);
    expect(seen.every((value) => value === null)).toBe(true);
  });
});
