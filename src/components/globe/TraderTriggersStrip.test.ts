import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TraderTriggerBadge, TraderTriggersStrip, cleanTriggerHeadline } from "./TraderTriggersStrip";
import type { NewsStreamItem } from "@/lib/news/types";

/**
 * 「트레이더 선행 트리거」 스트립 화면 가드.
 *  - 관측 0건이면 정직한 빈 문구를 보여 준다.
 *  - 관측된 트리거는 갈래·단계·참고 심볼·투자 권유 아님 문구·원문 열기 버튼을 단다.
 *  - 화면 글에 생 URL 문자열이 찍히지 않는다.
 *  - 영어 화면에 한국어 라벨이 새지 않는다.
 */

const NOW = Date.parse("2026-12-20T12:00:00Z");

function item(over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "n1",
    title: "Maersk suspends all Red Sea transits after attacks on vessels",
    link: "https://www.reuters.com/world/middle-east/maersk-red-sea-2026-12-20/",
    source: "Reuters",
    publisher: "Reuters",
    pubDate: "2026-12-20T10:00:00Z",
    theater: "global",
    trustTier: 1,
    ...over,
  };
}

function render(items: NewsStreamItem[], lang: "ko" | "en" = "ko", onOpenSignal?: (i: NewsStreamItem) => void) {
  return renderToStaticMarkup(
    createElement(TraderTriggersStrip, { items, lang, now: NOW, onOpenSignal }),
  );
}

function visibleText(html: string): string {
  return html.replace(/<[^>]+>/g, " ");
}

describe("TraderTriggersStrip", () => {
  it("관측 0건이면 「현재 관측된 추가 트레이더 선행 트리거 없음」을 적고 행을 그리지 않는다", () => {
    const html = render([]);
    expect(html).toContain("data-trader-triggers-strip");
    expect(html).toContain("data-trader-trigger-empty");
    expect(html).toContain("현재 관측된 추가 트레이더 선행 트리거 없음");
    expect(html).not.toContain("data-trader-trigger-row");
  });

  it("관측된 트리거는 갈래·단계·참고 심볼·투자 권유 아님 문구·원문 열기를 그린다", () => {
    const html = render([item()]);
    expect(html).toContain('data-trader-trigger-kind="shipping_reroute_halt"');
    expect(html).toContain('data-trader-trigger-state="active_trigger"');
    expect(html).toContain("선사 우회·운항 중단");
    expect(html).toContain("발효·단행");
    expect(html).toContain("BDRY · ZIM · CL=F · BZ=F");
    expect(html).toContain("연관 참고 지표 · 투자 권유 아님");
    expect(html).toContain("data-trader-trigger-original");
    expect(html).toContain("원문 열기 ↗");
    expect(html).toContain('href="https://www.reuters.com/world/middle-east/maersk-red-sea-2026-12-20/"');
  });

  it("화면 글에 생 URL 문자열이 찍히지 않는다", () => {
    const html = render([
      item({
        title: "Maersk suspends Red Sea transits https://www.reuters.com/x?utm=1 — read more",
      }),
    ]);
    const text = visibleText(html);
    expect(text).not.toMatch(/https?:\/\//);
    expect(text).not.toMatch(/reuters\.com/);
  });

  it("영어 화면에는 한국어 라벨이 남지 않는다", () => {
    const html = render([item()], "en");
    const text = visibleText(html);
    expect(text).toContain("Trader leading triggers");
    expect(text).toContain("Carrier reroute or suspension");
    expect(text).toContain("In effect");
    expect(text).toContain("Related reference indicators · Not investment advice");
    expect(text).toContain("Open original ↗");
    expect(text).not.toMatch(/[가-힣]/);
  });

  it("영어 빈 상태 문구", () => {
    const html = render([], "en");
    expect(html).toContain("No additional trader leading triggers observed right now");
  });

  it("제목을 누르면 사건 파일을 여는 버튼이 되고, 없으면 글자로 둔다", () => {
    const withClick = render([item()], "ko", () => {});
    expect(withClick).toContain("<button");
    expect(withClick).toContain("data-trader-trigger-title");
    const noClick = render([item()], "ko");
    expect(noClick).toContain("data-trader-trigger-title");
    expect(noClick).not.toContain("<button");
  });

  it("배지 컴포넌트는 갈래와 단계만 붙인다", () => {
    const ko = renderToStaticMarkup(
      createElement(TraderTriggerBadge, {
        hit: { kind: "financial_sanction_shock", state: "deescalation" },
        en: false,
      }),
    );
    expect(ko).toContain("금융제재·결제망 차단");
    expect(ko).toContain("완화·재개");
    expect(ko).toContain('data-trader-trigger-badge-state="deescalation"');
    const en = renderToStaticMarkup(
      createElement(TraderTriggerBadge, {
        hit: { kind: "evacuation_no_fly", state: "pre_escalation" },
        en: true,
      }),
    );
    expect(en).toContain("Embassy evacuation or no-fly");
    expect(en).toContain("Advisory or partial");
    expect(visibleText(en)).not.toMatch(/[가-힣]/);
  });

  it("cleanTriggerHeadline은 주소·도메인 문자열을 걷어 낸다", () => {
    expect(cleanTriggerHeadline("Maersk suspends transits https://t.co/abc via reuters.com")).toBe(
      "Maersk suspends transits via",
    );
  });
});
