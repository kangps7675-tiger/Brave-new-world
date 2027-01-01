import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FlashNoteReportModal } from "@/components/globe/FlashNoteReportModal";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";

/**
 * 속보 카드 클릭 → 「노트 보고서」 창 (연례 보고서 노트와 같은 양피지 시트).
 *  - 받아 둔 판정·규칙 쟁점표·연관 근거만 규칙으로 정리한다 — 새 번역·AI 호출 없음.
 *  - 「하단에서 원문 보기」는 콜백만 부르고, 원문은 하단 서랍 「원문」 탭에서 연다.
 *  - 「교차검증 사건 파일 전체 보기」로 기존 사건 파일(ParchmentDossier)로 전환한다.
 */

const AT = Date.parse("2026-12-26T06:00:00Z");

const item: StackItem = {
  id: "flash-note-1",
  source: "rss",
  at: AT,
  title: "이란, 호르무즈 해협 유조선 통항 봉쇄",
  titleEn: "Iran closes Strait of Hormuz to tankers",
  place: "호르무즈",
  lat: 26.5,
  lng: 56.2,
  sea: "hormuz",
  detail: "이란 해군이 유조선 통항을 막았다고 발표했다.",
  detailEn: "Iran's navy said it blocked tanker traffic.",
  sourceLabel: "Reuters",
  url: "https://example.com/hormuz",
  feedTopic: "defense",
};

function renderModal(props: Partial<Parameters<typeof FlashNoteReportModal>[0]> = {}): string {
  const verdict = props.verdict ?? flashVerdictFor(item, []);
  return renderToStaticMarkup(
    createElement(FlashNoteReportModal, {
      item,
      lang: "ko" as const,
      verdict,
      polledDocs: [],
      onClose: () => undefined,
      ...props,
    }),
  );
}

