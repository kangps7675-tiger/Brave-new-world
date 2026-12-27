/**
 * 「3 트레이더창」 LIVE 방송 스위치 — 공식 YouTube 채널의 **현재 라이브만** 연결하는 순수 계산.
 *
 * 지키는 것 (2026-12-27 필성 지시)
 *  - 녹화본·VOD·뉴스 클립은 넣지 않는다. 채널의 `/live` 페이지에 지금 라이브가 떠 있을 때만
 *    그 라이브 videoId를 임베드한다. 고정 videoId를 박아 두지 않는다(만료되면 지난 영상이 뜬다).
 *  - 라이브가 아니면 지난 영상으로 대체하지 않고 「오프라인 · 현재 라이브 아님」과 공식 `/live`
 *    링크만 보여 준다.
 *  - 기본 OFF · PC 전용 · 한 번에 1채널. 사용자가 채널을 누를 때만 iframe을 붙인다.
 *
 * 채널 ID 출처
 *  - Bloomberg Television · Reuters · Al Jazeera English · DW News: `src/lib/news/videoFeedCatalog.ts`의
 *    검증된 채널 ID를 그대로 쓴다.
 *  - Yahoo Finance · Sky News: 2026-12-27 `@YahooFinance`·`@SkyNews` 공식 채널 페이지에서 확인한 ID.
 *  - 연합뉴스TV · 日テレNEWS: 2026-12-27 공식 채널 페이지와 oEmbed `author_name` 응답으로 확인한 ID.
 */

export type TraderLiveTvChannel = {
  /** API·화면에서 쓰는 짧은 id */
  id: string;
  nameKo: string;
  nameEn: string;
  /** 공식 YouTube 핸들(표시용) */
  handle: string;
  /** YouTube 채널 ID (UC…) */
  channelId: string;
  /** oEmbed author_name과 맞춰야 하는 공식 채널 이름 */
  authorName: string;
  /** 이 채널 라이브의 성격 — 정직 표기용 */
  noteKo: string;
  noteEn: string;
};

export const TRADER_LIVE_TV_CHANNELS: readonly TraderLiveTvChannel[] = [
  {
    id: "bloomberg",
    nameKo: "Bloomberg Television",
    nameEn: "Bloomberg Television",
    handle: "@markets",
    channelId: "UCIALMKvObZNtJ6AmdCLP7Lg",
    authorName: "Bloomberg Television",
    noteKo: "24시간 시장 방송",
    noteEn: "24/7 markets",
  },
  {
    id: "yahoo-finance",
    nameKo: "Yahoo Finance",
    nameEn: "Yahoo Finance",
    handle: "@YahooFinance",
    channelId: "UCEAZeUIeJs0IjQiqTCdVSIg",
    authorName: "Yahoo Finance",
    noteKo: "24시간 시장 방송",
    noteEn: "24/7 markets",
  },
  {
    id: "sky-news",
    nameKo: "Sky News",
    nameEn: "Sky News",
    handle: "@SkyNews",
    channelId: "UCoMdktPbSTixAyNGwb-UYkQ",
    authorName: "Sky News",
    noteKo: "24시간 뉴스",
    noteEn: "24/7 news",
  },
  {
    id: "al-jazeera-english",
    nameKo: "Al Jazeera English",
    nameEn: "Al Jazeera English",
    handle: "@aljazeeraenglish",
    channelId: "UCNye-wNBqNL5ZzHSJj3l8Bg",
    authorName: "Al Jazeera English",
    noteKo: "24시간 뉴스",
    noteEn: "24/7 news",
  },
  {
    id: "dw-news",
    nameKo: "DW News",
    nameEn: "DW News",
    handle: "@dwnews",
    channelId: "UCknLrEdhRCp1aegoMqRaCZg",
    authorName: "DW News",
    noteKo: "24시간 뉴스",
    noteEn: "24/7 news",
  },
  {
    id: "reuters",
    nameKo: "Reuters",
    nameEn: "Reuters",
    handle: "@Reuters",
    channelId: "UChqUTb7kYRX8-EiaN3XFrSQ",
    authorName: "Reuters",
    noteKo: "주요 이벤트 라이브 (상시 아님)",
    noteEn: "Event lives, not always on",
  },
  {
    id: "yonhap-news-tv",
    nameKo: "연합뉴스TV",
    nameEn: "Yonhap News TV",
    handle: "@yonhapnewstv23",
    channelId: "UCTHCOPwqNfZ0uiKOvFyhGwg",
    authorName: "연합뉴스TV",
    noteKo: "24시간 한국어 뉴스",
    noteEn: "24/7 Korean news",
  },
  {
    id: "ntv-news",
    nameKo: "日テレNEWS (닛폰TV)",
    nameEn: "Nippon TV News",
    handle: "@ntv_news",
    channelId: "UCuTAXTexrhetbOe3zgskJBQ",
    authorName: "日テレNEWS",
    noteKo: "일본 뉴스 라이브",
    noteEn: "Japan news live",
  },
];

