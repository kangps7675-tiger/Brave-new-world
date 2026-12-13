import { describe, expect, it } from "vitest";
import {
  buildConclusion,
  buildEvidencePayload,
  buildOfficialAxis,
  buildPhysicalAxis,
  buildPressAxis,
  countMarketEvidence,
  questionPolarity,
} from "@/lib/polymarket/evidence";
import type { EvidenceContext, EvidenceNewsItem } from "@/lib/polymarket/types";

const NOW = Date.parse("2026-12-13T12:00:00Z");

const market = {
  id: "42",
  question: "Will Israel and Iran reach a ceasefire by December 31?",
  keywordIds: ["israel", "iran", "ceasefire"],
  subjectIds: ["israel", "iran"],
  theater: "middle-east" as const,
  endDate: "2026-12-31T00:00:00Z",
  probability: 0.42,
  change24h: 0.05,
};

function news(atHoursAgo: number, title: string, theater: EvidenceNewsItem["theater"] = "middle-east"): EvidenceNewsItem {
  return {
    title,
    titleKo: null,
    summary: "",
    source: "Reuters",
    url: `https://example.com/${encodeURIComponent(title)}`,
    at: new Date(NOW - atHoursAgo * 3_600_000).toISOString(),
    theater,
  };
}

const emptyCtx: EvidenceContext = {
  news: [],
  docs: [],
  signals: [],
  firmsByTheater: {},
  whalePosts: [],
  newsFailed: false,
  docsFailed: false,
  signalsFailed: false,
  whalePostsFailed: false,
  newsAsOf: null,
  docsAsOf: null,
};

const signals = Array.from({ length: 7 }, (_, i) => {
  const date = new Date(NOW - (6 - i) * 86_400_000).toISOString().slice(0, 10);
  return {
    date,
    theater: "middle-east",
    mentions: i >= 4 ? 30 : 10,
    fireCount: 5,
    telegramCount: 2,
  };
});

const ctx: EvidenceContext = {
  ...emptyCtx,
  news: [
    news(3, "Israel and Iran resume talks on ceasefire"),
    news(5, "Israel and Iran agree ceasefire terms"),
    news(7, "Israel strikes Iran as ceasefire collapses"),
    news(9, "Israel and Iran exchange fire", "china-taiwan"),
  ],
  docs: [
    {
      title: "Joint statement on Israel-Iran ceasefire",
      titleKo: "이스라엘·이란 휴전 공동성명",
      summary: "",
      summaryKo: "",
      url: "https://example.com/doc",
      publishedAt: "2026-12-11",
      issuerId: "us",
    },
  ],
  signals,
  firmsByTheater: { "middle-east": 40 },
};

describe("questionPolarity", () => {
  it("질문이 Yes일 때 어느 쪽인지 가른다", () => {
    expect(questionPolarity("Will the Iranian regime fall before 2027?")).toBe("escalation");
    expect(questionPolarity("Israel x Iran ceasefire continues through December 31?")).toBe("easing");
    expect(questionPolarity("Will Oman join the Abraham Accords before 2028?")).toBe("easing");
    expect(questionPolarity("Will Delcy Rodríguez be the leader of Venezuela end of 2026?")).toBe("unknown");
  });
});

describe("buildOfficialAxis", () => {
  it("최근 14일 문서를 세고 마감까지 남은 날을 적는다", () => {
    const axis = buildOfficialAxis(market, ctx, NOW);
    expect(axis.docCount).toBe(1);
    expect(axis.status).toBe("thin");
    expect(axis.daysToClose).toBe(18);
    expect(axis.docs[0]?.titleKo).toContain("휴전");
  });

  it("문서가 없으면 none", () => {
    const axis = buildOfficialAxis(market, emptyCtx, NOW);
    expect(axis.docCount).toBe(0);
    expect(axis.status).toBe("none");
  });
});

describe("buildPhysicalAxis", () => {
  it("최근 3일과 그 전을 비교해 오르는 흐름을 잡는다", () => {
    const axis = buildPhysicalAxis(market, ctx, NOW);
    expect(axis.status).toBe("ok");
    expect(axis.days).toBe(7);
    expect(axis.mentionsLast3d).toBe(90);
    expect(axis.changePct).toBeGreaterThan(50);
    expect(axis.trend).toBe("rising");
    expect(axis.firmsFires).toBe(40);
  });

  it("무대를 못 정하면 비운다", () => {
    const axis = buildPhysicalAxis({ theater: null }, ctx, NOW);
    expect(axis.status).toBe("none");
    expect(axis.mentions).toBeNull();
  });

  it("지표가 없으면 trend도 none", () => {
    const axis = buildPhysicalAxis(market, emptyCtx, NOW);
    expect(axis.trend).toBe("none");
    expect(axis.status).toBe("none");
  });
});

