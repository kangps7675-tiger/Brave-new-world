import { describe, expect, it } from "vitest";
import {
  PRE_EVENT_BREAKING_NEWS_MAX,
  buildLivePreEventTimeline,
  marketFearReadingTitle,
  marketFearStateLabel,
  preEventInputsFromConvergenceAlerts,
  preEventInputsFromMarketFear,
  preEventInputsFromNewsFeed,
  preEventInputsFromStateMediaSync,
  preEventInputsFromTravelAdvisories,
  stateMediaToneDocumentsFromFeed,
} from "@/lib/preEventTimelineFeed";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import type { ConvergenceSpotlightTarget } from "@/lib/convergenceSpotlight";
import type { MarketFearAxisResult } from "@/lib/marketFearAxis";
import type { StateMediaToneSyncResult } from "@/lib/stateMediaToneSync";
import type { NewsStreamItem } from "@/lib/news/types";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-26T12:00:00Z");

function news(over: Partial<NewsStreamItem> & { id: string; atHoursAgo: number }): NewsStreamItem {
  const { atHoursAgo, ...rest } = over;
  return {
    title: "Headline",
    link: `https://example.com/${over.id}`,
    source: "Reuters",
    pubDate: new Date(NOW - atHoursAgo * HOUR).toISOString(),
    theater: "global",
    trustTier: 2,
    ...rest,
  };
}

function advisory(over: Partial<TravelAdvisoryItem> = {}): TravelAdvisoryItem {
  return {
    id: "us-state:lebanon",
    source: "us-state",
    agencyKo: "미 국무부",
    agencyEn: "US State Department",
    country: "Lebanon",
    title: "Lebanon — Level 4: Do Not Travel",
    summary: "",
    url: "https://travel.state.gov/lebanon",
    publishedAt: new Date(NOW - 10 * HOUR).toISOString(),
    publishedAtMs: NOW - 10 * HOUR,
    publishedPrecision: "datetime",
    level: 4,
    levelLabelKo: "4단계",
    levelLabelEn: "Level 4",
    severity: "level_4_do_not_travel",
    escalated: true,
    urgent: true,
    matchedTerms: ["Level 4"],
    ...over,
  };
}

function convergenceAlert(over: Partial<ConvergenceSpotlightTarget> = {}): ConvergenceSpotlightTarget {
  return {
    id: "spot-1",
    at: NOW - 5 * HOUR,
    lat: 25,
    lng: 55,
    flashpointId: "hormuz",
    nameKo: "호르무즈",
    nameEn: "Hormuz",
    tier: "critical",
    axisCount: 4,
    axesKo: ["군용기", "선박"],
    axesEn: ["aircraft", "ships"],
    titleKo: "[호르무즈 · 수렴 경보] 4개 독립 축 동시 이상",
    titleEn: "[Hormuz · convergence] 4 independent axes active",
    factKo: "사실",
    factEn: "fact",
    ...over,
  };
}

function fearAxis(over: Partial<MarketFearAxisResult> = {}): MarketFearAxisResult {
  const reading = {
    id: "vix" as const,
    symbol: "^VIX",
    labelKo: "VIX 변동성 지수",
    labelEn: "VIX volatility index",
    price: 31.4,
    changePercent: 16.2,
    asOf: "2026-12-26",
    stale: false,
    available: true,
    triggered: true,
    triggers: ["change_pct" as const],
    changeThresholdPct: 15,
    absoluteThreshold: 25,
  };
  return {
    axis: "market_fear",
    state: "active",
    triggered: [reading],
    triggeredCount: 1,
    availableCount: 5,
    totalCount: 5,
    readings: [reading],
    asOf: "2026-12-26",
    thresholds: {
      vixChangePct: 15,
      vixAbsolute: 25,
      ovxChangePct: 20,
      oilChangePct: 4,
      goldChangePct: 2.5,
    },
    detailKo: "시장 가격 급변 관측",
    detailEn: "Market price spike observed",
    note: { ko: "관측 사실", en: "Observation only" },
    ...over,
  };
}

