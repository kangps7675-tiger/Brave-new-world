import type { CountryId, Leader, LeaderMentions, LeadershipFeedItem } from "./types";
import {
  AIRSPACE_BOX,
  EXERCISE_ACTORS,
  STRIKE_PLACES,
  type CountrySignals,
  type SignalState,
} from "./signals";

/**
 * 인물 한 명의 정밀 보고서.
 *
 * 화면에 나가는 글은 이 파일에서만 만든다. 규칙으로 조립하고, 자료가 없으면 비운다.
 * 없는 첩보를 채우지 않는다. 확인된 날짜·출처·숫자만 문장으로 엮고,
 * 확인되지 않은 것은 「미확인」 칸에 따로 모은다.
 */

export type Bi = { ko: string; en: string };

const DAY = 86_400_000;
/** 발언과 움직임을 맞춰 보는 기간(일) */
export const CONTRAST_DAYS = 30;
/** 말과 움직임이 "같은 시기"라고 보는 폭(일) */
const OVERLAP_DAYS = 3;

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

export type DossierActionKind = "aircraft" | "exercise" | "strike" | "drone";

export type DossierAction = {
  id: string;
  kind: DossierActionKind;
  /** 확인된 날. 지금 잡힌 군용기는 null */
  at: string | null;
  title: Bi;
  meta: Bi;
  url?: string;
};

export type DossierStatement = {
  id: string;
  kind: "doc" | "news";
  at: string;
  source: string;
  title: string;
  url: string;
};

export type ContrastStatus = "aligned" | "apart" | "statement-only" | "action-only" | "none";

export type PersonDossier = {
  headline: Bi[];
  unverified: Bi[];
  statements: DossierStatement[];
  actions: DossierAction[];
  contrast: { status: ContrastStatus; verdict: Bi; statementCount: number; actionCount: number; overlapAt: string | null };
  change: { rows: { label: Bi; value: Bi }[]; note: Bi; former: Leader | null };
  peers: Leader[];
  counterpart: { country: CountryId; leaders: Leader[]; latest: Map<string, string | null> } | null;
};

function statementOf(mention: LeaderMentions["mentions"][number]): DossierStatement {
  const item: LeadershipFeedItem = mention.item;
  return { id: `${item.kind}-${item.id}`, kind: item.kind, at: item.at, source: item.source, title: item.title, url: item.url };
}

