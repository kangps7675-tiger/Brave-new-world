import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ComponentType, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  IntelNewsSheet,
  NewsStreamProvider,
  OriginalArticlePanel,
  OriginalReferenceLibrary,
  type OriginalReaderTarget,
} from "@/components/BottomIntelStack";
import { LocaleProvider } from "@/contexts/LocaleContext";
import {
  ORIGINAL_REFERENCES,
  ORIGINAL_REFERENCE_KIND_LABEL,
  originalReferenceKindsPresent,
} from "@/data/originalReferences";

/**
 * 하단 서랍 「원문」 탭 (2026-12-27, 필성: 「속보원문이 아니라 심층원문인데 참고문헌 느낌」).
 *
 *  - originalTarget === null(탭을 직접 열었다): 심층 1차 원문 · 참고문헌 목록 — [1] 번호 · 발행기관 ·
 *    날짜 · 문서 제목 · 유형 태그 · 「원문 열기 ↗」. 유형별 섹션 헤더 + 건수 배지, 상단 유형 필터 칩.
 *  - originalTarget 이 넘어왔다(노트 보고서 → 「하단에서 원문 보기」): 기존 기사 1건 원문 뷰어 +
 *    「← 참고문헌 목록」 복귀 버튼.
 *  - 받은 자료가 0건일 때만 정직한 빈 상태.
 */

/** LocaleProvider 는 children 을 props 타입에 두고 있어서, createElement 세 번째 인자로 넘기도록 타입만 맞춘다 */
const LocaleWrapper = LocaleProvider as unknown as ComponentType<{ lang: "ko" | "en"; children?: ReactNode }>;

const TARGET: OriginalReaderTarget = {
  id: "flash-note-1",
  title: "이란, 호르무즈 해협 유조선 통항 봉쇄",
  titleOriginal: "Iran closes Strait of Hormuz to tankers",
  bodyOriginal: "The navy said it blocked tanker traffic through the strait.",
  bodyKo: null,
  source: "Reuters",
  at: Date.parse("2026-12-26T06:00:00Z"),
  url: "https://example.com/hormuz",
};

