import { describe, expect, it } from "vitest";
import type { StockTickerItem } from "@/lib/stockTickers";
import {
  FUTURES_MOVE_PCT,
  PHYSICAL_MARITIME_WINDOW_HOURS,
  VOL_EASE_PCT,
  VOL_FUTURES_AXES,
  VOL_SURGE_PCT,
  buildPhysicalSignalPresence,
  buildVolFuturesContrast,
  contrastVerdictLabel,
  emptyPhysicalSignalPresence,
  evaluateVolFuturesAxis,
  summarizeVolFuturesContrast,
  usMarketSession,
  volFuturesContrastHeadline,
  volFuturesStateLabel,
  volFuturesThresholdNote,
  type PhysicalSignalPayloads,
} from "./marketVolFuturesContrast";

/** 2026-12-20 18:49 KST = 일요일 04:49 ET (주말 휴장) */
const NOW = Date.parse("2026-12-20T09:49:00Z");

function ticker(
  symbol: string,
  changePercent: number | null,
  over: Partial<StockTickerItem> = {},
): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price: 100,
    changePercent,
    changeBasis: "prev-day",
    asOf: "2026-12-18",
    sparkline: [],
    ...over,
  };
}

function axis(id: "oil" | "gold" | "index") {
  return VOL_FUTURES_AXES.find((entry) => entry.id === id)!;
}

const CLEAR_PAYLOADS: PhysicalSignalPayloads = {
  firms: { fires: [] },
  ukmto: { incidents: [] },
  navarea: { features: [], dataAsOf: null },
  powerGrid: { ok: true, markets: [{ alerts: [] }] },
  bgp: { ok: true, alertCount: 0 },
};

const NULL_PAYLOADS: PhysicalSignalPayloads = {
  firms: null,
  ukmto: null,
  navarea: null,
  powerGrid: null,
  bgp: null,
};

describe("변동성 ↔ 선물 축 정의", () => {
  it("원유는 ^OVX 대 CL=F·BZ=F, 금은 ^GVZ 대 GC=F, 지수는 ^VIX 대 ES=F·NQ=F다", () => {
    expect(axis("oil").volSymbol).toBe("^OVX");
    expect([...axis("oil").futuresSymbols]).toEqual(["CL=F", "BZ=F"]);
    expect(axis("gold").volSymbol).toBe("^GVZ");
    expect([...axis("gold").futuresSymbols]).toEqual(["GC=F"]);
    expect(axis("index").volSymbol).toBe("^VIX");
    expect([...axis("index").futuresSymbols]).toEqual(["ES=F", "NQ=F"]);
    expect(VOL_FUTURES_AXES).toHaveLength(3);
  });

  it("임계치는 변동성 +5% / 선물 ±1%다", () => {
    expect(VOL_SURGE_PCT).toBe(5);
    expect(VOL_EASE_PCT).toBe(-5);
    expect(FUTURES_MOVE_PCT).toBe(1);
    expect(PHYSICAL_MARITIME_WINDOW_HOURS).toBe(48);
  });
});

