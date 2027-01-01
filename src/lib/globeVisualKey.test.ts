import { describe, expect, it } from "vitest";
import { DEFAULT_LAYER_PREFS, type LayerPrefs } from "@/lib/layerPrefs";
import { applyOsintViewPatch } from "@/lib/osintVisualHierarchy";
import { TACTICAL_LEGEND_ITEMS } from "@/lib/tacticalLegend";
import {
  VISUAL_KEY_CABLE_GLOW,
  VISUAL_KEY_CABLE_CORE,
  VISUAL_KEY_FACTION_WEST,
  VISUAL_KEY_PIPELINE_CORE,
  VISUAL_KEY_PIPELINE_GLOW,
  VISUAL_KEY_SWING_BLOC,
  buildGlobeVisualKey,
  visualKeyChipLabel,
} from "@/lib/globeVisualKey";

const OBSERVE_PREFS = applyOsintViewPatch(DEFAULT_LAYER_PREFS, "observe-intel");

function flatIds(key: ReturnType<typeof buildGlobeVisualKey>): string[] {
  return key.groups.flatMap((group) => group.entries.map((entry) => entry.id));
}

describe("globeVisualKey — 켜진 선·불빛만 한눈에", () => {
  it("4 인프라: 기본 관측 프리셋에서 켜진 항목만 담고, 꺼진 항목은 넣지 않는다", () => {
    const key = buildGlobeVisualKey("observe", OBSERVE_PREFS, { firms: 120, cables: 640 });
    const ids = flatIds(key);
    expect(ids).toContain("cables");
    expect(ids).toContain("pipelines");
    expect(ids).toContain("firms");
    expect(ids).toContain("lng-terminals");
    // 기본 관측 프리셋에서 꺼진 레이어는 나오지 않는다 — 켜진 것만
    const withoutDc = buildGlobeVisualKey("observe", { ...OBSERVE_PREFS, showAiDataCenters: false }, undefined);
    expect(flatIds(withoutDc)).not.toContain("data-centers");
    expect(key.activeCount).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(0);

    // 꺼진 항목을 켜면 그때 목록에 들어온다
    const withDc = buildGlobeVisualKey("observe", { ...OBSERVE_PREFS, showAiDataCenters: true }, undefined);
    expect(flatIds(withDc)).toContain("data-centers");
  });

  it("색·모양은 실제 지도 레이어 값과 같다 — 해저케이블 크림슨 발광·파이프라인 웜 화이트 발광", () => {
    const key = buildGlobeVisualKey("observe", OBSERVE_PREFS, { cables: 640 });
    const entries = key.groups.flatMap((g) => g.entries);
    const cables = entries.find((e) => e.id === "cables")!;
    expect(cables.category).toBe("line");
    expect(cables.color).toBe(VISUAL_KEY_CABLE_CORE);
    expect(cables.glow).toBe(VISUAL_KEY_CABLE_GLOW);
    expect(cables.count).toBe(640);
    expect(cables.meaningKo).toContain("해저케이블");

    const pipelines = entries.find((e) => e.id === "pipelines")!;
    expect(pipelines.category).toBe("line");
    expect(pipelines.color).toBe(VISUAL_KEY_PIPELINE_CORE);
    expect(pipelines.glow).toBe(VISUAL_KEY_PIPELINE_GLOW);
    expect(pipelines.meaningKo).toContain("파이프라인");

    // 선 그룹이 점·면보다 먼저 온다
    expect(key.groups[0]!.id).toBe("line");
  });

  it("야경(showNightSide)이 켜지면 불빛 항목으로 들어온다", () => {
    const off = buildGlobeVisualKey("observe", { ...OBSERVE_PREFS, showNightSide: false }, undefined);
    expect(flatIds(off)).not.toContain("night-side");
    const on = buildGlobeVisualKey("observe", { ...OBSERVE_PREFS, showNightSide: true }, undefined);
    expect(flatIds(on)).toContain("night-side");
  });

  it("3 전황: 켜진 토글 항목 + 진영 면만 고르고, 파생 항목은 건수가 있을 때만 넣는다", () => {
    const prefs: Partial<LayerPrefs> = {
      ...DEFAULT_LAYER_PREFS,
      showFactionColors: true,
      factionMode: "west",
      showAlliedBlocs: true,
      showFirmsFires: true,
      showConflictEvents: true,
      showWarZones: true,
      showUkraineControl: false,
      showGpsInterference: false,
    };
    const key = buildGlobeVisualKey("tactical", prefs, { conflictEvents: 12, firmsCrossCheck: 0 });
    const ids = flatIds(key);
    expect(ids).toContain("war-events");
    expect(ids).toContain("war-zones");
    expect(ids).toContain("firms");
    expect(ids).toContain("faction-west");
    expect(ids).not.toContain("ukraine-control");
    expect(ids).not.toContain("yemen-control"); // 우크라 전선이 꺼지면 후티 통제면도 없다
    expect(ids).not.toContain("crosscheck"); // 겹친 곳 0건이면 표시하지 않는다
    const faction = key.groups.flatMap((g) => g.entries).find((e) => e.id === "faction-west")!;
    expect(faction.category).toBe("area");
    expect(faction.color).toBe(VISUAL_KEY_FACTION_WEST);

    // 건수가 있으면 파생 항목(교차확인)도 들어온다
    const withCross = buildGlobeVisualKey("tactical", prefs, { firmsCrossCheck: 3 });
    expect(flatIds(withCross)).toContain("crosscheck");

    // 스윙 모드는 앰버 면 하나
    const swing = buildGlobeVisualKey("tactical", { ...prefs, factionMode: "swing" }, undefined);
    const swingIds = flatIds(swing);
    expect(swingIds).toContain("faction-swing");
    expect(swingIds).not.toContain("faction-west");
    expect(swing.groups.flatMap((g) => g.entries).find((e) => e.id === "faction-swing")!.color).toBe(
      VISUAL_KEY_SWING_BLOC,
    );
  });

  it("접힌 칩 문구는 사람 말이다 — 「켜진 표시 N개」", () => {
    const key = buildGlobeVisualKey("observe", OBSERVE_PREFS, undefined);
    expect(visualKeyChipLabel(key, false)).toBe(`켜진 표시 ${key.activeCount}개`);
    expect(visualKeyChipLabel(key, true)).toBe(`Shown ${key.activeCount}`);
    expect(key.summaryKo).toContain("선");
    expect(key.summaryEn).toContain("Lines");
    expect(key.summaryKo).not.toMatch(/\/\d+/);
  });

  it("켜진 표시가 하나도 없으면 빈 목록과 0개", () => {
    const offRecord: Record<string, boolean> = { showFactionColors: false, showAlliedBlocs: false, showImagery: false };
    for (const item of TACTICAL_LEGEND_ITEMS) for (const key of item.keys) offRecord[key as string] = false;
    const key = buildGlobeVisualKey("tactical", { ...DEFAULT_LAYER_PREFS, ...offRecord } as Partial<LayerPrefs>, undefined);
    expect(key.groups).toEqual([]);
    expect(key.activeCount).toBe(0);
    expect(key.summaryKo).toBe("");
  });
});
