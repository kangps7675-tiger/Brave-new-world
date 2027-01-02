import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FourAxisConvergenceCard } from "./FourAxisConvergenceCard";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import type { NewsStreamItem } from "@/lib/news/types";
import type { ConvergenceSpotlightTarget } from "@/lib/convergenceSpotlight";

const NOW = Date.parse("2027-01-01T18:00:00.000Z");

const UK_SUMMARY =
  "Updated information that UK staff have been temporarily withdrawn from Iran due to the security situation. Our embassy continues to operate remotely. We continue to advise against all travel to Iran.";

const ADVISORY: TravelAdvisoryItem = {
  id: "uk-fcdo:https-www-gov-uk-foreign-travel-advice-iran",
  source: "uk-fcdo",
  agencyKo: "영국 외무·연방·개발부(FCDO)",
  agencyEn: "UK Foreign, Commonwealth & Development Office",
  country: "Iran",
  title: "Iran",
  summary: UK_SUMMARY,
  url: "https://www.gov.uk/foreign-travel-advice/iran",
  publishedAt: "2027-01-01T17:05:51.000Z",
  publishedAtMs: Date.parse("2027-01-01T17:05:51.000Z"),
  publishedPrecision: "datetime",
  level: 4,
  levelLabelKo: "여행 금지",
  levelLabelEn: "Do not travel",
  severity: "evacuation_or_departure",
  escalated: true,
  urgent: true,
  matchedTerms: ["staff withdrawn", "operate remotely"],
};

function news(id: string, publisher: string, pubDate: string): NewsStreamItem {
  return {
    id,
    title: "Missile strikes reported near Tehran",
    link: `https://example.com/${id}`,
    source: publisher,
    publisher,
    pubDate,
    theater: "middle-east",
    trustTier: 1,
  };
}

const ALERT: ConvergenceSpotlightTarget = {
  id: "tc-1",
  at: Date.parse("2027-01-01T17:00:00.000Z"),
  lat: 32.0,
  lng: 53.0,
  flashpointId: "fp-test",
  nameKo: "페르시아만",
  nameEn: "Persian Gulf",
  tier: "critical",
  axisCount: 4,
  axesKo: ["항공", "UKMTO"],
  axesEn: ["Air", "UKMTO"],
  titleKo: "[페르시아만 · 수렴 경보] 4개 독립 축 동시 이상",
  titleEn: "[Persian Gulf · Convergence alert] 4 independent axes",
  factKo: "",
  factEn: "",
};

function render(over: Partial<Parameters<typeof FourAxisConvergenceCard>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(FourAxisConvergenceCard, {
      now: NOW,
      lang: "ko" as const,
      travelAdvisories: [],
      newsItems: [],
      convergenceAlerts: [],
      ...over,
    }),
  );
}

describe("FourAxisConvergenceCard — SSR", () => {
  it("자료가 없으면 지어내지 않고 NONE + 빈 상태로 선다", () => {
    const html = render();
    expect(html).toContain("data-four-axis-ladder");
    expect(html).toContain('data-four-axis-top-stage="NONE"');
    expect(html).toContain("data-four-axis-empty");
    expect(html).toContain("독립 선행 신호 수렴 단계 (예측·확정 아님)");
  });

  it("영국 대사관 철수 하나만으로도 단일 고위험 WATCH가 서고 근거가 붙는다", () => {
    const html = render({ travelAdvisories: [ADVISORY] });
    expect(html).toContain('data-four-axis-top-stage="WATCH"');
    expect(html).toContain('data-four-axis-single-high-risk="true"');
    expect(html).toContain('data-four-axis-axis-state="diplomatic" data-four-axis-axis-on="true"');
    expect(html).toContain("2027-01-01T17:05:51.000Z");
    expect(html).toContain("gov.uk");
    expect(html).toContain("단일 고위험");
  });

  it("외교(철수) + 다매체 보도 + 좌표 있는 수렴 경보 → 3축 IMMINENT", () => {
    const html = render({
      travelAdvisories: [ADVISORY],
      newsItems: [
        news("n1", "Reuters", "2027-01-01T16:30:00.000Z"),
        news("n2", "The New York Times", "2027-01-01T17:30:00.000Z"),
      ],
      convergenceAlerts: [ALERT],
    });
    expect(html).toContain('data-four-axis-top-stage="IMMINENT"');
    expect(html).toContain('data-four-axis-cluster');
    expect(html).toContain('data-four-axis-stage="IMMINENT"');
    expect(html).toContain("3/4 축");
    expect(html).toContain("n30e050");
  });

  it("영어 모드에는 한글이 없다", () => {
    const html = render({
      lang: "en",
      travelAdvisories: [ADVISORY],
      newsItems: [news("n1", "Reuters", "2027-01-01T16:30:00.000Z"), news("n2", "Axios", "2027-01-01T17:30:00.000Z")],
      convergenceAlerts: [ALERT],
    });
    expect(html).toContain("FOUR-AXIS CONVERGENCE LADDER");
    expect(html).toContain("Independent precursor convergence stage");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("카드는 새 네트워크 호출을 하지 않고, 조기 징후 패널이 카드를 그린다", () => {
    const card = readFileSync(new URL("./FourAxisConvergenceCard.tsx", import.meta.url), "utf8");
    expect(card).not.toMatch(/\bfetch\s*\(/);
    expect(card).not.toContain("/api/");
    const live = readFileSync(new URL("../../lib/fourAxisLiveView.ts", import.meta.url), "utf8");
    expect(live).not.toMatch(/\bfetch\s*\(/);
    expect(live).not.toContain("/api/");
    const panel = readFileSync(new URL("./UnifiedPreEventTimelinePanel.tsx", import.meta.url), "utf8");
    expect(panel).toContain('import { FourAxisConvergenceCard }');
    expect(panel).toContain("<FourAxisConvergenceCard");
  });
});
