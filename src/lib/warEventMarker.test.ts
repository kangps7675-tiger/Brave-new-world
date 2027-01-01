import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ConflictEventHtmlMarker } from "@/lib/conflictEvents/buildLayer";
import {
  conflictClusterSourceItems,
  warEventDetailFromCluster,
  warEventDetailFromEuropeDrone,
  warEventDetailFromRussiaStrike,
} from "@/lib/warEventDetail";
import {
  FIRMS_HEAT_TOOLTIP_KO,
  WAR_CROSSCHECK_RING_STROKE_PX,
  WAR_CROSSCHECK_TOOLTIP_KO,
  warEventHeading,
  warEventShapeFor,
} from "@/lib/warEventMarker";
import { NewsSpotSidebarView } from "@/components/globe/NewsSpotSidebar";
import type { EuropeDroneIncidentHtmlMarker, RussiaStrikeIncidentHtmlMarker } from "@/components/globe/types";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

function cluster(over: Partial<ConflictEventHtmlMarker> = {}): ConflictEventHtmlMarker {
  return {
    markerId: "conflict-event-c1",
    displayKind: "conflict-event",
    clusterId: "c1",
    lat: 49.99,
    lng: 36.23,
    category: "drone",
    theater: "ukraine",
    titleKo: "하르키우 드론 공격 보도",
    titleEn: "Kharkiv drone strike reports",
    bodyKo: "드론 · 우크라이나\n3개 독립 소스가 보도\nReuters, AP, AFP",
    bodyEn: "Drone · Ukraine\n3 independent sources reported this\nReuters, AP, AFP",
    confidence: "corroborated",
    sources: [
      { id: "s1", name: "Reuters", url: "https://example.com/1", title: "Drone hits Kharkiv", occurredAt: "2026-12-27T10:00:00Z", channel: "rss" },
      { id: "s2", name: "AP", url: "https://example.com/2", title: "Kharkiv drone strike", occurredAt: "2026-12-27T10:30:00Z", channel: "rss" },
      { id: "s3", name: "GDELT", url: "https://example.com/3", title: "Ukraine drone report", occurredAt: null, channel: "gdelt" },
    ],
    firstSeenAt: "2026-12-27T10:00:00Z",
    lastConfirmedAt: "2026-12-27T10:30:00Z",
    intensity: 0.82,
    trustTier: 1,
    heroStatus: "confirmed",
    evidenceTier: "reported",
    perspectiveCount: 3,
    accent: "cyan",
    ...over,
  };
}

const droneIncident: EuropeDroneIncidentHtmlMarker = {
  id: "ed-poland-lublin",
  kind: "border-incursion",
  lat: 51.6,
  lng: 23.05,
  titleKo: "폴란드 루블린주 (2025.9.9-10)",
  titleEn: "Lublin Voivodeship, Poland (9-10 Sep 2025)",
  bodyKo: "러시아 드론 19~23기가 폴란드 영공에 진입, 최소 4기가 요격됨.",
  bodyEn: "19-23 Russian drones entered Polish airspace; at least 4 shot down.",
  intensity: 1,
  sourceUrl: "https://en.wikipedia.org/wiki/2025_Russian_drone_incursion_into_Poland",
  dateKo: "2025-09-09 ~ 09-10",
  dateEn: "9-10 Sep 2025",
  markerId: "europe-drone-ed-poland-lublin",
  displayKind: "europe-drone-incident",
  provenance: "seed-source",
  gdeltSourceUrl: null,
};

describe("전장 사건 머리말 · 모양 — 실제 유형이 있을 때만", () => {
  it("드론은 「드론 피격」, 공습·미사일·폭발은 「공습·포격」, 교전·월선은 「교전」", () => {
    expect(warEventHeading("drone")).toEqual({ ko: "드론 피격", en: "Drone strike" });
    expect(warEventHeading("airstrike").ko).toBe("공습·포격");
    expect(warEventHeading("missile").ko).toBe("공습·포격");
    expect(warEventHeading("explosion").ko).toBe("공습·포격");
    expect(warEventHeading("clash").ko).toBe("교전");
    expect(warEventHeading("incursion").ko).toBe("교전");
    expect(warEventHeading("unknown").ko).toBe("전장 사건");
    expect(warEventHeading(null).ko).toBe("전장 사건");
  });

  it("모양·색 — 작은 딥 크림슨 다이아몬드(드론) / 버밀리온 역삼각형(공습) / 진한 사각형(교전)", () => {
    expect(warEventShapeFor("drone")).toEqual({ shape: "diamond", color: "#9b1120" });
    expect(warEventShapeFor("airstrike")).toEqual({ shape: "triangle", color: "#c0392b" });
    expect(warEventShapeFor("clash")).toEqual({ shape: "square", color: "#8e1b1b" });
    expect(warEventShapeFor("mystery").shape).toBe("dot");
  });

  it("FIRMS 열감지 툴팁·교차확인 문구·링 굵기(0.75px)가 지시 그대로다", () => {
    expect(FIRMS_HEAT_TOOLTIP_KO).toContain("위성 열감지 (산불·공장 포함, 폭격 단정 불가)");
    expect(WAR_CROSSCHECK_TOOLTIP_KO).toContain("교차확인 (위성 열감지 + 보도 일치)");
    expect(WAR_CROSSCHECK_RING_STROKE_PX).toBe(0.75);
  });
});

