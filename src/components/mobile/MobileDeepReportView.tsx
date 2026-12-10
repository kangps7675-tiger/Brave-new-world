"use client";

import { useMemo, useState } from "react";
import { DocPdfFrame } from "@/components/globe/DocPdfFrame";
import { MobileSubScreen } from "@/components/mobile/MobileSubScreen";
import { useAnalysisItems } from "@/hooks/useAnalysisItems";
import { useDeepReportProgress } from "@/hooks/useDeepReportProgress";
import { useDeepReportSources } from "@/hooks/useDeepReportSources";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import { flashVerdictFor } from "@/lib/news/flashVerdictFor";
import { mobileFeedRowFrom } from "@/lib/mobileFeed/feedModel";
import type { NewsStreamItem } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";
import { bundleForDoc } from "@/lib/officialDocs/bundle";
import { polledDocsForFlash } from "@/lib/officialDocs/matchPolled";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { localizedDoc } from "@/lib/officialDocs/translate";
import { BRAND_NAME } from "@/lib/brand";
import {
  DEEP_KIND_LABEL,
  DEEP_REPORT_GLOSSARY,
  docKindLabel,
  anchorKey,
  buildCaseSheet,
  buildDocSheet,
  buildResearchSheet,
  formatDay,
  researchSameField,
  type DeepAnchor,
  type DeepEvidence,
  type DeepReportSheet,
} from "@/lib/mobileApp/deepReport";

const CARD = "#FBF6EA";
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

export type MobileDeepReportViewProps = {
  en: boolean;
  /** 사건 목록 — 사건 탭과 같은 피드 */
  items: readonly StackItem[];
  newsPool: readonly NewsStreamItem[];
  /** 목록으로 나가기(사건 탭으로) */
  onBack: () => void;
  /** 바로 펼칠 보고서 — 다른 화면에서 한 사안을 짚어 열 때 쓴다 */
  initialAnchor?: DeepAnchor | null;
};

type Entry = { anchor: DeepAnchor; title: string; note: string; at: number };

/**
 * 모바일 심층 보고서 — 속보를 넘어 한 사안을 근거 위에서 읽는 화면.
 *
 * 차례: 핵심 결론 → 아직 모르는 것 → 정부·국제기구 원문(PDF 바로 열기) → 연구기관 근거.
 * 학습을 돕는 세 가지가 화면 곳곳에 붙는다.
 *  1. 읽음 체크 — 근거를 펴 보거나 「읽음」을 누르면 기기(localStorage)에 표시가 남고,
 *     위에 오늘 확인한 근거 수와 보고서별 진도가 보인다.
 *  2. 읽는 법 — 문서의 무게(한쪽 발표·합의 문서·개인 발언)와 갈래(관보·보도자료·연구보고서)에 따라
 *     "무엇을 조심하고 무엇과 비교할지"를 그 자료의 성격만으로 안내한다.
 *  3. 이어서 학습하기 — 보고서 끝에서 다음 사안·문서로 바로 넘어간다.
 *
 * 값은 전부 살아 있는 서버 자료(`/api/official-docs`, `/api/deep-report-sources`, 받아 둔 기사)에서만 온다.
 * 없는 칸은 지우지 않고 "아직 못 찾음"·"없음"으로 적는다.
 */
