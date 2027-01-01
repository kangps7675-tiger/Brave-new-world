import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (relative: string) => readFileSync(join(process.cwd(), relative), "utf8");

/**
 * 2026-12-31 리렌더·과부하 감사 §6-3 후속 — 크롬·호스트 5종 memo화 + 인라인 props 안정화.
 *
 * 컴포넌트에 memo만 씌우고 부모(GlobeDashboard)가 렌더마다 새 화살표·객체·JSX 노드를 넘기면
 * shallow 비교가 매번 어긋나 memo는 아무 일도 하지 않는다. 그래서 아래 두 가지를 함께 못 박는다.
 *   1) DashboardOverlayHost · Geopolitics*Chrome 4종 · GeoeconomicsChrome · LayerPanelHost ·
 *      HoverCardLayer 는 memo(function …) 로 감싼다.
 *   2) GlobeDashboard 가 그 컴포넌트에 넘기는 JSX 구간에는 인라인 화살표·객체·JSX 리터럴이
 *      없고, 고정 참조(useStableCallback / useMemo 결과)만 넘긴다.
 */

const MEMOIZED = [
  {
    file: "src/components/globe/DashboardOverlayHost.tsx",
    names: ["DashboardOverlayHost"],
  },
  {
    file: "src/components/globe/GeopoliticsChrome.tsx",
    names: [
      "GeopoliticsHubChrome",
      "GeopoliticsMapChrome",
      "GeopoliticsSidebarChrome",
      "GeopoliticsParchmentChrome",
    ],
  },
  {
    file: "src/components/globe/GeoeconomicsChrome.tsx",
    names: ["GeoeconomicsChrome"],
  },
  {
    file: "src/components/globe/LayerPanelHost.tsx",
    names: ["LayerPanelHost"],
  },
  {
    file: "src/components/globe/HoverCardLayer.tsx",
    names: ["HoverCardLayer"],
  },
] as const;

