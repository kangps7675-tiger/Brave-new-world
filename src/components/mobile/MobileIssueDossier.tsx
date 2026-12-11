"use client";

/**
 * 모바일 장기 사안 보고서 — 웹 심층 보고서의 `IssueDossier`와 같은 자료를 휴대폰 폭에 맞춰 읽는 화면.
 *
 * 서버는 웹과 같다(`/api/issues?id=…&since=…`, `/api/issues/summary`). 이 파일은 화면만 그린다.
 * 차례: 머리(사실 칸·왜 이 사안인가) → 짧은 요약(AI) → 01 지난번 이후 바뀐 점 → 02 향후 파장 → 03 다른 사안과 얽힘
 * → 04 쌓인 자료 → 이어서 읽기. 쌓인 자료는 가장 최근 달만 펼치고 이전 달은 달별로 접어 둔다.
 * AI가 쓴 것은 짧은 요약뿐이고 「AI 요약」이라고 밝힌다. 01~04는 줄글 한 문단(`lib/issues/prose`, 센 값과 원문 제목만 넣는다)으로
 * 먼저 읽히고, 그 아래에 근거가 되는 원문 줄(제목·링크·원문 문장)을 둔다.
 *
 * 생김새는 정보 브리핑판(`IntelBriefingPanel`)과 웹 심층 보고서의 종이 색·명조 제목·고정폭 숫자를 따른다.
 * 자료 줄은 왼쪽 날짜 칸과 오른쪽 본문 두 칸으로 맞춰, 기록부처럼 세로로 읽히게 한다.
 */

import { useMemo, type ReactNode } from "react";
import { formatDay } from "@/lib/mobileApp/deepReport";
import {
  MIN_THREAD_SOURCES,
  groupByMonth,
  type IssueMaterial,
} from "@/lib/issues/materials";
import {
  DEFAULT_LINEUP,
  issueById,
  type IssueDef,
} from "@/lib/issues/registry";
import type { Lineup } from "@/lib/issues/lineup";
import type { IssueReport } from "@/lib/issues/report";
import {
  issueMaterialReadKey,
  issueMonthLabel,
  issueShortDate,
  issueSlotLabel,
  issueSlotReason,
  issueSourceName,
  issueTitleOf,
} from "@/lib/issues/display";
import {
  changesProse,
  linksProse,
  momentumProse,
  timelineProse,
} from "@/lib/issues/prose";
import type { IssueSummary } from "@/lib/issues/summary";
import {
  useIssueReport,
  useIssueSummary,
  type IssueReportLoad,
} from "@/hooks/useIssues";

const PAPER_HEAD = "#F1E8D5";
const CARD = "#FBF6EA";
const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";
const ACCENT = "#8E2A20";
const NEW = "#1F6B52";
const BAR = "#B9A57E";

/** 날짜 칸 폭 — 자료 줄이 모두 같은 세로선에 맞도록 고정한다 */
const DATE_COL = "grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-2";

/** 첫 화면에 펼쳐 두는 새 자료 수. 나머지는 접는다 */
const FRESH_OPEN = 5;

type ReadFns = {
  isRead: (key: string) => boolean;
  markRead: (key: string) => void;
};

export type MobileIssueDossierProps = ReadFns & {
  en: boolean;
  issueId: string;
  lineup: Lineup | null;
  /** 이어서 읽을 다음 사안(목록 순서). 없으면 null */
  nextIssue: IssueDef | null;
  /** 얽힌 사안·다음 사안으로 넘어가기 */
  onOpenIssue: (id: string) => void;
  onBackToList: () => void;
};

export function MobileIssueDossier(props: MobileIssueDossierProps) {
  const issue = issueById(props.issueId) ?? DEFAULT_LINEUP[0]!;
  const loaded = useIssueReport(issue.id);
  const summary = useIssueSummary(issue.id, props.en);
  return (
    <MobileIssueDossierView
      {...props}
      issueId={issue.id}
      loaded={loaded}
      summary={summary}
    />
  );
}