/** 물리 움직임을 화면 문구로 바꾼다. 잡힌 것만 넣는다 */
export function actionsFromSignals(signals: CountrySignals | null): DossierAction[] {
  if (!signals) return [];
  const actions: DossierAction[] = [];

  if (signals.aircraft && signals.aircraft.total > 0) {
    actions.push({
      id: "aircraft-now",
      kind: "aircraft",
      at: signals.fetchedAt,
      title: {
        ko: `이 나라 영공·주변에서 군용기 ${signals.aircraft.total}대가 ADS-B로 잡힌다`,
        en: `${signals.aircraft.total} military aircraft on ADS-B in or near this country's airspace`,
      },
      meta: {
        ko: `핵심 작전 기종 ${signals.aircraft.core}대 · ${shortDay(signals.fetchedAt, "ko")} ${new Date(signals.fetchedAt).toISOString().slice(11, 16)} UTC`,
        en: `${signals.aircraft.core} core operational aircraft · ${shortDay(signals.fetchedAt, "en")} ${new Date(signals.fetchedAt).toISOString().slice(11, 16)} UTC`,
      },
    });
  }

  for (const exercise of signals.exercises.slice(0, 2)) {
    const at = exercise.startsAt ?? exercise.announcedAt ?? exercise.endsAt ?? null;
    const actors = exercise.actors.map((actor) => (actor === "rok" ? "한국" : actor === "us" ? "미국" : actor === "jp" ? "일본" : actor === "cn" ? "중국" : actor === "ru" ? "러시아" : actor === "ir" ? "이란" : actor === "nato" ? "NATO" : actor === "nk" ? "북한" : actor === "tw" ? "대만" : actor)).join("·");
    const actorsEn = exercise.actors.map((actor) => (actor === "rok" ? "ROK" : actor.toUpperCase())).join("·");
    actions.push({
      id: `exercise-${exercise.id}`,
      kind: "exercise",
      at,
      title: { ko: exercise.title, en: exercise.title },
      meta: {
        ko: `${actors} 훈련 · ${at ? shortDay(at, "ko") : "날짜 미상"}${exercise.locationLabel ? ` · ${exercise.locationLabel}` : ""}`,
        en: `${actorsEn} exercise · ${at ? shortDay(at, "en") : "date unknown"}${exercise.locationLabel ? ` · ${exercise.locationLabel}` : ""}`,
      },
      url: exercise.sources.find((source) => source.url)?.url,
    });
  }

  for (const strike of signals.strikes.slice(0, 2)) {
    const place = strike.incident.place ?? strike.incident.region ?? "";
    actions.push({
      id: `strike-${strike.incident.id}`,
      kind: "strike",
      at: strike.incident.occurredAt,
      title: {
        ko: `해상 피격 신고${place ? ` · ${place}` : ""}`,
        en: `Maritime attack report${place ? ` · ${place}` : ""}`,
      },
      meta: {
        ko: `UKMTO 경보 · ${shortDay(strike.incident.occurredAt, "ko")}`,
        en: `UKMTO warning · ${shortDay(strike.incident.occurredAt, "en")}`,
      },
      url: "/strikes",
    });
  }

  if (signals.drone) {
    const night = signals.drone;
    const partsKo = [night.launched != null ? `발사 ${night.launched}대` : null, night.shotDown != null ? `격추 ${night.shotDown}대` : null].filter(Boolean);
    const partsEn = [night.launched != null ? `${night.launched} launched` : null, night.shotDown != null ? `${night.shotDown} downed` : null].filter(Boolean);
    actions.push({
      id: `drone-${night.day}`,
      kind: "drone",
      at: `${night.day}T23:59:00Z`,
      title: {
        ko: `우크라이나 야간 공격 ${partsKo.length > 0 ? partsKo.join(" · ") : "규모 미공개"}`,
        en: `Ukraine overnight attack${partsEn.length > 0 ? `: ${partsEn.join(", ")}` : ""}`,
      },
      meta: {
        ko: `mapa.ua 공식 발표 · ${shortDay(night.day, "ko")} 밤`,
        en: `mapa.ua official count · night of ${shortDay(night.day, "en")}`,
      },
    });
  }

  return actions;
}

function actionDate(action: DossierAction, now: number): number {
  if (!action.at) return now;
  const time = Date.parse(action.at);
  return Number.isFinite(time) ? time : Number.NaN;
}

function overlapOf(statements: readonly DossierStatement[], actions: readonly DossierAction[], now: number): string | null {
  for (const statement of statements) {
    const when = startOfDay(statement.at);
    if (!Number.isFinite(when)) continue;
    for (const action of actions) {
      const at = actionDate(action, now);
      if (!Number.isFinite(at)) continue;
      if (Math.abs(at - when) <= OVERLAP_DAYS * DAY) return statement.at;
    }
  }
  return null;
}

export type BuildDossierInput = {
  leader: Leader;
  mentions: LeaderMentions | null;
  leaders: readonly Leader[];
  mentionLookup?: (leaderId: string) => LeaderMentions | null;
  signals: CountrySignals | null;
  signalState: SignalState;
  /** 속보·공식문서를 받았는지. 못 받았으면 "잡히지 않았다"고 쓰지 않는다 */
  feedState?: "loading" | "ok" | "failed";
  now: number;
};

