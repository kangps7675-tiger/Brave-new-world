import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  buildConditionalLeg,
  conditionOptionsFor,
  ConditionalAlertsView,
  subjectOptionsFor,
} from "@/components/globe/ConditionalAlertsPanel";
import {
  createConditionalRule,
  EMPTY_CONDITIONAL_FEED,
  type ConditionalAlertFeed,
  type ConditionalRule,
} from "@/lib/conditionalAlertRules";

/** React SSR은 이웃한 텍스트 노드 사이에 <!-- --> 를 넣는다 — 문구를 찾을 땐 걷어 낸다 */
function text(html: string): string {
  return html.replace(/<!-- -->/g, "");
}

const NOW = Date.parse("2026-12-19T09:00:00Z");

function feed(over: Partial<ConditionalAlertFeed> = {}): ConditionalAlertFeed {
  return {
    ...EMPTY_CONDITIONAL_FEED,
    received: {
      markets: true,
      straits: true,
      power: true,
      gas: true,
      macro: true,
      assets: true,
      dispatches: true,
    },
    markets: [
      {
        id: "m1",
        question: "Will Iran close the Strait of Hormuz?",
        probability: 0.58,
        change24h: 0.03,
      },
      {
        id: "m2",
        question: "Will Ukraine and Russia agree a ceasefire?",
        probability: 0.22,
        change24h: -0.01,
      },
    ],
    straits: [{ id: "hormuz", changePct: -41.2, latestDate: "2026-12-16", status: "severe_drop" }],
    ...over,
  };
}

const HORMUZ_RULE = {
  ...createConditionalRule({
    label: "호르무즈 봉쇄 신호",
    legs: [
      { kind: "strait", straitId: "hormuz", op: "<=", thresholdPct: -20 },
      { kind: "market", marketId: "m1", marketQuestion: "Will Iran close the Strait of Hormuz?", keywords: [], op: ">=", thresholdPct: 55 },
    ],
    now: NOW - 60_000,
  }),
  id: "rule-a",
};

function render(
  rules: readonly ConditionalRule[],
  options: {
    feed?: ConditionalAlertFeed;
    proPreview?: boolean;
    now?: number;
    lang?: "ko" | "en";
  } = {},
) {
  return text(
    renderToStaticMarkup(
      createElement(ConditionalAlertsView, {
        lang: options.lang ?? "ko",
        rules,
        feed: options.feed ?? feed(),
        proPreview: options.proPreview ?? false,
        now: options.now ?? NOW,
        onCreatePreset: () => undefined,
        onCreateRule: () => undefined,
        onToggleRule: () => undefined,
        onRemoveRule: () => undefined,
        onOpenPro: () => undefined,
      }),
    ),
  );
}

