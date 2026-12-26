import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ShockwaveLinksCard } from "@/components/globe/ShockwaveLinksCard";
import { FlashNoteReportModal } from "@/components/globe/FlashNoteReportModal";
import { BreakingFlashBanner } from "@/components/globe/FlashAlertOverlay";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import type { FlashAlert } from "@/lib/flashAlert";
import type { StackItem } from "@/lib/incidentStack/build";

function render(props: Parameters<typeof ShockwaveLinksCard>[0]): string {
  return renderToStaticMarkup(createElement(ShockwaveLinksCard, props));
}

describe("ShockwaveLinksCard — 충격파 연결선 카드", () => {
  it("호르무즈 사건 — 해협·관측됨·공개 자산 카테고리·고지를 그린다", () => {
    const html = render({ lat: 26.5, lng: 56.2, keywords: ["hormuz", "energy"], lang: "ko" });
    expect(html).toContain("data-shockwave-links");
    expect(html).toContain('data-shockwave-link="choke-hormuz"');
    expect(html).toContain('data-shockwave-link-status="observed"');
    expect(html).toContain("관측됨");
    expect(html).toContain("호르무즈 해협");
    expect(html).toContain("26.50°N 56.20°E");
    expect(html).toContain('data-shockwave-category="crude"');
    expect(html).toContain("원유");
    expect(html).toContain("브렌트·WTI 원유 선물");
    expect(html).toContain("data-shockwave-caveat");
    expect(html).toContain("구조적 연결 경로");
    expect(html).toContain("투자 권유");
    // 투자 권유·종목 추천 표현이 없다(고지의 부정문은 예외)
    const text = html.replace(/<[^>]*>/g, " ");
    expect(text).not.toMatch(/매수|매도|목표주가|추천주|유망주|수혜주|수치 목표/);
  });

  it("해역 반경 밖이면 「직접 영향 미확인」 배지로 선다", () => {
    const html = render({ lat: 30.04, lng: 31.24, keywords: ["energy"], lang: "ko" });
    expect(html).toContain('data-shockwave-link="choke-suez"');
    expect(html).toContain('data-shockwave-link-status="unconfirmed"');
    expect(html).toContain("직접 영향 미확인");
    expect(html).not.toContain('data-shockwave-link-status="observed"');
  });

  it("연결할 거점이 없으면 빈 문구를, 좌표가 없으면 아무것도 그리지 않는다", () => {
    const empty = render({ lat: 0, lng: -140, keywords: [], lang: "ko" });
    expect(empty).toContain("data-shockwave-empty");
    expect(empty).toContain("연결 미확인");
    expect(empty).toContain('data-shockwave-link-count="0"');

    expect(render({ lat: Number.NaN, lng: 56.2, keywords: ["hormuz"] })).toBe("");
    expect(render({ lat: null, lng: null })).toBe("");
  });

  it("영어 화면은 한글 없이 영어만 그린다", () => {
    const html = render({ lat: 26.5, lng: 56.2, keywords: ["hormuz", "energy"], lang: "en" });
    expect(html).toContain("Shockwave links");
    expect(html).toContain("Observed");
    expect(html).toContain("Strait of Hormuz");
    expect(html).toContain("Crude oil");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("소스에 네트워크 호출이 없다", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("./ShockwaveLinksCard.tsx", import.meta.url), "utf8");
    expect(src).not.toMatch(/fetch\s*\(/);
    expect(src).not.toMatch(/https?:\/\//);
    expect(src).toContain("buildShockwaveLinks");
  });
});

describe("배선 — 속보 노트 보고서와 수렴 경보 배너에 붙는다", () => {
  const AT = Date.parse("2026-12-26T06:00:00Z");
  const item: StackItem = {
    id: "flash-note-shock-1",
    source: "rss",
    at: AT,
    title: "이란, 호르무즈 해협 유조선 통항 봉쇄",
    titleEn: "Iran closes Strait of Hormuz to tankers",
    place: "호르무즈",
    lat: 26.5,
    lng: 56.2,
    sea: "hormuz",
    detail: "이란 해군이 유조선 통항을 막았다고 발표했다.",
    sourceLabel: "Reuters",
    url: "https://example.com/hormuz",
    feedTopic: "defense",
  };

  it("FlashNoteReportModal — 노트 보고서 안에 브리프 PNG 버튼과 충격파 연결선이 선다", () => {
    const html = renderToStaticMarkup(
      createElement(FlashNoteReportModal, {
        item,
        lang: "ko" as const,
        verdict: flashVerdictFor(item, []),
        polledDocs: [],
        onClose: () => undefined,
      }),
    );
    expect(html).toContain("data-brief-card-download");
    expect(html).toContain("16:9 브리프 PNG ↓");
    expect(html).toContain("data-shockwave-links");
    expect(html).toContain('data-shockwave-link="choke-hormuz"');
    expect(html).toContain('data-shockwave-link-status="observed"');
    // 기존 노트 보고서 섹션은 그대로다
    expect(html).toContain('data-flash-note-section="what"');
    expect(html).toContain("data-flash-note-open-dossier");
  });

  it("FlashNoteReportModal — 좌표가 없는 속보에는 충격파 연결선을 그리지 않는다", () => {
    const noCoords = { ...item, lat: Number.NaN, lng: Number.NaN };
    const html = renderToStaticMarkup(
      createElement(FlashNoteReportModal, {
        item: noCoords,
        lang: "ko" as const,
        verdict: flashVerdictFor(noCoords, []),
        polledDocs: [],
        onClose: () => undefined,
      }),
    );
    expect(html).not.toContain("data-shockwave-links");
    // 브리프 카드 버튼은 좌표 없이도 선다 — 좌표 칸은 미확인으로 적힌다
    expect(html).toContain("data-brief-card-download");
  });

  it("수렴 경보 배너(BreakingFlashBanner)에 브리프 PNG 버튼이 선다", () => {
    const alert: FlashAlert = {
      id: "breaking:1000:critical",
      kind: "breaking",
      title: "[대만해협 · 수렴 경보] 4개 독립 축 동시 이상 (항공·해상 · GPS · 탄착군 · 공식발표)",
      text: "최근 48시간, 대만해협 권역에서 4개 독립 축의 관측 신호가 같은 시점에 잡혔습니다.",
      source: "CrossCheckGlobe 수렴 레이더",
      category: "convergence",
      market: null,
      macro: null,
      marketSurge: null,
      lat: 24.32,
      lng: 120.85,
      at: 1_000,
      theaterConvergence: {
        flashpointId: "fp-taiwan-strait",
        flashpointNameKo: "대만해협",
        flashpointNameEn: "Taiwan Strait",
        tier: "critical",
        axisCount: 4,
        axisLabelsKo: ["항공·해상", "GPS", "탄착군", "공식발표"],
        axisLabelsEn: ["Air·sea", "GPS", "Strike", "Official"],
        titleKo: "[대만해협 · 수렴 경보] 4개 독립 축 동시 이상 (항공·해상 · GPS · 탄착군 · 공식발표)",
        titleEn: "[Taiwan Strait · Convergence alert] 4 independent axes active (Air·sea · GPS · Strike · Official)",
        factKo: "항공·해상 — 군용기 3대 · GPS — 교란 1건",
        factEn: "Air·sea — 3 military aircraft · GPS — 1 jamming report",
      },
    };
    const ko = renderToStaticMarkup(
      createElement(BreakingFlashBanner, {
        lang: "ko",
        alert,
        chips: [],
        sparkline: null,
        onOpen: () => undefined,
        onDismiss: () => undefined,
      }),
    );
    expect(ko).toContain("data-flash-convergence-brief");
    expect(ko).toContain("data-brief-card-download");
    expect(ko).toContain("16:9 브리프 PNG ↓");
    expect(ko).toContain("워터마크 포함");
    // 기존 수렴 배너 요소는 그대로
    expect(ko).toContain("data-flash-convergence");
    expect(ko).toContain("지구본에서 보기 →");

    const en = renderToStaticMarkup(
      createElement(BreakingFlashBanner, {
        lang: "en",
        alert,
        chips: [],
        sparkline: null,
        onOpen: () => undefined,
        onDismiss: () => undefined,
      }),
    );
    expect(en).toContain("16:9 brief PNG ↓");
    expect(en).not.toMatch(/[가-힣]/);
  });
});
