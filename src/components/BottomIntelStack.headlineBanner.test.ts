import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeroHeadlineBanner, NewsStreamProvider } from "@/components/BottomIntelStack";
import type { HeroBreakingItem } from "@/lib/news/types";

/**
 * 하단 「헤드라인」 띠 — 2026-12-27.
 *  - 좌우 `< 1/N >`: 사용자가 직접 누를 때만 넘어간다(자동 슬라이드 없음). 1건이면 넘김 UI를 숨긴다.
 *  - `[지도 ▸]`: 그 헤드라인에 실제 좌표(lat·lng)가 있을 때만 뜬다.
 */

function hero(over: Partial<HeroBreakingItem> = {}): HeroBreakingItem {
  return {
    id: "h1",
    title: "Hezbollah chief of staff killed in Israeli strike",
    titleKo: "헤즈볼라 최고군사령관, 이스라엘 공습으로 사망",
    link: "https://example.com/a",
    source: "Reuters",
    pubDate: "2026-12-27T06:50:00.000Z",
    theater: "middle-east",
    trustTier: 1,
    heroStatus: "confirmed",
    urgencyScore: 70,
    breakingGrade: 7,
    breakingRank: "A",
    ageMinutes: 15,
    ...over,
  };
}

function banner(
  items: HeroBreakingItem[],
  opts: { index?: number; onFlyToCoords?: (lat: number, lng: number) => void } = {},
): string {
  return renderToStaticMarkup(
    createElement(
      NewsStreamProvider,
      { visible: false, theaterFilter: "all", onTheaterFilterChange: () => undefined },
      createElement(HeroHeadlineBanner, {
        items,
        index: opts.index ?? 0,
        onStep: () => undefined,
        onFlyToCoords: opts.onFlyToCoords,
        onOpenSheet: () => undefined,
      }),
    ),
  );
}

