import { describe, expect, it } from "vitest";
import type { PolymarketMarket } from "../polymarket/types";
import {
  buildRiskCalendar,
  buildTraderTerminalIntel,
  deepReportDeepLink,
  fallbackTraderSummary,
  marketDeepLink,
  normalizeTraderMailPlan,
  parseWatchlist,
  renderTraderTerminalMail,
  terminalMetrics,
  traderPlanAtLeast,
  type TraderDeepReportRef,
  type TraderTerminalRaw,
} from "./traderTerminalMail";

const NOW = Date.parse("2027-01-04T07:30:00+09:00"); // 2027-01-04 월요일 07:30 KST
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

const market = (over: Partial<PolymarketMarket> = {}): PolymarketMarket => ({
  id: "m2",
  eventId: "e2",
  eventSlug: "s2",
  eventTitle: "Iran and the Strait of Hormuz",
  question: "Will Iran close the Strait of Hormuz by December 31, 2026?",
  tags: "Geopolitics",
  topic: "conflict",
  probability: 0.12,
  change24h: 0.011,
  volume24h: 400_000,
  liquidity: 120_000,
  endDate: "2027-02-01T00:00:00.000Z",
  daysToClose: 28,
  tokenId: "3",
  noTokenId: "4",
  conditionId: "0xm2",
  url: "https://polymarket.com/event/iran-close-hormuz",
  focus: null,
  theater: null,
  keywordIds: ["hormuz", "iran"],
  subjects: { ko: [], en: [] },
  evidence: null,
  resolution: null,
  ...over,
});

function raw(over: Partial<TraderTerminalRaw> = {}): TraderTerminalRaw {
  return {
    polymarket: { ok: true, markets: [market()] },
    kalshi: { ok: true, matches: [] },
    evidence: {},
    topWhales: {
      m2: {
        ok: true,
        conditionId: "0xm2",
        minUsd: 10_000,
        trades: [
          {
            at: iso(NOW - 3 * HOUR),
            side: "buy",
            outcome: "Yes",
            shares: 1_250_000,
            price: 0.068,
            usd: 85_000,
            wallet: "0x1234567890abcdef",
            alias: "macro-whale",
            walletFlag: null,
          },
        ],
        totalUsd: 85_000,
        yesUsd: 85_000,
        noUsd: 0,
        fetchedAt: iso(NOW),
        source: "data-api",
        notes: [],
      },
    },
    portwatch: {
      transits: {
        "choke-hormuz": { recentAvg: 3.7, baselineAvg: 2.6, changePct: 41.05, latestDate: "2027-01-03" },
      },
    },
    euGas: { ok: true, eu: { ok: true, fillPct: 56.16, fillChangePctPt: -0.33, netWithdrawalGwhD: 4319.2, gasDay: "2027-01-02" } },
    powerGrid: { ok: false },
    treasury: { ok: false },
    dollarLiquidity: { ok: false },
    macroDesk: { ok: false },
    officialRecords: { ok: true, records: [] },
    stockTickers: {
      tickers: [
        { symbol: "CL=F", label: "WTI crude", price: 71.2, changePercent: -1.24 },
        { symbol: "NG=F", label: "Natural Gas", price: 3.42, changePercent: 0.82 },
        { symbol: "TSM", label: "TSMC ADR", price: 210.4, changePercent: 3.6 },
        { symbol: "ITA", label: "iShares U.S. Aerospace & Defense ETF", price: 189.0, changePercent: 0.2 },
        { symbol: "KRW=X", label: "USD/KRW", price: 1478.1, changePercent: -0.1 },
      ],
    },
    ...over,
  };
}

const intel = (over: Partial<TraderTerminalRaw> = {}, lang: "ko" | "en" = "ko") =>
  buildTraderTerminalIntel(raw(over), { lang, now: NOW, publicBase: "https://site.test" });

const DEEP: TraderDeepReportRef = {
  id: "2027-01-04:diplomacy",
  label: "외교·동맹",
  date: "2027-01-04",
  summary: "미·중 외교 채널 재개와 동맹국 방위비 협상이 같은 주에 겹쳤다.",
  url: "https://site.test/?enter=1&deep=1",
  pdfUrl: "https://site.test/?enter=1&deep=1&print=1",
};

