import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BaselineChip, baselineChipText } from "@/components/globe/BaselineChip";
import type { SignalBaseline } from "@/lib/signalBaseline";

const OK: SignalBaseline = {
  status: "ok",
  multiple: 2.8,
  zScore: 3.1,
  mean: 0.06,
  median: 0.05,
  stdDev: 0.02,
  current: 0.17,
  sampleCount: 7,
  windowDays: 14,
  minSamples: 7,
  level: "extreme",
};

function html(baseline: unknown, lang: "ko" | "en" = "ko", variant: "terminal" | "paper" | "orange" = "terminal") {
  return renderToStaticMarkup(createElement(BaselineChip, { baseline, lang, variant }));
}

describe("BaselineChip", () => {
  it("ok 기준선은 배수·Z·창을 한 칩으로 그린다", () => {
    const out = html(OK);
    expect(out).toContain("평시 대비 ×2.8 · Z +3.1 · 14일 기준");
    expect(out).toContain('data-signal-baseline="extreme"');
    expect(html(OK, "en")).toContain("2.8× vs baseline · Z +3.1 · 14d baseline");
  });

  it("표본 부족은 숫자 없이 기준선 수집 중, 기준선 0은 표본 부족 · 미확인", () => {
    expect(html({ status: "collecting", sampleCount: 3, minSamples: 7, windowDays: 14 })).toContain(
      "기준선 수집 중 · 3/7일",
    );
    expect(html({ status: "insufficient", reason: "zero-baseline", sampleCount: 7, minSamples: 7, windowDays: 14 })).toContain(
      "표본 부족 · 미확인",
    );
  });

  it("없거나 깨진 값이면 아무것도 그리지 않는다", () => {
    expect(html(null)).toBe("");
    expect(html(undefined)).toBe("");
    expect(html({ status: "ok" })).toBe("");
    expect(baselineChipText(null, "ko")).toBeNull();
    expect(baselineChipText({ status: "collecting", sampleCount: 1, minSamples: 7, windowDays: 7 }, "en")).toBe(
      "Collecting baseline · 1/7d",
    );
  });
});