function visibleText(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

const THREE = [
  hero({ id: "h1" }),
  hero({ id: "h2", theater: "russia-ukraine", titleKo: "키이우 미사일 피격", title: "Kyiv hit by missiles" }),
  hero({ id: "h3", theater: "korea", titleKo: "북한 미사일 발사", title: "DPRK missile launch" }),
];

describe("하단 헤드라인 띠 — 좌우 < 1/N > 넘기기", () => {
  it("헤드라인이 여러 건이면 이전·다음 단추와 1/N 카운터(tabular-nums)가 선다", () => {
    const html = banner(THREE, { index: 0 });
    expect(html).toContain("data-headline-pager");
    expect(html).toContain("data-headline-prev");
    expect(html).toContain("data-headline-next");
    expect(html).toContain("data-headline-counter");
    expect(visibleText(html)).toContain("1/3");
    // 숫자가 흔들리지 않게 고정폭 숫자
    expect(html).toMatch(/data-headline-counter[^>]*tabular-nums|tabular-nums[^>]*data-headline-counter/);
    // 이전/다음 단추는 터치 영역을 확보한다(tap-target + 정사각은 tap-square)
    expect(html).toMatch(/data-headline-prev[^>]*tap-target[^>]*tap-square|data-headline-prev[^>]*tap-square[^>]*tap-target/);
    // 첫 항목은 지금 히어로 그대로다
    expect(visibleText(html)).toContain("헤즈볼라 최고군사령관, 이스라엘 공습으로 사망");
    expect(visibleText(html)).toContain("중동");
  });

  it("고른 위치의 헤드라인을 그린다 — 2/3이면 두 번째 항목", () => {
    const html = banner(THREE, { index: 1 });
    expect(visibleText(html)).toContain("2/3");
    expect(visibleText(html)).toContain("키이우 미사일 피격");
    expect(visibleText(html)).not.toContain("헤즈볼라 최고군사령관");
  });

  it("1건뿐이면 넘김 단추·카운터를 아예 그리지 않는다", () => {
    const html = banner([hero()]);
    expect(html).not.toContain("data-headline-pager");
    expect(html).not.toContain("data-headline-prev");
    expect(html).not.toContain("data-headline-next");
    expect(html).not.toContain("data-headline-counter");
    expect(visibleText(html)).toContain("헤즈볼라 최고군사령관");
  });

  it("목록이 비면 아무것도 그리지 않는다", () => {
    expect(banner([])).toBe("");
  });

  it("자동 슬라이드가 없다 — 띠 안에 타이머(setInterval·setTimeout)로 넘기는 코드가 없다", () => {
    const src = readFileSync(new URL("./BottomIntelStack.tsx", import.meta.url), "utf8");
    const start = src.indexOf("export function HeroHeadlineBanner");
    const end = src.indexOf("const FEED_CHIP_TONE", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const body = src.slice(start, end);
    expect(body).not.toMatch(/setInterval|setTimeout|requestAnimationFrame/);
  });

  it("넘김(onStep)은 목록 위치만 바꾼다 — onFlyToCoords를 부르지 않는다", () => {
    const src = readFileSync(new URL("./BottomIntelStack.tsx", import.meta.url), "utf8");
    const start = src.indexOf("export function HeroHeadlineBanner");
    const end = src.indexOf("const FEED_CHIP_TONE", start);
    const body = src.slice(start, end);
    const prev = body.slice(body.indexOf("data-headline-prev") - 220, body.indexOf("data-headline-prev") + 80);
    const next = body.slice(body.indexOf("data-headline-next") - 220, body.indexOf("data-headline-next") + 80);
    expect(prev).toContain("onStep(-1)");
    expect(next).toContain("onStep(1)");
    expect(prev).not.toContain("onFlyToCoords");
    expect(next).not.toContain("onFlyToCoords");
  });
});

describe("하단 헤드라인 띠 — 명시적 [지도 ▸] 이동 버튼", () => {
  it("좌표(lat·lng)가 있으면 지도 이동 단추가 뜨고 이동 함수가 연결된다", () => {
    const html = banner([hero({ lat: 33.8547, lng: 35.8623 })], { onFlyToCoords: () => undefined });
    expect(html).toContain("data-headline-map-jump");
    expect(visibleText(html)).toContain("지도 ▸");
    expect(html).toContain("이 헤드라인 위치로 지도 이동");
  });

  it("좌표가 없는 기사에는 버튼이 없다 — 가짜 좌표를 만들지 않는다", () => {
    const html = banner([hero()], { onFlyToCoords: () => undefined });
    expect(html).not.toContain("data-headline-map-jump");
    expect(visibleText(html)).not.toContain("지도 ▸");
  });

  it("이동 함수가 연결되지 않았으면 버튼을 그리지 않는다", () => {
    const html = banner([hero({ lat: 33.8547, lng: 35.8623 })]);
    expect(html).not.toContain("data-headline-map-jump");
  });

  it("지도 이동은 그 버튼의 onClick에서만 일어난다", () => {
    const src = readFileSync(new URL("./BottomIntelStack.tsx", import.meta.url), "utf8");
    const start = src.indexOf("export function HeroHeadlineBanner");
    const end = src.indexOf("const FEED_CHIP_TONE", start);
    const body = src.slice(start, end);
    // onFlyToCoords 호출은 지도 단추 하나뿐이다
    expect(body.split("onFlyToCoords(").length - 1).toBe(1);
    expect(body).toContain("onClick={() => onFlyToCoords(coords.lat, coords.lng)}");
  });

  it("원문 링크와 열기 동작은 그대로 남는다", () => {
    const html = banner(THREE, { index: 0 });
    expect(visibleText(html)).toContain("원문");
    expect(html).toContain('href="https://example.com/a"');
    expect(html).toContain("hero-open-cta");
    // 지도 단추가 원문 링크와 같이 있어도 원문 링크는 그대로 보인다
    const withCoords = banner([hero({ lat: 33.8547, lng: 35.8623 })], { onFlyToCoords: () => undefined });
    expect(withCoords).toContain('href="https://example.com/a"');
    expect(withCoords).toContain("data-headline-map-jump");
  });
});
