import { describe, expect, it } from "vitest";
import type { OfficialRecord } from "../officialRecords";
import type { PolymarketEvidencePayload, PolymarketMarket, PolymarketWhalesPayload } from "../polymarket/types";
import {
  EMPTY_TRADER_RAW,
  MOVER_MIN_VOLUME_USD,
  buildAnomalies,
  buildTraderIntel,
  causeForMover,
  dispatchBadgeOf,
  newestPressItem,
  pickDispatches,
  pickTopMovers,
  renderTraderBrief,
  type TraderIntelRaw,
} from "./traderBrief";

const NOW = Date.parse("2026-12-19T06:00:00Z");
const HOUR = 3_600_000;
const ago = (h: number) => new Date(NOW - h * HOUR).toISOString();

const market = (o: Partial<PolymarketMarket> = {}): PolymarketMarket => ({
  id: "m1",
  eventId: "e1",
  eventSlug: "s",
  eventTitle: "Event title",
  question: "Russia x Ukraine ceasefire by December 31, 2026?",
  tags: "Geopolitics",
  topic: "conflict",
  probability: 0.24,
  change24h: 0.044,
  volume24h: 265_000,
  liquidity: 100_000,
  endDate: "2027-01-01T00:00:00.000Z",
  daysToClose: 13,
  tokenId: "1",
  noTokenId: null,
  conditionId: "0xabc",
  url: "https://polymarket.com/event/russia-x-ukraine-ceasefire-by",
  focus: null,
  theater: null,
  keywordIds: [],
  subjects: { ko: [], en: [] },
  evidence: null,
  resolution: null,
  ...o,
});

const evidenceWithPress = (over: Partial<PolymarketEvidencePayload["press"]> = {}): PolymarketEvidencePayload =>
  ({
    ok: true,
    marketId: "m1",
    lang: "en",
    official: { status: "none", closeDate: null, daysToClose: null, docCount: 0, docWindowDays: 14, docs: [], upcoming: [] },
    physical: {
      status: "none",
      theater: null,
      windowDays: 14,
      days: 0,
      mentions: null,
      mentionsLast3d: null,
      mentionsPrevDays: null,
      changePct: null,
      fireCount: null,
      telegramCount: null,
      firmsFires: null,
      trend: "none",
    },
    press: {
      status: "ok",
      match: "strict",
      windowHours: 48,
      total: 1,
      diplomacy: 1,
      escalation: 0,
      lead: "diplomacy",
      samples: [
        {
          title: "Zelenskyy says upcoming truces offer ‘good chance’ for longer ceasefire",
          titleKo: "젤렌스키, 다가오는 휴전이 더 긴 휴전의 '좋은 기회'",
          source: "The Guardian",
          url: "https://news.test/guardian",
          at: ago(3),
        },
      ],
      items: [
        {
          title: "Zelenskyy says upcoming truces offer ‘good chance’ for longer ceasefire",
          titleKo: "젤렌스키, 다가오는 휴전이 더 긴 휴전의 '좋은 기회'",
          source: "The Guardian",
          url: "https://news.test/guardian",
          at: ago(3),
        },
      ],
      ...over,
    },
    conclusion: null,
    gap: { kind: "none", detected: false, headline: "", summary: "", basis: [] },
    whalePosts: [],
    dataState: "full",
    fetchedAt: ago(0),
    notes: [],
  }) as PolymarketEvidencePayload;

const whalesPayload = (usd: number, sideBad = "buy"): PolymarketWhalesPayload => ({
  ok: true,
  conditionId: "0xabc",
  minUsd: 10_000,
  trades: [
    {
      at: ago(0.1),
      side: sideBad as "buy" | "sell",
      outcome: "Yes",
      shares: usd,
      price: 0.24,
      usd,
      wallet: "0x1234567890abcdef",
      alias: null,
      walletFlag: null,
    },
  ],
  totalUsd: usd,
  yesUsd: usd,
  noUsd: 0,
  fetchedAt: ago(0),
  source: "data-api",
  notes: [],
});

