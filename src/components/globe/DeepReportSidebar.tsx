"use client";

/**
 * 웹 전용 심층 보고서 — 화면 오른쪽에서 양피지 편집 지면처럼 열리는 사이드바.
 *
 * 기본 지면은 「실시간 논문」이다. 지난 24시간 가장 크게 움직인 예측시장 질문 하나를 중심에 두고
 * 예측시장 가격(Polymarket·Kalshi) · 실물·거시 지표 · 1차 공식 원문 · 연구기관 글을 물려
 * 논문형 6단(초록 · 문제 제기와 시장 가격 반영 · 실물·거시 실증 근거 · 1차 공식 문서와 연구기관 대조 ·
 * 반론 및 대안 가설 · 결론·검증 기준 및 참고문헌)으로 받는다(`liveBrief` → `useWebBrief`).
 * 장기 사안(몇 달~몇 해 쌓인 사안)과 속보 한 건·공식 문서·연구 글은 「아카이브」 탭으로 옮겼고,
 * 같은 논문형 6단 차례로 읽는다(`IssueDossier`의 조각들, `issueBriefInput`, `briefInputFromSheet`).
 * 속보 카드에서 「심층 보고」로 들어오면(initialAnchor) 그 속보 글이 먼저 열린다.
 *
 * 자료
 *  - 본문: `/api/deep-report/brief`(서버 Claude + 캐시). 서버가 없거나 늦으면 같은 근거로
 *    화면 안에서 세운 폴백 글이 먼저 서고, 도착하면 그 글로 바뀐다.
 *  - 그래프: GDELT 30일 보도 비중(`/api/conflict-trends`)과 교차 확인 5축 상태. 자료가 없으면 그리지 않는다.
 *  - 사진: NASA GIBS 위성 장면과 사건과 맞물린 RSS 기사 사진. 막힌 호스트(CSIS·ISW·38North)는 싣지 않는다.
 *  - PDF: 관보·공식 문서 사본은 이 안에서 펼쳐 보고, 보고서 자체는 인쇄·PDF 저장으로 내보낸다.
 */

import { UkraineEventMaps } from "@/components/deepReport/UkraineEventMaps";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DocPdfFrame } from "@/components/globe/DocPdfFrame";
import { UserIndexSurface } from "@/components/index/UserIndexSurface";
import { IssueArchive, IssueHead, IssueSince, IssueStatus, lineupIssues, useIssueLineup, useIssueReport } from "@/components/globe/IssueDossier";
import { issueBriefInput } from "@/lib/issues/brief";
import { FIXED_ISSUES, issueById } from "@/lib/issues/registry";
import { useAnalysisItems } from "@/hooks/useAnalysisItems";
import { useDeepReportSources } from "@/hooks/useDeepReportSources";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import { useTrendPayload } from "@/hooks/useTrendPayload";
import { useWebBrief } from "@/hooks/useWebBrief";
import { useLiveBriefIntel } from "@/hooks/useLiveBriefIntel";
import { buildLivePapers } from "@/lib/deepReport/liveBrief";
import { briefInputFromSheet } from "@/lib/deepReport/briefInput";
import { flashVerdictFor, type FlashVerdictBundle } from "@/lib/news/flashVerdictFor";
import { useFlashPhysical } from "@/lib/news/flashPhysicalStore";
import { flashMatchText } from "@/lib/news/matchText";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import { bundleForDoc } from "@/lib/officialDocs/bundle";
import { polledDocsForFlash } from "@/lib/officialDocs/matchPolled";
import { localizedDoc } from "@/lib/officialDocs/translate";
import {
  DEEP_KIND_LABEL,
  buildCaseSheet,
  buildDocSheet,
  buildResearchSheet,
  type DeepAnchor,
  type DeepEvidence,
  type DeepReportSheet,
} from "@/lib/mobileApp/deepReport";
import { buildRuleBasedClaimMatrix, type ClaimMatrix } from "@/lib/dossierClaims";
import { GIBS_ATTRIBUTION, buildSatelliteSnapshots, satelliteLimits, type SatelliteSnapshots } from "@/lib/satelliteSnapshot";
import {
  WEB_BRIEF_ABSTRACT_LABEL,
  WEB_BRIEF_REFERENCES_LABEL,
  WEB_BRIEF_SECTIONS,
  type WebBriefSectionId,
  type WebBriefSource,
} from "@/lib/deepReport/webBrief";
import {
  photoCaption,
  pickTrendSeries,
  rssPhotosFor,
  signalBars,
  signalTone,
  trendChartPoints,
  trendNote,
  trendTargetFor,
  type RssPhoto,
  type SignalBar,
  type TrendTarget,
} from "@/lib/deepReport/webExtras";
import type { TrendSeries } from "@/lib/conflictTrends";
import { zc } from "@/lib/uiStack";
import { BRAND_NAME } from "@/lib/brand";

const PAPER = "#F7F1E4";
const PAPER_HEAD = "#F1E8D5";
const INK = "#141310";
const BODY = "#332F27";
const MUTED = "#5B4F3D";
const FAINT = "#6B6152";
const RULE = "#D8CDB8";
const ACCENT = "#8E2A20";

const TONE_COLOR: Record<string, string> = {
  confirmed: "#1F6B52",
  likely: "#8A5A08",
  nodata: "#665E50",
};

const TONE_LABEL: Record<string, { ko: string; en: string }> = {
  confirmed: { ko: "확인", en: "Confirmed" },
  likely: { ko: "유력", en: "Likely" },
  nodata: { ko: "자료 없음", en: "No data" },
};

export type DeepReportSidebarProps = {
  en: boolean;
  /** 속보 사건 목록 — 사건 탭과 같은 피드 */
  items: readonly StackItem[];
  newsPool: readonly NewsStreamItem[];
  initialAnchor?: DeepAnchor | null;
  /** 장기 사안 id로 바로 열기 — 자산 상세 카드의 「심층 보고서 열기」가 쓴다 */
  initialIssueId?: string | null;
  onClose: () => void;
};

/** 처음 열 장기 사안 — 지정한 사안이 레지스트리에 있으면 그것, 속보 앵커가 있으면 null, 아니면 첫 사안 */
export function resolveInitialIssueId(
  initialAnchor: DeepAnchor | null | undefined,
  initialIssueId: string | null | undefined,
): string | null {
  if (initialIssueId && issueById(initialIssueId)) return initialIssueId;
  if (initialAnchor) return null;
  return FIXED_ISSUES[0]?.id ?? null;
}