describe("개장 전 트레이더 노트 — 5초 요약 데이터", () => {
  it("플랜 순서 free < signal < pro < desk, 모르는 값은 free", () => {
    expect(normalizeTraderMailPlan("PRO")).toBe("pro");
    expect(normalizeTraderMailPlan("desk")).toBe("desk");
    expect(normalizeTraderMailPlan("gold")).toBe("free");
    expect(normalizeTraderMailPlan(undefined)).toBe("free");
    expect(traderPlanAtLeast("desk", "pro")).toBe(true);
    expect(traderPlanAtLeast("signal", "pro")).toBe(false);
  });

  it("시차 괴리 Top 3 — 물리 신호가 걸린 마켓을 5초 요약용 줄로 세운다", () => {
    const out = intel();
    expect(out.leadLagState).toBe("ok");
    expect(out.leadLag).toHaveLength(1);
    expect(out.leadLag[0]!.marketId).toBe("m2");
    expect(out.leadLag[0]!.signalLabel).toContain("호르무즈");
    expect(out.leadLag[0]!.deltaPp).toBeCloseTo(1.1, 5);
    expect(out.leadLag[0]!.deepLink).toBe("https://site.test/?enter=1&market=m2");
    expect(out.leadLag[0]!.state).toBe("muted");
  });

  it("어젯밤 고래 베팅 — 24시간 안의 큰손 체결만, 큰 금액 순", () => {
    const out = intel();
    expect(out.whaleState).toBe("ok");
    expect(out.whaleBets).toHaveLength(1);
    expect(out.whaleBets[0]).toMatchObject({
      marketId: "m2",
      side: "buy",
      outcome: "Yes",
      usd: 85_000,
      walletShort: "macro-whale",
    });
    expect(out.whaleBets[0]!.usdText).toBe("$8.5만");
  });

  it("어젯밤 고래 베팅 — 24시간 밖 체결은 세지 않고, 응답이 없으면 unavailable", () => {
    const stale = intel({
      topWhales: {
        m2: {
          ok: true,
          conditionId: "0xm2",
          minUsd: 10_000,
          trades: [
            {
              at: iso(NOW - 30 * HOUR),
              side: "buy",
              outcome: "Yes",
              shares: 1,
              price: 0.5,
              usd: 85_000,
              wallet: "0xabc",
              alias: null,
              walletFlag: null,
            },
          ],
          totalUsd: 85_000,
          yesUsd: 85_000,
          noUsd: 0,
          fetchedAt: iso(NOW),
          source: "data-api",
          notes: [],
        },
      },
    });
    expect(stale.whaleState).toBe("empty");
    expect(stale.whaleBets).toHaveLength(0);
    const down = intel({ topWhales: {} });
    expect(down.whaleState).toBe("unavailable");
  });

  it("구조적 노출 자산 — 원유·가스·반도체/TSMC·방산·환율 다섯 묶음", () => {
    const out = intel();
    expect(out.assetsState).toBe("ok");
    expect(out.assets.map((a) => a.id)).toEqual(["oil", "gas", "semis", "defense", "fx"]);
    expect(out.assets.map((a) => a.symbol)).toEqual(["CL=F", "NG=F", "TSM", "ITA", "KRW=X"]);
    expect(out.assets.find((a) => a.id === "oil")!.changeText).toBe("-1.2%");
    expect(out.assets.find((a) => a.id === "semis")!.changeText).toBe("+3.6%");
    expect(out.assets.find((a) => a.id === "semis")!.label).toBe("반도체/TSMC");
  });

  it("시세를 못 받으면 숫자를 지어내지 않고 unavailable, 받았는데 기준 종목이 없으면 empty", () => {
    expect(intel({ stockTickers: null }).assetsState).toBe("unavailable");
    expect(intel({ stockTickers: { tickers: [{ symbol: "OTHER", price: 1, changePercent: 1 }] } }).assetsState).toBe("empty");
  });

  it("물리 센서 스냅샷 — 열점(FIRMS)·시설 반경 지진·GPS 재밍 급증을 센다(못 받으면 unavailable)", () => {
    const withSensors = buildTraderTerminalIntel(
      raw({
        energyAnomalies: {
          anomalies: [
            { id: "e1", kind: "thermal", facilityName: "Ras Tanura", severity: "warning" },
            { id: "e2", kind: "thermal", facilityName: "Abqaiq", severity: "warning" },
            { id: "e3", kind: "seismic", facilityName: "Bushehr", severity: "warning" },
          ],
        },
        gpsJam: { surgeZones: [{ id: "z1", name: "흑해", nameEn: "Black Sea", deltaPp: 22 }] },
      }),
      { lang: "ko", now: NOW, publicBase: "https://site.test" },
    );
    expect(withSensors.sensors).toEqual({
      thermal: 2,
      seismic: 1,
      gpsSurgeCount: 1,
      gpsSurgeZones: ["Black Sea"],
      state: "ok",
    });
    const html = renderTraderTerminalMail(withSensors, { plan: "free", lang: "ko", publicBase: "https://site.test", now: NOW })!.html;
    expect(html).toContain("data-tt-sensors");
    expect(html).toContain("PHYSICAL SENSORS");
    expect(html).toContain("열점 2곳 · 지진 1건 · GPS 재밍 급증 1곳 (Black Sea)");
    // 센서 자료를 못 받으면 지어내지 않고 「받지 못함」이다
    expect(intel().sensors.state).toBe("unavailable");
    expect(renderTraderTerminalMail(intel(), { plan: "free", lang: "ko", publicBase: "https://site.test", now: NOW })!.html).toContain(
      "열점·GPS 센서 자료를 받지 못해 이 줄을 비웠습니다",
    );
  });

  it("중단 1줄 근거 대조 — 물리 신호 ↔ 예측시장 + 앱 마켓 딥링크", () => {
    const out = intel();
    expect(out.crossCheckState).toBe("ok");
    expect(out.crossCheck).toMatchObject({
      marketId: "m2",
      signalKind: "chokepoint",
      deepLink: "https://site.test/?enter=1&market=m2",
    });
    expect(out.crossCheck!.signalLabel).toContain("호르무즈");
    expect(out.crossCheck!.deltaText).toBe("+1.1%p");
  });

  it("마켓 목록을 못 받으면 시차 괴리는 unavailable, 받았는데 맞는 마켓이 없으면 empty", () => {
    expect(intel({ polymarket: null }).leadLagState).toBe("unavailable");
    const noMatch = intel({
      polymarket: {
        ok: true,
        markets: [market({ question: "Will it rain in Paris?", eventTitle: "Weather in Paris", keywordIds: [], tags: "Weather" })],
      },
    });
    expect(noMatch.leadLagState).toBe("empty");
    expect(noMatch.crossCheck).toBeNull();
  });
});