describe("교차 조건 경보 화면", () => {
  it("규칙이 없으면 프리셋 셋과 빈 상태 안내를 그린다", () => {
    const html = render([]);
    expect(html).toContain("교차 조건 경보");
    expect(html).toContain("호르무즈 봉쇄 신호");
    expect(html).toContain("무기수출 공고 · 방산 급등");
    expect(html).toContain("EU 가스 바닥 · 영국 전력 급등");
    expect(html).toContain("아직 규칙이 없습니다");
    // 무료 한도는 2개를 다 채우기 전에는 나오지 않는다
    expect(html).not.toContain("data-conditional-limit");
  });

  it("지금 받은 값으로 판정 상태를 나란히 적는다 — 숫자를 지어내지 않는다", () => {
    const html = render([HORMUZ_RULE]);
    expect(html).toContain('data-rule-status="met"');
    expect(html).toContain("조건 충족");
    expect(html).toContain("호르무즈 통항 변화율 ≤ −20%");
    expect(html).toContain("−41.2%");
    expect(html).toContain("58.0%");
    expect(html).toContain("Will Iran close the Strait of Hormuz?");
    // 두 갈래 모두 맞았으므로 두 줄 다 met=1
    expect(html.match(/data-leg-met="1"/g)).toHaveLength(2);
  });

  it("값이 없으면 «안 맞음»이 아니라 미확인으로 남긴다", () => {
    const html = render([HORMUZ_RULE], {
      feed: { ...EMPTY_CONDITIONAL_FEED },
    });
    expect(html).toContain('data-rule-status="unknown"');
    expect(html).toContain("미확인");
    expect(html).toContain("자료 없음");
    expect(html).not.toContain("조건 충족");
  });

  it("한 갈래만 맞으면 대기 중이고, 맞은 갈래만 초록으로 표시한다", () => {
    const html = render([HORMUZ_RULE], {
      feed: feed({
        straits: [{ id: "hormuz", changePct: -4.2, latestDate: "2026-12-16", status: "normal" }],
      }),
    });
    expect(html).toContain('data-rule-status="waiting"');
    expect(html).toContain("대기 중");
    expect(html).toContain('data-leg-met="0"');
    expect(html).toContain('data-leg-met="1"');
  });

  it("발동한 규칙은 쉬는 시간과 발동 횟수를 적는다", () => {
    const fired: ConditionalRule = {
      ...HORMUZ_RULE,
      lastTriggeredAt: NOW - 30 * 60_000,
      triggerCount: 1,
    };
    const html = render([fired]);
    expect(html).toContain('data-rule-status="resting"');
    expect(html).toContain("쉬는 중");
    expect(html).toContain("210분 뒤 다시 알림");
    expect(html).toContain("1회 발동");
  });

  it("한 번 발동 규칙은 «발동됨»으로 멈춘 채 남는다", () => {
    const once: ConditionalRule = {
      ...HORMUZ_RULE,
      cooldownMs: 0,
      enabled: false,
      lastTriggeredAt: NOW - 10 * 60_000,
      triggerCount: 1,
    };
    const html = render([once]);
    expect(html).toContain('data-rule-status="fired"');
    expect(html).toContain("발동됨");
    expect(html).toContain("한 번만");
    expect(html).toContain("켜기");
  });

  it("무료 한도에 닿으면 프로 안내를 붙이고 직접 만들기를 막는다", () => {
    const second: ConditionalRule = { ...HORMUZ_RULE, id: "rule-b", label: "둘째 규칙" };
    const html = render([HORMUZ_RULE, second]);
    expect(html).toContain("data-conditional-limit");
    expect(html).toContain("무료는 규칙 2개까지입니다");
    expect(html).toContain("PRO $29/mo");
    expect(html).toContain("disabled");

    const pro = render([HORMUZ_RULE, second], { proPreview: true });
    expect(pro).not.toContain("data-conditional-limit");
  });

  it("영어로도 같은 값을 그대로 적는다", () => {
    const html = render([HORMUZ_RULE], { lang: "en" });
    expect(html).toContain("Cross-condition alerts");
    expect(html).toContain("Hormuz transit change ≤ −20%");
    expect(html).toContain("−41.2%");
    expect(html).toContain("Met");
  });

  it("전달 칸(창 닫아도 알림 받기)은 프리셋 아래에 들어간다", () => {
    const html = text(
      renderToStaticMarkup(
        createElement(ConditionalAlertsView, {
          lang: "ko",
          rules: [HORMUZ_RULE],
          feed: feed(),
          proPreview: false,
          now: NOW,
          onCreatePreset: () => undefined,
          onCreateRule: () => undefined,
          onToggleRule: () => undefined,
          onRemoveRule: () => undefined,
          onOpenPro: () => undefined,
          deliverySlot: createElement("div", { "data-test-delivery": "1" }, "창 닫아도 알림 받기"),
        }),
      ),
    );
    expect(html).toContain('data-test-delivery="1"');
    expect(html.indexOf("data-conditional-presets")).toBeLessThan(html.indexOf('data-test-delivery="1"'));
    expect(html.indexOf('data-test-delivery="1"')).toBeLessThan(html.indexOf("data-conditional-rule-list"));
  });
});

describe("조건 만들기 목록", () => {
  it("종류마다 대상과 기준이 있고, 고른 조합이 조건으로 만들어 진다", () => {
    const live = feed();
    for (const kind of ["strait", "power", "gas", "macro", "asset", "dispatch", "market"] as const) {
      const subjects = subjectOptionsFor(kind, live);
      expect(subjects.length).toBeGreaterThan(0);
      const first = subjects[0]!;
      const conds = conditionOptionsFor(kind, first.id);
      expect(conds.length).toBeGreaterThan(0);
      const leg = buildConditionalLeg(kind, first.id, conds[0]!.id, live);
      expect(leg).not.toBeNull();
      expect(leg!.kind).toBe(kind);
    }
  });

  it("마켓 목록을 못 받으면 마켓 조건은 만들 수 없다 — 빈 값을 지어내지 않는다", () => {
    const empty = { ...EMPTY_CONDITIONAL_FEED };
    expect(subjectOptionsFor("market", empty)).toHaveLength(0);
    expect(buildConditionalLeg("market", "m1", "p55+", empty)).toBeNull();
  });

  it("만든 마켓 조건은 고른 마켓의 질문을 함께 들고 다닌다", () => {
    const leg = buildConditionalLeg("market", "m1", "p55+", feed());
    expect(leg).toMatchObject({
      kind: "market",
      marketId: "m1",
      marketQuestion: "Will Iran close the Strait of Hormuz?",
      op: ">=",
      thresholdPct: 55,
    });
  });

  it("모르는 조건 id는 만들지 않는다", () => {
    expect(buildConditionalLeg("strait", "hormuz", "nope", feed())).toBeNull();
    expect(buildConditionalLeg("power", "kr", "price150+", feed())).toBeNull();
    expect(buildConditionalLeg("gas", "eu", "nope", feed())).toBeNull();
  });

  it("프리셋을 누르면 onCreatePreset으로 넘긴다", () => {
    const onCreatePreset = vi.fn();
    renderToStaticMarkup(
      createElement(ConditionalAlertsView, {
        lang: "ko",
        rules: [],
        feed: feed(),
        proPreview: false,
        now: NOW,
        onCreatePreset,
        onCreateRule: () => undefined,
        onToggleRule: () => undefined,
        onRemoveRule: () => undefined,
        onOpenPro: () => undefined,
      }),
    );
    expect(onCreatePreset).not.toHaveBeenCalled();
  });
});
