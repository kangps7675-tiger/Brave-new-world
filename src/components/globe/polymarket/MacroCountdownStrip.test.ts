import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  MacroCountdownChart,
  timelinePositionPercent,
} from "@/components/globe/polymarket/MacroCountdownChart";
import { MacroCountdownStrip } from "@/components/globe/polymarket/MacroCountdownStrip";
import { upcomingAnnouncements } from "@/lib/announcementCalendar";
import type { MacroCountdownRow, MacroMarketEvent } from "@/lib/polymarket/macroMarkets";

/**
 * 매크로 일정 카운트다운 그래프(그림).
 *
 * - 일정 세 줄이 공통 눈금(오늘 → 가장 먼 일정) 위에 서고, 점 자리가 D-day 에 따라 움직인다.
 * - 예측 시장이 붙은 줄에만 확률 막대와 % 값이 선다. 안 붙은 줄에는 막대가 없다.
 * - 실시간 호가가 있으면 그 값으로 덮고, 없으면 Polymarket 마지막 값을 그대로 쓴다.
 */

const NOW = new Date("2026-12-16T04:00:00Z");
const upcoming = upcomingAnnouncements(NOW, 3); // ECB D-1, BOJ D-2, 미 PCE D-7

const ecbMarket: MacroMarketEvent = {
  id: "ecb-dec",
  slug: "ecb-dec",
  title: "ECB Interest Rates: December 2026",
  url: "https://polymarket.com/event/ecb-dec",
  endDate: "2026-12-17T11:59:00Z",
  volume24h: 78371,
  outcomes: [
    {
      label: "25 bps increase",
      probability: 0.775,
      tokenId: "tok-ecb-25-up",
      question: "Will the ECB announce a 25 bps increase at the December 2026 meeting?",
    },
  ],
};

function rowsWith(ecbLive: number | null = null): MacroCountdownRow[] {
  return [
    {
      event: upcoming[0]!,
      match: { event: ecbMarket, outcome: ecbMarket.outcomes[0]! },
      liveProbability: ecbLive,
    },
    { event: upcoming[1]!, match: null, liveProbability: null },
    { event: upcoming[2]!, match: null, liveProbability: null },
  ];
}

function chart(lang: "ko" | "en", rows: MacroCountdownRow[]): string {
  return renderToStaticMarkup(createElement(MacroCountdownChart, { lang, rows }));
}

describe("MacroCountdownChart · 타임라인", () => {
  it("세 일정이 D-1·D-2·D-7과 날짜·이름으로 서고, 오늘→D-7 축이 보인다", () => {
    const html = chart("ko", rowsWith());
    expect(html).toContain("data-macro-countdown");
    for (const id of ["ecb-2026-12", "boj-2026-12", "pce-2026-12"]) {
      expect(html).toContain(`data-macro-row="${id}"`);
    }
    expect(html).toContain(">D-1<");
    expect(html).toContain(">D-2<");
    expect(html).toContain(">D-7<");
    expect(html).toContain("ECB 금리");
    expect(html).toContain("BOJ 금리");
    expect(html).toContain("미 PCE");
    expect(html).toContain("12.17");
    expect(html).toContain("오늘 → D-7");
  });

  it("점 자리는 D-day / 가장 먼 일정 비율 — D-1·D-2는 14.3·28.6, D-7은 100이다", () => {
    const html = chart("ko", rowsWith());
    expect(html).toContain('data-macro-marker="14.3"');
    expect(html).toContain('data-macro-marker="28.6"');
    expect(html).toContain('data-macro-marker="100"');
  });

  it("timelinePositionPercent — 오늘은 0, 가장 먼 날은 100, 비율은 소수 한 자리로 반올림한다", () => {
    expect(timelinePositionPercent(0, 7)).toBe(0);
    expect(timelinePositionPercent(1, 7)).toBe(14.3);
    expect(timelinePositionPercent(2, 7)).toBe(28.6);
    expect(timelinePositionPercent(7, 7)).toBe(100);
    expect(timelinePositionPercent(9, 7)).toBe(100);
    expect(timelinePositionPercent(3, 0)).toBe(100);
  });

  it("일정이 없으면 아무것도 그리지 않는다", () => {
    expect(chart("ko", [])).toBe("");
  });

  it("줄마다 리포트를 여는 단추(data-macro-open)가 선다", () => {
    const html = chart("ko", rowsWith());
    for (const id of ["ecb-2026-12", "boj-2026-12", "pce-2026-12"]) {
      expect(html).toContain(`data-macro-open="${id}"`);
    }
    expect(html.match(/data-macro-open=/g)?.length).toBe(3);
    expect(html).toContain("매크로 리포트 열기");
  });
});