describe("전장 사건 상세 카드 — 원본에 없는 값은 미확인(추측 금지)", () => {
  it("보도 클러스터 → 머리말·일시·지역·요약·출처 링크", () => {
    const d = warEventDetailFromCluster(cluster(), "ko");
    expect(d.headingKo).toBe("드론 피격");
    expect(d.regionKo).toBe("우크라이나");
    expect(d.sources).toHaveLength(3);
    expect(d.sources[0]!.url).toBe("https://example.com/1");
    const modelFact = d.facts.find((f) => f.labelKo === "드론 기종");
    expect(modelFact?.valueKo).toContain("미확인");
    const launched = d.facts.find((f) => f.labelKo === "발사 수 · 요격 수");
    expect(launched?.valueKo).toContain("미확인");
  });

  it("유럽 드론 시드 → 일시는 원문 날짜, 기종·수치는 미확인, 공식 출처 링크", () => {
    const d = warEventDetailFromEuropeDrone(droneIncident, "ko");
    expect(d.headingKo).toBe("드론 피격");
    expect(d.isDrone).toBe(true);
    expect(d.facts.find((f) => f.labelKo === "일시")?.valueKo).toBe("2025-09-09 ~ 09-10");
    expect(d.facts.find((f) => f.labelKo === "드론 수 · 기종")?.valueKo).toContain("미확인");
    expect(d.sources[0]!.url).toBe(droneIncident.sourceUrl);
  });

  it("우크라→러시아 타격(라이브 GDELT) → 머리말·일시·지역·GDELT 출처, 궤적은 미확인", () => {
    const incident: RussiaStrikeIncidentHtmlMarker = {
      id: "live-ru-ce-abc",
      kind: "drone",
      lat: 50.6,
      lng: 36.6,
      titleKo: "Ukrainian drones strike Belgorod oil depot",
      titleEn: "Ukrainian drones strike Belgorod oil depot",
      bodyKo: "국경 최다 피격지 · 드론·포격 빈발",
      bodyEn: "Most-struck border region · drones / shelling",
      intensity: 0.9,
      occurredAt: "2026-12-27T03:15:00Z",
      markerId: "ua-strike-ru-live-ru-ce-abc",
      displayKind: "russia-strike-incident",
      provenance: "seed-source",
      gdeltSourceUrl: "https://example.com/gdelt-ru",
    };
    const d = warEventDetailFromRussiaStrike(incident, "ko");
    expect(d.headingKo).toBe("우크라 → 러시아 타격");
    expect(d.isDrone).toBe(true);
    expect(d.facts.find((f) => f.labelKo === "일시")?.valueKo).toBe("2026-12-27 03:15 UTC");
    expect(d.facts.find((f) => f.labelKo === "궤적 · 탄착")?.valueKo).toContain("미확인");
    expect(d.bodyKo).toContain("보도 · 미확인");
    expect(d.sources).toHaveLength(1);
    expect(d.sources[0]!.name).toBe("GDELT");
    expect(d.sources[0]!.url).toBe("https://example.com/gdelt-ru");
  });

  it("우크라→러시아 타격 시드 앵커(라이브 없음) → 일시·출처는 미확인, 근거는 「앵커만」", () => {
    const incident: RussiaStrikeIncidentHtmlMarker = {
      id: "seed-ru-ru-belgorod",
      kind: "drone",
      lat: 50.6,
      lng: 36.6,
      titleKo: "벨고로드 일대",
      titleEn: "Belgorod area",
      bodyKo: "국경 최다 피격지 · 드론·포격 빈발",
      bodyEn: "Most-struck border region · drones / shelling",
      intensity: 0.5,
      occurredAt: null,
      markerId: "ua-strike-ru-seed-ru-ru-belgorod",
      displayKind: "russia-strike-incident",
      provenance: "seed-fallback",
      gdeltSourceUrl: null,
    };
    const d = warEventDetailFromRussiaStrike(incident, "en");
    expect(d.headingEn).toBe("Ukraine → Russia strike");
    expect(d.facts.find((f) => f.labelEn === "When")?.valueEn).toContain("Unconfirmed");
    expect(d.facts.find((f) => f.labelEn === "Basis")?.valueEn).toContain("Anchor only");
    expect(d.sources).toHaveLength(0);
  });
});

