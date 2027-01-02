import { createElement, type RefObject } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ONTOLOGY_DIM_ALPHA,
  ONTOLOGY_LINK_SOURCE_ID,
  ONTOLOGY_NODE_SOURCE_ID,
  OntologyLinkOverlay,
  OntologyLinkOverlayView,
  type OntologyLinkOverlayViewProps,
} from "@/components/ontology/OntologyLinkOverlay";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import { buildEntityGraph } from "@/lib/ontology/buildEntityGraph";
import { selectOntologyFocus } from "@/lib/ontology/selectOntologyFocus";
import { buildOntologyMapFeatures } from "@/lib/ontology/ontologyGeoJson";
import { OFFICIAL_PUBLIC_DOMAIN_VIDEOS } from "@/data/officialPublicDomainVideos";
import { OFFICIAL_VIDEO_PUBLIC_DOMAIN_LABEL } from "@/lib/officialVideo/officialVideo";
import { makeReticleTarget } from "@/lib/showreel/reconReticle";

const NOW = Date.UTC(2027, 0, 1, 12, 0, 0);

function focusView() {
  const g = buildEntityGraph({
    now: NOW,
    infra: [
      {
        id: "choke-hormuz",
        kind: "chokepoint",
        name: "호르무즈 해협",
        lat: 26.58,
        lng: 56.25,
        tier: 1,
        meta: { nameEn: "Strait of Hormuz", relatedTickers: "Brent" },
      },
    ],
    breaking: [
      {
        id: "b1",
        title: "Tanker seized near Hormuz",
        lat: 26.6,
        lng: 56.3,
        at: NOW - 3_600_000,
        source: "liveua",
        sourceLabel: "LiveUA",
      },
    ],
  });
  const view = selectOntologyFocus(g, "breaking:b1", { at: NOW })!;
  const features = buildOntologyMapFeatures(view);
  return { view, features, focusNode: view.focus };
}

function viewProps(overrides: Partial<OntologyLinkOverlayViewProps> = {}): OntologyLinkOverlayViewProps {
  const { view, features, focusNode } = focusView();
  return {
    en: false,
    isCompactUi: false,
    enabled: true,
    showreelOn: false,
    showreelBlockedReason: null,
    stopsCount: 0,
    stopIndex: 0,
    stop: null,
    scrubHours: 168,
    scrubLabel: "실시간",
    scrubPlaying: false,
    notice: null,
    focusNode,
    focusHidden: false,
    view,
    labels: features.labels,
    onToggleEnabled: () => undefined,
    onToggleShowreel: () => undefined,
    onCloseFocus: () => undefined,
    onScrubChange: () => undefined,
    onToggleScrubPlay: () => undefined,
    onSelectRelated: () => undefined,
    ...overrides,
  };
}

function html(props: Partial<OntologyLinkOverlayViewProps> = {}): string {
  return renderToStaticMarkup(createElement(OntologyLinkOverlayView, viewProps(props)));
}

