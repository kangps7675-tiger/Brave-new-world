import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import { isDeskInboxEligible } from "@/lib/news/marketMacroNews";
import type { StackItem } from "@/lib/incidentStack/build";

/**
 * 「하단 뉴스 누르면 접속이 안 되고 튕김」 회귀 방지.
 *
 * 하단 속보 피드·시장·거시 뉴스 목록의 기사는 수신함(시그널 데스크)의 급보 필터와 무관하다.
 * 이 기사들을 눌러 사건 파일을 열면, 예전에는 선택 id가 LiveFlashDesk 의 `sorted`(필터 통과 목록)에
 * 없어 시트만 닫히고 사건 파일이 열리지 않았다. 직접 연 기사는 필터 밖이어도 열려야 한다.
 */

const now = Date.parse("2026-12-21T09:00:00Z");

const ineligibleMacro: StackItem = {
  id: "macro-1",
  source: "rss",
  at: now - 60_000,
  title: "Fed holds rates steady",
  titleEn: "Fed holds rates steady",
  place: "미국",
  lat: Number.NaN,
  lng: Number.NaN,
  sea: null,
  feedTopic: "economy",
  marketMacroUrgent: false,
  detail: "The Federal Reserve left its policy rate unchanged.",
  sourceLabel: "Reuters",
  url: "https://example.com/macro-1",
};

function render(selectedId: string | null): string {
  return renderToStaticMarkup(
    createElement(LiveFlashDesk, {
      lang: "ko",
      items: [ineligibleMacro],
      shipIds: new Set<string>(),
      selectedId,
      onSelect: () => undefined,
      onClose: () => undefined,
      onBackToInbox: () => undefined,
      onGoToLocation: () => undefined,
    }),
  );
}

describe("LiveFlashDesk — 수신함 필터 밖 기사도 직접 열면 노트 보고서가 뜬다", () => {
  it("테스트 기사는 수신함 필터(급보 전용)에 걸러지는 기사다", () => {
    expect(isDeskInboxEligible(ineligibleMacro)).toBe(false);
  });

  it("선택하지 않으면 목록에도 노트 보고서에도 서지 않는다", () => {
    const html = render(null);
    expect(html).not.toContain("data-parchment-dossier");
    expect(html).not.toContain("data-flash-note-report");
    expect(html).not.toContain("Fed holds rates steady");
  });

  it("하단에서 직접 연 기사(selectedId)는 필터 밖이어도 노트 보고서가 열린다", () => {
    // 2026-12-26: 속보 카드를 누르면 양피지 사건 파일보다 먼저 「노트 보고서」가 뜬다
    const html = render("macro-1");
    expect(html).toContain('data-flash-note-report="macro-1"');
    expect(html).toContain("Fed holds rates steady");
    // 사건 파일은 「교차검증 사건 파일 전체 보기」로 전환한다 — 기본으로 열지 않는다
    expect(html).not.toContain("data-parchment-dossier");
  });
});

describe("하단 뉴스 → 사건 파일 열기 배선", () => {
  const root = join(__dirname, "..", "..", "..");
  const dashboard = readFileSync(join(root, "src/components/GlobeDashboard.tsx"), "utf8");
  const desk = readFileSync(join(root, "src/components/globe/LiveFlashDesk.tsx"), "utf8");

  it("사건 파일을 만들 수 없는 기사는 원문이라도 새 탭으로 연다 — 눌렀는데 아무 일도 없으면 안 된다", () => {
    expect(dashboard).toContain("if (!built) {");
    expect(dashboard).toContain("openExternalUrl(article.link)");
  });

  it("StackItem 사건 파일은 시트를 먼저 닫고 연다 — 사건 파일이 시트 뒤에 가리지 않는다", () => {
    expect(dashboard).toContain("const intelSheetOpenFeedStackItemStable = useStableCallback((item: StackItem) => {");
    expect(dashboard).toContain("onOpenFeedStackItem={intelSheetOpenFeedStackItemStable}");
    expect(dashboard).toContain("setIntelSheetOpen(false);");
    expect(dashboard).toContain("selectDeskItem(item.id);");
  });

  it("수신함 필터에 걸러진 선택 기사를 위해 원본 목록에서 선택 항목을 찾는다", () => {
    expect(desk).toContain("const pickedOutside");
    expect(desk).toContain("items.find((i) => i.id === selectedId)");
  });
});