describe("MacroCountdownChart · 확률 막대", () => {
  it("시장이 붙은 줄에만 0~100% 막대와 정확한 % 값이 선다", () => {
    const html = chart("ko", rowsWith());
    expect(html.match(/data-macro-odds=/g)?.length).toBe(1);
    expect(html).toContain('data-macro-odds="ecb-dec"');
    expect(html).toContain("25bp 인상");
    expect(html).toContain(">77.5%<");
    expect(html).toContain('data-macro-prob-bar="77.5"');
    // 시장이 없는 두 줄에는 막대가 없다 — 0% 막대로 메우지 않는다
    expect(html.match(/data-macro-prob-bar=/g)?.length).toBe(1);
    expect(html.match(/data-macro-prob-track/g)?.length).toBe(1);
  });

  it("실시간 호가가 오면 정적 확률 대신 그 값을 쓰고 live 표시를 단다", () => {
    const html = chart("ko", rowsWith(0.8123));
    expect(html).toContain(">81.2%<");
    expect(html).toContain('data-macro-prob-bar="81.2"');
    expect(html).toContain("data-macro-live");
    expect(html).not.toContain("77.5%");
  });

  it("확률은 0~1 밖으로 나가도 0~100% 안에 가둔다", () => {
    const over: MacroCountdownRow[] = [
      {
        event: upcoming[0]!,
        match: { event: ecbMarket, outcome: { ...ecbMarket.outcomes[0]!, probability: 1.4 } },
        liveProbability: null,
      },
      {
        event: upcoming[1]!,
        match: { event: ecbMarket, outcome: { ...ecbMarket.outcomes[0]!, probability: -0.2 } },
        liveProbability: null,
      },
    ];
    const html = chart("ko", over);
    expect(html).toContain('data-macro-prob-bar="100"');
    expect(html).toContain('data-macro-prob-bar="0"');
    expect(html).toContain(">100%<");
    expect(html).toContain(">0%<");
  });

  it("영어 화면에는 한글이 섞이지 않고 결과 이름도 원문 그대로다", () => {
    const html = chart("en", rowsWith());
    expect(html).not.toMatch(/[가-힣]/);
    expect(html).toContain("ECB rate");
    expect(html).toContain("US PCE");
    expect(html).toContain("25 bps increase");
    expect(html).toContain("today → D-7");
  });
});

describe("MacroCountdownStrip · 자료가 없을 때와 있을 때", () => {
  it("시장 목록 없이(서버 첫 그림) 일정 타임라인만 서고 막대는 없다", () => {
    const html = renderToStaticMarkup(
      createElement(MacroCountdownStrip, { lang: "ko", now: NOW, macroMarkets: null }),
    );
    expect(html).toContain("data-macro-countdown");
    expect(html).toContain("ECB 금리");
    expect(html).toContain("data-macro-marker");
    expect(html).not.toContain("data-macro-odds");
    expect(html).not.toContain("data-macro-prob-bar");
  });

  it("매크로 시장 목록을 넘기면 붙는 줄에만 확률 막대가 그려진다", () => {
    const html = renderToStaticMarkup(
      createElement(MacroCountdownStrip, { lang: "ko", now: NOW, macroMarkets: [ecbMarket] }),
    );
    expect(html).toContain('data-macro-odds="ecb-dec"');
    expect(html).toContain("25bp 인상");
    expect(html).toContain("77.5%");
    expect(html.match(/data-macro-odds=/g)?.length).toBe(1);
  });

  it("캘린더가 끝난 날에는 아무것도 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(MacroCountdownStrip, {
        lang: "ko",
        now: new Date("2027-12-23T00:00:00Z"),
        macroMarkets: [ecbMarket],
      }),
    );
    expect(html).toBe("");
  });
});