describe("OntologyLinkOverlayView — 온톨로지 1클릭 관계선", () => {
  it("포커스 중에는 스포트라이트 디밍·근거 라벨·관계 카드가 뜨고 배경을 28% 밝기로 누른다", () => {
    const out = html();
    expect(out).toContain('data-ontology-dim-active="1"');
    expect(out).toContain(`data-ontology-dim-alpha="${ONTOLOGY_DIM_ALPHA}"`);
    expect(ONTOLOGY_DIM_ALPHA).toBe(0.72);
    expect(out).toContain('data-ontology-dim="true"');
    expect(out).toContain("opacity-100");
    expect(out).toContain("data-ont-label");
    expect(out).toContain("근접");
    expect(out).toContain("data-ontology-card");
    expect(out).toContain("호르무즈 해협");
    expect(out).toContain("data-ontology-evidence=");
    expect(out).toContain("노드 2 · 관계 1");
    expect(out).toContain("규칙 기반 · LLM 호출 없음");
    expect(out).toContain("해제 (Esc)");
  });

  it("포커스가 없으면 디밍은 opacity-0이고 카드가 없다", () => {
    const out = html({ view: null, focusNode: null, labels: [] });
    expect(out).toContain('data-ontology-dim-active="0"');
    expect(out).toContain("opacity-0");
    expect(out).not.toContain("data-ontology-card");
  });

  it("컨트롤: 온톨로지 토글·쇼릴 토글(기본 OFF)·D-7 스크러버", () => {
    const out = html();
    expect(out).toContain("data-ontology-controls");
    expect(out).toContain("data-ontology-toggle");
    expect(out).toContain('aria-pressed="true"');
    expect(out).toContain("data-showreel-toggle");
    expect(out).toContain('data-showreel-state="off"');
    expect(out).toContain("data-ontology-scrubber");
    expect(out).toContain('max="168"');
    expect(out).toContain("data-ontology-scrub-play");
    expect(out).toContain("실시간");
  });

  it("쇼릴이 켜지면 정류장 요약(1줄 수치)과 정지 단추가 카드에 뜬다", () => {
    const out = html({
      showreelOn: true,
      stopsCount: 2,
      stopIndex: 0,
      stop: {
        id: "convergence:conv-1",
        nodeId: "convergence:conv-1",
        kind: "convergence",
        lat: 24.5,
        lng: 119.5,
        title: "대만해협 수렴 경보",
        titleEn: "Taiwan Strait convergence alert",
        summaryKo: "항공·해상 — 군용기 12대 · 위험 · 독립 축 4개 · 01-01 12:00",
        summaryEn: "Air·sea — 12 military aircraft · critical",
        at: NOW - 600_000,
        score: 130,
        source: "수렴 경보",
        altitude: 0.52,
      },
    });
    expect(out).toContain('data-ontology-card-mode="showreel"');
    expect(out).toContain("data-showreel-summary");
    expect(out).toContain("항공·해상 — 군용기 12대");
    expect(out).toContain("1/2");
    expect(out).toContain("12초 간격");
    expect(out).toContain("data-showreel-stop");
  });

  it("저사양·모션 감소에는 쇼릴 단추가 비활성화되고 자동 정지 사유를 보여 준다", () => {
    const low = html({ showreelBlockedReason: "lowSpec" });
    expect(low).toContain("저사양 자동정지");
    expect(low).toMatch(/data-showreel-toggle[^>]*disabled/);
    const reduced = html({ showreelBlockedReason: "reducedMotion" });
    expect(reduced).toContain("모션 감소 자동정지");
  });

  it("타임라인 이전이면 '아직 없음' 안내를 띄운다", () => {
    const out = html({ view: null, labels: [], focusHidden: true });
    expect(out).toContain("data-ontology-hidden-by-timeline");
    expect(out).toContain("이 시점에는 아직 이 사건이 없습니다");
  });

  it("쇼릴 정류장에 공식 공개 영상이 있으면 카드 맨 위에서 바로 재생한다", () => {
    const out = html({
      showreelOn: true,
      stopsCount: 1,
      stopIndex: 0,
      stop: {
        id: "breaking:b1",
        nodeId: "breaking:b1",
        kind: "breaking",
        lat: 26.6,
        lng: 56.3,
        title: "Operation Epic Fury strikes resume",
        titleEn: "Operation Epic Fury strikes resume",
        summaryKo: "LiveUA — strikes resume",
        summaryEn: "LiveUA — strikes resume",
        at: NOW - 600_000,
        score: 90,
        source: "LiveUA",
        altitude: 0.6,
        officialVideo: OFFICIAL_PUBLIC_DOMAIN_VIDEOS[0],
      },
    });
    expect(out).toContain("data-official-video-badge");
    expect(out).toContain(OFFICIAL_VIDEO_PUBLIC_DOMAIN_LABEL);
    expect(out).toContain("data-showreel-video");
    expect(out).toContain("data-official-video-cut-in");
    expect(out).toContain(OFFICIAL_PUBLIC_DOMAIN_VIDEOS[0]!.videoUrl);
    expect(out).toContain("위치 미공개");
    expect(out).toContain('data-showreel-keep="1"');
  });

  it("영상이 재생 중이면 자동 넘김을 멈춘다는 표시가 붙는다", () => {
    const out = html({
      showreelOn: true,
      stopsCount: 1,
      stopIndex: 0,
      stopVideoPlaying: true,
      stop: {
        id: "convergence:conv-1",
        nodeId: "convergence:conv-1",
        kind: "convergence",
        lat: 24.5,
        lng: 119.5,
        title: "대만해협 수렴 경보",
        titleEn: "Taiwan Strait convergence alert",
        summaryKo: "항공·해상 — 군용기 12대",
        summaryEn: "Air·sea — 12 military aircraft",
        at: NOW - 600_000,
        score: 130,
        source: "수렴 경보",
        altitude: 0.52,
      },
    });
    expect(out).toContain("영상 재생 중 — 자동 넘김 멈춤");
  });

  it("조준경 목표가 있으면 레티클을 오버레이에 그린다", () => {
    const target = makeReticleTarget({
      id: "convergence:conv-1",
      lat: 24.5,
      lng: 119.5,
      label: "대만해협 수렴 경보",
      source: "수렴 경보",
      certainty: "estimated",
      zoom: 15,
    })!;
    const out = html({ reticleTarget: target, reticleState: "locking", reticleZoomLabel: "위성 z 15.0" });
    expect(out).toContain("data-recon-reticle");
    expect(out).toContain('data-reticle-state="locking"');
    expect(out).toContain("24.5000°N 119.5000°E");
    expect(out).toContain("추정 위치");
    expect(out).toContain("translate3d(var(--ret-x, 50vw), var(--ret-y, 50vh), 0)");
    expect(out).toContain("data-reticle-zoom-caption");
    expect(out).toContain("위성 z 15.0");
  });

  it("포커스 카드에 「조준 보기」 단추가 있다 — 좌표 조준이 가능할 때만", () => {
    const shown = html({ canLockOnFocus: true, onLockOnFocus: () => undefined });
    expect(shown).toContain("data-recon-lockon-trigger");
    expect(shown).toContain("조준 보기");
    const hidden = html({ canLockOnFocus: false });
    expect(hidden).not.toContain("data-recon-lockon-trigger");
  });
});

