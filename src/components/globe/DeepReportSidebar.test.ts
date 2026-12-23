import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import type { StackItem } from "@/lib/incidentStack/build";
import type { TraderIntelRaw } from "@/lib/insight/traderBrief";

/** 실시간 로더를 시험 안에서 바꿔 끼운다 — SSR에서는 fetch 효과가 돌지 않는다 */
const live = vi.hoisted(() => ({
  value: { raw: null as TraderIntelRaw | null, now: Date.parse("2026-12-19T07:20:00Z"), state: "loading" as "loading" | "ready" | "failed" },
}));
vi.mock("@/hooks/useLiveBriefIntel", () => ({ useLiveBriefIntel: () => live.value }));

import { DeepReportSidebar } from "@/components/globe/DeepReportSidebar";

const item: StackItem = {
  id: "flash-deep-1",
  source: "liveua",
  at: Date.parse("2026-12-09T10:00:00Z"),
  title: "자포리자 오리히우 점령 주장과 반박",
  place: "우크라이나 자포리자",
  lat: 47.56,
  lng: 35.78,
  sea: null,
  detail: "러시아 측이 오리히우 점령을 주장했고 우크라이나 측이 반박했다.",
};

const newsPool = [
  {
    id: "news-kp",
    title: item.title,
    link: "https://example.org/kp",
    source: "kyivpost",
    publisher: "Kyiv Post",
    pubDate: "2026-12-09T09:00:00Z",
    theater: "russia-ukraine" as const,
    trustTier: 1 as const,
    summary: "러시아 측이 오리히우 점령을 주장했고 우크라이나 측이 반박했다.",
  },
  {
    id: "news-up",
    title: item.title,
    link: "https://example.org/up",
    source: "pravda",
    publisher: "Ukrainska Pravda",
    pubDate: "2026-12-09T09:30:00Z",
    theater: "russia-ukraine" as const,
    trustTier: 1 as const,
    summary: "우크라이나 당국은 오리히우 점령 주장을 부인하고 통제를 유지하고 있다고 밝혔다.",
  },
  {
    id: "news-reuters",
    title: item.title,
    link: "https://example.org/reuters",
    source: "reuters",
    publisher: "Reuters",
    pubDate: "2026-12-09T09:40:00Z",
    theater: "russia-ukraine" as const,
    trustTier: 1 as const,
    summary: "러시아 국방부가 오리히우 점령을 주장했으나 독립된 확인은 나오지 않았다.",
  },
];

const rawLive = (): TraderIntelRaw => ({
  polymarket: {
    markets: [
      {
        id: "m1",
        eventId: "e1",
        eventSlug: "s1",
        eventTitle: "Strait of Hormuz",
        question: "Will Iran close the Strait of Hormuz by January 31?",
        tags: "Geopolitics",
        topic: "conflict",
        probability: 0.34,
        change24h: 0.124,
        volume24h: 1_200_000,
        liquidity: 50_000,
        endDate: "2027-01-31T00:00:00.000Z",
        daysToClose: 43,
        tokenId: "1",
        noTokenId: "2",
        conditionId: "0xm1",
        url: "https://polymarket.com/event/m1",
        focus: null,
        theater: null,
        keywordIds: [],
        subjects: { ko: [], en: [] },
        evidence: null,
        resolution: null,
      },
    ],
  },
  kalshi: { matches: [{ polymarketId: "m1", spreadPp: 7.0, kalshiProbability: 0.27, url: "https://kalshi.com/markets/hormuz" }] },
  evidence: {},
  portwatch: { transits: { "choke-hormuz": { changePct: 41.0, recentAvg: 21.0, baselineAvg: 15.0, latestDate: "2026-12-17" } } },
  euGas: { ok: true, eu: { ok: true, fillPct: 56.16, fillChangePctPt: -0.33, netWithdrawalGwhD: 4319.2, gasDay: "2026-12-17" } },
  powerGrid: { ok: true, markets: [] },
  treasury: { ok: true, auctions: [] },
  dollarLiquidity: { ok: true, net: { ok: true, weeklyDrainBn: 97.5, direction: "drain" }, tga: { ok: true, value: 902.9 }, rrp: { ok: true, value: 0.47 } },
  macroDesk: { ok: true, indicators: [] },
  officialRecords: { ok: true, records: [] },
});

const render = (props: Record<string, unknown> = {}) =>
  renderToString(
    createElement(DeepReportSidebar, {
      en: false,
      items: [item],
      newsPool,
      initialAnchor: { kind: "case", id: item.id },
      onClose: () => {},
      ...props,
    }),
  );

