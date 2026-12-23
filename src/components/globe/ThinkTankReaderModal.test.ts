import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  parseBodyResponse,
  parseTranslationResponse,
  publishedLabel,
  ThinkTankReaderSheet,
  type ThinkTankBodyState,
  type ThinkTankTranslationState,
} from "./ThinkTankReaderModal";
import type { ThinkTankReaderTarget } from "@/lib/thinkTankReaderStore";

const target: ThinkTankReaderTarget = {
  title: "North Korea's Conventional Weapons Modernization: Implications for Its Nuclear Posture",
  url: "https://www.38north.org/2026/12/nk-posture/",
  org: "38 North (Stimson Center)",
  publishedAt: "2026-12-18T09:00:00.000Z",
  summary: "The 2026 party congress is expected to set the next five-year defense plan.",
};

const ready: ThinkTankBodyState = {
  kind: "ready",
  paragraphs: ["First paragraph of the original analysis.", "Second paragraph of the original analysis."],
  words: 1_200,
};

function render(
  body: ThinkTankBodyState,
  lang: "ko" | "en" = "ko",
  over: Partial<ThinkTankReaderTarget> = {},
  translation: ThinkTankTranslationState | null = null,
): string {
  return renderToStaticMarkup(
    createElement(ThinkTankReaderSheet, {
      lang,
      target: { ...target, ...over },
      body,
      translation,
      onClose: () => {},
    }),
  );
}

const koTranslation: ThinkTankTranslationState = {
  status: "ok",
  title: "북한 재래식 무기 현대화가 핵 태도에 주는 의미",
  paragraphs: ["현대화가 핵 태도에 주는 의미를 다룬 첫 문단입니다.", "두 번째 문단의 한국어 번역입니다."],
};

