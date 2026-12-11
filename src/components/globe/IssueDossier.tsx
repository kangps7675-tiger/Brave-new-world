"use client";

/**
 * 장기 사안 지면의 조각들 — 심층 보고서 사이드바가 쓴다.
 *
 * 본문(한 문단 요약 · 무슨 일이 있었나 · 독립 분석 · 기관들이 갈리는 곳 · 합의와 쟁점 · 분석)은 사건 심층과 같은 글이다.
 * 사이드바가 `issueBriefInput`으로 요청을 만들어 `/api/deep-report/brief`에서 받는다.
 * 여기에는 그 앞뒤에 붙는 것만 둔다: 머리(사안 이름·범위·왜 이 사안인가), 「지난번 이후」 문단, 쌓인 자료.
 *
 * 자료: `/api/issues?id=…&since=…` (적재는 `/api/issues/collect`, 크론). 이번 달 목록은 `/api/issues`의 `lineup`.
 */

import { useEffect, useMemo, useState } from "react";
import { formatDay } from "@/lib/mobileApp/deepReport";
import { issueSourceName as sourceName, issueTitleOf as titleOf } from "@/lib/issues/brief";
import { MIN_BASELINE, MIN_THREAD_SOURCES, groupByMonth, type IssueMaterial } from "@/lib/issues/materials";
import { DEFAULT_LINEUP, issueById, type IssueDef } from "@/lib/issues/registry";
import type { Lineup, LineupEntry } from "@/lib/issues/lineup";
import type { IssueReport } from "@/lib/issues/report";
import { lastSeenOf, markSeen } from "@/lib/issues/seen";
import { changeProse } from "@/lib/issues/prose";

const PAPER_HEAD = "#F1E8D5";
const INK = "#141310";
const BODY = "#332F27";
const MUTED = "#5B4F3D";
const FAINT = "#6B6152";
const RULE = "#D8CDB8";
const ACCENT = "#8E2A20";
const NEW = "#1F6B52";

export type IssueLoaded =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "missing" }
  | { state: "error" }
  | { state: "ok"; issueId: string; report: IssueReport; seenBefore: string | null };