describe("웹 심층 보고서 사이드바 — 실시간 논문 기본 · 아카이브", () => {
  it("기본 지면은 실시간 논문 탭이고, 아카이브 탭이 함께 선다", () => {
    live.value = { raw: null, now: Date.parse("2026-12-19T07:20:00Z"), state: "loading" };
    const html = render({ initialAnchor: null });
    expect(html).toContain("data-deep-report-sidebar");
    expect(html).toContain("PDF 저장 · 인쇄");
    expect(html).toContain("실시간 논문");
    expect(html).toContain("아카이브");
    // 실시간 탭이 눌린 상태로 시작한다
    expect(html).toMatch(/aria-pressed="true"[^>]*>실시간 논문</);
    expect(html).toContain("실시간 시장·실물·거시 스냅샷을 불러오는 중입니다");
    // 장기 사안이 첫 화면을 차지하지 않는다
    expect(html).not.toContain("1. 무슨 일이 있었나");
  });

  it("실시간 자료를 받지 못하면 아카이브를 안내한다", () => {
    live.value = { raw: null, now: Date.parse("2026-12-19T07:20:00Z"), state: "failed" };
    const html = render({ initialAnchor: null });
    expect(html).toContain("지금은 실시간 급변·지표 자료를 받지 못했습니다");
    expect(html).toContain("아카이브 열기");
  });

  it("실시간 자료가 오면 논문형 6단(초록·1~5장·참고문헌)으로 첫 화면을 그린다", () => {
    live.value = { raw: rawLive(), now: Date.parse("2026-12-19T07:20:00Z"), state: "ready" };
    const html = render({ initialAnchor: null });
    expect(html).toContain("Will Iran close the Strait of Hormuz by January 31?");
    expect(html).toContain("실시간 논문형 심층 보고서");
    expect(html).toContain("2026-12-19 16:20 KST");
    expect(html).toContain("Polymarket");
    expect(html).toContain("34.0%");
    expect(html).toContain("+12.4%p");
    expect(html).toContain("초록 (Abstract)");
    expect(html).toContain("1. 문제 제기와 시장 가격 반영");
    expect(html).toContain("2. 실물·거시 실증 근거");
    expect(html).toContain("3. 1차 공식 문서와 연구기관 대조");
    expect(html).toContain("4. 반론 및 대안 가설");
    expect(html).toContain("5. 결론·검증 기준 및 참고문헌");
    expect(html).toContain("참고문헌");
    expect(html).toContain("이 보고서의 한계");
    // 실시간 수치는 번호 근거와 함께 본문에 선다
    expect(html).toContain("deep-src-1");
    expect(html).toContain('aria-label="source 1"');
    expect(html).toContain("https://polymarket.com/event/m1");
    expect(html).toContain("IMF PortWatch");
    expect(html).toContain("+41.0%");
  });

  it("아카이브 탭(속보에서 열면)은 같은 6단 차례로 사건 보고서를 그린다", () => {
    live.value = { raw: null, now: Date.parse("2026-12-19T07:20:00Z"), state: "loading" };
    const html = render();
    expect(html).toMatch(/aria-pressed="true"[^>]*>아카이브</);
    expect(html).toContain("초록 (Abstract)");
    expect(html).toContain("1. 문제 제기와 시장 가격 반영");
    expect(html).toContain("2. 실물·거시 실증 근거");
    expect(html).toContain("3. 1차 공식 문서와 연구기관 대조");
    expect(html).toContain("4. 반론 및 대안 가설");
    expect(html).toContain("5. 결론·검증 기준 및 참고문헌");
    expect(html).toContain("참고문헌");
    expect(html).toContain("이 보고서의 한계");
    expect(html).toContain("자포리자 오리히우 점령 주장과 반박");
    expect(html).not.toContain("1. 무슨 일이 있었나");
  });

  it("아카이브: 각주 번호와 참고문헌 목록이 이어지고 근거 URL을 단다", () => {
    const html = render();
    expect(html).toContain("deep-src-1");
    expect(html).toContain('aria-label="source 1"');
    expect(html).toContain("근거 URL");
    expect(html).toContain("https://example.org/kp");
    expect(html).toContain("Kyiv Post");
  });

  it("아카이브: 근거가 하나도 없으면 참고문헌 칸에 없다고 적는다", () => {
    const html = render({ newsPool: [] });
    expect(html).toContain("이 사안에 붙은 근거가 없습니다");
  });

  it("아카이브: 검증된 본문·인용문이 부족하면 보고서를 만들지 않고 부족하다고 밝힌다", () => {
    live.value = { raw: null, now: Date.parse("2026-12-19T07:20:00Z"), state: "loading" };
    const html = render({ newsPool: [newsPool[0]!] });
    expect(html).toContain("data-deep-insufficient");
    expect(html).toContain("본문이나 인용문을 확인할 수 있는 자료가 모자랍니다");
    expect(html).toContain("검증된 본문·인용문이 있는 자료가 부족해 요약을 생성하지 않았습니다");
    expect(html).not.toContain("초록 (Abstract)");
    expect(html).not.toContain("1. 문제 제기와 시장 가격 반영");
    // 확인된 원문만 참고문헌에 남는다
    expect(html).toContain("Kyiv Post");
    expect(html).toContain("https://example.org/kp");
  });

  it("아카이브: 좌표가 있으면 위성 전/후 사진을 실물·거시 장에 싣고, 없으면 열지 않는다", () => {
    expect(render()).toContain("위성 관측 · 전 / 후");
    const withoutCoords = render({
      items: [{ ...item, lat: Number.NaN, lng: Number.NaN }],
    });
    expect(withoutCoords).not.toContain("위성 관측 · 전 / 후");
  });

  it("영어 화면은 한국어 머리 문구를 남기지 않는다", () => {
    const html = render({ en: true });
    expect(html).toContain("Print / PDF");
    expect(html).toContain("Contents");
    expect(html).toContain("Archive");
    expect(html).toContain("Live paper");
    expect(html).toContain("Abstract");
    expect(html).toContain("Thesis and market pricing");
    expect(html).toContain("Counter-thesis and falsification");
    expect(html).toContain("References");
    expect(html).toContain("Limits of this report");
    expect(html).not.toContain("PDF 저장 · 인쇄");
  });
});
