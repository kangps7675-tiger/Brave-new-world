"use client";

import { UkraineEventMaps } from "@/components/deepReport/UkraineEventMaps";
import { useEffect, useMemo, useRef, useState } from "react";
import { DocPdfFrame } from "@/components/globe/DocPdfFrame";
import { MobileIssueDossier } from "@/components/mobile/MobileIssueDossier";
import { MobileSubScreen } from "@/components/mobile/MobileSubScreen";
import { useAnalysisItems } from "@/hooks/useAnalysisItems";
import { useDeepReportProgress } from "@/hooks/useDeepReportProgress";
import { useDeepReportSources } from "@/hooks/useDeepReportSources";
import { useTrendPayload } from "@/hooks/useTrendPayload";
import { useWebBrief } from "@/hooks/useWebBrief";
import { lineupIssues, useIssueIndex } from "@/hooks/useIssues";
import { issueShortDate, issueSlotLabel } from "@/lib/issues/display";
import type { IssueDef } from "@/lib/issues/registry";
import type { LineupEntry } from "@/lib/issues/lineup";
import type { IssueSummaryRow } from "@/lib/issues/report";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";
import { openThinkTankReader } from "@/lib/thinkTankReaderStore";
import { mobileOfficialRecordsOrder } from "@/lib/mobileApp/signalStrip";
import { flashVerdictFor, type FlashVerdictBundle } from "@/lib/news/flashVerdictFor";
import { useFlashPhysical } from "@/lib/news/flashPhysicalStore";
import { mobileFeedRowFrom } from "@/lib/mobileFeed/feedModel";
import type { NewsStreamItem } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";
import { bundleForDoc } from "@/lib/officialDocs/bundle";
import { polledDocsForFlash } from "@/lib/officialDocs/matchPolled";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { localizedDoc } from "@/lib/officialDocs/translate";
import { BRAND_NAME } from "@/lib/brand";
import { briefInputFromSheet } from "@/lib/deepReport/briefInput";
import { flashMatchText } from "@/lib/news/matchText";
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
import {
  WEB_BRIEF_ABSTRACT_LABEL,
  WEB_BRIEF_REFERENCES_LABEL,
  WEB_BRIEF_SECTIONS,
  type WebBriefSource,
} from "@/lib/deepReport/webBrief";
import { buildRuleBasedClaimMatrix, type ClaimMatrix } from "@/lib/dossierClaims";
import { GIBS_ATTRIBUTION, buildSatelliteSnapshots, satelliteLimits, type SatelliteSnapshots } from "@/lib/satelliteSnapshot";
import type { TrendSeries } from "@/lib/conflictTrends";
import {
  DEEP_KIND_LABEL,
  DEEP_REPORT_GLOSSARY,
  docKindLabel,
  anchorKey,
  buildCaseSheet,
  buildDocSheet,
  buildResearchSheet,
  formatDay,
  researchSiblings,
  type DeepAnchor,
  type DeepEvidence,
  type DeepReportSheet,
} from "@/lib/mobileApp/deepReport";

const CARD = "#FBF6EA";
const PAPER_HEAD = "#F1EADA";
const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";
const ALERT = "#8E2A20";

const STATUS_INK: Record<string, string> = {
  confirmed: "#1F6B52",
  likely: "#94620B",
  nodata: "#665E50",
};

/** 심층 보고서 목록에 세우는 1차 공식 원문 A4 수 */
const DEEP_A4_LIMIT = 8;

export type MobileDeepReportViewProps = {
  en: boolean;
  /** 사건 목록 — 사건 탭과 같은 피드 */
  items: readonly StackItem[];
  newsPool: readonly NewsStreamItem[];
  /** 목록으로 나가기(사건 탭으로) */
  onBack: () => void;
  /** 바로 펼칠 보고서 — 다른 화면에서 한 사안을 짚어 열 때 쓴다 */
  initialAnchor?: DeepAnchor | null;
  /** 바로 펼칠 장기 사안 id(`lib/issues/registry`) */
  initialIssueId?: string | null;
};

type Entry = { anchor: DeepAnchor; title: string; note: string; at: number };

/**
 * 모바일 심층 보고서 — 속보를 넘어 한 사안을 근거 위에서 읽는 화면.
 *
 * 목록 맨 위는 장기 사안(웹 심층 보고서의 기본 지면과 같은 자료, `MobileIssueDossier`)이다.
 * 고정 4개와 이번 달 1자리를 `/api/issues`의 목록 순서대로 놓고, 누르면 그 사안에 쌓인 자료를 읽는다.
 * 그 아래는 속보·문서·연구 글 한 건짜리 보고서다.
 *
 * 한 건짜리 보고서는 웹 심층 보고서(PR #617)와 같은 차례의 줄글이다.
 *   상단 안내(기준일·근거 건수·인용 건수) → 한 문단 요약 → 1. 무슨 일이 있었나(사진) →
 *   2. 독립 분석은 무엇이라고 하나(추세 그래프) → 3. 큰 그림에서 기관들이 갈리는 곳(교차 확인 막대) →
 *   4. 어디까지가 합의이고 어디부터가 쟁점인가 → 5. 이 보고서를 쓴 쪽의 분석(지켜볼 점) →
 *   6. 이 보고서의 한계 → 출처(본문 [n] 각주와 연결)
 * 본문은 웹과 같은 요청(`briefInputFromSheet` → `/api/deep-report/brief`)을 보내 받는다.
 * 서버가 늦거나 키가 없으면 `fallbackWebBrief`가 같은 근거로 먼저 글을 세운다.
 *
 * 근거를 따라 읽게 돕는 세 가지가 화면 곳곳에 붙는다.
 *  1. 읽음 체크 — 출처를 펴 보거나 「읽음」을 누르면 기기(localStorage)에 표시가 남고,
 *     위에 오늘 확인한 근거 수와 보고서별 진도가 보인다.
 *  2. 읽는 법 — 문서의 무게(한쪽 발표·합의 문서·개인 발언)와 갈래(관보·보도자료·연구보고서)에 따라
 *     "무엇을 조심하고 무엇과 비교할지"를 그 자료의 성격만으로 안내한다.
 *  3. 이어서 읽기 — 보고서 끝에서 다음 사안·문서로 바로 넘어간다.
 *
 * 값은 전부 살아 있는 서버 자료(`/api/official-docs`, `/api/deep-report-sources`, 받아 둔 기사)에서만 온다.
 * 없는 칸은 지우지 않고 "아직 못 찾음"·"없음"으로 적는다.
 */
