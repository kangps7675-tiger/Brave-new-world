import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PolymarketSpikeCard, shouldShowSpikeCardStack } from "@/components/globe/polymarket/PolymarketSpikeCard";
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
    cause: null,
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

  it("기준값에 어느 시점 값인지 창 길이를 붙인다 — «이전»만 적지 않는다", () => {
    // 2026-12-22 점검: 「3.7% 이전 96.2%」만으로는 언제와 견준 값인지 알 수 없었다
    const ko = render("ko", alertWith("drop", -0.038));
    expect(ko).toContain("data-polymarket-spike-from");
    expect(ko).toContain("5분 전 45.8%");
    expect(ko).not.toContain(">이전 45.8%<");

    const en = render("en", alertWith("drop", -0.038));
    expect(en).toContain("45.8% · 5 min ago");
    expect(en).not.toContain("from 45.8%");
  });

  it("1분 만에 3.7%로 내린 급락 카드가 «1분 전 96.2%»로 기준 시점을 밝힌다", () => {
    const alert: PolymarketSpikeAlert = {
      ...alertWith("drop", -0.925),
      move: { direction: "drop", from: 0.962, to: 0.037, delta: -0.925, windowMs: 60_000, at: 1_800_000_000_000 },
    };
    const html = render("ko", alert);
    expect(html).toContain("3.7%");
    expect(html).toContain("1분 전 96.2%");
    expect(html).toContain("-92.5%p");
  });

  it("배지가 ▲와 함께 방향을 먼저 읽힌다 — 숫자를 읽기 전에 색과 글자로 안다", () => {
    const surge = render("ko", alertWith("spike", 0.042));
    expect(surge).toContain("▲");
    expect(surge).toContain("data-polymarket-spike-badge");
    expect(surge).toContain("급등");

    const drop = render("en", alertWith("drop", -0.038));
    expect(drop).toContain("DROP");
    expect(drop).toContain("▼");
  });

  it("카드가 스프링처럼 튀어나오고 테두리가 숨을 쉰다 — 모션 줄이기면 CSS가 멈춘다", () => {
    const html = render("ko", alertWith("spike", 0.042));
    expect(html).toContain("spike-card-pop");
    expect(html).toContain("spike-card-glow");
    expect(html).toContain("spike-badge-flash");
    // 방향별 네온 색이 CSS 변수로 넘어간다
    expect(html).toContain("--spike-edge:#22C55E");
    expect(render("ko", alertWith("drop", -0.038))).toContain("--spike-edge:#F43F5E");
  });

  it("영어 화면에서는 영어로 쓴다", () => {
    const html = render("en", alertWith("spike", 0.042));
    expect(html).toContain("SURGE");
    expect(html).toContain("Open chart");
    expect(html).toContain("Auto-open chart");
    expect(html).not.toContain("그래프 열기");
  });

  it("카드가 뜨는 동안에는 «원인 확인 중»을 남긴다", () => {
    const html = render("ko", alertWith("spike", 0.042));
    expect(html).toContain("원인 확인 중");
    expect(html).toContain('data-polymarket-spike-trigger="checking"');
  });

  it("평시 대비 배수가 오면 칩으로 보여 주고, 아직이면 확인 중·못 받으면 숨긴다", () => {
    const withBaseline: PolymarketSpikeAlert = {
      ...alertWith("spike", 0.042),
      baseline: {
        status: "ok",
        multiple: 2.8,
        zScore: 3.1,
        mean: 0.015,
        median: 0.014,
        stdDev: 0.004,
        current: 0.042,
        sampleCount: 280,
        windowDays: 1,
        minSamples: 12,
        level: "extreme",
      },
    };
    const html = render("ko", withBaseline);
    expect(html).toContain("평시 대비 ×2.8");
    expect(html).toContain("Z +3.1");
    expect(html).toContain("1일 기준");
    expect(html).toContain('data-signal-baseline="extreme"');

    // 아직 시계열을 읽는 중이면 공백을 숫자로 채우지 않고 «기준선 확인 중»
    expect(render("ko", alertWith("spike", 0.042))).toContain("기준선 확인 중");
    // 시계열을 못 받았으면(null) 칩을 아예 그리지 않는다
    const unavailable: PolymarketSpikeAlert = { ...alertWith("spike", 0.042), baseline: null };
    const missing = render("ko", unavailable);
    expect(missing).not.toContain("기준선 확인 중");
    expect(missing).not.toContain("data-signal-baseline");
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
    expect(unknown).toContain("Unverified cause (no data)");
    expect(unknown).toContain('data-polymarket-spike-trigger="unknown"');
  });

  it("«왜 튀었나»가 카드 안에 라벨과 함께 박혀 있다 — 숫자만으로는 폭의 뜻을 모른다", () => {
    const news = render("ko", alertWith("spike", 0.042), { kind: "news", text: "속보 뜸 · Reuters 12분 전" });
    expect(news).toContain("data-polymarket-spike-why");
    expect(news).toContain("왜");
    expect(news).toContain("속보 뜸 · Reuters 12분 전");
    expect(news).toContain("+4.2%p");
    expect(news).toContain("5분 만에");

    const en = render("en", alertWith("drop", -0.038), { kind: "whale", text: "$50K whale sell · No news yet" });
    expect(en).toContain("WHY");
    expect(en).toContain("$50K whale sell · No news yet");
    expect(en).toContain("-3.8%p");
  });

  it("이유를 못 찾았으면 «확인했지만 없음»과 «응답 없음»을 구분해 적는다", () => {    const checked = render("ko", alertWith("spike", 0.042), unknownTriggerLine("ko", true));
    expect(checked).toContain("원인 미확인 (관련 보도·큰손 없음)");
    const unreached = render("ko", alertWith("spike", 0.042), unknownTriggerLine("ko"));
    expect(unreached).toContain("원인 미확인 (근거 응답 없음)");
  });

  describe("연관 속보 — 수신함 쪽에서 걸린 기사가 있으면", () => {
    const withCause = (lang: "ko" | "en", source: string | null = "Reuters"): PolymarketSpikeAlert => ({
      ...alertWith("spike", 0.042),
      market: lang === "en" ? { ...market, question: "Hormuz blockade" } : market,
      cause: { title: lang === "en" ? "Iran sets conditional Hormuz transit terms" : "이란, 호르무즈 조건부 통항 발표", source, at: 1_800_000_000_000 - 12 * 60_000 },
    });

    it("카드가 기사 제목과 발행처·시각을 직접 적는다 — 다시 찾아 나서지 않게", () => {
      const html = render("ko", withCause("ko"), { kind: "news", text: "속보 뜸 · Reuters 12분 전" });
      expect(html).toContain("data-polymarket-spike-cause");
      expect(html).toContain("이란, 호르무즈 조건부 통항 발표");
      expect(html).toContain("Reuters · 12분 전");
      expect(html).toContain("속보");
    });

    it("근거 API의 «왜» 줄 대신 선다 — 같은 말을 두 줄로 쓰지 않는다", () => {
      const html = render("ko", withCause("ko"), { kind: "news", text: "속보 뜸 · Reuters 12분 전" });
      expect(html).not.toContain("data-polymarket-spike-why");
    });

    it("영어 화면에서는 NEWS 배지로 영어로 쓴다", () => {
      const html = render("en", withCause("en"), checkingTriggerLine("en"));
      expect(html).toContain("data-polymarket-spike-cause");
      expect(html).toContain("NEWS");
      expect(html).toContain("Iran sets conditional Hormuz transit terms");
      expect(html).not.toMatch(/[가-힣]/);
    });

    it("발행처가 없으면 시각만 남는다", () => {
      const html = render("ko", withCause("ko", null));
      expect(html).toContain("12분 전");
      expect(html).not.toContain("Reuters");
    });
  });
});

