/**
 * 하단 「속보 피드」 · 우측 「시그널 데스크」 순수 계산.
 *
 *  - 속보 피드: 하단 바의 정지 1줄 헤드라인 · 안읽음 카운터 배지(`+N` / `99+`) ·
 *    새 속보 도착 점멸(0.6초) · 펼친 목록의 줄 맞춤 행에 쓰는 값.
 *  - 시그널 데스크: 우측 창 이름표(속보수신함 → 시그널 데스크 / SIGNAL DESK).
 *
 * 여기에는 DOM·타이머가 없다 — 훅과 컴포넌트가 이 값을 그대로 그린다.
 */
import type { HeroBreakingItem, NewsStreamItem, NewsStreamPayload, NewsTheater } from "@/lib/news/types";
import type { StackItem } from "@/lib/incidentStack/build";

/** 하단 창 이름 — 한/영 */
export const BREAKING_FEED_TITLE = { ko: "속보 피드", en: "BREAKING FEED" } as const;
/** 우측 속보 창 이름 — 한/영. 2026-12-26: 우측은 속보 카드만 남기고 이름을 「속보」로 되돌렸다 */
export const SIGNAL_DESK_TITLE = { ko: "속보", en: "FLASHES" } as const;
/** 하단 서랍 열기 손잡이 이름 — 한/영 */
export const INTEL_DRAWER_TITLE = { ko: "시그널 · 원문", en: "SIGNAL · ORIGINAL" } as const;

/** 새 속보 도착 시 바 테두리·배지가 짧게 점멸하는 시간 */
export const BREAKING_FEED_PULSE_MS = 600;
/** 안읽음 배지 상한 — 이보다 많으면 `99+` */
export const BREAKING_FEED_BADGE_CAP = 99;

export type BreakingFeedKind =
  | "breaking"
  | "verified"
  | "secondary"
  | "state"
  | "economy"
  | "field"
  | "shipping"
  | "physical";

export type BreakingFeedEntry = {
  id: string;
  title: string;
  /** 영문 원제 — 영문 화면에서 제목이 없을 때만 쓴다 */
  titleEn?: string;
  kind: BreakingFeedKind;
  theater?: NewsTheater;
  econGenre?: string | null;
  source: string;
  summary?: string;
  /** epoch ms */
  at: number;
  url?: string;
  /** 높을수록 먼저 읽어야 하는 속보 (히어로 100 · 급보 90 · 확인 60 …) */
  priority: number;
  /** 원본 NewsStreamItem — 있으면 양피지 사건 파일로 연다 */
  newsItem?: NewsStreamItem;
  /** 원본 StackItem — 하단으로 내려온 우측 기사 목록의 출처 */
  stackItem?: StackItem;
};

const KIND_LABEL: Record<BreakingFeedKind, { ko: string; en: string }> = {
  breaking: { ko: "속보", en: "Breaking" },
  verified: { ko: "확인", en: "Verified" },
  secondary: { ko: "보완", en: "Secondary" },
  state: { ko: "속보", en: "Flash" },
  economy: { ko: "시장", en: "Markets" },
  field: { ko: "전선", en: "Front" },
  shipping: { ko: "해운", en: "Shipping" },
  physical: { ko: "물리", en: "Physical" },
};

export function breakingFeedCategoryLabel(kind: BreakingFeedKind, lang: "ko" | "en"): string {
  return lang === "en" ? KIND_LABEL[kind].en : KIND_LABEL[kind].ko;
}

/** 안읽음 카운터 배지 — 0이면 빈 문자열, 1~99는 `+N`, 그 이상은 `99+` */
export function formatUnreadBadge(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "";
  const n = Math.floor(count);
  if (n > BREAKING_FEED_BADGE_CAP) return `${BREAKING_FEED_BADGE_CAP}+`;
  return `+${n}`;
}

/** 점멸 시간 — 모션 줄이기면 0(점멸 없음) */
export function breakingFeedPulseMs(reducedMotion: boolean): number {
  return reducedMotion ? 0 : BREAKING_FEED_PULSE_MS;
}

function newsTitle(item: NewsStreamItem, lang: "ko" | "en"): string {
  if (lang === "en") return item.title;
  return item.titleKo?.trim() || item.title;
}

function toEpoch(pubDate: string, fallback: number): number {
  const ts = Date.parse(pubDate);
  return Number.isFinite(ts) ? ts : fallback;
}

function entrySummary(
  item: NewsStreamItem,
  lang: "ko" | "en",
  localizeSummary?: (item: NewsStreamItem) => string | undefined,
): string | undefined {
  if (localizeSummary) return localizeSummary(item) || undefined;
  return (lang === "ko" ? item.bodyKo?.trim() : item.summary) || item.summary || undefined;
}

