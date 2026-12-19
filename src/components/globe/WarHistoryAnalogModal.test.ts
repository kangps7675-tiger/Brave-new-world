import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WarHistoryAnalogModal } from "./WarHistoryAnalogModal";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
const noop = () => {};

/**
 * 인류 전쟁사 패턴 분석 창 (2026-12-19).
 *
 * 화면 렌더는 SSR 마크업으로, 연결은 소스로 본다(이 프로젝트의 다른 구조 테스트와 같은 방식).
 *  ① 화면 정중앙 모달이고 Escape(useDialog)로 닫힌다
 *  ② 맨 위 두괄식 결론 한 문장, 그 아래 TOP 3 카드(과거 이미지·전조·반례·(현대만) 실제 시세)
 *  ③ 1970년 이전 카드에는 시세 대신 「흐름과 반례만 비교한다」 안내가 선다
 *  ④ 왼쪽 독 「전쟁사」 칸과 GlobeDashboard가 이 창을 지금 속보로 연다
 */
describe("WarHistoryAnalogModal — SSR 렌더", () => {
  it("호르무즈 봉쇄 맥락이면 두괄식 결론과 TOP 3 카드, 원사료 이미지, 반례가 맨 위부터 선다", () => {
    const html = renderToStaticMarkup(
      createElement(WarHistoryAnalogModal, {
        open: true,
        onClose: noop,
        lang: "ko",
        liveContext: "이란 혁명수비대, 호르무즈 해협 봉쇄 위협",
      }),
    );

    expect(html).toContain("data-war-history-backdrop");
    expect(html).toContain("data-war-history-modal");
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("z-[800]");
    expect(html).toContain("data-war-history-close");

    // 두괄식 배너가 카드보다 먼저 나온다
    const insightAt = html.indexOf("data-war-history-insight");
    const topAt = html.indexOf("data-war-history-top");
    expect(insightAt).toBeGreaterThan(-1);
    expect(topAt).toBeGreaterThan(insightAt);
    expect(html).toContain("핵심 요약");
    expect(html).toContain("지금 들어온 속보 기준");
    expect(html).toContain("가장 닮은 사례는 홍해 위기, 수에즈 위기, 포에니 전쟁이다.");
    expect(html).toContain("지금과 다른 점 · 반례");
    expect(html).toContain("data-war-history-divergence");

    // TOP 3 카드와 과거 이미지
    expect(html).toContain('data-war-history-card="red-sea-2023"');
    expect(html).toContain('data-war-history-card="suez-1956"');
    expect(html).toContain('data-war-history-card="punic-wars-264bc"');
    expect(html).toContain("TOP 1");
    expect(html).toContain("TOP 3");
    expect(html).toContain("https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/USS_Carney_engages_Houthi_missiles.jpg/960px-USS_Carney_engages_Houthi_missiles.jpg");
    expect(html).toContain("Public domain");
    expect(html).toContain("Wikimedia Commons");

    // 1970년 이후 카드에는 실제 시세와 출처 링크
    expect(html).toContain('data-war-history-market="red-sea-2023"');
    expect(html).toContain("당시 시장·원자재 반응");
    expect(html).toContain("https://unctad.org/system/files/official-document/osginf2024d2_en.pdf");
    expect(html).toContain("출처: ");

    // 1970년 이전 카드에는 시세 대신 안내
    expect(html).toContain("data-war-history-no-market");
    expect(html).toContain("1970년 이전 사례라 시세는 넣지 않았습니다");
    // 포에니 전쟁 카드 안에는 시세 블록이 없다
    const punicCard = html.slice(html.indexOf('data-war-history-card="punic-wars-264bc"'), html.indexOf('data-war-history-archive-item="peloponnesian-431bc"'));
    expect(punicCard).not.toContain("data-war-history-market");

    // 전체 15건 아카이브 목록
    expect(html).toContain('data-war-history-archive-item="peloponnesian-431bc"');
    expect(html).toContain('data-war-history-archive-item="ukraine-2022"');
    expect(html).toContain("전체 전쟁사 패턴 (15)");

    // AI 어투로 읽히던 문구가 돌아오지 않는다
    for (const banned of [
      "견줍니다",
      "결말을 알려",
      "결말을 예고",
      "결론 먼저",
      "구조적 패턴만 견준다",
      "BOTTOM LINE",
      "WHY THIS TIME COULD DIVERGE",
    ]) {
      expect(html, banned).not.toContain(banned);
    }
  });

  it("살아 있는 맥락이 없으면 아카이브 기본 3건을 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(WarHistoryAnalogModal, { open: true, onClose: noop, lang: "ko" }),
    );
    expect(html).toContain("아카이브 기본 3건");
    expect(html).toContain('data-war-history-card="cuban-missile-1962"');
    expect(html).toContain('data-war-history-card="gulf-war-1991"');
    expect(html).toContain('data-war-history-card="red-sea-2023"');
    expect(html).toContain("인류 전쟁사에서 자주 되풀이된 전조는");
  });

  it("영어 화면에서는 영어 문구로 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(WarHistoryAnalogModal, {
        open: true,
        onClose: noop,
        lang: "en",
        liveContext: "Iran threatens to close the Strait of Hormuz",
      }),
    );
    expect(html).toContain("KEY POINT");
    expect(html).toContain("WHAT DIFFERS NOW");
    expect(html).toContain("MARKET REACTION");
    expect(html).toContain("Closest three precedents");
    expect(html).toContain("HISTORICAL WAR PATTERN ANALOGS");
  });

  it("닫혀 있으면 아무것도 그리지 않는다", () => {
    expect(
      renderToStaticMarkup(createElement(WarHistoryAnalogModal, { open: false, onClose: noop, lang: "ko" })),
    ).toBe("");
  });
});

