import { describe, expect, it } from "vitest";
import {
  ALL_TRADER_LIVE_TV_CHANNELS,
  DEFAULT_TRADER_LIVE_CHANNEL_ID,
  GOVERNMENT_LIVE_EVENT_CHANNELS,
  GOV_LIVE_SWITCH_LABELS,
  INITIAL_LIVE_TV_SWITCH_STATE,
  OFFICIAL_LIVE_AUTO_CHANNELS,
  OFFICIAL_LIVE_EVENT_CHANNELS,
  TRADER_LIVE_BATCH_OFFICIAL,
  TRADER_LIVE_TV_CHANNELS,
  TRADER_LIVE_TV_AUTO_START_ENABLED,
  TRADER_LIVE_TV_PREF_KEY,
  activeLiveTvChannelId,
  liveTvChannelById,
  liveTvChannelPageUrl,
  liveTvEmbedUrl,
  liveTvListeningMessage,
  liveTvPlayCommand,
  liveTvRenderPlan,
  liveTvStatusLabel,
  liveTvSwitchReducer,
  liveTvUnmuteCommand,
  liveTvWatchUrl,
  oEmbedAuthorMatchesChannel,
  parseTraderLiveTvPref,
  parseYoutubeChannelLiveHtml,
  parseYoutubeIframeMessage,
  parseYoutubeOEmbed,
  shouldAutoStartOnTraderEntry,
  shouldAutoStartTraderLiveTv,
  type LiveTvSwitchState,
} from "@/lib/traderLiveTv";
import {
  ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS,
  VERIFIED_GOV_LIVE_CHANNELS,
} from "@/lib/officialGovLiveChannels";

function livePageHtml(channelId: string, videoId: string, title: string): string {
  const id = `"videoId":"${videoId}"`;
  const others = `"videoId":"AAAAAAAAAAA"`;
  return [
    `"channelId":"${channelId}"`,
    `"videoPrimaryInfoRenderer":{"title":{"runs":[{"text":"${title}"}]},"viewCount":{"videoViewCountRenderer":{"viewCount":{"runs":[{"text":"395"},{"text":" watching now"}]},"isLive":true}}}`,
    Array.from({ length: 19 }).join(id + ","),
    id,
    Array.from({ length: 7 }).join(others + ","),
    others,
  ].join("");
}

function offlinePageHtml(channelId: string): string {
  const vid = `"videoId":"ObvaGVi4lZA"`;
  return [
    `"channelId":"${channelId}"`,
    `"videoPrimaryInfoRenderer":{"title":{"runs":[{"text":"LIVE: Supermoon lights up the night sky"}]}}`,
    Array.from({ length: 7 }).join(vid + ","),
    vid,
  ].join("");
}

function oembed(videoId: string, author: string, title = "Live") {
  return {
    title,
    author_name: author,
    type: "video",
    html: `<iframe src="https://www.youtube.com/embed/${videoId}?feature=oembed"></iframe>`,
  };
}

