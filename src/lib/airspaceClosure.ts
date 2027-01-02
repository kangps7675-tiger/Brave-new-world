/**
 * 공역 폐쇄 «보도» 탐지 — 순수 함수(React·네트워크 없음).
 *
 * 공역 폐쇄는 그 나라가 NOTAM으로 선언한다. 우리는 NOTAM 원문을 모으지 않으므로(무료 전 세계 NOTAM 원천이 없다)
 * 속보 제목·요약에 「○○가 공역을 닫았다」가 적힌 것을 잡아 «폐쇄 보도»라고만 적는다.
 *
 * 지키는 것
 *  - 나라가 폐쇄 표현 바로 앞뒤에 붙어 있을 때만 그 나라로 본다. 글에 나온 나라를 다 붙이지 않는다.
 *  - 「닫을 수 있다·닫겠다고 위협」 같은 가정·예고와 폐쇄 해제 계획은 폐쇄 보도가 아니다.
 *  - 특정 항공사·국적기만 막은 경우는 `restricted`(일부 제한)이고, 다시 연 보도는 `reopened`다.
 *  - 보도가 사실이라는 뜻이 아니다. 판정(확인·유력)은 기존 규칙이 센다.
 */

import { nonCoordCountryIso2s } from "@/lib/dossier/nonCoordEvidence";

export type AirspaceClosureKind = "closed" | "restricted" | "reopened";

export type AirspaceClosureReport = {
  kind: AirspaceClosureKind;
  /** 폐쇄·제한·재개방의 주체로 읽은 나라(ISO2) */
  countries: string[];
  /** 잡힌 표현 */
  phrase: string;
};

/** 가정·예고·부인 — 이 낱말이 표현 앞에 붙으면 폐쇄 보도가 아니다 */
const HYPOTHETICAL_RE =
  /\b(?:could|may|might|would|will consider|considers?|considering|weighs?|weighing|threat(?:en)?s?|threatened|warns?|warned|plans? to|planning to|to consider|denies|denied|no plans?|not (?:close|closing)|rumou?rs?|if)\b|가능성|검토|위협|경고|계획|부인|없다고|할 수 있/i;

/** 특정 상대만 막는 표현 — 전면 폐쇄가 아니다 */
const RESTRICTED_RE =
  /\b(?:to (?:\w+ )?(?:airlines?|carriers?|aircraft|flights?|planes?|jets?)|partial(?:ly)?|parts? of|portions? of|some|limited|restrict\w*|ban(?:s|ned)?|bar(?:s|red)?|prohibit\w*)\b|일부|부분|제한|금지/i;

/** 전면 폐쇄를 분명히 하는 꼬리 — 「to all flights」는 일부 제한이 아니다 */
const FULL_CLOSE_RE = /\bto (?:all|every|any)\b|\ball (?:flights|traffic|aircraft)\b|전면|모든 (?:항공|비행)/i;

/** 「airspace of X closed」 꼴 */
const AIRSPACE_OF_CLOSED_RE =
  /\bairspace\s+of\s+(?:the\s+)?[A-Za-z][A-Za-z.\- ]{2,28}?\s+(?:is\s+|was\s+|remains\s+|now\s+)?(?:closed|shut)\b/gi;

/** 특정 상대를 공역에서 막는 꼴(「bans EU airlines from its airspace」) — 늘 일부 제한이다 */
const BAN_FROM_RE =
  /\b(?:bans?|bars?|barred|prohibits?|blocks?|denies?)\b[^.;:]{0,48}\b(?:from|access to|to)\s+(?:its\s+|the\s+)?(?:national\s+)?airspace\b/g;

/** 폐쇄 표현 바로 뒤에 붙어 «해제»를 뜻하는 말 */
const LIFTED_AFTER_RE = /^\s*(?:해제|풀려|풀렸|재개|lifted|lifts|ends?|ended|rescinded)/i;