describe("WarHistoryAnalogModal — 연결과 스타일", () => {
  it("Figma Terminal 팔레트 · 정중앙 배치 · Escape 닫기를 쓴다", () => {
    const src = read("./WarHistoryAnalogModal.tsx");
    expect(src).toContain("fixed inset-0 flex items-center justify-center");
    expect(src).toContain("useDialog");
    for (const hex of ["#02040a", "#0f172a", "#1e293b", "#334155", "#f59e0b", "#22d3ee"]) {
      expect(src, hex).toContain(hex);
    }
    expect(src).toContain("rounded-[2px]");
    expect(src).toContain("zc(\"gate\")");
    // 깨진 이미지는 깨진 아이콘 대신 SVG 아카이브 판으로
    expect(src).toContain("onError={() => setFailed(true)}");
    expect(src).toContain("data-war-history-image-fallback");
    expect(src).toContain("ARCHIVE FRAME");
    // 다른 터미널 HUD가 쓰지 않는 옛 hex를 들이지 않는다
    expect(src).not.toMatch(/#090c10|#0d1117|#1e2633|#e6edf3|#8b949e|#fbbf24/);
  });

  it("왼쪽 독에 「전쟁사」 칸이 생기고 DashboardTopChrome이 창을 연다", () => {
    const chrome = read("./DashboardTopChrome.tsx");
    expect(chrome).toContain('id: "dock-war-history"');
    expect(chrome).toContain('label: en ? "History" : "전쟁사"');
    expect(chrome).toContain("icon: WarHistoryIcon");
    expect(chrome).toContain("active: warHistoryOpen");
    expect(chrome).toContain("onPress: () => setWarHistoryOpen((open) => !open)");
    expect(chrome).toContain("import { WarHistoryAnalogModal }");
    expect(chrome).toContain("<WarHistoryAnalogModal");
    expect(chrome).toContain("liveContext={warHistoryContext}");
    expect(chrome).toContain("warHistoryContext?: string | null");
    // 독 순서 유지: 전쟁사는 심층 뒤, 예측시장보다 앞
    expect(chrome.indexOf('id: "dock-war-history"')).toBeGreaterThan(chrome.indexOf('id: "deep-report-open"'));
    expect(chrome.indexOf('id: "dock-war-history"')).toBeLessThan(chrome.indexOf('id: "dock-polymarket"'));
    expect(read("./dockIcons.tsx")).toContain("export const WarHistoryIcon");
  });

  it("GlobeDashboard가 최근 속보 제목을 합쳐 지금 사안 맥락으로 넘긴다", () => {
    const dash = read("../GlobeDashboard.tsx");
    expect(dash).toContain("const warHistoryContext = useMemo");
    expect(dash).toContain("liveDeskItems");
    expect(dash).toContain("warHistoryContext={warHistoryContext}");
  });
});
