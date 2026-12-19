import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

/**
 * 2026-12-14 개편의 회귀 방지 — 상단 슬림화·왼쪽 독·통합 검색·내 색인함.
 *
 * 화면 렌더 테스트가 아니라 **연결**을 본다. 이 프로젝트의 다른 구조 테스트와 같은 방식이다.
 * 여기서 지키려는 것은 둘이다.
 *  ① e2e·검증 스크립트가 잡는 id(`#layer-panel-toggle`)가 사라지지 않았다
 *  ② 상단 바에 다시 글자 단추가 늘어나거나, 검색이 지명·기사만 찾는 옛 판으로 되돌아가지 않았다
 */
describe("상단 슬림화와 왼쪽 독", () => {
  it("독 칸은 선 아이콘을 쓰고 예측시장이 맨 아래다", () => {
    const chrome = read("./DashboardTopChrome.tsx");
    expect(chrome).not.toMatch(/glyph:/);
    const dockSrc = chrome.slice(chrome.indexOf("const dockItems"), chrome.indexOf("].filter((item) => !(item.node"));
    expect(dockSrc).not.toMatch(/[\u{1F300}-\u{1FAFF}\u2693]/u);
    expect(chrome.indexOf('id: "dock-polymarket"')).toBeGreaterThan(chrome.indexOf('id: "dock-leadership"'));
    expect(read("./PolymarketNavChip.tsx")).not.toContain("📈\n");
  });

  it("독 순서는 Figma 「독 개선안」 그대로 — 속보 → 항로 → 심층 → 조직도 → 색인함 → 예측시장", () => {
    const chrome = read("./DashboardTopChrome.tsx");
    const order = [
      'id: "dock-live-desk"',
      'id: "route-risk-open"',
      'id: "deep-report-open"',
      'id: "dock-leadership"',
      'id: "my-index-toggle"',
      'id: "dock-polymarket"',
    ];
    const at = order.map((needle) => chrome.indexOf(needle));
    for (const idx of at) expect(idx).toBeGreaterThan(-1);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(chrome).toContain('label: en ? "Flash" : "속보"');
    expect(chrome).toContain('label: en ? "Markets" : "예측시장"');
    // 선 아이콘은 24px 격자, 라벨은 11px(text-micro) — 아이콘을 22px 상자에 넣지 않는다
    const icons = read("./dockIcons.tsx");
    expect(icons).toContain('width="24"');
    expect(icons).toContain('height="24"');
    expect(icons).toContain("FlashIcon");
  });

  it("주요 도구는 왼쪽 세로 독에 있고, e2e가 찾는 id를 그대로 쓴다", () => {
    const dock = read("./DashboardTopChrome.tsx");
    expect(dock).toContain("<LeftIconDock");
    for (const id of ["route-risk-open", "deep-report-open", "my-index-toggle"]) {
      expect(dock).toContain(`id: "${id}"`);
    }
    // 조직도는 지구본 위 창으로 열 수 있게 onPress를 받고, 없으면 예전처럼 /leadership 링크로 남는다
    expect(dock).toContain('href: onOpenLeadership ? undefined : "/leadership"');
    expect(dock).toContain("onOpenLeadership");
  });

  it("레이어 서랍 단추는 독에서 빠지고, 다섯 레이어는 지구본 위 칩이 맡는다", () => {
    const dock = read("./DashboardTopChrome.tsx");
    // 2026-12-15 — 레이어 체크박스 목록을 상단·독에서 걷어냈다
    expect(dock).not.toContain('id: "layer-panel-toggle"');
    const shell = read("../GlobeDashboard.tsx");
    expect(shell).toContain("<ExternalLayerChips");
    expect(shell).toContain("externalLayerChips={");
    // 칩 다섯은 지구본 아래 한 줄(시간 막대 위)에 선다
    const host = read("./DashboardOverlayHost.tsx");
    expect(host).toContain("{externalLayerChips}");
    expect(host).toContain("cv-bottom-chrome-above-stack");
  });

  it("상황 알약은 상단 오른쪽에 서고, 베이지 상자를 검색 아래에 다시 깔지 않는다", () => {
    const dock = read("./DashboardTopChrome.tsx");
    expect(dock).toContain("{situationPill}");
    const shell = read("../GlobeDashboard.tsx");
    expect(shell).toContain("<SituationPill");
    // 예전 자리(검색 아래 belowNav)에 상황 요약을 다시 넣으면 여기서 걸린다
    expect(shell).not.toContain("<IntelSummaryDesk");
  });

  it("공습경보 자리는 줄을 늘리지 않고 오른쪽 끝에 붙는다", () => {
    const dock = read("./DashboardTopChrome.tsx");
    expect(dock).toContain('id="hover-nav-desktop-tools"');
    expect(dock).toContain("showDesktopToolsSlot={false}");
  });
});

describe("통합 검색", () => {
  it("검색 결과 판은 네 갈래(지명·속보·자료·시장)를 한 컴포넌트로 그린다", () => {
    expect(read("../HoverNav.tsx")).toContain("<UnifiedSearchResults");
    const panel = read("../search/UnifiedSearchResults.tsx");
    for (const category of ["place", "news", "doc", "market"]) {
      expect(panel).toContain(`"${category}"`);
    }
  });

  it("공식 자료 검색은 API의 q를 쓴다 — 지명·기사만 찾던 옛 검색이 아니다", () => {
    expect(read("../../hooks/useUnifiedSearchExtras.ts")).toContain("/api/official-docs?q=");
    const route = readFileSync(new URL("../../app/api/official-docs/route.ts", import.meta.url), "utf8");
    expect(route).toContain('url.searchParams.get("q")');
  });
});

describe("내 색인함", () => {
  it("양피지 사건 파일과 심층 보고 본문이 형광펜 판으로 감싸여 있다", () => {
    expect(read("./ParchmentDossier.tsx")).toContain("<UserIndexSurface");
    expect(read("./ParchmentDossier.tsx")).toContain("<UserIndexScrapButton");
    expect(read("./DeepReportSidebar.tsx")).toContain("<UserIndexSurface");
  });

  it("저장은 계정 없이 localStorage에 남는다", () => {
    const store = readFileSync(new URL("../../lib/userIndexStore.ts", import.meta.url), "utf8");
    expect(store).toContain('USER_INDEX_STORAGE_KEY = "cv-user-index-v1"');
    expect(read("../../hooks/useUserIndex.ts")).toContain("subscribeIndex");
  });
});
