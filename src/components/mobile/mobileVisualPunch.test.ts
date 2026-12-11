import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MobileEventFeed } from "@/components/globe/MobileEventFeed";
import { MobileHomeView } from "@/components/MobileHomeView";
import { MobileTodayCards } from "@/components/mobile/MobileTodayCards";
import { mobileCardPhoto, mobileCardPhotos } from "@/lib/mobileFeed/cardPhoto";
import type { MobileFeedRow } from "@/lib/mobileFeed/feedModel";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";

/**
 * 2026-12-12 — 폰 첫 화면의 시각적 힘 세 가지.
 *  ① 카드 사진을 크게 (원 게시물 사진 → 기사 사진, 없으면 사진 칸 자체를 그리지 않는다)
 *  ② 확인 상태 배지의 강약 (눌러 둔 확인·유력·자료 없음, 세운 단독 보도·확전·핵)
 *  ③ 맨 위 전선 미니 지도 (지도 JS 없이, 점은 사건 파일로 이어진다)
 */

const NOW = Date.UTC(2026, 11, 12, 1, 0);

function item(over: Partial<StackItem> = {}): StackItem {
  return {
    id: "e1",
    source: "liveua",
    at: NOW - 60 * 60_000,
    title: "호르무즈 해협 통항 중단",
    place: "호르무즈",
    lat: 26.6,
    lng: 56.3,
    sea: "hormuz",
    ...over,
  };
}

const article: NewsStreamItem = {
  id: "e2",
  title: "Aden refinery hit by drone strike",
  link: "https://example.com/aden",
  source: "Example Wire",
  publisher: "Example Wire",
  pubDate: new Date(NOW - 30 * 60_000).toISOString(),
  theater: "middle-east",
  trustTier: 1,
  imageUrl: "https://cdn.example.com/aden.jpg",
};

