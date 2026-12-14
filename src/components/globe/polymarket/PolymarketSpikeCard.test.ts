import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PolymarketSpikeCard } from "@/components/globe/polymarket/PolymarketSpikeCard";
import type { PolymarketSpikeAlert } from "@/components/globe/polymarket/usePolymarketSpikeAlerts";
import { checkingTriggerLine, unknownTriggerLine, type SpikeTriggerLine } from "@/lib/polymarket/spikeTrigger";
import type { PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 급변 카드가 화면에 무엇을 쓰는지 — 방향·폭·현재 확률·열기·닫기, 그리고 «왜 움직였나» 한 줄.
 * 서버 렌더 결과로 확인한다(포털·타이머는 칩 쪽 일이라 여기서 보지 않는다).
 */

const market: PolymarketMarket = {
  id: "hormuz",
  eventId: "hormuz-event",
  eventSlug: "hormuz",
  eventTitle: "호르무즈",
  question: "호르무즈 해협 봉쇄",
  tags: "geopolitics",
  topic: "maritime",
  probability: 0.42,
  change24h: 0.04,
  volume24h: 1000,
  liquidity: 1000,
  endDate: null,
  daysToClose: null,
  tokenId: "token-hormuz",
  noTokenId: null,
  conditionId: null,
  url: "https://polymarket.com/event/hormuz",
  focus: null,
  theater: null,
  keywordIds: [],
  subjects: { ko: [], en: [] },
  evidence: null,
  resolution: null,
};

function alertWith(direction: "spike" | "drop", delta: number): PolymarketSpikeAlert {
  return {
    key: `hormuz:${direction}`,
    market,
    move: {
      direction,
      from: 0.42 - delta,
      to: 0.42,
      delta,
      windowMs: 5 * 60_000,
      at: 1_800_000_000_000,
    },
    shownAt: 1_800_000_000_000,
  };
}

function render(lang: "ko" | "en", alert: PolymarketSpikeAlert, trigger: SpikeTriggerLine = checkingTriggerLine(lang)) {
  return renderToStaticMarkup(
    createElement(PolymarketSpikeCard, {
      lang,
      alert,
      autoOpen: false,
      onToggleAutoOpen: () => undefined,
      onOpen: () => undefined,
      onClose: () => undefined,
      onHold: () => undefined,
      onRelease: () => undefined,
      trigger,
    }),
  );
}

describe("PolymarketSpikeCard", () => {
  it("급등은 ▲와 +폭, 현재 확률, 그래프 열기를 보여 준다", () => {
    const html = render("ko", alertWith("spike", 0.042));
    expect(html).toContain("▲");
    expect(html).toContain("+4.2%p");
    expect(html).toContain("42%");
    expect(html).toContain("호르무즈 해협 봉쇄");
    expect(html).toContain("그래프 열기");
    expect(html).toContain("5분");
    expect(html).toContain("알림 닫기");
  });

  it("급락은 ▼와 -폭을 쓴다", () => {
    const html = render("ko", alertWith("drop", -0.038));
    expect(html).toContain("▼");
    expect(html).toContain("-3.8%p");
    expect(html).toContain("급락");
  });

  it("영어 화면에서는 영어로 쓴다", () => {
    const html = render("en", alertWith("spike", 0.042));
    expect(html).toContain("Spike");
    expect(html).toContain("Open chart");
    expect(html).toContain("Auto-open chart");
    expect(html).not.toContain("그래프 열기");
  });

  it("카드가 뜨는 동안에는 «원인 확인 중»을 남긴다", () => {
    const html = render("ko", alertWith("spike", 0.042));
    expect(html).toContain("원인 확인 중");
    expect(html).toContain('data-polymarket-spike-trigger="checking"');
  });

  it("보도가 잡히면 출처와 시각을 한 줄로 적는다", () => {
    const html = render("ko", alertWith("spike", 0.042), { kind: "news", text: "속보 뜸 · Reuters 12분 전" });
    expect(html).toContain("속보 뜸 · Reuters 12분 전");
    expect(html).toContain('data-polymarket-spike-trigger="news"');
  });

  it("큰손 체결과 미확인 문구도 그대로 쓴다", () => {
    const whale = render("ko", alertWith("drop", -0.038), { kind: "whale", text: "큰손 $5만 매수 · 뉴스 아직 없음" });
    expect(whale).toContain("큰손 $5만 매수 · 뉴스 아직 없음");
    expect(whale).toContain('data-polymarket-spike-trigger="whale"');

    const unknown = render("en", alertWith("spike", 0.042), unknownTriggerLine("en"));
    expect(unknown).toContain("No clear trigger yet");
    expect(unknown).toContain('data-polymarket-spike-trigger="unknown"');
  });
});
