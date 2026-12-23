import { describe, expect, it } from "vitest";
import {
  isEvidenceMatch,
  matchMarketSignal,
  resolveMarketKeywords,
} from "@/lib/polymarket/keywords";
import {
  buildPressAxis,
  buildEvidencePayload,
  officialDocsFor,
} from "@/lib/polymarket/evidence";
import { yesPriceOf, yesTokenIdOf, noTokenIdOf } from "@/lib/polymarket/markets";
import type { EvidenceContext, EvidenceNewsItem } from "@/lib/polymarket/types";
import {
  GAMMA_IRAN_AIRSPACE,
  NEWS_IRAN_RELATED,
  OFFICIAL_DOCS_IRAN,
} from "@/lib/polymarket/fixtures/liveSamples";

const NOW = Date.parse("2026-12-13T15:00:00Z");

const tags = "Iran close U.S. x Iran Israel x Iran Iran Ceasefire Geopolitics";
const kw = resolveMarketKeywords([GAMMA_IRAN_AIRSPACE.question, "Iran full airspace closure by...?", tags]);
const signalMarket = { ids: kw.ids, subjectIds: kw.subjectIds, entityIds: kw.questionSubjectIds, topic: kw.topic };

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

/** 이 마켓에 닿지 않는 기사 한 건 — 풀은 읽혔다는 표시로만 둡다 */
function newsItem(title: string): EvidenceNewsItem {
  return {
    title,
    titleKo: null,
    summary: "",
    source: "Reuters",
    url: `https://example.com/${encodeURIComponent(title)}`,
    at: new Date(NOW - 2 * 3_600_000).toISOString(),
    theater: "middle-east",
  };
}

describe("gamma 라이브 응답 파싱", () => {
  it("Yes 가격과 Yes·No 토큰을 응답 그대로 읽는다", () => {
    // outcomePrices ["0.296","0.704"], outcomes ["Yes","No"]
    expect(yesPriceOf(GAMMA_IRAN_AIRSPACE)).toBeCloseTo(0.296, 6);
    expect(yesTokenIdOf(GAMMA_IRAN_AIRSPACE)).toBe(
      "60334728322755728651948753466407142412171531973247759248865420413821215288990",
    );
    expect(noTokenIdOf(GAMMA_IRAN_AIRSPACE)).toBe(
      "60730745928797065185120835367538680192781544605174726191127542798507314723678",
    );
  });

  it("조건 id 규격을 확인한다 — 큰손 체결 조회 키", () => {
    expect(GAMMA_IRAN_AIRSPACE.conditionId).toMatch(/^0x[0-9a-f]{64}$/);
  });
});

describe("이란 공역 마켓의 자료 매칭 — 주체 + 사안 교집합", () => {
  it("마켓 핵심어: 이란·이스라엘·미국 + 휴전·폐쇄·공역, 주제는 해양", () => {
    expect(kw.subjectIds).toEqual(expect.arrayContaining(["iran", "israel", "united-states"]));
    expect(kw.actionIds).toEqual(expect.arrayContaining(["ceasefire", "closure", "airspace"]));
    expect(kw.topic).toBe("maritime");
  });

  it("이란 공습 기사는 붙는다", () => {
    const result = matchMarketSignal(
      "Trump weighs additional strikes as Iran war passes 9-month mark 트럼프, 이란 전쟁 9개월 지나자 추가 공격 고려",
      signalMarket,
    );
    expect(result.entity).toBe("subject");
    expect(result.issue).toBe(true);
    expect(result.ok).toBe(true);
  });

  it("이란의 호르무즈 폐쇄 카드 기사는 붙는다 — 같은 사안(해협·폐쇄)", () => {
    const result = matchMarketSignal(
      "Iran says Strait of Hormuz closure remains on the table 이란, 호르무즈 해협 폐쇄 카드 여전히 유효",
      signalMarket,
    );
    expect(result.ok).toBe(true);
  });

  it("사우디 프로리그 축구 기사는 붙지 않는다 — 주체가 다르다", () => {
    const result = matchMarketSignal(
      "Al Hilal held as Cristiano Ronaldo's Al Nassr handed chance to close gap in Saudi Pro League title race",
      signalMarket,
    );
    expect(result.entity).toBeNull();
    expect(result.ok).toBe(false);
  });

  it("이란 주체만 있고 사안이 없는 기사는 붙지 않는다", () => {
    const result = matchMarketSignal("이란 대통령이 연설했다", signalMarket);
    expect(result.entity).toBe("subject");
    expect(result.issue).toBe(false);
    expect(result.ok).toBe(false);
  });
});