type Entry = { anchor: DeepAnchor; title: string; note: string };

const SECTION_LABEL = (id: WebBriefSectionId, en: boolean) =>
  WEB_BRIEF_SECTIONS.find((s) => s.id === id)?.[en ? "en" : "ko"] ?? id;

/** 인쇄할 때 이 사이드바만 종이에 남긴다. 화면 요소는 visibility로 숨긴다 */
const PRINT_CSS = `
@media print {
  html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
  body * { visibility: hidden !important; overflow: visible !important; }
  [data-deep-print], [data-deep-print] * { visibility: visible !important; }
  [data-deep-print] {
    position: absolute !important;
    inset: 0 auto auto 0 !important;
    width: 100% !important;
    max-width: none !important;
    height: auto !important;
    overflow: visible !important;
    background: #fff !important;
    border: 0 !important;
    box-shadow: none !important;
  }
  [data-deep-print] .cv-print-hide { display: none !important; }
  [data-deep-print] .cv-print-body { overflow: visible !important; height: auto !important; padding: 0 !important; }
  [data-deep-print] a { color: inherit !important; text-decoration: none !important; }
  [data-deep-print] h1, [data-deep-print] h2, [data-deep-print] h3 { break-after: avoid; }
  [data-deep-print] p, [data-deep-print] li, [data-deep-print] figure { break-inside: avoid; }
}
`;

/* ── 본문 ───────────────────────────────────────────────────── */

