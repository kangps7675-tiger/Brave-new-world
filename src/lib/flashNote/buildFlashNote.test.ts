import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  buildFlashNote,
  coreNoteSections,
  flashNoteBody,
  FLASH_NOTE_KIND_LABEL,
  type FlashNote,
} from "@/lib/flashNote/buildFlashNote";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { buildRuleBasedClaimMatrix, type ClaimMatrix } from "@/lib/dossierClaims";
import type { EvidenceGroup } from "@/lib/dossier/evidence";
import type { StackItem } from "@/lib/incidentStack/build";

/**
 * 속보 노트 빌더 — 받아 둔 판정·쟁점표·근거만으로 노트를 만든다.
 * 새 번역·AI 호출 없음(소스 검사 포함), 없는 칸은 「없음·미확인」, 투자 권유 표현 0건.
 */

const AT = Date.parse("2026-12-26T06:00:00Z");

const item: StackItem = {
  id: "note-1",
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

function verdictBundle() {
  return flashVerdictFor(item, []);
}

function ruleClaim(): ClaimMatrix {
  const verdict = verdictBundle();
  return buildRuleBasedClaimMatrix({
    item,
    verdict: verdict.info,
    articles: verdict.articles,
    officialDocs: verdict.docs,
    dossierSignals: null,
    en: false,
  });
}

const evidenceWithPress: EvidenceGroup[] = [
  { tier: "primary", rows: [], total: 0 },
  {
    tier: "press",
    rows: [
      {
        id: "press:https://example.com/r",
        title: "Iran closes Hormuz to tankers",
        issuer: "Reuters",
        date: "2026-12-26 05:30 UTC",
        href: "https://example.com/r",
        kindLabel: "보도",
        note: null,
        summaryExcerpt: null,
        supports: "사건 교차 보도",
      },
    ],
    total: 1,
  },
  { tier: "research", rows: [], total: 0 },
];

const claimWithConfirmed: ClaimMatrix = {
  targetClaim: { claim: "이란, 호르무즈 해협 유조선 통항 봉쇄", context: "출처가 쓴 문장을 줄였다." },
  rows: [
    { n: "01", claim: "사건 교차 보도", sourceType: "보도", status: "confirmed", summary: "독립 매체 2곳이 같은 사건을 보도했다." },
    { n: "02", claim: "공식 발표·관보", sourceType: "정부 문서", status: "no_data", summary: "자료 없음 · 매칭된 공식 문서가 없다." },
  ],
  nextChecks: [{ label: "공식 발표", target: "국방부·IRGC", statusText: "아직 없음" }],
  conclusion: { confirmedCount: 1, likelyCount: 0, noDataCount: 1, summary: "확인 1칸." },
  actors: [],
};

function allText(note: FlashNote): string {
  return JSON.stringify(note);
}

describe("buildFlashNote — 노트 보고서", () => {
  it("다섯 칸(무슨 일·확인된 것·아직 확인되지 않은 것·관련 근거·한계)이 늘 선다", () => {
    const note = buildFlashNote({ item, verdict: verdictBundle(), claim: ruleClaim(), evidence: [], en: false });
    expect(note.id).toBe("note-1");
    expect(note.generatedBy).toBe("rule");
    expect(note.sections.map((s) => s.id)).toEqual(["what", "confirmed", "unconfirmed", "evidence", "limits"]);
    expect(note.sections.map((s) => s.title)).toEqual(["무슨 일", "확인된 것", "아직 확인되지 않은 것", "관련 근거", "한계"]);
    expect(note.verdictLabel.length).toBeGreaterThan(0);
    expect(note.verdictHint.length).toBeGreaterThan(0);
  });

  it("근거가 없으면 지어내지 않고 「확인된 것 없음 — 미확인」·「관련 근거 없음 — 미확인」으로 적는다", () => {
    const note = buildFlashNote({ item, verdict: verdictBundle(), claim: ruleClaim(), evidence: [], en: false });
    const confirmed = note.sections.find((s) => s.id === "confirmed")!;
    const evidence = note.sections.find((s) => s.id === "evidence")!;
    expect(confirmed.entries.map((e) => e.headline)).toContain("확인된 것 없음 — 미확인");
    expect(confirmed.entries[0]!.kind).toBe("limit");
    expect(evidence.entries.map((e) => e.headline)).toContain("관련 근거 없음 — 미확인");
    expect(note.evidenceCount).toBe(0);
  });

  it("확인된 행과 근거 행이 있으면 그 문장을 그대로 옮기고 출처 칩(매체·시각·원문)을 단다", () => {
    const note = buildFlashNote({
      item,
      verdict: verdictBundle(),
      claim: claimWithConfirmed,
      evidence: evidenceWithPress,
      en: false,
    });
    const confirmed = note.sections.find((s) => s.id === "confirmed")!;
    expect(confirmed.entries.some((e) => e.headline === "사건 교차 보도" && e.summary.includes("독립 매체 2곳"))).toBe(true);
    expect(confirmed.entries.some((e) => e.id === "confirmed-empty")).toBe(false);

    const unconfirmed = note.sections.find((s) => s.id === "unconfirmed")!;
    expect(unconfirmed.entries.some((e) => e.headline.includes("자료 없음") && e.headline.includes("공식 발표·관보"))).toBe(true);

    const evidence = note.sections.find((s) => s.id === "evidence")!;
    const row = evidence.entries.find((e) => e.id === "evidence-press:https://example.com/r")!;
    expect(row.headline).toBe("Iran closes Hormuz to tankers");
    expect(row.source).toEqual({ outlet: "Reuters", at: "2026-12-26 05:30 UTC", url: "https://example.com/r" });
    expect(note.evidenceCount).toBe(1);
    expect(note.evidenceGroups.find((g) => g.tier === "press")!.total).toBe(1);
    // 다음 확인 지점도 옮긴다
    expect(note.nextChecks.some((line) => line.includes("공식 발표"))).toBe(true);
  });

  it("무슨 일 — 이미 받아 둔 한국어 본문(detail)을 쓰고, 없으면 없다고 적는다", () => {
    expect(flashNoteBody(item, false)).toContain("이란 해군이 유조선 통항을 막았다고");
    const bare: StackItem = { ...item, detail: null, detailEn: undefined };
    const note = buildFlashNote({ item: bare, verdict: verdictBundle(), claim: ruleClaim(), evidence: [], en: false });
    const what = note.sections.find((s) => s.id === "what")!;
    expect(what.entries[0]!.summary).toContain("수집된 본문이 없어 제목·출처만으로");
    // 한계 칸에도 본문 미수집을 적는다
    expect(note.sections.find((s) => s.id === "limits")!.entries.some((e) => e.id === "limits-body")).toBe(true);
  });

  it("영어 노트는 칸 이름과 기본 문장이 영어다", () => {
    const note = buildFlashNote({ item, verdict: verdictBundle(), claim: ruleClaim(), evidence: [], en: true });
    expect(note.sections.map((s) => s.title)).toEqual([
      "What happened",
      "Confirmed",
      "Not yet confirmed",
      "Related evidence",
      "Limits",
    ]);
    expect(note.sections.find((s) => s.id === "confirmed")!.entries[0]!.headline).toContain("Nothing confirmed");
  });

  it("투자 권유 표현(매수·매도·추천주·목표주가)이 없다", () => {
    const note = buildFlashNote({
      item,
      verdict: verdictBundle(),
      claim: claimWithConfirmed,
      evidence: evidenceWithPress,
      en: false,
    });
    expect(allText(note)).not.toMatch(/매수|매도|추천주|유망주|수혜주|목표주가/);
  });

  it("「30초 핵심만」은 core 표시가 붙은 줄만 남긴다", () => {
    const note = buildFlashNote({ item, verdict: verdictBundle(), claim: ruleClaim(), evidence: [], en: false });
    const core = coreNoteSections(note);
    expect(core.length).toBeGreaterThan(0);
    for (const section of core) {
      for (const entry of section.entries) expect(entry.core).toBe(true);
    }
    const totalAll = note.sections.reduce((n, s) => n + s.entries.length, 0);
    const totalCore = core.reduce((n, s) => n + s.entries.length, 0);
    expect(totalCore).toBeLessThanOrEqual(totalAll);
    expect(FLASH_NOTE_KIND_LABEL.observation.ko).toBe("관측");
    expect(FLASH_NOTE_KIND_LABEL.claim.ko).toBe("주장");
    expect(FLASH_NOTE_KIND_LABEL.limit.ko).toBe("한계");
  });
});

describe("속보 노트 — 과금 안전(소스 검사)", () => {
  it("노트 빌더와 노트 보고서 창에는 외부 요청·번역 API·모델 호출이 없다", () => {
    const builder = readFileSync(new URL("./buildFlashNote.ts", import.meta.url), "utf8");
    const modal = readFileSync(new URL("../../components/globe/FlashNoteReportModal.tsx", import.meta.url), "utf8");
    for (const [name, src] of [
      ["buildFlashNote.ts", builder],
      ["FlashNoteReportModal.tsx", modal],
    ] as const) {
      expect(src, name).not.toMatch(/fetch\s*\(/);
      expect(src, name).not.toMatch(/translate-text/);
      expect(src, name).not.toMatch(/claude/i);
    }
    // 「하단에서 원문 보기」는 콜백만 부른다 — 창이 직접 원문을 가져오지 않는다
    expect(modal).toContain("onOpenOriginal?.(item)");
    expect(modal).toContain("onOpenDossier?.()");
    // 노트 계산은 순수 useMemo 안에서만 돈다
    expect(modal).toContain("buildFlashNote({ item, verdict, claim, evidence, en })");
  });

  it("노트 보고서는 카드 클릭 때 먼저 뜨고, 사건 파일은 버튼으로 전환한다", () => {
    const desk = readFileSync(new URL("../../components/globe/LiveFlashDesk.tsx", import.meta.url), "utf8");
    expect(desk).toContain("<FlashNoteReportModal");
    expect(desk).toContain('reportMode === "note"');
    expect(desk).toContain('reportMode === "dossier"');
    expect(desk).toContain("setReportMode(\"dossier\")");
    // 기본값은 노트 보고서
    expect(desk).toContain('useState<"note" | "dossier">("note")');
  });
});

// renderToStaticMarkup·createElement 를 이 파일에서도 쓰는지(미사용 lint 방지) 확인용 스모크
describe("노트 보고서 창 스모크", () => {
  it("FlashNoteReportModal 이 열린 보고서를 그린다", async () => {
    const { FlashNoteReportModal } = await import("@/components/globe/FlashNoteReportModal");
    const html = renderToStaticMarkup(
      createElement(FlashNoteReportModal, {
        item,
        lang: "ko" as const,
        verdict: verdictBundle(),
        polledDocs: [],
        onClose: () => undefined,
      }),
    );
    expect(html).toContain('data-flash-note-report="note-1"');
  });
});