function visibleText(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

function renderPanel(
  target: OriginalReaderTarget | null,
  opts: {
    lang?: "ko" | "en";
    references?: typeof ORIGINAL_REFERENCES;
    onBackToList?: () => void;
  } = {},
): string {
  const lang = opts.lang ?? "ko";
  const panel = createElement(OriginalArticlePanel, {
    target,
    lang,
    references: opts.references,
    onBackToList: opts.onBackToList,
  });
  const tree =
    lang === "en"
      ? createElement(LocaleWrapper, { lang: "en" }, panel)
      : panel;
  return renderToStaticMarkup(tree);
}

function renderLibrary(opts: {
  lang?: "ko" | "en";
  items?: typeof ORIGINAL_REFERENCES;
  initialKind?: Parameters<typeof OriginalReferenceLibrary>[0]["initialKind"];
} = {}): string {
  const lang = opts.lang ?? "ko";
  const lib = createElement(OriginalReferenceLibrary, {
    lang,
    items: opts.items,
    initialKind: opts.initialKind,
  });
  const tree = lang === "en" ? createElement(LocaleWrapper, { lang: "en" }, lib) : lib;
  return renderToStaticMarkup(tree);
}

describe("하단 「원문」 탭 — 직접 열면 심층 1차 원문 · 참고문헌 목록", () => {
  it("originalTarget 이 없으면 참고문헌 목록이 뜬다 — 옛 빈 안내문이 아니다", () => {
    const html = renderPanel(null);
    expect(html).toContain("data-intel-refs");
    expect(html).not.toContain("data-intel-original-empty");
    expect(visibleText(html)).toContain("심층 1차 원문 · 참고문헌");
    expect(visibleText(html)).not.toContain("노트 보고서에서 「하단에서 원문 보기」를 누르면");
  });

  it("[1] 번호 · 발행기관 · 날짜 · 문서 제목 · 유형 태그 · 「원문 열기 ↗」 링크를 갖춘 참고문헌 한 줄", () => {
    const html = renderPanel(null);
    const first = ORIGINAL_REFERENCES[0];
    expect(html).toContain(`data-intel-ref-id="${first.id}"`);
    expect(visibleText(html)).toContain("[1]");
    expect(html).toContain(first.publisherKo);
    expect(html).toContain(first.date!);
    expect(html).toContain(first.titleKo);
    expect(html).toContain(first.tagKo);
    // 원문 링크 — 새 탭으로만, flyTo 없음
    expect(html).toMatch(
      new RegExp(
        `<a[^>]*href="${first.url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*data-intel-ref-open`,
      ),
    );
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(visibleText(html)).toContain("원문 열기 ↗");
  });

  it("유형별 섹션 헤더 + 건수 배지 — 실제 데이터가 있는 갈래만 선다", () => {
    const html = renderPanel(null);
    const present = originalReferenceKindsPresent(ORIGINAL_REFERENCES);
    expect(present.map((p) => p.kind)).toEqual(["annual", "official", "intl", "research", "law"]);
    for (const { kind, count } of present) {
      const section = new RegExp(
        `data-intel-refs-section="${kind}"[\\s\\S]*?data-intel-refs-section-label[^>]*>\\s*${ORIGINAL_REFERENCE_KIND_LABEL[kind].ko}\\s*</h4>[\\s\\S]*?data-intel-refs-section-count[^>]*>\\s*${count}\\s*<`,
      );
      expect(section.test(html)).toBe(true);
      // 그 유형의 번호는 그 섹션 안에 count 개
      const start = html.indexOf(`data-intel-refs-section="${kind}"`);
      const nextStart = html.indexOf("data-intel-refs-section=", start + 1);
      const body = nextStart === -1 ? html.slice(start) : html.slice(start, nextStart);
      expect((body.match(/data-intel-ref-id=/g) ?? []).length).toBe(count);
    }
  });

  it("상단 유형 필터 칩 — 전체 + 실제 데이터가 있는 갈래만(빈 갈래는 숨김)", () => {
    const html = renderPanel(null);
    expect(html).toContain('data-intel-refs-filter="all"');
    expect(html).toMatch(/data-intel-refs-filter="all"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-intel-refs-filter="all"/);
    for (const { kind, count } of originalReferenceKindsPresent(ORIGINAL_REFERENCES)) {
      expect(html).toContain(`data-intel-refs-filter="${kind}"`);
      const chip = new RegExp(`data-intel-refs-filter="${kind}"[^>]*>\\s*${ORIGINAL_REFERENCE_KIND_LABEL[kind].ko}\\s*<span[^>]*>${count}<`);
      expect(chip.test(html)).toBe(true);
    }

    // 연례보고서·법령만 넘기면 정부·국방 공식 문서·국제기구·싱크탱크 칩과 섹션이 사라진다
    const subset = ORIGINAL_REFERENCES.filter((r) => r.kind === "annual" || r.kind === "law");
    const subsetHtml = renderLibrary({ items: subset });
    expect(subsetHtml).toContain('data-intel-refs-filter="annual"');
    expect(subsetHtml).toContain('data-intel-refs-filter="law"');
    expect(subsetHtml).not.toContain('data-intel-refs-filter="official"');
    expect(subsetHtml).not.toContain('data-intel-refs-filter="intl"');
    expect(subsetHtml).not.toContain('data-intel-refs-filter="research"');
    expect(subsetHtml).not.toContain('data-intel-refs-section="official"');
  });

  it("필터를 고르면 그 갈래만 보이지만 번호([n])는 카탈로그 순번 그대로다", () => {
    const html = renderLibrary({ initialKind: "law" });
    expect(html).toContain('data-intel-refs-kind="law"');
    expect(html).toContain('data-intel-refs-section="law"');
    expect(html).not.toContain('data-intel-refs-section="annual"');
    expect(html).not.toContain('data-intel-refs-section="research"');
    const treaty = ORIGINAL_REFERENCES.find((r) => r.kind === "law" && r.tagKo === "조약")!;
    expect(Math.floor(treaty.n)).toBeGreaterThan(1);
    expect(visibleText(html)).toContain(`[${treaty.n}]`);
    expect(html).toMatch(/data-intel-refs-filter="law"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-intel-refs-filter="law"/);
  });

  it("받아 둔 참고문헌이 0건일 때만 정직한 빈 상태를 보여 준다", () => {
    const html = renderPanel(null, { references: [] });
    expect(html).toContain("data-intel-refs-empty");
    expect(visibleText(html)).toContain("아직 등록된 1차 원문이 없습니다.");
    expect(html).not.toContain("data-intel-refs-section");
    expect(html).not.toContain("data-intel-refs-filter");
  });

  it("영문 화면(en)은 영문 제목·유형·링크 문구로 그린다", () => {
    const html = renderPanel(null, { lang: "en" });
    const text = visibleText(html);
    expect(text).toContain("Deep primary sources · references");
    expect(text).toContain("Annual reports");
    expect(text).toContain("Government · defense documents");
    expect(text).toContain("Open original ↗");
    expect(text).toContain(ORIGINAL_REFERENCES[0].titleEn);
  });
});

describe("하단 「원문」 탭 — 노트 보고서 → 「하단에서 원문 보기」 기존 동선 회귀", () => {
  it("originalTarget 이 직접 넘어오면 기존 기사 1건 원문 뷰어 + 「← 참고문헌 목록」 복귀 버튼", () => {
    const html = renderPanel(TARGET);
    expect(html).toContain("data-intel-original");
    expect(html).not.toContain("data-intel-refs");
    expect(html).toContain("data-intel-original-source");
    expect(visibleText(html)).toContain("Reuters");
    expect(visibleText(html)).toContain("Iran closes Strait of Hormuz to tankers");
    expect(visibleText(html)).toContain("The navy said it blocked tanker traffic through the strait.");
    expect(html).toContain("data-intel-original-open");
    expect(html).toContain('href="https://example.com/hormuz"');
    expect(visibleText(html)).toContain("원문 기사 열기 ↗");
    // 복귀 버튼 — 누르면 원문 한 건을 비워 참고문헌 목록으로 돌아간다
    expect(html).toContain("data-intel-original-back");
    expect(visibleText(html)).toContain("← 참고문헌 목록");
  });

  it("복귀 버튼은 onBackToList 를 부르고, 상위는 originalTarget 을 비워 목록으로 돌아간다", () => {
    const called: number[] = [];
    renderPanel(TARGET, { onBackToList: () => called.push(1) });
    expect(called).toEqual([]); // 렌더만으로는 부르지 않는다
    const source = readFileSync(join(__dirname, "BottomIntelStack.tsx"), "utf8");
    expect(source).toContain("onBackToList={() => setOriginalTarget(null)}");
    expect(source).toContain('onClick={() => onBackToList?.()}');
    // 「원문」 탭을 직접 누르면 참고문헌 목록부터 — 원문 한 건은 노트 보고서에서만 열린다
    expect(source).toContain('if (next === "original") setOriginalTarget(null);');
  });

  it("원문 탭을 직접 열어도(originalTarget null) 같은 패널이 참고문헌 목록으로 전환된다", () => {
    // 같은 자리에 같은 컴포넌트 — target 만 비면 목록이다
    const viewer = renderPanel(TARGET);
    const list = renderPanel(null);
    expect(viewer).toContain("data-intel-original");
    expect(list).toContain("data-intel-refs");
  });
});

describe("하단 서랍 「원문」 탭 진입 — IntelNewsSheet", () => {
  it("initialIntelTab=\"original\" 이면 시트 안에 참고문헌 목록이 보인다", () => {
    const html = renderToStaticMarkup(
      createElement(
        NewsStreamProvider,
        {
          visible: false,
          theaterFilter: "all",
          onTheaterFilterChange: () => undefined,
          extraFeedEntries: [],
        },
        createElement(IntelNewsSheet, {
          open: true,
          onClose: () => undefined,
          initialIntelTab: "original",
        }),
      ),
    );
    expect(html).toContain('data-intel-primary-tab="original"');
    expect(html).toContain("data-intel-refs");
    expect(visibleText(html)).toContain("심층 1차 원문 · 참고문헌");
    expect(html).not.toContain("data-intel-original-empty");
  });
});
