import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";

/**
 * 지구본 오른쪽 속보 데스크 — 첫 속보가 오기 전.
 * 예전에는 목록이 그냥 비어 있었고, 이제는 뼈대와 메일 신청 줄이 서야 한다.
 */
function desk(props: { loading?: boolean; signup?: boolean } = {}) {
  return renderToString(
    createElement(LiveFlashDesk, {
      lang: "ko",
      items: [],
      shipIds: new Set<string>(),
      selectedId: null,
      onSelect: () => {},
      onClose: () => {},
      onBackToInbox: () => {},
      onGoToLocation: () => {},
      loading: props.loading ?? false,
      onOpenBriefingSignup: props.signup ? () => {} : undefined,
    }),
  );
}

describe("속보 데스크 첫 화면", () => {
  it("첫 속보가 오기 전에는 뼈대를 세운다", () => {
    const html = desk({ loading: true });
    expect(html).toContain("data-news-feed-skeleton");
    expect(html).toContain("속보를 모으는 중");
  });

  it("이미 소식이 있으면 뼈대를 세우지 않는다", () => {
    expect(desk({ loading: false })).not.toContain("data-news-feed-skeleton");
  });

  it("메일 신청 줄은 맨 아래에 한 번만 건다", () => {
    const html = desk({ loading: true, signup: true });
    expect(html).toContain("data-desk-briefing-signup");
    expect(html).toContain("매일 07:00 브리핑 받기");
    expect(html.match(/data-desk-briefing-signup/g)?.length).toBe(1);
  });

  it("신청 문을 넘기지 않으면 줄을 그리지 않는다", () => {
    expect(desk({ loading: true })).not.toContain("data-desk-briefing-signup");
  });
});
