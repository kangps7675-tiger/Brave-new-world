import { MAJOR_SCHEDULES } from "@/data/majorSchedules";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { schedulePhase } from "@/lib/majorSchedule";
import type { NewsTheater } from "@/lib/news/types";
import { macroDocMatchesMarket } from "@/lib/officialDocs/macroAgencies";
import { classifyTopic, matchKeywordIds, matchMarketFallback, matchMarketSignal, matchesCountry, signalTheaterIds, theaterSubjectsPresent } from "@/lib/polymarket/keywords";
import { daysUntil } from "@/lib/polymarket/markets";
import { questionPolarity } from "@/lib/polymarket/polarity";
import { detectGap } from "@/lib/polymarket/gap";
import type {
  AxisStatus,
  EvidenceWhalePost,
  EvidenceContext,
  EvidenceDocItem,
  EvidenceNewsItem,
  EvidenceSignalDay,
  OfficialAxis,
  PhysicalAxis,
  PolymarketEvidencePayload,
  PolymarketMarket,
  PolymarketTopic,
  PressAxis,
} from "@/lib/polymarket/types";

/**
 * 세 축 근거와 결론.
 *
 * 확률만 보여 주면 시장 참여자의 기분을 옮기는 화면이 된다. 그래서 같은 질문을
 * 공식 일정·문서, 전선·물리 지표, 최근 48시간 보도 흐름에 견준다. 셋 중 값이 없는 축은
 * 비워 두고 "근거 없음"으로 적는다. 확률이 움직인 방향과 지표가 가리키는 쪽이 같으면
 * 같다고, 어긋나면 어긋난다고 쓴다. 매매를 권하는 문장은 넣지 않는다.
 */

const DOC_WINDOW_DAYS = 14;
const PHYSICAL_WINDOW_DAYS = 7;
const PRESS_WINDOW_HOURS = 48;
/** 보고서 창에 그대로 싣는 보도 건수 — 건수만 적고 접어 두지 않는다 */
export const PRESS_LIST_LIMIT = 6;
const TREND_FLAT_PCT = 15;
const MOVE_FLOOR = 0.02;

type MarketLike = Pick<PolymarketMarket, "id" | "question" | "keywordIds" | "theater" | "endDate"> & {
  subjectIds: string[];
  /** 질문에 실제로 나온 주체 — 있으면 자료 매칭의 기준이 된다 */
  entityIds?: string[];
  /** 없으면 keywordIds에서 행위어만 골라 쓴다 */
  actionIds?: string[];
  /** 없으면 질문에서 다시 가린다 */
  topic?: PolymarketTopic;
};

export type EvidenceMarketInput = MarketLike & { change24h: number | null; probability: number | null };

/**
 * 근거 API 쿼리 — 화면이 넘긴 값을 그대로 받되, 빠졌는지와 «0»을 구분한다.
 * 예전에는 `Number(null)`이 0이 되어 p가 없는 요청이 «확률 0%»로 결론에 적혔다.
 */
export type EvidenceQuery = {
  id: string;
  question: string;
  title: string;
  tags: string;
  lang: LabelLanguage;
  endDate: string | null;
  /** 넘어오지 않았으면 null — 서버가 Gamma에서 다시 찾는다 */
  probability: number | null;
  change24h: number | null;
};