describe("축 판정 — 임계치를 넘었는지만 적는다", () => {
  it("변동성만 +5% 이상 오르고 선물이 ±1% 미만이면 「옵션 변동성 선행 · 선물 보합」이다", () => {
    const ev = evaluateVolFuturesAxis(axis("oil"), [
      ticker("^OVX", 6.4),
      ticker("CL=F", 0.3),
      ticker("BZ=F", -0.1),
    ]);
    expect(ev.state).toBe("vol-leads");
    expect(ev.vol.changePercent).toBe(6.4);
    expect(ev.futuresAvgChangePercent).toBe(0.1);
    expect(ev.futuresMaxAbsChangePercent).toBe(0.3);
    expect(ev.divergencePp).toBe(6.3);
    expect(ev.unknownReason).toBeNull();
    expect(volFuturesStateLabel(ev.state, "ko")).toBe("옵션 변동성 선행 · 선물 보합");
    expect(volFuturesStateLabel(ev.state, "en")).toBe("Options volatility leads · futures flat");
  });

  it("둘 다 임계치 이상이면 「변동성·선물 동반 반응」이다 — 지수는 ES·NQ 중 큰 절댓값으로 본다", () => {
    const ev = evaluateVolFuturesAxis(axis("index"), [
      ticker("^VIX", 7.2),
      ticker("ES=F", 0.4),
      ticker("NQ=F", -1.3),
    ]);
    expect(ev.state).toBe("both-move");
    expect(ev.futuresMaxAbsChangePercent).toBe(1.3);
    expect(ev.futuresAvgChangePercent).toBe(-0.5); // (0.4 + -1.3) / 2 = -0.45 → -0.5
    expect(ev.divergencePp).toBe(7.7);
    expect(volFuturesStateLabel(ev.state, "ko")).toBe("변동성·선물 동반 반응");
  });

  it("경계값 — 변동성 +5.00%와 선물 +0.99%는 선행, 선물 +1.00%부터는 동반 반응", () => {
    const lead = evaluateVolFuturesAxis(axis("gold"), [ticker("^GVZ", 5), ticker("GC=F", 0.99)]);
    expect(lead.state).toBe("vol-leads");
    const both = evaluateVolFuturesAxis(axis("gold"), [ticker("^GVZ", 5), ticker("GC=F", 1)]);
    expect(both.state).toBe("both-move");
    const futuresOnly = evaluateVolFuturesAxis(axis("gold"), [
      ticker("^GVZ", 4.99),
      ticker("GC=F", -1),
    ]);
    expect(futuresOnly.state).toBe("futures-move");
  });

  it("선물만 움직이면 「선물 반응 · 변동성 급등 없음」, 둘 다 작으면 「둘 다 보합」이다", () => {
    const futuresOnly = evaluateVolFuturesAxis(axis("oil"), [
      ticker("^OVX", 1.2),
      ticker("CL=F", 2.4),
      ticker("BZ=F", 2.1),
    ]);
    expect(futuresOnly.state).toBe("futures-move");
    expect(futuresOnly.divergencePp).toBe(-1.1); // 1.2 - 2.25 = -1.05 → -1.1
    const calm = evaluateVolFuturesAxis(axis("oil"), [
      ticker("^OVX", -2.1),
      ticker("CL=F", 0.4),
      ticker("BZ=F", -0.3),
    ]);
    expect(calm.state).toBe("both-calm");
    expect(volFuturesStateLabel(calm.state, "ko")).toBe("둘 다 보합");
  });

  it("변동성이 -5% 이하로 내려가고 선물이 잠잠하면 「옵션 변동성 하락 · 선물 보합」이다", () => {
    const eased = evaluateVolFuturesAxis(axis("index"), [
      ticker("^VIX", -6.5),
      ticker("ES=F", 0.2),
      ticker("NQ=F", 0.1),
    ]);
    expect(eased.state).toBe("vol-eases");
    expect(volFuturesStateLabel(eased.state, "ko")).toBe("옵션 변동성 하락 · 선물 보합");
  });

  it("시세가 없거나 묵은 값(stale)이면 0으로 꾸미지 않고 미확인 사유를 남긴다", () => {
    const noVol = evaluateVolFuturesAxis(axis("oil"), [ticker("CL=F", 0.2)]);
    expect(noVol.state).toBe("unknown");
    expect(noVol.unknownReason).toBe("vol-missing");
    expect(noVol.divergencePp).toBeNull();

    const staleVol = evaluateVolFuturesAxis(axis("oil"), [
      ticker("^OVX", null, { stale: true, asOf: "2026-12-08" }),
      ticker("CL=F", 0.2),
    ]);
    expect(staleVol.state).toBe("unknown");
    expect(staleVol.unknownReason).toBe("vol-stale");

    const noFutures = evaluateVolFuturesAxis(axis("gold"), [ticker("^GVZ", 6)]);
    expect(noFutures.state).toBe("unknown");
    expect(noFutures.unknownReason).toBe("futures-missing");

    const staleFutures = evaluateVolFuturesAxis(axis("gold"), [
      ticker("^GVZ", 6),
      ticker("GC=F", null, { stale: true }),
    ]);
    expect(staleFutures.state).toBe("unknown");
    expect(staleFutures.unknownReason).toBe("futures-stale");
  });

  it("기준일(asOf)은 읽은 값들의 가장 늦은 날짜다", () => {
    const ev = evaluateVolFuturesAxis(axis("oil"), [
      ticker("^OVX", 6.4, { asOf: "2026-12-17" }),
      ticker("CL=F", 0.3, { asOf: "2026-12-18" }),
      ticker("BZ=F", -0.1, { asOf: null }),
    ]);
    expect(ev.asOf).toBe("2026-12-18");
  });
});

