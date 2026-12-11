import { josa } from "@/lib/koreanJosa";
import { formatDay } from "@/lib/mobileApp/deepReport";
import type { EmergingResult, IssueMaterial, IssueMomentum } from "./materials";
import type { IssueLink } from "./report";

/**
 * 장기 사안 보고서의 줄글 — 쌓인 자료를 센 값과 원문 제목만으로 짓는 문장(AI 아님).
 *
 * 보고서는 목록이 아니라 문단으로 읽히게 한다. 숫자·날짜·발행처는 자료에서 센 그대로 쓰고,
 * 평가나 예측은 넣지 않는다. 원문 목록은 화면에서 「근거 자료」로 접어 둔다.
 */

type Named = Pick<IssueMaterial, "kind" | "source" | "sourceId" | "title" | "titleKo" | "publishedAt">;

function titleOf(row: Pick<IssueMaterial, "title" | "titleKo">, en: boolean): string {
  return !en && row.titleKo ? row.titleKo : row.title;
}

/** 이름 목록을 문장 안에 넣을 꼴로. 셋을 넘으면 「외 N곳」 */
function joinNames(names: readonly string[], en: boolean, max = 3): string {
  const head = names.slice(0, max);
  const rest = names.length - head.length;
  if (en) {
    if (rest > 0) return `${head.join(", ")} and ${rest} more`;
    if (head.length <= 1) return head.join("");
    return `${head.slice(0, -1).join(", ")} and ${head.at(-1)}`;
  }
  return rest > 0 ? `${head.join("·")} 외 ${rest}곳` : head.join("·");
}