export function MobileDeepReportView({ en, items, newsPool, onBack, initialAnchor = null }: MobileDeepReportViewProps) {
  const docs = usePolledOfficialDocs();
  const analysis = useAnalysisItems();
  const research = useDeepReportSources();
  const progress = useDeepReportProgress();

  const [anchor, setAnchor] = useState<DeepAnchor | null>(initialAnchor);
  /** 화면 안에서 펼친 PDF — 열쇠별로 기억한다 */
  const [pdfOpen, setPdfOpen] = useState<Record<string, boolean>>({});

  /** 사건 목록 — 최신순 6건. 카드와 같은 규칙으로 확인 상태를 센다 */
  const cases = useMemo(() => {
    const recent = items
      .filter((item) => Number.isFinite(item.at) && item.title.trim())
      .slice()
      .sort((a, b) => b.at - a.at)
      .slice(0, 6);
    return recent.map((item) => {
      const verdict = flashVerdictFor(item, newsPool);
      const row = mobileFeedRowFrom(item, verdict.info.verdict, verdict.info.independentCount, verdict.docCount, en);
      return { item, verdict, row };
    });
  }, [items, newsPool, en]);

  const docRows = useMemo(() => {
    return docs
      .filter((doc) => doc.title.trim())
      .slice()
      .sort((a, b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? ""))
      .slice(0, 6);
  }, [docs]);

  const researchRows = useMemo(() => research.items.slice(0, 6), [research.items]);

  /** 이어서 학습하기 순서 — 사건 다음 문서, 문서 다음 연구기관 글, 끝나면 처음으로 돌아온다 */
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

  /** 지금 펼친 보고서 — 자료가 도착하기 전이면 null */
  const sheet = useMemo<DeepReportSheet | null>(() => {
    if (!anchor) return null;
    if (anchor.kind === "case") {
      const row = cases.find((c) => c.item.id === anchor.id);
      if (!row) return null;
      const matches = polledDocsForFlash(row.verdict.text, row.item.at, docs);
      return buildCaseSheet({ item: row.item, verdict: row.verdict, docs: matches, research: research.items, en });
    }
    if (anchor.kind === "doc") {
      const doc = docs.find((d) => d.id === anchor.id);
      if (!doc) return null;
      const bundle = bundleForDoc(doc, { news: newsPool, analysis, polled: docs });
      return buildDocSheet({ doc, bundle, research: research.items, en });
    }
    const item = research.items.find((r) => r.url === anchor.id);
    if (!item) return null;
    const siblings = researchSameField(item.categories, research.items, { exclude: new Set([item.url]), limit: 2 });
    return buildResearchSheet({ item, siblings, docs, en });
  }, [anchor, cases, docs, analysis, newsPool, research.items, en]);

  const nextEntry = useMemo(() => {
    if (!anchor || order.length < 2) return null;
    const key = anchorKey(anchor);
    const idx = order.findIndex((e) => anchorKey(e.anchor) === key);
    if (idx < 0) return null;
    return order[(idx + 1) % order.length] ?? null;
  }, [anchor, order]);

  const readInSheet = sheet ? progress.countIn(sheet.evidenceKeys) : 0;
  const sheetTotal = sheet?.evidenceKeys.length ?? 0;

  /** 원문을 열거나 PDF를 펴면 그 근거는 읽은 것으로 남긴다 */
  const openEvidence = (key: string) => progress.mark(key);

  const title = anchor ? (sheet ? DEEP_KIND_LABEL[sheet.kind][en ? "en" : "ko"] : en ? "Deep report" : "심층 보고서") : en ? "Deep report" : "심층 보고서";
  const backLabel = anchor ? (en ? "List" : "목록") : en ? "Events" : "사건";

  return (
    <MobileSubScreen
      title={title}
      backLabel={backLabel}
      onBack={() => (anchor ? setAnchor(null) : onBack())}
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-8 pt-2" data-mobile-deep-report>
        {anchor ? null : (
          <div data-deep-list>
            {/* 오늘의 학습 진도 — 기기에만 남는다 */}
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

            {/* 1. 사건 */}
            <GroupHead
              title={en ? "Matters to read" : "읽을 사안"}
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
                  : "정부나 국제기구가 자기 말로 낸 성명·회담 요약·관보입니다. 기자가 쓴 기사가 아닙니다."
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
                        right={item.citations.length > 0 ? (en ? "quote" : "인용 있음") : ""}
                        onClick={() => {
                          setAnchor({ kind: "research", id: item.url });
                          setPdfOpen({});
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
              {/* 이 보고서의 학습 진도 */}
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

            <p className="mt-2 border-l-2 pl-2 font-serif text-meta leading-relaxed" style={{ borderColor: "#C8B995", color: BODY }}>
              {sheet.lead}
            </p>

            {/* 01 핵심 결론 */}
            <ReportSection n="01" title={en ? "What is settled" : "핵심 결론"}>
              {sheet.conclusion.map((line, i) => (
                <p key={`c-${i}`} className="mt-1 text-meta leading-relaxed" style={{ color: BODY }}>
                  {line}
                </p>
              ))}
              <p className="mt-1 text-micro leading-relaxed" style={{ color: FAINT }}>
                {sheet.conclusionNote}
              </p>
            </ReportSection>

            {/* 02 아직 모르는 것 */}
            <ReportSection n="02" title={en ? "What is still missing" : "아직 모르는 것"}>
              <ul className="mt-1 space-y-1">
                {sheet.unknown.map((line, i) => (
                  <li key={`u-${i}`} className="flex gap-1.5 text-meta leading-relaxed" style={{ color: BODY }}>
                    <span aria-hidden style={{ color: FAINT }}>
                      ·
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-micro leading-relaxed" style={{ color: FAINT }}>
                {sheet.unknownNote}
              </p>
            </ReportSection>

            {/* 03 정부·국제기구 원문 */}
            <ReportSection n="03" title={en ? "Official documents" : "정부 관보·공식 문서"}>
              <p className="text-micro leading-relaxed" style={{ color: MUTED }}>
                {en
                  ? "Open the file in place, or follow the link to the issuer's page. The reading note under each one says what to watch for."
                  : "문서 사본이 있으면 이 화면에서 그대로 펼쳐 보고, 없으면 발행처 페이지로 엽니다. 각 문서 아래 한 줄이 '어떻게 읽을지'를 알려 줍니다."}
              </p>
              {sheet.official.length === 0 ? (
                <EmptyLine text={en ? "None found yet." : "자료 없음 · 이 사안에 맞는 정부 문서를 아직 찾지 못했습니다."} />
              ) : (
                <div className="mt-1.5 space-y-2">
                  {sheet.official.map((ev) => (
                    <EvidenceCard
                      key={ev.key}
                      ev={ev}
                      en={en}
                      read={progress.read(ev.key)}
                      onToggleRead={() => progress.toggle(ev.key)}
                      pdfOpen={Boolean(pdfOpen[ev.key])}
                      onTogglePdf={() => {
                        progress.mark(ev.key);
                        setPdfOpen((prev) => ({ ...prev, [ev.key]: !prev[ev.key] }));
                      }}
                      onOpenOriginal={() => openEvidence(ev.key)}
                    />
                  ))}
                </div>
              )}
            </ReportSection>

            {/* 04 연구기관 근거 */}
            <ReportSection n="04" title={en ? "Research institute sources" : "싱크탱크·연구기관 근거"}>
              <p className="text-micro leading-relaxed" style={{ color: MUTED }}>
                {sheet.researchNote}
              </p>
              {sheet.research.length === 0 ? (
                <EmptyLine text={en ? "None found yet." : "자료 없음 · 이 사안에 붙일 연구기관 글을 아직 찾지 못했습니다."} />
              ) : (
                <div className="mt-1.5 space-y-2">
                  {sheet.research.map((ev) => (
                    <EvidenceCard
                      key={ev.key}
                      ev={ev}
                      en={en}
                      read={progress.read(ev.key)}
                      onToggleRead={() => progress.toggle(ev.key)}
                      pdfOpen={false}
                      onTogglePdf={() => {}}
                      onOpenOriginal={() => openEvidence(ev.key)}
                    />
                  ))}
                </div>
              )}
            </ReportSection>

            {/* 05 이어서 학습하기 */}
            <section className="mt-4 border-t pt-2" style={{ borderColor: RULE }} data-deep-next>
              <p className="text-micro font-semibold uppercase tracking-wider" style={{ color: MUTED }}>
                {en ? "Keep going" : "이어서 학습하기"}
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
    </MobileSubScreen>
  );
}

/* ── 작은 조각 ───────────────────────────────────────────────── */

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

function ReportSection({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section className="mt-4 border-t pt-2" style={{ borderColor: RULE }}>
      <h3 className="flex items-baseline gap-2 text-caption font-bold" style={{ color: INK }}>
        <span className="font-mono text-micro" style={{ color: FAINT }}>
          {n}
        </span>
        <span>{title}</span>
      </h3>
      {children}
    </section>
  );
}

function EvidenceCard({
  ev,
  en,
  read,
  onToggleRead,
  pdfOpen,
  onTogglePdf,
  onOpenOriginal,
}: {
  ev: DeepEvidence;
  en: boolean;
  read: boolean;
  onToggleRead: () => void;
  pdfOpen: boolean;
  onTogglePdf: () => void;
  onOpenOriginal: () => void;
}) {
  const canOpenPdf = Boolean(ev.pdfDoc?.fileAvailable);
  return (
    <div
      className="border px-2 py-1.5"
      style={{ borderColor: RULE, background: read ? "#F1EADA" : CARD }}
      data-evidence-key={ev.key}
      data-evidence-read={read ? "1" : "0"}
    >
      <p className="flex flex-wrap items-baseline gap-x-1.5 text-micro" style={{ color: FAINT }}>
        <span className="font-semibold" style={{ color: MUTED }}>
          {ev.org}
        </span>
        <span>{ev.kindLabel}</span>
        <span>{ev.weightLabel}</span>
        {ev.date ? <span className="ml-auto tabular-nums">{ev.date}</span> : null}
      </p>
      <p className="mt-1 font-serif text-meta font-semibold leading-snug" style={{ color: INK }}>
        {ev.title}
      </p>
      {ev.note ? (
        <p className="mt-0.5 text-micro" style={{ color: ALERT }}>
          {ev.note}
        </p>
      ) : null}
      {ev.quote ? (
        <blockquote className="mt-1 border-l-2 pl-2 font-serif text-micro leading-relaxed" style={{ borderColor: "#C8B995", color: BODY }}>
          “{ev.quote}”
        </blockquote>
      ) : null}

      {/* 읽는 법 — 이 자료의 성격에서만 나온 안내 */}
      <div className="mt-1.5 border-t pt-1" style={{ borderColor: RULE_ROW }} data-evidence-guide>
        <p className="text-micro leading-relaxed" style={{ color: BODY }}>
          <span className="font-semibold" style={{ color: MUTED }}>
            {en ? "How to read it · " : "읽는 법 · "}
          </span>
          {ev.guide.caution}
        </p>
        <p className="mt-0.5 text-micro leading-relaxed" style={{ color: BODY }}>
          <span className="font-semibold" style={{ color: MUTED }}>
            {en ? "Compare with · " : "함께 볼 것 · "}
          </span>
          {ev.guide.compare}
        </p>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {canOpenPdf ? (
          <button
            type="button"
            onClick={onTogglePdf}
            className="tap-target border px-2 py-0.5 text-micro font-semibold"
            style={{ borderColor: RULE, color: INK }}
          >
            {pdfOpen ? (en ? "Close the file" : "문서 접기") : en ? "Open the file here" : "문서 그대로 보기"}
          </button>
        ) : null}
        {ev.url ? (
          <a
            href={ev.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onOpenOriginal}
            className="tap-target border px-2 py-0.5 text-micro font-semibold underline"
            style={{ borderColor: RULE, color: INK }}
          >
            {en ? "Original ↗" : "원문 열기 ↗"}
          </a>
        ) : (
          <span className="text-micro" style={{ color: FAINT }}>
            {en ? "no original link" : "원문 링크 없음"}
          </span>
        )}
        <button
          type="button"
          onClick={onToggleRead}
          aria-pressed={read}
          className="tap-target ml-auto border px-2 py-0.5 text-micro font-semibold"
          style={{ borderColor: read ? "#1F6B52" : RULE, color: read ? "#1F6B52" : MUTED }}
        >
          {read ? (en ? "Read ✓" : "읽음 ✓") : en ? "Mark read" : "읽음 완료"}
        </button>
      </div>

      {pdfOpen && ev.pdfDoc ? (
        <div className="mt-1.5">
          <DocPdfFrame doc={ev.pdfDoc} title={ev.title} en={en} heightClass="h-[52vh]" />
        </div>
      ) : null}
    </div>
  );
}

export default MobileDeepReportView;
