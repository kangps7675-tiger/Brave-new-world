import type { CountryId, Leader, LeaderMentions } from "./types";
import { recordsFor, type PersonRecord } from "./attribution";

/**
 * 인물 한 명의 정밀 보고서.
 *
 * 화면에 나가는 글은 이 파일에서만 만든다. 규칙으로 조립하고, 자료가 없으면 비운다.
 * 없는 첩보를 채우지 않는다. 확인된 날짜·출처·숫자만 문장으로 엮고,
 * 확인되지 않은 것은 「미확인」 칸에 따로 모은다.
 */

export type Bi = { ko: string; en: string };

const DAY = 86_400_000;
/** 발언·동향·문서를 모아 보는 기간(일) */
export const CONTRAST_DAYS = 30;
/** 갈래마다 모으는 최대 건수. 인물 칸이 보여 주는 수(MAX_RECORDS_PER_KIND)와 맞춰 둔다 */
export const RECORDS_PER_KIND = 6;

const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 2026-12-08 → "12월 8일" / "8 Dec" */
export function shortDay(iso: string, lang: "ko" | "en"): string {
  const time = Date.parse(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  if (!Number.isFinite(time)) return iso;
  const date = new Date(time);
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  return lang === "ko" ? `${month}월 ${day}일` : `${day} ${MONTH_EN[date.getUTCMonth()]}`;
}

/** 받침에 맞춰 조사를 고른다. 한글 이름에만 쓰고, 영문·숫자는 받침 없는 쪽으로 둔다 */
export function josa(word: string, kind: "iga" | "eunneun"): string {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    if (kind === "iga") return jong === 0 ? "가" : "이";
    return jong === 0 ? "는" : "은";
  }
  return kind === "iga" ? "가" : "는";
}

