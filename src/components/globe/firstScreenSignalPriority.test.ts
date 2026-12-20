import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MobileHomeView } from "@/components/MobileHomeView";
import { FirstSignalHeroView } from "@/components/globe/FirstSignalHero";
import { buildLiveSignalPriority, pickFirstSignalHero } from "@/lib/firstSignalHero";
import type { LeadLagSignal } from "@/lib/marketLeadLag";
import type { StackItem } from "@/lib/incidentStack/build";
import type { SignalBaselineOk } from "@/lib/signalBaseline";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";

/**
 * 2026-12-21 실서버 지적 — 첫 화면 서열 결함.
 *  1) 폰 390×844: 핵심 신호·실시간 시그널이 기사 카드보다 먼저(헤더 바로 아래) 와야 한다.
 *  2) PC 히어로: 2일 전 UN 보도자료보다 실시간 물리 이상치·예측시장 급등락·트리거가 먼저.
 *  3) 월요일 「지난주 전장 회고」: 자동 전체 모달이 아니라 컴팩트 「회고」 탭으로만 연다.
 */

const NOW = Date.parse("2026-12-21T01:00:00Z");

const baselineOk = (multiple: number): SignalBaselineOk => ({
  status: "ok",
  multiple,
  zScore: 3.2,
  mean: 10,
  median: 10,
  stdDev: 1,
  current: 10 * multiple,
  sampleCount: 14,
  windowDays: 14,
  minSamples: 7,
  level: "extreme",
});

const physicalItem: StackItem = {
  id: "sensor:thermal:9",
  source: "newfeeds",
  at: NOW - 5 * 60_000,
  title: "Thermal anomaly at refinery",
  place: "26.50, 56.20",
  lat: 26.5,
  lng: 56.2,
  sea: null,
  sourceLabel: "PHYSICAL · FIRMS",
  baseline: baselineOk(3.4),
};

const leadSig = (over: Partial<LeadLagSignal>): LeadLagSignal => ({
  id: "s",
  kind: "chokepoint",
  tags: [],
  subjects: [],
  actions: [],
  terms: [],
  label: "호르무즈 통항 −23.5%",
  detail: "detail",
  statement: "statement",
  source: "IMF PortWatch",
  at: NOW - 60 * 60_000,
  tone: "normal",
  weight: 20,
  url: null,
  baseline: null,
  ...over,
});

describe("폰 첫 화면 — 실시간 시그널이 기사·히어로보다 먼저", () => {
  it("헤더 바로 아래 실시간 시그널 스캔(물리 ×3.4)이 히어로·전선 지도보다 앞선다", () => {
    const html = renderToString(
      createElement(MobileHomeView, {
        labelLanguage: "ko",
        onLabelLanguageChange: () => {},
        mapItems: [physicalItem],
        onOpenCase: () => {},
        newsPool: [],
        tab: "events",
        onTabChange: () => {},
        firstSignalHero: createElement("section", { "data-first-signal-hero": "mobile" }, "핵심 선행 신호"),
      }),
    );
    expect(html).toContain("data-mobile-realtime-signal-scan");
    expect(html).toContain('data-mobile-realtime-signal="physical"');
    expect(html).toContain("×3.4");
    const scanAt = html.indexOf("data-mobile-realtime-signal-scan");
    const heroAt = html.indexOf('data-first-signal-hero="mobile"');
    const frontAt = html.indexOf("data-mobile-front-strip");
    expect(scanAt).toBeGreaterThan(0);
    expect(scanAt).toBeLessThan(heroAt);
    expect(heroAt).toBeLessThan(frontAt);
    // 투자 권유 문구 없음
    expect(html).not.toMatch(/매수|매도|추천주|수혜주|목표주가/);
  });
});

describe("PC 히어로 — 실시간 시그널 우선", () => {
  it("물리 이상치가 있으면 정적 선행 피드 문장 대신 물리 ×N.N 이 먼저 뜬다", () => {
    const live = buildLiveSignalPriority({ items: [physicalItem], now: NOW, lang: "ko" });
    expect(live).toMatchObject({ kind: "physical" });
    expect(live!.label).toContain("물리 이상치 ×3.4");
    expect(live!.focus).toEqual({ lat: 26.5, lng: 56.2 });
    const html = renderToString(
      createElement(FirstSignalHeroView, {
        en: false,
        livePriority: live,
        model: pickFirstSignalHero(
          [leadSig({ id: "dispatch:un-1", kind: "dispatch", label: "[UN] 2일 전 보도자료", weight: 30 })],
          { now: NOW, lang: "ko" },
        ),
      }),
    );
    expect(html).toContain('data-first-signal-live="physical"');
    expect(html).toContain("물리 이상치 ×3.4");
    expect(html).not.toContain("2일 전 보도자료");
  });

  it("물리 이상치가 없고 예측시장 급등락(24h ±5%p 이상)이 있으면 그것이 먼저 온다", () => {
    const links = new Map<string, NewsMarketLink>([
      [
        "item-1",
        {
          itemId: "item-1",
          marketId: "m1",
          question: "Iran closes Hormuz by Dec 31?",
          url: "https://polymarket.com/event/m1",
          probability: 0.41,
          change24h: 0.062,
          topic: "conflict",
          matched: [],
          entity: "subject",
        },
      ],
    ]);
    const live = buildLiveSignalPriority({ items: [], links, now: NOW, lang: "ko" });
    expect(live).toMatchObject({ kind: "prediction" });
    expect(live!.label).toContain("+6.2%p");
    expect(live!.label).toContain("Iran closes Hormuz");
  });

  it("살아 있는 트레이더 트리거만 있으면 트리거 요약이 뜬다", () => {
    const live = buildLiveSignalPriority({ items: [], now: NOW, lang: "ko", triggerCount: 2, triggerLabel: "선사 우회·운항 중단" });
    expect(live).toMatchObject({ kind: "trigger" });
    expect(live!.label).toContain("트레이더 트리거 2건");
    expect(live!.label).toContain("선사 우회·운항 중단");
  });

  it("2일 된 공식 보도자료(dispatch)는 신선한 실물 신호보다 뒤로 밀린다", () => {
    const oldDispatch = leadSig({
      id: "dispatch:un",
      kind: "dispatch",
      label: "[UN] 보도자료",
      weight: 30,
      at: NOW - 48 * 3_600_000,
    });
    const freshChokepoint = leadSig({ id: "chokepoint:hormuz", kind: "chokepoint", weight: 18, at: NOW - 3 * 3_600_000 });
    const model = pickFirstSignalHero([oldDispatch, freshChokepoint], { now: NOW, lang: "ko" });
    expect(model?.signal.id).toBe("chokepoint:hormuz");
  });
});

describe("월요일 지난주 회고 — 첫 화면을 덮는 자동 전체 모달 금지", () => {
  it("자동으로는 컴팩트 「회고」 탭(접힘)으로만 열린다", () => {
    const src = readFileSync(new URL("../globe/hooks/useDailyLampPipeline.ts", import.meta.url), "utf8");
    expect(src).toContain("setWeeklyRecapCollapsed(true)");
    expect(src).not.toContain("setWeeklyRecapCollapsed(hasFoldedWeeklyRecap");
  });
});