describe("FlashNoteReportModal — 속보 노트 보고서", () => {
  it("양피지 노트 시트로 열리고, 다섯 칸이 선다", () => {
    const html = renderModal();
    expect(html).toContain('data-flash-note-report="flash-note-1"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("속보 노트");
    for (const id of ["what", "confirmed", "unconfirmed", "evidence", "limits"]) {
      expect(html).toContain(`data-flash-note-section="${id}"`);
    }
    for (const title of ["무슨 일", "확인된 것", "아직 확인되지 않은 것", "관련 근거", "한계"]) {
      expect(html).toContain(title);
    }
    // 양피지 팔레트
    expect(html).toContain("#F5EFE4");
    expect(html).toContain("#F1E8D5");
    // 제목·원문 제목·출처·판정 칩
    expect(html).toContain("이란, 호르무즈 해협 유조선 통항 봉쇄");
    expect(html).toContain("Iran closes Strait of Hormuz to tankers");
    expect(html).toContain("data-flash-note-source");
    expect(html).toContain("data-flash-note-verdict=");
    // 「30초 핵심만」 토글
    expect(html).toContain("data-flash-note-core-toggle");
    expect(html).toContain("30초 핵심만");
  });

  it("없는 칸은 없는 그대로 적는다 — 지어내지 않는다", () => {
    const html = renderModal();
    expect(html).toContain("확인된 것 없음 — 미확인");
    expect(html).toContain("관련 근거 없음 — 미확인");
    expect(html).toContain("받아 둔 자료와 이미 받아 둔 번역문만 규칙으로 정리했습니다");
    // 투자 권유 표현 0건
    const text = html.replace(/<[^>]*>/g, " ");
    expect(text).not.toMatch(/매수|매도|추천주|유망주|수혜주|목표주가/);
  });

  it("상·하단 액션 — 「하단에서 원문 보기」·「교차검증 사건 파일 전체 보기」 버튼이 있다", () => {
    const html = renderModal();
    expect(html).toContain("data-flash-note-open-original");
    expect(html).toContain("하단에서 원문 보기 ▾");
    expect(html).toContain("data-flash-note-open-dossier");
    expect(html).toContain("교차검증 사건 파일 전체 보기 →");
    // 원문 기사 새 탭 링크
    expect(html).toContain("https://example.com/hormuz");
    expect(html).toContain("원문 기사 열기 ↗");
  });

  it("영어 화면에서는 영어 라벨로 선다", () => {
    const html = renderModal({ lang: "en" as const });
    expect(html).toContain("FLASH NOTE");
    expect(html).toContain("What happened");
    expect(html).toContain("View original in bottom drawer ▾");
    expect(html).toContain("Full cross-check case file →");
  });

  it("판정이 확인이면 판정 칩이 confirmed로 표시된다", () => {
    const verdict = flashVerdictFor(item, []);
    const confirmed = {
      ...verdict,
      info: {
        ...verdict.info,
        verdict: "confirmed" as const,
        independentCount: 2,
        sources: ["Reuters", "AP"],
      },
    };
    const html = renderModal({ verdict: confirmed });
    expect(html).toContain('data-flash-note-verdict="confirmed"');
    expect(html).toContain("확인");
    expect(html).toContain("2곳");
  });

  it("ai·번역 자동 호출이 없다 — 이 파일과 빌더에 요청 코드가 없다", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("./FlashNoteReportModal.tsx", import.meta.url), "utf8");
    expect(src).not.toMatch(/fetch\s*\(/);
    expect(src).not.toMatch(/translate-text/);
    expect(src).not.toMatch(/claude/i);
    // 원문 보기·사건 파일 전환은 부모 콜백으로만
    expect(src).toContain("onOpenOriginal?.(item)");
    expect(src).toContain("onOpenDossier?.()");
    // 본문 인용 자료는 자동 조회 없이 꽂는다 — 「본문 인용 보기」를 누를 때만 단건 조회
    expect(src).toContain("<CitedReferencesList");
    expect(src).toContain("autoLoad={false}");
    expect(src).not.toMatch(/autoLoad\s*=\s*\{?true/);
  });

  it("기사 URL 이 있으면 관련 근거 아래에 「본문 인용 자료」가 idle 상태로 붙는다", () => {
    const html = renderModal();
    // 여는 것만으로는 조회하지 않는다 — 초기 idle · 버튼만 선다
    expect(html).toContain('data-cited-ref-status="idle"');
    expect(html).toContain("본문 인용 자료");
    expect(html).toContain("본문 인용 보기");
    expect(html).not.toContain("[1차 원문]");
    // 관련 근거(evidence) 섹션 안에 놓인다
    const evStart = html.indexOf('data-flash-note-section="evidence"');
    const evEnd = html.indexOf('data-flash-note-section="limits"');
    const cited = html.indexOf("data-cited-ref-status");
    expect(evStart).toBeGreaterThan(-1);
    expect(cited).toBeGreaterThan(evStart);
    expect(cited).toBeLessThan(evEnd);
    expect(html).toContain('href="https://example.com/hormuz"');
  });

  it("기사 URL 이 없거나 http(s) 주소가 아니면 「본문 인용 자료」를 붙이지 않는다", () => {
    for (const url of [undefined, "", "javascript:alert(1)"]) {
      const html = renderModal({ item: { ...item, url, liveua: undefined } });
      expect(html).not.toContain("data-cited-ref-status");
      expect(html).not.toContain("본문 인용 보기");
    }
  });
});

describe("속보 카드 → 노트 보고서 → 하단 원문 · 사건 파일 전환 배선", () => {
  it("LiveFlashDesk 는 item 렌더에서 노트 보고서를 먼저 띄운다", async () => {
    const { readFileSync } = await import("node:fs");
    const desk = readFileSync(new URL("./LiveFlashDesk.tsx", import.meta.url), "utf8");
    expect(desk).toContain("<FlashNoteReportModal");
    expect(desk).toContain('reportMode === "note"');
    expect(desk).toContain('onOpenDossier={() => setReportMode("dossier")}');
    expect(desk).toContain("onOpenOriginal={(it) => onOpenOriginal?.(it)}");
    expect(desk).toContain("onBackToInbox");
  });

  it("GlobeDashboard 는 「하단에서 원문 보기」로 하단 서랍 「원문」 탭을 연다", async () => {
    const { readFileSync } = await import("node:fs");
    const dash = (readFileSync(new URL("../GlobeDashboard.tsx", import.meta.url), "utf8") + readFileSync(new URL("../globe/DashboardMapOverlays.tsx", import.meta.url), "utf8"));
    expect(dash).toContain("const deskOpenOriginalStable = useStableCallback((it: StackItem) => {");
    expect(dash).toContain("onOpenOriginal={deskOpenOriginalStable}");
    expect(dash).toContain('openNewsPanel("all", "original", undefined, originalTargetFromStackItem(it))');
    expect(dash).toContain("originalTargetFromStackItem");
  });

  it("하단 「원문」 탭은 번역 버튼을 눌렀을 때만 translateTextsBatch 를 부른다", async () => {
    const { readFileSync } = await import("node:fs");
    const sheet = readFileSync(new URL("../BottomIntelStack.tsx", import.meta.url), "utf8");
    const panel = sheet.slice(sheet.indexOf("function OriginalArticlePanel("));
    expect(panel).toContain("data-intel-original-translate");
    expect(panel).toContain("translateTextsBatch(texts, \"ko\")");
    // 버튼 클릭 핸들러 안에서만 부른다 — 렌더·effect에서 자동 호출하지 않는다
    expect(panel.match(/translateTextsBatch\(/g)?.length).toBe(1);
    expect(panel).toContain("onClick={() => void translate()}");
    expect(panel).toContain("data-intel-original-open");
    expect(panel).toContain("원문 발췌");
  });
});

// NewsMarketLink 타입이 이 파일에서 쓰일 수 있도록 형태만 남긴다(빌드 시 타입 검사용)
export type _NoteLinkAlias = NewsMarketLink;
