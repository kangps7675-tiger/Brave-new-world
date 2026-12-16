import type { AnnouncementEvent, AnnouncementKind, UpcomingAnnouncement } from "@/lib/announcementCalendar";
import { announcementDayMs } from "@/lib/announcementCalendar";
import { yesPriceOf, yesTokenIdOf, type GammaEvent } from "@/lib/polymarket/markets";

/**
 * 매크로 일정 ↔ Polymarket 예측 시장 연결.
 *
 * 발표 일정(announcementCalendar)의 종류마다 시장 제목에서 찾을 말을 정해 두고, 마감일이
 * 그 일정과 같은 날(UTC 기준 ±1일)인 시장만 짝으로 삼는다. Polymarket의 마감 시각은 UTC라
 * 미국 저녁 회의는 다음 날 UTC 날짜로 찍히기 때문이다(예: 1월 FOMC 27일 ↔ 마감 28일 04:59Z).
 *
 * 한 사건에 결과가 여러 개인 시장(연준 금리 동결·인상·인하 …)은 확률이 가장 높은 결과를
 * 대표로 쓴다. 그 확률은 Polymarket이 매긴 Yes 가격이고, 화면은 이 위에 실시간 호가를 얹는다.
 * 숫자를 지어내는 곳은 없다 — 맞는 시장이 없으면 null을 돌려주고 화면은 막대를 그리지 않는다.
 */

export type MacroMarketOutcome = {
  /** 결과 이름 — 중앙은행 결정은 groupItemTitle("25 bps increase"), 지표는 구간("0.2%") */
  label: string;
  /** Yes 가격 0~1 (Gamma가 알려 준 마지막 값) */
  probability: number;
  tokenId: string;
  /** 그 결과의 질문 전문 — 툴팁에 그대로 쓴다 */
  question: string;
};

export type MacroMarketEvent = {
  id: string;
  slug: string;
  title: string;
  url: string;
  /** 마칩(해소) 시각 ISO 8601. 예정일과 맞추는 데 쓴다 */
  endDate: string | null;
  volume24h: number | null;
  /** 확률 높은 순 */
  outcomes: MacroMarketOutcome[];
};

export type MacroMarketMatch = {
  event: MacroMarketEvent;
  outcome: MacroMarketOutcome;
};

export type MacroCountdownRow = {
  event: UpcomingAnnouncement;
  match: MacroMarketMatch | null;
  /** 실시간 호가로 덮어쓴 확률(0~1). 없으면 match.outcome.probability를 쓴다 */
  liveProbability?: number | null;
};

const DAY_MS = 86_400_000;

/**
 * 종류마다 시장 제목에서 찾을 말. 제목만 본다 — 태그에는 "cpi"·"inflation"이
 * 나라와 상관없이 붙어서(남아프리카·영국 CPI …) 날짜만 맞는 딴 나라 지표가 걸린다.
 */
const KIND_TITLE_PATTERNS: Record<AnnouncementKind, RegExp[]> = {
  fomc: [/\bfomc\b/i, /\bfed\b/i],
  cpi: [/\bcpi\b/i, /\b(?:us|u\.s\.)\s+inflation\b/i, /\binflation\s+(?:us|u\.s\.)\b/i],
  nfp: [
    /\bnonfarm\b/i,
    /\bnon-farm\b/i,
    /\bpayrolls?\b/i,
    /\bunemployment rate\b/i,
    /\bjobs added\b/i,
    /\bjobs report\b/i,
    /\bemployment situation\b/i,
  ],
  pce: [/\bpce\b/i, /\bpersonal consumption expenditures?\b/i, /\bpersonal income\s*(?:and|&)\s*outlays\b/i],
  ecb: [/\becb\b/i, /\beuropean central bank\b/i],
  boj: [/\bboj\b/i, /\bbank of japan\b/i],
  opec: [/\bopec\+?\b/i],
};

/** 미국 경기 침체는 미국 지표·연준 일정 어디에나 붙을 수 있는 말이라 따로 둔다 */
const US_MACRO_PATTERNS: RegExp[] = [/\brecession\b/i];
const US_KINDS: ReadonlySet<AnnouncementKind> = new Set(["fomc", "cpi", "nfp", "pce"]);

const MONTH_NAMES = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
] as const;

function titleMatchesKind(title: string, kind: AnnouncementKind): boolean {
  if (KIND_TITLE_PATTERNS[kind].some((re) => re.test(title))) return true;
  return US_KINDS.has(kind) && US_MACRO_PATTERNS.some((re) => re.test(title));
}

/** Polymarket 사건 제목이 매크로 일정과 붙을 만한 말을 담고 있는가 */
export function isMacroMarketTitle(title: string): boolean {
  return (Object.keys(KIND_TITLE_PATTERNS) as AnnouncementKind[]).some((kind) => titleMatchesKind(title, kind));
}

