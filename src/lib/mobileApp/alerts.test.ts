import { describe, expect, it } from "vitest";
import {
  alertDay,
  alertStamp,
  candidateAlertTickers,
  collectSecFilingAlerts,
  macroAlertTitle,
  mergeCompanyNews,
  selectMarketMovingGeopolitics,
} from "@/lib/mobileApp/alerts";
import { sparklineGeometry } from "@/lib/mobileApp/sparkline";
import type { StackItem } from "@/lib/incidentStack/build";
import type { StockTickerItem } from "@/lib/stockTickers";
import type { SecFinancialsResponse } from "@/lib/secFinancials";
import type { CompanyNewsItem } from "@/lib/companyNews";

const NOW = Date.UTC(2026, 11, 21, 1, 0);

function ticker(symbol: string, changePercent: number | null): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price: 100,
    changePercent,
    sparkline: [],
  } as StockTickerItem;
}

describe("알림 탭 후보 티커", () => {
  it("워치리스트 티커를 먼저, 모자라면 오늘 많이 움직인 티커로 채운다", () => {
    const pins = [
      { kind: "polymarket" as const, id: "pm-1", addedAt: 1 },
      { kind: "ticker" as const, id: "lmt", addedAt: 1 },
    ];
    const tickers = [ticker("NVDA", 1.2), ticker("CL=F", -5.2), ticker("LMT", 0.4), ticker("GC=F", 2.4)];
    expect(candidateAlertTickers(pins, tickers, 3)).toEqual(["LMT", "CL=F", "GC=F"]);
  });

  it("핀이 없으면 급변 3개, 상한을 지킨다", () => {
    const tickers = [ticker("NVDA", 1.2), ticker("CL=F", -5.2), ticker("GC=F", 2.4), ticker("TSM", 2.1)];
    expect(candidateAlertTickers([], tickers, 2)).toEqual(["CL=F", "GC=F"]);
  });
});

describe("기업 뉴스 합치기", () => {
  const item = (id: string, link: string, publishedAt: string | null): CompanyNewsItem => ({
    id,
    title: `Title ${id}`,
    source: "Reuters",
    tier: 1,
    publishedAt,
    link,
  });

  it("링크 중복을 빼고 최신순으로 자른다", () => {
    const merged = mergeCompanyNews(
      [
        { ticker: "lmt", companyName: "Lockheed", items: [item("a", "https://x/1", "2026-12-20T01:00:00Z"), item("b", "https://x/2", "2026-12-21T01:00:00Z")] },
        { ticker: "nvda", items: [item("c", "https://x/1", "2026-12-21T02:00:00Z"), item("d", "https://x/3", "2026-12-19T01:00:00Z")] },
      ],
      2,
    );
    expect(merged.map((m) => m.id)).toEqual(["b", "a"]);
    expect(merged[0]!.ticker).toBe("LMT");
  });
});

describe("SEC EDGAR 1차 원문 정리", () => {
  const payload = (over: Partial<SecFinancialsResponse>): SecFinancialsResponse =>
    ({
      ok: true,
      supported: true,
      ticker: "LMT",
      cik: null,
      companyName: "Lockheed Martin",
      currency: "USD",
      standard: "us-gaap",
      summary: null,
      quarters: [],
      annuals: [],
      filings: [],
      primaryFiling: null,
      policyDocs: [],
      policyDocsStatus: "ok",
      concepts: {},
      fetchedAt: "2026-12-21T00:00:00Z",
      ...over,
    }) as SecFinancialsResponse;

  it("8-K 중대 사건 → Form 4 내부자 → 연방관보 정책 순, 정기 보고서는 뺀다", () => {
    const rows = collectSecFilingAlerts(
      [
        {
          ticker: "LMT",
          payload: payload({
            filings: [
              { id: "f1", category: "periodic", form: "10-Q", filingDate: "2026-12-18", reportDate: "", items: [], documentUrl: "https://sec/10q", indexUrl: "" },
              { id: "f2", category: "insider", form: "4", filingDate: "2026-12-20", reportDate: "", items: [], documentUrl: "https://sec/4", indexUrl: "" },
              { id: "f3", category: "material", form: "8-K", filingDate: "2026-12-19", reportDate: "", items: ["2.02"], documentUrl: "https://sec/8k", indexUrl: "" },
            ],
            policyDocs: [{ id: "p1", title: "BIS rule", publishedDate: "2026-12-17", agency: "BIS", type: "Rule", url: "https://fr/1", summary: "", bisExportControl: true }],
          }),
        },
        { ticker: "BAD", payload: { ...payload({}), ok: false } },
      ],
      8,
    );
    expect(rows.map((r) => r.category)).toEqual(["material", "insider", "policy"]);
    expect(rows[0]!.form).toBe("8-K");
    expect(rows[0]!.items).toEqual(["2.02"]);
    expect(rows[2]!.items).toEqual(["BIS"]);
  });
});

