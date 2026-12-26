import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveFlashDesk } from "@/components/globe/LiveFlashDesk";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

const now = Date.parse("2026-12-19T02:00:00Z");
const base = { source: "rss" as const, place: "우크라이나", lat: 50.45, lng: 30.52, sea: null };

const items: StackItem[] = Array.from({ length: 3 }, (_, i) => ({
  ...base,
  id: `figma-item-${i}`,
  at: now - i * 60_000,
  title: `Fig strait closed after tanker seizure item ${i}`,
  sourceLabel: "Telegram",
  feedTopic: "defense",
}));

const links = new Map<string, NewsMarketLink>([
  [
    "figma-item-1",
    {
      itemId: "figma-item-1",
      marketId: "figma-market",
      question: "Strait closed by Dec 31?",
      url: "https://polymarket.com/event/figma-market",
      probability: 0.42,
      change24h: 0.05,
      topic: "maritime",
      matched: ["strait"],
      entity: "subject",
    },
  ],
]);

function desk(props: { lang?: "ko" | "en" } = {}): string {
  return renderToStaticMarkup(
    createElement(LiveFlashDesk, {
      lang: props.lang ?? "ko",
      items,
      shipIds: new Set<string>(),
      selectedId: null,
      onSelect: () => undefined,
      onClose: () => undefined,
      onBackToInbox: () => undefined,
      onGoToLocation: () => undefined,
      marketLinks: links,
    }),
  );
}

/**
 * 우측 창은 「속보」(FLASHES) — 2026-12-26 대개편.
 * 옛 Figma 「오른쪽 패널 개선안」의 색 한 벌(#02040a/#0f172a/#1e293b/#334155)과 판정 신호색은 유지하고,
 * 속보 카드 목록만 남긴다 — 시그널 보드·UKMTO·국방부·군사동향·인물·보고서함은 하단 서랍으로 내렸다.
 */
describe("속보 창 · 오른쪽 패널", () => {
  it("머리말은 속보(FLASHES)와 건수만 적는다", () => {
    const html = desk();
    expect(html).toContain(">속보<");
    expect(html).toContain('data-desk-total="true">3');
    expect(html).toContain("건");
    expect(desk({ lang: "en" })).toContain("FLASHES");
    expect(html).not.toContain("시그널 데스크");
  });

  it("판정 막대는 Figma 신호색 네 가지로 확인·유력·단독 보도·자료 없음을 적는다", () => {
    const html = desk();
    expect(html).toContain("data-flash-verdict-bar");
    expect(html).toContain("#34d399");
    expect(html).toContain("#f59e0b");
    expect(html).toContain("#ef4444");
    expect(html).toContain("#64748b");
    expect(html).toContain("확인");
    expect(html).toContain("유력");
    expect(html).toContain("단독 보도");
    expect(html).toContain("자료 없음");
  });

  it("탭 줄은 없고 속보 카테고리 칩 다섯만 선다", () => {
    const html = desk();
    expect(html).not.toContain("data-desk-tabs");
    expect(html).toContain("data-desk-signal-tabs");
    for (const label of ["전체", "거시·국채", "에너지·해운", "통상·제재", "안보·전보"]) {
      expect(html).toContain(label);
    }
    for (const id of ["ukmto", "defense", "mil"]) {
      expect(html).not.toContain(`data-desk-cat-tab="${id}"`);
    }
  });

  it("속보 탭 본문은 속보 카드 목록이고, 시그널 보드·1차 원문 피드는 그리지 않는다", () => {
    const html = desk();
    expect(html).toContain("data-flash-card");
    expect(html).toContain("Fig strait closed after tanker seizure item 0");
    expect(html).not.toContain("data-flash-signal-board");
    expect(html).not.toContain("data-flash-inbox-primary-feed");
    expect(html).not.toContain("data-flash-featured");
    expect(html).not.toContain("지금 가장 중요");
    expect(html).not.toContain("data-flash-latest-label");
    expect(html).not.toContain("속보 · 원문 피드");
  });

  it("연동 카드 목록은 시각과 출처를 따로 적고, 세로 구분선은 1px #334155 계열이다", () => {
    const html = desk();
    expect(html).toContain("data-flash-card");
    expect(html).toMatch(/\d{2}:\d{2}/);
    expect(html).toContain("Telegram");
    expect(html).toContain("data-polymarket-news-badge");
    expect(html).toContain("예측시장 연동");
    const src = read("./LiveFlashDesk.tsx");
    expect(src).toContain('const TERM_ROW = "rgba(51,65,85,0.7)"');
    expect(src).toContain('const TERM_RAISED = "#1e293b"');
  });
});

describe("Figma 시안 · 색 정리", () => {
  it("메인 HUD 부품은 옛 터미널 hex(#090c10·#0d1117·#1e2633·#e6edf3·#8b949e·#fbbf24)를 더 쓰지 않는다", () => {
    const files = [
      "./LiveFlashDesk.tsx",
      "./RightDock.tsx",
      "./LeftIconDock.tsx",
      "./PolymarketNavChip.tsx",
      "./ExternalLayerChips.tsx",
      "./FlashAlertOverlay.tsx",
      "./PipelineHealthStrip.tsx",
      "./MarketMoversCard.tsx",
      "./StraitTransitPanel.tsx",
      "./PowerGridStrip.tsx",
      "./BgpRoutingSection.tsx",
      "./SecDscaLivePanel.tsx",
      "./GpsJamDeltaCard.tsx",
      "./InternetOutagePanel.tsx",
      "./EnergyAnomalyPanel.tsx",
      "./DashboardTopChrome.tsx",
      "./desk/DeskPanel.tsx",
      "../intel/IntelBriefingPanel.tsx",
    ];
    for (const f of files) {
      const src = read(f);
      expect(src, f).not.toMatch(/#090c10|#0d1117|#1e2633|#e6edf3|#8b949e|#fbbf24|#22c55e/);
    }
  });

  it("DeskPanel 공통 말투는 Figma 터미널 토큰과 2px 모서리를 쓴다", () => {
    const src = read("./desk/DeskPanel.tsx");
    expect(src).toContain("rounded-[2px]");
    expect(src).toContain("border-cv-termLine bg-cv-termBg text-cv-termText");
    expect(src).toContain("text-cv-amberText");
  });

  it("왼쪽 독은 24px 선 아이콘 · 11px 라벨 · 호박색/파랑 선택 표시를 쓴다", () => {
    const dock = read("./LeftIconDock.tsx");
    expect(dock).toContain("h-6 w-6");
    expect(dock).toContain("text-micro");
    expect(dock).toContain("bg-cv-amber");
    const chip = read("./PolymarketNavChip.tsx");
    expect(chip).toContain("bg-cv-info");
    expect(chip).toContain("bg-cv-termRaised");
  });
});
