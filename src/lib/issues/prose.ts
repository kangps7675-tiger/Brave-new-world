import { josa } from "@/lib/koreanJosa";
import { formatDay } from "@/lib/mobileApp/deepReport";
import { issueMonthLabel, issueSourceName, issueTitleOf } from "./display";
import { MIN_BASELINE, materialTime, type IssueMaterial } from "./materials";
import { issueById, type IssueDef } from "./registry";
import type { IssueReport } from "./report";

/**
 * 모바일 장기 사안 보고서의 줄글 — 쌓인 자료를 센 값과 원문 제목만으로 문장을 만든다.
 *
 * AI가 쓰지 않는다. 숫자·날짜·발행처·제목은 `/api/issues`가 준 값 그대로이고, 문장에는 그 값만 들어간다.
 * 해석(왜 늘었나, 무엇을 뜻하나)은 쓰지 않는다. 그건 맨 위 「짧은 요약」(AI, 근거 번호 달림)과 원문의 몫이다.
 * 한국어는 `koreanProseRules`대로 ~습니다체로 끝내고, 조사는 `josa()`로 고른다.
 */

type Lang = { en: boolean };

function dateOf(
  row: Pick<IssueMaterial, "publishedAt" | "firstSeenAt">,
  en: boolean,
): string {
  return formatDay(row.publishedAt || row.firstSeenAt, en);
}

/** 「CSIS가 2026년 12월 9일 낸 「제목」」 */
function citeKo(row: IssueMaterial): string {
  return `${josa(issueSourceName(row, false), "이/가")} ${dateOf(row, false)} 낸 「${issueTitleOf(row, false)}」`;
}

function citeEn(row: IssueMaterial): string {
  return `“${issueTitleOf(row, true)}” from ${issueSourceName(row, true)} on ${dateOf(row, true)}`;
}

function newestFirst(rows: readonly IssueMaterial[]): IssueMaterial[] {
  return rows.slice().sort((a, b) => materialTime(b) - materialTime(a));
}

/** 01 지난번 이후 바뀐 점 */
export function changesProse(
  input: {
    issue: Pick<IssueDef, "threads">;
    report: IssueReport;
    seenBefore: string | null;
  } & Lang,
): string[] {
  const { issue, report, seenBefore, en } = input;
  const fresh = report.fresh.rows;
  const official = fresh.filter((row) => row.kind === "official").length;
  const research = fresh.length - official;
  const out: string[] = [];

  if (en) {
    out.push(
      seenBefore
        ? `Since your last visit on ${formatDay(seenBefore, true)}, ${fresh.length === 0 ? "no new material has come in" : `${fresh.length} new item${fresh.length === 1 ? " has" : "s have"} come in`}.`
        : `This is your first visit on this device, so this covers the last 7 days, in which ${fresh.length === 0 ? "no new material came in" : `${fresh.length} new item${fresh.length === 1 ? "" : "s"} came in`}.`,
    );
    if (fresh.length > 0) {
      if (official === 0) out.push("All of them are research pieces.");
      else if (research === 0) out.push("All of them are official documents.");
      else
        out.push(
          `${official} ${official === 1 ? "is an official document" : "are official documents"} and ${research} ${research === 1 ? "is a research piece" : "are research pieces"}.`,
        );
      const top = newestFirst(fresh).slice(0, 2);
      out.push(
        top.length === 1
          ? `The latest is ${citeEn(top[0]!)}.`
          : `The latest is ${citeEn(top[0]!)}, and before it ${citeEn(top[1]!)}.`,
      );
    }
  } else {
    out.push(
      seenBefore
        ? `지난번 보신 ${formatDay(seenBefore, false)} 이후 새로 쌓인 자료는 ${fresh.length === 0 ? "없습니다" : `${fresh.length}건입니다`}.`
        : `이 기기에서 처음 여셔서 최근 7일을 기준으로 봅니다. 그사이 새로 쌓인 자료는 ${fresh.length === 0 ? "없습니다" : `${fresh.length}건입니다`}.`,
    );
    if (fresh.length > 0) {
      if (official === 0) out.push("모두 연구기관 글입니다.");
      else if (research === 0) out.push("모두 공식 문서입니다.");
      else
        out.push(
          `공식 문서가 ${official}건, 연구기관 글이 ${research}건입니다.`,
        );
      const top = newestFirst(fresh).slice(0, 2);
      out.push(
        top.length === 1
          ? `가장 최근 자료는 ${citeKo(top[0]!)}입니다.`
          : `가장 최근 자료는 ${citeKo(top[0]!)}이고, 그 앞은 ${citeKo(top[1]!)}입니다.`,
      );
    }
  }

  const added = (issue.threads ?? []).filter((t) =>
    report.freshThreads.includes(t.id),
  );
  if (added.length > 0) {
    out.push(
      en
        ? `A thread we reviewed and added since then: ${added.map((t) => t.en).join(", ")}.`
        : `그사이 사람이 확인해 새로 올린 갈래는 ${added.map((t) => t.ko).join(", ")}입니다.`,
    );
  }

  const emerging = report.emerging;
  if (emerging.state === "thin") {
    out.push(
      en
        ? `New-thread candidates can be counted once there are ${MIN_BASELINE} earlier items to compare against; there are ${emerging.baseline} now.`
        : `새 갈래 후보는 비교할 이전 자료가 ${MIN_BASELINE}건은 있어야 셀 수 있는데, 지금은 ${emerging.baseline}건입니다.`,
    );
  } else if (emerging.threads.length === 0) {
    out.push(
      en
        ? "No new-thread candidate appeared in the last 30 days."
        : "최근 30일에 새 갈래 후보는 없습니다.",
    );
  } else {
    const terms = emerging.threads.map((t) => t.terms.join("·"));
    out.push(
      en
        ? `Words that were rare before and that several publishers started using in the last 30 days form ${emerging.threads.length} new-thread candidate${emerging.threads.length === 1 ? "" : "s"}: ${terms.join(", ")}. They were grouped automatically and have not been reviewed.`
        : `최근 30일에 여러 발행처가 쓰기 시작한, 전에는 드물던 말로 묶은 새 갈래 후보가 ${emerging.threads.length}개 있습니다(${terms.join(", ")}). 자동으로 묶었고 아직 사람이 확인하지 않았습니다.`,
    );
  }
  return out;
}