/** 받은 자료로 화면만 그린다(시험에서 자료를 직접 넣어 그려 볼 수 있게 받기와 나눴다) */
export function MobileIssueDossierView({
  en,
  issueId,
  lineup,
  nextIssue,
  onOpenIssue,
  onBackToList,
  isRead,
  markRead,
  loaded,
  summary,
}: MobileIssueDossierProps & {
  loaded: IssueReportLoad;
  summary: IssueSummary | null;
}) {
  const issue = issueById(issueId) ?? DEFAULT_LINEUP[0]!;
  const slot = lineup?.entries.find((entry) => entry.id === issue.id) ?? null;
  const read: ReadFns = { isRead, markRead };

  return (
    <article data-mobile-issue={issue.id}>
      {/* 머리 — 분류 줄, 제목, 범위, 사실 칸 */}
      <header>
        <div
          className="flex items-baseline justify-between gap-2 border-b pb-1"
          style={{ borderColor: INK }}
        >
          <p
            className="font-mono text-micro uppercase tracking-[0.16em]"
            style={{ color: MUTED }}
          >
            {en ? "Long-running issue" : "장기 사안"}
          </p>
          {slot ? (
            <p
              className="font-mono text-micro uppercase tracking-[0.12em]"
              style={{ color: slot.slot === "fixed" ? MUTED : INK }}
            >
              {issueSlotLabel(slot, en)}
              {lineup ? ` · ${issueMonthLabel(lineup.month, en)}` : ""}
            </p>
          ) : null}
        </div>
        <h2
          className="mt-2.5 font-parchment text-[1.3rem] font-bold leading-[1.3]"
          style={{ color: INK }}
        >
          {en ? issue.en : issue.ko}
        </h2>
        <p className="mt-1 text-meta leading-relaxed" style={{ color: MUTED }}>
          {en ? issue.scopeEn : issue.scopeKo}
        </p>
        <FactStrip
          en={en}
          report={loaded.state === "ok" ? loaded.report : null}
        />
      </header>

      <Basis
        en={en}
        issue={issue}
        slotReason={slot && lineup ? issueSlotReason(slot, lineup, en) : null}
      />

      <p className="mt-3 text-micro leading-relaxed" style={{ color: FAINT }}>
        {en
          ? "Only the short summary is AI-written, and each sentence points to its source. Every other line is an original title and link, with a sentence from the source or the publisher's own summary. Counts describe the material we hold, not a forecast."
          : "짧은 요약만 AI가 썼고, 문장마다 근거 번호가 붙어 있습니다. 나머지 줄은 원문 제목·링크와, 원문에 있는 문장 또는 발행처 요약입니다. 숫자는 쌓인 자료를 센 값이고 예측이 아닙니다."}
      </p>

      {loaded.state === "loading" ? (
        <p className="py-8 text-center text-meta" style={{ color: MUTED }}>
          {en ? "Loading the record…" : "쌓인 자료를 불러오는 중입니다."}
        </p>
      ) : loaded.state === "missing" ? (
        <Notice
          text={
            en
              ? "Collection for long-running issues has not started yet. Material will appear after the first run."
              : "장기 사안 자료 모으기가 아직 시작되지 않았습니다. 첫 수집이 끝나면 여기에 쌓입니다."
          }
        />
      ) : loaded.state === "error" ? (
        <Notice
          text={
            en
              ? "Could not load the record. Try again shortly."
              : "자료를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요."
          }
          alert
        />
      ) : (
        <>
          <ShortSummary en={en} summary={summary} />
          <Changes
            en={en}
            issue={issue}
            report={loaded.report}
            seenBefore={loaded.seenBefore}
            {...read}
          />
          <Aftermath en={en} report={loaded.report} />
          <Links
            en={en}
            report={loaded.report}
            onOpenIssue={onOpenIssue}
            {...read}
          />
          <Timeline en={en} report={loaded.report} {...read} />
        </>
      )}

      <section
        className="mt-6 border-t pt-2"
        style={{ borderColor: INK }}
        data-issue-next
      >
        <p
          className="font-mono text-micro uppercase tracking-[0.16em]"
          style={{ color: MUTED }}
        >
          {en ? "Keep going" : "이어서 읽기"}
        </p>
        {nextIssue ? (
          <button
            type="button"
            onClick={() => onOpenIssue(nextIssue.id)}
            className="tap-target mt-2 flex w-full items-baseline justify-between gap-3 border px-3 py-2.5 text-left"
            style={{ borderColor: RULE, background: CARD }}
          >
            <span className="min-w-0">
              <span className="block text-micro" style={{ color: FAINT }}>
                {en ? "Next long-running issue" : "다음 장기 사안"}
              </span>
              <span
                className="mt-0.5 block font-parchment text-meta font-bold leading-snug"
                style={{ color: INK }}
              >
                {en ? nextIssue.en : nextIssue.ko}
              </span>
            </span>
            <span
              aria-hidden
              className="shrink-0 font-mono text-micro"
              style={{ color: MUTED }}
            >
              →
            </span>
          </button>
        ) : null}
        <button
          type="button"
          onClick={onBackToList}
          className="tap-target mt-2 w-full border px-3 py-2 text-micro font-semibold"
          style={{ borderColor: RULE, color: MUTED }}
        >
          {en ? "Back to the list" : "목록으로 돌아가기"}
        </button>
      </section>
    </article>
  );
}

