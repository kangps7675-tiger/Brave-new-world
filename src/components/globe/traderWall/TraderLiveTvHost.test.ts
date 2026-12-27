import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TraderLiveTvHost } from "@/components/globe/traderWall/TraderLiveTvHost";
import type { LiveTvSwitchState } from "@/lib/traderLiveTv";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

const HOST_SRC = read("./TraderLiveTvHost.tsx");
const HOOK_SRC = read("./useTraderLiveTv.ts");
const SWITCH_SRC = read("./TraderLiveTvSwitch.tsx");
const DASHBOARD_SRC = read("../../GlobeDashboard.tsx");
const ROUTE_SRC = read("../../../app/api/trader-live/route.ts");

function host(over: Partial<Parameters<typeof TraderLiveTvHost>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(TraderLiveTvHost, {
      lang: "ko",
      mode: "observe",
      compact: false,
      blocked: false,
      state: { on: false, selectedId: null } as LiveTvSwitchState,
      expanded: false,
      onToggleExpanded: () => {},
      onToggle: () => {},
      onOff: () => {},
      ...over,
    }),
  );
}

describe("3키 LIVE 방송 영구 호스트 — 모드 1·2·3 공통, 끊김 0", () => {
  it("모바일(compact)과 모바일 소리 차단(blocked)에서는 아무것도 그리지 않는다", () => {
    expect(host({ compact: true, state: { on: true, selectedId: "bloomberg" } })).toBe("");
    expect(host({ blocked: true, state: { on: true, selectedId: "bloomberg" } })).toBe("");
  });

  it("모드 1·2: 꺼져 있어도 작은 미니 컨트롤(방송 🔇)만 우측 하단에 뜨고 iframe은 없다", () => {
    for (const mode of ["observe", "tactical"] as const) {
      const html = host({ mode });
      expect(html).toContain("data-trader-live-tv-host");
      expect(html).toContain(`data-live-tv-mode="${mode}"`);
      expect(html).toContain("data-live-tv-mini-control");
      expect(html).toContain('data-live-tv-on="0"');
      expect(html).toContain("data-live-tv-mini-toggle");
      expect(html).toContain("data-live-tv-mini-icon=\"mute\"");
      expect(html).toContain("꺼짐");
      expect(html).not.toContain("data-live-tv-dock");
      expect(html).not.toContain("<iframe");
      expect(html).not.toContain("data-live-tv-mini-off");
    }
  });

  it("모드가 observe → tactical → trader로 바뀌어도 같은 호스트 자리에서 플레이어를 그린다(모드별 분기로 언마운트하지 않음)", () => {
    const on: LiveTvSwitchState = { on: true, selectedId: "bloomberg" };
    for (const mode of ["observe", "tactical", "trader"] as const) {
      const html = host({ mode, state: on });
      expect(html).toContain(`data-live-tv-mode="${mode}"`);
      expect(html).toContain("data-live-tv-dock");
      expect(html).toContain("data-live-tv-mini-control");
      expect(html).toContain("Bloomberg Television");
      expect(html).toContain("data-live-tv-mini-off");
      expect(html).toContain("w-[200px]");
      expect(html).toContain("h-[113px]");
    }
    // 소스: 도크는 mode 조건 없이 state.on && activeId 로만 그린다 — 모드 전환에 언마운트 0
    expect(HOST_SRC).toContain("{state.on && activeId ? (");
    expect(HOST_SRC).toContain("<TraderLiveTvDock");
    expect(HOST_SRC).not.toMatch(/<TraderLiveTvDock[^>]*key=/);
    expect(HOST_SRC).toContain("export const TraderLiveTvHost = memo(function TraderLiveTvHost");
    // 위치: 우측 하단 fixed, 트레이더 월은 (0,0), 1·2는 0.75rem — 상단 히어로·우측 범례 아님
    expect(HOST_SRC).toContain('mode === "trader" ? { right: 0, bottom: 0 } : { right: "0.75rem", bottom: "0.75rem" }');
    expect(HOST_SRC).toContain("pointer-events-none fixed flex flex-col items-end gap-1");
    expect(HOST_SRC).toContain("data-floating-obstacle=\"live-tv\"");
  });

  it("모드 3: 꺼져 있으면 머리 스위치가 맡으므로 미니 컨트롤·도크를 안 그린다", () => {
    const html = host({ mode: "trader" });
    expect(html).toContain('data-live-tv-mode="trader"');
    expect(html).not.toContain("data-live-tv-mini-control");
    expect(html).not.toContain("data-live-tv-dock");
  });

  it("확대 상태(확대 버튼·공식 생중계 자동 확대)는 도크에 그대로 전달되고, 크기 전환은 CSS 뿐이다", () => {
    const small = host({ mode: "trader", state: { on: true, selectedId: "fed-live" }, expanded: false });
    const big = host({ mode: "trader", state: { on: true, selectedId: "fed-live" }, expanded: true });
    expect(small).toContain('data-live-tv-expanded="0"');
    expect(big).toContain('data-live-tv-expanded="1"');
    expect(big).toContain("data-live-tv-expanded=\"1\"");
    expect(small).toContain("미 연준");
    expect(small).toContain("data-live-tv-expand");
    // 확대해도 도크·iframe 요소는 같고 클래스만 바뀐다
    expect(big).toContain("data-live-tv-dock");
    expect(SWITCH_SRC).toContain("w-[min(480px,calc(100vw-1rem))]");
    expect(SWITCH_SRC).toContain("h-[min(270px,calc(42dvh-4rem))]");
    expect(SWITCH_SRC).toContain("transition-[width,height] duration-200");
    // iframe key는 소리 켜기 재시도(playNonce)만 — 확대/축소와 무관
    expect(SWITCH_SRC).not.toContain("key={expanded");
  });

  it("확대가 방송을 강제로 켜거나 모바일 소리를 내지 않는다 — 꺼진 상태에 expanded 여도 도크 없음", () => {
    const html = host({ mode: "trader", state: { on: false, selectedId: "bloomberg" }, expanded: true });
    expect(html).not.toContain("data-live-tv-dock");
    expect(html).not.toContain("<iframe");
    expect(html).toContain('data-live-tv-expanded="0"');
  });
});