function geoItem(over: Partial<StackItem>): StackItem {
  return {
    id: "g1",
    source: "rss",
    at: NOW,
    title: "Iran closes Strait of Hormuz after tanker seizure",
    place: "Hormuz",
    lat: 26.6,
    lng: 56.3,
    sea: "hormuz",
    url: "https://www.reuters.com/world/middle-east/hormuz",
    sourceLabel: "Reuters",
    trustTier: 1,
    outletVetted: true,
    feedTopic: "defense",
    ...over,
  };
}

describe("시장에 꽂히는 지정학 급보 선별", () => {
  it("해협 봉쇄·제재·NATO·ICBM처럼 실행된 것만 통과한다", () => {
    const rows = selectMarketMovingGeopolitics(
      [
        geoItem({ id: "hormuz", at: NOW }),
        geoItem({
          id: "nato",
          at: NOW - 1_000,
          title: "NATO convenes Article 5 talks after strike on member",
          url: "https://www.reuters.com/world/europe/nato",
        }),
        geoItem({
          id: "icbm",
          at: NOW - 2_000,
          title: "North Korea test-fires ICBM toward East Sea",
          url: "https://www.reuters.com/world/asia-pacific/icbm",
        }),
      ],
      5,
    );
    expect(rows.map((r) => r.id)).toEqual(["hormuz", "nato", "icbm"]);
    expect(rows[0]!.kinds).toContain("shipping_halt");
    expect(rows[0]!.kindLabelKo).toContain("해협");
  });

  it("단순 국지 교전·루머·전망은 뺀다", () => {
    const rows = selectMarketMovingGeopolitics(
      [
        geoItem({ id: "skirmish", title: "Two soldiers killed in border clash", url: "https://www.reuters.com/world/border" }),
        geoItem({ id: "rumor", title: "Reportedly Iran may close Strait of Hormuz", url: "https://www.reuters.com/world/rumor" }),
        geoItem({ id: "local", title: "Local drone sighting near village", url: "https://www.reuters.com/world/local" }),
      ],
      5,
    );
    expect(rows).toEqual([]);
  });

  it("최신순으로 자르고 상한을 지킨다", () => {
    const rows = selectMarketMovingGeopolitics(
      [
        geoItem({ id: "old", at: NOW - 3_600_000 }),
        geoItem({ id: "new", at: NOW, url: "https://www.reuters.com/world/middle-east/hormuz-2" }),
        geoItem({ id: "mid", at: NOW - 1_800_000, url: "https://www.reuters.com/world/middle-east/hormuz-3" }),
      ],
      2,
    );
    expect(rows.map((r) => r.id)).toEqual(["new", "mid"]);
  });
});

describe("시각·제목 도우미", () => {
  it("한국어 화면은 번역 제목이 있으면 그것을 쓴다", () => {
    expect(macroAlertTitle({ title: "Oil jumps", titleKo: "유가 급등" }, false)).toBe("유가 급등");
    expect(macroAlertTitle({ title: "Oil jumps", titleKo: "유가 급등" }, true)).toBe("Oil jumps");
    expect(macroAlertTitle({ title: "Oil jumps" }, false)).toBe("Oil jumps");
  });

  it("UTC 표기", () => {
    expect(alertStamp("2026-12-21T01:30:00Z")).toBe("12.21 01:30Z");
    expect(alertDay("2026-12-21T01:30:00Z")).toBe("12.21");
    expect(alertStamp(null)).toBe("");
  });
});

describe("경량 스파크라인 기하", () => {
  it("값이 2개 미만이면 null — 가짜 그래프를 그리지 않는다", () => {
    expect(sparklineGeometry([])).toBeNull();
    expect(sparklineGeometry([1])).toBeNull();
    expect(sparklineGeometry([1, null, undefined, Number.NaN])).toBeNull();
  });

  it("상승·하락·보합 방향과 점 수", () => {
    const up = sparklineGeometry([1, 2, 3, 4])!;
    expect(up.direction).toBe("up");
    expect(up.count).toBe(4);
    expect(up.last).toBe(4);
    const down = sparklineGeometry([4, 3, 2])!;
    expect(down.direction).toBe("down");
    const flat = sparklineGeometry([2, 2, 2])!;
    expect(flat.direction).toBe("flat");
    // 값이 모두 같아도 NaN 없이 가운데 y선
    expect(flat.points).not.toContain("NaN");
    expect(flat.area).not.toContain("NaN");
  });

  it("null 섞인 값은 걸러내고 최근 maxPoints만 쓴다", () => {
    const geo = sparklineGeometry([10, 11, 12, 13, 14], { maxPoints: 3 })!;
    expect(geo.count).toBe(3);
    expect(geo.first).toBe(12);
    expect(geo.last).toBe(14);
  });
});