describe("LIVE 방송 — 공식 채널 목록", () => {
  it("공식 채널 8개(Bloomberg · Yahoo Finance · Sky News · Al Jazeera English · DW News · Reuters · 연합인포맥스 · 日テレNEWS)의 ID가 유일하다", () => {
    expect(TRADER_LIVE_TV_CHANNELS).toHaveLength(8);
    expect(new Set(TRADER_LIVE_TV_CHANNELS.map((c) => c.id)).size).toBe(8);
    expect(new Set(TRADER_LIVE_TV_CHANNELS.map((c) => c.channelId)).size).toBe(8);
    for (const name of [
      "Bloomberg Television",
      "Yahoo Finance",
      "Sky News",
      "Al Jazeera English",
      "DW News",
      "Reuters",
      "연합인포맥스 (연합뉴스경제TV)",
      "日テレNEWS (닛폰TV)",
    ]) {
      expect(TRADER_LIVE_TV_CHANNELS.some((c) => c.nameEn === name || c.nameKo === name), name).toBe(true);
    }
    expect(liveTvChannelById("bloomberg")?.channelId).toBe("UCIALMKvObZNtJ6AmdCLP7Lg");
    // 2026-12-27 필성 지시 — 연합뉴스TV가 아니라 연합뉴스경제TV(연합인포맥스 공식 방송)
    expect(liveTvChannelById("yonhap-infomax")).toMatchObject({
      channelId: "UC6kZpTl39-_SqfBrF1-N2oQ",
      handle: "@연합뉴스경제TV",
      authorName: "연합뉴스경제TV",
    });
    expect(TRADER_LIVE_TV_CHANNELS.some((c) => c.channelId === "UCTHCOPwqNfZ0uiKOvFyhGwg")).toBe(false);
    expect(liveTvChannelById("ntv-news")).toMatchObject({
      channelId: "UCuTAXTexrhetbOe3zgskJBQ",
      handle: "@ntv_news",
      authorName: "日テレNEWS",
    });
    expect(liveTvChannelById("nope")).toBeNull();
  });

  it("임베드는 클릭 뒤 노리소·자동재생·소리 켬(mute=0)이고 공식 LIVE 페이지 링크가 있다", () => {
    const url = liveTvEmbedUrl("QB5BNdBFujE");
    expect(url.startsWith("https://www.youtube-nocookie.com/embed/QB5BNdBFujE?")).toBe(true);
    expect(url).toContain("autoplay=1");
    expect(url).toContain("mute=0");
    expect(url).not.toContain("mute=1");
    expect(liveTvWatchUrl("QB5BNdBFujE")).toBe("https://www.youtube.com/watch?v=QB5BNdBFujE");
    const bloomberg = liveTvChannelById("bloomberg")!;
    expect(liveTvChannelPageUrl(bloomberg)).toBe(
      "https://www.youtube.com/channel/UCIALMKvObZNtJ6AmdCLP7Lg/live",
    );
  });
});

describe("LIVE 방송 — 라이브 판별 파서", () => {
  it("라이브 페이지(watching now + isLive:true)에서 현재 라이브 videoId와 제목을 읽는다", () => {
    const html = livePageHtml("UCIALMKvObZNtJ6AmdCLP7Lg", "QB5BNdBFujE", "Bloomberg Business News Live");
    const parsed = parseYoutubeChannelLiveHtml(html, "UCIALMKvObZNtJ6AmdCLP7Lg");
    expect(parsed.live).toBe(true);
    expect(parsed.videoId).toBe("QB5BNdBFujE");
    expect(parsed.title).toBe("Bloomberg Business News Live");
  });

  it("오프라인 페이지에는 isLive:true·watching now가 없어 live=false, videoId=null이다(지난 영상으로 대체 안 함)", () => {
    const html = offlinePageHtml("UChqUTb7kYRX8-EiaN3XFrSQ");
    const parsed = parseYoutubeChannelLiveHtml(html, "UChqUTb7kYRX8-EiaN3XFrSQ");
    expect(parsed.live).toBe(false);
    expect(parsed.videoId).toBeNull();
    expect(parsed.title).toBeNull();
  });

  it("다른 채널의 페이지이거나 빈 HTML이면 라이브로 보지 않는다", () => {
    const html = livePageHtml("UCIALMKvObZNtJ6AmdCLP7Lg", "QB5BNdBFujE", "Bloomberg Business News Live");
    expect(parseYoutubeChannelLiveHtml(html, "UCoMdktPbSTixAyNGwb-UYkQ").live).toBe(false);
    expect(parseYoutubeChannelLiveHtml("", "UCIALMKvObZNtJ6AmdCLP7Lg").live).toBe(false);
    expect(parseYoutubeChannelLiveHtml(null).live).toBe(false);
  });

  it("oEmbed로 임베드 가능 여부와 공식 채널 이름을 확인한다", () => {
    const ok = parseYoutubeOEmbed(oembed("QB5BNdBFujE", "Bloomberg Television", "Bloomberg Business News Live"), "QB5BNdBFujE");
    expect(ok.ok).toBe(true);
    expect(ok.embeddable).toBe(true);
    expect(ok.authorName).toBe("Bloomberg Television");
    expect(oEmbedAuthorMatchesChannel(ok.authorName, liveTvChannelById("bloomberg")!)).toBe(true);
    expect(oEmbedAuthorMatchesChannel("Some Other Channel", liveTvChannelById("bloomberg")!)).toBe(false);
    // 한글·일본어 공식 이름도 oEmbed author_name과 맞춘다
    expect(oEmbedAuthorMatchesChannel("연합뉴스경제TV", liveTvChannelById("yonhap-infomax")!)).toBe(true);
    expect(oEmbedAuthorMatchesChannel("다른 채널", liveTvChannelById("yonhap-infomax")!)).toBe(false);
    expect(oEmbedAuthorMatchesChannel("日テレNEWS", liveTvChannelById("ntv-news")!)).toBe(true);
    expect(oEmbedAuthorMatchesChannel("Other", liveTvChannelById("ntv-news")!)).toBe(false);
    // html에 다른 videoId만 있으면 임베드 가능으로 보지 않는다
    expect(parseYoutubeOEmbed(oembed("ZZZZZZZZZZZ", "Bloomberg Television"), "QB5BNdBFujE").ok).toBe(false);
    expect(parseYoutubeOEmbed("Unauthorized", "QB5BNdBFujE").ok).toBe(false);
    expect(parseYoutubeOEmbed(null, "QB5BNdBFujE").ok).toBe(false);
  });
});