/** 2026-12-08 → "2026년 12월 8일" / "8 Dec 2026". 문장 안에서는 해를 붙인다 */
export function dayFull(iso: string, lang: "ko" | "en"): string {
  const time = Date.parse(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  if (!Number.isFinite(time)) return iso;
  const date = new Date(time);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  return lang === "ko" ? `${year}년 ${month}월 ${day}일` : `${day} ${MONTH_EN[date.getUTCMonth()]} ${year}`;
}

function startOfDay(iso: string): number {
  const time = Date.parse(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  return Number.isFinite(time) ? time : Number.NaN;
}

/**
 * 조직도에서 짝지어 둔 상대국. 새 판단이 아니라 화면 동선을 위한 고정 표다.
 * 한 나라에서 이 나라의 카운터파트로 바로 넘어가기 위한 것이고, 적성 판정이 아니다.
 */
export const COUNTERPART_COUNTRY: Record<CountryId, CountryId> = {
  us: "cn",
  kr: "cn",
  kp: "kr",
  jp: "cn",
  cn: "us",
  ru: "nato",
  ir: "il",
  il: "ir",
  sa: "ir",
  ae: "ir",
  tr: "ir",
  in: "cn",
  uk: "ru",
  fr: "ru",
  de: "ru",
  nato: "ru",
  tw: "cn",
  br: "us",
  ar: "us",
  ve: "us",
  co: "us",
  pk: "in",
  bd: "in",
  lk: "in",
  id: "cn",
  vn: "cn",
  ph: "cn",
  th: "cn",
  by: "ru",
  kz: "ru",
  uz: "ru",
  az: "am",
  am: "az",
  ua: "ru",
  pl: "ru",
  ro: "ru",
  cz: "ru",
  hu: "ru",
  sk: "ru",
  bg: "ru",
  ee: "ru",
  lv: "ru",
  lt: "ru",
  rs: "ru",
  it: "ru",
  es: "ru",
  pt: "ru",
  gr: "tr",
  fi: "ru",
  se: "ru",
  no: "ru",
  dk: "ru",
  is: "ru",
  nl: "ru",
  be: "ru",
  ch: "ru",
  at: "ru",
  ie: "uk",
  lu: "ru",
  hr: "ru",
  si: "ru",
  md: "ru",
  al: "tr",
  ba: "ru",
  mk: "ru",
  me: "ru",
  un: "us",
  iaea: "ir",
  eu: "ru",
  opec: "sa",
  imf: "us",
  imo: "cn",
};

/** 같은 나라에서 같이 일하는 사람. 위 사람 → 같은 파트 → 나머지 순서 */
export function pickPeers(leader: Leader, leaders: readonly Leader[], limit = 4): Leader[] {
  const pool = leaders.filter((row) => row.country === leader.country && row.id !== leader.id && !row.vacant);
  const rank = (row: Leader): number => {
    if (row.id === leader.reportsTo) return 0;
    if (row.role === leader.role) return 1;
    if (row.tier <= 1) return 2;
    return 3;
  };
  return [...pool].sort((a, b) => rank(a) - rank(b) || a.tier - b.tier).slice(0, limit);
}

/** 상대국에서 같은 역할을 먼저 고른다. 없으면 그 나라 윗줄에서 고른다 */
export function pickCounterparts(leader: Leader, leaders: readonly Leader[], country: CountryId, limit = 3): Leader[] {
  const pool = leaders.filter((row) => row.country === country && !row.vacant);
  const rank = (row: Leader): number => {
    if (row.role === leader.role) return 0;
    if (row.tier === 0) return 1;
    if (row.tier === 1) return 2;
    return 3;
  };
  return [...pool].sort((a, b) => rank(a) - rank(b) || a.tier - b.tier).slice(0, limit);
}

export type PersonDossier = {
  headline: Bi[];
  unverified: Bi[];
  /** 이 사람이 직접 한 것으로 가려낸 기록. 발언·동향·문서 */
  records: { statement: PersonRecord[]; activity: PersonRecord[]; document: PersonRecord[] };
  change: { rows: { label: Bi; value: Bi }[]; note: Bi; former: Leader | null };
  peers: Leader[];
  counterpart: { country: CountryId; leaders: Leader[]; latest: Map<string, string | null> } | null;
};

export type BuildDossierInput = {
  leader: Leader;
  mentions: LeaderMentions | null;
  leaders: readonly Leader[];
  mentionLookup?: (leaderId: string) => LeaderMentions | null;
  /** 속보·공식문서를 받았는지. 못 받았으면 "잡히지 않았다"고 쓰지 않는다 */
  feedState?: "loading" | "ok" | "failed";
  now: number;
};

export function buildPersonDossier(input: BuildDossierInput): PersonDossier {
  const { leader, mentions, leaders, now } = input;
  const feedState = input.feedState ?? "ok";
  const nameEn = leader.nameEn;

  const cutoff = now - CONTRAST_DAYS * DAY;
  const recent = (mentions?.mentions ?? []).filter((mention) => {
    const time = Date.parse(mention.item.at);
    return Number.isFinite(time) && time >= cutoff;
  });
  const records = recordsFor(recent, leader, RECORDS_PER_KIND);
  const recordCount = records.statement.length + records.activity.length + records.document.length;
  const latestRecord = [...records.statement, ...records.activity, ...records.document].sort(
    (x, y) => Date.parse(y.at) - Date.parse(x.at),
  )[0] ?? null;

  // ── 결론 ─────────────────────────────────────────
  const headline: Bi[] = [];

  const changeDate = (() => {
    if (leader.update && now - startOfDay(leader.update.date) <= 180 * DAY) return "update" as const;
    if (now - startOfDay(leader.since) <= 180 * DAY) return "new" as const;
    if (leader.pending) return "pending" as const;
    return null;
  })();

  if (changeDate === "new" && !leader.vacant) {
    const prev = leader.predecessor;
    headline.push({
      ko: `${dayFull(leader.since, "ko")} 취임${prev ? `. 전임 ${prev.nameKo}${josa(prev.nameKo, "eunneun")} ${dayFull(prev.endedAt, "ko")}에 자리를 떠났다${prev.reasonKo ? `(${prev.reasonKo})` : ""}` : ""}.`,
      en: `Took office ${dayFull(leader.since, "en")}${prev ? `. Succeeded ${prev.nameEn}, who left on ${dayFull(prev.endedAt, "en")}${prev.reasonEn ? ` (${prev.reasonEn})` : ""}` : ""}.`,
    });
  } else if (changeDate === "update" && leader.update) {
    headline.push({
      ko: `${dayFull(leader.update.date, "ko")}, ${leader.update.ko}`,
      en: `${dayFull(leader.update.date, "en")}: ${leader.update.en}`,
    });
  } else if (changeDate === "pending" && leader.pending) {
    headline.push({
      ko: `후임으로 ${leader.pending.nameKo}${josa(leader.pending.nameKo, "iga")} 지명됐다. 아직 취임하지 않았다.`,
      en: `${leader.pending.nameEn} has been named as successor and has not taken office yet.`,
    });
  }

  if (recordCount > 0 && latestRecord) {
    const partsKo = [
      records.statement.length > 0 ? `발언 ${records.statement.length}건` : null,
      records.activity.length > 0 ? `동향 ${records.activity.length}건` : null,
      records.document.length > 0 ? `문서 ${records.document.length}건` : null,
    ].filter(Boolean);
    const partsEn = [
      records.statement.length > 0 ? `${records.statement.length} statement${records.statement.length === 1 ? "" : "s"}` : null,
      records.activity.length > 0 ? `${records.activity.length} activity report${records.activity.length === 1 ? "" : "s"}` : null,
      records.document.length > 0 ? `${records.document.length} document${records.document.length === 1 ? "" : "s"}` : null,
    ].filter(Boolean);
    headline.push({
      ko: `최근 ${CONTRAST_DAYS}일 안에 이 사람이 직접 한 것으로 확인된 기록은 ${partsKo.join(", ")}이다. 마지막은 ${shortDay(latestRecord.at, "ko")} ${latestRecord.source}다.`,
      en: `In the last ${CONTRAST_DAYS} days this person's own words and actions on record: ${partsEn.join(", ")}. Latest: ${latestRecord.source}, ${shortDay(latestRecord.at, "en")}.`,
    });
  } else if (feedState === "failed") {
    headline.push({
      ko: "속보·공식문서를 받지 못해 최근 발언·동향·문서는 확인하지 못했다.",
      en: "News and official documents did not load, so recent statements, activity and documents are unchecked.",
    });
  } else if (feedState === "loading") {
    headline.push({
      ko: "속보·공식문서를 받는 중이다. 이 칸은 받은 뒤에 채워진다.",
      en: "News and official documents are still loading. This fills in when they arrive.",
    });
  } else {
    headline.push({
      ko: `최근 ${CONTRAST_DAYS}일 안에 이 사람 본인의 발언·동향·문서로 확인된 기록이 없다. 이름만 언급된 기사는 넣지 않았다.`,
      en: `No statement, activity or document by ${nameEn} is confirmed in the last ${CONTRAST_DAYS} days. Articles that only mention the name are not counted.`,
    });
  }

  if (headline.length < 2) {
    headline.push({
      ko: `${leader.titleKo}. ${leader.summaryKo}`,
      en: `${leader.titleEn}. ${leader.summaryEn}`,
    });
  }

  // ── 미확인 ───────────────────────────────────────
  const unverified: Bi[] = [];
  if (recordCount === 0) {
    unverified.push(
      feedState === "ok"
        ? {
            ko: `이 사람이 직접 한 발언·동향·문서는 확인된 것이 없다. 새 문서나 보도가 나오면 이 칸을 고친다.`,
            en: `No statement, activity or document by this person is confirmed. This page is updated when one appears.`,
          }
        : feedState === "loading"
          ? {
              ko: "속보·공식문서를 받는 중이라 발언·동향 유무는 아직 모른다.",
              en: "News and official documents are still loading, so whether this person has spoken or acted is not yet known.",
            }
          : {
              ko: "속보·공식문서를 받지 못해 발언·동향 유무를 확인하지 못했다.",
              en: "News and official documents did not load, so whether this person has spoken or acted is unchecked.",
            },
    );
  } else if (records.document.some((row) => row.byMinistry)) {
    unverified.push({
      ko: "「부처 발표」 표시가 붙은 문서는 이 사람이 서명했는지 확인되지 않았다. 주무부처가 낸 발표라서 싣는다.",
      en: "Items marked as ministry releases are not confirmed as signed by this person. They are listed because the person's ministry issued them.",
    });
  }
  if (leader.pending) {
    unverified.push(
      leader.pending.hearingAt
        ? {
            ko: `후임 ${leader.pending.nameKo}${josa(leader.pending.nameKo, "iga")} 언제 취임하는지는 확인되지 않았다(마지막 확인 ${dayFull(leader.pending.hearingAt, "ko")}).`,
            en: `When ${leader.pending.nameEn} takes office is not confirmed (last checked ${dayFull(leader.pending.hearingAt, "en")}).`,
          }
        : {
            ko: `후임 ${leader.pending.nameKo}의 취임 시점은 공개되지 않았다.`,
            en: `No date has been published for nominee ${leader.pending.nameEn} to take office.`,
          },
    );
  } else if (leader.vacant) {
    unverified.push({
      ko: "직무대행 이름은 공개되지 않았다. 이 자리에서 나오는 발언은 아직 확인되지 않는다.",
      en: "No acting chief has been named, so no statement can be attributed to the post.",
    });
  } else if (leader.acting) {
    unverified.push({
      ko: "직무대행 신분이다. 정식 임명 여부는 확인되지 않았다.",
      en: "Serving in an acting capacity. Permanent appointment is unconfirmed.",
    });
  }
  if (leader.watch) {
    unverified.push({
      ko: `확인 대기: ${dayFull(leader.watch.date, "ko")} ${leader.watch.ko}`,
      en: `Pending: ${dayFull(leader.watch.date, "en")} ${leader.watch.en}`,
    });
  }

  // ── 직전 인사 대비 ────────────────────────────────
  const former =
    leader.predecessor != null
      ? leaders.find(
          (row) =>
            row.country === leader.country &&
            row.id !== leader.id &&
            (row.nameKo === leader.predecessor!.nameKo || row.nameEn === leader.predecessor!.nameEn),
        ) ?? null
      : null;

  const boss = leader.reportsTo ? leaders.find((row) => row.id === leader.reportsTo) ?? null : null;
  const changeRows: { label: Bi; value: Bi }[] = [];
  if (leader.predecessor) {
    changeRows.push({
      label: { ko: "전임", en: "Predecessor" },
      value: {
        ko: `${leader.predecessor.nameKo} · ${dayFull(leader.predecessor.endedAt, "ko")} 퇴임 · ${leader.predecessor.reasonKo ?? "사유 미공개"}`,
        en: `${leader.predecessor.nameEn} · left ${dayFull(leader.predecessor.endedAt, "en")} · ${leader.predecessor.reasonEn ?? "reason not published"}`,
      },
    });
  }
  changeRows.push({
    label: { ko: "취임", en: "In office" },
    value: {
      ko: `${dayFull(leader.since, "ko")}${leader.acting ? " (직무대행)" : ""}`,
      en: `${dayFull(leader.since, "en")}${leader.acting ? " (acting)" : ""}`,
    },
  });
  changeRows.push({
    label: { ko: "조직 위치", en: "In the chain" },
    value: boss
      ? { ko: `${boss.nameKo} 아래`, en: `Under ${boss.nameEn}` }
      : { ko: "보고 라인의 맨 위", en: "Top of the reporting line" },
  });
  if (leader.update) {
    changeRows.push({
      label: { ko: "역할 변동", en: "Role change" },
      value: {
        ko: `${dayFull(leader.update.date, "ko")} ${leader.update.ko}`,
        en: `${dayFull(leader.update.date, "en")} ${leader.update.en}`,
      },
    });
  }
  if (former) {
    changeRows.push({
      label: { ko: "전임자 근황", en: "Where the predecessor is now" },
      value: {
        ko: `조직도에 남아 있다. 지금 ${former.titleKo}.`,
        en: `Still on the org chart as ${former.titleEn}.`,
      },
    });
  }

  const changeNote: Bi = leader.predecessor
    ? {
        ko: "노선이나 성향이 어떻게 달라졌는지는 두 사람의 공개 발언과 문서가 쌓여야 확인된다. 지금 확인된 것은 자리, 날짜, 퇴임 사유까지다.",
        en: "Whether the line shifted is only knowable from both people's published words. What is confirmed here is the post, the dates and the reason for the change.",
      }
    : {
        ko: "조직도에 이 자리의 전임자 기록이 없어 비교를 붙이지 않았다.",
        en: "No predecessor is recorded for this post on the org chart, so there is nothing to compare.",
      };

  // ── 연결 인물 ────────────────────────────────────
  const peers = pickPeers(leader, leaders);
  const counterpartCountry = COUNTERPART_COUNTRY[leader.country];
  const counterpartLeaders = counterpartCountry ? pickCounterparts(leader, leaders, counterpartCountry) : [];
  const latestMap = new Map<string, string | null>();
  for (const row of counterpartLeaders) latestMap.set(row.id, input.mentionLookup?.(row.id)?.latestAt ?? null);

  return {
    headline,
    unverified: unverified.slice(0, 3),
    records,
    change: { rows: changeRows, note: changeNote, former },
    peers,
    counterpart:
      counterpartCountry && counterpartLeaders.length > 0
        ? { country: counterpartCountry, leaders: counterpartLeaders, latest: latestMap }
        : null,
  };
}