describe("미국 정규장 상태 — 주말 휴장과 시간외를 가른다", () => {
  it("주말은 closed-weekend, 평일 09:30–16:00 ET는 open, 그 밖은 closed-off-hours", () => {
    expect(usMarketSession(NOW)).toBe("closed-weekend"); // 일요일 04:49 ET
    expect(usMarketSession(Date.parse("2026-12-19T14:00:00Z"))).toBe("closed-weekend"); // 토요일
    expect(usMarketSession(Date.parse("2026-12-18T15:30:00Z"))).toBe("open"); // 금요일 10:30 EST
    expect(usMarketSession(Date.parse("2026-12-18T14:30:00Z"))).toBe("open"); // 09:30 EST 정각
    expect(usMarketSession(Date.parse("2026-12-18T14:29:00Z"))).toBe("closed-off-hours"); // 09:29 EST
    expect(usMarketSession(Date.parse("2026-12-18T21:00:00Z"))).toBe("closed-off-hours"); // 16:00 EST
    expect(usMarketSession(Date.parse("2026-12-18T22:00:00Z"))).toBe("closed-off-hours"); // 17:00 EST
  });

  it("숫자가 아니면 unknown이다", () => {
    expect(usMarketSession(Number.NaN)).toBe("unknown");
  });
});

