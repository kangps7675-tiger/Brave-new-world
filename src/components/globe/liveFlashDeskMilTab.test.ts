import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import type { StackItem } from "@/lib/incidentStack/build";
import type { ConvergenceObservation } from "@/lib/exerciseConvergenceWatch";

const NOW = Date.parse("2026-12-25T09:00:00Z");

const rss = (id: string, title: string, over: Partial<StackItem> = {}): StackItem => ({
  id,
  source: "rss",
  at: NOW - 60_000,
  title,
  place: "서울",
  lat: Number.NaN,
  lng: Number.NaN,
  sea: null,
  sourceLabel: "Reuters",
  url: `https://example.com/${id}`,
  feedTopic: "defense",
  ...over,
});

const items: StackItem[] = [
  rss("mil-carrier", "US carrier strike group deploys to Strait of Hormuz after vessel seizure"),
  rss("mil-exercise", "China closes Taiwan Strait for live-fire military exercise"),
  rss("macro-rates", "Bank of Korea cuts rates by 50 basis points in emergency move", {
    feedTopic: "economy",
    marketMacroUrgent: true,
  }),
  rss("noise-election", "Lawmakers vote on election budget bill"),
];

const observation: ConvergenceObservation = {
  id: "conv:1.0:2.0",
  centerLat: 1,
  centerLng: 2,
  labelKo: "임의 권역",
  labelEn: "Some area",
  axes: ["exercise_notice", "navarea_hazard", "official_warning"],
  axisCount: 3,
  exerciseExtended: true,
  extendedExercises: [],
  evidence: [],
  titleKo: "훈련 연장 · 다중 축 수렴 관측",
  titleEn: "Exercise extension · multi-axis convergence observed",
  textKo: "훈련 종료 예정일 경과·철수 미확인과 다중 관측 축 수렴이 같은 권역에서 잡혔습니다. 군사행동 여부는 공식 확인 전 단정하지 않습니다.",
  textEn: "A scheduled exercise end date has passed without a confirmed end or withdrawal.",
};

function desk(props: {
  lang?: "ko" | "en";
  initialSignalCategory?: "mil" | "all";
  observations?: readonly ConvergenceObservation[];
  list?: StackItem[];
} = {}): string {
  return renderToStaticMarkup(
    createElement(LiveFlashDesk, {
      lang: props.lang ?? "ko",
      items: props.list ?? items,
      shipIds: new Set<string>(),
      selectedId: null,
      onSelect: () => undefined,
      onClose: () => undefined,
      onBackToInbox: () => undefined,
      onGoToLocation: () => undefined,
      initialSignalCategory: props.initialSignalCategory,
      convergenceObservations: props.observations,
    }),
  );
}

function attr(html: string, id: string, name: string): string | null {
  const m = html.match(new RegExp(`data-desk-cat-tab="${id}"[^>]*${name}="(\\d+)"`));
  return m ? m[1] : null;
}

describe("시그널 데스크 · 군사동향 탭", () => {
  it("군사동향 탭이 서고 군사 이동·훈련·미사일만 센다(국내 정치·금리 기사 제외)", () => {
    const html = desk();
    expect(html).toContain('data-desk-cat-tab="mil"');
    expect(html).toContain(">군사동향<");
    expect(attr(html, "mil", "data-desk-cat-count")).toBe("2");
    // 전체 탭 건수는 그대로(기존 탭 동작 유지)
    expect(attr(html, "all", "data-desk-cat-count")).toBe("3");
    expect(attr(html, "macro", "data-desk-cat-count")).toBe("1");
  });

  it("군사동향 탭을 열면 분류된 시그널 목록이 선다", () => {
    const html = desk({ initialSignalCategory: "mil" });
    expect(html).toMatch(/data-desk-cat-tab="mil"[^>]*aria-selected="true"|aria-selected="true"[^>]*data-desk-cat-tab="mil"/);
    expect(html).toContain("data-desk-mil-list");
    expect(html).toContain("data-desk-mil-row=\"mil-carrier\"");
    expect(html).toContain("US carrier strike group deploys to Strait of Hormuz after vessel seizure");
    expect(html).toContain("data-desk-mil-row=\"mil-exercise\"");
    expect(html).toContain("China closes Taiwan Strait for live-fire military exercise");
    // 잡음은 목록에 없다
    expect(html).not.toContain("data-desk-mil-row=\"macro-rates\"");
    expect(html).not.toContain("data-desk-mil-row=\"noise-election\"");
  });

  it("관측이 없으면 솔직한 빈 상태를 보여 준다(가짜 경보 없음)", () => {
    const html = desk({ initialSignalCategory: "mil" });
    expect(html).toContain("data-desk-mil-observer");
    expect(html).toContain("data-desk-mil-observer-empty");
    expect(html).toContain("지금은 관측된 훈련 연장·다중 축 수렴 없음");
    expect(html).not.toContain("data-desk-mil-observer-row");
  });

  it("관측이 있으면 탭 맨 위에 제목·축·중립 문구를 띄운다", () => {
    const html = desk({ initialSignalCategory: "mil", observations: [observation] });
    expect(html).toContain("data-desk-mil-observer-row=\"conv:1.0:2.0\"");
    expect(html).toContain("훈련 연장 · 다중 축 수렴 관측");
    expect(html).toContain("단정하지 않습니다");
    expect(html).not.toContain("data-desk-mil-observer-empty");
  });

  it("영어 화면에서는 탭 이름과 빈 상태가 영어다", () => {
    const html = desk({ lang: "en", initialSignalCategory: "mil", list: [] });
    expect(html).toContain("Mil. Moves");
    expect(html).toContain("No exercise extension or multi-axis convergence observed right now");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
