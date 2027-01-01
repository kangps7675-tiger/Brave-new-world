import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CrinkWatchWindow } from "./CrinkWatchWindow";
import {
  DOUBLE_LEDGER_AS_OF,
  DOUBLE_LEDGER_COUNTRIES,
  DOUBLE_LEDGER_ROW_COUNT,
  DOUBLE_LEDGER_SELF_HELP,
  doubleLedgerCountrySources,
  selfHelpCardSources,
} from "@/data/diplomacyDoubleLedger";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const noop = () => {};
const NOW = Date.parse("2026-12-21T13:00:00+09:00");

function renderLedger(lang: "ko" | "en") {
  return renderToStaticMarkup(
    createElement(CrinkWatchWindow, {
      open: true,
      onClose: noop,
      lang,
      news: [],
      quakes: [],
      now: NOW,
      initialTab: "ledger",
      onFlyTo: noop,
    }),
  );
}

describe("상황실 ⑦ 말 vs 돈 이중 장부 탭 SSR — 모바일·데스크톱 공용 상황실 창", () => {
  it("한국어 탭: 안내·그룹 3개·국가 카드 12장·대조 행 36개·각자도생 5묶음이 들어 있다", () => {
    const html = renderLedger("ko");
    expect(html).toContain('data-crink-tab="ledger"');
    expect(html).toContain('data-crink-tab-panel="ledger"');
    expect(html).toContain("data-crink-ledger-notice");
    expect(html).toContain("말 vs 돈 이중 장부");
    expect(html).toContain("공식 입장 · 표결 · 성명 vs 실제 거래 · 수입 · 결제 · 우회");
    expect(html).toContain("매수·매도 의견");
    expect(html).toContain("기준 2026-12");
    expect(html).toContain(`국가 ${DOUBLE_LEDGER_COUNTRIES.length}개`);
    expect(html).toContain(`대조 행 ${DOUBLE_LEDGER_ROW_COUNT}개`);

    // 그룹 3개
    for (const group of ["swing", "allied", "crink"]) {
      expect(html, group).toContain(`data-crink-ledger-group-section="${group}"`);
    }
    expect(html).toContain("스윙 · BRICS+ (실리 줄타기)");
    expect(html).toContain("서방 · 동맹권 (보호우산 불확실성 속 각자도생)");
    expect(html).toContain("CRINK 3국");

    // 국가 카드 12장 — 그룹별 개수
    expect((html.match(/data-crink-ledger-card="/g) ?? []).length).toBe(12);
    expect((html.match(/data-crink-ledger-globe="/g) ?? []).length).toBe(12);
    expect((html.match(/data-crink-ledger-group="swing"/g) ?? []).length).toBe(5);
    expect((html.match(/data-crink-ledger-group="allied"/g) ?? []).length).toBe(4);
    expect((html.match(/data-crink-ledger-group="crink"/g) ?? []).length).toBe(3);
    for (const c of DOUBLE_LEDGER_COUNTRIES) {
      expect(html, c.id).toContain(`data-crink-ledger-card="${c.id}"`);
      expect(html, c.id).toContain(`data-crink-ledger-facts="${c.id}"`);
      expect(html, c.id).toContain(`data-crink-ledger-globe="${c.id}"`);
      expect(html, c.id).toContain(`data-crink-ledger-counts="${c.id}"`);
    }

    // 대조 행 — 말·돈 두 칸이 행마다 한 번씩
    expect((html.match(/data-crink-ledger-row="/g) ?? []).length).toBe(DOUBLE_LEDGER_ROW_COUNT);
    expect((html.match(/data-crink-ledger-words/g) ?? []).length).toBe(DOUBLE_LEDGER_ROW_COUNT);
    expect((html.match(/data-crink-ledger-money/g) ?? []).length).toBe(DOUBLE_LEDGER_ROW_COUNT);
    expect((html.match(/data-crink-ledger-row-sources/g) ?? []).length).toBe(DOUBLE_LEDGER_ROW_COUNT);
    expect(html).toContain("말 — 공식 입장 · 표결 · 성명");
    expect(html).toContain("돈 — 실제 거래 · 수입 · 결제 · 우회");
    expect(html).toContain('data-crink-ledger-row="chn:china-russia-oil"');
    expect(html).toContain('data-crink-ledger-row="rus:russia-india-rupee"');
    expect(html).toContain('data-crink-ledger-row="irn:iran-russia-arms"');
    expect(html).toContain('data-crink-ledger-row="ind:india-shadow-fleet"');
    expect(html).toContain('data-crink-ledger-row="hun:hungary-veto-druzhba"');

    // 각자도생 묶음 5개
    expect(html).toContain("data-crink-selfhelp");
    expect(html).toContain("서방 · 동맹권 내부 각자도생 — 미국 보호우산 불확실성 · 관세 압박 속 분화");
    expect((html.match(/data-crink-selfhelp-card="/g) ?? []).length).toBe(
      DOUBLE_LEDGER_SELF_HELP.length,
    );
    for (const card of DOUBLE_LEDGER_SELF_HELP) {
      expect(html, card.id).toContain(`data-crink-selfhelp-card="${card.id}"`);
      expect(html, card.id).toContain(`data-crink-selfhelp-counts="${card.id}"`);
    }

    // 출처 링크 — 새 탭 + noopener, 대표 URL
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("energyandcleanair.org/october-2026-monthly-analysis");
    expect(html).toContain("consilium.europa.eu/en/press/press-releases/2026/12/17/22nd-package");
    expect(html).toContain("uscc.gov/research/china-russia-fact-sheet");
    expect(html).toContain("uscc.gov/research/china-iran-fact-sheet");
    expect(html).toContain("nhkworld/news/20261216de92433");
    expect(html).toContain("koreaherald.com/article/10974699");
    expect(html).toContain("jinsa.org/jinsa_report/to-stop-irans-rearmament");
    expect(html).toContain("inss.org.il/publication/china-iran-economy-2026");
    expect(html).toContain("iep.ru/ru/doc/44358");
    expect(html).toContain("scmp.com/economy/global-economy/article/3356137");

    // 모바일에서도 두 열이 한 열로 접히는 공용 그리드 + 넘침 방지
    expect(html).toContain("md:grid-cols-2");
    expect(html).toContain("min-w-0");

    // 다른 탭 본문은 섞이지 않는다
    expect(html).not.toContain('data-crink-tab-panel="swing"');
    expect(html).not.toContain('data-crink-tab-panel="india"');
    expect(html).not.toContain('data-crink-tab-panel="summary"');
  });

  it("영문 탭도 같은 12개국·36행·5묶음을 영문으로 보여 준다", () => {
    const html = renderLedger("en");
    expect(html).toContain("Words vs Money · Double Ledger");
    expect(html).toContain("not buy/sell advice");
    expect(html).toContain("Swing · BRICS+ (hedging)");
    expect(html).toContain("West · Allies (self-help under an uncertain umbrella)");
    expect(html).toContain("CRINK three (China · Russia · Iran");
    expect(html).toContain("Words — official stance · vote · statement");
    expect(html).toContain("Money — actual trade · imports · payments · workaround");
    expect(html).toContain("Self-help inside the West and its alliances");
    expect(html).toContain(`As of ${DOUBLE_LEDGER_AS_OF}`);
    expect((html.match(/data-crink-ledger-card="/g) ?? []).length).toBe(12);
    expect((html.match(/data-crink-ledger-row="/g) ?? []).length).toBe(DOUBLE_LEDGER_ROW_COUNT);
    expect((html.match(/data-crink-selfhelp-card="/g) ?? []).length).toBe(5);
    expect(html).toContain("China");
    expect(html).toContain("Russia");
    expect(html).toContain("Iran");
  });

  it("스윙 · BRICS+ 탭과 인도 탭에서 「말 vs 돈 이중 장부」로 바로 건너가는 링크가 보인다", () => {
    const swingHtml = renderToStaticMarkup(
      createElement(CrinkWatchWindow, {
        open: true,
        onClose: noop,
        lang: "ko",
        news: [],
        quakes: [],
        now: NOW,
        initialTab: "swing",
        onFlyTo: noop,
      }),
    );
    expect(swingHtml).toContain("data-crink-swing-ledger-link-row");
    expect(swingHtml).toContain("data-crink-swing-ledger-link");
    expect(swingHtml).toContain("말 vs 돈 이중 장부 열기");
    expect(swingHtml).toContain("공식 입장·표결과 실제 러시아 원유·결제·방산 거래");

    const indiaHtml = renderToStaticMarkup(
      createElement(CrinkWatchWindow, {
        open: true,
        onClose: noop,
        lang: "ko",
        news: [],
        quakes: [],
        now: NOW,
        initialTab: "india",
        onFlyTo: noop,
      }),
    );
    expect(indiaHtml).toContain("data-crink-india-ledger-link-row");
    expect(indiaHtml).toContain("data-crink-india-ledger-link");
    expect(indiaHtml).toContain("말 vs 돈 이중 장부 열기");

    const src = read("./CrinkWatchWindow.tsx");
    expect(src).toContain('setTab("ledger")');
    expect(src).toContain("data-crink-swing-ledger-link");
    expect(src).toContain("data-crink-india-ledger-link");
    expect(src).toContain("LedgerCountryCard");
    expect(src).toContain("SelfHelpCard");
    // 상황실 창은 모바일(더보기→상황실)과 데스크톱이 같은 컴포넌트를 쓴다
    const mobileMore = read("../mobile/MobileMoreTab.tsx");
    expect(mobileMore).toContain("onOpenCrinkWatch");
    const dashboard = (read("../GlobeDashboard.tsx") + read("../globe/DashboardWatchers.tsx"));
    expect(dashboard).toContain("<CrinkWatchWindow");
  });

  it("모든 나라 카드·각자도생 카드의 출처 개수가 데이터와 맞는다", () => {
    const html = renderLedger("ko");
    for (const c of DOUBLE_LEDGER_COUNTRIES) {
      const n = doubleLedgerCountrySources(c).length;
      expect(html, c.id).toContain(`확인된 출처 ${n}건 · 대조 행 ${c.rows.length}개`);
    }
    for (const card of DOUBLE_LEDGER_SELF_HELP) {
      const n = selfHelpCardSources(card).length;
      expect(html, card.id).toContain(`기준 2026-12 · 확인된 출처 ${n}건`);
    }
  });
});