export function liveTvChannelById(id: string | null | undefined): TraderLiveTvChannel | null {
  if (!id) return null;
  return TRADER_LIVE_TV_CHANNELS.find((channel) => channel.id === id) ?? null;
}

/** 공식 채널의 LIVE 페이지 — 오프라인일 때의 폴백 링크 */
export function liveTvChannelPageUrl(channel: Pick<TraderLiveTvChannel, "channelId">): string {
  return `https://www.youtube.com/channel/${encodeURIComponent(channel.channelId)}/live`;
}

export function liveTvWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

/**
 * 실제 재생 URL — 사용자가 채널 버튼을 누른 뒤에만 붙는다.
 * 소리+영상 그대로: autoplay=1 · mute=0. 음량·음소거는 YouTube 공식 플레이어 컨트롤이 맡는다.
 */
export function liveTvEmbedUrl(videoId: string): string {
  const params = new URLSearchParams({
    autoplay: "1",
    mute: "0",
    rel: "0",
    modestbranding: "1",
    playsinline: "0",
  });
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
}

export type ParsedChannelLive = {
  live: boolean;
  videoId: string | null;
  title: string | null;
};

function decodeJsonString(raw: string): string | null {
  try {
    const parsed = JSON.parse(`"${raw}"`);
    return typeof parsed === "string" ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * 채널의 `/channel/<id>/live` HTML에서 현재 라이브인지 읽는다.
 *
 * 2026-12-27 실제 페이지 구조: 라이브 중이면 `videoPrimaryInfoRenderer` 아래
 * `viewCount.videoViewCountRenderer`에 `"N watching now"`와 `"isLive":true`가 있고,
 * 오프라인 페이지에는 둘 다 없다. videoId는 페이지에 가장 많이 나오는 것(라이브 19회, 오프라인 7회)을
 * 고른다. 이 판별이 실패하면 호출부는 임베드하지 않고 「확인 불가」로 둔다.
 */
export function parseYoutubeChannelLiveHtml(
  html: string | null | undefined,
  channelId?: string,
): ParsedChannelLive {
  if (typeof html !== "string" || html.length === 0) {
    return { live: false, videoId: null, title: null };
  }
  if (channelId && !html.includes(channelId)) {
    return { live: false, videoId: null, title: null };
  }
  const primaryIdx = html.indexOf('"videoPrimaryInfoRenderer":{');
  let live = false;
  let title: string | null = null;
  if (primaryIdx >= 0) {
    const window = html.slice(primaryIdx, primaryIdx + 2000);
    live = window.includes("watching now") && window.includes('"isLive":true');
    const runs = /"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/.exec(window);
    const simple = /"title":\{"simpleText":"((?:[^"\\]|\\.)*)"/.exec(window);
    const raw = runs?.[1] ?? simple?.[1];
    if (raw) title = decodeJsonString(raw);
  }

  const counts = new Map<string, number>();
  const re = /"videoId":"([A-Za-z0-9_-]{11})"/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const id = match[1]!;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  let topId: string | null = null;
  let topCount = 0;
  for (const [id, count] of counts) {
    if (count > topCount) {
      topId = id;
      topCount = count;
    }
  }
  return { live, videoId: live ? topId : null, title: live ? title : null };
}

export type ParsedOEmbed = {
  ok: boolean;
  title: string | null;
  authorName: string | null;
  /** oEmbed HTML에 `/embed/<videoId>`가 들어 있나 */
  embeddable: boolean;
};

/** YouTube oEmbed 응답 — 임베드 허용 + 공식 채널 이름 확인에 쓴다 */
export function parseYoutubeOEmbed(json: unknown, videoId: string): ParsedOEmbed {
  const obj = json as { title?: unknown; author_name?: unknown; html?: unknown; type?: unknown } | null;
  if (!obj || typeof obj !== "object") return { ok: false, title: null, authorName: null, embeddable: false };
  const title = typeof obj.title === "string" ? obj.title : null;
  const authorName = typeof obj.author_name === "string" ? obj.author_name : null;
  const html = typeof obj.html === "string" ? obj.html : "";
  const embeddable = obj.type === "video" && html.includes(`/embed/${videoId}`);
  const ok = Boolean(title && authorName && embeddable);
  return { ok, title, authorName, embeddable };
}

