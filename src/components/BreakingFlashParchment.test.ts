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
});