function heroEntry(
  hero: HeroBreakingItem,
  lang: "ko" | "en",
  priority: number,
  now: number,
  localize?: (item: NewsStreamItem) => string,
  localizeSummary?: (item: NewsStreamItem) => string | undefined,
): BreakingFeedEntry {
  const title = localize ? localize(hero) : newsTitle(hero, lang);
  return {
    id: hero.id,
    title,
    titleEn: hero.title,
    kind: hero.heroStatus === "confirmed" ? "verified" : "breaking",
    theater: hero.theater,
    econGenre: hero.econGenre ?? null,
    source: hero.source,
    summary: entrySummary(hero, lang, localizeSummary),
    at: toEpoch(hero.pubDate, now),
    url: hero.link,
    priority,
    newsItem: hero,
  };
}

function newsEntry(
  item: NewsStreamItem,
  kind: BreakingFeedKind,
  priority: number,
  lang: "ko" | "en",
  now: number,
  localize?: (item: NewsStreamItem) => string,
  localizeSummary?: (item: NewsStreamItem) => string | undefined,
): BreakingFeedEntry {
  const title = localize ? localize(item) : newsTitle(item, lang);
  return {
    id: item.id,
    title,
    titleEn: item.title,
    kind,
    theater: item.theater,
    econGenre: item.econGenre ?? null,
    source: item.source,
    summary: entrySummary(item, lang, localizeSummary),
    at: toEpoch(item.pubDate, now),
    url: item.link,
    priority,
    newsItem: item,
  };
}

/**
 * 뉴스 스트림 응답 → 속보 피드 항목.
 * 히어로 → 보조 급보 → 확인 보도 → 보완 보도 → 관영·속보 순으로 우선순위를 매긴다.
 */
export function breakingFeedEntriesFromPayload(
  payload: NewsStreamPayload | null,
  opts: {
    lang: "ko" | "en";
    localize?: (item: NewsStreamItem) => string;
    /** 한국어 모드의 부연 설명(요약) 번역 — 없으면 bodyKo·원문 순 */
    localizeSummary?: (item: NewsStreamItem) => string | undefined;
    now?: number;
  },
): BreakingFeedEntry[] {
  if (!payload) return [];
  const now = opts.now ?? Date.now();
  const out: BreakingFeedEntry[] = [];
  const seen = new Set<string>();
  const push = (entry: BreakingFeedEntry) => {
    if (!entry.id || seen.has(entry.id)) return;
    seen.add(entry.id);
    out.push(entry);
  };
  if (payload.hero) push(heroEntry(payload.hero, opts.lang, 100, now, opts.localize, opts.localizeSummary));
  for (const hero of payload.flashHeroes ?? []) push(heroEntry(hero, opts.lang, 90, now, opts.localize, opts.localizeSummary));
  for (const item of payload.verified ?? []) {
    push(newsEntry(item, item.trustTier === 1 ? "verified" : "secondary", item.trustTier === 1 ? 60 : 50, opts.lang, now, opts.localize, opts.localizeSummary));
  }
  for (const item of payload.stateMedia ?? []) {
    push(newsEntry(item, "state", 40, opts.lang, now, opts.localize, opts.localizeSummary));
  }
  return out.sort((a, b) => b.at - a.at);
}

function stackKind(item: StackItem): BreakingFeedKind {
  if (item.source === "liveua") return "field";
  if (item.source === "ukmto") return "shipping";
  if (item.source === "newfeeds") return item.baseline ? "physical" : "breaking";
  if (item.feedTopic === "economy" || item.marketMacroUrgent) return "economy";
  return "breaking";
}

function stackPriority(kind: BreakingFeedKind, item: StackItem): number {
  if (kind === "physical") return 85;
  if (kind === "field") return 70;
  if (kind === "economy") return 65;
  if (kind === "shipping") return 60;
  if (item.flashTier1Confirmed || item.trustTier === 1) return 60;
  return 55;
}

/**
 * 우측 속보수신함에 있던 기사 목록(StackItem) → 하단 속보 피드 항목.
 * 라이브 전선·선박 전보·물리 신호·시장 급보가 모두 여기로 모인다.
 */
export function breakingFeedEntriesFromStackItems(
  items: readonly StackItem[],
  opts: { lang: "ko" | "en" },
): BreakingFeedEntry[] {
  const en = opts.lang === "en";
  return items.map((item) => {
    const kind = stackKind(item);
    const title = en ? item.titleEn?.trim() || item.title : item.title.trim() || item.titleEn || item.title;
    const summary = en ? item.detailEn ?? item.detail ?? undefined : item.detail ?? undefined;
    return {
      id: item.id,
      title,
      titleEn: item.titleEn,
      kind,
      econGenre: null,
      source: item.sourceLabel ?? item.source,
      summary: summary ?? undefined,
      at: item.at,
      url: item.url,
      priority: stackPriority(kind, item),
      stackItem: item,
    };
  });
}

/**
 * 하단 피드로 내려온 기사 목록(전선·선박·물리·시장)에서 클라이언트 번역 맵에 올릴 제목·요약.
 * 키는 뉴스 스트림 항목과 같은 `t:<id>` · `s:<id>` — 이미 스트림에서 온 id는 건너뛴다.
 */