describe("물리 신호 동반 여부 — 관측·관측 없음·미확인을 가른다", () => {
  it("응답을 하나도 못 받으면 세 묶음 모두 미확인이다 — 0건으로 적지 않는다", () => {
    const presence = buildPhysicalSignalPresence(NULL_PAYLOADS, NOW);
    expect(presence.groups.map((g) => g.state)).toEqual(["unavailable", "unavailable", "unavailable"]);
    expect(presence.observedGroups).toBe(0);
    expect(presence.clearGroups).toBe(0);
    expect(presence.unavailableGroups).toBe(3);
    expect(presence.observedItems).toBe(0);
    expect(presence.totalGroups).toBe(3);
  });

  it("응답은 받았는데 항목이 없으면 관측 없음(clear)이다", () => {
    const presence = buildPhysicalSignalPresence(CLEAR_PAYLOADS, NOW);
    expect(presence.groups.map((g) => g.state)).toEqual(["clear", "clear", "clear"]);
    expect(presence.clearGroups).toBe(3);
    expect(presence.unavailableGroups).toBe(0);
  });

  it("위성 열점 — fires 배열을 세고, waiting·stub·error는 미확인이다", () => {
    const observed = buildPhysicalSignalPresence(
      { ...CLEAR_PAYLOADS, firms: { fires: [{}, {}, {}] } },
      NOW,
    );
    const fires = observed.groups.find((g) => g.id === "fires")!;
    expect(fires.state).toBe("observed");
    expect(fires.count).toBe(3);
    for (const firms of [
      { fires: [], waiting: true },
      { fires: [], stub: true },
      { fires: [], error: "boom" },
    ]) {
      const presence = buildPhysicalSignalPresence({ ...CLEAR_PAYLOADS, firms }, NOW);
      expect(presence.groups.find((g) => g.id === "fires")!.state).toBe("unavailable");
    }
  });

  it("해상 경보 — UKMTO는 최근 48시간 사건만, NAVAREA는 발효 중 경고 수다", () => {
    const presence = buildPhysicalSignalPresence(
      {
        ...CLEAR_PAYLOADS,
        ukmto: {
          incidents: [
            { utcDateOfIncident: "2026-12-19" }, // 약 34시간 전 → 포함
            { utcDateOfIncident: "2026-12-18T12:00:00Z" }, // 45.8시간 전 → 포함
            { utcDateOfIncident: "2026-12-17T00:00:00Z" }, // 81.8시간 전 → 제외
            { utcDateOfIncident: null, utcDateCreated: "2026-12-20T00:00:00Z" }, // 생성 시각 폴백 → 포함
            { utcDateOfIncident: null },
          ],
        },
        navarea: { features: [{}, {}], dataAsOf: "2026-12-19" },
      },
      NOW,
    );
    const maritime = presence.groups.find((g) => g.id === "maritime")!;
    expect(maritime.state).toBe("observed");
    expect(maritime.count).toBe(5); // UKMTO 3 + NAVAREA 2
    expect(maritime.sources.find((s) => s.id === "ukmto")!.count).toBe(3);
    expect(maritime.sources.find((s) => s.id === "navarea")!.count).toBe(2);
  });

  it("NAVAREA 응답에 dataAsOf 키가 없으면 실패 폴백이라 미확인으로 둔다", () => {
    const presence = buildPhysicalSignalPresence(
      { ...CLEAR_PAYLOADS, navarea: { features: [] } },
      NOW,
    );
    const maritime = presence.groups.find((g) => g.id === "maritime")!;
    expect(maritime.sources.find((s) => s.id === "navarea")!.state).toBe("unavailable");
    // UKMTO만 응답했으므로 묶음은 관측 없음 + 일부 미확인
    expect(maritime.state).toBe("clear");
    expect(maritime.unavailableSources).toBe(1);
  });

  it("한 묶음의 센서가 하나 죽어도 나머지로 세고, 일부 미확인 수를 남긴다", () => {
    const presence = buildPhysicalSignalPresence(
      {
        ...CLEAR_PAYLOADS,
        ukmto: null,
        navarea: { features: [{}, {}], dataAsOf: "2026-12-19" },
      },
      NOW,
    );
    const maritime = presence.groups.find((g) => g.id === "maritime")!;
    expect(maritime.state).toBe("observed");
    expect(maritime.count).toBe(2);
    expect(maritime.unavailableSources).toBe(1);
  });

  it("전력·BGP 이상 — 경보 배열과 alertCount를 센다", () => {
    const presence = buildPhysicalSignalPresence(
      {
        ...CLEAR_PAYLOADS,
        powerGrid: { ok: true, markets: [{ alerts: ["spike"] }, { alerts: [] }, { alerts: ["jump", "negative"] }] },
        bgp: { ok: true, alertCount: 2 },
      },
      NOW,
    );
    const powerBgp = presence.groups.find((g) => g.id === "powerBgp")!;
    expect(powerBgp.state).toBe("observed");
    expect(powerBgp.count).toBe(5);
    expect(powerBgp.sources.find((s) => s.id === "powerGrid")!.count).toBe(3);
    expect(powerBgp.sources.find((s) => s.id === "bgp")!.count).toBe(2);

    // alertCount가 없으면 countries의 alerts를 센다
    const fromCountries = buildPhysicalSignalPresence(
      { ...CLEAR_PAYLOADS, bgp: { ok: true, countries: [{ alerts: ["prefix-drop"] }, { alerts: [] }] } },
      NOW,
    );
    expect(fromCountries.groups.find((g) => g.id === "powerBgp")!.count).toBe(1);

    // ok:false는 미확인
    const failed = buildPhysicalSignalPresence(
      { ...CLEAR_PAYLOADS, powerGrid: { ok: false, markets: [] }, bgp: { ok: false } },
      NOW,
    );
    expect(failed.groups.find((g) => g.id === "powerBgp")!.state).toBe("unavailable");
  });
});