describe("리스크 캘린더 — 오늘과 앞으로 7일", () => {
  it("2026-12-23(수)은 오늘 PCE 일정이 잡힌다", () => {
    const cal = buildRiskCalendar(Date.parse("2026-12-23T07:30:00+09:00"), "ko");
    expect(cal.state).toBe("ok");
    expect(cal.today.some((row) => row.id === "pce-2026-12" && row.title.includes("PCE"))).toBe(true);
    expect(cal.today[0]!.detail).toBe("오늘");
  });

  it("월요일(2027-01-04)은 주간판이고 앞으로 7일 안에 NFP가 들어온다", () => {
    const cal = buildRiskCalendar(NOW, "ko");
    expect(cal.weeklyEdition).toBe(true);
    expect(cal.week.some((row) => row.id === "nfp-2027-01" && row.title.includes("고용"))).toBe(true);
    expect(cal.week.every((row) => row.daysAway >= 1 && row.daysAway <= 7)).toBe(true);
    const en = buildRiskCalendar(NOW, "en");
    expect(en.week.some((row) => row.title.includes("Jobs"))).toBe(true);
  });
});

describe("개장 전 트레이더 노트 렌더 — 5초 스캔 템플릿", () => {
  const render = (opts: Parameters<typeof renderTraderTerminalMail>[1] = {}) =>
    renderTraderTerminalMail(intel(), { plan: "free", lang: "ko", publicBase: "https://site.test", now: NOW, ...opts })!;

  it("맨 위 5초 요약 표에 시차 괴리·고래 베팅·노출 자산이 한 표로 들어간다", () => {
    const out = render();
    expect(out).not.toBeNull();
    expect(out.html).toContain("data-tt-summary");
    expect(out.html).toContain("5-SECOND READ · 5초 요약");
    expect(out.html).toContain("시차 괴리 TOP 3");
    expect(out.html).toContain("어젯밤 고래 베팅");
    expect(out.html).toContain("구조적 노출 자산");
    expect(out.html).toContain("호르무즈");
    expect(out.html).toContain("Will Iran close the Strait of Hormuz by December 31, 2026?");
    expect(out.html).toContain("매수 Yes");
    expect(out.html).toContain("$8.5만");
    expect(out.html).toContain("원유 WTI");
    expect(out.html).toContain("반도체/TSMC");
    expect(out.html).toContain("+3.6%");
    // 요약 표가 01 급변 절보다 먼저다
    expect(out.html.indexOf("data-tt-summary")).toBeLessThan(out.html.indexOf("01 · POLYMARKET / KALSHI"));
    // 텍스트판에도 같은 순서
    expect(out.text.indexOf("5-SECOND READ")).toBeLessThan(out.text.indexOf("01 · POLYMARKET / KALSHI"));
    expect(out.text).toContain("호르무즈");
  });

  it("중단 1줄 근거 대조 — 직접 인과 미확인을 박고, 앱 마켓 딥링크를 단다", () => {
    const out = render();
    expect(out.html).toContain("data-tt-crosscheck");
    expect(out.html).toContain("PHYSICAL ↔ PREDICTION MARKET");
    expect(out.html).toContain("직접 인과 미확인");
    expect(out.html).toContain("https://site.test/?enter=1&amp;market=m2");
    expect(out.text).toContain("직접 인과 미확인");
    expect(out.text).toContain("https://site.test/?enter=1&market=m2");
  });

  it("01~03 절과 1차 원문 링크는 요금제와 관계없이 무료라고 적는다", () => {
    const out = render();
    expect(out.html).toContain("01 · POLYMARKET / KALSHI");
    expect(out.html).toContain("02 · PHYSICAL &amp; MACRO");
    expect(out.html).toContain("03 · OFFICIAL DISPATCH · A4");
    expect(out.html).toContain("원문 링크는 요금제와 관계없이 모두 무료입니다.");
    expect(out.html).toContain("실시간 호가창·고래 알림 터미널 열기");
  });

  it("free 는 오늘 일정까지만 — 신호 이상에서 앞으로 7일과 주간 시차 괴리, pro 는 AI 1줄, desk 는 내 데스크·반전 시나리오", () => {
    const free = render({ plan: "free" });
    expect(free.html).toContain("data-tt-calendar");
    expect(free.html).not.toContain("다음 주 일정 + 지난주 시차 괴리 TOP 3");
    expect(free.html).not.toContain("data-tt-ai");
    expect(free.html).not.toContain("data-tt-desk");

    const signal = render({ plan: "signal" });
    expect(signal.html).toContain("WEEKLY RISK CALENDAR · 다음 주 일정 + 지난주 시차 괴리 TOP 3");
    expect(signal.html).toContain("지난주 시차 괴리 TOP 3");
    expect(signal.html).toContain("1월 8일");
    expect(signal.html).toContain("미 고용(NFP)");
    expect(signal.html).not.toContain("data-tt-ai");

    const pro = render({ plan: "pro", aiSummary: "시차 괴리는 크지만 시장은 아직 잠잠하다. 직접 인과 미확인." });
    expect(pro.html).toContain("data-tt-ai");
    expect(pro.html).toContain("AI CROSS-CHECK · 1줄 교차 인사이트");
    expect(pro.html).toContain("시차 괴리는 크지만 시장은 아직 잠잠하다");
    expect(pro.html).toContain("근거로 준 숫자만 사용");
    expect(pro.html).not.toContain("data-tt-desk");

    const desk = render({ plan: "desk", watchlist: ["CL=F", "hormuz"], deepReports: [DEEP] });
    expect(desk.html).toContain("data-tt-desk");
    expect(desk.html).toContain("MY DESK · 찍어둔 자산·거점");
    expect(desk.html).toContain("원유 WTI (CL=F)");
    expect(desk.html).toContain("REVERSAL SCENARIO");
    expect(desk.html).toContain("협상 타결·제재 완화");
    expect(desk.html).toContain("data-tt-deep");
    expect(desk.html).toContain("DEEP REPORT · 논문형 6단 심층보고서");
    expect(desk.html).toContain("PDF로 저장(인쇄)");
    expect(desk.html).toContain("https://site.test/?enter=1&amp;deep=1&amp;print=1");
  });

  it("AI 1줄이 없으면 규칙 폴백을 쓰고, 폴백에도 「직접 인과 미확인」이 남는다", () => {
    const pro = render({ plan: "pro" });
    expect(pro.html).toContain("data-tt-ai");
    expect(pro.html).toContain("직접 인과 미확인");
    expect(fallbackTraderSummary(intel(), "pro", "ko")).toContain("직접 인과 미확인");
    expect(fallbackTraderSummary(intel(), "pro", "en")).toContain("No direct causation verified");
  });

  it("영어 판에는 한국어가 새지 않는다", () => {
    const en = renderTraderTerminalMail(intel({}, "en"), {
      plan: "desk",
      lang: "en",
      publicBase: "https://site.test",
      now: NOW,
      watchlist: ["CL=F"],
      deepReports: [{ ...DEEP, label: "Diplomacy & alliances", summary: "US-China talks resumed." }],
    })!;
    expect(en.html).toContain("Pre-market Trader Note");
    expect(en.html).toContain("5-SECOND READ");
    expect(en.html).toContain("No direct causation verified");
    expect(en.html).toContain("REVERSAL SCENARIO");
    expect(en.html).not.toMatch(/[가-힣]/);
    expect(en.text).not.toMatch(/[가-힣]/);
  });

  it("받았는데 비었으면 「없음」, 못 받았으면 「받지 못함」으로 가른다 — 지어내지 않는다", () => {
    const empty = renderTraderTerminalMail(
      intel({
        polymarket: {
          ok: true,
          markets: [market({ question: "Will it rain in Paris?", eventTitle: "Weather in Paris", keywordIds: [], tags: "Weather" })],
        },
        stockTickers: { tickers: [] },
        topWhales: {},
      }),
      { plan: "free", lang: "ko", publicBase: "https://site.test", now: NOW },
    )!;
    expect(empty.html).toContain("시차 괴리 없음");
    expect(empty.html).toContain("기준 종목 시세를 받지 못했습니다");

    const down = renderTraderTerminalMail(
      intel({ polymarket: null, topWhales: {}, stockTickers: null, portwatch: null, euGas: null }),
      { plan: "free", lang: "ko", publicBase: "https://site.test", now: NOW },
    )!;
    expect(down.html).toContain("예측시장·물리 자료를 받지 못해 이 줄을 비웠습니다");
    expect(down.html).toContain("시세 자료를 받지 못해 이 줄을 비웠습니다");
    expect(down.html).not.toContain("$85");
  });

  it("핵심 자료를 모두 못 받으면 null — 빈 껍데기를 붙이지 않는다", () => {
    const out = renderTraderTerminalMail(
      intel({
        polymarket: null,
        kalshi: null,
        evidence: {},
        topWhales: {},
        portwatch: null,
        euGas: null,
        powerGrid: null,
        treasury: null,
        dollarLiquidity: null,
        macroDesk: null,
        officialRecords: null,
        stockTickers: null,
      }),
      { plan: "free", lang: "ko", publicBase: "https://site.test", now: NOW },
    );
    expect(out).toBeNull();
  });

  it("딥링크 규칙과 찍어둔 목록 파싱", () => {
    expect(marketDeepLink("https://site.test/", "0x abc")).toBe("https://site.test/?enter=1&market=0x%20abc");
    expect(deepReportDeepLink("https://site.test/")).toBe("https://site.test/?enter=1&deep=1");
    expect(deepReportDeepLink("https://site.test/", { print: true })).toBe("https://site.test/?enter=1&deep=1&print=1");
    expect(parseWatchlist("CL=F, TSM  choke-hormuz cl=f")).toEqual(["CL=F", "TSM", "choke-hormuz"]);
    expect(parseWatchlist(undefined)).toEqual([]);
  });
});

