import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BreakingFlashParchment } from "@/components/BreakingFlashParchment";
import type { BreakingFlashBriefing } from "@/lib/news/breakingFlash";

const briefing: BreakingFlashBriefing = {
  id: "liveua:1",
  title: "Situation flash\nStrike near depot",
  paragraphs: [
    "General Staff reports clashes https://example.com/b",
    "본문 주소 https://example.com/c 입니다",
  ],
  link: "https://example.com/story",
  mode: "conflict",
  theater: "russia-ukraine",
  sourceAttribution: "출처: Liveuamap · 보도 약 5분 전",
  dispatchBed: "dark",
  flashSource: "liveuamap",
  verdict: {
    verdict: "likely",
    independentCount: 1,
    sources: ["Liveuamap"],
    partyOnly: false,
  } as BreakingFlashBriefing["verdict"],
};

function html(lang: "ko" | "en") {
  return renderToStaticMarkup(
    createElement(BreakingFlashParchment, { briefing, lang, onDismiss: () => {} }),
  );
}

describe("속보 양피지 — 생 URL 제거와 원문 열기 버튼", () => {
  it("본문·제목의 URL을 글자로 띄우지 않고, 매체명과 「원문 열기」 버튼을 둔다", () => {
    const out = html("ko");
    expect(out).not.toContain("example.com/b");
    expect(out).not.toContain("example.com/c");
    expect(out).toContain("Strike near depot");
    expect(out).toContain("출처: Liveuamap");
    expect(out).toContain("원문 열기");
    expect(out).toContain('data-parchment-source-button="breaking"');
    expect(out).toContain('href="https://example.com/story"');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it("영어 양피지는 Open Source 버튼", () => {
    const out = html("en");
    expect(out).not.toContain("example.com/b");
    expect(out).toContain("Open Source");
  });

  it("속보 양피지 맨 위, 본문보다 먼저 CIA ACH 3가설 대조 표를 싣는다", () => {
    const out = html("ko");
    expect(out).toContain("data-ach-matrix");
    expect(out).toContain('data-ach-basis="rule"');
    expect(out).toContain("CIA ACH · 경쟁가설 3안 대조");
    expect(out).toContain("확률 예측 아님 · 관측 팩트 기준 가설 대조");
    expect(out).toContain('data-ach-hypothesis="A"');
    expect(out).toContain('data-ach-hypothesis="B"');
    expect(out).toContain('data-ach-hypothesis="C"');
    expect(out).toContain("가설 A · 실제 군사 확전");
    expect(out).toContain("가설 B · 우발 사고 · 정례 훈련 · 방어 대응");
    expect(out).toContain("가설 C · 협상 지렛대 · 심리전 압박");
    expect(out).toContain("현재 관측");
    expect(out).toContain("미관측 · 반박");
    // ACH 표가 본문 첫 단락보다 위에 선다
    expect(out.indexOf("data-ach-matrix")).toBeGreaterThan(-1);
    expect(out.indexOf("data-ach-matrix")).toBeLessThan(out.indexOf("General Staff reports clashes"));
  });

  it("영어 속보 양피지는 영어 ACH 줄을 쓴다", () => {
    const out = html("en");
    expect(out).toContain("CIA ACH · three competing hypotheses");
    expect(out).toContain("Not a probability forecast");
    expect(out).toContain("Hypothesis A · Actual military escalation");
  });
});
