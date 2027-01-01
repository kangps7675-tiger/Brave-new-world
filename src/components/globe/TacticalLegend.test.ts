import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_LAYER_PREFS, type LayerPrefs } from "@/lib/layerPrefs";
import { TacticalLegend, TacticalLegendView } from "@/components/globe/TacticalLegend";

const read = (rel: string) => readFileSync(join(__dirname, "..", "..", "..", rel), "utf8");

function html(prefs: Partial<LayerPrefs>, open: boolean, counts?: Record<string, number>): string {
  return renderToStaticMarkup(
    createElement(TacticalLegendView, {
      en: false,
      compact: false,
      prefs,
      counts,
      open,
      onToggleOpen: () => undefined,
      onToggle: () => undefined,
    }),
  ).replace(/<!-- -->/g, "");
}

describe("TacticalLegendView — 전술창 우측 토글 범례", () => {
  it("접힌 칩은 켜짐/전체만 보여 주고, 패널은 열 때만 그린다", () => {
    const closed = html(DEFAULT_LAYER_PREFS, false);
    expect(closed).toContain("data-tactical-legend-toggle");
    expect(closed).not.toContain("data-tactical-legend-panel");
    const open = html(DEFAULT_LAYER_PREFS, true);
    expect(open).toContain("data-tactical-legend-panel");
    expect(open).toContain("전쟁의 양상");
  });

  it("토글 항목마다 switch 와 켜짐 상태, 파생 항목(교차확인)은 자동 표시", () => {
    const prefs: Partial<LayerPrefs> = { ...DEFAULT_LAYER_PREFS, showWarZones: true, showUcdpEvents: true };
    const out = html(prefs, true, { warZones: 38, firmsCrossCheck: 2 });
    expect(out).toContain('data-tactical-legend-item="war-zones"');
    expect(out).toContain('data-tactical-legend-on="1"');
    expect(out).toContain('data-tactical-legend-toggle-pref="showWarZones"');
    expect(out).toContain('aria-checked="true"');
    // 실데이터 없는 UCDP 는 범례에 없다
    expect(out).not.toContain("ucdp");
    // 교차확인은 토글 없는 파생 항목 — 숫자만
    expect(out).toContain('data-tactical-legend-item="crosscheck"');
    expect(out).toContain('data-tactical-legend-on="derived"');
    expect(out).toMatch(/data-tactical-legend-count="war-zones"[^>]*>38</);
    expect(out).toMatch(/data-tactical-legend-count="crosscheck"[^>]*>2</);
  });

  it("꺼진 항목의 숫자는 지어내지 않고 「—」", () => {
    const prefs: Partial<LayerPrefs> = { ...DEFAULT_LAYER_PREFS, showFirmsFires: false };
    const out = html(prefs, true, { firms: 900 });
    expect(out).toMatch(/data-tactical-legend-count="firms"[^>]*>—</);
  });

  it("칩은 「전황 · 켜진 표시 N개」 사람 말이고, 펼치면 「켜진 선·불빛」 시각 범례가 선다", () => {
    const prefs: Partial<LayerPrefs> = {
      ...DEFAULT_LAYER_PREFS,
      showFactionColors: true,
      factionMode: "west",
      showAlliedBlocs: true,
      showConflictEvents: true,
      showWarZones: true,
    };
    const closed = html(prefs, false, { conflictEvents: 12 });
    expect(closed).toContain("전황 · 켜진 표시");
    expect(closed).toContain("개");
    expect(closed).not.toContain("분쟁 범례");
    const open = html(prefs, true, { conflictEvents: 12 });
    expect(open).toContain("data-globe-visual-key=\"tactical\"");
    expect(open).toContain("data-visual-key-entry=\"war-events\"");
    expect(open).toContain("data-visual-key-entry=\"faction-west\"");
    expect(open).toContain("data-legend-guide");
  });
});