function num(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim() !== "") {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function isoOrNull(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? new Date(ts).toISOString() : null;
}

/** ISO 시각 → UTC 날짜의 자정 밀리초 */
function utcDayMs(iso: string): number | null {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const d = new Date(ts);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Gamma 사건 목록 → 화면이 쓰는 매크로 시장 목록.
 * 매크로 제목과 맞지 않는 사건, 결과가 하나도 없는 사건, 닫힌 사건은 뺀다.
 */
export function toMacroEvents(events: readonly GammaEvent[]): MacroMarketEvent[] {
  const out: MacroMarketEvent[] = [];
  for (const event of events) {
    if (event.closed === true || event.active === false) continue;
    const title = event.title?.trim() ?? "";
    if (!title || !isMacroMarketTitle(title)) continue;

    const outcomes: MacroMarketOutcome[] = [];
    for (const market of event.markets ?? []) {
      if (market.closed === true || market.active === false) continue;
      const price = yesPriceOf(market);
      const tokenId = yesTokenIdOf(market);
      if (price == null || !tokenId) continue;
      const question = market.question?.trim() || title;
      const label = market.groupItemTitle?.trim() || question || "Yes";
      outcomes.push({ label, probability: price, tokenId, question });
    }
    if (outcomes.length === 0) continue;

    outcomes.sort((a, b) => b.probability - a.probability || a.label.localeCompare(b.label));
    const capped = outcomes.slice(0, 12);

    const marketEnd = (event.markets ?? [])
      .map((m) => isoOrNull(m.endDate))
      .filter((iso): iso is string => iso != null)
      .sort()
      .at(-1);
    const endDate = isoOrNull(event.endDate) ?? marketEnd ?? null;

    const slug = event.slug?.trim() ?? "";
    out.push({
      id: String(event.id ?? (slug || title)),
      slug,
      title,
      url: slug ? `https://polymarket.com/event/${slug}` : "https://polymarket.com/markets",
      endDate,
      volume24h: num(event.volume24hr),
      outcomes: capped,
    });
  }
  return out;
}

/**
 * 일정 하나에 붙일 Polymarket 시장 하나를 고른다.
 *
 * 1) 제목이 그 일정 종류의 말과 맞아야 한다(Fed ↔ fomc, Bank of Japan ↔ boj …).
 * 2) 마감일(UTC)이 일정 날짜와 ±1일 안이어야 한다.
 * 3) 여럿이면 제목에 그 달 이름이 들어 있는 쪽 → 24시간 거래대금이 큰 쪽 → 날짜가 더 가까운 쪽.
 *
 * 붙을 시장이 없으면 null.
 */
export function matchMacroMarket(
  announcement: AnnouncementEvent,
  markets: readonly MacroMarketEvent[],
): MacroMarketMatch | null {
  const eventMs = announcementDayMs(announcement.date);
  const monthName = MONTH_NAMES[new Date(eventMs).getUTCMonth()];
  let best: { match: MacroMarketMatch; monthScore: number; volume: number; distance: number } | null = null;

  for (const market of markets) {
    if (!titleMatchesKind(market.title, announcement.kind)) continue;
    if (market.outcomes.length === 0) continue;
    if (!market.endDate) continue;
    const endMs = utcDayMs(market.endDate);
    if (endMs == null) continue;
    const distance = Math.abs(Math.round((endMs - eventMs) / DAY_MS));
    if (distance > 1) continue;
    const outcome = market.outcomes[0];
    if (!outcome) continue;

    const monthScore = monthName && market.title.toLowerCase().includes(monthName) ? 1 : 0;
    const volume = market.volume24h ?? 0;
    const candidate = { match: { event: market, outcome }, monthScore, volume, distance };

    if (
      !best ||
      candidate.monthScore > best.monthScore ||
      (candidate.monthScore === best.monthScore && candidate.volume > best.volume) ||
      (candidate.monthScore === best.monthScore && candidate.volume === best.volume && candidate.distance < best.distance)
    ) {
      best = candidate;
    }
  }
  return best?.match ?? null;
}

/** 다가오는 일정마다 시장을 붙이고, 있으면 실시간 호가로 확률을 덮어쓴다 */
export function buildMacroCountdownRows(
  upcoming: readonly UpcomingAnnouncement[],
  markets: readonly MacroMarketEvent[],
  livePrices?: ReadonlyMap<string, { price: number }> | null,
): MacroCountdownRow[] {
  return upcoming.map((event) => {
    const match = matchMacroMarket(event, markets);
    if (!match) return { event, match: null, liveProbability: null };
    const live = livePrices?.get(match.outcome.tokenId)?.price;
    return {
      event,
      match,
      liveProbability: typeof live === "number" && Number.isFinite(live) ? live : null,
    };
  });
}

/**
 * 중앙은행 결과 이름을 화면 말로 바꾼다. 한국어 화면에서만 손대고, 모르는 이름은 그대로 둔다.
 * "25 bps increase" → "25bp 인상", "No change" → "동결", "50+ bps decrease" → "50bp+ 인하"
 */
export function displayOutcomeLabel(label: string, lang: "ko" | "en"): string {
  const trimmed = label.trim().replace(/\s+/g, " ");
  if (lang !== "ko") return trimmed;
  if (/^no change$/i.test(trimmed)) return "동결";
  const bps = trimmed.match(/^(\d+)(\+)?\s*bps\s+(increase|decrease|cut|hike)$/i);
  if (bps) {
    const dir = /increase|hike/i.test(bps[3] ?? "") ? "인상" : "인하";
    return `${bps[1]}bp${bps[2] ? "+" : ""} ${dir}`;
  }
  return trimmed;
}
