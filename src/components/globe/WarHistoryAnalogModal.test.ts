import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WarHistoryAnalogModal } from "./WarHistoryAnalogModal";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
const noop = () => {};

/**
 * 인류 전쟁사 패턴 분석 창 (2026-12-20 업그레이드).
 *
 * 화면 렌더는 SSR 마크업으로, 연결은 소스로 본다(이 프로젝트의 다른 구조 테스트와 같은 방식).
 *  ① 화면 정중앙 모달이고 Escape(useDialog)로 닫힌다
 *  ② 맨 위 두괄식 결론, 그 아래 D-Day → D+30 시장 등락 비교표(확전 vs 불발·되돌림), TOP 카드
 *  ③ 매칭 입력이 있으면 실제로 겹치는 사례만 TOP으로 두고, 3건 미만이면 「일치 사례 N건」을 정직하게 알린다
 *  ④ 카드와 비교표에 확전 사례 / 불발 · 되돌림 사례 배지와 겹친 신호가 선다
 *  ⑤ 1970년 이전 사례는 비교표에서도 「1970년 이전 — 시세 비교 제외」로 둔다
 *  ⑥ 왼쪽 독 「전쟁사」 칸과 GlobeDashboard가 이 창을 지금 속보로 연다
 */
describe("WarHistoryAnalogModal — SSR 렌더", () => {
  it("호르무즈 봉쇄 맥락이면 결론, 비교표, 겹친 신호가 붙은 TOP 카드가 맨 위부터 선다", () => {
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

    // 두괄식 배너 → 비교표 → TOP 카드 순서
    const insightAt = html.indexOf("data-war-history-insight");
    const compareAt = html.indexOf("data-war-history-compare");
    const topAt = html.indexOf("data-war-history-top");
    expect(insightAt).toBeGreaterThan(-1);
    expect(compareAt).toBeGreaterThan(insightAt);
    expect(topAt).toBeGreaterThan(compareAt);
    expect(html).toContain("핵심 요약");
    expect(html).toContain("지금 들어온 속보 기준");
    expect(html).toContain(
      "가장 닮은 사례는 터진 쪽이 홍해 위기, 수에즈 위기이고, 불발·되돌림 쪽이 제3차 대만해협 위기다.",
    );
    expect(html).toContain("지금과 다른 점 · 반례");
    expect(html).toContain("data-war-history-divergence");

    // D-Day → D+30 비교표: 확전 사례와 불발·되돌림 사례를 나란히, 배지를 단다
    expect(html).toContain("D-DAY → D+30 시장 등락 비교 · 터진 경우 vs 안 터진 경우");
    expect(html).toContain('data-war-history-compare-group="escalated"');
    expect(html).toContain('data-war-history-compare-group="deescalated"');
    expect(html).toContain('data-war-history-outcome="escalated"');
    expect(html).toContain('data-war-history-outcome="deescalated"');
    expect(html).toContain("확전 사례");
    expect(html).toContain("불발 · 되돌림 사례");
    expect(html).toContain("터진 경우");
    expect(html).toContain("안 터지고 되돌린 경우");
    expect(html).toContain('data-war-history-compare-row="red-sea-2023"');
    expect(html).toContain('data-war-history-compare-row="suez-1956"');
    expect(html).toContain('data-war-history-compare-row="punic-wars-264bc"');
    expect(html).toContain('data-war-history-compare-row="taiwan-strait-1996"');
    expect(html).toContain('data-war-history-compare-row="cuban-missile-1962"');
    expect(html).toContain("D-Day 충격");
    expect(html).toContain("D+30 되돌림 · 지속");
    expect(html).toContain('data-war-history-verdict="held"');
    expect(html).toContain('data-war-history-verdict="faded"');
    // 1970년 이전 사례는 비교표에서도 시세를 지어내지 않는다
    expect(html).toContain("1970년 이전 — 시세 비교 제외");
    expect(html).toContain("data-war-history-compare-no-market");

    // TOP 카드와 겹친 신호
    expect(html).toContain("가장 닮은 과거 3건");
    expect(html).toContain("일치 사례 7건 중 신호가 많이 겹치는 3건입니다.");
    expect(html).toContain('data-war-history-card="red-sea-2023"');
    expect(html).toContain('data-war-history-card="taiwan-strait-1996"');
    expect(html).toContain('data-war-history-card="suez-1956"');
    expect(html).not.toContain('data-war-history-card="punic-wars-264bc"');
    expect(html).toContain("TOP 1");
    expect(html).toContain("TOP 3");
    expect(html).toContain('data-war-history-matched-tags="red-sea-2023"');
    expect(html).toContain('data-war-history-matched-tags="taiwan-strait-1996"');
    expect(html).toContain("겹친 신호 1개");
    expect(html).toContain(
      "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/USS_Carney_engages_Houthi_missiles.jpg/960px-USS_Carney_engages_Houthi_missiles.jpg",
    );
    expect(html).toContain(
      "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e6/USS_Independence_%28CV-62%29_underway_at_sea_on_10_March_1996.jpeg/960px-USS_Independence_%28CV-62%29_underway_at_sea_on_10_March_1996.jpeg",
    );
    expect(html).toContain("Public domain");
    expect(html).toContain("Wikimedia Commons");

    // 1970년 이후 카드에는 실제 시세와 출처 링크
    expect(html).toContain('data-war-history-market="red-sea-2023"');
    expect(html).toContain('data-war-history-market="taiwan-strait-1996"');
    expect(html).toContain("당시 시장·원자재 반응");
    expect(html).toContain("https://unctad.org/system/files/official-document/osginf2024d2_en.pdf");
    expect(html).toContain("출처: ");

    // 1970년 이전 TOP 카드에는 시세 대신 안내
    expect(html).toContain("data-war-history-no-market");
    expect(html).toContain("1970년 이전 사례라 시세는 넣지 않았습니다");
    expect(html).not.toContain('data-war-history-market="suez-1956"');

    // 전체 18건 아카이브 목록
    expect(html).toContain('data-war-history-archive-item="peloponnesian-431bc"');
    expect(html).toContain('data-war-history-archive-item="ukraine-2022"');
    expect(html).toContain('data-war-history-archive-item="taiwan-strait-1996"');
    expect(html).toContain('data-war-history-archive-item="abqaiq-2019"');
    expect(html).toContain('data-war-history-archive-item="soleimani-2020"');
    expect(html).toContain("전체 전쟁사 패턴 (18)");
    expect(html).toContain("인류 전쟁사 패턴 분석 · 18개 사례");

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

  it("살아 있는 맥락이 없으면 아카이브 기본 3건을 보여 주고, 비교표에 확전·불발 반례가 함께 선다", () => {
    const html = renderToStaticMarkup(
      createElement(WarHistoryAnalogModal, { open: true, onClose: noop, lang: "ko" }),
    );
    expect(html).toContain("아카이브 기본 3건");
    expect(html).toContain('data-war-history-card="cuban-missile-1962"');
    expect(html).toContain('data-war-history-card="gulf-war-1991"');
    expect(html).toContain('data-war-history-card="red-sea-2023"');
    expect(html).toContain("인류 전쟁사에서 자주 되풀이된 전조는");
    expect(html).toContain("아직 입력이 없어 대표 사례 3건을 보여 줍니다.");
    expect(html).toContain('data-war-history-compare-row="cuban-missile-1962"');
    expect(html).toContain('data-war-history-compare-row="gulf-war-1991"');
    expect(html).toContain("1970년 이전 — 시세 비교 제외");
  });

  it("일치 사례가 2건뿐이면 3건을 억지로 채우지 않고 「일치 사례 2건」만 정직하게 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(WarHistoryAnalogModal, {
        open: true,
        onClose: noop,
        lang: "ko",
        liveContext: "핵탄두 배치와 핵실험 재개",
      }),
    );
    expect(html).toContain("가장 닮은 과거 2건");
    expect(html).toContain("일치 사례 2건뿐입니다. 3건을 채우려고 무관한 사례를 섞지 않았습니다.");
    expect(html).toContain("TOP 2");
    expect(html).not.toContain("TOP 3");
    expect(html).toContain('data-war-history-card="cuban-missile-1962"');
    expect(html).toContain('data-war-history-card="ukraine-2022"');
    // 무관한 사례를 세 번째 카드로 채우지 않는다
    expect(html).not.toContain('data-war-history-card="gulf-war-1991"');
    expect(html).not.toContain('data-war-history-card="red-sea-2023"');
    expect(html).toContain(
      "가장 닮은 사례는 터진 쪽이 러시아-우크라이나 전쟁이고, 불발·되돌림 쪽이 쿠바 미사일 위기다.",
    );
    expect(html).toContain('data-war-history-compare-row="ukraine-2022"');
    expect(html).toContain('data-war-history-compare-row="cuban-missile-1962"');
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
    expect(html).toContain("Closest 3 precedents");
    expect(html).toContain("7 matching cases; showing the top 3 by overlapping signals.");
    expect(html).toContain("HISTORICAL WAR PATTERN ANALOGS · 18 CASES");
    expect(html).toContain("D-DAY → D+30 MARKET MOVE · ESCALATED VS PULLED BACK");
    expect(html).toContain("D-Day shock");
    expect(html).toContain("D+30 pullback / hold");
    expect(html).toContain("Escalated case");
    expect(html).toContain("De-escalated · pullback case");
    expect(html).toContain("Before 1970 — excluded from market comparison");
    expect(html).toContain("MATCHED SIGNALS · 1");
  });

  it("화약고 「전쟁사 반례 대조」 프리셋으로 열면 확전 사례와 대만 1996·아브카이크 2019·솔레이마니 2020 반례가 함께 선다", () => {
    const html = renderToStaticMarkup(
      createElement(WarHistoryAnalogModal, {
        open: true,
        onClose: noop,
        lang: "ko",
        presetQuery: "대만해협 · 사전 준비 체크리스트 5/5 관측",
        presetTags: [
          "chokepoint_blockade",
          "troop_buildup",
          "energy_shock",
          "sanction_export_control",
          "air_missile_strike",
          "gray_zone",
          "expeditionary_supply",
        ],
        presetNote: "대만해협 사전 준비 5/5 관측 기준 · 확전 사례와 불발·되돌림 반례를 나란히 비교",
      }),
    );
    // 프리셋을 그대로 쓰는 동안에는 입력칸에 프리셋 글이 들어가고 근거 줄에 프리셋 설명이 선다
    expect(html).toContain('value="대만해협 · 사전 준비 체크리스트 5/5 관측"');
    expect(html).toContain("대만해협 사전 준비 5/5 관측 기준 · 확전 사례와 불발·되돌림 반례를 나란히 비교");
    // 비교표: 확전 사례와 불발 반례 3건
    expect(html).toContain('data-war-history-compare-group="escalated"');
    expect(html).toContain('data-war-history-compare-group="deescalated"');
    expect(html).toContain('data-war-history-compare-row="taiwan-strait-1996"');
    expect(html).toContain('data-war-history-compare-row="abqaiq-2019"');
    expect(html).toContain('data-war-history-compare-row="soleimani-2020"');
    expect(html).toContain("지금과 다른 점 · 반례");
  });

  it("상황실 화약고 체크리스트가 프리셋의 WarHistoryAnalogModal을 지연 로드해 연다", () => {
    const radar = read("./PreConflictRadar.tsx");
    expect(radar).toContain("data-prepost-warhistory={row.id}");
    expect(radar).toContain('onClick={() => onOpenWarHistory(row)}');
    expect(radar).toContain("전쟁사 반례 대조");
    const win = read("./CrinkWatchWindow.tsx");
    expect(win).toContain('import("./WarHistoryAnalogModal")');
    expect(win).toContain("warHistoryPresetForFlashpoint");
    expect(win).toContain("onOpenWarHistory={openPrepositioningWarHistory}");
    expect(win).toContain("presetQuery={warHistoryPreset.query}");
    expect(win).toContain("presetTags={warHistoryPreset.tags}");
    expect(win).toContain("presetNote={en ? warHistoryPreset.noteEn : warHistoryPreset.noteKo}");
    // 전쟁사 창이 위에 뜨는 동안에는 상황실 Esc·포커스 트랩을 잠시 넘긴다
    expect(win).toContain("closeOnEscape: video === null && warHistoryPreset === null");
    expect(win).toContain("trapFocus: video === null && warHistoryPreset === null");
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
    // 비교표·배지·겹친 신호·정직한 일치 건수
    expect(src).toContain("data-war-history-compare");
    expect(src).toContain("data-war-history-matched-tags");
    expect(src).toContain("data-war-history-match-count");
    expect(src).toContain("1970년 이전 — 시세 비교 제외");
    expect(src).toContain("일치 사례 ${result.matchCount}건뿐입니다");
    expect(src).toContain("WAR_HISTORY_OUTCOMES");
    expect(src).toContain("WAR_HISTORY_MARKET_VERDICTS");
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

  it("프리셋 props는 선택 사항이라 기존 호출(독·속보 맥락)은 그대로 동작한다", () => {
    const src = read("./WarHistoryAnalogModal.tsx");
    expect(src).toContain("presetQuery?: string | null");
    expect(src).toContain("presetTags?: readonly WarHistorySignalTag[] | null");
    expect(src).toContain("presetNote?: string | null");
    expect(src).toContain("const [query, setQuery] = useState(presetQuery ?? \"\")");
  });
});