describe("LIVE 방송 — 방송 끄기/켜기 스위치 상태(기본 OFF)", () => {
  it("최초 상태는 OFF이고 iframe 채널은 null이다", () => {
    expect(INITIAL_LIVE_TV_SWITCH_STATE).toEqual({ on: false, selectedId: null });
    expect(activeLiveTvChannelId(INITIAL_LIVE_TV_SWITCH_STATE)).toBeNull();
    expect(DEFAULT_TRADER_LIVE_CHANNEL_ID).toBe("bloomberg");
  });

  it("OFF → ON(기본 채널) → 채널 전환 → OFF(iframe 제거·채널 기억) → ON(직전 채널 복구)", () => {
    let state: LiveTvSwitchState = INITIAL_LIVE_TV_SWITCH_STATE;
    // OFF → ON: 기본 채널
    state = liveTvSwitchReducer(state, { type: "toggle" });
    expect(state).toEqual({ on: true, selectedId: "bloomberg" });
    expect(activeLiveTvChannelId(state)).toBe("bloomberg");
    // 채널 전환
    state = liveTvSwitchReducer(state, { type: "select", id: "yahoo-finance" });
    expect(state).toEqual({ on: true, selectedId: "yahoo-finance" });
    expect(activeLiveTvChannelId(state)).toBe("yahoo-finance");
    // OFF: iframe을 붙일 채널이 null이 되고, 직전 채널은 기억한다
    state = liveTvSwitchReducer(state, { type: "off" });
    expect(state).toEqual({ on: false, selectedId: "yahoo-finance" });
    expect(activeLiveTvChannelId(state)).toBeNull();
    // 다시 ON: 직전 채널 복구
    state = liveTvSwitchReducer(state, { type: "toggle" });
    expect(state).toEqual({ on: true, selectedId: "yahoo-finance" });
    expect(activeLiveTvChannelId(state)).toBe("yahoo-finance");
  });

  it("허용 목록 밖 채널은 무시하고, OFF에서 채널을 누르면 그 채널로 켜진다", () => {
    const off = INITIAL_LIVE_TV_SWITCH_STATE;
    expect(liveTvSwitchReducer(off, { type: "select", id: "evil-channel" })).toBe(off);
    const on = liveTvSwitchReducer(off, { type: "select", id: "sky-news" });
    expect(on).toEqual({ on: true, selectedId: "sky-news" });
    // 이미 OFF면 off는 같은 객체를 돌려준다
    expect(liveTvSwitchReducer(off, { type: "off" })).toBe(off);
  });

  it("스위치 상태 + 라이브 결과 → OFF는 iframe 없음, ON은 기억한 채널 iframe 복구", () => {
    let state: LiveTvSwitchState = INITIAL_LIVE_TV_SWITCH_STATE;
    // OFF — iframe 없음
    let plan = liveTvRenderPlan(state, { channelId: "bloomberg", state: "live", videoId: "QB5BNdBFujE" });
    expect(plan.showIframe).toBe(false);
    expect(plan.showPanel).toBe(false);
    expect(plan.embedUrl).toBeNull();
    // ON — 기본 채널 + 라이브면 iframe 주소가 붙는다
    state = liveTvSwitchReducer(state, { type: "toggle" });
    plan = liveTvRenderPlan(state, { channelId: "bloomberg", state: "live", videoId: "QB5BNdBFujE" });
    expect(plan.activeChannelId).toBe("bloomberg");
    expect(plan.showIframe).toBe(true);
    expect(plan.embedUrl).toBe(liveTvEmbedUrl("QB5BNdBFujE"));
    // 다른 채널 — previous 채널의 라이브 결과로는 iframe을 붙이지 않는다(확인 전)
    state = liveTvSwitchReducer(state, { type: "select", id: "yahoo-finance" });
    plan = liveTvRenderPlan(state, { channelId: "bloomberg", state: "live", videoId: "QB5BNdBFujE" });
    expect(plan.activeChannelId).toBe("yahoo-finance");
    expect(plan.showIframe).toBe(false);
    // 야후 라이브 확인되면 그 videoId로 바뀐다
    plan = liveTvRenderPlan(state, { channelId: "yahoo-finance", state: "live", videoId: "KQp-e_XQnDE" });
    expect(plan.embedUrl).toBe(liveTvEmbedUrl("KQp-e_XQnDE"));
    // 오프라인이면 지난 영상 없이 iframe 없음
    plan = liveTvRenderPlan(state, { channelId: "yahoo-finance", state: "offline", videoId: null });
    expect(plan.showIframe).toBe(false);
    expect(plan.embedUrl).toBeNull();
    // OFF — iframe 완전히 제거
    state = liveTvSwitchReducer(state, { type: "off" });
    plan = liveTvRenderPlan(state, { channelId: "yahoo-finance", state: "live", videoId: "KQp-e_XQnDE" });
    expect(plan.activeChannelId).toBeNull();
    expect(plan.showIframe).toBe(false);
    expect(plan.embedUrl).toBeNull();
    // 다시 ON — 직전 채널(yahoo-finance) 복구 + 라이브 확인 결과로 iframe 복원
    state = liveTvSwitchReducer(state, { type: "toggle" });
    plan = liveTvRenderPlan(state, { channelId: "yahoo-finance", state: "live", videoId: "KQp-e_XQnDE" });
    expect(plan.activeChannelId).toBe("yahoo-finance");
    expect(plan.showIframe).toBe(true);
    expect(plan.embedUrl).toBe(liveTvEmbedUrl("KQp-e_XQnDE"));
  });

  it("상태 문구 — LIVE·오프라인·확인 불가를 정직하게 적는다", () => {
    expect(liveTvStatusLabel("live", "ko")).toBe("지금 LIVE");
    expect(liveTvStatusLabel("offline", "ko")).toContain("오프라인");
    expect(liveTvStatusLabel("offline", "ko")).toContain("현재 라이브 아님");
    expect(liveTvStatusLabel("unknown", "ko")).toContain("확인 불가");
    expect(liveTvStatusLabel("offline", "en")).toContain("Offline");
  });
});