export function breakingFeedTranslationEntries(
  entries: readonly BreakingFeedEntry[],
  skipIds?: ReadonlySet<string>,
): Array<{ key: string; text: string }> {
  const out: Array<{ key: string; text: string }> = [];
  for (const entry of entries) {
    if (!entry.id || skipIds?.has(entry.id)) continue;
    if (entry.title.trim()) out.push({ key: `t:${entry.id}`, text: entry.title });
    if (entry.summary?.trim()) out.push({ key: `s:${entry.id}`, text: entry.summary });
  }
  return out;
}

/**
 * 번역 맵 결과를 속보 피드 항목에 반영한다 — 맵에 번역이 없으면 원문을 그대로 둔다
 * (번역이 끝나기 전에도 화면이 비지 않고 영문 원문이 보인다). 바뀐 게 없으면 같은 객체를 유지한다.
 */
export function localizeBreakingFeedEntries(
  entries: readonly BreakingFeedEntry[],
  lang: "ko" | "en",
  lookup: (entry: BreakingFeedEntry) => { title?: string; summary?: string },
): BreakingFeedEntry[] {
  if (lang === "en") return [...entries];
  return entries.map((entry) => {
    const next = lookup(entry);
    const title = next.title?.trim() ? next.title.trim() : entry.title;
    const summary = next.summary?.trim() ? next.summary.trim() : entry.summary;
    if (title === entry.title && summary === entry.summary) return entry;
    return { ...entry, title, summary };
  });
}

/** 합치기 — 먼저 온 목록의 같은 id를 남기고, 최신순으로 정렬한다 */
export function mergeBreakingFeedEntries(...lists: ReadonlyArray<readonly BreakingFeedEntry[]>): BreakingFeedEntry[] {
  const seen = new Set<string>();
  const out: BreakingFeedEntry[] = [];
  for (const list of lists) {
    for (const entry of list) {
      if (!entry.id || seen.has(entry.id)) continue;
      seen.add(entry.id);
      out.push(entry);
    }
  }
  return out.sort((a, b) => b.at - a.at || b.priority - a.priority);
}

/** 하단 접힌 바에 세울 정지 1줄 헤드라인 — 가장 중요하고, 같은 우선순위면 최신 */
export function pickBreakingHeadline(entries: readonly BreakingFeedEntry[]): BreakingFeedEntry | null {
  if (entries.length === 0) return null;
  let best = entries[0]!;
  for (const entry of entries) {
    if (entry.priority > best.priority) {
      best = entry;
      continue;
    }
    if (entry.priority === best.priority && entry.at > best.at) best = entry;
  }
  return best;
}

/** 안읽음 추적 상태 — 첫 응답은 읽은 것으로 보고 쌓지 않는다(첫 화면에 수십 건이 안읽음으로 뜨지 않게) */
export type BreakingFeedUnreadState = {
  hydrated: boolean;
  known: readonly string[];
  unread: readonly string[];
};

export const EMPTY_BREAKING_FEED_UNREAD: BreakingFeedUnreadState = {
  hydrated: false,
  known: [],
  unread: [],
};

/** 지금 목록 id와 이전 상태를 비교해 새로 들어온 id만 안읽음에 더한다 */
export function advanceBreakingFeedUnread(
  prev: BreakingFeedUnreadState,
  ids: readonly string[],
): { state: BreakingFeedUnreadState; added: string[] } {
  const cleanIds = ids.filter((id) => typeof id === "string" && id.length > 0);
  if (!prev.hydrated) {
    return {
      state: { hydrated: true, known: [...new Set(cleanIds)], unread: [] },
      added: [],
    };
  }
  const known = new Set(prev.known);
  const added: string[] = [];
  for (const id of cleanIds) {
    if (known.has(id)) continue;
    known.add(id);
    added.push(id);
  }
  if (added.length === 0) return { state: prev, added: [] };
  const unread = new Set(prev.unread);
  for (const id of added) unread.add(id);
  return {
    state: {
      hydrated: true,
      // 오래된 id가 무한정 쌓이지 않게 최근 400개만 남긴다
      known: [...known].slice(-400),
      unread: [...unread],
    },
    added,
  };
}

/** 하단 창을 펼쳐 읽으면 안읽음 0으로 초기화 */
export function markBreakingFeedRead(state: BreakingFeedUnreadState): BreakingFeedUnreadState {
  if (state.unread.length === 0) return state;
  return { ...state, unread: [] };
}

/** 펼친 목록 첫 열 — 24시간제 HH:MM (한국 시간 기준) */
export function formatFeedClock(at: number): string {
  if (!Number.isFinite(at)) return "--:--";
  try {
    return new Intl.DateTimeFormat("ko-KR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Seoul",
    }).format(new Date(at));
  } catch {
    return "--:--";
  }
}

/** 접힌 바의 경과 시간 — 「방금 / N분 전 / N시간 전 / N일 전」 */
export function formatFeedAge(at: number, now: number, lang: "ko" | "en"): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  const en = lang === "en";
  if (minutes < 1) return en ? "Just now" : "방금";
  if (minutes < 60) return en ? `${minutes}m ago` : `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return en ? `${hours}h ago` : `${hours}시간 전`;
  return en ? `${Math.floor(hours / 24)}d ago` : `${Math.floor(hours / 24)}일 전`;
}