describe("싱크탱크 양피지 리더 창", () => {
  it("불러온 문단을 양피지 창 안에 그대로 찍고, 기관·제목·시각·원문 링크를 단다", () => {
    const html = render(ready);
    expect(html).toContain("data-thinktank-reader");
    expect(html).toContain("z-[1000]");
    expect(html).toContain("#F5EFE4");
    expect(html).toContain("#F1E8D5");
    expect(html).toContain("THINK TANK READER //");
    expect(html).toContain("data-thinktank-reader-org");
    expect(html).toContain("38 North (Stimson Center)");
    expect(html).toContain("2026-12-18 09:00 UTC");
    expect(html).toContain("data-thinktank-reader-title");
    expect(html).toContain("North Korea&#x27;s Conventional Weapons Modernization");
    expect(html).toContain("data-thinktank-reader-body");
    expect(html).toContain("First paragraph of the original analysis.");
    expect(html).toContain("Second paragraph of the original analysis.");
    expect(html).toContain("2문단");
    expect(html).toContain('href="https://www.38north.org/2026/12/nk-posture/"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("원문 열기 ↗");
    expect(html).not.toContain("data-thinktank-reader-fallback");
    expect(html).not.toContain("원문 본문을 직접 불러오지 못했습니다");
  });

  it("본문을 못 불러왔으면 지어내지 않고, 피드 요약과 솔직한 안내, 원문 열기를 보여 준다", () => {
    const html = render({ kind: "unavailable", reason: "host_not_allowed" });
    expect(html).toContain("data-thinktank-reader-fallback");
    expect(html).toContain("원문 본문을 직접 불러오지 못했습니다");
    expect(html).toContain("data-thinktank-reader-summary");
    expect(html).toContain("피드가 보낸 요약");
    expect(html).toContain("The 2026 party congress is expected to set the next five-year defense plan.");
    expect(html).toContain("data-thinktank-reader-open-link");
    expect(html).toContain("원문 열기 ↗");
    expect(html).not.toContain("data-thinktank-reader-body");
  });

  it("요약도 없으면 요약이 없다고 적는다", () => {
    const html = render({ kind: "unavailable", reason: "fetch_failed" }, "ko", { summary: null });
    expect(html).toContain("data-thinktank-reader-nosummary");
    expect(html).toContain("피드가 보낸 요약도 없습니다.");
    expect(html).not.toContain("data-thinktank-reader-summary");
  });

  it("불러오는 동안에는 불러오는 중이라고 적는다", () => {
    const html = render({ kind: "loading" });
    expect(html).toContain("data-thinktank-reader-loading");
    expect(html).toContain("원문 본문을 불러오는 중…");
    expect(html).not.toContain("data-thinktank-reader-body");
    expect(html).not.toContain("data-thinktank-reader-fallback");
  });

  it("영어 화면에는 한국어가 새지 않는다", () => {
    const readyEn = render(ready, "en");
    expect(readyEn).toContain("THINK TANK READER // ANALYSIS");
    expect(readyEn).toContain("2 paragraphs");
    expect(readyEn).toContain("OPEN ORIGINAL ↗");
    expect(readyEn).not.toMatch(/[\uac00-\ud7a3]/);

    const fallbackEn = render({ kind: "unavailable", reason: "host_not_allowed" }, "en");
    expect(fallbackEn).toContain("Could not load the original text");
    expect(fallbackEn).toContain("Summary from the feed");
    expect(fallbackEn).not.toMatch(/[\uac00-\ud7a3]/);

    const loadingEn = render({ kind: "loading" }, "en");
    expect(loadingEn).toContain("Loading the original text…");
    expect(loadingEn).not.toMatch(/[\uac00-\ud7a3]/);
  });

  it("한국어 화면에는 번역 보기·원문 보기 토글을 두고 번역 보기가 기본이다", () => {
    const html = render(ready);
    expect(html).toContain("data-thinktank-reader-view-toggle");
    expect(html).toContain('data-thinktank-reader-view="translated"');
    expect(html).toContain('data-thinktank-reader-view="original"');
    expect(html).toContain("번역 보기");
    expect(html).toContain("원문 보기");
    // 서버 첫 렌더에서는 번역이 오기 전이라 원문을 보여 주고, 번역 보기 단추가 눌린 상태다
    expect(html).toMatch(/data-thinktank-reader-view="translated"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-thinktank-reader-view="translated"/);
    expect(html).toContain("data-thinktank-reader-translation-hint");
    expect(html).toContain("번역 중…");
  });

  it("번역이 오면 한국어 제목·문단을 먼저 보여 주고 자동 번역 안내를 단다", () => {
    const html = render(ready, "ko", {}, koTranslation);
    expect(html).toContain("data-thinktank-reader-view-mode=\"translated\"");
    expect(html).toContain("북한 재래식 무기 현대화가 핵 태도에 주는 의미");
    expect(html).toContain("현대화가 핵 태도에 주는 의미를 다룬 첫 문단입니다.");
    expect(html).toContain("두 번째 문단의 한국어 번역입니다.");
    expect(html).not.toContain("First paragraph of the original analysis.");
    expect(html).toContain("자동 번역 · 원문은 원문 보기");
    expect(html).toMatch(/aria-pressed="true"[^>]*data-thinktank-reader-view="translated"|data-thinktank-reader-view="translated"[^>]*aria-pressed="true"/);
  });

  it("부분 번역이면 번역된 문단만 한국어로, 나머지는 원문으로 보여 준다", () => {
    const html = render(ready, "ko", {}, {
      status: "partial",
      title: "부분 번역된 제목",
      paragraphs: ["첫 문단만 번역했습니다.", null],
    });
    expect(html).toContain("부분 번역된 제목");
    expect(html).toContain("첫 문단만 번역했습니다.");
    expect(html).toContain("Second paragraph of the original analysis.");
    expect(html).toContain("일부 문단만 번역했습니다 · 나머지는 원문");
  });

  it("번역을 못 가져오면 원문을 그대로 두고 안내만 붙인다", () => {
    const html = render(ready, "ko", {}, { status: "failed", title: null, paragraphs: [] });
    expect(html).toContain("North Korea&#x27;s Conventional Weapons Modernization");
    expect(html).toContain("First paragraph of the original analysis.");
    expect(html).toContain("번역을 가져오지 못해 원문을 보여 줍니다");
    expect(html).not.toContain("자동 번역 · 원문은 원문 보기");
  });

  it("본문을 못 불러온 경우에도 한국어 제목이 있으면 번역 제목을 보여 준다", () => {
    const html = render({ kind: "unavailable", reason: "host_not_allowed" }, "ko", {}, {
      status: "ok",
      title: "번역된 제목만 있는 경우",
      paragraphs: [],
    });
    expect(html).toContain("번역된 제목만 있는 경우");
    expect(html).toContain("data-thinktank-reader-fallback");
    expect(html).toContain("data-thinktank-reader-view-toggle");
  });

  it("http(s)가 아닌 주소는 원문 링크로 그리지 않는다", () => {
    for (const bad of ["", "javascript:alert(1)", "data:text/html,hi", "/relative"]) {
      const html = render({ kind: "unavailable", reason: null }, "ko", { url: bad });
      expect(html).not.toContain("data-thinktank-reader-source-link");
      expect(html).not.toContain("data-thinktank-reader-open-link");
      expect(html).not.toContain("javascript:");
      expect(html).not.toContain("원문 열기 ↗");
    }
  });
  it("영어 화면에는 번역 토글도 한국어도 없다", () => {
    const html = render(ready, "en", {}, koTranslation);
    expect(html).not.toContain("data-thinktank-reader-view-toggle");
    expect(html).not.toContain("번역 보기");
    expect(html).not.toContain("원문 보기");
    expect(html).not.toContain("북한 재래식 무기 현대화");
    expect(html).toContain("First paragraph of the original analysis.");
    expect(html).not.toMatch(/[\uac00-\ud7a3]/);
  });
});

describe("리더 응답 해석", () => {
  it("문단이 있으면 ready로, 비었거나 실패면 unavailable로 바꾼다", () => {
    expect(parseBodyResponse({ paragraphs: [" One ", "  ", "Two"], words: 12 })).toEqual({
      kind: "ready",
      paragraphs: ["One", "Two"],
      words: 12,
    });
    expect(parseBodyResponse({ paragraphs: [], usable: false, words: 0 })).toEqual({
      kind: "unavailable",
      reason: null,
    });
    expect(parseBodyResponse({ error: "host_not_allowed" })).toEqual({
      kind: "unavailable",
      reason: "host_not_allowed",
    });
    expect(parseBodyResponse({ url: "https://x.org/a", usable: false, error: "timeout" })).toEqual({
      kind: "unavailable",
      reason: "timeout",
    });
    expect(parseBodyResponse(null)).toEqual({ kind: "unavailable", reason: null });
  });

  it("발행 시각을 UTC 한 줄로 찍고, 못 읽으면 빈 문자열이다", () => {
    expect(publishedLabel("2026-12-18T09:00:00.000Z")).toBe("2026-12-18 09:00 UTC");
    expect(publishedLabel(Date.UTC(2026, 11, 18, 9, 0))).toBe("2026-12-18 09:00 UTC");
    expect(publishedLabel("")).toBe("");
    expect(publishedLabel(null)).toBe("");
    expect(publishedLabel("2026-12-18")).toBe("2026-12-18 00:00 UTC");
  });

  it("번역 응답에서 번역 칸만 꺼내고, 없거나 깨졌으면 null이다", () => {
    expect(
      parseTranslationResponse({
        translation: { lang: "ko", status: "ok", title: " 번역 제목 ", paragraphs: [" 첫 문단 ", "", null] },
      }),
    ).toEqual({ status: "ok", title: "번역 제목", paragraphs: ["첫 문단", null, null] });
    expect(parseTranslationResponse({ translation: { status: "partial", title: null, paragraphs: [null] } })).toEqual({
      status: "partial",
      title: null,
      paragraphs: [null],
    });
    expect(parseTranslationResponse({ translation: { status: "weird", paragraphs: [] } })).toEqual({
      status: "failed",
      title: null,
      paragraphs: [],
    });
    expect(parseTranslationResponse({ paragraphs: ["x"] })).toBeNull();
    expect(parseTranslationResponse(null)).toBeNull();
  });
});