describe("방송 훅 — 자동 시작·끄기 기억·자동 확대·중앙은행 공식 LIVE", () => {
  it("3키 자동 시작(PC) · 직접 끄면 off 기억 · 모바일 즉시 차단", () => {
    expect(HOOK_SRC).toContain("shouldAutoStartTraderLiveTv({ mode, pref: prefRef.current, blocked: blockedNow, hidden })");
    expect(HOOK_SRC).toContain("if (blocked && state.on) dispatch({ type: \"off\" });");
    expect(HOOK_SRC).toContain("isMobileAudioBlocked()");
    expect(HOOK_SRC).toContain("setPref(\"off\")");
    expect(HOOK_SRC).toContain("setPref(\"on\")");
    expect(HOOK_SRC).toContain("TRADER_LIVE_TV_PREF_KEY");
    // 방송 OFF면 iframe 언마운트 — 도크는 state.on && activeId 일 때만
    expect(HOST_SRC).toContain("{state.on && activeId ? (");
  });

  it("자동 확대는 공식 생중계 시간 창·중앙은행 공식 LIVE에서만 — 일반 FLASH 사용 0", () => {
    expect(HOOK_SRC).toContain("shouldAutoExpandBroadcast({");
    expect(HOOK_SRC).toContain("events: OFFICIAL_LIVE_BRIEFINGS");
    expect(HOOK_SRC).toContain("liveBroadcasts");
    expect(HOOK_SRC).toContain("suppressedEventId: null");
    expect(HOOK_SRC).not.toContain("flashHero");
    expect(HOOK_SRC).not.toContain("breakingHeroes");
    expect(HOOK_SRC).not.toContain("data-trader-flash");
    // 사용자가 축소하면 같은 일정 동안 다시 자동 확대하지 않는다
    expect(HOOK_SRC).toContain("if (suppressedEventRef.current === active.id) return;");
    expect(HOOK_SRC).toContain("if (!next && activeEventRef.current) suppressedEventRef.current = activeEventRef.current;");
    // 방송이 꺼져 있거나 모바일이면 자동 확대 이펙트 자체가 돌지 않는다
    expect(HOOK_SRC).toContain("if (!state.on || blocked || hidden) return undefined;");
  });

  it("공식 라이브 확인(중앙은행 5 + 정부기관 16 = 21곳) — LIVE로 확인된 채널만 돌려주고 실패는 조용히 숨김", () => {
    expect(HOOK_SRC).toContain("OFFICIAL_LIVE_AUTO_CHANNELS");
    expect(HOOK_SRC).toContain("OFFICIAL_LIVE_POLL_MS = 5 * 60_000");
    // 5분마다 21번 따로 부르지 않고 배치 한 번으로 묻는다(서버·CDN 300초 캐시)
    expect(HOOK_SRC).toContain("`/api/trader-live?batch=${TRADER_LIVE_BATCH_OFFICIAL}`");
    expect(HOOK_SRC).toContain('row.state === "live"');
    expect(HOOK_SRC).toContain("if (!cancelled) setLive(found);");
    // 미방송(라이브 아님)이면 found에 안 들어가 빈 배열 → UI 0개
    expect(HOOK_SRC).toContain("liveIds.has(channel.id)");
    // 자동 확대 분류는 채널이 들고 있는 sourceType — 중앙은행·정부기관이 같은 규칙을 쓴다
    expect(HOOK_SRC).toContain("sourceType: channel.sourceType");
    // 서버 라우트는 CDN 300초 캐시로 요청 폭탄을 막는다
    expect(ROUTE_SRC).toContain("s-maxage=300");
    expect(ROUTE_SRC).toContain("ALL_TRADER_LIVE_TV_CHANNELS");
    expect(ROUTE_SRC).toContain("OFFICIAL_LIVE_AUTO_CHANNELS");
    expect(ROUTE_SRC).toContain("TRADER_LIVE_BATCH_OFFICIAL");
    // 스위처는 받은 LIVE 채널만 그린다(오프라인 버튼 5개를 늘여 놓지 않는다)
    expect(SWITCH_SRC).toContain("liveOfficialChannels.length > 0 ? (");
    expect(SWITCH_SRC).toContain("liveOfficialChannels.map((channel) => {");
    expect(SWITCH_SRC).toContain("data-live-tv-official-live=\"1\"");
    expect(SWITCH_SRC).toContain("EMPTY_OFFICIAL_LIVE_CHANNELS");
  });

  it("GlobeDashboard가 영구 호스트와 훅을 모드 조건 밖에서 렌더한다", () => {
    expect(DASHBOARD_SRC).toContain("const traderLiveTv = useTraderLiveTv({");
    expect(DASHBOARD_SRC).toContain("mode: globeMode");
    expect(DASHBOARD_SRC).toContain("hidden: landingCovered");
    const closeIdx = DASHBOARD_SRC.indexOf("</Suspense>\n      ) : null}");
    const hostIdx = DASHBOARD_SRC.indexOf("<TraderLiveTvHost");
    expect(closeIdx).toBeGreaterThan(-1);
    expect(hostIdx).toBeGreaterThan(closeIdx);
    expect(DASHBOARD_SRC).toContain("liveOfficialChannels={traderLiveTv.liveOfficialChannels}");
  });
});