describe("01 · 예측시장 24시간 급변", () => {
  it("|24h 변화|가 가장 큰 순서로 3건 — 거래대금 바닥·고정 확률·마감 지난 마켓은 뺀다", () => {
    const picked = pickTopMovers([
      market({ id: "a", change24h: -0.125, volume24h: 15_000 }),
      market({ id: "dust", change24h: 0.5, volume24h: MOVER_MIN_VOLUME_USD - 1 }),
      market({ id: "pinned", change24h: 0.4, probability: 0.99 }),
      market({ id: "b", change24h: 0.044, volume24h: 265_000 }),
      market({ id: "c", change24h: 0.041, volume24h: 201_000 }),
      market({ id: "d", change24h: 0.01, volume24h: 92_000 }),
      market({ id: "closed", change24h: 0.3, daysToClose: 0 }),
      market({ id: "flat", change24h: 0, volume24h: 90_000 }),
    ]);
    expect(picked.map((m) => m.id)).toEqual(["a", "b", "c"]);
  });

  it("보도가 있으면 한 줄 이유는 「출처 · 언제 — 제목」이다", () => {
    const en = causeForMover(evidenceWithPress(), null, NOW, "en");
    expect(en.kind).toBe("news");
    expect(en.text).toContain("The Guardian");
    expect(en.text).toContain("3h ago");
    expect(en.text).toContain("Zelenskyy says upcoming truces");
    const ko = causeForMover(evidenceWithPress(), null, NOW, "ko");
    expect(ko.kind).toBe("news");
    expect(ko.text).toContain("The Guardian");
    expect(ko.text).toContain("3시간 전");
    expect(ko.text).toContain("젤렌스키");
  });

  it("「넓혀 셈」한 보도는 이유로 세지 않는다", () => {
    const ev = evidenceWithPress({ match: "fallback" });
    expect(newestPressItem(ev, NOW)).toBeNull();
    const cause = causeForMover(ev, null, NOW, "ko");
    expect(cause.kind).toBe("unknown");
    expect(cause.text).toContain("원인 미확인");
  });

  it("보도가 없고 30분 안 큰손 체결이 있으면 큰손 한 줄, 근거를 못 받았으면 원인 미확인(응답 없음)", () => {
    const emptyPress = evidenceWithPress({ samples: [], items: [], total: 0 });
    const whale = causeForMover(emptyPress, whalesPayload(50_000), NOW, "ko");
    expect(whale.kind).toBe("whale");
    expect(whale.text).toContain("큰손");
    expect(whale.text).toContain("매수");

    const none = causeForMover(null, null, NOW, "ko");
    expect(none.kind).toBe("unknown");
    expect(none.text).toBe("원인 미확인 (근거 응답 없음)");
    const checked = causeForMover(emptyPress, null, NOW, "en");
    expect(checked.kind).toBe("unknown");
    expect(checked.text).toContain("Unverified cause");
  });
});

