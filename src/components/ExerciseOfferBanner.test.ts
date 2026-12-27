import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ExerciseOfferBanner, type ExerciseOffer } from "@/components/ExerciseOfferBanner";
import type { MilitaryExercise } from "@/lib/militaryExercises";

const offer = {
  key: "ex-banner",
  title: "Joint drill near the Taiwan Strait",
  exercise: { confidence: "announced" } as unknown as MilitaryExercise,
} satisfies ExerciseOffer;

function render(lang: "ko" | "en" = "ko"): string {
  return renderToStaticMarkup(
    createElement(ExerciseOfferBanner, { offer, lang, onDismiss: () => {} }),
  );
}

describe("ExerciseOfferBanner — 위쪽 가운데 군사 훈련 경보", () => {
  it("바탕이 불투명한 cv-layer라 뒤 지도가 비치지 않는다", () => {
    const html = render();
    expect(html).toContain("bg-cv-layer ");
    expect(html).not.toMatch(/bg-cv-layer\/\d/);
    expect(html).not.toMatch(/bg-\[#[0-9a-f]+\]\/\d/i);
    expect(html).not.toContain("backdrop-blur");
  });

  it("해상·공습 경보 배너와 같은 줄에 선다", () => {
    expect(render()).toContain("top-[calc(max(var(--hover-nav-height,4.5rem),3.5rem)+0.75rem)]");
  });

  it("제목과 닫기 단추를 언어에 맞게 보인다", () => {
    expect(render("ko")).toContain("군사 훈련 경보");
    expect(render("ko")).toContain("닫기");
    expect(render("en")).toContain("Military exercise");
    expect(render("en")).toContain("Hide");
  });
});