describe("shouldShowSpikeCardStack — 큰 예측시장 창 위에 카드가 겹치지 않는다 (2026-12-22 점검)", () => {
  it("큰 창이 열려 있으면 카드가 남아 있어도 띄우지 않는다", () => {
    expect(shouldShowSpikeCardStack({ dialogOpen: true, alertCount: 3 })).toBe(false);
    expect(shouldShowSpikeCardStack({ dialogOpen: true, alertCount: 0 })).toBe(false);
  });

  it("창이 닫혀 있고 카드가 있으면 그대로 띄운다", () => {
    expect(shouldShowSpikeCardStack({ dialogOpen: false, alertCount: 1 })).toBe(true);
    expect(shouldShowSpikeCardStack({ dialogOpen: false, alertCount: 0 })).toBe(false);
  });

  it("큰 창과 카드 묶음은 같은 panel 층이다 — 조건이 빠지면 창 가운데를 가린다", () => {
    const src = readFileSync(new URL("../PolymarketNavChip.tsx", import.meta.url), "utf8");
    // 카드 묶음 포털이 큰 창의 열림 상태(open)로 이 판단을 거친다
    expect(src).toContain("shouldShowSpikeCardStack({ dialogOpen: open, alertCount: alerts.length })");
    expect(src).toMatch(/data-market-window[\s\S]{0,400}?\$\{zc\("panel"\)\}/);
    expect(src).toMatch(/\$\{zc\("panel"\)\}[\s\S]{0,120}?data-polymarket-spike-stack/);
  });
});