describe("공식문서 매칭 — 실제 라이브 문서 3건", () => {
  it("드론 격추 문서만 붙고, 전쟁범죄 서적·유니세프 성명은 빠진다", () => {
    const docs = officialDocsFor(
      { keywordIds: kw.ids, subjectIds: kw.subjectIds, topic: kw.topic, question: GAMMA_IRAN_AIRSPACE.question },
      [...OFFICIAL_DOCS_IRAN],
      NOW,
    );
    expect(docs.map((d) => d.url)).toEqual([OFFICIAL_DOCS_IRAN[0].url]);
  });

  it("같은 문서이라도 주체만 겹치면 옛 규칙(핵심어 2개)으로는 붙었을 수 있다 — 새 규칙은 안 붙인다", () => {
    const legacy = isEvidenceMatch(OFFICIAL_DOCS_IRAN[1].title, { ids: kw.ids, subjectIds: kw.subjectIds });
    expect(legacy.ok).toBe(true); // 이란 + 이스라엘 = 핵심어 2개
    const strict = matchMarketSignal(OFFICIAL_DOCS_IRAN[1].title, signalMarket);
    expect(strict.ok).toBe(false); // 사안(공역·폐쇄·공습)이 없다
  });
});

describe("보도 흐름 — 48시간 창", () => {
  const news: EvidenceNewsItem[] = NEWS_IRAN_RELATED.map((row) => ({
    title: row.title,
    titleKo: row.titleKo,
    summary: "",
    source: row.source,
    url: `https://example.com/${encodeURIComponent(row.title)}`,
    at: new Date(Date.parse(row.pubDate)).toISOString(),
    theater: "middle-east",
  }));

  it("맞는 기사만 세고 협상·격화로 나눈다", () => {
    const axis = buildPressAxis(
      {
        id: GAMMA_IRAN_AIRSPACE.id,
        question: GAMMA_IRAN_AIRSPACE.question,
        keywordIds: kw.ids,
        subjectIds: kw.subjectIds,
        topic: kw.topic,
        theater: "middle-east",
        endDate: null,
      },
      { ...emptyCtx, news },
      NOW,
    );
    // 축구 기사는 빠진다
    expect(axis.total).toBe(2);
    expect(axis.escalation).toBe(2);
    expect(axis.diplomacy).toBe(0);
    expect(axis.lead).toBe("escalation");
  });
});

describe("evidence payload — 괴리가 함께 실린다", () => {
  it("확률·변동이 그대로 근거 페이로드에 들어간다", () => {
    const payload = buildEvidencePayload({
      market: {
        id: GAMMA_IRAN_AIRSPACE.id,
        question: GAMMA_IRAN_AIRSPACE.question,
        keywordIds: kw.ids,
        subjectIds: kw.subjectIds,
        topic: kw.topic,
        theater: "middle-east",
        endDate: GAMMA_IRAN_AIRSPACE.endDate,
        probability: 0.296,
        change24h: -0.1495,
      },
      // 기사 묶음은 읽혔지만 이 마켓에 맞는 기사는 없다 → 보도 0건은 진짜 0건
      ctx: { ...emptyCtx, news: [newsItem("사우디 프로리그 축구 중계")] },
      now: NOW,
      lang: "ko",
    });
    expect(payload.conclusion).toContain("29.6%");
    expect(payload.conclusion).toContain("14.9%p");
    // 보도·전선·문서가 이 마켓에 닿지 않고 시장만 14.9%p 움직였다 → 괴리(시장만)
    expect(payload.gap.kind).toBe("market-only");
    expect(payload.gap.detected).toBe(true);
  });

  it("뉴스 묶음을 못 읽었으면 «현장 신호 0건»이라고 단정하지 않는다", () => {
    const payload = buildEvidencePayload({
      market: {
        id: GAMMA_IRAN_AIRSPACE.id,
        question: GAMMA_IRAN_AIRSPACE.question,
        keywordIds: kw.ids,
        subjectIds: kw.subjectIds,
        topic: kw.topic,
        theater: "middle-east",
        endDate: GAMMA_IRAN_AIRSPACE.endDate,
        probability: 0.296,
        change24h: -0.1495,
      },
      ctx: emptyCtx,
      now: NOW,
      lang: "ko",
    });
    expect(payload.gap.kind).toBe("unknown");
    expect(payload.gap.detected).toBe(false);
    expect(payload.gap.summary).toContain("근거 표를 다 읽지 못해");
    expect(payload.notes.join(" ")).toContain("뉴스 묶음이 비어 있어");
  });
});