describe("buildPressAxis", () => {
  it("48시간 안에서 협상·격화를 나눠 센다", () => {
    const axis = buildPressAxis(market, ctx, NOW);
    expect(axis.windowHours).toBe(48);
    expect(axis.total).toBe(3);
    expect(axis.diplomacy).toBe(2);
    expect(axis.escalation).toBe(1);
    expect(axis.lead).toBe("diplomacy");
    expect(axis.samples).toHaveLength(2);
  });

  it("무대가 다른 기사는 세지 않는다", () => {
    const axis = buildPressAxis(market, { ...emptyCtx, news: [news(2, "Israel and Iran ceasefire", "china-taiwan")] }, NOW);
    expect(axis.total).toBe(0);
    expect(axis.lead).toBe("none");
  });
});

describe("buildConclusion", () => {
  it("확률·마감·세 축 값을 두세 문장으로 쓴다", () => {
    const official = buildOfficialAxis(market, ctx, NOW);
    const physical = buildPhysicalAxis(market, ctx, NOW);
    const press = buildPressAxis(market, ctx, NOW);
    const text = buildConclusion({ lang: "ko", market, official, physical, press });
    expect(text).toContain("42%");
    expect(text).toContain("5%p");
    expect(text).toContain("마감까지 18일");
    expect(text).toContain("협상·외교 2건");
    // 확률은 완화 쪽(+), 보도는 협상 쪽, 전선은 격화 쪽 → 한쪽으로 모이지 않았다고 쓴다
    expect(text).toContain("한쪽으로 모이지 않았습니다");
  });

  it("확률과 지표가 어긋나면 어긋난다고 쓴다", () => {
    const official = buildOfficialAxis(market, ctx, NOW);
    const physical = { ...buildPhysicalAxis(market, emptyCtx, NOW), trend: "flat" as const, status: "thin" as const };
    const press = buildPressAxis(market, ctx, NOW);
    const text = buildConclusion({
      lang: "ko",
      market: { ...market, change24h: -0.06 },
      official,
      physical,
      press,
    });
    expect(text).toContain("격화 쪽으로 움직였는데");
    expect(text).toContain("완화 쪽을 가리킵니다");
  });

  it("근거가 없으면 없다고 쓴다", () => {
    const text = buildConclusion({
      lang: "ko",
      market,
      official: buildOfficialAxis(market, emptyCtx, NOW),
      physical: buildPhysicalAxis(market, emptyCtx, NOW),
      press: buildPressAxis(market, emptyCtx, NOW),
    });
    expect(text).toContain("근거를 찾지 못했습니다");
  });

  it("영문 결론도 같은 규칙으로 쓴다", () => {
    const text = buildConclusion({
      lang: "en",
      market,
      official: buildOfficialAxis(market, ctx, NOW),
      physical: buildPhysicalAxis(market, ctx, NOW),
      press: buildPressAxis(market, ctx, NOW),
    });
    expect(text).toContain("42%");
    expect(text).toContain("The close date is 18 days away.");
    expect(text).toContain("diplomacy items");
  });

  it("매매를 권하는 말은 넣지 않는다", () => {
    const text = buildConclusion({
      lang: "ko",
      market,
      official: buildOfficialAxis(market, ctx, NOW),
      physical: buildPhysicalAxis(market, ctx, NOW),
      press: buildPressAxis(market, ctx, NOW),
    });
    for (const banned of ["매수", "매도", "베팅", "추천", "사세요", "파세요"]) {
      expect(text).not.toContain(banned);
    }
  });
});

describe("countMarketEvidence", () => {
  it("7일 뉴스와 14일 문서를 함께 센다", () => {
    expect(countMarketEvidence(market, ctx, NOW)).toEqual({ news: 3, official: 1 });
  });

  it("두 표를 다 못 읽으면 null", () => {
    expect(countMarketEvidence(market, { ...emptyCtx, newsFailed: true, docsFailed: true }, NOW)).toBeNull();
  });
});

describe("buildEvidencePayload", () => {
  it("dataState와 메모를 함께 만든다", () => {
    const payload = buildEvidencePayload({ market, ctx, now: NOW, lang: "ko" });
    expect(payload.ok).toBe(true);
    expect(payload.dataState).toBe("full");
    expect(payload.conclusion).toBeTruthy();
    expect(payload.notes).toEqual([]);
  });

  it("무대를 못 정하면 이유를 남긴다", () => {
    const payload = buildEvidencePayload({
      market: { ...market, theater: null },
      ctx: emptyCtx,
      now: NOW,
      lang: "ko",
    });
    expect(payload.notes.join(" ")).toContain("전선 무대");
  });
});