function numberParam(raw: string | null): number | null {
  if (raw == null || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export function probabilityParam(raw: string | null): number | null {
  const value = numberParam(raw);
  if (value == null) return null;
  return Math.min(1, Math.max(0, value));
}

export function changeParam(raw: string | null): number | null {
  const value = numberParam(raw);
  if (value == null) return null;
  return Math.min(1, Math.max(-1, value));
}

export function parseEvidenceQuery(searchParams: URLSearchParams): EvidenceQuery {
  const endRaw = (searchParams.get("endDate") ?? "").trim();
  return {
    id: (searchParams.get("id") ?? "").trim(),
    question: searchParams.get("q") ?? "",
    title: searchParams.get("title") ?? "",
    tags: searchParams.get("tags") ?? "",
    lang: searchParams.get("lang") === "en" ? "en" : "ko",
    endDate: Number.isFinite(Date.parse(endRaw)) ? new Date(endRaw).toISOString() : null,
    probability: probabilityParam(searchParams.get("p")),
    change24h: changeParam(searchParams.get("c")),
  };
}

function isoDate(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function pctLabel(value: number): string {
  const pct = value * 100;
  return `${pct.toFixed(1).replace(/\.0$/, "")}%`;
}

function ppLabel(value: number): string {
  const pct = Math.abs(value) * 100;
  if (pct < 0.1) return "";
  return `${pct.toFixed(pct >= 10 ? 1 : 2).replace(/\.?0+$/, "")}%p`;
}

/** 질문 방향은 polarity 모듈 한 곳에서 정한다 — gap과 같은 기준을 쓰려고 */
export { questionPolarity } from "@/lib/polymarket/polarity";

function docText(doc: EvidenceDocItem): string {
  return `${doc.title} ${doc.titleKo ?? ""} ${doc.summary} ${doc.summaryKo}`;
}

function newsText(item: EvidenceNewsItem): string {
  return `${item.title} ${item.titleKo ?? ""} ${item.summary}`;
}

/**
 * 보도 후보로 놓고 볼 기사인지.
 *
 * 무대가 같으면 본다. 무대가 다르면, 기사에 그 무대 주체가 하나도 없을 때만 본다 —
 * 여러 무대가 섮인 기사는 뉴스 스트림이 엉뚝한 무대로 분류해 두기 때문이다.
 * 어느 쪽이든 실제로 붙일지는 주체·사안 매칭이 따로 정한다.
 */
function pressCandidate(item: EvidenceNewsItem, theater: NewsTheater | null): boolean {
  if (item.theater === theater) return true;
  return !theaterSubjectsPresent(newsText(item), item.theater);
}

/** 매칭에 넘길 시장 모양 — 주제가 없으면 질문에서 가린다 */
function signalMarketOf(
  market: Pick<MarketLike, "keywordIds" | "subjectIds" | "topic"> & { question?: string; entityIds?: string[] },
) {
  return {
    ids: market.keywordIds,
    subjectIds: market.subjectIds,
    entityIds: market.entityIds,
    topic: market.topic ?? (market.question ? classifyTopic([market.question]) : undefined),
  };
}

/**
 * 최근 14일 안에서 마켓의 주체와 사안이 둘 다 맞는 공식문서만 센다.
 * 주체만 겹치는 문서(`이란`이 들어간 일반 외교 단신)는 붙이지 않는다.
 *
 * 거시 시장(금리·물가·경기·에너지)은 나라·행위자 사전에 걸리지 않아 이 규칙만으로는 0건이 된다.
 * 그래서 같은 지역의 1차 기관 문서(연준·EIA·ECB·일본은행)를 사안으로 맞대는 길을 함께 본다
 * (`macroDocMatchesMarket`) — "Fed rate cut" 질문에 FOMC 성명이, "ECB rate cut" 질문에는 ECB 결정이 붙고
 * 다른 나라 중앙은행 문서는 붙지 않는다.
 *
 * `fallbackWhenEmpty`를 켜면 정확히 맞는 문서가 0건일 때만 같은 주체·무대까지 넓혀 다시 센다.
 * 넓혀 센 사실은 `match: "fallback"`으로 남겨 화면이 구분해 적는다.
 */
export function officialDocsReviewed(
  market: Pick<MarketLike, "keywordIds" | "subjectIds" | "topic"> & { question?: string; entityIds?: string[] },
  docs: EvidenceDocItem[],
  now: number,
  fallbackWhenEmpty = true,
): { docs: EvidenceDocItem[]; match: "strict" | "fallback" | "none" } {
  const since = isoDate(now - DOC_WINDOW_DAYS * 86_400_000);
  const signalMarket = signalMarketOf(market);
  const inWindow = docs.filter((doc) => doc.publishedAt >= since);
  const byDate = (a: EvidenceDocItem, b: EvidenceDocItem) => (a.publishedAt < b.publishedAt ? 1 : -1);
  const strict = inWindow
    .filter(
      (doc) =>
        matchMarketSignal(docText(doc), signalMarket).ok ||
        macroDocMatchesMarket(market.question ?? "", { url: doc.url, title: docText(doc) }),
    )
    .sort(byDate);
  if (strict.length > 0 || !fallbackWhenEmpty) {
    return { docs: strict, match: strict.length > 0 ? "strict" : "none" };
  }
  const loose = inWindow.filter((doc) => matchMarketFallback(docText(doc), signalMarket).ok).sort(byDate);
  return { docs: loose, match: loose.length > 0 ? "fallback" : "none" };
}

export function officialDocsFor(
  market: Pick<MarketLike, "keywordIds" | "subjectIds" | "topic"> & { question?: string; entityIds?: string[] },
  docs: EvidenceDocItem[],
  now: number,
): EvidenceDocItem[] {
  // 목록의 「근거」 칸은 넓히지 않는다 — 정확히 맞은 건수만 센다
  return officialDocsReviewed(market, docs, now, false).docs;
}

export function buildOfficialAxis(market: MarketLike, ctx: EvidenceContext, now: number): OfficialAxis {
  const reviewed = officialDocsReviewed(market, ctx.docs, now);
  const matched = reviewed.docs;
  const closeDate = market.endDate ? market.endDate.slice(0, 10) : null;
  const upcoming = MAJOR_SCHEDULES.filter((row) => {
    if (schedulePhase(row, now) !== "upcoming") return false;
    if (!matchesCountry(market.subjectIds, row.countryKo, row.countryEn)) return false;
    const daysAway = daysUntil(`${row.start}T00:00:00Z`, now);
    return daysAway != null && daysAway <= 365;
  })
    .map((row) => ({
      labelKo: row.titleKo,
      labelEn: row.titleEn,
      start: row.start,
      daysAway: daysUntil(`${row.start}T00:00:00Z`, now) ?? 0,
      sourceUrl: row.sourceUrl,
    }))
    .sort((a, b) => a.daysAway - b.daysAway)
    .slice(0, 2);

  const status: AxisStatus =
    ctx.docsFailed && ctx.docs.length === 0 ? "none" : matched.length >= 3 ? "ok" : matched.length > 0 ? "thin" : "none";
  // 넓혀 센 문서는 정확히 맞은 것과 같은 무게로 부르지 않는다
  const matchedStatus: AxisStatus = reviewed.match === "fallback" ? (matched.length > 0 ? "thin" : "none") : status;

  return {
    status: upcoming.length > 0 && matchedStatus === "none" ? "thin" : matchedStatus,
    match: reviewed.match,
    closeDate,
    daysToClose: daysUntil(market.endDate, now),
    docCount: matched.length,
    docWindowDays: DOC_WINDOW_DAYS,
    docs: matched.slice(0, 3).map((doc) => ({
      title: doc.title,
      titleKo: doc.titleKo,
      url: doc.url,
      publishedAt: doc.publishedAt,
      issuerId: doc.issuerId,
    })),
    upcoming,
  };
}

/** 같은 날 같은 무대 행이 둘(russia-ukraine·ukraine)이면 큰 쪽만 쓴다 — 두 번 세지 않는다. */
function dailyMentions(rows: EvidenceSignalDay[], theaterIds: string[]): Map<string, EvidenceSignalDay> {
  const byDate = new Map<string, EvidenceSignalDay>();
  for (const row of rows) {
    if (!theaterIds.includes(row.theater)) continue;
    const prev = byDate.get(row.date);
    if (!prev || row.mentions > prev.mentions) byDate.set(row.date, row);
  }
  return byDate;
}

export function buildPhysicalAxis(
  market: Pick<MarketLike, "theater">,
  ctx: EvidenceContext,
  now: number,
): PhysicalAxis {
  const theater: NewsTheater | null = market.theater;
  const theaterIds = signalTheaterIds(theater);
  const today = isoDate(now);
  const since = isoDate(now - PHYSICAL_WINDOW_DAYS * 86_400_000);
  const rows = ctx.signals.filter((row) => row.date >= since && row.date <= today);
  const daily = dailyMentions(rows, theaterIds);

  const base: PhysicalAxis = {
    status: "none",
    theater,
    windowDays: PHYSICAL_WINDOW_DAYS,
    days: daily.size,
    mentions: null,
    mentionsLast3d: null,
    mentionsPrevDays: null,
    changePct: null,
    fireCount: null,
    telegramCount: null,
    firmsFires: null,
    trend: "none",
  };
  if (!theater || theaterIds.length === 0) return base;

  const dates = Array.from(daily.keys()).sort();
  const last3Cut = isoDate(now - 2 * 86_400_000);
  const last3 = dates.filter((d) => d >= last3Cut);
  const prev = dates.filter((d) => d < last3Cut);

  const sum = (list: string[], key: "mentions" | "fireCount" | "telegramCount") =>
    list.reduce((acc, d) => acc + (daily.get(d)?.[key] ?? 0), 0);

  const mentionsLast3d = last3.length > 0 ? sum(last3, "mentions") : null;
  const mentionsPrev = prev.length > 0 ? sum(prev, "mentions") : null;

  let changePct: number | null = null;
  if (mentionsLast3d != null && mentionsPrev != null && mentionsPrev > 0) {
    const perDayLast = mentionsLast3d / Math.max(1, last3.length);
    const perDayPrev = mentionsPrev / prev.length;
    changePct = Math.round(((perDayLast - perDayPrev) / perDayPrev) * 1000) / 10;
  }

  const firms = theaterIds.reduce((acc, id) => acc + (ctx.firmsByTheater[id] ?? 0), 0);
  const trend: PhysicalAxis["trend"] =
    dates.length === 0
      ? "none"
      : changePct == null
        ? "flat"
        : changePct >= TREND_FLAT_PCT
          ? "rising"
          : changePct <= -TREND_FLAT_PCT
            ? "easing"
            : "flat";

  return {
    ...base,
    status: ctx.signalsFailed && ctx.signals.length === 0 ? "none" : dates.length >= 4 ? "ok" : dates.length > 0 ? "thin" : "none",
    mentions: dates.length > 0 ? sum(dates, "mentions") : null,
    mentionsLast3d,
    mentionsPrevDays: mentionsPrev,
    changePct,
    fireCount: dates.length > 0 ? sum(dates, "fireCount") : null,
    telegramCount: dates.length > 0 ? sum(dates, "telegramCount") : null,
    firmsFires: ctx.firmsByTheater && Object.keys(ctx.firmsByTheater).length > 0 ? firms : null,
    trend,
  };
}

const DIPLOMACY_ACTIONS = new Set(["ceasefire", "talks", "summit", "peace-deal", "agreement", "join", "reopen"]);
const ESCALATION_ACTIONS = new Set([
  "strike", "attack", "invade", "blockade", "sanctions", "closure", "airspace",
  "missile", "drone", "troops", "drill", "regime-fall", "military-action", "nuclear",
]);

export function buildPressAxis(market: MarketLike, ctx: EvidenceContext, now: number): PressAxis {
  const since = now - PRESS_WINDOW_HOURS * 3_600_000;
  const signalMarket = signalMarketOf(market);
  const inWindow = ctx.news.filter((item) => {
    const ts = Date.parse(item.at);
    return Number.isFinite(ts) && ts >= since && ts <= now + 3_600_000 && pressCandidate(item, market.theater);
  });
  const review = (check: "strict" | "fallback") =>
    inWindow
      .map((item) => {
        const text = newsText(item);
        const ok = check === "strict" ? matchMarketSignal(text, signalMarket).ok : matchMarketFallback(text, signalMarket).ok;
        return { item, ok, hits: matchKeywordIds(text) };
      })
      .filter((row) => row.ok);

  // 정확히 맞는 보도가 있으면 그대로 센다. 0건일 때만 같은 무대·주체까지 넓혀 센다.
  const strictRows = review("strict");
  const rows = strictRows.length > 0 ? strictRows : review("fallback");
  const match: "strict" | "fallback" | "none" = strictRows.length > 0 ? "strict" : rows.length > 0 ? "fallback" : "none";

  // 보도 흐름은 마켓 핵심어에 없는 말도 센다(타격·협상 같은 행위어).
  // 한 기사에 둘 다 있으면(공습 속 휴전 보도) 격화 쪽으로 센다 — 두 번 세지 않는다.
  const escalation = rows.filter((row) => row.hits.some((id) => ESCALATION_ACTIONS.has(id))).length;
  const diplomacy = rows.filter(
    (row) => !row.hits.some((id) => ESCALATION_ACTIONS.has(id)) && row.hits.some((id) => DIPLOMACY_ACTIONS.has(id)),
  ).length;
  const lead: PressAxis["lead"] =
    diplomacy === 0 && escalation === 0
      ? "none"
      : diplomacy > escalation
        ? "diplomacy"
        : escalation > diplomacy
          ? "escalation"
          : "both";

  const samples = [...rows]
    .sort((a, b) => Date.parse(b.item.at) - Date.parse(a.item.at))
    .slice(0, 2)
    .map((row) => ({
      title: row.item.title,
      titleKo: row.item.titleKo,
      source: row.item.source,
      url: row.item.url,
      at: row.item.at,
    }));

  // 보고서 창은 건수가 아니라 기사를 읽는다 — 같은 정렬에서 앞의 여섯 건을 그대로 싣는다
  const items = [...rows]
    .sort((a, b) => Date.parse(b.item.at) - Date.parse(a.item.at))
    .slice(0, PRESS_LIST_LIMIT)
    .map((row) => ({
      title: row.item.title,
      titleKo: row.item.titleKo,
      source: row.item.source,
      url: row.item.url,
      at: row.item.at,
    }));

  return {
    status:
      ctx.newsFailed && ctx.news.length === 0
        ? "none"
        : match === "fallback"
          ? rows.length > 0
            ? "thin"
            : "none"
          : rows.length >= 5
            ? "ok"
            : rows.length > 0
              ? "thin"
              : "none",
    match,
    windowHours: PRESS_WINDOW_HOURS,
    total: rows.length,
    diplomacy,
    escalation,
    lead,
    samples,
    items,
  };
}

type Side = "escalation" | "easing";

function evidenceSide(physical: PhysicalAxis, press: PressAxis): Side | null {
  let escalation = 0;
  let easing = 0;
  if (press.lead === "escalation") escalation += 1;
  if (press.lead === "diplomacy") easing += 1;
  if (physical.trend === "rising") escalation += 1;
  if (physical.trend === "easing") easing += 1;
  if (escalation === easing) return null;
  return escalation > easing ? "escalation" : "easing";
}

function probabilitySide(
  polarity: ReturnType<typeof questionPolarity>,
  change24h: number | null,
): Side | null {
  if (polarity === "unknown" || change24h == null || Math.abs(change24h) < MOVE_FLOOR) return null;
  const up = change24h > 0;
  if (polarity === "escalation") return up ? "escalation" : "easing";
  return up ? "easing" : "escalation";
}

const SIDE_KO: Record<Side, string> = { escalation: "격화", easing: "완화" };
const SIDE_EN: Record<Side, string> = { escalation: "escalation", easing: "de-escalation" };

/**
 * 규칙 엔진이 쓰는 결론. 두세 문장 안에서
 *  - 지금 확률과 24시간 움직임,
 *  - 세 축에서 확인된 값(없으면 없다고),
 *  - 확률이 가리키는 쪽과 지표가 가리키는 쪽의 일치 여부
 * 만 말한다. 앞으로 어떻게 될지, 무엇을 사고팔지는 쓰지 않는다.
 */
export function buildConclusion(input: {
  lang: LabelLanguage;
  market: EvidenceMarketInput;
  official: OfficialAxis;
  physical: PhysicalAxis;
  press: PressAxis;
}): string {
  const en = input.lang === "en";
  const { market, official, physical, press } = input;
  const prob = market.probability == null ? null : pctLabel(market.probability);

  const move = market.change24h;
  const moveLabel = move == null ? "" : ppLabel(move);
  const marketLine =
    prob == null
      ? en
        ? "The probability for this market could not be read."
        : "이 마켓의 확률을 읽지 못했습니다."
      : en
        ? move == null || !moveLabel
          ? `The market prices this at ${prob}, with no 24-hour move on record.`
          : `The market prices this at ${prob}, ${move > 0 ? "up" : "down"} ${moveLabel} over 24 hours.`
        : move == null || !moveLabel
          ? `시장 확률은 ${prob}이고 24시간 변동은 확인되지 않습니다.`
          : `시장 확률은 ${prob}이고 24시간 전보다 ${moveLabel} ${move > 0 ? "올랐습니다" : "내렸습니다"}.`;

  const closeLine =
    official.daysToClose == null
      ? ""
      : official.daysToClose === 0
        ? en
          ? " The close date is today."
          : " 마감일이 오늘입니다."
        : en
          ? ` The close date is ${official.daysToClose} days away.`
          : ` 마감까지 ${official.daysToClose}일 남았습니다.`;

  const axes: string[] = [];
  if (press.total > 0) {
    if (press.match === "fallback") {
      axes.push(
        en
          ? `${press.total} press items in the last ${press.windowHours} hours match this theater and subject, though not the exact action wording`
          : `최근 ${press.windowHours}시간에 같은 무대·주체를 다룬 보도 ${press.total}건입니다`,
      );
    } else {
      const dip = `${press.diplomacy} diplomacy ${press.diplomacy === 1 ? "item" : "items"}`;
      const esc = `${press.escalation} escalation ${press.escalation === 1 ? "item" : "items"}`;
      axes.push(
        en
          ? `${dip} against ${esc} in the last ${press.windowHours} hours`
          : `최근 ${press.windowHours}시간 보도는 협상·외교 ${press.diplomacy}건, 격화 ${press.escalation}건입니다`,
      );
    }
  }
  if (physical.trend !== "none" && physical.changePct != null && Math.abs(physical.changePct) >= 5) {
    axes.push(
      en
        ? `front-line mentions over seven days ${physical.changePct > 0 ? "up" : "down"} ${Math.abs(physical.changePct)}% on the days before`
        : `최근 7일 전선 언급은 그 전보다 ${Math.abs(physical.changePct)}% ${physical.changePct > 0 ? "늘었습니다" : "줄었습니다"}`,
    );
  }
  if (official.docCount > 0) {
    axes.push(
      official.match === "fallback"
        ? en
          ? `${official.docCount} official documents in ${official.docWindowDays} days mention this subject`
          : `최근 ${official.docWindowDays}일 같은 주체를 다룬 공식 문서 ${official.docCount}건입니다`
        : en
          ? `${official.docCount} official documents in ${official.docWindowDays} days`
          : `최근 ${official.docWindowDays}일 관련 공식 문서 ${official.docCount}건입니다`,
    );
  }

  const noData = en
    ? "No official document, front-line signal or news item in the last few days touches this question yet."
    : "최근 공식 문서·전선 지표·보도에서 이 질문에 닿는 근거를 찾지 못했습니다.";

  if (axes.length === 0) {
    return `${marketLine}${closeLine} ${noData}`;
  }

  // 축 문장마다 종결을 갖고 있다 — 여기서 «입니다»를 또 붙이면 «줄었습니다입니다»가 된다
  const evidenceLine = en ? `On the record side, ${axes.slice(0, 2).join(", and ")}.` : `${axes.slice(0, 2).join(". ")}.`;

  const polarity = questionPolarity(market.question);
  const probSide = probabilitySide(polarity, market.change24h);
  const evSide = evidenceSide(physical, press);

  let verdict: string;
  if (probSide == null) {
    verdict = en
      ? "The 24-hour move is too small to call a direction."
      : "24시간 움직임이 작아 방향을 말하기 어렵습니다.";
  } else if (evSide == null) {
    verdict = en
      ? `The probability moved toward ${SIDE_EN[probSide]}, while the indicators split between both sides.`
      : `확률은 ${SIDE_KO[probSide]} 쪽으로 움직였고, 지표는 한쪽으로 모이지 않았습니다.`;
  } else if (evSide === probSide) {
    verdict = en
      ? `The probability moved toward ${SIDE_EN[probSide]}, and the news and front-line signals point the same way.`
      : `확률은 ${SIDE_KO[probSide]} 쪽으로 움직였고 보도·전선 지표도 ${SIDE_KO[probSide]} 쪽입니다.`;
  } else {
    verdict = en
      ? `The probability moved toward ${SIDE_EN[probSide]}, but the news and front-line signals point to ${SIDE_EN[evSide]} instead.`
      : `확률은 ${SIDE_KO[probSide]} 쪽으로 움직였는데 보도·전선 지표는 ${SIDE_KO[evSide]} 쪽을 가리킵니다.`;
  }

  return `${marketLine}${closeLine} ${evidenceLine} ${verdict}`;
}

/** 최근 7일 뉴스 + 14일 공식문서에서 이 질문에 닿는 건수. 목록의 「근거」 칸이 쓴다. */
export function countMarketEvidence(
  market: Pick<MarketLike, "keywordIds" | "subjectIds" | "theater" | "topic"> & { question?: string; entityIds?: string[] },
  ctx: EvidenceContext,
  now: number,
): { news: number; official: number } | null {
  if (ctx.newsFailed && ctx.docsFailed) return null;
  const signalMarket = signalMarketOf(market);
  const since = now - 7 * 86_400_000;
  const news = ctx.news.filter((item) => {
    const ts = Date.parse(item.at);
    if (!Number.isFinite(ts) || ts < since || ts > now + 3_600_000) return false;
    if (!pressCandidate(item, market.theater)) return false;
    return matchMarketSignal(newsText(item), signalMarket).ok;
  }).length;
  return { news, official: officialDocsFor(market, ctx.docs, now).length };
}

/**
 * 이 마켓에 맞는 고래 알람 채널 글 — 최근 48시간 안에서 주체·사안이 둘 다 맞는 것만.
 * 글이 마켓 제목을 그대로 담는 경우가 많아 같은 규칙(주체+사안)으로 거른다.
 */
export function whalePostsFor(
  market: Pick<MarketLike, "keywordIds" | "subjectIds" | "topic" | "theater"> & { question?: string; entityIds?: string[] },
  ctx: EvidenceContext,
  now: number,
): EvidenceWhalePost[] {
  if (!ctx.whalePosts || ctx.whalePosts.length === 0) return [];
  const signalMarket = signalMarketOf(market);
  const since = now - 48 * 3_600_000;
  return ctx.whalePosts
    .filter((post) => {
      const ts = Date.parse(post.at);
      return Number.isFinite(ts) && ts >= since && ts <= now + 3_600_000 && matchMarketSignal(post.text, signalMarket).ok;
    })
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 3);
}

export function buildEvidencePayload(options: {
  market: EvidenceMarketInput;
  ctx: EvidenceContext;
  now: number;
  lang: LabelLanguage;
}): PolymarketEvidencePayload {
  const official = buildOfficialAxis(options.market, options.ctx, options.now);
  const physical = buildPhysicalAxis(options.market, options.ctx, options.now);
  const press = buildPressAxis(options.market, options.ctx, options.now);
  const statuses = [official.status, physical.status, press.status];
  const okCount = statuses.filter((s) => s !== "none").length;
  const dataState = okCount === 0 ? "none" : okCount === statuses.length ? "full" : "partial";

  const en = options.lang === "en";
  const notes: string[] = [];
  if (options.ctx.newsFailed) notes.push(en ? "News stream unavailable." : "뉴스 스트림을 읽지 못했습니다.");
  if (options.ctx.docsFailed) notes.push(en ? "Official document table unavailable." : "공식문서 목록을 읽지 못했습니다.");
  if (options.ctx.signalsFailed) notes.push(en ? "Front-line daily signals unavailable." : "전선 일별 지표를 읽지 못했습니다.");
  if (options.ctx.whalePostsFailed) notes.push(en ? "Polymarket whale alert channels unavailable." : "Polymarket 고래 알람 채널을 읽지 못했습니다.");
  if (press.match === "fallback") {
    notes.push(
      en
        ? "No press item matched the exact action wording in the question, so items on the same theater and subject were counted instead."
        : "질문의 행위어와 정확히 맞는 보도가 없어, 같은 무대·주체를 다룬 기사까지 넓혀 셌습니다.",
    );
  }
  if (official.match === "fallback") {
    notes.push(
      en
        ? "No official document matched the exact action wording, so documents on the same subject were counted instead."
        : "질문의 행위어와 맞는 공식문서가 없어, 같은 주체를 다룬 문서까지 넓혀 셌습니다.",
    );
  }
  if (options.market.theater && !options.ctx.signalsFailed) {
    const theaterIds = signalTheaterIds(options.market.theater);
    const hasRows = options.ctx.signals.some((row) => theaterIds.includes(row.theater));
    if (!hasRows) {
      notes.push(
        en
          ? "No daily front-line signals have arrived for this market's theater yet, so the physical axis stays empty."
          : "이 마켓이 속한 무대의 일별 전선 지표가 아직 없어 물리 축을 비워 두었습니다.",
      );
    }
  }
  if (!options.ctx.newsFailed && options.ctx.news.length === 0) {
    notes.push(
      en
        ? "The news snapshot came back empty, so no recent press could be counted."
        : "뉴스 묶음이 비어 있어 최근 보도를 세지 못했습니다.",
    );
  }
  const newsAsOfTs = options.ctx.newsAsOf ? Date.parse(options.ctx.newsAsOf) : NaN;
  if (
    press.total === 0 &&
    press.match !== "strict" &&
    press.match !== "fallback" &&
    Number.isFinite(newsAsOfTs) &&
    newsAsOfTs < options.now - PRESS_WINDOW_HOURS * 3_600_000
  ) {
    notes.push(
      en
        ? `The news snapshot is older than ${PRESS_WINDOW_HOURS} hours (${new Date(newsAsOfTs).toISOString().slice(0, 16).replace("T", " ")} UTC), so no recent press could be counted.`
        : `뉴스 스냅샷이 ${PRESS_WINDOW_HOURS}시간보다 오래되어(${new Date(newsAsOfTs).toISOString().slice(0, 16).replace("T", " ")} UTC) 최근 보도를 세지 못했습니다.`,
    );
  }
  if (!options.market.theater) {
    notes.push(
      en
        ? "No front-line theater could be matched to this question, so the physical axis stays empty."
        : "질문에서 전선 무대를 정하지 못해 물리 지표 축은 비워 두었습니다.",
    );
  }

  return {
    ok: dataState !== "none",
    marketId: options.market.id,
    lang: options.lang,
    official,
    physical,
    press,
    conclusion: buildConclusion({ lang: options.lang, market: options.market, official, physical, press }),
    whalePosts: whalePostsFor(options.market, options.ctx, options.now),
    gap: detectGap({
      lang: options.lang,
      question: options.market.question,
      probability: options.market.probability,
      change24h: options.market.change24h,
      official,
      physical,
      press,
      // 표를 못 읽었거나 뉴스 묶음이 비었으면 «현장 신호 0건»이라고 단정하지 않는다
      sourcesUnavailable:
        options.ctx.newsFailed || options.ctx.news.length === 0 || options.ctx.docsFailed || options.ctx.signalsFailed,
    }),
    dataState,
    fetchedAt: new Date(options.now).toISOString(),
    notes,
  };
}