describe("가독성 리디자인 — 핵심 지표 4칸과 주요 일정", () => {
  it("terminalMetrics는 실제 시세에서 4칸(원유·반도체·방산·환율)을 고르고 등락 방향을 붙인다", () => {
    const metrics = terminalMetrics(intel(), "ko");
    expect(metrics.map((m) => m.label)).toEqual(["원유 WTI", "반도체/TSMC", "방산", "환율"]);
    expect(metrics[0]!.value).toContain("$71.2");
    expect(metrics[0]!.change).toBe("-1.2%");
    expect(metrics[0]!.direction).toBe("down");
    expect(metrics[1]!.direction).toBe("up");
    expect(metrics[1]!.change).toBe("+3.6%");
  });

  it("시세를 못 받으면 숫자를 지어내지 않고 「자료 없음」으로 둔다", () => {
    const metrics = terminalMetrics(intel({ stockTickers: null }), "ko");
    expect(metrics).toHaveLength(4);
    expect(metrics.every((m) => m.value === "자료 없음" && m.change === null)).toBe(true);
  });

  it("일정은 날짜·분류 라벨 + 제목 + 관전 포인트로 그리고, 1위 급변 마켓은 대표 헤드라인으로 단다", () => {
    const out = renderTraderTerminalMail(intel(), { plan: "signal", lang: "ko", publicBase: "https://site.test", now: NOW })!;
    expect(out.html).toContain("관전 포인트");
    expect(out.html).toContain("cv-schedItem");
    expect(out.html).toContain("고용");
    expect(out.html).toContain("data-mover-lead");
    expect(out.html).toContain("cv-headBlock");
    expect(out.html).toContain("터미널에서 보기 →");
    expect(out.html).toContain("원문 보기 ↗");
    const en = renderTraderTerminalMail(intel({}, "en"), { plan: "signal", lang: "en", publicBase: "https://site.test", now: NOW })!;
    expect(en.html).toContain("Watch");
    expect(en.html).not.toMatch(/[가-힣]/);
  });
});
