import { describe, expect, it } from "vitest";
import {
  DEFAULT_TRADER_LIVE_CHANNEL_ID,
  INITIAL_LIVE_TV_SWITCH_STATE,
  TRADER_LIVE_TV_CHANNELS,
  activeLiveTvChannelId,
  liveTvChannelById,
  liveTvChannelPageUrl,
  liveTvEmbedUrl,
  liveTvRenderPlan,
  liveTvStatusLabel,
  liveTvSwitchReducer,
  liveTvWatchUrl,
  oEmbedAuthorMatchesChannel,
  parseYoutubeChannelLiveHtml,
  parseYoutubeOEmbed,
  type LiveTvSwitchState,
} from "@/lib/traderLiveTv";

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
  it("공식 채널 8개(Bloomberg · Yahoo Finance · Sky News · Al Jazeera English · DW News · Reuters · 연합뉴스TV · 日テレNEWS)의 ID가 유일하다", () => {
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
      "연합뉴스TV",
      "日テレNEWS (닛폰TV)",
    ]) {
      expect(TRADER_LIVE_TV_CHANNELS.some((c) => c.nameEn === name || c.nameKo === name), name).toBe(true);
    }
    expect(liveTvChannelById("bloomberg")?.channelId).toBe("UCIALMKvObZNtJ6AmdCLP7Lg");
    expect(liveTvChannelById("yonhap-news-tv")).toMatchObject({
      channelId: "UCTHCOPwqNfZ0uiKOvFyhGwg",
      handle: "@yonhapnewstv23",
      authorName: "연합뉴스TV",
    });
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
    expect(oEmbedAuthorMatchesChannel("연합뉴스TV", liveTvChannelById("yonhap-news-tv")!)).toBe(true);
    expect(oEmbedAuthorMatchesChannel("다른 채널", liveTvChannelById("yonhap-news-tv")!)).toBe(false);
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