describe("LIVE 방송 — 중앙은행 공식 LIVE 채널 5종(평소 숨김 · LIVE일 때만 자동 등장)", () => {
  it("기존 상시 8채널과 분리된 중앙은행 공식 채널 5종 — ID·라벨·oEmbed 이름", () => {
    expect(OFFICIAL_LIVE_EVENT_CHANNELS).toHaveLength(5);
    expect(new Set(OFFICIAL_LIVE_EVENT_CHANNELS.map((c) => c.id)).size).toBe(5);
    expect(new Set(OFFICIAL_LIVE_EVENT_CHANNELS.map((c) => c.channelId)).size).toBe(5);
    // 상시 8채널과 겹치지 않는다
    const regularIds = new Set(TRADER_LIVE_TV_CHANNELS.map((c) => c.id));
    for (const c of OFFICIAL_LIVE_EVENT_CHANNELS) expect(regularIds.has(c.id)).toBe(false);
    expect(ALL_TRADER_LIVE_TV_CHANNELS).toHaveLength(29);
    expect(OFFICIAL_LIVE_EVENT_CHANNELS.map((c) => [c.id, c.liveLabel, c.channelId])).toEqual([
      ["bok-live", "BOK LIVE", "UCyK8niZNIfBTgRNkuURdoXA"],
      ["fed-live", "Fed LIVE", "UCAzhpt9DmG6PnHXjmJTvRGQ"],
      ["ecb-live", "ECB LIVE", "UCXB8fM4VyQubRu3UVGhd3wA"],
      ["boj-live", "BOJ LIVE", "UC32Yu7NyStgmKYsXvYofPvQ"],
      ["boe-live", "BoE LIVE", "UCY70MMJ8Rj4wtwt7bVN6hIA"],
    ]);
    // 2026-12-27 oEmbed 실측 author_name과 맞는지
    expect(OFFICIAL_LIVE_EVENT_CHANNELS.every((c) => oEmbedAuthorMatchesChannel(c.authorName, c))).toBe(true);
    expect(liveTvChannelById("fed-live")?.channelId).toBe("UCAzhpt9DmG6PnHXjmJTvRGQ");
    // 중앙은행 채널은 채널 선택 상태기로도 쓸 수 있다(스위처에서 누르면 그 채널로 켜짐)
    const on = liveTvSwitchReducer(INITIAL_LIVE_TV_SWITCH_STATE, { type: "select", id: "bok-live" });
    expect(on).toEqual({ on: true, selectedId: "bok-live" });
    expect(activeLiveTvChannelId(on)).toBe("bok-live");
  });
});