function normalizeAuthor(name: string): string {
  // 한글·일본어 등 비라틴 문자도 살린다 — "연합뉴스TV"·"日テレNEWS" 같은 공식 이름 비교용
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** oEmbed의 author_name이 그 공식 채널의 이름과 같은가 */
export function oEmbedAuthorMatchesChannel(
  authorName: string | null,
  channel: Pick<TraderLiveTvChannel, "authorName">,
): boolean {
  if (!authorName) return false;
  const a = normalizeAuthor(authorName);
  const b = normalizeAuthor(channel.authorName);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

/** API가 돌려주는 상태 */
export type TraderLiveStatus = {
  ok: boolean;
  channel: string;
  /** live = 지금 라이브 + 임베드 가능 확인. offline = 지금 라이브 아님. unknown = 확인 실패 */
  state: "live" | "offline" | "unknown";
  videoId: string | null;
  title: string | null;
  author: string | null;
  checkedAt: string;
  sourceUrl: string;
  watchUrl: string | null;
  reason?: string;
};

export function liveTvStatusLabel(
  state: TraderLiveStatus["state"],
  lang: "ko" | "en",
): string {
  const en = lang === "en";
  if (state === "live") return en ? "LIVE now" : "지금 LIVE";
  if (state === "offline") return en ? "Offline · not live now" : "오프라인 · 현재 라이브 아님";
  return en ? "Live status unavailable" : "라이브 상태 확인 불가";
}

/* ── ON/OFF 스위치 상태 ─────────────────────────────────────── */

/** 기본 채널 — 처음 LIVE ON을 눌렀을 때 붙는 공식 채널 */
export const DEFAULT_TRADER_LIVE_CHANNEL_ID = "bloomberg";

export type LiveTvSwitchState = {
  /** 기본 OFF. OFF면 iframe을 아예 마운트하지 않는다 */
  on: boolean;
  /** 마지막으로 고른 채널 — OFF에서도 기억해 두었다가 ON에 되살린다 */
  selectedId: string | null;
};

export type LiveTvSwitchAction =
  | { type: "toggle" }
  | { type: "off" }
  | { type: "select"; id: string };

export const INITIAL_LIVE_TV_SWITCH_STATE: LiveTvSwitchState = { on: false, selectedId: null };

/**
 * OFF → ON(기본 채널) → 채널 전환 → OFF(iframe 제거, 채널 기억) → ON(직전 채널 복구).
 * 순수 함수라 단위 테스트가 그대로 부른다.
 */
export function liveTvSwitchReducer(
  state: LiveTvSwitchState,
  action: LiveTvSwitchAction,
): LiveTvSwitchState {
  if (action.type === "off") {
    return state.on ? { ...state, on: false } : state;
  }
  if (action.type === "toggle") {
    if (state.on) return { ...state, on: false };
    const kept = liveTvChannelById(state.selectedId)?.id ?? DEFAULT_TRADER_LIVE_CHANNEL_ID;
    return { on: true, selectedId: kept };
  }
  if (action.type === "select") {
    const picked = liveTvChannelById(action.id);
    if (!picked) return state;
    return { on: true, selectedId: picked.id };
  }
  return state;
}

/** 지금 iframe을 붙일 채널 — OFF면 null */
export function activeLiveTvChannelId(state: LiveTvSwitchState): string | null {
  if (!state.on) return null;
  return liveTvChannelById(state.selectedId)?.id ?? DEFAULT_TRADER_LIVE_CHANNEL_ID;
}

export type LiveTvRenderPlan = {
  /** iframe을 붙일 채널. OFF면 null */
  activeChannelId: string | null;
  /** 채널 고르기 패널을 펼칠지(=ON) */
  showPanel: boolean;
  /** iframe을 마운트할지 — ON이고 그 채널이 지금 라이브이며 임베드 가능할 때만 */
  showIframe: boolean;
  embedUrl: string | null;
};

/**
 * 스위치 상태 + 그 채널의 라이브 확인 결과 → 화면에 무엇을 그릴지.
 * OFF면 activeChannelId · embedUrl 모두 null(iframe을 완전히 언마운트), ON이면 기억해 둔 채널로 되살린다.
 */
export function liveTvRenderPlan(
  state: LiveTvSwitchState,
  status: { channelId: string; state: string; videoId: string | null } | null,
): LiveTvRenderPlan {
  const activeChannelId = activeLiveTvChannelId(state);
  if (!activeChannelId) {
    return { activeChannelId: null, showPanel: false, showIframe: false, embedUrl: null };
  }
  const liveVideoId =
    status &&
    status.channelId === activeChannelId &&
    status.state === "live" &&
    typeof status.videoId === "string" &&
    status.videoId.length > 0
      ? status.videoId
      : null;
  return {
    activeChannelId,
    showPanel: true,
    showIframe: Boolean(liveVideoId),
    embedUrl: liveVideoId ? liveTvEmbedUrl(liveVideoId) : null,
  };
}