describe("원형 숫자 배지 → 목록 N개: 배지 숫자와 목록 건수가 정확히 같다", () => {
  it("배지 숫자(sources.length) = 목록 길이 — 중복·누락 0", () => {
    const c = cluster();
    const items = conflictClusterSourceItems(c, false);
    expect(c.perspectiveCount).toBe(c.sources.length);
    expect(items).toHaveLength(c.perspectiveCount);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(items.map((i) => i.source)).toEqual(["Reuters", "AP", "GDELT"]);
    // 각 항목: 유형 머리말 · 시각 · 제목 · 출처 링크
    expect(items.every((i) => i.heading === "드론 피격")).toBe(true);
    expect(items[0]!.title).toBe("Drone hits Kharkiv");
    expect(items[0]!.url).toBe("https://example.com/1");
    expect(Number.isFinite(items[2]!.at)).toBe(true); // occurredAt null → 클러스터 확인 시각
  });

  it("사이드바 렌더 — N건 배지와 N개 행·출처 링크, 제목을 그린다", () => {
    const c = cluster();
    const items = conflictClusterSourceItems(c, false);
    const html = renderToStaticMarkup(
      createElement(NewsSpotSidebarView, {
        en: false,
        items,
        title: "보도·신호 목록",
        onSelect: () => undefined,
        onClose: () => undefined,
      }),
    ).replace(/<!-- -->/g, "");
    expect(html).toMatch(/data-news-spot-count[^>]*>3건</);
    expect(html.match(/data-news-spot-item=/g)).toHaveLength(3);
    expect(html.match(/data-news-spot-link=/g)).toHaveLength(3);
    expect(html).toContain("드론 피격");
    expect(html).toContain("보도·신호 목록");
  });
});

describe("클릭 배선 — flyTo 금지 · 상세 카드 · 숫자 배지 목록", () => {
  const overlay = read("src/components/globe/markers/createDashboardHtmlOverlayElement.ts");
  const markerSrc = read("src/lib/warEventMarker.ts");
  const sidebarSrc = read("src/components/globe/NewsSpotSidebar.tsx");
  const dashboard = (read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardWatchers.tsx"));

  it("유럽 드론·전장 사건 클릭은 openSelection(war-event) — flyTo 없음", () => {
    const at = overlay.indexOf('if (item.displayKind === "europe-drone-incident") {');
    const block = overlay.slice(at, overlay.indexOf('if (item.displayKind === "conflict-event") {', at));
    expect(block).toContain('openSelection({ kind: "war-event"');
    expect(block).not.toContain("flyTo(");
    expect(block).not.toContain("openExternalUrl");

    const at2 = overlay.indexOf('if (item.displayKind === "conflict-event") {');
    const block2 = overlay.slice(at2, overlay.indexOf('if (item.displayKind === "firms-crosscheck") {', at2));
    expect(block2).toContain('openSelection({ kind: "war-event"');
    expect(block2).toContain("openConflictClusterSources?.(inc)");
    expect(block2).not.toContain("flyTo(");
  });

  it("마커는 히트 영역 있는 버튼(role=button·tabindex·cursor pointer)이고 숫자 배지는 별도 <button>", () => {
    expect(markerSrc).toContain('root.setAttribute("role", "button")');
    expect(markerSrc).toContain('root.setAttribute("tabindex", "0")');
    expect(markerSrc).toContain("pointer-events: auto");
    expect(markerSrc).toContain("cursor: pointer");
    expect(markerSrc).toContain("width: 20px");
    expect(markerSrc).toContain('document.createElement("button")');
    expect(markerSrc).toContain("badge.dataset.warCount");
    expect(markerSrc).toContain("handlers?.onCountClick?.()");
    expect(markerSrc).toContain("ev.stopPropagation()");
  });

  it("전장 사건 branch는 deps.openConflictClusterSources 를 받고 글루보드가 핸들러를 넘긴다", () => {
    expect(overlay).toContain("openConflictClusterSources?: (marker: ConflictEventHtmlMarker) => void;");
    expect(dashboard).toContain("openConflictClusterSources,");
    expect(dashboard).toContain("const openConflictClusterSources = useCallback(");
    // 숫자 배지 사이드바 — ESC·✕ 닫기(NewsSpotSidebar)
    expect(sidebarSrc).toContain('if (event.key === "Escape") onClose();');
    expect(sidebarSrc).toContain("data-news-spot-close");
    expect(dashboard).toContain("warClusterSpotItems.length > 0");
    expect(dashboard).toContain("onClose={() => setWarClusterSpot(null)}");
  });

  it("교차확인 링은 0.75px 아이보리/금색 고리 하나 — flyTo·애니메이션 없음", () => {
    expect(markerSrc).toContain("border:${WAR_CROSSCHECK_RING_STROKE_PX}px solid rgba(234,217,168,0.62)");
    expect(markerSrc).not.toContain("@keyframes");
    expect(dashboard).toContain("firmsCrossCheckMarkers");
    expect(read("src/components/globe/hooks/useGlobeOverlayModel.ts")).toContain("firmsCrossCheckMarkers");
  });
});
