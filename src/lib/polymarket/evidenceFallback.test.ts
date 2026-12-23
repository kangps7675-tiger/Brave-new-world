import { describe, expect, it } from "vitest";
import {
  buildConclusion,
  buildOfficialAxis,
  buildPressAxis,
  countMarketEvidence,
  parseEvidenceQuery,
  changeParam,
  probabilityParam,
} from "@/lib/polymarket/evidence";
import { resolveMarketKeywords } from "@/lib/polymarket/keywords";
import type { EvidenceContext, EvidenceDocItem, EvidenceNewsItem } from "@/lib/polymarket/types";

/**
 * «Will the Iranian regime fall by June 30, 2027?» 같은 마켓의 근거 매칭.
 *
 * 질문의 행위어가 «정권 붕괴» 하나뿐이라 정확히 그 말이 든 기사·문서만 세면 0건이 된다.
 * 그때 같은 무대·주체 자료까지 한 단계 넓혀 세되, 넓혔다는 사실을 match로 남기고
 * 목록의 근거 건수는 넓히지 않는지 확인한다. 확률이 없을 때 0%로 쓰지 않는지도 본다.
 */

const NOW = Date.parse("2026-12-14T03:00:00Z");
const kw = resolveMarketKeywords(["Will the Iranian regime fall by June 30, 2027?"]);

const market = {
  id: "5194534",
  question: "Will the Iranian regime fall by June 30, 2027?",
  keywordIds: kw.ids,
  subjectIds: kw.subjectIds,
  entityIds: kw.questionSubjectIds,
  actionIds: kw.actionIds,
  topic: kw.topic,
  theater: kw.theater,
  endDate: "2027-07-01T03:59:00Z",
  probability: 0.11,
  change24h: null,
};

function news(hoursAgo: number, title: string, theater: EvidenceNewsItem["theater"] = "middle-east"): EvidenceNewsItem {
  return {
    title,
    titleKo: null,
    summary: "",
    source: "연합뉴스",
    url: `https://example.com/${encodeURIComponent(title)}`,
    at: new Date(NOW - hoursAgo * 3_600_000).toISOString(),
    theater,
  };
}

function doc(title: string, publishedAt = "2026-12-12"): EvidenceDocItem {
  return { title, titleKo: null, summary: "", summaryKo: "", url: `https://example.com/${encodeURIComponent(title)}`, publishedAt, issuerId: "us" };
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
  newsAsOf: new Date(NOW - 3_600_000).toISOString(),
  docsAsOf: null,
};

const ctx: EvidenceContext = {
  ...emptyCtx,
  news: [
    news(2, "이란 핵시설 공격 이후 대피령"),
    news(4, "이란 축구 대표팀이 결승에 올랐습니다"),
    news(5, "이스라엘, 가자 공습 이어져"),
    news(6, "이란 핵시설 공격 이후 대만 해협 긴장 고조", "china-taiwan"),
  ],
  docs: [doc("이란 핵 프로그램 관련 의회 성명"), doc("이란 인권 보고서")],
};

