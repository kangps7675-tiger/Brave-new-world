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
 *  - 연합인포맥스(연합뉴스경제TV) · 日テレNEWS: 2026-12-27 공식 채널 페이지와 oEmbed `author_name` 응답으로 확인한 ID.
 *    연합인포맥스: 필성 지시로 「연합뉴스TV」 대신 연합뉴스경제TV(연합인포맥스 공식 경제·금융 방송)로 교체.
 *    채널 `UC6kZpTl39-_SqfBrF1-N2oQ` — 2026-12-27 18:55 KST 실측 라이브(`연합뉴스경제TV LIVE`), oEmbed author_name `연합뉴스경제TV`.
 *
 * 정부·국가기관·국제기구 공식 라이브 16곳 연결(2026-12-27, #1338 카탈로그)
 *  - `officialGovLiveChannels.ts`의 `VERIFIED_GOV_LIVE_CHANNELS`(한·미·일·EU·나토·중국군·러시아, 16곳)를
 *    그대로 `GOVERNMENT_LIVE_EVENT_CHANNELS`로 옮긴다. 24/7 상시 라이브(CGTN·UN,
 *    `ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS`)는 자동 등장·자동 확대 대상이 아니라 여기 넣지 않는다.
 *  - 평소에는 UI 100% 숨김 — `/live`가 실제 LIVE로 확인된 채널만 스위처에 `● KTV LIVE` 처럼 나타난다.
 *    oEmbed 이름 대조에는 각 채널의 `youtubeTitle`을 그대로 쓴다.
 */

import {
  VERIFIED_GOV_LIVE_CHANNELS,
  type GovLiveChannel,
} from "@/lib/officialGovLiveChannels";
import type { OfficialBroadcastSourceType } from "@/lib/broadcastAutoExpand";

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
    id: "yonhap-infomax",
    nameKo: "연합인포맥스 (연합뉴스경제TV)",
    nameEn: "Yonhap Infomax",
    handle: "@연합뉴스경제TV",
    channelId: "UC6kZpTl39-_SqfBrF1-N2oQ",
    authorName: "연합뉴스경제TV",
    noteKo: "연합인포맥스 경제·금융 방송",
    noteEn: "Yonhap Infomax markets broadcast",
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

export type OfficialLiveEventChannel = TraderLiveTvChannel & {
  /** 스위처 버튼에 쓰는 짧은 라벨 — 예: "BOK LIVE" */
  liveLabel: string;
  /** 자동 확대 판정용 분류 — shouldAutoExpandBroadcast의 sourceType */
  sourceType: OfficialBroadcastSourceType;
};

/**
 * 중앙은행 공식 라이브 채널 5종 — 2026-12-27 필성 지시(「평소엔 숨기고 실제 라이브 발표가 떴을 때만 자동 등장」).
 *
 * 기존 상시 뉴스 8채널(`TRADER_LIVE_TV_CHANNELS`)과 일부러 분리한다. 이 채널들은 LIVE 확인이 된 때만
 * 스위처 버튼(`● BOK LIVE` 등)이 나타나고, 아니면 UI에 100% 숨긴다. 연동: `useTraderLiveTv`의
 * `useOfficialLiveChannels`(5분 폴링·CDN 300초 캐시) → `shouldAutoExpandBroadcast(liveBroadcasts)`.
 *
 * oEmbed author_name은 2026-12-27 각 채널 최근 영상의 oEmbed로 실측 확인했다.
 */
export const OFFICIAL_LIVE_EVENT_CHANNELS: readonly OfficialLiveEventChannel[] = [
  {
    id: "bok-live",
    nameKo: "한국은행",
    nameEn: "Bank of Korea",
    handle: "@theBankofKoreakr",
    channelId: "UCyK8niZNIfBTgRNkuURdoXA",
    authorName: "한국은행",
    noteKo: "한국은행 공식 라이브",
    noteEn: "Bank of Korea official live",
    liveLabel: "BOK LIVE",
    sourceType: "central_bank",
  },
  {
    id: "fed-live",
    nameKo: "미 연준",
    nameEn: "Federal Reserve",
    handle: "@federalreserve",
    channelId: "UCAzhpt9DmG6PnHXjmJTvRGQ",
    authorName: "Federal Reserve",
    noteKo: "미 연준 공식 라이브",
    noteEn: "Federal Reserve official live",
    liveLabel: "Fed LIVE",
    sourceType: "central_bank",
  },
  {
    id: "ecb-live",
    nameKo: "유럽중앙은행",
    nameEn: "European Central Bank",
    handle: "@ecbeuro",
    channelId: "UCXB8fM4VyQubRu3UVGhd3wA",
    authorName: "European Central Bank",
    noteKo: "유럽중앙은행 공식 라이브",
    noteEn: "European Central Bank official live",
    liveLabel: "ECB LIVE",
    sourceType: "central_bank",
  },
  {
    id: "boj-live",
    nameKo: "일본은행",
    nameEn: "Bank of Japan",
    handle: "@BOJchannel",
    channelId: "UC32Yu7NyStgmKYsXvYofPvQ",
    authorName: "BOJchannel【日本銀行動画チャンネル】",
    noteKo: "일본은행 공식 라이브",
    noteEn: "Bank of Japan official live",
    liveLabel: "BOJ LIVE",
    sourceType: "central_bank",
  },
  {
    id: "boe-live",
    nameKo: "영국은행",
    nameEn: "Bank of England",
    handle: "@bankofenglanduk",
    channelId: "UCY70MMJ8Rj4wtwt7bVN6hIA",
    authorName: "Bank of England",
    noteKo: "영국은행 공식 라이브",
    noteEn: "Bank of England official live",
    liveLabel: "BoE LIVE",
    sourceType: "central_bank",
  },
];

/**
 * 스위처에 표시할 정부기관 공식 LIVE 짧은 라벨 — 예: "KTV LIVE" · "White House LIVE".
 * `VERIFIED_GOV_LIVE_CHANNELS` 16곳 전부에 라벨이 있어야 한다(없으면 orgCode + LIVE로 떨어진다).
 */
export const GOV_LIVE_SWITCH_LABELS: Readonly<Record<string, string>> = {
  "kr-ktv": "KTV LIVE",
  "kr-mnd": "ROK MND LIVE",
  "kr-mofa": "ROK MOFA LIVE",
  "us-whitehouse": "White House LIVE",
  "us-state": "State Dept LIVE",
  "us-dow": "Dept of War LIVE",
  "jp-kantei": "Kantei LIVE",
  "jp-mod": "Japan MOD LIVE",
  "jp-mofa": "Japan MOFA LIVE",
  "eu-commission": "EU Commission LIVE",
  "eu-council": "EU Council LIVE",
  nato: "NATO LIVE",
  "cn-mil-bugle": "PLA Bugle LIVE",
  "ru-kremlin": "Kremlin LIVE",
  "ru-mfa": "Russia MFA LIVE",
  "ru-gov": "Russia Gov LIVE",
};

/** 정부기관 역할 → 자동 확대 판정 분류(시스템 규칙만 본다) */
export function govLiveSourceType(channel: Pick<GovLiveChannel, "role">): OfficialBroadcastSourceType {
  switch (channel.role) {
    case "defense":
      return "defense";
    case "foreign":
      return "diplomacy";
    case "intl":
      return "international_org";
    default:
      return "government";
  }
}

/** 카탈로그의 정부기관 채널 하나 → 트레이더 창 공식 LIVE 채널 (oEmbed 이름 대조는 youtubeTitle) */
export function govLiveChannelToOfficialEvent(channel: GovLiveChannel): OfficialLiveEventChannel {
  return {
    id: channel.id,
    nameKo: channel.labelKo,
    nameEn: channel.labelEn,
    handle: channel.handle,
    channelId: channel.youtubeChannelId,
    // oEmbed author_name 대조 — YouTube에 실제로 표시되는 채널 이름
    authorName: channel.youtubeTitle,
    noteKo: `${channel.labelKo} 공식 라이브 — 실제 LIVE일 때만`,
    noteEn: `${channel.labelEn} — official live, only while actually live`,
    liveLabel: GOV_LIVE_SWITCH_LABELS[channel.id] ?? `${channel.orgCode} LIVE`,
    sourceType: govLiveSourceType(channel),
  };
}

/**
 * 검증된 정부·국가기관·국제기구 공식 라이브 16곳 — 실제 LIVE일 때만 자동 등장·자동 확대.
 * 24/7 상시 라이브(CGTN·UN)와 검증 보류·휴면 채널은 `VERIFIED_GOV_LIVE_CHANNELS`에 없다.
 */
export const GOVERNMENT_LIVE_EVENT_CHANNELS: readonly OfficialLiveEventChannel[] =
  VERIFIED_GOV_LIVE_CHANNELS.map(govLiveChannelToOfficialEvent);

/**
 * 「실제 LIVE로 확인될 때만 자동 등장」하는 공식 채널 전체 — 중앙은행 5 + 정부기관 16 = 21곳.
 * `/api/trader-live?batch=official-live`가 이 목록을 5분 캐시 안에서 한 번에 확인한다.
 */
export const OFFICIAL_LIVE_AUTO_CHANNELS: readonly OfficialLiveEventChannel[] = [
  ...OFFICIAL_LIVE_EVENT_CHANNELS,
  ...GOVERNMENT_LIVE_EVENT_CHANNELS,
];

/** `/api/trader-live?batch=…` 값 — 공식 라이브 채널 전체를 1회 요청으로 묶어 확인 */
export const TRADER_LIVE_BATCH_OFFICIAL = "official-live";

/** 공식 라이브 포함 모든 허용 채널 (상시 8 + 중앙은행 5 + 정부기관 16) */
export const ALL_TRADER_LIVE_TV_CHANNELS: readonly TraderLiveTvChannel[] = [
  ...TRADER_LIVE_TV_CHANNELS,
  ...OFFICIAL_LIVE_EVENT_CHANNELS,
  ...GOVERNMENT_LIVE_EVENT_CHANNELS,
];

export function liveTvChannelById(id: string | null | undefined): TraderLiveTvChannel | null {
  if (!id) return null;
  return ALL_TRADER_LIVE_TV_CHANNELS.find((channel) => channel.id === id) ?? null;
}

/** 공식 채널의 LIVE 페이지 — 오프라인일 때의 폴백 링크 */
export function liveTvChannelPageUrl(channel: Pick<TraderLiveTvChannel, "channelId">): string {
  return `https://www.youtube.com/channel/${encodeURIComponent(channel.channelId)}/live`;
}

export function liveTvWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

/**
 * 실제 재생 URL — 사용자가 「방송 🔊」·채널 버튼을 눌러 켤 때만 붙는다(기본 방송 꺼짐).
 * 소리+영상 그대로: autoplay=1 · mute=0. 음량·음소거는 YouTube 공식 플레이어 컨트롤이 맡는다.
 * `enablejsapi=1`은 브라우저가 자동 재생을 막았는지(playerState)를 부모가 조용히 알아채
 * 「소리 켜기」 대기 상태를 그리기 위한 것이다(2026-12-27).
 */
export function liveTvEmbedUrl(videoId: string, origin?: string): string {
  const params = new URLSearchParams({
    autoplay: "1",
    mute: "0",
    rel: "0",
    modestbranding: "1",
    playsinline: "0",
    enablejsapi: "1",
  });
  if (origin) params.set("origin", origin);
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
  // 한글·일본어 등 비라틴 문자도 살린다 — "연합뉴스경제TV"·"日テレNEWS" 같은 공식 이름 비교용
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

/* ── iframe 자동 재생 확인(postMessage) ──────────────────────── */

/** YouTube 임베드 iframe이 메시지를 보내 오는 출처 */
export const YOUTUBE_EMBED_ORIGINS: readonly string[] = [
  "https://www.youtube-nocookie.com",
  "https://www.youtube.com",
];

/** iframe에 「듣고 있다」고 알려 playerState 정보를 받기 시작한다 */
export function liveTvListeningMessage(): string {
  return JSON.stringify({ event: "listening", id: "ccg-trader-live-tv", channel: "widget" });
}

/** 사용자가 「소리 켜기」를 눌렀을 때 보내는 재생 명령 */
export function liveTvPlayCommand(): string {
  return JSON.stringify({ event: "command", func: "playVideo", args: [] });
}

export function liveTvUnmuteCommand(): string {
  return JSON.stringify({ event: "command", func: "unMute", args: [] });
}

export type ParsedYoutubeIframeMessage = {
  event: string | null;
  /** -1 시작 전 · 0 종료 · 1 재생 중 · 2 일시정지 · 3 버퍼링 · 5 준비됨 */
  playerState: number | null;
};

/**
 * YouTube iframe API가 postMessage로 보내는 JSON 문자열을 읽는다.
 * `onStateChange`는 info가 숫자, `infoDelivery`는 info.playerState가 숫자다. 다른 모양·비JSON은 조용히 무시.
 */
export function parseYoutubeIframeMessage(data: unknown): ParsedYoutubeIframeMessage {
  if (typeof data !== "string" || data.length === 0 || data[0] !== "{") {
    return { event: null, playerState: null };
  }
  try {
    const obj = JSON.parse(data) as { event?: unknown; info?: unknown } | null;
    if (!obj || typeof obj !== "object") return { event: null, playerState: null };
    const event = typeof obj.event === "string" ? obj.event : null;
    let playerState: number | null = null;
    if (typeof obj.info === "number") {
      playerState = obj.info;
    } else if (obj.info && typeof obj.info === "object") {
      const state = (obj.info as { playerState?: unknown }).playerState;
      if (typeof state === "number") playerState = state;
    }
    return { event, playerState };
  } catch {
    return { event: null, playerState: null };
  }
}

/* ── 방송 켜기 기억(localStorage) · 기본 방송 꺼짐 ────────────── */

export const TRADER_LIVE_TV_PREF_KEY = "ccg-trader-live-tv-pref-v1";

/**
 * 3키 진입 자동 시작 스위치 — 2026-12-27 최신 지시 「3키에 이거 추가하자 / 기본 방송 꺼짐」으로 OFF.
 * 사용자가 직접 「방송 🔊」를 누르기 전에는 로딩 중이든 3키 진입 직후든 방송 소리가 나지 않는다.
 * 한 번 켜 두면(수동) 모드 1·2·3 전환·스크롤에도 끊기지 않고 계속 재생된다(영구 호스트).
 */
export const TRADER_LIVE_TV_AUTO_START_ENABLED: boolean = false;

/** 사용자가 직접 남긴 선택(수동 켜기/끄기) — 자동 시작은 기본 방송 꺼짐으로 하지 않는다 */
export type TraderLiveTvPref = "on" | "off";

export function parseTraderLiveTvPref(raw: string | null | undefined): TraderLiveTvPref | null {
  if (raw === "on" || raw === "1") return "on";
  if (raw === "off" || raw === "0") return "off";
  return null;
}

/**
 * 3키(트레이더 월)에 들어왔을 때 방송을 자동 시작할지.
 *
 * 2026-12-27 최신 지시 「3키에 이거 추가하자 / 기본 방송 꺼짐」 — **기본은 항상 false(꺼짐)**.
 * 사용자가 직접 「방송 🔊」를 누르기 전에는 로딩 중이든 3키 진입 직후든 소리가 나지 않는다.
 * (toggle() 수동 클릭은 이 함수를 거치지 않고 즉시 재생한다.)
 *
 * 아래 차단 조건(모바일 blocked · 랜딩 가림 hidden · 초기 로딩 loading · 다른 모드)은
 * 자동 시작 스위치를 다시 켜더라도 그대로 지켜야 하는 안전장치다.
 */
export function shouldAutoStartTraderLiveTv(args: {
  mode: string;
  pref: TraderLiveTvPref | null;
  blocked: boolean;
  hidden?: boolean;
  loading?: boolean;
}): boolean {
  /* 기본 방송 꺼짐 — 자동 시작 자체를 하지 않는다 */
  if (!TRADER_LIVE_TV_AUTO_START_ENABLED) return false;
  if (args.mode !== "trader") return false;
  if (args.blocked || args.hidden || args.loading) return false;
  return args.pref !== "off";
}

export type TraderLiveTvAutoPrev = { mode: string; hidden: boolean; loading: boolean } | null;

export type TraderLiveTvAutoGate = {
  mode: string;
  pref: TraderLiveTvPref | null;
  blocked: boolean;
  hidden: boolean;
  loading: boolean;
};

/**
 * 3키 진입 — 또는 로딩·가림이 걷혀 「실제 트레이더 창 화면」이 열린 순간 — 에 자동 시작할지.
 *
 * 이전 상태(prev)와 비교해 모드가 trader 로 새로 들어왔거나, hidden/loading 이 true → false 로
 * 풀린 순간만 「엔트리」다. 기본 방송 꺼짐(TRADER_LIVE_TV_AUTO_START_ENABLED=false)이라 지금은
 * 어느 경우에도 false 를 돌려준다 — 사용자가 「방송 🔊」를 직접 누를 때만 켜진다.
 */
export function shouldAutoStartOnTraderEntry(
  prev: TraderLiveTvAutoPrev,
  next: TraderLiveTvAutoGate,
): boolean {
  if (!TRADER_LIVE_TV_AUTO_START_ENABLED) return false;
  if (next.mode !== "trader") return false;
  const entering =
    prev === null ||
    prev.mode !== "trader" ||
    prev.hidden !== next.hidden ||
    prev.loading !== next.loading;
  if (!entering) return false;
  return shouldAutoStartTraderLiveTv({
    mode: next.mode,
    pref: next.pref,
    blocked: next.blocked,
    hidden: next.hidden,
    loading: next.loading,
  });
}