function syncResult(over: Partial<StateMediaToneSyncResult> = {}): StateMediaToneSyncResult {
  return {
    status: "synchronized_shift",
    direction: "escalation",
    windowHours: 24,
    windowEndMs: NOW - 2 * HOUR,
    windowEndIso: new Date(NOW - 2 * HOUR).toISOString(),
    windowStartMs: NOW - 26 * HOUR,
    minOutlets: 2,
    shiftOutletsCount: 2,
    escalationOutletsCount: 2,
    deescalationOutletsCount: 0,
    synchronizedOutlets: [],
    outlets: [],
    evidenceQuotes: [],
    summary: { ko: "국영 창구 2곳이 같은 방향으로 어조를 급변시켰다.", en: "Two state outlets shifted the same way." },
    note: { ko: "메모", en: "note" },
    ignored: { unknownAgency: 0, invalidDate: 0, outOfWindow: 0 },
    ...over,
  };
}

describe("preEventTimelineFeed — 이미 들고 있는 자료를 타임라인 입력으로 옮긴다", () => {
  it("자료가 하나도 없으면 빈 타임라인(관측 0건)을 돌려준다 — 지어내지 않는다", () => {
    const timeline = buildLivePreEventTimeline({ nowMs: NOW, lang: "ko" });
    expect(timeline).not.toBeNull();
    expect(timeline!.totalEvents).toBe(0);
    expect(timeline!.distinctAxesCount).toBe(0);
    expect(timeline!.entries).toEqual([]);
  });

  it("여행경보는 확인 상태 confirmed 로, 언어별 기관·제목을 쓴다", () => {
    const ko = preEventInputsFromTravelAdvisories([advisory()], "ko");
    expect(ko).toHaveLength(1);
    expect(ko[0]).toMatchObject({
      axis: "travel_advisory",
      id: "travel_advisory:us-state:lebanon",
      confirmation: "confirmed",
      url: "https://travel.state.gov/lebanon",
    });
    expect(ko[0]!.title).toContain("미 국무부");
    const en = preEventInputsFromTravelAdvisories([advisory()], "en");
    expect(en[0]!.title).toContain("US State Department");
    expect(en[0]!.title).not.toMatch(/[가-힣]/);
  });

  it("발행 시각이 없는 여행경보는 버린다", () => {
    const broken = advisory({ publishedAt: null, publishedAtMs: null });
    expect(preEventInputsFromTravelAdvisories([broken], "ko")).toEqual([]);
  });

  it("수렴 경보는 지구본이 기억한 대상 그대로 한 건씩 옮긴다", () => {
    const ko = preEventInputsFromConvergenceAlerts([convergenceAlert()], "ko");
    expect(ko[0]).toMatchObject({ axis: "convergence_flash", at: NOW - 5 * HOUR, confirmation: "reported" });
    expect(ko[0]!.title).toContain("호르무즈");
    const en = preEventInputsFromConvergenceAlerts([convergenceAlert()], "en");
    expect(en[0]!.title).toContain("Hormuz");
  });

  it("속보는 72시간 창 안의 최신 것만, 최대 건수까지, 등급을 확인 상태로 옮긴다", () => {
    const items: NewsStreamItem[] = [
      news({ id: "old", atHoursAgo: 80 }),
      news({ id: "a", atHoursAgo: 2, trustTier: 1 }),
      news({ id: "b", atHoursAgo: 1, trustTier: 2, titleKo: "한국어 제목" }),
      news({ id: "c", atHoursAgo: 3, trustTier: 3 }),
      news({ id: "future", atHoursAgo: -1 }),
    ];
    const out = preEventInputsFromNewsFeed(items, "ko", NOW);
    // 최신 것부터 고른다(타임라인 조립 단계에서 시간 오름차순으로 다시 정렬된다)
    expect(out.map((e) => e.id)).toEqual([
      "breaking_news:b",
      "breaking_news:a",
      "breaking_news:c",
    ]);
    // 확인 상태 — b(reported) · a(confirmed) · c(unconfirmed)
    expect(out[1]!.confirmation).toBe("confirmed");
    expect(out[0]!.confirmation).toBe("reported");
    expect(out[0]!.title).toBe("한국어 제목");
    expect(out[2]!.confirmation).toBe("unconfirmed");

    const limited = preEventInputsFromNewsFeed(items, "en", NOW, { maxItems: 1 });
    expect(limited).toHaveLength(1);
    expect(limited[0]!.id).toBe("breaking_news:b");

    const many = Array.from({ length: PRE_EVENT_BREAKING_NEWS_MAX + 5 }, (_, i) =>
      news({ id: `n${i}`, atHoursAgo: 1 + i * 0.1 }),
    );
    expect(preEventInputsFromNewsFeed(many, "ko", NOW).length).toBe(PRE_EVENT_BREAKING_NEWS_MAX);
  });

  it("시장 공포 축은 active 일 때만, 문턱을 넘은 종목마다 한 건 만든다", () => {
    const ko = preEventInputsFromMarketFear(fearAxis(), "ko", NOW);
    expect(ko).toHaveLength(1);
    expect(ko[0]).toMatchObject({ axis: "market_fear", at: NOW, source: "Yahoo Finance", confirmation: "reported" });
    expect(ko[0]!.title).toContain("^VIX");
    expect(ko[0]!.title).toContain("전일 대비 +16.2%");
    expect(ko[0]!.title).toContain("기준 +15% 이상");
    const en = preEventInputsFromMarketFear(fearAxis(), "en", NOW);
    expect(en[0]!.title).not.toMatch(/[가-힣]/);

    expect(preEventInputsFromMarketFear(fearAxis({ state: "clear", triggered: [] }), "ko", NOW)).toEqual([]);
    expect(preEventInputsFromMarketFear(fearAxis({ state: "unavailable", triggered: [] }), "ko", NOW)).toEqual([]);
    expect(preEventInputsFromMarketFear(null, "ko", NOW)).toEqual([]);
  });

  it("시장 공포 종목 한 줄은 절대 수준 문턱만 넘은 경우도 적는다", () => {
    const title = marketFearReadingTitle(
      {
        id: "vix",
        symbol: "^VIX",
        labelKo: "VIX",
        labelEn: "VIX",
        price: 27,
        changePercent: 2,
        asOf: "2026-12-26",
        stale: false,
        available: true,
        triggered: true,
        triggers: ["absolute_level"],
        changeThresholdPct: 15,
        absoluteThreshold: 25,
      },
      "en",
    );
    expect(title).toContain("level ≥ 25");
    expect(title).not.toMatch(/[가-힣]/);
  });

  it("시장 공포 상태 라벨은 두 언어로 있다", () => {
    expect(marketFearStateLabel("active", "ko")).toBe("기준 초과");
    expect(marketFearStateLabel("unavailable", "en")).toBe("Unavailable");
  });

  it("국영통신사 논조는 synchronized_shift 일 때만 한 건 넣는다", () => {
    const ko = preEventInputsFromStateMediaSync(syncResult(), "ko");
    expect(ko).toHaveLength(1);
    expect(ko[0]).toMatchObject({ axis: "state_media_shift", at: NOW - 2 * HOUR, confirmation: "reported" });
    expect(preEventInputsFromStateMediaSync(syncResult({ status: "single_outlet" }), "ko")).toEqual([]);
    expect(preEventInputsFromStateMediaSync(syncResult({ status: "insufficient_data" }), "ko")).toEqual([]);
    const en = preEventInputsFromStateMediaSync(syncResult(), "en");
    expect(en[0]!.title).toBe("Two state outlets shifted the same way.");
  });

  it("국영 피드 항목을 ToneDocument 로 옮긴다 — 날짜가 깨진 항목은 버린다", () => {
    const docs = stateMediaToneDocumentsFromFeed([
      news({ id: "sm1", atHoursAgo: 1, source: "TASS", publisher: "TASS", title: "Statement one", summary: "text" }),
      { ...news({ id: "bad", atHoursAgo: 1, source: "Xinhua" }), pubDate: "not-a-date" },
      { ...news({ id: "nosrc", atHoursAgo: 1, source: "" }) },
    ]);
    expect(docs).toHaveLength(1);
    expect(docs[0]!.agency).toBe("TASS");
    expect(docs[0]!.text).toContain("Statement one");
    expect(docs[0]!.id).toBe("sm1");
  });

  it("다섯 축을 한 번에 조립하면 같은 창 안 이벤트가 시간 순으로 모인다", () => {
    const timeline = buildLivePreEventTimeline({
      nowMs: NOW,
      lang: "ko",
      travelAdvisories: [advisory()],
      convergenceAlerts: [convergenceAlert()],
      newsItems: [news({ id: "n1", atHoursAgo: 1, titleKo: "속보 하나" })],
      marketFear: fearAxis(),
      stateMediaSync: syncResult(),
    });
    expect(timeline).not.toBeNull();
    expect(timeline!.distinctAxesCount).toBe(5);
    expect(timeline!.totalEvents).toBe(5);
    const axes = new Set(timeline!.entries.map((e) => e.axis));
    expect([...axes].sort()).toEqual([
      "breaking_news",
      "convergence_flash",
      "market_fear",
      "state_media_shift",
      "travel_advisory",
    ]);
    // 시간 오름차순(D-72h → D-0h)
    const times = timeline!.entries.map((e) => e.at);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });
});
