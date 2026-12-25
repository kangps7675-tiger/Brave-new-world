import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MajorOobDrawer } from "@/components/globe/MajorOobDrawer";
import { US_CARRIERS_SEED } from "@/data/usCarriers";
import { FOREIGN_CARRIERS_SEED } from "@/data/foreignCarriers";
import { resolveFlagshipLinksForSite } from "@/lib/majorOobFlagshipLinks";
import type { ConvergenceObservation } from "@/lib/exerciseConvergenceWatch";

const assets = { usCarriers: US_CARRIERS_SEED, foreignCarriers: FOREIGN_CARRIERS_SEED };

function drawer(over: Partial<Parameters<typeof MajorOobDrawer>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(MajorOobDrawer, {
      lang: "ko",
      siteId: "us-yokosuka",
      nodeId: "us-7fleet",
      flagshipLinks: resolveFlagshipLinksForSite(["us-7fleet"], assets),
      activity: [],
      observations: [],
      onSelectNode: () => undefined,
      onFlyToHq: () => undefined,
      onFlyToFlagship: () => undefined,
      onClose: () => undefined,
      ...over,
    }),
  );
}

describe("전군 편제 드로어 (클릭 시 오른쪽 슬라이드 · 모바일 바텀 시트)", () => {
  it("선택한 지휘부·계층·연결 함정(공개 위치·기준일)·출처를 보여 준다", () => {
    const html = drawer();
    expect(html).toContain("data-major-oob-drawer=\"us-yokosuka\"");
    expect(html).toContain("data-major-oob-node=\"us-7fleet\"");
    expect(html).toContain("미 제7함대");
    expect(html).toContain("data-major-oob-hierarchy");
    // 계층: 국방부 → 해군부 → 태평양함대 → 제7함대
    expect(html).toContain("미국 국방부");
    expect(html).toContain("미 태평양함대");
    // 연결 함정: USS George Washington · 2026-12-21
    expect(html).toContain("USS George Washington");
    expect(html).toContain("2026-12-21");
    expect(html).toContain("Yokosuka");
    // 하위 지휘부 버튼과 출처 링크
    expect(html).toContain("data-major-oob-fly-flagship=\"cvn-73\"");
    expect(html).toContain("data-major-oob-sources");
    expect(html).toContain("https://en.wikipedia.org/wiki/United_States_Seventh_Fleet");
  });

  it("활성 동향이 없으면 솔직한 빈 상태를 렌더한다(가짜 동향 없음)", () => {
    const html = drawer();
    expect(html).toContain("data-major-oob-empty-activity");
    expect(html).toContain("최근 확인된 동향 없음");
    expect(html).toContain("data-major-oob-empty-observations");
    expect(html).toContain("관측된 훈련 연장·다중 축 수렴 없음");
  });

  it("동향과 관측이 있으면 제목·축 칩·중립 문구를 렌더한다", () => {
    const obs: ConvergenceObservation = {
      id: "conv:1:2",
      centerLat: 1,
      centerLng: 2,
      labelKo: "어떤 권역",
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
    const html = drawer({
      activity: [
        { itemId: "a1", title: "미 제7함대 전단 이동", at: Date.parse("2026-12-25T00:00:00Z"), place: "요코스카", matched: "7함대", kind: "naval" },
      ],
      observations: [obs],
    });
    expect(html).not.toContain("data-major-oob-empty-activity");
    expect(html).toContain("미 제7함대 전단 이동");
    expect(html).toContain("훈련 연장 · 다중 축 수렴 관측");
    expect(html).toContain("단정하지 않습니다");
    expect(html).toContain("항행경고");
  });

  it("연결 함정이 없으면 빈 상태 문구를 보여 주고 본부 이동 버튼은 남긴다", () => {
    const html = drawer({ siteId: "us-pentagon", nodeId: "us-dod", flagshipLinks: [] });
    expect(html).toContain("data-major-oob-no-flagship");
    expect(html).toContain("data-major-oob-fly-hq");
    expect(html).toContain("본부로 이동");
  });

  it("영어 화면에서 제목·문구가 영어로 나온다", () => {
    const html = drawer({ lang: "en" });
    expect(html).toContain("US Seventh Fleet");
    expect(html).toContain("No verified recent activity");
    expect(html).toContain("Fly to HQ");
  });

  it("데스크톱은 오른쪽 사이드, 모바일은 아래 시트이며 모션 줄이기를 지킨다", () => {
    const html = drawer();
    expect(html).toContain("md:right-0");
    expect(html).toContain("md:w-[400px]");
    expect(html).toContain("bottom-0");
    expect(html).toContain("rounded-t-lg");
    expect(html).toContain("motion-reduce:transition-none");
    expect(html).toContain("motion-reduce:transform-none");
    // 모바일 가로 넘침 방지 — 전체 폭 + 내부 스크롤
    expect(html).toContain("overflow-y-auto");
    expect(html).toContain("z-[600]");
  });
});
