import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { IntelWatch } from "@/components/intel/useIntelWatch";
import { IntelBriefingPanel } from "@/components/intel/IntelBriefingPanel";
import { SituationSummaryBar } from "@/components/intel/SituationSummaryBar";
import { MajorScheduleDesk } from "@/components/globe/MajorScheduleDesk";
import { orderedSchedules } from "@/lib/majorSchedule";
import { summarizeSituations } from "@/lib/intel/situationSummary";
import { assessTheaters, type WarningSignal } from "@/lib/intel/theaterWarnings";

/**
 * 정보 브리핑 판과 상황 요약 바가 그려지는지, 근거·출처와 규칙 문구가 보이는지 본다.
 * 세계 긴장도 같은 숫자 하나로 묶는 표시는 요약 바에 없어야 한다.
 */

const H = 3_600_000;
const NOW = Date.UTC(2026, 11, 11, 3);

function sig(partial: Partial<WarningSignal> & Pick<WarningSignal, "id" | "at" | "level">): WarningSignal {
  return {
    theater: "middle-east",
    title: `${partial.id} 보도`,
    kind: "conventional",
    label: { ko: "국지 교전", en: "Local engagement" },
    independentCount: 2,
    sources: ["Reuters", "AP"],
    docs: [],
    ...partial,
  };
}

function watchFixture(): IntelWatch {
  const signals = [
    sig({ id: "clash", at: NOW - 2 * H, level: 2 }),
    sig({ id: "rumor", at: NOW - H, level: 3, independentCount: 1, sources: ["X"] }),
  ];
  const cases = [
    { id: "clash", title: "clash 보도", at: NOW - 2 * H, verdict: "confirmed" as const, kind: "conventional" as const, level: 2 as const, theater: "middle-east" as const },
  ];
  return {
    cases,
    theaters: assessTheaters(signals, NOW),
    summary: summarizeSituations(cases, NOW - 5 * H),
    watchSignals: [],
    agenda: [],
    baseline: NOW - 5 * H,
    verdictChanges: [],
    theaterChanges: [],
    navalFailed: false,
    exercisesFailed: false,
    now: NOW,
  };
}

describe("정보 브리핑 판", () => {
  it("징후 평가는 근거·출처·미확인 징후·규칙을 함께 보인다", () => {
    const html = renderToStaticMarkup(createElement(IntelBriefingPanel, { watch: watchFixture(), en: false }));
    expect(html).toContain("징후 평가");
    expect(html).toContain("clash 보도");
    expect(html).toContain("Reuters");
    expect(html).toContain("미확인 징후");
    expect(html).toContain("48시간");
    expect(html).toContain("예측이 아닙니다");
  });

  it("이번 주 일정 탭이 이후 선거·당대회까지 한곳에 모은다", () => {
    const later = orderedSchedules(NOW);
    const html = renderToStaticMarkup(
      createElement(IntelBriefingPanel, { watch: watchFixture(), en: false, initialTab: "agenda" }),
    );
    if (later.length > 0) {
      expect(html).toContain("data-intel-later-schedules");
      expect(html).toContain(later[0]!.titleKo);
    }
  });

  it("영어 화면도 그려진다", () => {
    const html = renderToStaticMarkup(createElement(IntelBriefingPanel, { watch: watchFixture(), en: true }));
    expect(html).toContain("Reuters");
  });
});

describe("상황 요약 바", () => {
  it("단계별 건수와 새로 확인된 건수를 보이고 세계 긴장도 숫자는 없다", () => {
    const html = renderToStaticMarkup(
      createElement(SituationSummaryBar, { watch: watchFixture(), en: false, updatedAt: NOW }),
    );
    expect(html).toContain("국지 교전");
    expect(html).toContain("새로 확인 1건");
    expect(html).not.toContain("긴장도");
  });
});

describe("분기점·헌법 쪽지", () => {
  it("선거·당대회 날짜를 따로 싣지 않는다", () => {
    const html = renderToStaticMarkup(createElement(MajorScheduleDesk, { lang: "ko", variant: "note", now: NOW }));
    expect(html).toContain("분기점·헌법");
    expect(html).not.toContain("정치일정");
  });
});