/** 장기 사안 하나에 쌓인 자료. id가 null이면 부르지 않는다 */
export function useIssueReport(issueId: string | null): IssueLoaded {
  const [loaded, setLoaded] = useState<IssueLoaded>({ state: issueId ? "loading" : "idle" });
  useEffect(() => {
    if (!issueId) {
      setLoaded({ state: "idle" });
      return;
    }
    let alive = true;
    const controller = new AbortController();
    const seenBefore = lastSeenOf(issueId);
    setLoaded({ state: "loading" });
    const q = new URLSearchParams({ id: issueId });
    if (seenBefore) q.set("since", seenBefore);
    fetch(`/api/issues?${q.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<Partial<IssueReport> & { missing?: boolean }>) : null))
      .then((json) => {
        if (!alive) return;
        if (!json) return setLoaded({ state: "error" });
        if (json.missing || !Array.isArray(json.timeline)) return setLoaded({ state: "missing" });
        setLoaded({ state: "ok", issueId, report: json as IssueReport, seenBefore });
        markSeen(issueId, new Date().toISOString());
      })
      .catch(() => {
        if (alive) setLoaded({ state: "error" });
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [issueId]);
  return loaded;
}

/** 이번 달 장기 사안 목록. 받기 전이나 실패하면 null(화면은 `DEFAULT_LINEUP`을 쓴다) */
export function useIssueLineup(): Lineup | null {
  const [lineup, setLineup] = useState<Lineup | null>(null);
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    fetch("/api/issues", { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ lineup?: Lineup | null }>) : null))
      .then((json) => {
        if (alive && json?.lineup && Array.isArray(json.lineup.entries)) setLineup(json.lineup);
      })
      .catch(() => {});
    return () => {
      alive = false;
      controller.abort();
    };
  }, []);
  return lineup;
}

/** 목록 순서의 사안들(받기 전에는 기본 목록) */
export function lineupIssues(lineup: Lineup | null): IssueDef[] {
  if (!lineup) return [...DEFAULT_LINEUP];
  return lineup.entries.map((entry) => issueById(entry.id)).filter((row): row is IssueDef => row !== null);
}

/** 이 사안이 이번 달 목록에 든 까닭 — 고정 자리인지, 지난달 연구기관 수로 오른 자리인지 */
function SlotReason({ en, slot, lineup }: { en: boolean; slot: LineupEntry; lineup: Lineup }) {
  const basis = monthLabel(lineup.basisMonth, en);
  let text: string;
  if (slot.slot === "fixed") {
    text = en
      ? "Fixed slot: tracked in annual expert assessments (below)."
      : "고정 자리: 아래 연례 평가 보고서가 다루는 사안이라 달마다 바꾸지 않습니다.";
  } else if (slot.how === "ranked") {
    const orgs = slot.orgs.slice(0, 8).join(", ");
    const more = slot.orgs.length > 8 ? (en ? ` and ${slot.orgs.length - 8} more` : ` 외 ${slot.orgs.length - 8}곳`) : "";
    text = en
      ? `This month's slot: covered by ${slot.sources} research institutes in ${basis} (${slot.items} pieces), the most among the other candidates. ${orgs}${more}.`
      : `이번 달 자리: ${basis}에 연구기관 ${slot.sources}곳이 다뤘습니다(글 ${slot.items}건). 나머지 후보 중 가장 많습니다. ${orgs}${more}.`;
  } else {
    text = en
      ? `This month's slot: ${basis} was not fully collected, so the slot follows the default order until it is.`
      : `이번 달 자리: ${basis} 자료를 다 모으지 못해, 다 모일 때까지 기본 순서로 채웠습니다.`;
  }
  return (
    <p className="mt-1 text-micro leading-relaxed" style={{ color: FAINT }}>
      {text}
    </p>
  );
}

function monthLabel(month: string, en: boolean): string {
  if (!/^\d{4}-\d{2}$/.test(month)) return en ? "Date unknown" : "날짜 미상";
  const [y, m] = month.split("-");
  return en ? `${y}-${m}` : `${y}년 ${Number(m)}월`;
}

/** 머리 — 장기 사안 표지, 사안 이름, 범위, 쌓인 양, 이번 달 자리, 왜 이 사안인가 */
export function IssueHead({ en, issue, lineup, loaded }: { en: boolean; issue: IssueDef; lineup: Lineup | null; loaded: IssueLoaded }) {
  const slot = lineup?.entries.find((entry) => entry.id === issue.id) ?? null;
  return (
    <>
      <p className="font-mono text-micro uppercase tracking-[0.16em]" style={{ color: FAINT }}>
        {en ? "Long-running issue" : "장기 사안"}
      </p>
      <h1 className="mt-1.5 font-parchment text-[1.45rem] font-bold leading-[1.25]" style={{ color: INK }}>
        {en ? issue.en : issue.ko}
      </h1>
      <p className="mt-1 text-meta" style={{ color: MUTED }}>
        {en ? issue.scopeEn : issue.scopeKo}
      </p>
      {loaded.state === "ok" ? <Coverage en={en} report={loaded.report} /> : null}
      {slot && lineup ? <SlotReason en={en} slot={slot} lineup={lineup} /> : null}
      <Basis en={en} issue={issue} />
    </>
  );
}

/** 자료를 받기 전·못 받았을 때 본문 자리에 두는 한 줄. 받았으면 null */
export function IssueStatus({ en, loaded }: { en: boolean; loaded: IssueLoaded }) {
  if (loaded.state === "ok") return null;
  if (loaded.state === "missing") {
    return (
      <p className="mt-4 border border-dashed px-3 py-2 text-meta" style={{ borderColor: RULE, color: MUTED }}>
        {en
          ? "Collection for long-running issues has not started yet. Material will appear after the first run."
          : "장기 사안 자료 모으기가 아직 시작되지 않았습니다. 첫 수집이 끝나면 여기에 쌓입니다."}
      </p>
    );
  }
  if (loaded.state === "error") {
    return (
      <p className="mt-4 border border-dashed px-3 py-2 text-meta" style={{ borderColor: RULE, color: MUTED }}>
        {en ? "Could not load the record. Try again shortly." : "자료를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요."}
      </p>
    );
  }
  return (
    <p className="py-8 text-center text-meta" style={{ color: MUTED }}>
      {en ? "Loading the record…" : "쌓인 자료를 불러오는 중입니다."}
    </p>
  );
}

/** 「지난번 이후」 — 새로 모인 자료와 새 갈래를 한 문단으로. 원문 목록은 접어 둔다 */
export function IssueSince({ en, issue, report, seenBefore }: { en: boolean; issue: IssueDef; report: IssueReport; seenBefore: string | null }) {
  const newThreads = (issue.threads ?? []).filter((t) => report.freshThreads.includes(t.id));
  const change = changeProse({
    en,
    seenBefore,
    fresh: report.fresh.rows,
    newThreads: newThreads.map((t) => (en ? t.en : t.ko)),
    emerging: report.emerging,
    nameOf: (row) => sourceName(row, en),
  });
  return (
    <section className="mt-4 border px-3 py-2" style={{ borderColor: RULE, background: PAPER_HEAD }}>
      <p className="text-micro font-semibold" style={{ color: INK }}>
        {en ? "Since you last looked" : "지난번 이후"}
      </p>
      <p className="mt-1 text-meta leading-relaxed" style={{ color: BODY }}>
        {change.join(" ")}
      </p>
      {report.fresh.rows.length > 0 || report.emerging.state === "ok" ? (
        <Fold en={en} count={report.fresh.rows.length || undefined}>
          {report.fresh.rows.length > 0 ? (
            <ol className="space-y-2.5">
              {report.fresh.rows.slice(0, 12).map((row) => (
                <MaterialRow key={row.id} row={row} en={en} mark={en ? "New" : "새 자료"} />
              ))}
            </ol>
          ) : null}
          {report.fresh.rows.length > 12 ? (
            <p className="mt-1 text-micro" style={{ color: FAINT }}>
              {en ? `${report.fresh.rows.length - 12} more are in the full record below.` : `나머지 ${report.fresh.rows.length - 12}건은 아래 쌓인 자료에 있습니다.`}
            </p>
          ) : null}
          <Emerging en={en} report={report} />
        </Fold>
      ) : null}
    </section>
  );
}

/** 보고서 끝 — 센 숫자(흐름·얽힘)와 달별로 쌓인 원문 */
export function IssueArchive({ en, report }: { en: boolean; report: IssueReport }) {
  const [monthsShown, setMonthsShown] = useState(3);
  useEffect(() => setMonthsShown(3), [report.id]);
  return (
    <>
      <section className="mt-6 border-t pt-3" style={{ borderColor: RULE }}>
        <p className="font-parchment text-[1.02rem] font-bold" style={{ color: INK }}>
          {en ? "Counts behind the report" : "보고서에 쓴 숫자"}
        </p>
        <p className="mt-1 text-micro leading-relaxed" style={{ color: FAINT }}>
          {en ? "Counts of the material we hold. They are not a forecast." : "쌓인 자료를 센 값입니다. 예측이 아닙니다."}
        </p>
        <div className="mt-2">
          <FlowTable en={en} report={report} />
        </div>
        {report.links.length > 0 ? (
          <Fold en={en} label={en ? "Ties to other issues" : "다른 사안과 함께 걸린 자료"} count={report.links.length}>
            <LinkList en={en} report={report} />
          </Fold>
        ) : null}
      </section>
      <Timeline en={en} report={report} monthsShown={monthsShown} onMore={() => setMonthsShown((n) => n + 3)} />
    </>
  );
}

/* ── 머리 ───────────────────────────────────────────────────── */

function Coverage({ en, report }: { en: boolean; report: IssueReport }) {
  const oldest = report.timeline.length > 0 ? report.timeline[report.timeline.length - 1]!.publishedAt : "";
  return (
    <p className="mt-1.5 text-micro" style={{ color: MUTED }}>
      {en
        ? `${report.total} items held${oldest ? ` · since ${formatDay(oldest, true)}` : ""}`
        : `쌓인 자료 ${report.total}건${oldest ? ` · ${formatDay(oldest, false)}부터` : ""}`}
    </p>
  );
}

function Basis({ en, issue }: { en: boolean; issue: IssueDef }) {
  const rows = issue.basis ?? [];
  return (
    <div className="mt-2 text-micro leading-relaxed" style={{ color: MUTED }}>
      <span className="font-semibold" style={{ color: INK }}>
        {en ? "Why this issue: " : "왜 이 사안인가: "}
      </span>
      {rows.length === 0 ? (
        <span>{en ? "no expert source attached yet." : "근거 출처를 아직 붙이지 않았습니다."}</span>
      ) : (
        rows.map((row, i) => (
          <span key={row.url}>
            {i > 0 ? " · " : null}
            <a href={row.url} target="_blank" rel="noopener noreferrer" className="underline decoration-1 underline-offset-2" style={{ color: INK }}>
              {row.label}
            </a>
            {` ${en ? row.noteEn : row.noteKo}`}
          </span>
        ))
      )}
    </div>
  );
}

function Head({ n, label }: { n?: number; label: string }) {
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
    </div>
  );
}

function MaterialRow({ row, en, mark }: { row: IssueMaterial; en: boolean; mark?: string }) {
  const date = row.publishedAt ? formatDay(row.publishedAt, en) : en ? "date unknown" : "날짜 미상";
  const kind = row.kind === "official" ? (en ? "Official" : "공식 문서") : en ? "Research" : "연구기관";
  return (
    <li className="text-meta leading-relaxed" style={{ color: BODY }}>
      <p className="text-micro" style={{ color: FAINT }}>
        {mark ? (
          <span className="mr-1.5 font-semibold" style={{ color: NEW }}>
            {mark}
          </span>
        ) : null}
        {date} · {kind} · {sourceName(row, en)}
      </p>
      <a href={row.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-1 underline-offset-2" style={{ color: INK }}>
        {titleOf(row, en)}
      </a>
      {row.quote ? (
        <p className="mt-0.5 border-l-2 pl-2 text-micro leading-relaxed" style={{ borderColor: RULE, color: MUTED }}>
          {row.kind === "research" ? `“${row.quote}”` : row.quote}
        </p>
      ) : null}
    </li>
  );
}

/** 원문 목록을 접어 두는 칸 */
function Fold({ en, count, label, children }: { en: boolean; count?: number; label?: string; children: React.ReactNode }) {
  const name = label ?? (en ? "Sources" : "근거 자료");
  return (
    <details className="cv-print-hide mt-2">
      <summary className="cursor-pointer text-micro font-semibold" style={{ color: MUTED }}>
        {en ? `${name}${count ? ` (${count})` : ""}` : `${name}${count ? ` ${count}건` : ""}`}
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

function Emerging({ en, report }: { en: boolean; report: IssueReport }) {
  const result = report.emerging;
  if (result.state === "thin") {
    return (
      <p className="mt-3 text-micro" style={{ color: FAINT }}>
        {en
          ? `New-thread candidates need at least ${MIN_BASELINE} earlier items to compare against (now ${result.baseline}).`
          : `새 갈래 후보는 비교할 이전 자료가 ${MIN_BASELINE}건은 있어야 셉니다(지금 ${result.baseline}건).`}
      </p>
    );
  }
  if (result.threads.length === 0) {
    return (
      <p className="mt-3 text-micro" style={{ color: FAINT }}>
        {en ? "No new-thread candidate in the last 30 days." : "최근 30일에 새 갈래 후보는 없습니다."}
      </p>
    );
  }
  return (
    <div className="mt-3 border px-3 py-2" style={{ borderColor: RULE, background: PAPER_HEAD }}>
      <p className="text-micro font-semibold" style={{ color: INK }}>
        {en ? "New-thread candidates · grouped automatically · not reviewed" : "새 갈래 후보 · 자동으로 묶음 · 검수 전"}
      </p>
      <p className="mt-0.5 text-micro" style={{ color: MUTED }}>
        {en
          ? `Words that appeared in the last 30 days, were rare in the 180 days before, and were used by at least ${MIN_THREAD_SOURCES} different publishers.`
          : `최근 30일에 나왔고 그 전 180일에는 거의 없던 말을, 서로 다른 발행처 ${MIN_THREAD_SOURCES}곳 이상이 쓴 경우만 올렸습니다.`}
      </p>
      <ul className="mt-2 space-y-2.5">
        {result.threads.map((thread) => (
          <li key={thread.terms.join("-")}>
            <p className="text-meta font-semibold" style={{ color: NEW }}>
              {thread.terms.join(" · ")}
              <span className="ml-1.5 font-normal text-micro" style={{ color: MUTED }}>
                {en ? `${thread.sourceCount} publishers, ${thread.materials.length} items` : `발행처 ${thread.sourceCount}곳, 자료 ${thread.materials.length}건`}
              </span>
            </p>
            <ul className="mt-0.5 space-y-0.5">
              {thread.materials.slice(0, 4).map((row) => (
                <li key={row.id} className="text-micro" style={{ color: MUTED }}>
                  {sourceName(row, en)} ·{" "}
                  <a href={row.url} target="_blank" rel="noopener noreferrer" className="underline decoration-1 underline-offset-2" style={{ color: BODY }}>
                    {titleOf(row, en)}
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

function LinkList({ en, report }: { en: boolean; report: IssueReport }) {
  return (
    <ul className="space-y-2">
      {report.links.map((link) => {
        const other = issueById(link.issueId);
        const pct = report.recent90 > 0 ? Math.round((link.shared / report.recent90) * 100) : 0;
        return (
          <li key={link.issueId} className="text-meta" style={{ color: BODY }}>
            <p>
              <span className="font-semibold" style={{ color: INK }}>
                {other ? (en ? other.en : other.ko) : link.issueId}
              </span>
              {en ? ` · ${link.shared} shared (${pct}%)` : ` · 함께 걸린 자료 ${link.shared}건(${pct}%)`}
            </p>
            <ul className="mt-0.5 space-y-0.5">
              {link.examples.map((row) => (
                <li key={row.url} className="text-micro" style={{ color: MUTED }}>
                  {sourceName(row, en)} ·{" "}
                  <a href={row.url} target="_blank" rel="noopener noreferrer" className="underline decoration-1 underline-offset-2" style={{ color: BODY }}>
                    {titleOf(row, en)}
                  </a>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

function delta(now: number, before: number, en: boolean): string {
  if (now === before) return en ? "same" : "같음";
  const diff = now - before;
  return en ? `${diff > 0 ? "+" : ""}${diff}` : `${diff > 0 ? "+" : ""}${diff}건`;
}

function FlowTable({ en, report }: { en: boolean; report: IssueReport }) {
  const m = report.momentum;
  return (
    <table className="w-full text-meta" style={{ color: BODY }}>
      <thead>
        <tr className="text-micro" style={{ color: FAINT }}>
          <th className="text-left font-normal">{en ? "Last 30 days" : "최근 30일"}</th>
          <th className="text-right font-normal">{en ? "Now" : "지금"}</th>
          <th className="text-right font-normal">{en ? "30 days before" : "그 전 30일"}</th>
          <th className="text-right font-normal">{en ? "Change" : "변화"}</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>{en ? "Official documents" : "공식 문서"}</td>
          <td className="text-right">{m.recent.official}</td>
          <td className="text-right">{m.prior.official}</td>
          <td className="text-right">{delta(m.recent.official, m.prior.official, en)}</td>
        </tr>
        <tr>
          <td>{en ? "Research pieces" : "연구기관 글"}</td>
          <td className="text-right">{m.recent.research}</td>
          <td className="text-right">{m.prior.research}</td>
          <td className="text-right">{delta(m.recent.research, m.prior.research, en)}</td>
        </tr>
      </tbody>
    </table>
  );
}

/* ── 쌓인 자료 ───────────────────────────────────────────── */

function Timeline({ en, report, monthsShown, onMore }: { en: boolean; report: IssueReport; monthsShown: number; onMore: () => void }) {
  const groups = useMemo(() => groupByMonth(report.timeline), [report.timeline]);
  const countOf = useMemo(() => new Map(report.months.map((m) => [m.month, m.official + m.research])), [report.months]);
  const max = Math.max(1, ...report.months.map((m) => m.official + m.research));
  return (
    <section className="mt-6">
      <Head label={en ? "The record so far" : "쌓인 자료"} />
      {report.months.length > 1 ? (
        <div className="mt-2" aria-label={en ? "Items per month" : "달별 자료 수"}>
          {report.months.slice(0, 12).map((m) => (
            <div key={m.month} className="flex items-center gap-2 text-micro" style={{ color: MUTED }}>
              <span className="w-20 shrink-0">{monthLabel(m.month, en)}</span>
              <span aria-hidden className="h-1.5" style={{ width: `${Math.round(((m.official + m.research) / max) * 60)}%`, background: "#B9A57E" }} />
              <span>{m.official + m.research}</span>
            </div>
          ))}
        </div>
      ) : null}
      {groups.length === 0 ? (
        <p className="mt-2 border border-dashed px-2 py-1 text-micro" style={{ borderColor: RULE, color: MUTED }}>
          {en ? "No material held for this issue yet." : "이 사안에 쌓인 자료가 아직 없습니다."}
        </p>
      ) : (
        groups.slice(0, monthsShown).map((group) => (
          <div key={group.month} className="mt-4">
            <p className="font-mono text-micro uppercase tracking-[0.12em]" style={{ color: FAINT }}>
              {monthLabel(group.month, en)}
              {countOf.get(group.month) ? ` · ${en ? `${countOf.get(group.month)} items` : `${countOf.get(group.month)}건`}` : ""}
            </p>
            <ol className="mt-1.5 space-y-2.5">
              {group.rows.map((row) => (
                <MaterialRow key={row.id} row={row} en={en} />
              ))}
            </ol>
          </div>
        ))
      )}
      {groups.length > monthsShown ? (
        <button type="button" onClick={onMore} className="cv-print-hide mt-3 border px-2 py-0.5 text-micro font-semibold" style={{ borderColor: RULE, color: INK }}>
          {en ? "Earlier months" : "이전 달 더 보기"}
        </button>
      ) : null}
    </section>
  );
}