describe("LIVE 방송 — 3키 자동 시작·자동 재생 확인·iframe 메시지", () => {
  it("임베드 URL은 enablejsapi=1을 넣고, origin을 주면 그대로 붙인다", () => {
    const plain = liveTvEmbedUrl("QB5BNdBFujE");
    expect(plain).toContain("enablejsapi=1");
    expect(plain).not.toContain("origin=");
    const withOrigin = liveTvEmbedUrl("QB5BNdBFujE", "https://crosscheckglobe.com");
    expect(withOrigin).toContain("enablejsapi=1");
    expect(withOrigin).toContain("origin=https%3A%2F%2Fcrosscheckglobe.com");
    expect(withOrigin).toContain("autoplay=1");
    expect(withOrigin).toContain("mute=0");
    expect(liveTvListeningMessage()).toContain('"event":"listening"');
    expect(liveTvPlayCommand()).toContain('"func":"playVideo"');
    expect(liveTvUnmuteCommand()).toContain('"func":"unMute"');
  });

  it("YouTube iframe postMessage를 조용히 읽는다 — 재생 중(1)·일시정지(2), 그 밖의 문자열은 무시", () => {
    expect(parseYoutubeIframeMessage(JSON.stringify({ event: "onStateChange", info: 1 }))).toEqual({
      event: "onStateChange",
      playerState: 1,
    });
    expect(
      parseYoutubeIframeMessage(JSON.stringify({ event: "infoDelivery", info: { playerState: 2 } })),
    ).toEqual({ event: "infoDelivery", playerState: 2 });
    expect(parseYoutubeIframeMessage("not json")).toEqual({ event: null, playerState: null });
    expect(parseYoutubeIframeMessage({})).toEqual({ event: null, playerState: null });
    expect(parseYoutubeIframeMessage(null)).toEqual({ event: null, playerState: null });
  });

  it("기본 방송 꺼짐 — 3키 진입 자동 시작은 PC 에서도 하지 않는다(2026-12-27 최신 지시)", () => {
    expect(TRADER_LIVE_TV_PREF_KEY).toBe("ccg-trader-live-tv-pref-v1");
    expect(parseTraderLiveTvPref("off")).toBe("off");
    expect(parseTraderLiveTvPref("on")).toBe("on");
    expect(parseTraderLiveTvPref(null)).toBeNull();
    expect(parseTraderLiveTvPref("junk")).toBeNull();
    // 자동 시작 스위치 자체가 OFF — 사용자가 「방송 🔊」를 누르기 전에는 소리가 나지 않는다
    expect(TRADER_LIVE_TV_AUTO_START_ENABLED).toBe(false);
    expect(shouldAutoStartTraderLiveTv({ mode: "trader", pref: null, blocked: false })).toBe(false);
    expect(shouldAutoStartTraderLiveTv({ mode: "trader", pref: "on", blocked: false })).toBe(false);
    expect(shouldAutoStartTraderLiveTv({ mode: "trader", pref: "off", blocked: false })).toBe(false);
    // 로딩 중·모바일·다른 모드·랜딩 가림에서도 당연히 false
    expect(shouldAutoStartTraderLiveTv({ mode: "trader", pref: null, blocked: true })).toBe(false);
    expect(shouldAutoStartTraderLiveTv({ mode: "observe", pref: null, blocked: false })).toBe(false);
    expect(shouldAutoStartTraderLiveTv({ mode: "trader", pref: null, blocked: false, hidden: true })).toBe(false);
    expect(shouldAutoStartTraderLiveTv({ mode: "trader", pref: null, blocked: false, loading: true })).toBe(false);
    expect(shouldAutoStartTraderLiveTv({ mode: "trader", pref: "on", blocked: false, loading: true })).toBe(false);
    expect(shouldAutoStartTraderLiveTv({ mode: "trader", pref: null, blocked: false, loading: false })).toBe(false);
  });

  it("3키 진입 판정과 로딩 차단 — 기본 꺼짐이라 로딩이 끝나도 자동 시작하지 않는다", () => {
    const gate = (over: Partial<Parameters<typeof shouldAutoStartOnTraderEntry>[1]> = {}) => ({
      mode: "trader",
      pref: null as "off" | "on" | null,
      blocked: false,
      hidden: false,
      loading: false,
      ...over,
    });
    // 첫 마운트가 로딩 중(트레이더 모드) → 시작 안 함
    expect(shouldAutoStartOnTraderEntry(null, gate({ loading: true }))).toBe(false);
    // 로딩이 끝난 순간(loading true → false)에도 기본 꺼짐 — 자동 시작 없음
    expect(shouldAutoStartOnTraderEntry({ mode: "trader", hidden: false, loading: true }, gate())).toBe(false);
    // observe → trader 진입 — 로딩 여부와 무관하게 자동 시작 없음
    expect(shouldAutoStartOnTraderEntry({ mode: "observe", hidden: false, loading: true }, gate({ loading: true }))).toBe(false);
    expect(shouldAutoStartOnTraderEntry({ mode: "observe", hidden: false, loading: false }, gate())).toBe(false);
    // 랜딩 막(hidden)이 걷힌 순간도 마찬가지
    expect(shouldAutoStartOnTraderEntry({ mode: "trader", hidden: true, loading: false }, gate())).toBe(false);
    // pref 가 "on" 이어도(이전에 수동으로 켰던 기억) 새 페이지의 자동 시작은 없다
    expect(shouldAutoStartOnTraderEntry(null, gate({ pref: "on" }))).toBe(false);
    // 기본 상태는 꺼짐 — 사용자가 누르기 전에는 iframe 이 마운트되지 않는다
    expect(INITIAL_LIVE_TV_SWITCH_STATE.on).toBe(false);
    // 수동 「방송 🔊」 클릭(toggle)은 즉시 켜진다
    const on = liveTvSwitchReducer(INITIAL_LIVE_TV_SWITCH_STATE, { type: "toggle" });
    expect(on.on).toBe(true);
    expect(activeLiveTvChannelId(on)).toBeTruthy();
    // 켜 둔 상태는 모드 전환에 쓰이는 상태가 아니라 이벤트로만 바뀐다 — off 를 누를 때만 꺼진다
    expect(liveTvSwitchReducer(on, { type: "toggle" }).on).toBe(false);
  });
});