const REOPEN_RE =
  /\b(?:re-?open(?:s|ed|ing)?|resum(?:es|ed|ing) (?:flights|air traffic)|lift(?:s|ed)? (?:the )?(?:airspace )?(?:closure|ban)|airspace (?:is )?(?:back )?open)\b|재개방|다시 열|영공 개방|공역 개방|폐쇄 해제/i;

/** 닫는 동사 + 공역 — 나라 이름이 앞(주어)에 오는 꼴 */
const CLOSE_AFTER_RE =
  /\b(?:clos(?:es|ed|ing)|shut(?:s|ting)?(?: down)?|seal(?:s|ed|ing) off)\s+(?:its\s+|the\s+|all\s+)?(?:national\s+|entire\s+|whole\s+)?(?:airspace|skies)\b/gi;

/** `airspace closed` 꼴 — 나라가 `X airspace`·`airspace of X`로 앞뒤에 붙는 꼴 */
const AIRSPACE_CLOSED_RE =
  /\b(?:airspace\s+(?:closure|shut ?down)|(?:airspace\s+)?(?:is|was|remains?|remained|now|still)\s+(?:fully\s+|completely\s+)?(?:closed|shut)|airspace\s+(?:closed|shut))\b/gi;

const KO_CLOSE_RE = /(?:영공|공역)(?:을|이|은|는)?\s*(?:전면\s*)?(?:폐쇄|봉쇄|차단)|(?:영공|공역)\s*폐쇄/g;

const NAMED_BEFORE = 48;

function collect(text: string, pattern: RegExp): Array<{ start: number; end: number; phrase: string }> {
  // g 플래그가 없는 정규식으로 exec를 돌리면 끝나지 않는다 — 늘 새 g 정규식으로 복사해 matchAll로 읽는다
  const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
  const out: Array<{ start: number; end: number; phrase: string }> = [];
  for (const m of text.matchAll(re)) {
    if (!m[0]) continue;
    out.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, phrase: m[0] });
  }
  return out;
}

type Hit = { start: number; end: number; phrase: string; own: boolean };

/** 폐쇄 표현의 주체 나라 — 표현 바로 앞에서 가장 가까운 나라(`nonCoordCountryIso2s`는 글 순서로 돌려준다). 표현 안에 나라가 든 꼴은 그 나라 */
function subjectOf(source: string, hit: Hit): string | null {
  if (hit.own) return nonCoordCountryIso2s(hit.phrase)[0] ?? null;
  const before = nonCoordCountryIso2s(source.slice(Math.max(0, hit.start - NAMED_BEFORE), hit.start));
  // 앞 조각이 다른 문장·절이면 끊는다(「Israel strikes Iran; Iraq closes airspace」는 Iraq만)
  const clause = source.slice(Math.max(0, hit.start - NAMED_BEFORE), hit.start).split(/[;:—–]|\.\s/).pop() ?? "";
  const inClause = nonCoordCountryIso2s(clause);
  if (inClause.length > 0) return inClause[inClause.length - 1]!;
  return before.length > 0 ? before[before.length - 1]! : null;
}