export function DeepReportSidebar({ en, items, newsPool, initialAnchor = null, initialIssueId = null, onClose }: DeepReportSidebarProps) {
  const docs = usePolledOfficialDocs();
  const analysis = useAnalysisItems();
  const research = useDeepReportSources();
  const scroller = useRef<HTMLDivElement | null>(null);

  const physical = useFlashPhysical(items);
  const cases = useMemo(() => {
    return items
      .filter((item) => Number.isFinite(item.at) && item.title.trim())
      .slice()
      .sort((a, b) => b.at - a.at)
      .slice(0, 8)
      .map((item) => ({ item, verdict: flashVerdictFor(item, newsPool, undefined, physical) }));
  }, [items, newsPool, physical]);

  const docRows = useMemo(
    () =>
      docs
        .filter((doc) => doc.title.trim())
        .slice()
        .sort((a, b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? ""))
        .slice(0, 6),
    [docs],
  );
  const researchRows = useMemo(() => research.items.slice(0, 6), [research.items]);

  const entries = useMemo<Entry[]>(() => {
    const out: Entry[] = [];
    for (const row of cases) {
      out.push({
        anchor: { kind: "case", id: row.item.id },
        title: row.item.title,
        note: DEEP_KIND_LABEL.case[en ? "en" : "ko"],
      });
    }
    for (const doc of docRows) {
      out.push({
        anchor: { kind: "doc", id: doc.id },
        title: localizedDoc(doc, en).title,
        note: DEEP_KIND_LABEL.doc[en ? "en" : "ko"],
      });
    }
    for (const row of researchRows) {
      out.push({
        anchor: { kind: "research", id: row.url },
        title: row.title,
        note: DEEP_KIND_LABEL.research[en ? "en" : "ko"],
      });
    }
    return out;
  }, [cases, docRows, researchRows, en]);

  /** 접어 둔 장 — 기본은 펼침. 인쇄에서는 접힌 장도 그대로 나온다(print:block) */
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const [anchor, setAnchor] = useState<DeepAnchor | null>(() => initialAnchor ?? null);

  /** 지면 탭 — 기본은 실시간 논문, 고정 장기 사안·속보·문서·연구 글은 아카이브에 있다 */
  const [tab, setTab] = useState<"live" | "archive">(() =>
    initialAnchor || initialIssueId ? "archive" : "live",
  );
  /** 장기 사안을 읽는 중이면 그 id. 속보·문서·연구 글을 고르면 null */
  const [issueId, setIssueId] = useState<string | null>(() => resolveInitialIssueId(initialAnchor, initialIssueId));
  const lineup = useIssueLineup();
  const issueOptions = useMemo(() => lineupIssues(lineup), [lineup]);
  const issue = useMemo(() => (issueId ? issueById(issueId) : null), [issueId]);
  const issueLoaded = useIssueReport(issue?.id ?? null);
  /** 지금 고른 사안의 자료가 도착했으면 그 보고서. 사안을 바꾼 직후 이전 사안 자료는 쓰지 않는다 */
  const issueReport = issue && issueLoaded.state === "ok" && issueLoaded.issueId === issue.id ? issueLoaded : null;

  /** 실시간 논문 — 열 때만 사이트 읽기 API에서 급변·지표·공식 원문을 받는다 */
  const liveIntel = useLiveBriefIntel(tab === "live");
  const livePapers = useMemo(() => {
    if (!liveIntel.raw) return null;
    return buildLivePapers({
      raw: liveIntel.raw,
      research: research.items,
      lang: en ? "en" : "ko",
      now: liveIntel.now,
      publicBase: typeof window !== "undefined" ? window.location.origin : "",
    });
  }, [liveIntel.raw, liveIntel.now, research.items, en]);
  /** 실시간 논문에서 고른 급변 질문 id. 비어 있으면 가장 크게 움직인 질문(첫 번째) */
  const [livePick, setLivePick] = useState<string>("");
  const liveIndex = useMemo(() => {
    if (!livePapers) return 0;
    const at = livePapers.options.findIndex((row) => row.id === livePick);
    return at >= 0 ? at : 0;
  }, [livePapers, livePick]);
  const liveInput = tab === "live" ? (livePapers?.papers[liveIndex] ?? null) : null;
  const liveOption = livePapers?.options[liveIndex] ?? null;

  const showTab = useCallback(
    (next: "live" | "archive") => {
      setTab(next);
      if (next === "archive" && !issueId && !anchor) {
        setIssueId(issueOptions[0]?.id ?? FIXED_ISSUES[0]?.id ?? null);
      }
    },
    [issueId, anchor, issueOptions],
  );

  useEffect(() => {
    if (initialAnchor) {
      setAnchor(initialAnchor);
      setIssueId(null);
      setTab("archive");
    }
  }, [initialAnchor]);

  useEffect(() => {
    if (initialIssueId && issueById(initialIssueId)) {
      setIssueId(initialIssueId);
      setAnchor(null);
      setTab("archive");
    }
  }, [initialIssueId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  /** 지금 펼친 보고서 — 자료가 도착하기 전이면 null */
  const built = useMemo<{
    sheet: DeepReportSheet;
    verdict: FlashVerdictBundle | null;
    matrix: ClaimMatrix | null;
  } | null>(() => {
    // 실시간 탭·장기 사안 지면에서는 한 건짜리 보고서를 세우지 않는다(본문 요청도 나가지 않는다)
    if (tab !== "archive" || issueId || !anchor) return null;
    if (anchor.kind === "case") {
      const row = cases.find((c) => c.item.id === anchor.id) ?? cases[0];
      if (!row) return null;
      const matches = polledDocsForFlash(row.verdict.text, row.item.at, docs);
      const sheet = buildCaseSheet({ item: row.item, verdict: row.verdict, docs: matches, research: research.items, en });
      const matrix = buildRuleBasedClaimMatrix({
        item: row.item,
        verdict: row.verdict.info,
        articles: row.verdict.articles,
        officialDocs: row.verdict.docs,
        en,
      });
      return { sheet, verdict: row.verdict, matrix };
    }
    if (anchor.kind === "doc") {
      const doc = docs.find((d) => d.id === anchor.id) ?? docRows[0];
      if (!doc) return null;
      const bundle = bundleForDoc(doc, { news: newsPool, analysis, polled: docs });
      return { sheet: buildDocSheet({ doc, bundle, research: research.items, en }), verdict: null, matrix: null };
    }
    const item = research.items.find((r) => r.url === anchor.id) ?? researchRows[0];
    if (!item) return null;
    return { sheet: buildResearchSheet({ item, siblings: [], docs, en }), verdict: null, matrix: null };
  }, [tab, issueId, anchor, cases, docs, analysis, newsPool, research.items, researchRows, docRows, en]);

  const input = useMemo(() => {
    if (tab === "live") return liveInput;
    // 장기 사안도 사건 심층과 같은 논문형 6단 글로 받는다. 쌓인 자료 가운데 최근 것만 넘긴다
    if (issueId) return issue && issueReport ? issueBriefInput(issue, issueReport.report, en) : null;
    if (!built) return null;
    return briefInputFromSheet({
      sheet: built.sheet,
      anchorKind: anchor?.kind ?? "case",
      en,
      verdict: built.verdict,
      matrix: built.matrix,
    });
  }, [tab, liveInput, issueId, issue, issueReport, built, anchor, en]);

  const brief = useWebBrief(input);
  const body = brief.body;
  const shownSources = brief.sources;
  const loading = brief.loading;
  const remoteSource = brief.remoteSource;

  /** 위성·RSS 사진 — 사건 좌표와 판정 기사에서만 만든다 */
  const satellite = useMemo(() => {
    if (!built?.verdict) return null;
    const item = cases.find((c) => c.item.id === anchor?.id)?.item;
    if (!item || !Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return null;
    const snap = buildSatelliteSnapshots({ lat: item.lat, lng: item.lng, occurredAt: item.at });
    return snap.ok ? snap : null;
  }, [built, cases, anchor]);

  const photos: RssPhoto[] = useMemo(() => {
    if (!built?.verdict) return [];
    // 판정 기사 목록은 교차 확인 때문에 넓게 잡힌다 — 사진은 사안과 핵심어가 맞는 기사만
    const item = cases.find((c) => c.item.id === anchor?.id)?.item;
    const subject = item ? flashMatchText(item) : `${built.sheet.title} ${built.sheet.lead}`;
    return rssPhotosFor(built.verdict.articles.map((row) => row.url), newsPool, 3, { text: subject });
  }, [built, newsPool, cases, anchor]);

  const trendTarget: TrendTarget | null = useMemo(() => {
    if (!built?.verdict) return null;
    const item = cases.find((c) => c.item.id === anchor?.id)?.item;
    if (!item) return null;
    return trendTargetFor(item.lat, item.lng);
  }, [built, cases, anchor]);
  const trendPayload = useTrendPayload(trendTarget, Boolean(trendTarget));
  const trendSeries: TrendSeries | null = trendTarget ? pickTrendSeries(trendPayload, trendTarget) : null;

  const bars: SignalBar[] = useMemo(() => (built?.matrix ? signalBars(built.matrix.rows) : []), [built]);

  const pdfByUrl = useMemo(() => {
    const map = new Map<string, DeepEvidence>();
    for (const ev of built?.sheet.official ?? []) {
      if (ev.url) map.set(ev.url, ev);
    }
    return map;
  }, [built]);

  const jumpTo = useCallback((n: number) => {
    const el = document.getElementById(`deep-src-${n}`);
    if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, []);

  const scrollToSection = useCallback((id: string) => {
    setCollapsed((cur) => (cur[id] ? { ...cur, [id]: false } : cur));
    const el = document.getElementById(`deep-sec-${id}`);
    if (el) el.scrollIntoView({ block: "start", behavior: "smooth" });
  }, []);

  const title =
    tab === "live"
      ? (liveInput?.title ?? (en ? "Live paper" : "실시간 논문"))
      : (built?.sheet.title ?? (issue ? (en ? issue.en : issue.ko) : en ? "Deep report" : "심층 보고서"));
  /** 화면의 본문을 AI가 썼는가(서버 모델 글이거나 그 캐시). 규칙 글이면 false */
  const aiWritten = brief.aiWritten;
  /** 검증된 본문·인용문이 부족해 요약·보고서를 만들지 않았는가 */
  const insufficient = brief.insufficientEvidence;
  const minSources = brief.minSources;
  const verdictTone = built?.sheet.verdict?.tone ?? null;
  /** 실시간 논문 머리의 예측시장 한 줄 */
  const livePrimary = tab === "live" ? (liveInput?.marketRows?.[0] ?? null) : null;
  const reportDateLabel =
    tab === "live" ? (liveInput?.dateLabel ?? new Date().toISOString().slice(0, 10)) : new Date().toISOString().slice(0, 10);

  return (
    <aside
      role="dialog"
      aria-modal="true"
      aria-label={en ? "Deep report" : "심층 보고"}
      data-deep-report-sidebar
      data-deep-print
      className={`fixed inset-y-0 right-0 flex w-full max-w-[560px] flex-col border-l shadow-2xl ${zc("alert")}`}
      style={{ borderColor: RULE, background: PAPER, color: BODY }}
    >
      <style>{PRINT_CSS}</style>

      {/* 머리 — 사안 선택과 닫기. 인쇄에서는 빠진다 */}
      <div
        className="cv-print-hide flex flex-wrap items-center gap-2 border-b px-4 py-2"
        style={{ borderColor: RULE, background: PAPER_HEAD }}
      >
        <p className="font-mono text-micro uppercase tracking-[0.18em]" style={{ color: MUTED }}>
          {BRAND_NAME[en ? "en" : "ko"]}
        </p>
        <span aria-hidden className="text-micro" style={{ color: RULE }}>
          |
        </span>
        <div
          role="group"
          aria-label={en ? "Deep report views" : "심층 보고 지면"}
          className="flex items-center border"
          style={{ borderColor: RULE }}
        >
          <button
            type="button"
            aria-pressed={tab === "live"}
            onClick={() => showTab("live")}
            className="px-2 py-0.5 text-micro font-semibold"
            style={tab === "live" ? { background: INK, color: PAPER } : { color: MUTED }}
          >
            {en ? "Live paper" : "실시간 논문"}
          </button>
          <button
            type="button"
            aria-pressed={tab === "archive"}
            onClick={() => showTab("archive")}
            className="px-2 py-0.5 text-micro font-semibold"
            style={tab === "archive" ? { background: INK, color: PAPER } : { color: MUTED }}
          >
            {en ? "Archive" : "아카이브"}
          </button>
        </div>
        {tab === "live" ? (
          livePapers && livePapers.options.length > 0 ? (
            <>
              <label className="sr-only" htmlFor="deep-report-live-pick">
                {en ? "Choose the question" : "질문 고르기"}
              </label>
              <select
                id="deep-report-live-pick"
                value={liveOption?.id ?? ""}
                onChange={(event) => setLivePick(event.target.value)}
                className="min-w-0 flex-1 border bg-transparent px-1.5 py-0.5 text-micro font-semibold"
                style={{ borderColor: RULE, color: INK, background: PAPER }}
              >
                {livePapers.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.title.length > 70 ? `${option.title.slice(0, 70)}…` : option.title}
                  </option>
                ))}
              </select>
            </>
          ) : null
        ) : (
          <>
            <label className="sr-only" htmlFor="deep-report-pick">
              {en ? "Choose a matter" : "사안 고르기"}
            </label>
            <select
              id="deep-report-pick"
              value={issueId ? `issue:${issueId}` : anchor ? `${anchor.kind}:${anchor.id}` : ""}
              onChange={(event) => {
                const [kind, ...rest] = event.target.value.split(":");
                const id = rest.join(":");
                if (kind === "issue") {
                  setIssueId(id);
                  return;
                }
                if (kind === "case" || kind === "doc" || kind === "research") {
                  setIssueId(null);
                  setAnchor({ kind, id });
                }
              }}
              className="min-w-0 flex-1 border bg-transparent px-1.5 py-0.5 text-micro font-semibold"
              style={{ borderColor: RULE, color: INK, background: PAPER }}
            >
              <optgroup label={en ? "Long-running issues" : "장기 사안"}>
                {issueOptions.map((issue) => (
                  <option key={issue.id} value={`issue:${issue.id}`}>
                    {en ? issue.en : issue.ko}
                  </option>
                ))}
              </optgroup>
              {(["case", "doc", "research"] as const).map((kind) => {
                const rows = entries.filter((entry) => entry.anchor.kind === kind);
                if (rows.length === 0) return null;
                return (
                  <optgroup key={kind} label={DEEP_KIND_LABEL[kind][en ? "en" : "ko"]}>
                    {rows.map((entry) => (
                      <option key={`${entry.anchor.kind}:${entry.anchor.id}`} value={`${entry.anchor.kind}:${entry.anchor.id}`}>
                        {entry.title.length > 70 ? `${entry.title.slice(0, 70)}…` : entry.title}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </>
        )}
        <button
          type="button"
          onClick={() => window.print()}
          className="border px-2 py-0.5 text-micro font-semibold"
          style={{ borderColor: RULE, color: INK }}
        >
          {en ? "Print / PDF" : "PDF 저장 · 인쇄"}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={en ? "Close deep report" : "심층 보고 닫기"}
          className="border px-2 py-0.5 text-caption font-semibold"
          style={{ borderColor: RULE, color: MUTED }}
        >
          ×
        </button>
      </div>

      <div ref={scroller} className="cv-print-body min-h-0 flex-1 overflow-y-auto px-5 pb-20 pt-4">
        {/* 보고서 본문도 형광펜 판 — 사건 파일과 같은 색인함에 쌓인다 */}
        <UserIndexSurface
          doc={{
            docId: `deep-report:${
              tab === "live"
                ? `live:${liveOption?.id ?? "latest"}`
                : issueId
                  ? `issue:${issueId}`
                  : anchor
                    ? `${anchor.kind}:${anchor.id}`
                    : "latest"
            }`,
            docKind: "report",
            docTitle: title,
            sourceLabel: en ? "Deep report" : "심층 보고",
            sourceUrl: null,
            coord: null,
          }}
          className="min-w-0"
          ariaLabel={en ? "Deep report body" : "심층 보고 본문"}
        >
        {tab === "live" && liveIntel.state === "loading" && !liveInput ? (
          <p className="py-10 text-center text-meta" style={{ color: MUTED }}>
            {en ? "Loading the live market, physical and macro snapshot…" : "실시간 시장·실물·거시 스냅샷을 불러오는 중입니다."}
          </p>
        ) : tab === "live" && !liveInput ? (
          <div className="py-10 text-center">
            <p className="text-meta leading-relaxed" style={{ color: MUTED }}>
              {en
                ? "No live move or indicator came through right now. The long-running issues and earlier reports are in the archive."
                : "지금은 실시간 급변·지표 자료를 받지 못했습니다. 장기 사안과 지난 보고서는 아카이브에 있습니다."}
            </p>
            <button
              type="button"
              onClick={() => showTab("archive")}
              className="mt-2 border px-2 py-0.5 text-micro font-semibold"
              style={{ borderColor: RULE, color: INK }}
            >
              {en ? "Open the archive" : "아카이브 열기"}
            </button>
          </div>
        ) : tab === "archive" && issueId && !issueReport ? (
          <>
            {issue ? (
              <header>
                <IssueHead en={en} issue={issue} lineup={lineup} loaded={issueLoaded} />
              </header>
            ) : null}
            <IssueStatus en={en} loaded={issueLoaded} />
          </>
        ) : tab === "archive" && !issueId && !built ? (
          <p className="py-10 text-center text-meta" style={{ color: MUTED }}>
            {en ? "No report can be opened from this selection." : "이 선택으로 열 수 있는 보고서가 없습니다."}
          </p>
        ) : (
          <>
            {/* 제목 · 판정 · 기준일 */}
            <header>
              {tab === "archive" && issue && issueReport ? (
                <IssueHead en={en} issue={issue} lineup={lineup} loaded={issueReport} />
              ) : tab === "archive" && built ? (
                <>
                  <p className="font-mono text-micro uppercase tracking-[0.16em]" style={{ color: FAINT }}>
                    {built.sheet.kicker}
                  </p>
                  <h1 className="mt-1.5 font-parchment text-[1.45rem] font-bold leading-[1.25]" style={{ color: INK }}>
                    {title}
                  </h1>
                  <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-meta" style={{ color: MUTED }}>
                    {built.sheet.meta.filter(Boolean).map((line) => (
                      <span key={line}>{line}</span>
                    ))}
                  </p>
                  {verdictTone ? (
                    <p className="mt-2 flex flex-wrap items-baseline gap-2 text-meta font-semibold" style={{ color: TONE_COLOR[verdictTone] }}>
                      <span aria-hidden>■</span>
                      <span>{TONE_LABEL[verdictTone]?.[en ? "en" : "ko"] ?? built.sheet.verdict?.label}</span>
                      <span className="font-normal" style={{ color: MUTED }}>
                        {built.sheet.verdict?.hint}
                      </span>
                    </p>
                  ) : null}
                </>
              ) : tab === "live" && liveInput ? (
                <>
                  <p className="font-mono text-micro uppercase tracking-[0.16em]" style={{ color: FAINT }}>
                    {en ? "Live thesis paper · market, physical, macro and official record" : "실시간 논문형 심층 보고서 · 시장·실물·거시·공식 원문"}
                  </p>
                  <h1 className="mt-1.5 font-parchment text-[1.45rem] font-bold leading-[1.25]" style={{ color: INK }}>
                    {liveInput.title}
                  </h1>
                  <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-meta" style={{ color: MUTED }}>
                    <span>{liveInput.dateLabel}</span>
                    {liveInput.place ? <span>{liveInput.place}</span> : null}
                  </p>
                  {livePrimary ? (
                    <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-meta font-semibold" style={{ color: INK }}>
                      <span>{livePrimary.venue}</span>
                      {livePrimary.probabilityPct !== null ? <span>{livePrimary.probabilityPct.toFixed(1)}%</span> : null}
                      {livePrimary.changePp24h !== null ? (
                        <span style={{ color: livePrimary.changePp24h >= 0 ? TONE_COLOR.confirmed : ACCENT }}>
                          {livePrimary.changePp24h > 0 ? "+" : ""}
                          {livePrimary.changePp24h.toFixed(1)}%p · 24h
                        </span>
                      ) : null}
                      {livePrimary.kalshiProbabilityPct !== null ? (
                        <span className="font-normal" style={{ color: MUTED }}>
                          Kalshi {livePrimary.kalshiProbabilityPct.toFixed(1)}%
                          {livePrimary.kalshiSpreadPp !== null
                            ? ` (${en ? "spread" : "괴리"} ${livePrimary.kalshiSpreadPp > 0 ? "+" : ""}${livePrimary.kalshiSpreadPp.toFixed(1)}%p)`
                            : ""}
                        </span>
                      ) : null}
                      {livePrimary.volumeUsd !== null ? (
                        <span className="font-normal" style={{ color: MUTED }}>
                          {livePrimary.volumeUsd >= 1_000_000
                            ? `$${(livePrimary.volumeUsd / 1_000_000).toFixed(1)}M`
                            : `$${Math.round(livePrimary.volumeUsd / 1000)}K`}{" "}
                          {en ? "24h volume" : "24h 거래대금"}
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                </>
              ) : null}
              {body ? (
                <p className="mt-2.5 border-l-2 pl-3 font-parchment text-[1.02rem] leading-[1.75]" style={{ borderColor: "#C8B995", color: INK }}>
                  {body.thesis}
                </p>
              ) : null}
            </header>

            {tab === "archive" && issue && issueReport ? (
              <IssueSince en={en} issue={issue} report={issueReport.report} seenBefore={issueReport.seenBefore} />
            ) : null}

            {/* 안내 상자 — 무엇을 자동으로 썼고 무엇을 확인했는지 */}
            <div className="mt-4 border-y px-3 py-2.5 text-meta leading-[1.65]" style={{ borderColor: RULE, background: PAPER_HEAD, color: MUTED }}>
              {insufficient ? (
                en ? (
                  <>
                    Not enough sources with verified text or quotations to generate a summary, so none was written.
                    Title-only material is not used as evidence. {shownSources.length} verified sources of {minSources}{" "}
                    required.
                  </>
                ) : (
                  <>
                    검증된 본문·인용문이 있는 자료가 부족해 요약을 생성하지 않았습니다. 제목만 있는 자료는 근거로
                    쓰지 않습니다. 확인된 근거 {shownSources.length}건, 최소 {minSources}건 필요.
                  </>
                )
              ) : en ? (
                <>
                  {aiWritten
                    ? "This report was written by AI from the material we hold, not a newsletter."
                    : "This report was assembled by rules from the material we hold, not a newsletter."}{" "}
                  Quotations are inserted only
                  where an original sentence was verified; the rest is our summary. Base date{" "}
                  {reportDateLabel}. {shownSources.length} sources, {shownSources.filter((s) => s.quote).length} with a
                  verified quote.
                </>
              ) : (
                <>
                  {aiWritten ? "AI가 받아 둔 자료를 읽고 쓴 보고서입니다." : "받아 둔 자료를 규칙에 따라 이어 붙인 보고서입니다."} 메일로
                  보내는 글과 같지 않습니다. 인용문은 원문 문장을 확인한 자리에만 넣었고,
                  나머지는 요약입니다. 기준일 {reportDateLabel}. 근거 {shownSources.length}건 가운데 인용을 확인한
                  근거 {shownSources.filter((s) => s.quote).length}건.
                </>
              )}
            </div>

            {insufficient ? (
              <section className="mt-4 border px-3 py-2.5" style={{ borderColor: RULE, background: PAPER_HEAD }} data-deep-insufficient>
                <p className="text-caption font-semibold" style={{ color: INK }}>
                  {en ? "No report was generated" : "보고서를 생성하지 않았습니다"}
                </p>
                <p className="mt-1 text-meta leading-[1.65]" style={{ color: MUTED }}>
                  {en
                    ? "We hold too few sources whose text or quotation can be verified. Only the verified originals are listed in the references."
                    : "본문이나 인용문을 확인할 수 있는 자료가 모자랍니다. 참고문헌에는 확인된 원문만 실었습니다."}
                </p>
              </section>
            ) : null}

            {/* 목차 — 길어도 지치지 않게 */}
            {!insufficient ? (
            <nav aria-label={en ? "Contents" : "목차"} className="cv-print-hide mt-3 border-b pb-2" style={{ borderColor: RULE }}>
              <p className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: FAINT }}>
                {en ? "Contents" : "목차"}
              </p>
              <ol className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-micro">
                <li>
                  <button type="button" onClick={() => scrollToSection("summary")} className="underline decoration-1 underline-offset-2" style={{ color: MUTED }}>
                    {WEB_BRIEF_ABSTRACT_LABEL[en ? "en" : "ko"]}
                  </button>
                </li>
                {WEB_BRIEF_SECTIONS.map((section, i) => (
                  <li key={section.id}>
                    <button
                      type="button"
                      onClick={() => scrollToSection(section.id)}
                      className="underline decoration-1 underline-offset-2"
                      style={{ color: MUTED }}
                    >
                      {`${i + 1}. ${section[en ? "en" : "ko"]}`}
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" onClick={() => scrollToSection("limits")} className="underline decoration-1 underline-offset-2" style={{ color: MUTED }}>
                    {en ? "Limits" : "한계"}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => scrollToSection("sources")} className="underline decoration-1 underline-offset-2" style={{ color: MUTED }}>
                    {WEB_BRIEF_REFERENCES_LABEL[en ? "en" : "ko"]}
                  </button>
                </li>
              </ol>
              {loading && !brief.hasRemote ? (
                <p className="mt-1 text-micro" style={{ color: FAINT }}>
                  {en ? "Building the fuller read from the same material…" : "같은 자료로 더 긴 글을 받아 오는 중입니다. 지금 글은 먼저 세운 요약입니다."}
                </p>
              ) : remoteSource === "fallback" ? (
                <p className="mt-1 text-micro" style={{ color: FAINT }}>
                  {en ? "Model text is unavailable now, so this is the rule-built version." : "지금은 모델 글을 받지 못해 규칙으로 세운 글입니다."}
                </p>
              ) : null}
            </nav>
            ) : null}

            {!insufficient ? (
            <>
            {/* 초록 (Abstract) */}
            <section id="deep-sec-summary" className="mt-5 scroll-mt-4">
              <SectionHead label={WEB_BRIEF_ABSTRACT_LABEL[en ? "en" : "ko"]} />
              {body ? (
                body.summary.split(/\n{2,}/).map((para, i) => (
                  <CitedParagraph key={`s-${i}`} text={para} onJump={jumpTo} />
                ))
              ) : (
                <EmptyLine en={en} />
              )}
            </section>

            {built?.sheet.regionId === "ukraine" ? (
              <UkraineEventMaps en={en} tone={{ ink: INK, muted: MUTED, faint: FAINT, rule: RULE }} />
            ) : null}

            {body
              ? body.sections.map((section, index) => (
                  <section key={section.id} id={`deep-sec-${section.id}`} className="mt-6 scroll-mt-4">
                    <SectionHead
                      n={index + 1}
                      label={SECTION_LABEL(section.id, en)}
                      collapsed={Boolean(collapsed[section.id])}
                      onToggle={() => setCollapsed((cur) => ({ ...cur, [section.id]: !cur[section.id] }))}
                      en={en}
                    />
                    <div className={collapsed[section.id] ? "hidden print:block" : ""}>
                      {section.paragraphs.map((para, i) => (
                        <CitedParagraph key={`${section.id}-${i}`} text={para} onJump={jumpTo} />
                      ))}

                      {section.id === "empirical" && !issueId ? (
                        <PhotoBlock en={en} satellite={satellite} photos={photos} />
                      ) : null}

                      {section.id === "market" && !issueId ? (
                        <TrendBlock en={en} target={trendTarget} series={trendSeries} />
                      ) : null}

                      {section.id === "official" && !issueId ? <SignalBlock en={en} bars={bars} /> : null}

                      {section.id === "conclusion" && body.watch.length > 0 ? (
                        <div className="mt-3 border px-3 py-2" style={{ borderColor: RULE, background: PAPER_HEAD }}>
                          <p className="text-micro font-semibold" style={{ color: INK }}>
                            {en ? "Signals to check next" : "앞으로 확인할 신호"}
                          </p>
                          <ol className="mt-1.5 list-decimal space-y-1.5 pl-4 text-body leading-[1.7]" style={{ color: BODY }}>
                            {body.watch.map((row, i) => (
                              <li key={`w-${i}`}>{row}</li>
                            ))}
                          </ol>
                        </div>
                      ) : null}
                    </div>
                  </section>
                ))
              : null}

            {/* 한계 */}
            <section id="deep-sec-limits" className="mt-6 scroll-mt-4">
              <SectionHead n={6} label={en ? "Limits of this report" : "이 보고서의 한계"} />
              {body ? (
                <ul className="mt-1 space-y-1.5">
                  {body.limits.map((row, i) => (
                    <li key={`l-${i}`} className="flex gap-2 text-body leading-[1.7]" style={{ color: BODY }}>
                      <span aria-hidden style={{ color: ACCENT }}>
                        ·
                      </span>
                      <span>{row}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyLine en={en} />
              )}
            </section>

            </>
            ) : null}

            {/* 출처 */}
            <section id="deep-sec-sources" className="mt-6 scroll-mt-4 border-t pt-3" style={{ borderColor: RULE }}>
              <SectionHead label={WEB_BRIEF_REFERENCES_LABEL[en ? "en" : "ko"]} />
              {shownSources.length === 0 ? (
                <p className="mt-1.5 text-meta" style={{ color: MUTED }}>
                  {en ? "No source was tied to this matter." : "이 사안에 붙은 근거가 없습니다."}
                </p>
              ) : (
                <ol className="mt-1 space-y-2">
                  {shownSources.map((source) => (
                    <SourceRow key={source.n} source={source} en={en} pdfDoc={pdfByUrl.get(source.url ?? "") ?? null} />
                  ))}
                </ol>
              )}
            </section>

            {tab === "archive" && issueReport ? <IssueArchive en={en} report={issueReport.report} /> : null}

            <p className="mt-5 border-t pt-2.5 text-meta leading-[1.6]" style={{ borderColor: RULE, color: FAINT }}>
              {en
                ? `${BRAND_NAME.en} · links and excerpts published by their outlets, plus verified quotations.`
                : `${BRAND_NAME.ko} · 발행처가 공개한 링크·발췌와 확인된 인용문만 실었습니다.`}
            </p>
          </>
        )}
        </UserIndexSurface>
      </div>
    </aside>
  );
}

/* ── 조각 ───────────────────────────────────────────────────── */

function SectionHead({
  n,
  label,
  collapsed,
  onToggle,
  en,
}: {
  n?: number;
  label: string;
  collapsed?: boolean;
  onToggle?: () => void;
  en?: boolean;
}) {
  return (
    <div className="flex items-baseline gap-2 border-b pb-1" style={{ borderColor: RULE }}>
      <h2 className="flex flex-1 items-baseline gap-2 font-parchment text-[1.02rem] font-bold" style={{ color: INK }}>
        {n ? (
          <span className="font-mono text-micro" style={{ color: ACCENT }}>
            {n}
          </span>
        ) : null}
        <span>{label}</span>
      </h2>
      {onToggle ? (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          className="cv-print-hide shrink-0 text-micro underline decoration-1 underline-offset-2"
          style={{ color: MUTED }}
        >
          {collapsed ? (en ? "Open" : "펼치기") : en ? "Fold" : "접기"}
        </button>
      ) : null}
    </div>
  );
}

function CitedParagraph({ text, onJump }: { text: string; onJump: (n: number) => void }) {
  const parts = text.split(/(\[\d{1,2}\])/g);
  return (
    <p className="mt-2.5 font-parchment text-[0.97rem] leading-[1.75]" style={{ color: BODY }}>
      {parts.map((part, i) => {
        const match = /^\[(\d{1,2})\]$/.exec(part);
        if (!match) return <span key={i}>{part}</span>;
        const n = Number(match[1]);
        return (
          <sup key={i} className="ml-0.5">
            <button
              type="button"
              onClick={() => onJump(n)}
              aria-label={`source ${n}`}
              className="font-mono text-micro font-semibold underline decoration-1 underline-offset-1"
              style={{ color: ACCENT }}
            >
              [{n}]
            </button>
          </sup>
        );
      })}
    </p>
  );
}

function EmptyLine({ en }: { en: boolean }) {
  return (
    <p className="mt-2 border border-dashed px-2 py-1 text-micro" style={{ borderColor: RULE, color: MUTED }}>
      {en ? "No material for this part yet." : "이 장에 실을 자료가 아직 없습니다."}
    </p>
  );
}

/* ── 사진 ───────────────────────────────────────────────────── */

function PhotoBlock({
  en,
  satellite,
  photos,
}: {
  en: boolean;
  satellite: Extract<SatelliteSnapshots, { ok: true }> | null;
  photos: readonly RssPhoto[];
}) {
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const frames =
    satellite && satellite.ok
      ? [
          { key: "before", label: en ? "Before" : "전", date: satellite.beforeDate, url: satellite.beforeUrl },
          { key: "after", label: en ? "After" : "후", date: satellite.afterDate, url: satellite.afterUrl },
        ]
      : [];

  if (frames.length === 0 && photos.length === 0) return null;

  return (
    <div className="mt-4 border-t pt-3" style={{ borderColor: RULE }} data-deep-photos>
      {frames.length > 0 && satellite?.ok ? (
        <>
          <p className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
            {en ? "Satellite · before / after" : "위성 관측 · 전 / 후"}
          </p>
          {satellite.dailyTrueColorAvailable ? (
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {frames.map((frame) => (
                <figure key={frame.key}>
                  <div style={{ background: "#E4DACA" }}>
                    {failed[frame.key] ? (
                      <div className="flex aspect-square items-center justify-center px-2">
                        <span className="text-center text-micro" style={{ color: MUTED }}>
                          {en ? "No image for this day." : "이 날짜 영상이 없습니다."}
                        </span>
                      </div>
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={frame.url}
                        alt={en ? `${frame.label} satellite image ${frame.date}` : `${frame.label} 위성 영상 ${frame.date}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => setFailed((cur) => ({ ...cur, [frame.key]: true }))}
                        className="aspect-square w-full object-cover"
                      />
                    )}
                  </div>
                  <figcaption className="mt-0.5 font-mono text-micro" style={{ color: FAINT }}>
                    {frame.label} · {frame.date}
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-micro" style={{ color: MUTED }}>
              {en ? "Daily true-colour imagery starts in 2000." : "일별 트루컬러 영상은 2000년부터 있습니다."}
            </p>
          )}
          <p className="mt-1 text-micro leading-relaxed" style={{ color: FAINT }}>
            {GIBS_ATTRIBUTION} · {satelliteLimits(en ? "en" : "ko")}
          </p>
        </>
      ) : null}

      {photos.length > 0 ? (
        <div className="mt-3">
          <p className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
            {en ? "From the reports" : "보도 사진"}
          </p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {photos.map((photo) => (
              <figure key={photo.url}>
                <a href={photo.articleUrl} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.url}
                    alt={photo.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="aspect-[4/3] w-full object-cover"
                    style={{ background: "#E4DACA" }}
                  />
                </a>
                <figcaption className="mt-0.5 text-micro leading-snug" style={{ color: FAINT }}>
                  <a href={photo.articleUrl} target="_blank" rel="noopener noreferrer" className="underline decoration-1 underline-offset-1" style={{ color: MUTED }}>
                    {photoCaption(photo) || (en ? "Outlook" : "매체")}
                  </a>
                  <span className="block">{photo.note[en ? "en" : "ko"]}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ── 30일 추세 그래프 ──────────────────────────────────────── */

function TrendBlock({ en, target, series }: { en: boolean; target: TrendTarget | null; series: TrendSeries | null }) {
  if (!target) return null;
  return (
    <div className="mt-4 border-t pt-3" style={{ borderColor: RULE }} data-deep-trend>
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
          {en ? "GDELT coverage · 30 days" : "GDELT 보도 추세 · 30일"}
        </p>
        <span className="font-mono text-micro" style={{ color: FAINT }}>
          {target.label[en ? "en" : "ko"]}
        </span>
      </div>
      {series ? (
        <>
          <TrendChart series={series} />
          <p className="mt-1 text-micro leading-relaxed" style={{ color: FAINT }}>
            {trendNote(series, en)}
          </p>
        </>
      ) : (
        <p className="mt-1.5 border border-dashed px-2 py-1 text-micro" style={{ color: MUTED }}>
          {en ? "No trend data for this front." : "이 전선의 추세 자료 없음."}
        </p>
      )}
    </div>
  );
}

function TrendChart({ series }: { series: TrendSeries }) {
  const points = trendChartPoints(series);
  const values = points.filter((p): p is { day: string; value: number } => p != null);
  if (values.length < 3) return null;
  const max = Math.max(...values.map((p) => p.value));
  const min = Math.min(...values.map((p) => p.value));
  const span = Math.max(0.0001, max - min);
  const W = 320;
  const H = 92;
  const padX = 4;
  const padY = 8;
  const x = (i: number) => padX + (i / Math.max(1, points.length - 1)) * (W - padX * 2);
  const y = (v: number) => H - padY - ((v - min) / span) * (H - padY * 2);

  const segments: string[] = [];
  let current: string[] = [];
  points.forEach((point, i) => {
    if (!point) {
      if (current.length > 1) segments.push(current.join(" "));
      current = [];
      return;
    }
    current.push(`${x(i).toFixed(1)},${y(point.value).toFixed(1)}`);
  });
  if (current.length > 1) segments.push(current.join(" "));

  const first = values[0]!;
  const last = values[values.length - 1]!;

  return (
    <figure className="mt-1.5">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`30 day coverage share, from ${first.day} to ${last.day}`} className="h-auto w-full">
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="#C9BCA3" strokeWidth="1" />
        {segments.map((line, i) => (
          <polyline key={i} points={line} fill="none" stroke="#8E2A20" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {points.map((point, i) =>
          point ? <circle key={point.day} cx={x(i)} cy={y(point.value)} r="1.7" fill="#8E2A20" /> : null,
        )}
      </svg>
      <figcaption className="mt-0.5 flex items-baseline justify-between font-mono text-micro tabular-nums" style={{ color: FAINT }}>
        <span>{first.day}</span>
        <span>
          {min.toFixed(2)}–{max.toFixed(2)}%
        </span>
        <span>{last.day}</span>
      </figcaption>
    </figure>
  );
}

/* ── 교차 확인 막대 ───────────────────────────────────────── */

function SignalBlock({ en, bars }: { en: boolean; bars: readonly SignalBar[] }) {
  if (bars.length === 0) return null;
  return (
    <div className="mt-4 border-t pt-3" style={{ borderColor: RULE }} data-deep-signals>
      <p className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
        {en ? "Cross-check · five axes" : "교차 확인 · 다섯 축"}
      </p>
      <ul className="mt-1.5 space-y-1.5">
        {bars.map((bar) => {
          const tone = signalTone(bar.status);
          const fill = tone === "confirmed" ? 100 : tone === "likely" ? 55 : 8;
          return (
            <li key={bar.label} title={bar.note}>
              <div className="flex items-baseline justify-between gap-2 text-micro">
                <span style={{ color: BODY }}>{bar.label}</span>
                <span className="shrink-0 font-semibold" style={{ color: TONE_COLOR[tone] }}>
                  {TONE_LABEL[tone][en ? "en" : "ko"]}
                </span>
              </div>
              <div className="mt-0.5 h-[3px] w-full" style={{ background: "#E2D7C2" }}>
                <div className="h-full" style={{ width: `${fill}%`, background: TONE_COLOR[tone], opacity: tone === "nodata" ? 0.35 : 0.9 }} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ── 출처 한 줄 ───────────────────────────────────────────── */

function SourceRow({ source, en, pdfDoc }: { source: WebBriefSource; en: boolean; pdfDoc: DeepEvidence | null }) {
  const [openPdf, setOpenPdf] = useState(false);
  const pdf = pdfDoc?.pdfDoc?.fileAvailable ? pdfDoc.pdfDoc : null;
  return (
    <li id={`deep-src-${source.n}`} className="scroll-mt-4 text-meta leading-[1.65]" style={{ color: BODY }}>
      <span className="font-mono font-semibold" style={{ color: ACCENT }}>
        [{source.n}]
      </span>{" "}
      <span className="font-semibold" style={{ color: INK }}>
        {source.org}
      </span>
      , “{source.title}”, <span style={{ color: MUTED }}>{source.date || (en ? "date unknown" : "날짜 미상")}</span>,{" "}
      {source.url ? (
        <a
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all underline decoration-1 underline-offset-2"
          style={{ color: INK }}
        >
          {en ? "open original ↗" : "근거 URL ↗"}
        </a>
      ) : (
        <span style={{ color: FAINT }}>{en ? "no original link" : "원문 없음"}</span>
      )}
      {source.quote ? (
        <span className="mt-1 block border-l-2 pl-2.5 font-parchment text-caption leading-[1.65]" style={{ borderColor: "#C8B995", color: MUTED }}>
          “{source.quote}”
        </span>
      ) : source.summary ? (
        <span className="mt-1 block border-l-2 pl-2.5 font-parchment text-caption leading-[1.65]" style={{ borderColor: "#C8B995", color: MUTED }}>
          {en ? "Original summary: " : "원문 요약: "}
          {source.summary}
        </span>
      ) : null}
      {pdf ? (
        <span className="mt-1 block">
          <button
            type="button"
            onClick={() => setOpenPdf((cur) => !cur)}
            className="cv-print-hide border px-2 py-0.5 font-semibold"
            style={{ borderColor: RULE, color: INK }}
          >
            {openPdf ? (en ? "Close the PDF" : "PDF 접기") : en ? "Open the PDF here" : "PDF 이 자리에서 보기"}
          </button>
          {openPdf ? (
            <span className="mt-1 block">
              <DocPdfFrame doc={pdf} title={source.title} en={en} heightClass="h-[46vh]" />
            </span>
          ) : null}
        </span>
      ) : null}
    </li>
  );
}

export default DeepReportSidebar;