describe("WarHistoryAnalogModal — D+30 실측 퀀트 요약 바", () => {
  const sixCaseHtml = () =>
    renderToStaticMarkup(
      createElement(WarHistoryAnalogModal, {
        open: true,
        onClose: noop,
        lang: "ko",
        presetTags: ["troop_buildup", "energy_shock"],
      }),
    );

  it("비교표 맨 위에 「유사 사례 N건 실측 요약 (D+30 기준): 상승·하락·평균 변동」 바가 표보다 먼저 선다", () => {
    const html = sixCaseHtml();
    expect(html).toContain("data-war-history-quant");
    expect(html).toContain('data-war-history-quant-kind="summary"');
    expect(html).toContain("퀀트 · D+30 실측 요약");
    expect(html).toContain(
      "유사 사례 6건 실측 요약 (D+30 기준): 상승 3건 · 하락 3건 · 평균 변동 +46.3% (최대 +301.7% / 최소 -39.4%)",
    );
    // 비교표 섹션 안에서 헤더 아래, 실제 표 행보다 위에 선다
    const sectionAt = html.indexOf("data-war-history-compare");
    const quantAt = html.indexOf("data-war-history-quant");
    const firstRowAt = html.indexOf("data-war-history-compare-row=");
    expect(sectionAt).toBeGreaterThan(-1);
    expect(quantAt).toBeGreaterThan(sectionAt);
    expect(firstRowAt).toBeGreaterThan(quantAt);
    // 면책 문구는 그대로 남는다
    expect(html).toContain("과거 사례가 결과를 맞히는 것은 아닙니다.");
  });

  it("표본이 2건 미만이면 숫자를 내지 않고 「실측 표본 부족」으로 정직하게 남긴다", () => {
    const html = renderToStaticMarkup(
      createElement(WarHistoryAnalogModal, { open: true, onClose: noop, lang: "ko" }),
    );
    expect(html).toContain('data-war-history-quant-kind="insufficient"');
    expect(html).toContain("실측 표본 부족");
    expect(html).toContain("2건 미만이라 통계를 내지 않습니다.");
    expect(html).not.toContain("평균 변동");
  });

  it("영어 화면에서는 영어 퀀트 요약 바를 쓴다", () => {
    const html = renderToStaticMarkup(
      createElement(WarHistoryAnalogModal, {
        open: true,
        onClose: noop,
        lang: "en",
        presetTags: ["troop_buildup", "energy_shock"],
      }),
    );
    expect(html).toContain("QUANT · D+30 MEASURED SUMMARY");
    expect(html).toContain("Measured summary across 6 similar cases (D+30 basis): up 3 · down 3 · mean +46.3% (max +301.7% / min -39.4%)");
    expect(html).toContain("Past cases are not a forecast.");
  });

  it("퀀트 요약 바에 매수·매도·추천·수혜주·투자 권유 문구가 없다", () => {
    const html = sixCaseHtml();
    const start = html.indexOf("data-war-history-quant");
    const end = html.indexOf("<table", start);
    const bar = html.slice(start, end);
    expect(bar.length).toBeGreaterThan(50);
    expect(bar).not.toMatch(/매수|매도|추천|수혜주|투자\s*권유|\bbuy\b|\bsell\b|\brecommend\w*\b/i);
    expect(bar).toContain("+46.3%");
  });
});