/* ── 머리 ───────────────────────────────────────────────────── */

/** 쌓인 자료 · 기록 시작 · 최근 30일 — 세 칸을 가는 선으로 나눈다. 자료를 받기 전에는 빈칸을 「…」로 둔다 */
function FactStrip({
  en,
  report,
}: {
  en: boolean;
  report: IssueReport | null;
}) {
  const oldest =
    report && report.timeline.length > 0
      ? report.timeline[report.timeline.length - 1]!.publishedAt
      : "";
  const recent = report
    ? report.momentum.recent.official + report.momentum.recent.research
    : null;
  const cells = [
    {
      label: en ? "Held" : "쌓인 자료",
      value: report ? (en ? `${report.total}` : `${report.total}건`) : "…",
    },
    {
      label: en ? "Since" : "기록 시작",
      value: report
        ? oldest
          ? formatDay(oldest, en)
          : en
            ? "n.d."
            : "미상"
        : "…",
    },
    {
      label: en ? "Last 30 days" : "최근 30일",
      value: recent === null ? "…" : en ? `${recent}` : `${recent}건`,
    },
  ];
  return (
    <dl
      className="mt-3 grid grid-cols-3 border-y"
      style={{ borderColor: RULE }}
      data-issue-facts
    >
      {cells.map((cell, i) => (
        <div
          key={cell.label}
          className="px-2 py-1.5"
          style={i > 0 ? { borderLeft: `1px solid ${RULE}` } : undefined}
        >
          <dt className="text-micro" style={{ color: FAINT }}>
            {cell.label}
          </dt>
          <dd
            className="mt-0.5 font-mono text-caption font-semibold tabular-nums leading-tight"
            style={{ color: INK }}
          >
            {cell.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Basis({
  en,
  issue,
  slotReason,
}: {
  en: boolean;
  issue: IssueDef;
  slotReason: string | null;
}) {
  const rows = issue.basis ?? [];
  return (
    <section
      className="mt-3 px-3 py-2"
      style={{ background: PAPER_HEAD }}
      data-issue-basis
    >
      <p className="text-micro font-bold" style={{ color: INK }}>
        {en ? "Why this issue" : "왜 이 사안인가"}
      </p>
      {slotReason ? (
        <p
          className="mt-0.5 text-micro leading-relaxed"
          style={{ color: BODY }}
        >
          {slotReason}
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p className="mt-1 text-micro" style={{ color: MUTED }}>
          {en
            ? "No expert source attached yet."
            : "근거 출처를 아직 붙이지 않았습니다."}
        </p>
      ) : (
        <ul className="mt-1.5 space-y-1.5">
          {rows.map((row) => (
            <li
              key={row.url}
              className="border-t pt-1.5 text-micro leading-relaxed"
              style={{ borderColor: RULE, color: MUTED }}
            >
              <a
                href={row.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block font-semibold underline decoration-1 underline-offset-2"
                style={{ color: INK }}
              >
                {row.label}
              </a>
              {en ? row.noteEn : row.noteKo}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Section({
  n,
  title,
  aside,
  children,
}: {
  n: string;
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-6">
      <div
        className="flex items-baseline gap-2 border-b pb-1"
        style={{ borderColor: INK }}
      >
        <span
          className="font-mono text-micro tabular-nums"
          style={{ color: ACCENT }}
        >
          {n}
        </span>
        <h3
          className="min-w-0 flex-1 font-parchment text-caption font-bold"
          style={{ color: INK }}
        >
          {title}
        </h3>
        {aside ? (
          <span
            className="shrink-0 font-mono text-micro tabular-nums"
            style={{ color: FAINT }}
          >
            {aside}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** 섹션 첫머리 줄글 — 문장을 이어 한 문단으로 읽힌다 */
function Prose({ sentences }: { sentences: string[] }) {
  if (sentences.length === 0) return null;
  return (
    <p
      className="mt-2.5 font-parchment text-body leading-[1.8]"
      style={{ color: BODY }}
      data-issue-prose
    >
      {sentences.join(" ")}
    </p>
  );
}

/** 줄글 아래 근거 줄 묶음의 머리 */
function EvidenceHead({ text }: { text: string }) {
  return (
    <p
      className="mt-3 font-mono text-micro uppercase tracking-[0.12em]"
      style={{ color: FAINT }}
    >
      {text}
    </p>
  );
}

function Notice({ text, alert = false }: { text: string; alert?: boolean }) {
  return (
    <p
      className="mt-4 border-l-2 px-3 py-2 text-micro leading-relaxed"
      style={{
        borderColor: alert ? ACCENT : RULE,
        background: CARD,
        color: alert ? ACCENT : MUTED,
      }}
    >
      {text}
    </p>
  );
}

/** 접힌 묶음의 머리 — 왼쪽 이름, 오른쪽 건수와 펼침 표시 */
function FoldSummary({ label, count }: { label: string; count: string }) {
  return (
    <summary className="tap-target flex cursor-pointer list-none items-center justify-between gap-2 py-1.5 [&::-webkit-details-marker]:hidden">
      <span className="text-micro font-semibold" style={{ color: INK }}>
        {label}
      </span>
      <span
        className="flex items-center gap-2 font-mono text-micro tabular-nums"
        style={{ color: FAINT }}
      >
        {count}
        <span
          aria-hidden
          className="inline-block transition-transform group-open:rotate-90"
        >
          ›
        </span>
      </span>
    </summary>
  );
}

function MaterialRow({
  row,
  en,
  fresh = false,
  isRead,
  markRead,
}: { row: IssueMaterial; en: boolean; fresh?: boolean } & ReadFns) {
  const key = issueMaterialReadKey(row);
  const read = isRead(key);
  const kind =
    row.kind === "official"
      ? en
        ? "Official"
        : "공식 문서"
      : en
        ? "Research"
        : "연구기관";
  return (
    <li
      className={`${DATE_COL} border-t py-2`}
      style={{ borderColor: RULE_ROW }}
      data-issue-material={row.kind}
      data-evidence-read={read ? "1" : "0"}
    >
      <div className="pt-px">
        <p
          className="font-mono text-micro tabular-nums"
          style={{ color: MUTED }}
        >
          {issueShortDate(row.publishedAt || row.firstSeenAt, en)}
        </p>
        {fresh ? (
          <p className="mt-0.5 text-micro font-semibold" style={{ color: NEW }}>
            {en ? "New" : "새 자료"}
          </p>
        ) : null}
      </div>
      <div className="min-w-0">
        <p
          className="flex items-baseline gap-1.5 text-micro"
          style={{ color: FAINT }}
        >
          <span className="shrink-0">{kind}</span>
          <span aria-hidden>·</span>
          <span
            className="min-w-0 truncate font-semibold"
            style={{ color: MUTED }}
          >
            {issueSourceName(row, en)}
          </span>
          {read ? (
            <span className="ml-auto shrink-0">{en ? "Read" : "읽음"}</span>
          ) : null}
        </p>
        <a
          href={row.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => markRead(key)}
          className="mt-0.5 block font-parchment text-meta font-bold leading-snug"
          style={{ color: read ? MUTED : INK }}
        >
          {issueTitleOf(row, en)}
        </a>
        {row.quote ? (
          <p
            className="mt-1 line-clamp-4 text-micro leading-relaxed"
            style={{ color: BODY }}
          >
            {row.kind === "research" ? `“${row.quote}”` : row.quote}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/* ── 짧은 요약(AI) ─────────────────────────────────────────── */

function ShortSummary({
  en,
  summary,
}: {
  en: boolean;
  summary: IssueSummary | null;
}) {
  if (!summary || summary.sentences.length === 0) return null;
  const byN = new Map(summary.sources.map((s) => [s.n, s]));
  const used = new Set(summary.sentences.flatMap((row) => row.refs));
  const written = summary.generatedAt ? formatDay(summary.generatedAt, en) : "";
  return (
    <section
      className="mt-5 border-l-2 pl-3"
      style={{ borderColor: ACCENT }}
      data-issue-summary
    >
      <div className="flex items-baseline justify-between gap-2">
        <p
          className="font-parchment text-caption font-bold"
          style={{ color: INK }}
        >
          {en ? "Short summary" : "짧은 요약"}
        </p>
        <span
          className="border px-1 font-mono text-micro uppercase tracking-[0.12em]"
          style={{ borderColor: ACCENT, color: ACCENT }}
        >
          {en ? "AI summary" : "AI 요약"}
        </span>
      </div>
      <p
        className="mt-1.5 font-parchment text-meta leading-[1.8]"
        style={{ color: BODY }}
      >
        {summary.sentences.map((row, i) => (
          <span key={i}>
            {row.text}
            {row.refs.map((n) => {
              const src = byN.get(n);
              if (!src) return null;
              return (
                <sup key={n} className="ml-0.5 font-mono">
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: ACCENT }}
                  >
                    {n}
                  </a>
                </sup>
              );
            })}{" "}
          </span>
        ))}
      </p>
      <p className="mt-1.5 text-micro leading-relaxed" style={{ color: FAINT }}>
        {en
          ? `Written by AI from ${summary.sources.length} recent pieces${written ? ` on ${written}` : ""}. It can miss or misread a source, so open the numbers to check.`
          : `최근 자료 ${summary.sources.length}건만 읽고 AI가 썼습니다${written ? `(${written})` : ""}. 원문을 빠뜨리거나 잘못 읽을 수 있으니 번호를 눌러 확인해 주세요.`}
      </p>
      <details className="group mt-1">
        <FoldSummary
          label={en ? "Numbered sources" : "번호별 근거"}
          count={en ? `${used.size}` : `${used.size}건`}
        />
        <ol className="space-y-1 pb-1">
          {summary.sources
            .filter((s) => used.has(s.n))
            .map((s) => (
              <li
                key={s.n}
                className="grid grid-cols-[1.5rem_minmax(0,1fr)] text-micro leading-relaxed"
                style={{ color: MUTED }}
              >
                <span
                  className="font-mono tabular-nums"
                  style={{ color: ACCENT }}
                >
                  {s.n}
                </span>
                <span>
                  {s.publishedAt ? `${formatDay(s.publishedAt, en)} · ` : ""}
                  {s.source} ·{" "}
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline decoration-1 underline-offset-2"
                    style={{ color: BODY }}
                  >
                    {s.title}
                  </a>
                </span>
              </li>
            ))}
        </ol>
      </details>
    </section>
  );
}

/* ── 01 지난번 이후 바뀐 점 ──────────────────────────────────── */

function Changes({
  en,
  issue,
  report,
  seenBefore,
  isRead,
  markRead,
}: {
  en: boolean;
  issue: IssueDef;
  report: IssueReport;
  seenBefore: string | null;
} & ReadFns) {
  const fresh = report.fresh.rows;
  const shown = fresh.slice(0, FRESH_OPEN);
  const folded = fresh.slice(FRESH_OPEN);
  return (
    <Section
      n="01"
      title={en ? "What changed since last time" : "지난번 이후 바뀐 점"}
      aside={en ? `${fresh.length} new` : `새 자료 ${fresh.length}건`}
    >
      <Prose sentences={changesProse({ issue, report, seenBefore, en })} />
      <Emerging en={en} report={report} />
      {shown.length > 0 ? (
        <>
          <EvidenceHead text={en ? "New items" : "새로 쌓인 자료"} />
          <ol className="mt-1 border-b" style={{ borderColor: RULE_ROW }}>
            {shown.map((row) => (
              <MaterialRow
                key={row.id}
                row={row}
                en={en}
                fresh
                isRead={isRead}
                markRead={markRead}
              />
            ))}
          </ol>
        </>
      ) : null}
      {folded.length > 0 ? (
        <details className="group border-b" style={{ borderColor: RULE_ROW }}>
          <FoldSummary
            label={en ? "More new items" : "새 자료 더 보기"}
            count={en ? `${folded.length}` : `${folded.length}건`}
          />
          <ol>
            {folded.map((row) => (
              <MaterialRow
                key={row.id}
                row={row}
                en={en}
                fresh
                isRead={isRead}
                markRead={markRead}
              />
            ))}
          </ol>
        </details>
      ) : null}
    </Section>
  );
}

function Emerging({ en, report }: { en: boolean; report: IssueReport }) {
  const result = report.emerging;
  // 셀 수 없거나 후보가 없다는 말은 줄글에 들어 있다. 여기서는 후보가 있을 때 근거만 보인다.
  if (result.state === "thin" || result.threads.length === 0) return null;
  return (
    <div
      className="mt-3 border px-3 py-2"
      style={{ borderColor: RULE, background: CARD }}
      data-issue-emerging
    >
      <p
        className="font-mono text-micro uppercase tracking-[0.12em]"
        style={{ color: NEW }}
      >
        {en ? "New-thread candidates" : "새 갈래 후보"}
      </p>
      <p className="mt-0.5 text-micro leading-relaxed" style={{ color: MUTED }}>
        {en
          ? `Only words rare in the 180 days before and used by at least ${MIN_THREAD_SOURCES} different publishers in the last 30 days.`
          : `그 전 180일에는 거의 없던 말을 최근 30일에 서로 다른 발행처 ${MIN_THREAD_SOURCES}곳 이상이 쓴 경우만 올렸습니다.`}
      </p>
      <ul className="mt-1.5">
        {result.threads.map((thread) => (
          <li
            key={thread.terms.join("-")}
            className="border-t py-1.5"
            style={{ borderColor: RULE_ROW }}
          >
            <p className="flex items-baseline justify-between gap-2">
              <span className="text-meta font-semibold" style={{ color: INK }}>
                {thread.terms.join(" · ")}
              </span>
              <span
                className="shrink-0 font-mono text-micro tabular-nums"
                style={{ color: FAINT }}
              >
                {en
                  ? `${thread.sourceCount} pub · ${thread.materials.length}`
                  : `${thread.sourceCount}곳 · ${thread.materials.length}건`}
              </span>
            </p>
            <ul className="mt-0.5 space-y-0.5">
              {thread.materials.slice(0, 3).map((row) => (
                <li
                  key={row.id}
                  className="text-micro leading-relaxed"
                  style={{ color: MUTED }}
                >
                  {issueSourceName(row, en)} ·{" "}
                  <a
                    href={row.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-1 underline-offset-2"
                    style={{ color: BODY }}
                  >
                    {issueTitleOf(row, en)}
                  </a>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── 02 향후 파장: 판단 재료 ─────────────────────────────────── */

function Aftermath({ en, report }: { en: boolean; report: IssueReport }) {
  return (
    <Section
      n="02"
      title={en ? "Likely consequences: what to weigh" : "향후 파장: 판단 재료"}
    >
      <Prose sentences={momentumProse({ report, en })} />
      <p
        className="mt-2 border-l-2 pl-3 text-micro leading-relaxed"
        style={{ borderColor: RULE, color: FAINT }}
      >
        {en
          ? "Counts also move when we add or lose a source, so a rise is a cue to read, not proof the issue grew."
          : "수집처가 늘거나 줄어도 건수가 움직입니다. 늘었다는 숫자는 읽어 볼 신호이지, 사안이 커졌다는 증거가 아닙니다."}
      </p>
    </Section>
  );
}

/* ── 03 다른 사안과 얽힘 ─────────────────────────────────────── */

function Links({
  en,
  report,
  onOpenIssue,
  isRead,
  markRead,
}: {
  en: boolean;
  report: IssueReport;
  onOpenIssue: (id: string) => void;
} & ReadFns) {
  return (
    <Section
      n="03"
      title={en ? "Ties to other issues" : "다른 사안과 얽힘"}
      aside={
        en ? `of ${report.recent90} in 90d` : `90일 ${report.recent90}건 중`
      }
    >
      <Prose sentences={linksProse({ report, en })} />
      {report.links.length === 0 ? null : (
        <>
          <EvidenceHead
            text={
              en
                ? "Shared items · tap an issue to open it"
                : "함께 걸린 자료 · 사안을 누르면 넘어갑니다"
            }
          />
          <ul className="mt-1 border-b" style={{ borderColor: RULE_ROW }}>
            {report.links.map((link) => {
              const other = issueById(link.issueId);
              const pct =
                report.recent90 > 0
                  ? Math.round((link.shared / report.recent90) * 100)
                  : 0;
              const name = other ? (en ? other.en : other.ko) : link.issueId;
              const head = (
                <>
                  <span
                    className="min-w-0 font-parchment text-meta font-bold leading-snug"
                    style={{ color: INK }}
                  >
                    {name}
                  </span>
                  <span
                    className="shrink-0 font-mono text-micro tabular-nums"
                    style={{ color: MUTED }}
                  >
                    {en
                      ? `${link.shared} · ${pct}%`
                      : `${link.shared}건 · ${pct}%`}
                    {other ? (
                      <span aria-hidden className="ml-1.5">
                        →
                      </span>
                    ) : null}
                  </span>
                </>
              );
              return (
                <li
                  key={link.issueId}
                  className="border-t py-2"
                  style={{ borderColor: RULE_ROW }}
                >
                  {other ? (
                    <button
                      type="button"
                      onClick={() => onOpenIssue(other.id)}
                      className="tap-target flex w-full items-baseline justify-between gap-2 text-left"
                      title={en ? "Open this issue" : "이 사안 열기"}
                    >
                      {head}
                    </button>
                  ) : (
                    <p className="flex items-baseline justify-between gap-2">
                      {head}
                    </p>
                  )}
                  <ul className="mt-1 space-y-0.5">
                    {link.examples.map((row) => {
                      const key = issueMaterialReadKey(row);
                      return (
                        <li
                          key={row.url}
                          className="text-micro leading-relaxed"
                          style={{ color: FAINT }}
                        >
                          {issueSourceName(row, en)} ·{" "}
                          <a
                            href={row.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => markRead(key)}
                            className="underline decoration-1 underline-offset-2"
                            style={{ color: isRead(key) ? FAINT : BODY }}
                          >
                            {issueTitleOf(row, en)}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Section>
  );
}

/* ── 04 쌓인 자료 — 최근 달만 펼치고 이전 달은 접는다 ───────────── */

function Timeline({
  en,
  report,
  isRead,
  markRead,
}: { en: boolean; report: IssueReport } & ReadFns) {
  const groups = useMemo(
    () => groupByMonth(report.timeline),
    [report.timeline],
  );
  const countOf = useMemo(
    () => new Map(report.months.map((m) => [m.month, m.official + m.research])),
    [report.months],
  );
  const max = Math.max(1, ...report.months.map((m) => m.official + m.research));
  return (
    <Section
      n="04"
      title={en ? "The record so far" : "쌓인 자료"}
      aside={en ? `${report.total} items` : `${report.total}건`}
    >
      <Prose sentences={timelineProse({ report, en })} />
      {report.months.length > 1 ? (
        <div
          className="mt-3 space-y-1"
          aria-label={en ? "Items per month" : "달별 자료 수"}
          data-issue-months
        >
          {report.months.slice(0, 12).map((m) => {
            const n = m.official + m.research;
            return (
              <div
                key={m.month}
                className="grid grid-cols-[4.75rem_minmax(0,1fr)_2rem] items-center gap-2 text-micro"
                style={{ color: MUTED }}
              >
                <span className="font-mono tabular-nums">
                  {issueMonthLabel(m.month, en)}
                </span>
                <span className="h-1" style={{ background: RULE_ROW }}>
                  <span
                    aria-hidden
                    className="block h-1"
                    style={{
                      width: `${Math.max(2, Math.round((n / max) * 100))}%`,
                      background: BAR,
                    }}
                  />
                </span>
                <span
                  className="text-right font-mono tabular-nums"
                  style={{ color: INK }}
                >
                  {n}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
      {groups.length === 0 ? null : (
        <div className="mt-3">
          {groups.map((group, i) => {
            const count = countOf.get(group.month) ?? group.rows.length;
            const countText = en ? `${count}` : `${count}건`;
            const list = (
              <ol>
                {group.rows.map((row) => (
                  <MaterialRow
                    key={row.id}
                    row={row}
                    en={en}
                    isRead={isRead}
                    markRead={markRead}
                  />
                ))}
              </ol>
            );
            if (i === 0) {
              return (
                <div
                  key={group.month}
                  className="border-b"
                  style={{ borderColor: RULE_ROW }}
                  data-issue-month={group.month}
                >
                  <p className="flex items-baseline justify-between py-1.5">
                    <span
                      className="text-micro font-semibold"
                      style={{ color: INK }}
                    >
                      {issueMonthLabel(group.month, en)}
                    </span>
                    <span
                      className="font-mono text-micro tabular-nums"
                      style={{ color: FAINT }}
                    >
                      {countText}
                    </span>
                  </p>
                  {list}
                </div>
              );
            }
            return (
              <details
                key={group.month}
                className="group border-b"
                style={{ borderColor: RULE_ROW }}
                data-issue-month={group.month}
              >
                <FoldSummary
                  label={issueMonthLabel(group.month, en)}
                  count={countText}
                />
                {list}
              </details>
            );
          })}
        </div>
      )}
    </Section>
  );
}