describe("전술창 우측 기둥 — 범례·시그널 데스크 버튼 겹침 0px 회귀 (2026-12-27)", () => {
  function host(props: Partial<Parameters<typeof TacticalLegend>[0]> = {}): string {
    return renderToStaticMarkup(
      createElement(TacticalLegend, {
        en: false,
        compact: false,
        prefs: DEFAULT_LAYER_PREFS,
        counts: {},
        onToggle: () => undefined,
        ...props,
      }),
    );
  }

  it("기둥 안(embedded)에서는 fixed·top: rightRailTop·right 고정을 쓰지 않는다 — 시그널 데스크 버튼 위에 올라타지 않는다", () => {
    const out = host({ embedded: true });
    expect(out).toContain('data-tactical-legend-embedded="1"');
    expect(out).toContain("data-tactical-legend-toggle");
    // 고정 좌표 없음 — 예전엔 fixed top: rightRailTop; right: .75rem 으로 DeskInboxToggle과 정확히 겹쳤다
    expect(out).not.toMatch(/\bfixed\b/);
    expect(out).not.toContain("right:0.75rem");
    expect(out).not.toContain("top:calc(");
    expect(out).not.toContain("z-index");
    // 한 flex 기둥 안에 인라인으로 흐른다
    expect(out).toMatch(/class="pointer-events-none flex w-full[^"]*flex-col items-end/);
  });

  it("수신함이 열렸을 때(deskOpen)만 고정 호스트로 수신함 왼쪽에 비켜 선다", () => {
    const out = host({ deskOpen: true });
    expect(out).toContain('data-tactical-legend-embedded="0"');
    expect(out).toContain("fixed");
    expect(out).toContain("right:calc(min(26rem, 92vw) + 1.25rem)");
    expect(out).toContain("top:calc(max(var(--hover-nav-base-height, 0px)");
    // 수신함 자리(오른쪽 끝)를 그대로 차지하지 않는다
    expect(out).not.toContain("right:0.75rem");
  });

  it("펼침 상태는 제어(/open)로 기둥↔고정 호스트 전환에도 유지된다", () => {
    const closed = host({ embedded: true, open: false, onToggleOpen: () => undefined });
    expect(closed).toContain('data-tactical-legend-open="0"');
    expect(closed).not.toContain("data-tactical-legend-panel");
    const open = host({ embedded: true, open: true, onToggleOpen: () => undefined });
    expect(open).toContain('data-tactical-legend-open="1"');
    expect(open).toContain("data-tactical-legend-panel");
  });

  it("GlobeDashboard — 2키 우측 한 기둥은 전술 범례 → 확대/축소 → 시그널 데스크 → 속보 알림 순으로 한 flex column에 쌓는다", () => {
    const src = ((read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardMapOverlays.tsx")) + read("src/components/globe/DashboardWatchers.tsx"));
    const railAt = src.indexOf("data-right-rail");
    const railBlock = src.slice(railAt, src.indexOf("<TrackingToggles", railAt));
    // 전술 범례 슬롯이 우측 기둥 안, DeskInboxToggle 앞에 있다
    const slotAt = railBlock.indexOf("data-tactical-rail-slot");
    const deskAt = railBlock.indexOf("<DeskInboxToggle");
    expect(slotAt).toBeGreaterThan(-1);
    expect(deskAt).toBeGreaterThan(slotAt);
    expect(railBlock.slice(slotAt, deskAt)).toContain("<TacticalLegend");
    expect(railBlock.slice(slotAt, deskAt)).toContain("embedded");
    // 확대/축소도 같은 기둥 안에 인라인으로 선다
    expect(railBlock.slice(slotAt, deskAt)).toContain("data-tactical-zoom-slot");
    expect(railBlock.slice(slotAt, deskAt)).toContain("<MapZoomControl");
    expect(railBlock.slice(slotAt, deskAt)).toContain("inline");
    // 관측창(1키) 기둥·트레이더(3키)는 그대로 — 관측 범례는 별도 호스트
    expect(src).toContain("<ObserveLegend");
  });

  it("GlobeDashboard — 고정 TacticalLegend는 수신함이 열렸을 때(deskInboxShown)만, 단독 MapZoomControl은 전술창에서 숨김", () => {
    const src = ((read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardMapOverlays.tsx")) + read("src/components/globe/DashboardWatchers.tsx"));
    expect(src).toContain('globeMode === "tactical" && deskInboxShown ? (');
    expect(src).toContain('globeMode !== "tactical" ? <MapZoomControl');
    // 예전 단독 고정 렌더(deskInboxShown 조건 없음)가 남아 있지 않다
    expect(src).not.toContain('globeMode === "tactical" ? (\n        <TacticalLegend');
  });
});