function feed(props: Partial<Parameters<typeof MobileEventFeed>[0]> = {}) {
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

function home(props: Partial<Parameters<typeof MobileHomeView>[0]> = {}) {
  return renderToString(
    createElement(MobileHomeView, {
      labelLanguage: "ko",
      onLabelLanguageChange: () => {},
      mapItems: [],
      onOpenCase: () => {},
      newsPool: [],
      tab: "events",
      onTabChange: () => {},
      ...props,
    }),
  );
}

function todayCards(props: Partial<Parameters<typeof MobileTodayCards>[0]> = {}) {
  const row: MobileFeedRow = {
    id: "e1",
    title: "호르무즈 해협 통항 중단",
    place: "호르무즈",
    at: NOW,
    lat: 26.6,
    lng: 56.3,
    verdict: "confirmed",
    sourceCount: 2,
    docCount: 1,
    summary: "나포.",
  };
  return renderToString(
    createElement(MobileTodayCards, {
      rows: [row],
      en: false,
      onOpen: () => {},
      watch: {},
      onToggleWatch: () => {},
      changes: [],
      onAcknowledge: () => {},
      onOpenMail: () => {},
      ...props,
    }),
  );
}

describe("카드 사진 고르기", () => {
  it("원 게시물 사진이 있으면 그것을 먼저 쓴다", () => {
    const photo = mobileCardPhoto(
      item({ liveua: { imageUrl: "https://cdn.example.com/hormuz.jpg" } as StackItem["liveua"] }),
      [article],
    );
    expect(photo).toEqual({ url: "https://cdn.example.com/hormuz.jpg", kind: "original", outlet: null });
  });

  it("원 게시물 사진이 없으면 같은 id 기사의 대표 사진을 매체 이름과 함께 쓴다", () => {
    const photo = mobileCardPhoto(item({ id: "e2" }), [article]);
    expect(photo).toEqual({
      url: "https://cdn.example.com/aden.jpg",
      kind: "article",
      outlet: "Example Wire",
    });
  });

  it("같은 사건을 다룬 다른 기사 사진까지 찾는다", () => {
    const photo = mobileCardPhoto(
      item({ id: "x9", title: "Aden refinery drone strike", at: NOW - 20 * 60_000 }),
      [article],
    );
    expect(photo?.kind).toBe("article");
    expect(photo?.url).toBe("https://cdn.example.com/aden.jpg");
  });

  it("사진이 어디에도 없으면 null — 카드에 빈 상자를 만들지 않는다", () => {
    expect(mobileCardPhoto(item({ id: "zzz", title: "아무 사건" }), [])).toBeNull();
    expect(mobileCardPhoto(item({ id: "zzz", title: "아무 사건" }), [article])).toBeNull();
  });

  it("기사 사진 탐색 횟수를 제한한다 — 아래쪽 카드는 원 게시물 사진만 본다", () => {
    const items = Array.from({ length: 6 }, (_, i) =>
      item({ id: `r${i}`, title: `Aden refinery drone strike ${i}`, at: NOW - i * 60_000 }),
    );
    const limited = mobileCardPhotos(items, [article], 2);
    expect(limited.size).toBe(2);
    const all = mobileCardPhotos(items, [article], 99);
    expect(all.size).toBe(6);
  });
});

describe("① 카드 사진을 크게", () => {
  it("사진이 있는 카드는 와이드 사진 칸을 그린다", () => {
    const html = feed({
      items: [item({ liveua: { imageUrl: "https://cdn.example.com/hormuz.jpg" } as StackItem["liveua"] })],
    });
    expect(html).toContain('data-mobile-card-photo="original"');
    expect(html).toContain("https://cdn.example.com/hormuz.jpg");
    expect(html).toContain("aspect-ratio:16 / 7");
  });

  it("기사 사진에는 매체와 「기사 참고 사진」을 적는다 — 현장 사진으로 읽히지 않게", () => {
    const html = feed({ items: [item({ id: "e2" })], newsPool: [article] });
    expect(html).toContain('data-mobile-card-photo="article"');
    expect(html).toContain("Example Wire · 기사 참고 사진");
    expect(html).toContain("기사 참고 사진 · 현장 직접 확인 아님");
  });

  it("사진이 없는 카드는 사진 칸 없이 종이 카드로 남는다", () => {
    const html = feed({ items: [item({ id: "nophoto", title: "사진 없는 사건" })] });
    expect(html).toContain("data-mobile-feed-card");
    expect(html).not.toContain("data-mobile-card-photo");
  });

  it("대표 카드와 오늘 3장은 더 넓은 비율(16:9)을 쓴다", () => {
    const hero = feed({
      items: [item({ liveua: { imageUrl: "https://cdn.example.com/a.jpg" } as StackItem["liveua"] })],
      featureFirst: true,
    });
    expect(hero).toContain("aspect-ratio:16 / 9");

    const today = todayCards({
      photos: new Map([
        ["e1", { url: "https://cdn.example.com/b.jpg", kind: "original" as const, outlet: null }],
      ]),
    });
    expect(today).toContain('data-mobile-card-photo="original"');
    expect(today).toContain("aspect-ratio:16 / 9");
  });
});

describe("② 배지 강약", () => {
  it("단독 보도는 세운 배지로 그리고 카드 테두리도 그 색을 쓴다", () => {
    // 2등급 매체 한 곳만 보도 — 판정은 "단독 보도"
    const soloPool: NewsStreamItem[] = [
      {
        id: "solo-1",
        title: "Hormuz strait shipping halted after tanker seizure",
        link: "https://example.com/hormuz",
        source: "Gulf Daily",
        publisher: "Gulf Daily",
        pubDate: new Date(NOW - 40 * 60_000).toISOString(),
        theater: "middle-east",
        trustTier: 2,
      },
    ];
    const html = feed({
      items: [item({ title: "Hormuz strait shipping halted", titleEn: "Hormuz strait shipping halted" })],
      newsPool: soloPool,
    });
    expect(html).toContain('data-mobile-feed-status="solo"');
    expect(html).toContain("border-left-width:3px");
    expect(html).toContain('data-mobile-feed-strong="1"');
  });

  it("자료 없음 카드는 테두리로만 표시하고 세우지 않는다", () => {
    const html = feed({ items: [item({ title: "근거 없는 전언" })] });
    expect(html).toContain('data-mobile-feed-status="nodata"');
    expect(html).toContain("자료 없음");
    expect(html).toContain("border-left-width:1px");
    expect(html).not.toContain('data-mobile-feed-strong="1"');
  });

  it("오늘 3장도 같은 배지를 쓰고, 판정이 단독이면 세운 테두리", () => {
    const html = todayCards({
      rows: [
        {
          id: "s1",
          title: "한 곳만 보도",
          place: "홍해",
          at: NOW,
          lat: 16.4,
          lng: 41.2,
          verdict: "solo",
          sourceCount: 1,
          docCount: 0,
          summary: "",
        },
      ],
    });
    expect(html).toContain('data-mobile-today-status="solo"');
    expect(html).toContain('data-mobile-today-card-strong="1"');
    expect(html).toContain("border-left-width:3px");
  });
});

describe("③ 전선 미니 지도", () => {
  it("사건 탭 맨 위에 지도 판과 다섯 전선 이름표가 있다", () => {
    const html = home();
    expect(html).toContain("data-mobile-front-strip");
    expect(html).toContain("data-mobile-front-map");
    // 땅 윤곽은 채움 구멍(바다)을 살리려고 evenodd
    expect(html).toContain('fill-rule="evenodd"');
    for (const id of ["hormuz", "redSea", "blackSea", "korea", "ukraine"]) {
      expect(html).toContain(`data-mobile-front-label="${id}"`);
    }
    expect(html).toContain("data-mobile-front-open-map");
  });

  it("지도 안의 사건은 누를 수 있는 점이 되고, 밖의 사건은 찍지 않는다", () => {
    const inside = item({ id: "inside", lat: 26.6, lng: 56.3 });
    const outside = item({ id: "outside", lat: -33.9, lng: 18.4 });
    const html = home({ mapItems: [inside, outside] });
    expect(html).toContain('data-mobile-front-dot="inside"');
    expect(html).not.toContain('data-mobile-front-dot="outside"');
    expect(html).toContain("사건 1건");
  });

  it("첫 속보를 기다리는 동안에는 「사건 없음」으로 읽히지 않는다", () => {
    const html = home({ loading: true });
    expect(html).toContain("불러오는 중");
    expect(html).not.toContain("data-mobile-front-empty");
  });

  it("영어 화면도 같은 자리에 영어 이름표를 쓴다", () => {
    const html = home({ labelLanguage: "en" });
    expect(html).toContain("Fronts right now");
    expect(html).toContain("Hormuz");
    expect(html).toContain("Map →");
  });
});
