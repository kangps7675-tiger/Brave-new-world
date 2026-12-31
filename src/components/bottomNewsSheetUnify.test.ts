import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IntelNewsSheet, NewsRow, NewsStreamProvider } from "@/components/BottomIntelStack";
import { sheetChipClass, sheetTabClass } from "@/components/bottomNewsSheetUi";
import type { NewsStreamItem } from "@/lib/news/types";

/**
 * 하단부 통일(2026-12-25, 필성 지시).
 * - 하단 뉴스창 탭·칩·기사 줄 단추는 한 톤(먹색 바탕·흰 글자 위계·앰버 한 점)으로 맞춘다.
 * - 기사 줄의 반응 단추(놀랐어요·흥미로워요·더 보고 싶어요)는 없앤다.
 * - 텔레그램 영상 탭과 동영상 탭 안의 텔레그램 영상 미리보기는 없앤다.
 * - 하단 뉴스창에서 연 인사이트 창은 목록을 덮지 않고 그 위에 겹쳐 뜨며 「← 목록」으로 돌아간다.
 */

const read = (rel: string) => readFileSync(join(__dirname, "..", rel), "utf8");

const item: NewsStreamItem = {
  id: "macro-1",
  title: "Fed holds rates steady",
  link: "https://example.com/macro-1",
  source: "Reuters",
  pubDate: "2026-12-21T08:30:00Z",
  theater: "global",
  trustTier: 1,
  summary: "Policy rate unchanged.",
};

function renderRow(): string {
  return renderToStaticMarkup(
    createElement(
      NewsStreamProvider,
      { visible: false, theaterFilter: "all", onTheaterFilterChange: () => undefined },
      createElement(NewsRow, {
        item,
        showOriginal: true,
        onOpenNewsInsight: () => undefined,
        onOpenNewsDossier: () => undefined,
      }),
    ),
  );
}

function renderSheet(): string {
  return renderToStaticMarkup(
    createElement(
      NewsStreamProvider,
      { visible: false, theaterFilter: "all", onTheaterFilterChange: () => undefined },
      createElement(IntelNewsSheet, { open: true, onClose: () => undefined, showTelegram: true, initialIntelTab: "signal" }),
    ),
  );
}

describe("하단 뉴스창 — 한 톤", () => {
  it("탭은 색을 바꾸지 않고 고른 탭만 앰버 밑줄을 단다", () => {
    expect(sheetTabClass(true)).toContain("border-amber-300");
    expect(sheetTabClass(false)).toContain("text-white/55");
    expect(sheetTabClass(false)).not.toMatch(/sky-|violet-|cyan-|fuchsia-|rose-/);
    expect(sheetChipClass(false)).not.toMatch(/sky-|emerald-/);
  });

  it("탭 줄에 하늘·보라·청록·자홍 같은 탭별 색이 남아 있지 않다", () => {
    const html = renderSheet();
    const tabs = html.slice(html.indexOf('id="intel-sheet-tabs"'));
    const tabBar = tabs.slice(0, tabs.indexOf("</div>"));
    expect(tabBar).not.toMatch(/bg-(sky|violet|cyan|fuchsia|rose|orange|red)-400\/20/);
    expect(tabBar).toContain("border-amber-300");
  });

  it("기사 줄의 인사이트·사건 파일·원문 단추가 같은 모양을 쓰고, 반응 단추는 없다", () => {
    const html = renderRow();
    expect(html).toContain("data-news-row-open-insight");
    expect(html).toContain("data-news-row-open-dossier");
    expect(html).toContain("data-news-row-open-original");
    for (const word of ["놀랐어요", "흥미로워요", "더 보고 싶어요"]) {
      expect(html).not.toContain(word);
    }
    expect(read("components/BottomIntelStack.tsx")).not.toContain("ArticleReactions");
  });
});

describe("텔레그램 영상 창 제거", () => {
  it("하단 뉴스창에 텔레그램 영상 탭이 없다(텔레그램 탭은 남는다)", () => {
    const html = renderSheet();
    expect(html).not.toContain("텔레그램 영상");
    expect(html).toContain("텔레그램");
    expect(read("components/BottomIntelStack.tsx")).not.toContain('"telegram-video"');
  });

  it("동영상 뉴스 탭에 텔레그램 영상 미리보기가 없다", () => {
    expect(read("components/VideoNewsPanel.tsx")).not.toContain("TelegramVideoPreviews");
  });
});

describe("하단 뉴스창에서 연 창은 목록으로 돌아간다", () => {
  const dashboard = read("components/GlobeDashboard.tsx");
  const actions = read("components/globe/hooks/useNewsInsightActions.ts");

  it("인사이트를 하단 뉴스창에서 열면 출처를 남기고 목록 시트를 접지 않는다", () => {
    expect(dashboard).toContain("const intelSheetOpenNewsInsightStable = useStableCallback((item: NewsStreamItem) =>");
    expect(dashboard).toContain("handleOpenNewsInsight(item, { fromBottomFeed: true })");
    expect(dashboard).toContain("onOpenNewsInsight={intelSheetOpenNewsInsightStable}");
    expect(actions).toContain("if (!options.fromBottomFeed) setIntelSheetOpen(false);");
    // 인사이트 창이 떠 있어도 하단 목록 시트는 열린 채로 뒤에 보인다
    expect(dashboard).toContain('(selected.kind === "news-insight" && selected.item.fromBottomFeed === true)');
  });

  it("인사이트 창은 「← 목록」을 달고, 닫으면 목록을 다시 편다", () => {
    expect(dashboard).toContain("onBackToList={selected.item.fromBottomFeed ? closeNewsInsightPanel : undefined}");
    expect(dashboard).toContain("if (backToList) setIntelSheetOpen(true);");
    expect(read("components/NewsInsightPanel.tsx")).toContain("data-news-insight-back");
  });

  it("사건 파일의 「지도에서 보기」가 넓은 화면에서 목록 출처를 지우지 않는다", () => {
    const start = dashboard.indexOf("const goToLocationFromDossier");
    const body = dashboard.slice(start, dashboard.indexOf("};", start));
    const early = body.indexOf("if (!isPhoneUi && !isMobileFeedViewport) return;");
    const clear = body.indexOf("bottomFeedDossierOriginRef.current = null;");
    expect(early).toBeGreaterThan(-1);
    expect(clear).toBeGreaterThan(early);
  });
});

describe("인사이트 창은 지도 톤과 상관없이 어둡다", () => {
  const css = read("styles/bottomNewsSurface.css");

  it("지형(밝은) 지도에서도 인사이트 창을 먹색으로 고정한다", () => {
    expect(read("components/GlobeDashboard.tsx")).toContain('data-tone-lock={selected.kind === "news-insight" ? "dark" : undefined}');
    expect(css).toContain('.intel-panel[data-tone-lock="dark"]');
  });

  it("근거 창의 양피지 상자를 밝은 베이지 대신 어두운 톤으로 읽는다", () => {
    const panel = read("components/NewsInsightPanel.tsx");
    expect(panel).not.toContain("bg-[#f3e6c8]");
    expect(panel).toContain("news-evidence-dark");
    expect(css).toContain('.news-evidence-dark [class~="bg-[#f7edd4]/70"]');
  });

  it("하단부 스킨은 하단 뉴스창과 하단 독 안에서만 걸린다", () => {
    const selectors = css
      .split("\n")
      .filter((line) => line.includes('[class~="') && !line.trim().startsWith("*"));
    for (const line of selectors) {
      expect(line).toMatch(/^(#intel-news-sheet|#bottom-intel-compact|\.news-evidence-dark) /);
    }
  });
});