export function MobileDeepReportView({ en, items, newsPool, onBack, initialAnchor = null, initialIssueId = null }: MobileDeepReportViewProps) {
  const docs = usePolledOfficialDocs();
  const officialRecords = useOfficialRecords(true);
  const analysis = useAnalysisItems();
  const research = useDeepReportSources();
  const progress = useDeepReportProgress();

  /** 1차 공식 원문 A4 — DoD·OFAC·연방관보·BIS·국방부 조달·UN 안보리·IAEA를 한 줄씩 */
  const officialA4 = useMemo(
    () => mobileOfficialRecordsOrder(officialRecords).slice(0, DEEP_A4_LIMIT),
    [officialRecords],
  );
  const [a4OpenIndex, setA4OpenIndex] = useState<number | null>(null);

  const issueIndex = useIssueIndex();
  const issueRows = useMemo(() => lineupIssues(issueIndex.lineup), [issueIndex.lineup]);

  const [anchor, setAnchor] = useState<DeepAnchor | null>(initialAnchor);
  /** 장기 사안을 읽는 중이면 그 id. 속보·문서·연구 글 보고서와 함께 열리지 않는다 */
  const [issueId, setIssueId] = useState<string | null>(initialAnchor ? null : initialIssueId);
  const scroller = useRef<HTMLDivElement | null>(null);

  /** 다른 사안으로 넘어가면 맨 위부터 읽게 한다 */
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [issueId, anchor]);

  const openIssue = (id: string) => {
    setAnchor(null);
    setIssueId(id);
  };
  const nextIssue = useMemo<IssueDef | null>(() => {
    if (!issueId || issueRows.length < 2) return null;
    const idx = issueRows.findIndex((row) => row.id === issueId);
    return issueRows[(idx + 1) % issueRows.length] ?? null;
  }, [issueId, issueRows]);
  /** 화면 안에서 펼친 PDF — 열쇠별로 기억한다 */
  const [pdfOpen, setPdfOpen] = useState<Record<string, boolean>>({});

  const physical = useFlashPhysical(items);
  /** 사건 목록 — 최신순 6건. 카드와 같은 규칙으로 확인 상태를 센다 */
  const cases = useMemo(() => {
    const recent = items
      .filter((item) => Number.isFinite(item.at) && item.title.trim())
      .slice()
      .sort((a, b) => b.at - a.at)
      .slice(0, 6);
    return recent.map((item) => {
      const verdict = flashVerdictFor(item, newsPool, undefined, physical);
      const row = mobileFeedRowFrom(item, verdict.info.verdict, verdict.info.independentCount, verdict.docCount, en);
      return { item, verdict, row };
    });
  }, [items, newsPool, en, physical]);

  const docRows = useMemo(() => {
    return docs
      .filter((doc) => doc.title.trim())
      .slice()
      .sort((a, b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? ""))
      .slice(0, 6);
  }, [docs]);

  const researchRows = useMemo(() => research.items.slice(0, 6), [research.items]);

  /** 이어서 읽기 순서 — 사건 다음 문서, 문서 다음 연구기관 글, 끝나면 처음으로 돌아온다 */
  const order = useMemo<Entry[]>(() => {
    const out: Entry[] = [];
    for (const row of cases) {
      out.push({
        anchor: { kind: "case", id: row.item.id },
        title: row.item.title,
        note: DEEP_KIND_LABEL.case[en ? "en" : "ko"],
        at: row.item.at,
      });
    }
    for (const doc of docRows) {
      out.push({
        anchor: { kind: "doc", id: doc.id },
        title: localizedDoc(doc, en).title,
        note: DEEP_KIND_LABEL.doc[en ? "en" : "ko"],
        at: doc.publishedAt ? Date.parse(doc.publishedAt) : 0,
      });
    }
    for (const item of researchRows) {
      out.push({
        anchor: { kind: "research", id: item.url },
        title: item.title,
        note: DEEP_KIND_LABEL.research[en ? "en" : "ko"],
        at: item.at ? Date.parse(item.at) : 0,
      });
    }
    return out;
  }, [cases, docRows, researchRows, en]);

  /**
   * 지금 펼친 보고서 — 자료가 도착하기 전이면 null.
   * 사건이면 교차 판정 표(`matrix`)까지 함께 세운다. 본문 요청의 확인·유력·자료 없음 수와
   * 「기관들이 갈리는 곳」 막대가 이 표에서 나온다.
   */
  const built = useMemo<{
    sheet: DeepReportSheet;
    verdict: FlashVerdictBundle | null;
    matrix: ClaimMatrix | null;
  } | null>(() => {
    if (!anchor) return null;
    if (anchor.kind === "case") {
      const row = cases.find((c) => c.item.id === anchor.id);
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
      const doc = docs.find((d) => d.id === anchor.id);
      if (!doc) return null;
      const bundle = bundleForDoc(doc, { news: newsPool, analysis, polled: docs });
      return { sheet: buildDocSheet({ doc, bundle, research: research.items, en }), verdict: null, matrix: null };
    }
    const item = research.items.find((r) => r.url === anchor.id);
    if (!item) return null;
    const siblings = researchSiblings(item, research.items, 2);
    return { sheet: buildResearchSheet({ item, siblings, docs, en }), verdict: null, matrix: null };
  }, [anchor, cases, docs, analysis, newsPool, research.items, en]);

  const sheet = built?.sheet ?? null;

  /** 웹 사이드바와 같은 요청 — 같은 사안, 같은 근거, 같은 각주 번호 */
  const input = useMemo(
    () =>
      built
        ? briefInputFromSheet({
            sheet: built.sheet,
            anchorKind: anchor?.kind ?? "case",
            en,
            verdict: built.verdict,
            matrix: built.matrix,
          })
        : null,
    [built, anchor, en],
  );
  const brief = useWebBrief(input);
  const body = brief.body;
  const sources = brief.sources;
  const insufficient = brief.insufficientEvidence;
  const minSources = brief.minSources;

  /** 위성·보도 사진 — 사건 좌표와 판정 기사에서만 만든다 */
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

  /** 출처 URL → 근거 열쇠. 본문이 아니라 출처 줄에서 읽음을 표시한다 */
  const evidenceKeyByUrl = useMemo(() => {
    const map = new Map<string, string>();
    for (const ev of [...(sheet?.official ?? []), ...(sheet?.research ?? [])]) {
      if (ev.url && !map.has(ev.url)) map.set(ev.url, ev.key);
    }
    return map;
  }, [sheet]);

  /** 정부 문서 사본을 출처 줄에서 바로 펼치기 위한 표 */
  const pdfByUrl = useMemo(() => {
    const map = new Map<string, DeepEvidence>();
    for (const ev of sheet?.official ?? []) {
      if (ev.url) map.set(ev.url, ev);
    }
    return map;
  }, [sheet]);

  const nextEntry = useMemo(() => {
    if (!anchor || order.length < 2) return null;
    const key = anchorKey(anchor);
    const idx = order.findIndex((e) => anchorKey(e.anchor) === key);
    if (idx < 0) return null;
    return order[(idx + 1) % order.length] ?? null;
  }, [anchor, order]);

  const readInSheet = sheet ? progress.countIn(sheet.evidenceKeys) : 0;
  const sheetTotal = sheet?.evidenceKeys.length ?? 0;

  /** 연구기관 보고서를 펼치고 있으면 — 양피지 리더(본문 읽기 창)로 바로 넘긴다 */
  const researchTarget = useMemo(() => {
    if (!sheet || sheet.kind !== "research") return null;
    return research.items.find((item) => item.url === anchor?.id) ?? null;
  }, [sheet, research.items, anchor?.id]);

  /** 각주 [n]을 누르면 그 출처 줄로 내려간다 */
  const jumpTo = (n: number) => {
    const el = document.getElementById(`deep-src-${n}`);
    if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const title = issueId
    ? en
      ? "Long-running issue"
      : "장기 사안"
    : anchor
      ? sheet
        ? DEEP_KIND_LABEL[sheet.kind][en ? "en" : "ko"]
        : en
          ? "Deep report"
          : "심층 보고서"
      : en
        ? "Deep report"
        : "심층 보고서";
  const backLabel = anchor || issueId ? (en ? "List" : "목록") : en ? "Events" : "사건";

  return (
    <MobileSubScreen
      title={title}
      backLabel={backLabel}
      onBack={() => {
        if (issueId) setIssueId(null);
        else if (anchor) setAnchor(null);
        else onBack();
      }}
    >
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-3 pb-8 pt-2" data-mobile-deep-report>
        {issueId ? (
          <MobileIssueDossier
            en={en}
            issueId={issueId}
            lineup={issueIndex.lineup}
            nextIssue={nextIssue}
            onOpenIssue={openIssue}
            onBackToList={() => setIssueId(null)}
            isRead={progress.read}
            markRead={progress.mark}
          />
        ) : null}

        {anchor || issueId ? null : (
          <div data-deep-list>
            {/* 오늘의 확인 진도 — 기기에만 남는다 */}
            <div
              className="flex items-baseline justify-between gap-2 border-b pb-1.5"
              style={{ borderColor: RULE }}
              data-deep-progress
            >
              <p className="text-caption font-semibold" style={{ color: INK }}>
                {en ? `Evidence checked today: ${progress.today}` : `오늘 확인한 근거 ${progress.today}건`}
              </p>
              <p className="text-micro" style={{ color: FAINT }}>
                {en ? "Saved on this device only" : "이 기기에만 저장"}
              </p>
            </div>

            <p className="mt-2 text-meta leading-relaxed" style={{ color: BODY }}>
              {en
                ? "A slow read of one matter: what is settled, what is still missing, and the original documents you can open yourself. Nothing here is padded when the material is thin."
                : "한 사안을 천천히 읽는 화면입니다. 무엇이 확인됐고 무엇이 아직 비었는지, 그리고 직접 열어 볼 수 있는 원문을 모았습니다. 자료가 없으면 비운 채로 둡니다."}
            </p>

            <details className="mt-2 border-t pt-1.5" style={{ borderColor: RULE_ROW }}>
              <summary className="cursor-pointer text-micro font-semibold" style={{ color: MUTED }}>
                {en ? "Words you will meet here" : "여기 나오는 낱말 먼저 알기"}
              </summary>
              <dl className="mt-1.5 space-y-1.5">
                {DEEP_REPORT_GLOSSARY.map((row) => (
                  <div key={row.term}>
                    <dt className="text-micro font-semibold" style={{ color: INK }}>
                      {row.term}
                    </dt>
                    <dd className="text-micro leading-relaxed" style={{ color: MUTED }}>
                      {en ? row.en : row.ko}
                    </dd>
                  </div>
                ))}
              </dl>
            </details>

            {/* 0. 장기 사안 — 고정 4개와 이번 달 1자리 */}
            <IssueList
              en={en}
              issues={issueRows}
              entries={issueIndex.lineup?.entries ?? []}
              counts={issueIndex.issues}
              month={issueIndex.lineup?.month ?? null}
              onOpen={openIssue}
            />

            {/* 1. 사건 */}
            <GroupHead
              title={en ? "Today's events" : "오늘 올라온 사건"}
              note={
                en
                  ? "Start from today's events. Each opens a report that puts the headline back on its evidence."
                  : "오늘 올라온 사건부터. 누르면 그 사건을 근거 위에 올려 놓은 보고서가 열립니다."
              }
            />
            <ClearBadgeLegend en={en} />
            {cases.length === 0 ? (
              <EmptyLine text={en ? "No case to read right now." : "지금 읽을 사건이 없습니다."} />
            ) : (
              <ul className="space-y-1">
                {cases.map(({ item, row }) => (
                  <li key={item.id}>
                    <EntryButton
                      en={en}
                      title={row.title}
                      meta={[row.place, formatDay(new Date(item.at).toISOString(), en)]}
                      right={en ? `sources ${row.sourceCount} · docs ${row.docCount}` : `보도 ${row.sourceCount} · 문서 ${row.docCount}`}
                      status={row.verdict}
                      statusLabel={
                        en
                          ? row.verdict === "confirmed"
                            ? "Confirmed"
                            : row.verdict === "likely"
                              ? "Likely"
                              : "No data"
                          : row.verdict === "confirmed"
                            ? "확인"
                            : row.verdict === "likely"
                              ? "유력"
                              : "자료 없음"
                      }
                      onClick={() => {
                        setAnchor({ kind: "case", id: item.id });
                        setPdfOpen({});
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}

            {/* 2. 정부·기구 문서 */}
            <GroupHead
              title={en ? "Documents from governments and bodies" : "정부·국제기구가 낸 문서"}
              note={
                en
                  ? "Statements, readouts and gazettes the issuers wrote themselves — not a press summary."
                  : "정부나 국제기구가 자신의 표현으로 발표한 성명·회담 요약·관보입니다. 기자가 쓴 기사가 아닙니다."
              }
            />
            {docRows.length === 0 ? (
              <EmptyLine text={en ? "No official document collected yet." : "받아 둔 정부·국제기구 문서가 아직 없습니다."} />
            ) : (
              <ul className="space-y-1">
                {docRows.map((doc) => {
                  const shown = localizedDoc(doc, en);
                  return (
                    <li key={doc.id}>
                      <EntryButton
                        en={en}
                        title={shown.title}
                        meta={[
                          en ? issuerNameEn(doc.issuerId) : issuerNameKo(doc.issuerId),
                          docKindLabel(doc.kind, en),
                          doc.publishedAt ? formatDay(doc.publishedAt, en) : en ? "date unknown" : "날짜 미상",
                        ]}
                        right={doc.fileAvailable ? (en ? "PDF" : "PDF 있음") : doc.url ? (en ? "link" : "원문 링크") : ""}
                        onClick={() => {
                          setAnchor({ kind: "doc", id: doc.id });
                          setPdfOpen({});
                        }}
                      />
                    </li>
                  );
                })}
              </ul>
            )}

            {/* 2-b. 1차 공식 원문 A4 — 한 줄을 누르면 한글 자동 번역으로 A4가 열린다 */}
            <GroupHead
              title={en ? "Primary official records · A4" : "1차 공식 원문 · A4"}
              note={
                en
                  ? "What the issuing agency published: Treasury OFAC, Federal Register, DoD, DoD contracts, BIS export controls, UN Security Council and IAEA. Tap a row to read it with Korean translation."
                  : "발행 기관이 직접 낸 원문입니다. 미 재무부(OFAC)·연방관보·미 국방부·국방부 조달·미 상무부 산업안보국(BIS)·UN 안보리·국제원자력기구(IAEA). 줄을 누르면 한글 번역으로 A4가 열립니다."
              }
            />
            {officialA4.length === 0 ? (
              <EmptyLine
                text={en ? "No primary official record available yet." : "받아 둔 1차 공식 원문이 아직 없습니다."}
              />
            ) : (
              <ul className="space-y-1" data-deep-official-a4>
                {officialA4.map((record, index) => (
                  <li key={record.id}>
                    <button
                      type="button"
                      onClick={() => setA4OpenIndex(index)}
                      className="tap-target flex w-full items-start gap-2 border px-2.5 py-1.5 text-left"
                      style={{ borderColor: RULE, background: CARD }}
                      data-deep-official-a4-row={record.id}
                      aria-label={
                        en
                          ? `Open official record on A4: ${record.title}`
                          : `공식 원문 A4 열기: ${record.title}`
                      }
                    >
                      <span
                        className="mt-0.5 shrink-0 border px-1 font-mono text-micro font-bold leading-[1.4]"
                        style={{ borderColor: MUTED, color: MUTED }}
                      >
                        A4
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 block text-micro font-semibold leading-snug" style={{ color: INK }}>
                          {record.title}
                        </span>
                        <span className="mt-0.5 block truncate text-micro" style={{ color: MUTED }}>
                          {record.source}
                          {record.publishedAt ? ` · ${formatDay(record.publishedAt, en)}` : ""}
                        </span>
                      </span>
                      <span aria-hidden className="shrink-0 text-caption" style={{ color: MUTED }}>
                        →
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* 3. 연구기관 */}
            <GroupHead
              title={en ? "Research institutes" : "연구기관·싱크탱크 분석"}
              note={
                en
                  ? "Analysis written by universities and policy institutes. Their reading, not a verified record."
                  : "대학·연구소가 쓴 분석입니다. 확인된 기록이 아니라 그 기관이 이렇게 본다는 해석입니다."
              }
            />
            {research.state === "loading" ? (
              <EmptyLine text={en ? "Fetching recent pieces…" : "최근 글을 받아 오는 중입니다."} />
            ) : research.state === "failed" ? (
              <EmptyLine
                text={en ? "Could not fetch research pieces." : "연구기관 글을 받지 못했습니다. 다음에 다시 시도합니다."}
                alert
              />
            ) : researchRows.length === 0 ? (
              <EmptyLine text={en ? "No recent piece available." : "최근 글을 받지 못했습니다."} />
            ) : (
              <>
                <ul className="space-y-1">
                  {researchRows.map((item) => (
                    <li key={item.url}>
                      <EntryButton
                        en={en}
                        title={item.title}
                        meta={[item.source, formatDay(item.at, en)]}
                        right={en ? "Read in reader" : "양피지 리더로 읽기"}
                        onClick={() => {
                          // 누르면 앱 안 양피지 리더가 바로 열린다(상세 보고서는 「이어 읽기」에서도 남는다)
                          openThinkTankReader({
                            title: item.title,
                            url: item.url,
                            org: item.source,
                            publishedAt: item.at,
                          });
                        }}
                      />
                    </li>
                  ))}
                </ul>
                {research.failedSources > 0 ? (
                  <p className="mt-1 text-micro" style={{ color: ALERT }}>
                    {en
                      ? `${research.failedSources} institute(s) returned no pieces this time.`
                      : `${research.failedSources}곳은 이번에 글을 주지 못했습니다.`}
                  </p>
                ) : null}
              </>
            )}

            <p className="mt-4 border-t pt-2 text-micro leading-relaxed" style={{ borderColor: RULE_ROW, color: FAINT }}>
              {en ? `${BRAND_NAME.en} · collected links and excerpts, plus what the issuers published.` : `${BRAND_NAME.ko} · 발행처가 공개한 글과 우리가 모은 링크·발췌만 실었습니다.`}
            </p>
          </div>
        )}

        {anchor && !sheet ? (
          <p className="px-1 py-6 text-center text-meta" style={{ color: MUTED }}>
            {en ? "This report is no longer available. Go back to the list." : "이 보고서를 더는 열 수 없습니다. 목록으로 돌아가 주세요."}
          </p>
        ) : null}

        {sheet ? (
          <article data-deep-report data-deep-kind={sheet.kind}>
            <header className="border-b pb-2" style={{ borderColor: RULE }}>
              <p className="font-mono text-micro uppercase tracking-[0.18em]" style={{ color: MUTED }}>
                {BRAND_NAME[en ? "en" : "ko"]}
              </p>
              <p className="mt-1 text-micro font-semibold" style={{ color: FAINT }}>
                {sheet.kicker}
              </p>
              <h2 className="mt-1 font-serif text-[1.15rem] font-bold leading-snug" style={{ color: INK }}>
                {sheet.title}
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-micro" style={{ color: MUTED }}>
                {sheet.meta.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </p>
              {sheet.verdict ? (
                <p
                  className="mt-1.5 flex items-baseline gap-1.5 text-micro font-semibold"
                  style={{ color: STATUS_INK[sheet.verdict.tone] }}
                >
                  <span aria-hidden>■</span>
                  <span>{sheet.verdict.label}</span>
                  <span className="font-normal" style={{ color: MUTED }}>
                    {sheet.verdict.hint}
                  </span>
                </p>
              ) : null}
              {/* 이 보고서에서 확인한 근거 수 */}
              <div className="mt-1.5 flex items-baseline justify-between gap-2 text-micro" data-deep-sheet-progress>
                <span className="font-semibold" style={{ color: INK }}>
                  {en
                    ? `Evidence checked: ${readInSheet} of ${sheetTotal}`
                    : `근거 ${sheetTotal}건 중 ${readInSheet}건 확인`}
                </span>
                <span style={{ color: FAINT }}>
                  {en ? `Today: ${progress.today}` : `오늘 ${progress.today}건`}
                </span>
              </div>
            </header>

            {researchTarget ? (
              <button
                type="button"
                onClick={() =>
                  openThinkTankReader({
                    title: researchTarget.title,
                    url: researchTarget.url,
                    org: researchTarget.source,
                    publishedAt: researchTarget.at,
                  })
                }
                className="tap-target mt-2 w-full border px-2.5 py-1.5 text-left text-micro font-semibold"
                style={{ borderColor: RULE, background: CARD, color: INK }}
                data-deep-open-reader
              >
                {en ? "Read the original in the parchment reader →" : "양피지 리더로 원문 읽기 →"}
              </button>
            ) : null}

            {body?.thesis ? (
              <p className="mt-2 border-l-2 pl-2 font-serif text-meta leading-relaxed" style={{ borderColor: "#C8B995", color: BODY }}>
                {body.thesis}
              </p>
            ) : null}

            {/* 안내 — 무엇이 자동으로 쓰였고 근거가 몇 건인지 */}
            <div
              className="mt-2 border-y px-2 py-1.5 text-micro leading-relaxed"
              style={{ borderColor: RULE, background: PAPER_HEAD, color: MUTED }}
              data-deep-notice
            >
              {insufficient ? (
                en ? (
                  <>
                    Not enough sources with verified text or quotations to generate a summary, so none was written.
                    Title-only material is not used as evidence. {sources.length} verified sources of {minSources} required.
                  </>
                ) : (
                  <>
                    검증된 본문·인용문이 있는 자료가 부족해 요약을 생성하지 않았습니다. 제목만 있는 자료는 근거로 쓰지
                    않습니다. 확인된 근거 {sources.length}건, 최소 {minSources}건 필요.
                  </>
                )
              ) : en ? (
                <>
                  {brief.aiWritten
                    ? "Written by AI from the material we hold. Quotations appear only where an original sentence was verified; the rest is summary. "
                    : "Built by rules from the titles and summaries we hold, with no reading of its own. "}
                  Base date {new Date().toISOString().slice(0, 10)}. {sources.length} sources,{" "}
                  {sources.filter((s) => s.quote).length} with a verified quote.
                </>
              ) : (
                <>
                  {brief.aiWritten
                    ? "AI가 받아 둔 자료를 읽고 쓴 보고서입니다. 인용문은 원문 문장을 확인한 자리에만 넣었고 나머지는 요약입니다. "
                    : "받아 둔 자료의 제목과 요약을 규칙에 따라 이은 보고서입니다. 기관별 해석은 들어 있지 않습니다. "}
                  기준일 {new Date().toISOString().slice(0, 10)}. 근거 {sources.length}건 가운데 인용을 확인한 근거{" "}
                  {sources.filter((s) => s.quote).length}건.
                </>
              )}
              {!insufficient && brief.loading && !brief.hasRemote ? (
                <span className="mt-1 block" style={{ color: FAINT }}>
                  {en
                    ? "Fetching a longer read from the same material. What you see now is the first version."
                    : "같은 자료로 더 긴 글을 받아 오는 중입니다. 지금 글은 먼저 세운 요약입니다."}
                </span>
              ) : brief.remoteSource === "fallback" ? (
                <span className="mt-1 block" style={{ color: FAINT }}>
                  {en ? "Model text is unavailable now, so this is the rule-built version." : "지금은 모델 글을 받지 못해 규칙으로 세운 글입니다."}
                </span>
              ) : null}
            </div>

            {insufficient ? (
              <section className="mt-4 border px-2.5 py-2" style={{ borderColor: RULE, background: PAPER_HEAD }} data-deep-insufficient>
                <p className="text-caption font-bold" style={{ color: INK }}>
                  {en ? "No report was generated" : "보고서를 생성하지 않았습니다"}
                </p>
                <p className="mt-1 text-micro leading-relaxed" style={{ color: MUTED }}>
                  {en
                    ? "We hold too few sources whose text or quotation can be verified. Only the verified originals are listed in the references."
                    : "본문이나 인용문을 확인할 수 있는 자료가 모자랍니다. 참고문헌에는 확인된 원문만 실었습니다."}
                </p>
              </section>
            ) : null}

            {/* 초록 (Abstract) */}
            {insufficient ? null : (
            <section className="mt-4" data-deep-summary>
              <SectionHead label={WEB_BRIEF_ABSTRACT_LABEL[en ? "en" : "ko"]} />
              {body ? (
                body.summary.split(/\n{2,}/).map((para, i) => <CitedParagraph key={`s-${i}`} text={para} onJump={jumpTo} />)
              ) : (
                <EmptyLine text={en ? "No material for this part yet." : "이 장에 실을 자료가 아직 없습니다."} />
              )}
            </section>
            )}

            {built?.sheet.regionId === "ukraine" ? (
              <UkraineEventMaps en={en} tone={{ ink: INK, muted: MUTED, faint: FAINT, rule: RULE }} />
            ) : null}

            {!insufficient && body
              ? body.sections.map((section, index) => {
                  const def = WEB_BRIEF_SECTIONS.find((row) => row.id === section.id);
                  return (
                    <section key={section.id} className="mt-4 border-t pt-2" style={{ borderColor: RULE }} data-deep-sec={section.id}>
                      <h3 className="flex items-baseline gap-2 text-caption font-bold" style={{ color: INK }}>
                        <span className="font-mono text-micro" style={{ color: FAINT }}>
                          {index + 1}
                        </span>
                        <span>{def ? def[en ? "en" : "ko"] : section.id}</span>
                      </h3>
                      {section.paragraphs.map((para, i) => (
                        <CitedParagraph key={`${section.id}-${i}`} text={para} onJump={jumpTo} />
                      ))}

                      {section.id === "empirical" ? <PhotoBlock en={en} satellite={satellite} photos={photos} /> : null}
                      {section.id === "market" ? <TrendBlock en={en} target={trendTarget} series={trendSeries} /> : null}
                      {section.id === "official" ? <SignalBlock en={en} bars={bars} /> : null}

                      {section.id === "conclusion" && body.watch.length > 0 ? (
                        <div className="mt-2 border px-2 py-1.5" style={{ borderColor: RULE, background: PAPER_HEAD }} data-deep-watch>
                          <p className="text-micro font-semibold" style={{ color: INK }}>
                            {en ? "Signals to check next" : "앞으로 확인할 신호"}
                          </p>
                          <ol className="mt-1 list-decimal space-y-1 pl-4 text-micro leading-relaxed" style={{ color: BODY }}>
                            {body.watch.map((row, i) => (
                              <li key={`w-${i}`}>{row}</li>
                            ))}
                          </ol>
                        </div>
                      ) : null}
                    </section>
                  );
                })
              : null}

            {/* 이 보고서의 한계 */}
            {insufficient ? null : (
            <section className="mt-4 border-t pt-2" style={{ borderColor: RULE }} data-deep-limits>
              <h3 className="flex items-baseline gap-2 text-caption font-bold" style={{ color: INK }}>
                <span className="font-mono text-micro" style={{ color: FAINT }}>
                  {WEB_BRIEF_SECTIONS.length + 1}
                </span>
                <span>{en ? "Limits of this report" : "이 보고서의 한계"}</span>
              </h3>
              {body ? (
                <ul className="mt-1 space-y-1">
                  {body.limits.map((row, i) => (
                    <li key={`l-${i}`} className="flex gap-1.5 text-micro leading-relaxed" style={{ color: BODY }}>
                      <span aria-hidden style={{ color: ALERT }}>
                        ·
                      </span>
                      <span>{row}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyLine text={en ? "No material for this part yet." : "이 장에 실을 자료가 아직 없습니다."} />
              )}
            </section>
            )}

            {/* 출처 — 본문 [n]과 짝을 맞춘다 */}
            <section className="mt-4 border-t pt-2" style={{ borderColor: RULE }} data-deep-sources>
              <h3 className="text-caption font-bold" style={{ color: INK }}>
                {WEB_BRIEF_REFERENCES_LABEL[en ? "en" : "ko"]}
              </h3>
              {sources.length === 0 ? (
                <EmptyLine text={en ? "No source was tied to this matter." : "이 사안에 붙은 근거가 없습니다."} />
              ) : (
                <ol className="mt-1 space-y-2">
                  {sources.map((source) => {
                    const evidenceKey = source.url ? evidenceKeyByUrl.get(source.url) ?? null : null;
                    return (
                      <SourceRow
                        key={source.n}
                        source={source}
                        en={en}
                        read={evidenceKey ? progress.read(evidenceKey) : false}
                        onToggleRead={evidenceKey ? () => progress.toggle(evidenceKey) : null}
                        onOpenOriginal={evidenceKey ? () => progress.mark(evidenceKey) : null}
                        pdfDoc={pdfByUrl.get(source.url ?? "") ?? null}
                        pdfOpen={evidenceKey ? Boolean(pdfOpen[evidenceKey]) : false}
                        onTogglePdf={
                          evidenceKey
                            ? () => {
                                progress.mark(evidenceKey);
                                setPdfOpen((prev) => ({ ...prev, [evidenceKey]: !prev[evidenceKey] }));
                              }
                            : null
                        }
                      />
                    );
                  })}
                </ol>
              )}
            </section>

            {/* 이어서 읽기 — 모바일에서 다음 사안으로 넘어가는 길 */}
            <section className="mt-4 border-t pt-2" style={{ borderColor: RULE }} data-deep-next>
              <p className="text-micro font-semibold uppercase tracking-wider" style={{ color: MUTED }}>
                {en ? "Keep going" : "이어서 읽기"}
              </p>
              {nextEntry ? (
                <button
                  type="button"
                  onClick={() => {
                    setAnchor(nextEntry.anchor);
                    setPdfOpen({});
                  }}
                  className="tap-target mt-1.5 w-full border px-2.5 py-2 text-left"
                  style={{ borderColor: RULE, background: CARD }}
                >
                  <span className="block text-micro" style={{ color: FAINT }}>
                    {nextEntry.note}
                  </span>
                  <span className="mt-0.5 block text-meta font-semibold leading-snug" style={{ color: INK }}>
                    {nextEntry.title}
                  </span>
                </button>
              ) : (
                <p className="mt-1 text-micro" style={{ color: FAINT }}>
                  {en ? "No other report to move on to yet." : "이어서 볼 다른 보고서가 아직 없습니다."}
                </p>
              )}
              <button
                type="button"
                onClick={() => setAnchor(null)}
                className="tap-target mt-1.5 w-full border px-2.5 py-1.5 text-micro font-semibold"
                style={{ borderColor: RULE, color: MUTED }}
              >
                {en ? "Back to the list" : "목록으로 돌아가기"}
              </button>
            </section>
          </article>
        ) : null}
      </div>
      {a4OpenIndex != null && officialA4.length > 0 ? (
        <OfficialRecordA4Modal
          en={en}
          records={officialA4}
          initialIndex={a4OpenIndex}
          onClose={() => setA4OpenIndex(null)}
        />
      ) : null}
    </MobileSubScreen>
  );
}

/* ── 작은 조각 ───────────────────────────────────────────────── */

/**
 * 장기 사안 목록 — 사안마다 한 줄. 왼쪽 자리 표시(고정·이번 달), 가운데 이름과 범위, 오른쪽 쌓인 자료 수와 마지막 자료 날짜.
 * 숫자는 `/api/issues`가 센 값이고, 받기 전에는 비워 둔다(0으로 적지 않는다).
 */
function IssueList({
  en,
  issues,
  entries,
  counts,
  month,
  onOpen,
}: {
  en: boolean;
  issues: readonly IssueDef[];
  entries: readonly LineupEntry[];
  counts: readonly IssueSummaryRow[];
  month: string | null;
  onOpen: (id: string) => void;
}) {
  const slotOf = new Map(entries.map((entry) => [entry.id, entry]));
  const countOf = new Map(counts.map((row) => [row.id, row]));
  const monthText = month && /^\d{4}-\d{2}$/.test(month) ? (en ? month : `${Number(month.slice(5))}월`) : null;
  return (
    <section className="mt-4" data-deep-issues>
      <div className="flex items-baseline justify-between gap-2 border-b pb-1" style={{ borderColor: INK }}>
        <h3 className="text-caption font-bold" style={{ color: INK }}>
          {en ? "Long-running issues" : "장기 사안"}
        </h3>
        {monthText ? (
          <span className="font-mono text-micro uppercase tracking-[0.12em]" style={{ color: FAINT }}>
            {en ? `Lineup ${monthText}` : `${monthText} 목록`}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-micro leading-relaxed" style={{ color: MUTED }}>
        {en
          ? "Four fixed issues and one that changes each month. Each keeps every official document and research piece collected on it."
          : "고정 4개와 달마다 바뀌는 1자리입니다. 사안마다 모은 공식 문서와 연구기관 글이 계속 쌓입니다."}
      </p>
      <ul className="mt-1.5">
        {issues.map((issue) => {
          const slot = slotOf.get(issue.id) ?? null;
          const row = countOf.get(issue.id);
          const newest = row?.newestPublishedAt ?? row?.newestSeenAt ?? null;
          return (
            <li key={issue.id}>
              <button
                type="button"
                onClick={() => onOpen(issue.id)}
                className="tap-target grid w-full grid-cols-[3.25rem_minmax(0,1fr)_auto] items-baseline gap-x-2 border-b py-2 text-left"
                style={{ borderColor: RULE_ROW }}
                data-deep-issue={issue.id}
              >
                <span className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: slot?.slot === "rotating" ? INK : FAINT }}>
                  {slot ? issueSlotLabel(slot, en) : ""}
                </span>
                <span className="min-w-0">
                  <span className="block font-serif text-meta font-bold leading-snug" style={{ color: INK }}>
                    {en ? issue.en : issue.ko}
                  </span>
                  <span className="mt-0.5 block truncate text-micro" style={{ color: MUTED }}>
                    {en ? issue.scopeEn : issue.scopeKo}
                  </span>
                </span>
                <span className="text-right font-mono text-micro tabular-nums" style={{ color: FAINT }}>
                  {row ? (
                    <>
                      <span className="block font-semibold" style={{ color: INK }}>
                        {en ? row.total : `${row.total}건`}
                      </span>
                      {newest ? <span className="block">{issueShortDate(newest, en)}</span> : null}
                    </>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function GroupHead({ title, note }: { title: string; note: string }) {
  return (
    <div className="mt-4 border-b pb-1" style={{ borderColor: RULE }}>
      <h3 className="text-caption font-bold" style={{ color: INK }}>
        {title}
      </h3>
      <p className="mt-0.5 text-micro leading-relaxed" style={{ color: MUTED }}>
        {note}
      </p>
    </div>
  );
}

/** 확인·유력·자료 없음이 무엇을 센 것인지 한 줄로 — 처음 보는 사람 기준 */
function ClearBadgeLegend({ en }: { en: boolean }) {
  return (
    <p className="mt-1 text-micro leading-relaxed" style={{ color: FAINT }}>
      {en
        ? "Confirmed: two or more independent outlets. Likely: one so far. No data: no independent report yet. It counts outlets, not truth."
        : "확인 = 서로 다른 매체 두 곳 이상, 유력 = 한 곳, 자료 없음 = 독립 보도가 아직 없음. 사실 여부가 아니라 몇 곳이 말했는지를 센 것입니다."}
    </p>
  );
}

function EmptyLine({ text, alert = false }: { text: string; alert?: boolean }) {
  return (
    <p className="mt-1.5 border border-dashed px-2 py-1 text-micro leading-relaxed" style={{ borderColor: RULE, color: alert ? ALERT : MUTED }}>
      {text}
    </p>
  );
}

function EntryButton({
  en,
  title,
  meta,
  right,
  status,
  statusLabel,
  onClick,
}: {
  en: boolean;
  title: string;
  meta: readonly string[];
  right?: string;
  status?: string;
  statusLabel?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="tap-target w-full border-b px-0.5 py-1.5 text-left"
      style={{ borderColor: RULE_ROW }}
      title={en ? "Open the deep report" : "심층 보고서 열기"}
    >
      <span className="flex items-baseline gap-1.5 text-micro" style={{ color: FAINT }}>
        {status && statusLabel ? (
          <span className="font-semibold" style={{ color: STATUS_INK[status] ?? FAINT }}>
            {statusLabel}
          </span>
        ) : null}
        {meta.filter(Boolean).map((line) => (
          <span key={line}>{line}</span>
        ))}
        {right ? <span className="ml-auto shrink-0">{right}</span> : null}
      </span>
      <span className="mt-0.5 block font-serif text-meta font-semibold leading-snug" style={{ color: INK }}>
        {title}
      </span>
    </button>
  );
}

function SectionHead({ n, label }: { n?: number; label: string }) {
  return (
    <div className="flex items-baseline gap-2 border-b pb-1" style={{ borderColor: RULE }}>
      <h3 className="flex flex-1 items-baseline gap-2 text-caption font-bold" style={{ color: INK }}>
        {n ? (
          <span className="font-mono text-micro" style={{ color: FAINT }}>
            {n}
          </span>
        ) : null}
        <span>{label}</span>
      </h3>
    </div>
  );
}

/** 본문 문단 — `[n]`을 누르면 그 번호의 출처 줄로 내려간다 */
function CitedParagraph({ text, onJump }: { text: string; onJump: (n: number) => void }) {
  const parts = text.split(/(\[\d{1,2}\])/g);
  return (
    <p className="mt-1.5 font-serif text-meta leading-relaxed" style={{ color: BODY }}>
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
              style={{ color: ALERT }}
            >
              [{n}]
            </button>
          </sup>
        );
      })}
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
    <div className="mt-2 border-t pt-2" style={{ borderColor: RULE_ROW }} data-deep-photos>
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
        <div className="mt-2">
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
                  <a
                    href={photo.articleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-1 underline-offset-1"
                    style={{ color: MUTED }}
                  >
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
    <div className="mt-2 border-t pt-2" style={{ borderColor: RULE_ROW }} data-deep-trend>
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
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`30 day coverage share, from ${first.day} to ${last.day}`}
        className="h-auto w-full"
      >
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="#C9BCA3" strokeWidth="1" />
        {segments.map((line, i) => (
          <polyline key={i} points={line} fill="none" stroke="#8E2A20" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {points.map((point, i) => (point ? <circle key={point.day} cx={x(i)} cy={y(point.value)} r="1.7" fill="#8E2A20" /> : null))}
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

const TONE_LABEL: Record<string, { ko: string; en: string }> = {
  confirmed: { ko: "확인", en: "Confirmed" },
  likely: { ko: "유력", en: "Likely" },
  nodata: { ko: "자료 없음", en: "No data" },
};

function SignalBlock({ en, bars }: { en: boolean; bars: readonly SignalBar[] }) {
  if (bars.length === 0) return null;
  return (
    <div className="mt-2 border-t pt-2" style={{ borderColor: RULE_ROW }} data-deep-signals>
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
                <span className="shrink-0 font-semibold" style={{ color: STATUS_INK[tone] }}>
                  {TONE_LABEL[tone]?.[en ? "en" : "ko"]}
                </span>
              </div>
              <div className="mt-0.5 h-[3px] w-full" style={{ background: "#E2D7C2" }}>
                <div
                  className="h-full"
                  style={{ width: `${fill}%`, background: STATUS_INK[tone], opacity: tone === "nodata" ? 0.35 : 0.9 }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ── 출처 한 줄 ───────────────────────────────────────────── */

function SourceRow({
  source,
  en,
  read,
  onToggleRead,
  onOpenOriginal,
  pdfDoc,
  pdfOpen,
  onTogglePdf,
}: {
  source: WebBriefSource;
  en: boolean;
  read: boolean;
  onToggleRead: (() => void) | null;
  onOpenOriginal: (() => void) | null;
  pdfDoc: DeepEvidence | null;
  pdfOpen: boolean;
  onTogglePdf: (() => void) | null;
}) {
  const pdf = pdfDoc?.pdfDoc?.fileAvailable ? pdfDoc.pdfDoc : null;
  const readerUrl = source.kind === "research" ? source.url : null;
  return (
    <li id={`deep-src-${source.n}`} className="border-b pb-1.5 text-micro leading-relaxed" style={{ borderColor: RULE_ROW, color: BODY }}>
      <p>
        <span className="font-mono font-semibold" style={{ color: ALERT }}>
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
            onClick={onOpenOriginal ?? undefined}
            className="break-all underline decoration-1 underline-offset-2"
            style={{ color: INK }}
          >
            {en ? "open original ↗" : "원문 열기 ↗"}
          </a>
        ) : (
          <span style={{ color: FAINT }}>{en ? "no original link" : "원문 없음"}</span>
        )}
      </p>
      {source.quote ? (
        <p className="mt-0.5 border-l-2 pl-2 font-serif" style={{ borderColor: "#C8B995", color: MUTED }}>
          “{source.quote}”
        </p>
      ) : source.summary ? (
        <p className="mt-0.5 border-l-2 pl-2 font-serif" style={{ borderColor: "#C8B995", color: MUTED }}>
          {en ? "Original summary: " : "원문 요약: "}
          {source.summary}
        </p>
      ) : null}
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        {readerUrl ? (
          <button
            type="button"
            onClick={() =>
              openThinkTankReader({
                title: source.title,
                url: readerUrl,
                org: source.org,
                publishedAt: source.at ?? null,
              })
            }
            className="tap-target border px-2 py-0.5 text-micro font-semibold"
            style={{ borderColor: RULE, color: INK }}
            data-deep-source-reader
          >
            {en ? "Read in parchment reader" : "양피지 리더로 읽기"}
          </button>
        ) : null}
        {pdf && onTogglePdf ? (
          <button
            type="button"
            onClick={onTogglePdf}
            className="tap-target border px-2 py-0.5 text-micro font-semibold"
            style={{ borderColor: RULE, color: INK }}
          >
            {pdfOpen ? (en ? "Close the PDF" : "PDF 접기") : en ? "Open the PDF here" : "PDF 이 자리에서 보기"}
          </button>
        ) : null}
        {onToggleRead ? (
          <button
            type="button"
            onClick={onToggleRead}
            aria-pressed={read}
            className="tap-target ml-auto border px-2 py-0.5 text-micro font-semibold"
            style={{ borderColor: read ? "#1F6B52" : RULE, color: read ? "#1F6B52" : MUTED }}
          >
            {read ? (en ? "Read ✓" : "읽음 ✓") : en ? "Mark read" : "읽음 표시"}
          </button>
        ) : null}
      </div>
      {pdfOpen && pdf ? (
        <div className="mt-1.5">
          <DocPdfFrame doc={pdf} title={source.title} en={en} heightClass="h-[52vh]" />
        </div>
      ) : null}
    </li>
  );
}

export default MobileDeepReportView;