describe("OntologyLinkOverlay — 컨테이너(기본 상태)", () => {
  it("쇼릴은 기본 OFF, 지도 레이어 id를 번들에 노출", () => {
    const out = renderToStaticMarkup(
      createElement(OntologyLinkOverlay, {
        globeRef: { current: null } as RefObject<MapGlobeMethods | null>,
        active: true,
        en: false,
        ultraLite: false,
        isPhoneUi: false,
        isCompactUi: false,
        deskOpenId: null,
        selectedNodeId: null,
      }),
    );
    expect(out).toContain("data-ontology-controls");
    expect(out).toContain('data-showreel-state="off"');
    expect(out).toContain("data-showreel-toggle");
    expect(out).toMatch(/data-showreel-toggle[^>]*aria-pressed="false"/);
    expect(ONTOLOGY_LINK_SOURCE_ID).toBe("ontology-links-src");
    expect(ONTOLOGY_NODE_SOURCE_ID).toBe("ontology-nodes-src");
  });

  it("모바일 UI에서는 아무것도 그리지 않는다", () => {
    const out = renderToStaticMarkup(
      createElement(OntologyLinkOverlay, {
        globeRef: { current: null } as RefObject<MapGlobeMethods | null>,
        active: true,
        en: false,
        ultraLite: false,
        isPhoneUi: true,
        isCompactUi: true,
        deskOpenId: null,
        selectedNodeId: null,
      }),
    );
    expect(out).toBe("");
  });
});