/** 속성 자리(`prop={...}`)에 바로 들어온 인라인 화살표만 잡는다 — 내부 filter((x) => …) 같은 콜백은 제외 */
const INLINE_ARROW_ATTR = /\b[a-zA-Z][\w-]*=\{\s*(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/;
const INLINE_OBJECT_ATTR = /\b[a-zA-Z][\w-]*=\{\s*\{/;
const INLINE_JSX_ATTR = /\b[a-zA-Z][\w-]*=\{\s*</;

function jsxSlice(src: string, tag: string): string {
  const returnAt = src.indexOf("  return (\n    <LocaleProvider");
  expect(returnAt).toBeGreaterThan(-1);
  const start = src.indexOf(`<${tag}`, returnAt);
  expect(start).toBeGreaterThan(-1);
  const end = src.indexOf("/>", start);
  expect(end).toBeGreaterThan(start);
  return src.slice(start, end);
}

describe("크롬·호스트 5종은 memo 경계로 감싼다", () => {
  for (const { file, names } of MEMOIZED) {
    it(`${file} — ${names.join(" · ")}`, () => {
      const src = read(file);
      expect(src).toContain('from "react"');
      for (const name of names) {
        expect(src).toContain(`export const ${name} = memo(function ${name}(`);
        // 예전 `export function …` 이 남아 memo를 빠져나가지 않게 한다
        expect(src).not.toContain(`export function ${name}(`);
      }
      // memo로 감쌌으니 함수 끝은 `});` 로 닫는다
      expect(src.trimEnd().endsWith("});")).toBe(true);
    });
  }
});

describe("GlobeDashboard — memo 자식에 인라인 화살표·객체·JSX 노드를 넘기지 않는다", () => {
  const dashboard = (read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardMapOverlays.tsx"));

  const cases: Array<{ tag: string; expect: string[] }> = [
    {
      tag: "DashboardOverlayHost",
      expect: [
        "onDismiss: onDismissTensionSpikeStable,",
        "onDismissUxGuideBrief={onDismissUxGuideBriefStable}",
        "onBreakingFlashDrill: onBreakingFlashDrillStable,",
        "onBreakingFlashGoToLocation: onBreakingFlashGoToLocationStable,",
        "onBreakingFlashGoToPoint: onBreakingFlashGoToPointStable,",
        "onExerciseFlyTo: onExerciseFlyToStable,",
        "onChokepointFlyTo: onChokepointStressFlyToStable,",
        "timeScrubber={timeScrubberNode}",
        "liveTelemetry={liveTelemetryNode}",
        "externalLayerChips={externalLayerChipsNode}",
        "onDismissPurposeJob: onDismissPurposeJobStable,",
        "onLangChoiceConfirmed: onLangChoiceConfirmedStable,",
        "onModeApply: handleModeApplyStable,",
        "onCustomLayerApply: handleCustomLayerApplyStable,",
        "onConfirmPurposeJob: confirmPurposeJobStable,",
        "onDomainSelect: handleDomainSelectStable,",
        "onModePickerCancel: handleModePickerCancelStable,",
      ],
    },
    {
      tag: "GeopoliticsHubChrome",
      expect: [
        "onArmsClose={onArmsCloseStable}",
        "onRegimeSelectEpisode={onRegimeSelectEpisodeStable}",
        "onOpenFrictionBrief={onOpenFrictionBriefStable}",
        "onBackToFrictionList={onBackToFrictionListStable}",
        "onLivingTaiwanClose={onLivingTaiwanCloseStable}",
        "onLivingTaiwanFlyToMap={onLivingTaiwanFlyToMapStable}",
      ],
    },
    {
      tag: "GeopoliticsMapChrome",
      expect: [
        "onTheaterDetailClick={flyToTheaterDetailStable}",
        "onCloseDisputeLegend={onCloseDisputeLegendStable}",
        "onReopenDisputeLegend={onReopenDisputeLegendStable}",
        "onCloseGdeltPanel={onCloseGdeltPanelStable}",
        "onLocalAlertSelect={handleAlertSelectStable}",
        "onCloseLocalPanel={onCloseLocalPanelStable}",
      ],
    },
    {
      tag: "GeopoliticsSidebarChrome",
      expect: [
        "onFlyToCoords={onSidebarFlyToCoordsStable}",
        "onSelectGdeltEvent={handleRegionEventSelectStable}",
      ],
    },
    {
      tag: "GeopoliticsParchmentChrome",
      expect: [
        "onCloseFrictionBrief={onCloseFrictionBriefStable}",
        "onCloseShipMovementBrief={onCloseShipMovementBriefStable}",
      ],
    },
    {
      tag: "GeoeconomicsChrome",
      expect: [
        "onCloseEconNavSelection={onCloseEconNavSelectionStable}",
        "onEconRegionOpenIntel={onEconRegionOpenIntelStable}",
        "onEconRegionFlyToMap={onEconRegionFlyToMapStable}",
        "onOpenIntelSheet={openIntelSheetStable}",
      ],
    },
    {
      tag: "LayerPanelHost",
      expect: [
        "onOpenModePicker={onOpenLayerModePickerStable}",
        "scenarioPresets={layerScenarioPresets}",
        "onRefreshAis={onRefreshAisStable}",
        "onForceSync={onForceSyncStable}",
      ],
    },
    {
      tag: "HoverCardLayer",
      expect: ["onCarrierHoverEnd={onCarrierHoverEndStable}"],
    },
  ];

  for (const { tag, expect: expected } of cases) {
    it(`${tag} — 인라인 리터럴 0, 고정 참조만`, () => {
      const jsx = jsxSlice(dashboard, tag);
      expect(jsx).not.toMatch(INLINE_ARROW_ATTR);
      expect(jsx).not.toMatch(INLINE_OBJECT_ATTR);
      expect(jsx).not.toMatch(INLINE_JSX_ATTR);
      for (const needle of expected) expect(jsx).toContain(needle);
    });
  }

  it("GlobeDashboard가 고정 참조를 실제로 선언한다", () => {
    const stableCallbacks = [
      "onArmsCloseStable",
      "onRegimeSelectEpisodeStable",
      "onOpenFrictionBriefStable",
      "onBackToFrictionListStable",
      "onLivingTaiwanCloseStable",
      "onLivingTaiwanFlyToMapStable",
      "onCloseDisputeLegendStable",
      "onReopenDisputeLegendStable",
      "onCloseGdeltPanelStable",
      "onCloseLocalPanelStable",
      "handleAlertSelectStable",
      "handleRegionEventSelectStable",
      "flyToTheaterDetailStable",
      "onSidebarFlyToCoordsStable",
      "onCloseEconNavSelectionStable",
      "onEconRegionOpenIntelStable",
      "onEconRegionFlyToMapStable",
      "openIntelSheetStable",
      "onCloseFrictionBriefStable",
      "onCloseShipMovementBriefStable",
      "onCarrierHoverEndStable",
      "onOpenLayerModePickerStable",
      "onRefreshAisStable",
      "onForceSyncStable",
      "onDismissTensionSpikeStable",
      "onDismissUxGuideBriefStable",
      "onBreakingFlashGoToLocationStable",
      "onBreakingFlashGoToPointStable",
      "onExerciseFlyToStable",
      "onChokepointStressFlyToStable",
      "timeScrubberOnChangeStable",
      "timeScrubberOnGoTodayStable",
      "telemetryFlyToStable",
      "onOpenFlashMarketStable",
      "onHideHudStable",
      "onDismissPurposeJobStable",
      "onLangChoiceConfirmedStable",
      "handleModeApplyStable",
      "handleCustomLayerApplyStable",
      "confirmPurposeJobStable",
      "handleDomainSelectStable",
      "handleModePickerCancelStable",
    ];
    for (const name of stableCallbacks) {
      expect(dashboard).toContain(`const ${name} = useStableCallback(`);
    }

    const memoValues = [
      "layerScenarioPresets",
      "onBreakingFlashDrillStable",
      "timeScrubberNode",
      "liveTelemetryNode",
      "externalLayerChipsNode",
    ];
    for (const name of memoValues) {
      expect(dashboard).toContain(`const ${name} = useMemo(`);
    }

    // togglePref 파생 setter 들도 고정 참조여야 오버레이 호스트·외부 레이어 칩 memo가 유지된다
    for (const setter of [
      "setShowCityLabels",
      "setFactionMode",
      "setShowUsCarriers",
      "setShowGpsInterference",
      "setShowBriTradeConnectivity",
      "setShowUsDfcSupplyChain",
      "setLabelLanguage",
    ]) {
      expect(dashboard).toContain(`const ${setter} = useCallback(`);
    }
  });
});

describe("운영 안정성 런북 — 저장소에 실제로 있는 워크플로·경로만 참조한다", () => {
  const docPath = "docs/ops-rollback-and-review-runbook.md";

  it("런북 문서가 존재하고 세 절(헬스체크·롤백·PR 리뷰)을 담는다", () => {
    expect(existsSync(join(process.cwd(), docPath))).toBe(true);
    const doc = read(docPath);
    expect(doc).toContain("5분");
    expect(doc).toContain("롤백");
    expect(doc).toContain("리뷰");
  });

  it("문서가 언급한 `.github/workflows/*.yml` 은 모두 실재한다", () => {
    const doc = read(docPath);
    const mentioned = new Set(doc.match(/[A-Za-z0-9_-]+\.ya?ml/g) ?? []);
    expect(mentioned.size).toBeGreaterThan(0);
    for (const name of mentioned) {
      // ci.yml 처럼 workflows 밖에서 언급될 수 있는 이름은 워크플로 폴더 기준으로만 확인한다
      expect(existsSync(join(process.cwd(), ".github/workflows", name))).toBe(true);
    }
  });

  it("문서가 언급한 `/api/...` 경로는 app 라우트로 실재한다", () => {
    const doc = read(docPath);
    const routes = [...new Set((doc.match(/\/api\/[a-z0-9][a-z0-9/-]*/gi) ?? []))];
    expect(routes.length).toBeGreaterThan(0);
    for (const route of routes) {
      const clean = route.replace(/[.,;:)]+$/, "");
      const dir = join(process.cwd(), "src/app", clean);
      const routeFile = join(dir, "route.ts");
      const pageFile = join(dir, "page.tsx");
      expect(existsSync(routeFile) || existsSync(pageFile)).toBe(true);
    }
  });
});
