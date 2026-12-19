import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConditionalAlertsDeliveryPanel } from "@/components/globe/ConditionalAlertsDeliveryPanel";
import { createConditionalRule, type ConditionalRule } from "@/lib/conditionalAlertRules";

function text(html: string): string {
  return html.replace(/<!-- -->/g, "");
}

const RULE: ConditionalRule = {
  ...createConditionalRule({
    label: "호르무즈 봉쇄 신호",
    legs: [{ kind: "strait", straitId: "hormuz", op: "<=", thresholdPct: -20 }],
    now: 1_800_000_000_000,
  }),
  id: "rule-a",
};

function render(rules: readonly ConditionalRule[], lang: "ko" | "en" = "ko") {
  return text(renderToStaticMarkup(createElement(ConditionalAlertsDeliveryPanel, { rules, lang })));
}

function tagOf(html: string, marker: string): string {
  const at = html.indexOf(marker);
  if (at < 0) return "";
  const start = html.lastIndexOf("<", at);
  const end = html.indexOf(">", at);
  return html.slice(start, end + 1);
}

describe("창 닫아도 알림 받기 패널", () => {
  it("웹 푸시와 이메일 연결 UI를 보여 준다 — 켜 둔 규칙이 있으면 누를 수 있다", () => {
    const html = render([RULE]);
    expect(html).toContain("창 닫아도 알림 받기");
    expect(html).toContain("data-conditional-delivery-push");
    expect(html).toContain("웹 푸시로 받기");
    expect(html).toContain("이메일로 받기");
    expect(html).toContain("data-conditional-delivery-email");
    expect(html).toContain("data-conditional-delivery-consent");
    expect(html).toContain("한 번에 해지하는 링크");
    // 동의·주소를 넣기 전에는 이메일 연결 버튼이 잠겨 있다
    expect(tagOf(html, "data-conditional-delivery-email-submit")).toContain('disabled=""');
    // 푸시 버튼은 규칙이 켜져 있으므로 잠겨 있지 않다
    const pushTag = tagOf(html, "data-conditional-delivery-push");
    expect(pushTag).toContain("data-conditional-delivery-push");
    expect(pushTag).not.toContain('disabled=""');
    expect(html).not.toContain("data-conditional-delivery-norules");
  });

  it("켜 둔 규칙이 없으면 먼저 규칙을 켜라고 안내하고 연결 버튼을 잠근다", () => {
    const html = render([{ ...RULE, enabled: false }]);
    expect(html).toContain("먼저 규칙을 켜 주세요");
    expect(tagOf(html, "data-conditional-delivery-push")).toContain('disabled=""');
  });

  it("영어로도 같은 자리에 버튼과 안내를 적는다", () => {
    const html = render([RULE], "en");
    expect(html).toContain("Alert with the window closed");
    expect(html).toContain("Web push to this device");
    expect(html).toContain("Get alerts by email");
    expect(html).toContain("one-click unsubscribe link");
  });
});