describe("넓혀 세기 (fallback)", () => {
  it("질문의 행위어가 좁아 0건이면 같은 무대·주체 보도까지 센다", () => {
    const press = buildPressAxis(market, ctx, NOW);
    expect(press.match).toBe("fallback");
    expect(press.total).toBe(1);
    expect(press.status).toBe("thin");
    expect(press.samples[0]?.title).toContain("핵시설");
  });

  it("주체가 없는 기사·무대가 다른 기사·사안어가 없는 기사는 넓혀도 세지 않는다", () => {
    const press = buildPressAxis(market, ctx, NOW);
    const titles = press.samples.map((sample) => sample.title).join(" ");
    expect(titles).not.toContain("축구");
    expect(titles).not.toContain("가자");
    expect(titles).not.toContain("대만");
  });

  it("공식문서도 같은 기준으로 한 단계만 넓힌다", () => {
    const official = buildOfficialAxis(market, ctx, NOW);
    expect(official.match).toBe("fallback");
    expect(official.docCount).toBe(1);
    expect(official.status).toBe("thin");
    expect(official.docs[0]?.title).toContain("핵");
  });

  it("목록의 근거 건수는 넓히지 않는다", () => {
    expect(countMarketEvidence(market, ctx, NOW)).toEqual({ news: 0, official: 0 });
  });

  it("정확히 맞는 보도가 있으면 넓히지 않는다", () => {
    const ceasefire = resolveMarketKeywords(["Will Israel and Iran reach a ceasefire by December 31?"]);
    const strictMarket = {
      ...market,
      question: "Will Israel and Iran reach a ceasefire by December 31?",
      keywordIds: ceasefire.ids,
      subjectIds: ceasefire.subjectIds,
      entityIds: ceasefire.questionSubjectIds,
      actionIds: ceasefire.actionIds,
      topic: ceasefire.topic,
    };
    const press = buildPressAxis(strictMarket, {
      ...emptyCtx,
      news: [news(2, "이스라엘·이란 휴전 협상 재개")],
    }, NOW);
    expect(press.match).toBe("strict");
    expect(press.total).toBe(1);
  });

  it("넓혀 셌다는 사실을 메모와 결론에 적는다", () => {
    const official = buildOfficialAxis(market, ctx, NOW);
    const press = buildPressAxis(market, ctx, NOW);
    const text = buildConclusion({
      lang: "ko",
      market,
      official,
      physical: { status: "none", theater: "middle-east", windowDays: 7, days: 0, mentions: null, mentionsLast3d: null, mentionsPrevDays: null, changePct: null, fireCount: null, telegramCount: null, firmsFires: null, trend: "none" },
      press,
    });
    expect(text).toContain("같은 무대·주체를 다룬 보도");
    expect(text).toContain("같은 주체를 다룬 공식 문서");
  });
});

describe("확률이 없을 때 결론", () => {
  const official = buildOfficialAxis(market, ctx, NOW);
  const press = buildPressAxis(market, ctx, NOW);
  const physical = {
    status: "none" as const,
    theater: "middle-east" as const,
    windowDays: 7,
    days: 0,
    mentions: null,
    mentionsLast3d: null,
    mentionsPrevDays: null,
    changePct: null,
    fireCount: null,
    telegramCount: null,
    firmsFires: null,
    trend: "none" as const,
  };

  it("p가 없으면 0%가 아니라 「읽지 못했습니다」로 쓴다", () => {
    const text = buildConclusion({ lang: "ko", market: { ...market, probability: null }, official, physical, press });
    expect(text).toContain("확률을 읽지 못했습니다");
    expect(text).not.toContain("0%");
  });

  it("영문에서도 0%로 쓰지 않는다", () => {
    const text = buildConclusion({ lang: "en", market: { ...market, probability: null }, official, physical, press });
    expect(text).toContain("could not be read");
    expect(text).not.toContain("0%");
  });
});

describe("근거 쿼리 파싱", () => {
  it("p가 빠진 것과 0을 구분한다", () => {
    expect(probabilityParam(null)).toBeNull();
    expect(probabilityParam("")).toBeNull();
    expect(probabilityParam("abc")).toBeNull();
    expect(probabilityParam("0")).toBe(0);
    expect(probabilityParam("0.36")).toBe(0.36);
    expect(probabilityParam("1.4")).toBe(1);
    expect(changeParam(null)).toBeNull();
    expect(changeParam("-0.12")).toBe(-0.12);
    expect(changeParam("0")).toBe(0);
  });

  it("쿼리 전체를 한 번에 읽는다", () => {
    const q = parseEvidenceQuery(
      new URLSearchParams({ id: "5194534", q: "Will the Iranian regime fall by June 30, 2027?", lang: "en", endDate: "2027-07-01T03:59:00Z" }),
    );
    expect(q.id).toBe("5194534");
    expect(q.lang).toBe("en");
    expect(q.probability).toBeNull();
    expect(q.change24h).toBeNull();
    expect(q.endDate).toBe("2027-07-01T03:59:00.000Z");

    const empty = parseEvidenceQuery(new URLSearchParams({ id: "1", p: "0.42", c: "-0.1" }));
    expect(empty.lang).toBe("ko");
    expect(empty.endDate).toBeNull();
    expect(empty.probability).toBe(0.42);
    expect(empty.change24h).toBe(-0.1);
  });
});