describe("02 · 선행 물리·매크로 신호", () => {
  const base = "https://site.test";

  it("해협 통과량 — 기준선 대비 ±8% 넘게 움직인 곳만, 큰 순서로 2곳", () => {
    const { rows, state } = buildAnomalies(
      {
        ...EMPTY_TRADER_RAW,
        portwatch: {
          transits: {
            "choke-hormuz": { recentAvg: 3.714, baselineAvg: 2.633, changePct: 41.05, latestDate: "2026-12-13" },
            "choke-suez": { recentAvg: 42.57, baselineAvg: 44.17, changePct: -3.6, latestDate: "2026-12-13" },
            "choke-taiwan": { recentAvg: 207.6, baselineAvg: 223.3, changePct: -7.0, latestDate: "2026-12-13" },
            "choke-bosporus": { recentAvg: 49.6, baselineAvg: 44.0, changePct: 12.6, latestDate: "2026-12-13" },
          },
        },
      },
      "ko",
      base,
    );
    expect(state).toBe("ok");
    expect(rows.map((r) => r.id)).toEqual(["chokepoint:choke-hormuz", "chokepoint:choke-bosporus"]);
    expect(rows[0].value).toBe("+41.0%");
    expect(rows[0].detail).toContain("3.7척");
    expect(rows[0].source).toBe("IMF PortWatch");
    expect(rows[0].tone).toBe("alert");
  });

  it("EU 가스 저장고 — 충전율·전일 변화·순인출, 기관 이름은 Gas Infrastructure Europe(GIE)", () => {
    const { rows } = buildAnomalies(
      {
        ...EMPTY_TRADER_RAW,
        euGas: {
          ok: true,
          gasDay: "2026-12-17",
          eu: { ok: true, fillPct: 56.16, fillChangePctPt: -0.33, netWithdrawalGwhD: 4319.2, gasDay: "2026-12-17" },
        },
      },
      "ko",
      base,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe("EU 가스 저장고");
    expect(rows[0].value).toBe("56.2%");
    expect(rows[0].detail).toContain("-0.33%p");
    expect(rows[0].detail).toContain("순인출 4.3 TWh/일");
    expect(rows[0].source).toContain("Gas Infrastructure Europe");
    // AGSI+ 같은 API 약어를 기관 이름 자리에 쓰지 않는다
    expect(rows[0].source).not.toContain("AGSI");
  });

  it("전력 도매가 — 경보가 났거나 24시간 ±20% 넘은 시장만", () => {
    const { rows } = buildAnomalies(
      {
        ...EMPTY_TRADER_RAW,
        powerGrid: {
          ok: true,
          markets: [
            {
              id: "uk",
              nameKo: "영국",
              nameEn: "United Kingdom",
              price: 50.6,
              unit: "£/MWh",
              change24hPct: -65.2,
              high24h: 165.42,
              low24h: 38.23,
              alerts: ["jump"],
              sourceName: "Elexon",
              sourceUrl: "https://bmrs.elexon.co.uk/",
            },
            { id: "de", nameKo: "독일", nameEn: "Germany", price: 81.2, unit: "€/MWh", change24hPct: 3.1, alerts: [] },
          ],
        },
      },
      "en",
      base,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe("power:uk");
    expect(rows[0].value).toBe("£50.60/MWh");
    expect(rows[0].detail).toContain("-65.2%");
    expect(rows[0].detail).toContain("alert jump");
    expect(rows[0].source).toBe("Elexon BMRS");
    expect(rows[0].tone).toBe("alert");
  });

  it("미 연준 순유동성·MOVE·하이일드 OAS — 매크로 데스크에서 읽고, FRED 약어는 쓰지 않는다", () => {
    const { rows } = buildAnomalies(
      {
        ...EMPTY_TRADER_RAW,
        macroDesk: {
          ok: true,
          indicators: [
            {
              id: "liquidity",
              ok: true,
              series: [
                { ok: true, sourceId: "derived-net-liquidity", value: 5.85, weeklyChange: 0.02, date: "2026-12-18", unit: "usd_tn" },
              ],
            },
            {
              id: "risk",
              ok: true,
              series: [
                { ok: true, sourceId: "yahoo-move", value: 92.3, weeklyChange: -1.4, date: "2026-12-18", unit: "index" },
                { ok: true, sourceId: "fred-hy-oas", value: 3.12, date: "2026-12-18", unit: "pct" },
              ],
            },
          ],
        },
      },
      "ko",
      base,
    );
    expect(rows.map((r) => r.id)).toEqual(["us-net-liquidity", "bond-move"]);
    expect(rows[0].value).toBe("$5.85T");
    expect(rows[0].detail).toContain("주간 +0.02조 달러");
    expect(rows[0].source).not.toContain("FRED");
    expect(rows[1].value).toBe("92.3");
    expect(rows[1].detail).toContain("하이일드 OAS 3.12%");
    expect(rows[1].tone).toBe("normal");
  });

  it("미 국채 입찰 — 약한 수요 만기를 먼저, 입찰 날짜를 함께 적는다", () => {
    const { rows } = buildAnomalies(
      {
        ...EMPTY_TRADER_RAW,
        treasury: {
          ok: true,
          auctions: [
            { termId: "2Y", auctionDate: "2026-09-22", bidToCover: 2.63, previousBidToCover: 2.6, bidToCoverChange: 0.03, weakDemand: false, highYieldPct: 4.787 },
            { termId: "5Y", auctionDate: "2026-09-23", bidToCover: 2.21, previousBidToCover: 2.37, bidToCoverChange: -0.16, weakDemand: true, highYieldPct: 5.033 },
          ],
        },
      },
      "ko",
      base,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe("미 국채 5Y 입찰");
    expect(rows[0].value).toBe("응찰배율 2.21배");
    expect(rows[0].detail).toContain("약한 수요");
    expect(rows[0].detail).toContain("2026-09-23");
    expect(rows[0].tone).toBe("alert");
  });

  it("자료를 못 받았으면 숫자를 지어내지 않고 「못 받음」이다 — 빈 응답과 구별한다", () => {
    expect(buildAnomalies(EMPTY_TRADER_RAW, "ko", base)).toEqual({ rows: [], state: "unavailable" });
    // 응답은 받았는데 이상치가 없는 날
    const quiet = buildAnomalies(
      {
        ...EMPTY_TRADER_RAW,
        portwatch: { transits: { "choke-hormuz": { recentAvg: 2.6, baselineAvg: 2.6, changePct: 1.2, latestDate: "2026-12-13" } } },
      },
      "ko",
      base,
    );
    expect(quiet).toEqual({ rows: [], state: "empty" });
    // ok:false면 그 칸의 숫자를 쓰지 않는다
    expect(buildAnomalies({ ...EMPTY_TRADER_RAW, euGas: { ok: false, eu: { ok: true, fillPct: 56 } } }, "ko", base).rows).toEqual([]);
  });
});

describe("03 · 1차 공식 원문 (A4)", () => {
  const rec = (o: Partial<OfficialRecord> = {}): OfficialRecord => ({
    id: "unsc:SC16550",
    docNumber: "SC16550",
    agency: "UN Security Council",
    source: "UN Security Council",
    sourceId: "unsc",
    publishedAt: ago(7),
    tier: 1,
    importanceTier: 1,
    title: "Security Council renews MONUSCO mandate",
    summary: "",
    excerpt: "",
    sourceUrl: "https://press.un.org/en/2026/sc16550.doc.htm",
    countries: [],
    matchedKeywords: [],
    ...o,
  });

  it("기관 배지 — BIS(수출통제)·OFAC·DoD·UN·IAEA를 가른다", () => {
    expect(dispatchBadgeOf(rec({ sourceId: "federal-register", agency: "Commerce Department · Industry and Security", bisExportControl: { matched: true } as never }))).toBe("BIS");
    expect(dispatchBadgeOf(rec({ sourceId: "federal-register", agency: "Treasury Department · Foreign Assets Control", title: "Notice of OFAC Sanctions Action" }))).toBe("OFAC");
    expect(dispatchBadgeOf(rec({ sourceId: "dod-contracts", agency: "U.S. Department of Defense · Contracts" }))).toBe("DoD");
    expect(dispatchBadgeOf(rec({ sourceId: "iaea", agency: "International Atomic Energy Agency (IAEA)" }))).toBe("IAEA");
    expect(dispatchBadgeOf(rec())).toBe("UN");
  });

  it("최근 7일 1등급 원문에서 기관별로 하나씩 고르고, A4 링크는 터미널의 그 문서를 가리킨다", () => {
    const { rows, state } = pickDispatches(
      [
        rec({ id: "unsc:SC16550", publishedAt: ago(7) }),
        rec({ id: "unsc:SC16549", publishedAt: ago(9) }),
        rec({ id: "iaea:380", sourceId: "iaea", agency: "International Atomic Energy Agency (IAEA)", title: "IAEA Director General Statement on Ukraine", publishedAt: ago(20) }),
        rec({ id: "dod-contracts:A1:01", sourceId: "dod-contracts", agency: "U.S. Department of Defense · Contracts", title: "Contracts for Dec. 18, 2026", publishedAt: ago(8) }),
        rec({
          id: "federal-register:2026-29500",
          sourceId: "federal-register",
          agency: "Commerce Department · Industry and Security",
          title: "Implementation of Certain Controls on Critical Quantum and Semiconductor Technologies",
          publishedAt: ago(100),
          bisExportControl: { matched: true } as never,
        }),
        rec({
          id: "federal-register:2026-29600",
          sourceId: "federal-register",
          agency: "Treasury Department · Foreign Assets Control",
          title: "Notice of OFAC Sanctions Action",
          publishedAt: ago(30),
        }),
        rec({ id: "old", publishedAt: ago(24 * 30), title: "Too old" }),
        rec({ id: "tier2", tier: 2, importanceTier: 2, title: "Tier two" }),
      ],
      NOW,
      "https://site.test",
      6,
    );
    expect(state).toBe("ok");
    const badges = rows.map((r) => r.badge);
    expect(badges).toEqual(expect.arrayContaining(["BIS", "OFAC", "DoD", "UN", "IAEA"]));
    expect(rows).toHaveLength(6);
    expect(rows.some((r) => r.id === "old" || r.id === "tier2")).toBe(false);
    const unsc = rows.find((r) => r.id === "unsc:SC16550")!;
    expect(unsc.a4Url).toBe("https://site.test/?enter=1&record=unsc%3ASC16550");
    expect(unsc.date).toBe("2026-12-18");
  });

  it("최근 7일 안에 없으면 empty, 원응답을 못 받으면 unavailable", () => {
    expect(pickDispatches([rec({ publishedAt: ago(24 * 30) })], NOW, "https://site.test").state).toBe("empty");
    expect(pickDispatches(null as unknown as OfficialRecord[], NOW, "https://site.test").state).toBe("unavailable");
  });
});

describe("트레이더 브리핑 렌더", () => {
  const raw = (): TraderIntelRaw => ({
    ...EMPTY_TRADER_RAW,
    polymarket: {
      ok: true,
      markets: [
        market({ id: "m1", change24h: 0.044, probability: 0.068, volume24h: 265_000 }),
        market({ id: "m2", question: "Will Russia announce a new forced mobilization?", change24h: 0.041, probability: 0.2, volume24h: 201_000 }),
      ],
    },
    kalshi: {
      ok: true,
      matches: [
        { polymarketId: "m1", spreadPp: 12.5, kalshiProbability: 0.18, url: "https://kalshi.com/markets/x" },
      ],
    },
    evidence: {
      m1: { evidence: evidenceWithPress(), whales: null },
      m2: { evidence: evidenceWithPress({ samples: [], items: [], total: 0 }), whales: whalesPayload(50_000) },
    },
    portwatch: { transits: { "choke-hormuz": { recentAvg: 3.7, baselineAvg: 2.6, changePct: 41.05, latestDate: "2026-12-13" } } },
    euGas: { ok: true, eu: { ok: true, fillPct: 56.16, fillChangePctPt: -0.33, netWithdrawalGwhD: 4319.2, gasDay: "2026-12-17" } },
    officialRecords: {
      ok: true,
      records: [
        {
          id: "unsc:SC16550",
          docNumber: "SC16550",
          agency: "UN Security Council",
          source: "UN Security Council",
          sourceId: "unsc",
          publishedAt: ago(7),
          tier: 1,
          importanceTier: 1,
          title: "Security Council renews MONUSCO mandate",
          summary: "",
          excerpt: "",
          sourceUrl: "https://press.un.org/en/2026/sc16550.doc.htm",
          countries: [],
          matchedKeywords: [],
        },
      ],
    },
  });

  it("세 칸과 CTA를 한 통에 담는다 — 확률 %p·이유·출처·A4 링크·터미널 버튼", () => {
    const intel = buildTraderIntel(raw(), { lang: "ko", now: NOW, publicBase: "https://site.test" });
    const out = renderTraderBrief(intel, "https://site.test")!;
    expect(out).not.toBeNull();
    const html = out.html;
    expect(html).toContain("TRADER INTELLIGENCE BRIEF");
    expect(html).toContain("오늘의 트레이더 브리핑");
    // 01
    expect(html).toContain("예측시장 24시간 급변 상위 3");
    expect(html).toContain("Russia x Ukraine ceasefire by December 31, 2026?");
    expect(html).toContain("+4.4%p");
    expect(html).toContain("6.8%");
    expect(html).toContain("이유");
    expect(html).toContain("The Guardian");
    expect(html).toContain("Kalshi");
    expect(html).toContain("+12.5%p");
    // 02
    expect(html).toContain("호르무즈 통항");
    expect(html).toContain("+41.0%");
    expect(html).toContain("EU 가스 저장고");
    expect(html).toContain("Gas Infrastructure Europe");
    // 03
    expect(html).toContain("UN Security Council");
    expect(html).toContain("https://site.test/?enter=1&amp;record=unsc%3ASC16550");
    expect(html).toContain("CrossCheckGlobe에서 A4로 열기");
    // CTA
    expect(html).toContain("실시간 호가창·고래 알림 터미널 열기");
    expect(html).toContain('href="https://site.test/?enter=1"');
    // 텍스트판에도 같은 순서
    expect(out.text.indexOf("01 · POLYMARKET / KALSHI")).toBeLessThan(out.text.indexOf("02 · PHYSICAL & MACRO"));
    expect(out.text).toContain("이유: The Guardian");
    expect(out.text).toContain("실시간 호가창·고래 알림 터미널 열기");
  });

  it("영어 판은 영어 라벨과 함께 만든다", () => {
    const intel = buildTraderIntel(raw(), { lang: "en", now: NOW, publicBase: "https://site.test" });
    const out = renderTraderBrief(intel, "https://site.test")!;
    expect(out.html).toContain("Today&#39;s Trader Brief".replace("&#39;", "'"));
    expect(out.html).toContain("24-hour top movers");
    expect(out.html).toContain("Open the live terminal");
    expect(out.html).toContain("Open on A4 in CrossCheckGlobe");
  });

  it("세 칸을 모두 못 받으면 null — 빈 껍데기를 얹지 않는다", () => {
    const intel = buildTraderIntel(EMPTY_TRADER_RAW, { lang: "ko", now: NOW, publicBase: "https://site.test" });
    expect(intel.moversState).toBe("unavailable");
    expect(intel.anomaliesState).toBe("unavailable");
    expect(intel.dispatchesState).toBe("unavailable");
    expect(renderTraderBrief(intel, "https://site.test")).toBeNull();
  });

  it("못 받은 칸은 「받지 못해 비웠습니다」로 적고, 받았는데 빈 칸은 다르게 적는다", () => {
    const intel = buildTraderIntel(
      {
        ...EMPTY_TRADER_RAW,
        polymarket: { ok: true, markets: [market({ change24h: 0.001, volume24h: 100 })] }, // 거래대금 기준 미달
        officialRecords: { ok: true, records: [] },
      },
      { lang: "ko", now: NOW, publicBase: "https://site.test" },
    );
    expect(intel.moversState).toBe("empty");
    expect(intel.dispatchesState).toBe("empty");
    const out = renderTraderBrief(intel, "https://site.test")!;
    expect(out.html).toContain("급변 마켓이 없습니다");
    expect(out.html).toContain("새 1등급 공식 원문이 없습니다");
    expect(out.html).toContain("물리·거시 자료를 받지 못해 이 칸을 비웠습니다");
    expect(out.html).not.toContain("$5.85T");
  });
});