function trendKo(label: string, now: number, before: number): string {
  if (now === before) return `${label} ${now}건으로 그 전 30일과 같습니다`;
  const diff = Math.abs(now - before);
  return `${label} ${now}건으로 그 전 30일(${before}건)보다 ${diff}건 ${now > before ? "늘었습니다" : "줄었습니다"}`;
}

function trendEn(label: string, now: number, before: number): string {
  if (now === before)
    return `${label} held at ${now}, the same as the 30 days before`;
  return `${label} ${now > before ? "rose" : "fell"} to ${now} from ${before} in the 30 days before`;
}

/** 02 향후 파장: 판단 재료 — 흐름 숫자를 문장으로 */
export function momentumProse(input: { report: IssueReport } & Lang): string[] {
  const m = input.report.momentum;
  const out: string[] = [];
  if (input.en) {
    out.push(
      `Over the last 30 days, ${trendEn("official documents", m.recent.official, m.prior.official)}, and ${trendEn("research pieces", m.recent.research, m.prior.research)}.`,
    );
    if (m.recentSources === 0)
      out.push("No publisher put out material on this issue in that period.");
    else {
      const top = m.topSources[0];
      out.push(
        `${m.recentSources} publisher${m.recentSources === 1 ? "" : "s"} put out material in that period${top ? `, ${top.source} the most with ${top.count}` : ""}.`,
      );
    }
    if (m.newSources.length > 0)
      out.push(
        `${m.newSources.join(", ")} had nothing on this issue in the year before and started publishing on it.`,
      );
  } else {
    out.push(
      `최근 30일 ${trendKo("공식 문서는", m.recent.official, m.prior.official)}. ${trendKo("연구기관 글은", m.recent.research, m.prior.research)}.`,
    );
    if (m.recentSources === 0)
      out.push("이 기간에 이 사안 자료를 낸 발행처는 없습니다.");
    else {
      const top = m.topSources[0];
      out.push(
        top
          ? `이 기간에 자료를 낸 발행처는 ${m.recentSources}곳이고, 가장 많이 낸 곳은 ${top.source}(${top.count}건)입니다.`
          : `이 기간에 자료를 낸 발행처는 ${m.recentSources}곳입니다.`,
      );
    }
    if (m.newSources.length > 0)
      out.push(
        `그 전 1년 동안 이 사안 자료가 없다가 새로 나선 곳은 ${m.newSources.join(", ")}입니다.`,
      );
  }
  return out;
}