/** 제목(+요약) 한 건에서 공역 폐쇄 보도를 찾는다. 나라가 폐쇄 표현 가까이에 없으면 null */
export function detectAirspaceClosureReport(title: string, summary?: string | null): AirspaceClosureReport | null {
  const text = `${title ?? ""}`.replace(/\s+/g, " ").trim();
  if (!text) return null;
  // 제목 표현을 우선 보고, 제목에 없으면 요약 첫 문장까지만 본다(본문 전체를 읽지 않는다)
  const candidates = [text];
  const lead = (summary ?? "").replace(/\s+/g, " ").trim().split(/(?<=[.!?。])\s/)[0];
  if (lead) candidates.push(lead.slice(0, 240));

  for (const source of candidates) {
    const hits: Hit[] = [
      ...collect(source, CLOSE_AFTER_RE).map((h) => ({ ...h, own: false })),
      ...collect(source, AIRSPACE_CLOSED_RE).map((h) => ({ ...h, own: false })),
      ...collect(source, AIRSPACE_OF_CLOSED_RE).map((h) => ({ ...h, own: true })),
      ...collect(source, KO_CLOSE_RE).map((h) => ({ ...h, own: false })),
    ];
    const reopenHits = collect(source, REOPEN_RE);
    const airspaceWord = /airspace|skies|영공|공역/i.test(source);

    for (const hit of collect(source, BAN_FROM_RE)) {
      if (HYPOTHETICAL_RE.test(source.slice(Math.max(0, hit.start - 28), hit.start))) continue;
      // 막는 주체는 동사 앞의 나라(「Russia bans …」)다. 막힌 쪽(EU)은 주체가 아니다
      const subject = subjectOf(source, { ...hit, own: false, end: hit.start + 5 });
      if (subject) return { kind: "restricted", countries: [subject], phrase: hit.phrase };
    }

    for (const hit of hits) {
      const before = source.slice(Math.max(0, hit.start - 28), hit.start);
      if (HYPOTHETICAL_RE.test(before)) continue;
      const subject = subjectOf(source, hit);
      if (!subject) continue;
      const tail = source.slice(hit.end, hit.end + 40);
      // 「영공 폐쇄 해제」·「airspace closure lifted」처럼 바로 뒤에 해제가 붙으면 폐쇄가 아니라 재개방이다
      if (LIFTED_AFTER_RE.test(source.slice(hit.end, hit.end + 14)) || REOPEN_RE.test(source.slice(hit.end, hit.end + 14))) {
        return { kind: "reopened", countries: [subject], phrase: `${hit.phrase}${source.slice(hit.end, hit.end + 14)}`.trim() };
      }
      const kind: AirspaceClosureKind =
        !FULL_CLOSE_RE.test(tail) && RESTRICTED_RE.test(`${tail} ${before}`) ? "restricted" : "closed";
      return { kind, countries: [subject], phrase: hit.phrase };
    }

    if (reopenHits.length > 0 && airspaceWord && hits.length === 0) {
      const hit = reopenHits[0]!;
      const subject = subjectOf(source, { ...hit, own: false });
      if (subject && !HYPOTHETICAL_RE.test(source.slice(Math.max(0, hit.start - 24), hit.start))) {
        return { kind: "reopened", countries: [subject], phrase: hit.phrase };
      }
    }
  }
  return null;
}

export type AirspaceClosureNewsRow = {
  id: string;
  title: string;
  source: string;
  link: string;
  pubDate: string;
  summary?: string;
};

export type AirspaceClosureHit = AirspaceClosureReport & {
  id: string;
  title: string;
  source: string;
  link: string;
  at: number;
};

/** 뉴스 목록에서 폐쇄 보도를 골라 나라별 최신 한 건씩 돌려준다(24시간 안) */
export function airspaceClosureHits(
  pool: readonly AirspaceClosureNewsRow[],
  nowMs: number,
  windowHours = 24,
): AirspaceClosureHit[] {
  const best = new Map<string, AirspaceClosureHit>();
  for (const row of pool) {
    const at = Date.parse(row.pubDate);
    if (!Number.isFinite(at) || nowMs - at > windowHours * 3_600_000 || at > nowMs + 3_600_000) continue;
    const report = detectAirspaceClosureReport(row.title, row.summary);
    if (!report || !row.link) continue;
    for (const code of report.countries) {
      const key = `${code}:${report.kind}`;
      const prev = best.get(key);
      if (!prev || at > prev.at) {
        best.set(key, { ...report, countries: [code], id: row.id, title: row.title, source: row.source, link: row.link, at });
      }
    }
  }
  return [...best.values()].sort((a, b) => b.at - a.at);
}