describe("대조 요약과 한 줄 문장", () => {
  function buildModel(
    tickers: StockTickerItem[],
    payloads: PhysicalSignalPayloads = CLEAR_PAYLOADS,
    now: number = NOW,
  ) {
    const physical = buildPhysicalSignalPresence(payloads, now);
    return buildVolFuturesContrast(tickers, { now, physical });
  }

  const LEAD_TICKERS = [
    ticker("^OVX", 6.4),
    ticker("CL=F", 0.3),
    ticker("BZ=F", -0.1),
    ticker("^GVZ", 1.2),
    ticker("GC=F", 0.2),
    ticker("^VIX", -1.4),
    ticker("ES=F", 0.4),
    ticker("NQ=F", 0.5),
  ];

  it("변동성 선행 + 물리 신호 관측이면 「시장 반응 + 물리 신호 관측」이다", () => {
    const model = buildModel(LEAD_TICKERS, { ...CLEAR_PAYLOADS, firms: { fires: [{}, {}] } });
    const summary = summarizeVolFuturesContrast(model);
    expect(summary.leadingAxes).toEqual(["oil"]);
    expect(summary.marketReacted).toBe(true);
    expect(summary.verdict).toBe("co-observed");
    expect(contrastVerdictLabel(summary.verdict, "ko")).toBe("시장 반응 + 물리 신호 관측");
    const ko = volFuturesContrastHeadline(model, "ko");
    expect(ko).toContain("옵션 변동성 선행 · 선물 보합(원유)");
    expect(ko).toContain("물리 신호 1/3항목 관측(2건)");
    const en = volFuturesContrastHeadline(model, "en");
    expect(en).toContain("Options volatility leads · futures flat (Crude oil)");
    expect(en).toContain("physical signals observed in 1/3 groups (2)");
    expect(en).not.toMatch(/[가-힣]/);
  });

  it("변동성 선행인데 물리 신호가 모두 관측 없음이면 「시장만 반응」이다", () => {
    const model = buildModel(LEAD_TICKERS, CLEAR_PAYLOADS);
    const summary = summarizeVolFuturesContrast(model);
    expect(summary.verdict).toBe("market-only");
    expect(contrastVerdictLabel(summary.verdict, "en")).toBe("Market only · no physical signal observed");
    expect(volFuturesContrastHeadline(model, "ko")).toContain("물리 신호 관측 없음");
    expect(volFuturesContrastHeadline(model, "en")).toContain("no physical signal observed");
  });

  it("물리 피드를 하나도 못 받으면 대조 자체를 미확인으로 둔다", () => {
    const model = buildModel(LEAD_TICKERS, NULL_PAYLOADS);
    const summary = summarizeVolFuturesContrast(model);
    expect(summary.verdict).toBe("unconfirmed");
    expect(volFuturesContrastHeadline(model, "ko")).toContain("물리 신호 미확인");
    expect(volFuturesContrastHeadline(model, "en")).toContain("physical signals unconfirmed");
  });

  it("시장이 잠잠하고 물리 신호가 있으면 「물리 신호만 관측」, 둘 다 없으면 「모두 잠잠」이다", () => {
    const calmTickers = [
      ticker("^OVX", 1.1),
      ticker("CL=F", 0.2),
      ticker("BZ=F", -0.1),
      ticker("^GVZ", 0.5),
      ticker("GC=F", 0.1),
      ticker("^VIX", -1.4),
      ticker("ES=F", 0.4),
      ticker("NQ=F", 0.5),
    ];
    const physicalOnly = buildModel(calmTickers, { ...CLEAR_PAYLOADS, firms: { fires: [{}] } });
    expect(summarizeVolFuturesContrast(physicalOnly).verdict).toBe("physical-only");
    const quiet = buildModel(calmTickers, CLEAR_PAYLOADS);
    expect(summarizeVolFuturesContrast(quiet).verdict).toBe("quiet");
    expect(volFuturesContrastHeadline(quiet, "ko")).toContain("둘 다 보합");
    expect(volFuturesContrastHeadline(quiet, "en")).toContain("Both flat");
  });

  it("시세가 없으면 축은 모두 미확인이고 기준일은 null이다", () => {
    const model = buildVolFuturesContrast([], { now: NOW, physical: emptyPhysicalSignalPresence() });
    expect(model.axes.every((ev) => ev.state === "unknown")).toBe(true);
    expect(model.asOf).toBeNull();
    expect(model.session).toBe("closed-weekend");
    expect(volFuturesContrastHeadline(model, "ko")).toContain("판정 자료 부족");
    expect(volFuturesContrastHeadline(model, "en")).toContain("Not enough data to classify");
  });

  it("한 줄 문장은 추천·방향 예측 단어를 쓰지 않는다", () => {
    const model = buildModel(LEAD_TICKERS, { ...CLEAR_PAYLOADS, firms: { fires: [{}, {}] } });
    for (const lang of ["ko", "en"] as const) {
      const line = volFuturesContrastHeadline(model, lang);
      expect(line).not.toMatch(/매수|매도|추천|전망|사라|팔라|오를|내릴|buy|sell|recommend|forecast|bullish|bearish/i);
    }
    // 기준 문장은 추천이 아님을 밝힌다
    expect(volFuturesThresholdNote("ko")).toContain("예측이 아닙니다");
    expect(volFuturesThresholdNote("en")).toContain("not predictions");
  });
});