describe("LIVE 방송 — #1338 공식 정부기관 라이브 16곳 연결(24/7 상시 제외 · 평소 숨김 · LIVE일 때만 등장)", () => {
  it("VERIFIED_GOV_LIVE_CHANNELS 16곳을 그대로 옮긴다 — id·채널 ID·oEmbed 이름(youtubeTitle)", () => {
    expect(GOVERNMENT_LIVE_EVENT_CHANNELS).toHaveLength(16);
    expect(GOVERNMENT_LIVE_EVENT_CHANNELS.map((c) => c.id)).toEqual(VERIFIED_GOV_LIVE_CHANNELS.map((c) => c.id));
    for (const channel of VERIFIED_GOV_LIVE_CHANNELS) {
      const mapped = GOVERNMENT_LIVE_EVENT_CHANNELS.find((c) => c.id === channel.id)!;
      expect(mapped.channelId, channel.id).toBe(channel.youtubeChannelId);
      // oEmbed author_name 대조에는 YouTube에 실제로 표시되는 이름(youtubeTitle)을 쓴다
      expect(mapped.authorName, channel.id).toBe(channel.youtubeTitle);
      expect(oEmbedAuthorMatchesChannel(channel.youtubeTitle, mapped), channel.id).toBe(true);
      expect(mapped.nameKo, channel.id).toBe(channel.labelKo);
      expect(mapped.nameEn, channel.id).toBe(channel.labelEn);
      expect(mapped.liveLabel, channel.id).toMatch(/ LIVE$/);
      expect(GOV_LIVE_SWITCH_LABELS[channel.id], channel.id).toBeTruthy();
    }
    expect(GOVERNMENT_LIVE_EVENT_CHANNELS.find((c) => c.id === "kr-ktv")?.liveLabel).toBe("KTV LIVE");
    expect(GOVERNMENT_LIVE_EVENT_CHANNELS.find((c) => c.id === "us-whitehouse")?.liveLabel).toBe("White House LIVE");
    expect(GOVERNMENT_LIVE_EVENT_CHANNELS.find((c) => c.id === "nato")?.liveLabel).toBe("NATO LIVE");
  });

  it("24/7 상시 라이브(CGTN·UN)는 자동 등장·자동 확대 목록에 없다", () => {
    expect(ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS.map((c) => c.id).sort()).toEqual(["cn-cgtn", "un"]);
    for (const alwaysOn of ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS) {
      expect(GOVERNMENT_LIVE_EVENT_CHANNELS.some((c) => c.id === alwaysOn.id), alwaysOn.id).toBe(false);
      expect(OFFICIAL_LIVE_AUTO_CHANNELS.some((c) => c.id === alwaysOn.id), alwaysOn.id).toBe(false);
      expect(ALL_TRADER_LIVE_TV_CHANNELS.some((c) => c.id === alwaysOn.id), alwaysOn.id).toBe(false);
      expect(liveTvChannelById(alwaysOn.id), alwaysOn.id).toBeNull();
    }
  });

  it("검증 보류·휴면 채널(cn-mfa-spokesperson·ru-mod·ru-mod-en)도 자동 등장 목록에 없다", () => {
    for (const id of ["cn-mfa-spokesperson", "ru-mod", "ru-mod-en"]) {
      expect(OFFICIAL_LIVE_AUTO_CHANNELS.some((c) => c.id === id), id).toBe(false);
      expect(liveTvChannelById(id), id).toBeNull();
    }
  });

  it("자동 등장 목록은 중앙은행 5 + 정부기관 16 = 21곳, 허용 목록은 8 + 21 = 29곳이며 id·채널 ID 중복이 0건이다", () => {
    expect(OFFICIAL_LIVE_AUTO_CHANNELS).toHaveLength(21);
    expect(OFFICIAL_LIVE_AUTO_CHANNELS.map((c) => c.id)).toEqual([
      ...OFFICIAL_LIVE_EVENT_CHANNELS.map((c) => c.id),
      ...GOVERNMENT_LIVE_EVENT_CHANNELS.map((c) => c.id),
    ]);
    expect(ALL_TRADER_LIVE_TV_CHANNELS).toHaveLength(29);
    expect(new Set(ALL_TRADER_LIVE_TV_CHANNELS.map((c) => c.id)).size).toBe(29);
    expect(new Set(ALL_TRADER_LIVE_TV_CHANNELS.map((c) => c.channelId)).size).toBe(29);
    expect(TRADER_LIVE_BATCH_OFFICIAL).toBe("official-live");
  });

  it("자동 확대 분류(sourceType)가 역할에 맞고 — 모두 shouldAutoExpandBroadcast 허용 분류다", () => {
    const byId = Object.fromEntries(GOVERNMENT_LIVE_EVENT_CHANNELS.map((c) => [c.id, c.sourceType]));
    expect(byId["kr-ktv"]).toBe("government");
    expect(byId["kr-mnd"]).toBe("defense");
    expect(byId["kr-mofa"]).toBe("diplomacy");
    expect(byId["us-whitehouse"]).toBe("government");
    expect(byId["us-state"]).toBe("diplomacy");
    expect(byId["us-dow"]).toBe("defense");
    expect(byId["jp-kantei"]).toBe("government");
    expect(byId["nato"]).toBe("international_org");
    expect(byId["ru-kremlin"]).toBe("government");
    expect(OFFICIAL_LIVE_EVENT_CHANNELS.every((c) => c.sourceType === "central_bank")).toBe(true);
    for (const channel of OFFICIAL_LIVE_AUTO_CHANNELS) {
      expect(["central_bank", "government", "diplomacy", "defense", "international_org"], channel.id).toContain(
        channel.sourceType,
      );
    }
  });

  it("정부기관 채널도 스위처에서 누르면 그 채널로 켜지고 도크가 그 채널의 /live 주소를 쓴다", () => {
    const on = liveTvSwitchReducer(INITIAL_LIVE_TV_SWITCH_STATE, { type: "select", id: "kr-ktv" });
    expect(on).toEqual({ on: true, selectedId: "kr-ktv" });
    expect(activeLiveTvChannelId(on)).toBe("kr-ktv");
    const ktv = liveTvChannelById("kr-ktv")!;
    expect(liveTvChannelPageUrl(ktv)).toBe("https://www.youtube.com/channel/UCIMOytYIzaUpoAM2bpT4JZQ/live");
    expect(liveTvChannelById("us-whitehouse")?.nameKo).toBe("미국 백악관");
    expect(liveTvChannelById("nato")?.nameKo).toBe("나토(북대서양조약기구)");
  });
});