/** 03 다른 사안과 얽힘 */
export function linksProse(input: { report: IssueReport } & Lang): string[] {
  const { report, en } = input;
  if (report.recent90 === 0) {
    return [
      en
        ? "There is no material on this issue in the last 90 days, so overlap with other issues cannot be counted."
        : "최근 90일에 이 사안 자료가 없어 다른 사안과 겹치는지 셀 수 없습니다.",
    ];
  }
  if (report.links.length === 0) {
    return [
      en
        ? `None of this issue's ${report.recent90} items in the last 90 days also matched another issue.`
        : `최근 90일 이 사안 자료 ${report.recent90}건 가운데 다른 사안에도 걸린 자료는 없습니다.`,
    ];
  }
  const part = (id: string, shared: number) => {
    const issue = issueById(id);
    const name = issue ? (en ? issue.en : issue.ko) : id;
    const pct = Math.round((shared / report.recent90) * 100);
    return {
      name,
      text: en
        ? `${name} (${shared}, ${pct}%)`
        : `${name} ${shared}건(${pct}%)`,
    };
  };
  const [first, ...rest] = report.links;
  const head = part(first!.issueId, first!.shared);
  const out: string[] = [];
  if (en) {
    out.push(
      `Of this issue's ${report.recent90} items in the last 90 days, the most overlap is with ${head.text}.`,
    );
    if (rest.length > 0)
      out.push(
        `Next come ${rest
          .slice(0, 3)
          .map((l) => part(l.issueId, l.shared).text)
          .join(", ")}.`,
      );
  } else {
    const pct = Math.round((first!.shared / report.recent90) * 100);
    out.push(
      `최근 90일 이 사안 자료 ${report.recent90}건 가운데 ${head.name}에도 걸린 자료가 ${first!.shared}건(${pct}%)으로 가장 많습니다.`,
    );
    if (rest.length > 0)
      out.push(
        `그다음은 ${rest
          .slice(0, 3)
          .map((l) => part(l.issueId, l.shared).text)
          .join(", ")}입니다.`,
      );
  }
  return out;
}

/** 04 쌓인 자료 — 기록의 길이와 달별 흐름 */
export function timelineProse(input: { report: IssueReport } & Lang): string[] {
  const { report, en } = input;
  if (report.total === 0 || report.timeline.length === 0) {
    return [
      en
        ? "No material has been collected for this issue yet."
        : "이 사안에 쌓인 자료가 아직 없습니다.",
    ];
  }
  const oldest = report.timeline[report.timeline.length - 1]!;
  const months = report.months.filter((m) => /^\d{4}-\d{2}$/.test(m.month));
  const out: string[] = [];
  out.push(
    en
      ? `This issue holds ${report.total} items, the earliest dated ${dateOf(oldest, true)}.`
      : `이 사안에는 ${dateOf(oldest, false)} 자료부터 모두 ${report.total}건이 쌓였습니다.`,
  );
  if (months.length > 1) {
    const peak = months.reduce(
      (best, m) =>
        m.official + m.research > best.official + best.research ? m : best,
      months[0]!,
    );
    const latest = months[0]!;
    const peakN = peak.official + peak.research;
    const latestN = latest.official + latest.research;
    if (peak.month === latest.month) {
      out.push(
        en
          ? `The latest month, ${issueMonthLabel(latest.month, true)}, is also the busiest so far with ${latestN}.`
          : `가장 최근 달인 ${issueMonthLabel(latest.month, false)}에 ${latestN}건으로 지금까지 가장 많이 쌓였습니다.`,
      );
    } else {
      out.push(
        en
          ? `The busiest month was ${issueMonthLabel(peak.month, true)} with ${peakN}; the latest month, ${issueMonthLabel(latest.month, true)}, has ${latestN} so far.`
          : `가장 많이 쌓인 달은 ${issueMonthLabel(peak.month, false)}(${peakN}건)이고, 가장 최근 달인 ${issueMonthLabel(latest.month, false)}에는 지금까지 ${latestN}건이 들어왔습니다.`,
      );
    }
  }
  return out;
}