/** 「지난번 이후 바뀐 점」 문단 */
export function changeProse(input: {
  en: boolean;
  /** 지난번 방문 시각. 없으면 최근 7일 기준 */
  seenBefore: string | null;
  fresh: readonly Named[];
  /** 이 사이 사람이 붙인 갈래 이름 */
  newThreads: readonly string[];
  emerging: EmergingResult;
  nameOf: (row: Named) => string;
}): string[] {
  const { en, fresh } = input;
  const out: string[] = [];
  const when = input.seenBefore ? formatDay(input.seenBefore, en) : null;

  if (fresh.length === 0) {
    out.push(
      en
        ? when
          ? `Nothing new has come in since your last visit on ${when}.`
          : "Nothing new has come in over the last 7 days."
        : when
          ? `지난번 보신 ${when} 이후 새로 쌓인 자료는 없습니다.`
          : "최근 7일 동안 새로 쌓인 자료는 없습니다.",
    );
  } else {
    const official = fresh.filter((row) => row.kind === "official").length;
    const research = fresh.length - official;
    const split = en
      ? [official ? `${official} official document${official > 1 ? "s" : ""}` : "", research ? `${research} research piece${research > 1 ? "s" : ""}` : ""].filter(Boolean).join(" and ")
      : [official ? `공식 문서 ${official}건` : "", research ? `연구기관 글 ${research}건` : ""].filter(Boolean).join(", ");
    out.push(
      en
        ? `${when ? `Since your last visit on ${when}` : "Over the last 7 days"}, ${fresh.length} new item${fresh.length > 1 ? "s have" : " has"} come in: ${split}.`
        : `${when ? `지난번 보신 ${when} 이후` : "처음 여셔서 최근 7일을 보면"} 자료 ${fresh.length}건이 새로 쌓였습니다. ${split}입니다.`,
    );

    const counts = new Map<string, number>();
    for (const row of fresh) {
      const name = input.nameOf(row);
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (ranked.length > 1 && ranked[0]![1] > 1) {
      const [name, n] = ranked[0]!;
      out.push(en ? `${name} published the most, with ${n}.` : `${name}의 글이 ${n}건으로 가장 많습니다.`);
    }

    const latest = fresh[0]!;
    const day = latest.publishedAt ? formatDay(latest.publishedAt, en) : null;
    out.push(
      en
        ? `The latest is ${input.nameOf(latest)}'s "${titleOf(latest, en)}"${day ? ` (${day})` : ""}.`
        : `가장 최근 것은 ${day ? `${day}에 나온 ` : ""}${input.nameOf(latest)}의 「${titleOf(latest, en)}」입니다.`,
    );
  }

  if (input.newThreads.length > 0) {
    const names = joinNames(input.newThreads.map((t) => (en ? `"${t}"` : `「${t}」`)), en);
    out.push(en ? `In that time we added ${names} as a new thread to follow.` : `그사이 ${josa(names, "을/를")} 새 갈래로 붙였습니다.`);
  }

  if (input.emerging.state === "ok" && input.emerging.threads.length > 0) {
    const top = input.emerging.threads[0]!;
    const words = top.terms.slice(0, 3).join(en ? ", " : "·");
    const more = input.emerging.threads.length - 1;
    out.push(
      en
        ? `Words that were rare before and appeared in the last 30 days include "${words}", used by ${top.sourceCount} publishers. This grouping is automatic and has not been reviewed${more > 0 ? `; ${more} more candidate${more > 1 ? "s are" : " is"} in the sources below` : ""}.`
        : `최근 30일에는 전에 거의 없던 말 ${josa(`「${words}」`, "이/가")} 발행처 ${top.sourceCount}곳의 글에 나왔습니다. 자동으로 묶은 후보라 아직 검수하지 않았습니다${more > 0 ? `. 다른 후보 ${more}개는 아래 근거 자료에 있습니다` : ""}.`,
    );
  }
  return out;
}

/** 「다른 사안과 얽힘」 문단 */
export function linksProse(input: { en: boolean; links: readonly IssueLink[]; recent90: number; nameOf: (issueId: string) => string }): string[] {
  const { en, links, recent90 } = input;
  if (links.length === 0 || recent90 === 0) {
    return [en ? "In the last 90 days no item here also matched another issue." : "최근 90일에는 다른 사안에 함께 걸린 자료가 없습니다."];
  }
  const parts = links.slice(0, 3).map((link) => {
    const pct = Math.round((link.shared / recent90) * 100);
    const name = input.nameOf(link.issueId);
    return en ? `${link.shared} (${pct}%) also match ${name}` : `${link.shared}건(${pct}%)은 ${name}에도`;
  });
  const out: string[] = [];
  if (en) {
    out.push(`Of the ${recent90} items here in the last 90 days, ${joinNames(parts, en, 3)}.`);
  } else {
    const body = parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(", ")}, ${parts.at(-1)!}`;
    out.push(`최근 90일 이 사안 자료 ${recent90}건 가운데 ${body} 함께 걸렸습니다.`);
  }
  const top = links[0]!;
  const ex = top.examples[0];
  if (ex) {
    out.push(
      en
        ? `One shared piece is "${titleOf(ex, en)}" from ${ex.source}.`
        : `함께 걸린 글로는 ${ex.source}의 「${titleOf(ex, en)}」 같은 것이 있습니다.`,
    );
  }
  out.push(
    en
      ? "A shared item only means one piece mentions both issues. It does not show that one causes the other."
      : "함께 걸렸다는 것은 한 글이 두 사안을 같이 다뤘다는 뜻이고, 한쪽이 다른 쪽을 움직인다는 증거는 아닙니다.",
  );
  return out;
}

function flowKo(now: number, before: number): string {
  if (now === before) return "그 전 30일과 같고";
  return `그 전 30일(${before}건)보다 ${Math.abs(now - before)}건 ${now > before ? "늘었고" : "줄었고"}`;
}

function flowEn(now: number, before: number): string {
  if (now === before) return "the same as";
  return `${Math.abs(now - before)} ${now > before ? "more than" : "fewer than"}`;
}

/** 「향후 파장: 판단 재료」 문단(자료 흐름만. 예측 없음) */
export function aftermathProse(m: IssueMomentum, en: boolean): string[] {
  const out: string[] = [];
  const r = m.recent;
  const p = m.prior;
  if (r.official + r.research + p.official + p.research === 0) {
    return [en ? "No material on this issue came in over the last 60 days, so there is no flow to compare." : "최근 60일 동안 이 사안 자료가 없어서 흐름을 비교할 수 없습니다."];
  }
  out.push(
    en
      ? `In the last 30 days ${r.research} research pieces came in, ${flowEn(r.research, p.research)} the 30 days before (${p.research}), along with ${r.official} official documents against ${p.official}.`
      : `최근 30일 연구기관 글은 ${r.research}건으로 ${flowKo(r.research, p.research)}, 공식 문서는 ${r.official}건(그 전 ${p.official}건)입니다.`,
  );
  if (m.recentSources > 0) {
    const top = m.topSources.slice(0, 3).map((s) => (en ? `${s.source} (${s.count})` : `${s.source} ${s.count}건`));
    if (en) {
      out.push(`${m.recentSources} publishers wrote on it in that time${top.length ? `, most of all ${joinNames(top, en)}` : ""}.`);
    } else {
      out.push(top.length ? `이 기간 자료를 낸 곳은 ${m.recentSources}곳이고, 많이 낸 곳은 ${top.join(", ")}입니다.` : `이 기간 자료를 낸 곳은 ${m.recentSources}곳입니다.`);
    }
  }
  if (m.newSources.length > 0) {
    const names = joinNames(m.newSources, en);
    out.push(
      en
        ? `${names} had published nothing on this issue in the year before and have now started to.`
        : `그 전 1년 동안 이 사안을 다루지 않던 ${names}도 새로 글을 냈습니다.`,
    );
  }
  out.push(
    en
      ? "Counts also move when we add or lose a source, so a rise is a reason to read more, not proof that the issue grew."
      : "수집처가 늘거나 줄어도 건수가 움직이니, 늘었다는 숫자는 더 읽어 볼 신호일 뿐 사안이 커졌다는 증거는 아닙니다.",
  );
  return out;
}
