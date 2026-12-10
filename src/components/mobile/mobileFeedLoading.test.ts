import { describe, expect, it } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { MobileEventFeed } from "@/components/globe/MobileEventFeed";
import { MobileHomeView } from "@/components/MobileHomeView";
import type { StackItem } from "@/lib/incidentStack/build";
import type { MobileAppTab } from "@/lib/mobileApp/tabs";

const item: StackItem = {
  id: "e1",
  source: "liveua",
  at: Date.UTC(2026, 11, 10, 9, 0),
  title: "호르무즈 통항 중단",
  place: "호르무즈",
  lat: 26.6,
  lng: 56.3,
  sea: "hormuz",
};

type FeedProps = Partial<Parameters<typeof MobileEventFeed>[0]>;

/** 피드 한 장 — 기본값은 폰 사건 탭과 같은 조건(부모 스크롤 안) */
function feed(props: FeedProps = {}) {
  return renderToString(
    createElement(MobileEventFeed, {
      lang: "ko",
      items: [],
      pane: "feed",
      onPaneChange: () => {},
      onOpen: () => {},
      ...props,
    }),
  );
}

function homeView(
  props: { loading?: boolean; eventFeed?: ReactNode; tab?: MobileAppTab } = {},
) {
  return renderToString(
    createElement(MobileHomeView, {
      labelLanguage: "ko",
      onLabelLanguageChange: () => {},
      mapItems: [],
      onOpenCase: () => {},
      newsPool: [],
      tab: props.tab ?? "events",
      onTabChange: () => {},
      loading: props.loading ?? false,
      eventFeed: props.eventFeed,
    }),
  );
}

/** `data-mobile-events-tab` 상자의 class만 뽑는다 */
function eventsTabClass(html: string): string {
  const m = html.match(/class="([^"]*)" data-mobile-events-tab/);
  return m ? m[1] : "";
}

/**
 * 속보가 안 뜨던 세 가지 (2026-12-10)
 * 1) 첫 로딩 10~20초 동안 「아직 사건이 없습니다」가 떠 사건이 없는 서비스처럼 보였다
 * 2) 폰 사건 탭에서 위 카드들에 눌려 피드 높이가 0px로 찌그러졌다
 * 3) 넓은 폰(768px 이상)에서 피드 노드 자체가 만들어지지 않았다 (GlobeDashboard 조건)
 */
describe("속보 자리 — 로딩과 스크롤", () => {
  it("첫 속보를 기다리는 동안은 빈 목록 문구 대신 「불러오는 중」을 세운다", () => {
    const html = feed({ loading: true });
    expect(html).toContain("속보를 불러오는 중");
    expect(html).toContain("data-mobile-feed-loading");
    expect(html).not.toContain("아직 사건이 없습니다");
  });

  it("영어 화면도 같은 자리에 영어 안내를 쓴다", () => {
    const html = feed({ loading: true, lang: "en" });
    expect(html).toContain("Loading the latest dispatches");
  });

  it("로딩이 끝나고 정말 사건이 없을 때만 빈 목록 문구를 쓴다", () => {
    const html = feed({ loading: false });
    expect(html).toContain("아직 사건이 없습니다");
    expect(html).not.toContain("data-mobile-feed-loading");
  });

  it("받은 사건이 있으면 로딩 중이어도 카드를 그대로 보여준다", () => {
    const html = feed({ loading: true, items: [item] });
    expect(html).toContain("data-mobile-feed-card");
    expect(html).not.toContain("data-mobile-feed-loading");
  });

  it("부모가 스크롤하는 자리(폰 사건 탭)에서는 안쪽 스크롤 상자를 만들지 않는다", () => {
    const embedded = feed({ embedded: true });
    expect(embedded).toContain('data-feed-scroll="page"');
    expect(embedded).not.toContain("overflow-y-auto");

    const standalone = feed();
    expect(standalone).toContain('data-feed-scroll="self"');
    expect(standalone).toContain("overflow-y-auto");
  });

  it("폰 사건 탭은 탭 전체가 세로로 스크롤된다", () => {
    const html = homeView({ eventFeed: feed({ embedded: true }) });
    const cls = eventsTabClass(html);
    expect(cls).toContain("overflow-y-auto");
    expect(cls).toContain("h-full");
    // 예전 구조에서 피드만 남는 높이를 갖던 `flex h-full min-h-0 flex-col` 상자는 더 이상 쓰지 않는다
    expect(cls).not.toContain("flex-col");
  });

  it("사건 탭에 피드가 안 온 경우에도 로딩 중이면 빈 문구를 쓰지 않는다", () => {
    const html = homeView({ loading: true });
    expect(html).toContain("속보를 불러오는 중");
    expect(html).not.toContain("아직 없습니다");
  });

  it("로딩이 끝났는데 보여 줄 것이 없으면 안내 문구를 남긴다", () => {
    const html = homeView({ loading: false });
    expect(html).toContain("아직 없습니다");
  });
});