export function buildPersonDossier(input: BuildDossierInput): PersonDossier {
  const { leader, mentions, leaders, signals, signalState, now } = input;
  const feedState = input.feedState ?? "ok";
  const nameEn = leader.nameEn;

  const cutoff = now - CONTRAST_DAYS * DAY;
  const recent = (mentions?.mentions ?? []).filter((mention) => {
    const time = Date.parse(mention.item.at);
    return Number.isFinite(time) && time >= cutoff;
  });
  const statements = recent.slice(0, 3).map(statementOf);
  const actions = actionsFromSignals(signals);
  const docCount = recent.filter((mention) => mention.item.kind === "doc").length;
  const newsCount = recent.filter((mention) => mention.item.kind === "news").length;
  const latest = recent[0]?.item ?? null;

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

  if (recent.length > 0 && latest) {
    const countedKo = [docCount > 0 ? `공식 문서 ${docCount}건` : null, `보도 ${newsCount}건`].filter(Boolean).join(", ");
    const countedEn = [docCount > 0 ? `${docCount} official document${docCount === 1 ? "" : "s"}` : null, `${newsCount} news item${newsCount === 1 ? "" : "s"}`]
      .filter(Boolean)
      .join(" and ");
    headline.push({
      ko: `최근 ${CONTRAST_DAYS}일 안에 ${countedKo}에 이름이 나왔다. 마지막은 ${shortDay(latest.at, "ko")} ${latest.source}다.`,
      en: `Named in ${countedEn} in the last ${CONTRAST_DAYS} days. Latest: ${latest.source}, ${shortDay(latest.at, "en")}.`,
    });
  } else if (feedState === "failed") {
    headline.push({
      ko: "속보·공식문서를 받지 못해 최근 언급은 확인하지 못했다.",
      en: "News and official documents did not load, so recent mentions are unchecked.",
    });
  } else if (feedState === "loading") {
    headline.push({
      ko: "속보·공식문서를 받는 중이다. 이 칸은 받은 뒤에 채워진다.",
      en: "News and official documents are still loading. This fills in when they arrive.",
    });
  } else {
    headline.push({
      ko: `최근 ${CONTRAST_DAYS}일 안에 속보·공식문서에서 이 이름이나 직책이 잡히지 않았다.`,
      en: `No news item or official document in the last ${CONTRAST_DAYS} days names ${nameEn} or the post.`,
    });
  }

  const actionPartsKo: string[] = [];
  const actionPartsEn: string[] = [];
  if (signals) {
    if (signals.exercises.length > 0) {
      actionPartsKo.push(`군사훈련 ${signals.exercises.length}건`);
      actionPartsEn.push(`${signals.exercises.length} exercise${signals.exercises.length === 1 ? "" : "s"}`);
    }
    if (signals.strikes.length > 0) {
      actionPartsKo.push(`해상 피격 ${signals.strikes.length}건`);
      actionPartsEn.push(`${signals.strikes.length} maritime attack report${signals.strikes.length === 1 ? "" : "s"}`);
    }
    if (signals.aircraft && signals.aircraft.total > 0) {
      actionPartsKo.push(`지금 군용기 ${signals.aircraft.total}대`);
      actionPartsEn.push(`${signals.aircraft.total} military aircraft now`);
    }
    if (signals.drone) {
      actionPartsKo.push(`${shortDay(signals.drone.day, "ko")} 밤 야간 공격`);
      actionPartsEn.push(`overnight attack on ${shortDay(signals.drone.day, "en")}`);
    }
  }
  const datedPartsKo = actionPartsKo.filter((part) => !part.startsWith("지금"));
  const datedPartsEn = actionPartsEn.filter((part) => !part.endsWith("now"));
  const airNowKo = actionPartsKo.find((part) => part.startsWith("지금"));
  const airNowEn = actionPartsEn.find((part) => part.endsWith("now"));
  if (datedPartsKo.length > 0) {
    headline.push({
      ko: `최근 ${CONTRAST_DAYS}일 물리 움직임은 ${datedPartsKo.join(", ")}이다${airNowKo ? `. ${airNowKo}다` : ""}.`,
      en: `Physical movement in the last ${CONTRAST_DAYS} days: ${datedPartsEn.join(", ")}${airNowEn ? `. ${airNowEn}` : ""}.`,
    });
  } else if (airNowKo) {
    headline.push({
      ko: `지금 이 나라 영공·주변에서 군용기 ${signals?.aircraft?.total ?? 0}대가 ADS-B로 잡힌다.`,
      en: `${signals?.aircraft?.total ?? 0} military aircraft are on ADS-B in or near this country's airspace right now.`,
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
  if (recent.length === 0) {
    unverified.push(
      feedState === "ok"
        ? {
            ko: `이 사람이 직접 한 발언은 확인된 것이 없다. 새 문서나 보도가 나오면 이 칸을 고친다.`,
            en: `Nothing this person said is confirmed from a primary source. This page is updated when one appears.`,
          }
        : feedState === "loading"
          ? {
              ko: "속보·공식문서를 받는 중이라 발언 유무는 아직 모른다.",
              en: "News and official documents are still loading, so whether this person has spoken is not yet known.",
            }
          : {
              ko: "속보·공식문서를 받지 못해 발언 유무를 확인하지 못했다.",
              en: "News and official documents did not load, so whether this person has spoken is unchecked.",
            },
    );
  }
  if (signalState === "failed") {
    unverified.push({
      ko: "군사·해상 동향을 받지 못해 물리 움직임은 확인하지 못했다.",
      en: "Military and maritime feeds did not load, so physical movement is unchecked.",
    });
  } else if (signalState === "ok" && actions.length === 0) {
    const tracked = Boolean(AIRSPACE_BOX[leader.country] || EXERCISE_ACTORS[leader.country] || STRIKE_PLACES[leader.country]);
    unverified.push(
      tracked
        ? {
            ko: `이 나라의 군사·해상 움직임이 잡히지 않아 말과 대조할 움직임이 없다(${CONTRAST_DAYS}일 기준).`,
            en: `No movement tied to this country showed up in the feeds we track, so there is nothing to set against the words (${CONTRAST_DAYS} days).`,
          }
        : {
            ko: "이 나라를 다루는 군사·해상 자료가 아직 사이트에 없다. 움직임은 대조하지 못했다.",
            en: "We do not yet track military or maritime data for this country, so its movement is not compared.",
          },
    );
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

  // ── 말과 행동 대조 ────────────────────────────────
  const overlapAt = overlapOf(statements, actions, now);
  let status: ContrastStatus;
  if (statements.length > 0 && actions.length > 0) status = overlapAt ? "aligned" : "apart";
  else if (statements.length > 0) status = "statement-only";
  else if (actions.length > 0) status = "action-only";
  else status = "none";

  const verdict: Bi =
    status === "aligned"
      ? {
          ko: `발언·문서와 물리 움직임이 ${shortDay(overlapAt ?? "", "ko")} 무렵 겹친다. 어느 쪽이 먼저였는지는 위 날짜를 보면 된다.`,
          en: `Words and movement overlap around ${shortDay(overlapAt ?? "", "en")}. The dates above show which came first.`,
        }
      : status === "apart"
        ? {
            ko: "말과 움직임이 모두 잡히지만 시기가 겹치지 않는다. 발언 뒤에 움직임이 따라왔는지는 확인되지 않았다.",
            en: "Both are on record, but the dates do not line up. Whether movement followed the words is unconfirmed.",
          }
        : status === "statement-only"
          ? {
              ko: `발언·문서는 있으나, 최근 ${CONTRAST_DAYS}일 안에 이 나라가 얽힌 물리 움직임은 자료에 없다. 말만 있고 움직임은 확인되지 않은 상태다.`,
              en: `Words are on record, but no physical movement tied to this country appears in the last ${CONTRAST_DAYS} days. Words without confirmed movement.`,
            }
          : status === "action-only"
            ? {
                ko: `물리 움직임은 잡히지만, 이 사람 이름이 나온 발언·문서는 최근 ${CONTRAST_DAYS}일 안에 없다. 움직임만 있고 설명은 확인되지 않은 상태다.`,
                en: `Movement is on record, but nothing in the last ${CONTRAST_DAYS} days names this person. Movement without a stated explanation.`,
              }
            : {
                ko: `최근 ${CONTRAST_DAYS}일 안에 대조할 발언도 움직임도 없다.`,
                en: `Nothing to compare in the last ${CONTRAST_DAYS} days.`,
              };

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
    statements,
    actions,
    contrast: { status, verdict, statementCount: statements.length, actionCount: actions.length, overlapAt },
    change: { rows: changeRows, note: changeNote, former },
    peers,
    counterpart:
      counterpartCountry && counterpartLeaders.length > 0
        ? { country: counterpartCountry, leaders: counterpartLeaders, latest: latestMap }
        : null,
  };
}
