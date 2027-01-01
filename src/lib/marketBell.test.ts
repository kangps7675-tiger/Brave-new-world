import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MarketBellSwitch,
  MarketBellToast,
} from "@/components/globe/traderWall/MarketBellSwitch";
import {
  DEFAULT_MARKET_BELL_ENABLED,
  MARKET_BELL_CLOSE_MS,
  MARKET_BELL_LEAD_MS,
  MARKET_BELL_MARKETS,
  MARKET_BELL_MEMORY_KEY,
  MARKET_BELL_MEMORY_TTL_MS,
  MARKET_BELL_OPEN_MS,
  MARKET_BELL_PREF_KEY,
  MARKET_BELL_WINDOW_MS,
  decideMarketBellAction,
  detectDueMarketBell,
  isMarketBellPlaying,
  loadMarketBellMemory,
  marketBellDayKey,
  marketBellDurationMs,
  marketBellEventId,
  marketBellNotes,
  parseMarketBellPref,
  playMarketBell,
  prefersReducedMotion,
  readMarketBellEnabled,
  rememberMarketBell,
  resetMarketBellAudio,
  resetMarketBellMemory,
  runMarketBellTick,
  saveMarketBellMemory,
  stopMarketBell,
  writeMarketBellEnabled,
  zonedClockParts,
  zonedWallTimeToUtcMs,
} from "@/lib/marketBell";

/**
 * 장 시작·마감 벨 — 시간표 판정(서머타임·주말·±60초 창·중복 방지), Web Audio 합성,
 * 모바일 차단, 방송 충돌 규칙 3가지를 고정한다.
 */

const at = (iso: string) => Date.parse(iso);
const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

const MARKET_BELL_SRC = read("src/lib/marketBell.ts");
const HOOK_SRC = read("src/components/globe/traderWall/useMarketBell.ts");
const SWITCH_SRC = read("src/components/globe/traderWall/MarketBellSwitch.tsx");
const DASHBOARD_SRC = (read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardWatchers.tsx"));

function eventOf(iso: string, market: string, kind: string) {
  return detectDueMarketBell(at(iso)).find((e) => e.market === market && e.kind === kind);
}

/* ───────────── 가짜 AudioContext / localStorage ───────────── */

type FakeParam = {
  value: number;
  peak: number;
  min: number;
  ramps: Array<{ value: number; at: number }>;
  cancelCalls: number;
  setValueAtTime: (v: number, t: number) => void;
  exponentialRampToValueAtTime: (v: number, t: number) => void;
  cancelScheduledValues: (t: number) => void;
};

function fakeParam(): FakeParam {
  const param: FakeParam = {
    value: 0,
    peak: 0,
    min: Number.POSITIVE_INFINITY,
    ramps: [],
    cancelCalls: 0,
    setValueAtTime(v: number) {
      param.value = v;
      param.peak = Math.max(param.peak, v);
      param.min = Math.min(param.min, v);
    },
    exponentialRampToValueAtTime(v: number, t: number) {
      param.value = v;
      param.peak = Math.max(param.peak, v);
      param.min = Math.min(param.min, v);
      param.ramps.push({ value: v, at: t });
    },
    cancelScheduledValues() {
      param.cancelCalls += 1;
    },
  };
  return param;
}

type FakeOsc = {
  type: string;
  frequency: FakeParam;
  startedAt: number | null;
  stoppedAt: number | null;
  stopCalls: number[];
  disconnected: boolean;
};

type FakeGain = { gain: FakeParam; disconnected: boolean };

type FakeStore = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function fakeStore(initial: Record<string, string> = {}): FakeStore {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

function installAudio(
  state: AudioContextState = "running",
  opts: { store?: FakeStore; reducedMotion?: boolean; mobile?: boolean } = {},
) {
  const oscillators: FakeOsc[] = [];
  const gains: FakeGain[] = [];
  let resumeCalls = 0;

  class FakeAudioContext {
    state = state;
    currentTime = 10;
    destination = {};
    resume() {
      resumeCalls += 1;
      return state === "running" ? Promise.resolve() : Promise.reject(new Error("not allowed"));
    }
    createOscillator(): FakeOsc {
      const osc: FakeOsc = {
        type: "",
        frequency: fakeParam(),
        startedAt: null,
        stoppedAt: null,
        stopCalls: [],
        disconnected: false,
      };
      Object.assign(osc, {
        connect: () => undefined,
        start: (when: number) => {
          osc.startedAt = when;
        },
        stop: (when?: number) => {
          osc.stopCalls.push(when ?? -1);
          osc.stoppedAt = when ?? -1;
        },
        disconnect: () => {
          osc.disconnected = true;
        },
      });
      oscillators.push(osc);
      return osc;
    }
    createGain(): FakeGain {
      const gain: FakeGain = { gain: fakeParam(), disconnected: false };
      Object.assign(gain, {
        connect: () => undefined,
        disconnect: () => {
          gain.disconnected = true;
        },
      });
      gains.push(gain);
      return gain;
    }
  }

  const store = opts.store ?? fakeStore();
  const win: Record<string, unknown> = {
    AudioContext: FakeAudioContext,
    localStorage: store,
    dispatchEvent: () => true,
    matchMedia: (query: string) => ({ matches: Boolean(opts.reducedMotion) && query.includes("reduce") }),
  };
  if (opts.mobile) win.__vgMobileAudioBlocked = true;
  vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124" });
  return { oscillators, gains, resumeCalls: () => resumeCalls };
}

beforeEach(() => {
  resetMarketBellAudio();
  resetMarketBellMemory();
});

afterEach(() => {
  resetMarketBellAudio();
  resetMarketBellMemory();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/* ───────────── 시간표 · 판정 ───────────── */

describe("장 시작·마감 벨 — 시간표(4개 거래소, DST 자동)", () => {
  it("NYSE·KRX·도쿄 TSE·런던 LSE 4곳의 시간대와 정규장 시각이 맞다", () => {
    expect(MARKET_BELL_MARKETS.map((m) => m.id)).toEqual(["nyse", "krx", "tse", "lse"]);
    const byId = Object.fromEntries(MARKET_BELL_MARKETS.map((m) => [m.id, m]));
    expect(byId.nyse).toMatchObject({
      timeZone: "America/New_York",
      open: { hour: 9, minute: 30 },
      close: { hour: 16, minute: 0 },
    });
    expect(byId.krx).toMatchObject({
      timeZone: "Asia/Seoul",
      open: { hour: 9, minute: 0 },
      close: { hour: 15, minute: 30 },
    });
    // 도쿄는 2024-11-05부터 15:30 마감
    expect(byId.tse).toMatchObject({
      timeZone: "Asia/Tokyo",
      open: { hour: 9, minute: 0 },
      close: { hour: 15, minute: 30 },
    });
    expect(byId.lse).toMatchObject({
      timeZone: "Europe/London",
      open: { hour: 8, minute: 0 },
      close: { hour: 16, minute: 30 },
    });
  });

  it("UTC 오프셋을 하드코딩하지 않고 Intl.DateTimeFormat으로 시간대를 읽는다", () => {
    expect(MARKET_BELL_SRC).toContain("Intl.DateTimeFormat");
    expect(MARKET_BELL_SRC).toContain("America/New_York");
    expect(MARKET_BELL_SRC).toContain("Asia/Seoul");
    expect(MARKET_BELL_SRC).toContain("Asia/Tokyo");
    expect(MARKET_BELL_SRC).toContain("Europe/London");
    expect(MARKET_BELL_SRC).not.toMatch(/UTC[+-]\s*\d/);
    expect(MARKET_BELL_SRC).not.toMatch(/\b(?:offsetHours|hoursOffset|utcOffset)\b/);
  });

  it("겨울(표준시)과 여름(서머타임)에 NYSE 개장·마감이 1시간씩 달라진다", () => {
    // 2026-01-05(월) EST(UTC-5): 09:30 → 14:30 UTC, 16:00 → 21:00 UTC
    const winterOpen = eventOf("2026-01-05T14:30:00Z", "nyse", "open")!;
    const winterClose = eventOf("2026-01-05T21:00:00Z", "nyse", "close")!;
    expect(winterOpen.eventAt).toBe(at("2026-01-05T14:30:00Z"));
    expect(winterClose.eventAt).toBe(at("2026-01-05T21:00:00Z"));
    expect(winterOpen.labelKo).toBe("NYSE 개장");
    expect(winterClose.labelKo).toBe("NYSE 마감");
    expect(winterOpen.dayKey).toBe("2026-01-05");

    // 2026-07-14(화) EDT(UTC-4): 09:30 → 13:30 UTC, 16:00 → 20:00 UTC
    expect(eventOf("2026-07-14T13:30:00Z", "nyse", "open")?.eventAt).toBe(at("2026-07-14T13:30:00Z"));
    expect(eventOf("2026-07-14T20:00:00Z", "nyse", "close")?.eventAt).toBe(at("2026-07-14T20:00:00Z"));
    // 여름에는 14:30 UTC가 개장 시각이 아니다(1시간 뒤 = 10:30 EDT)
    expect(eventOf("2026-07-14T14:30:00Z", "nyse", "open")).toBeUndefined();
    // 겨울에는 13:30 UTC가 아니다
    expect(eventOf("2026-01-05T13:30:00Z", "nyse", "open")).toBeUndefined();
  });

  it("서머타임 전환일을 넘긴 월요일에도 NYSE·LSE 개장이 현지 정각에 맞는다", () => {
    // 미국 DST 2026-03-08(일) 시작 → 2026-03-06(금) 14:30 UTC vs 2026-03-09(월) 13:30 UTC
    expect(eventOf("2026-03-06T14:30:00Z", "nyse", "open")?.eventAt).toBe(at("2026-03-06T14:30:00Z"));
    expect(eventOf("2026-03-09T13:30:00Z", "nyse", "open")?.eventAt).toBe(at("2026-03-09T13:30:00Z"));
    // 영국 DST 2026-03-29(일) 시작 → 2026-03-27(금) 08:00 UTC vs 2026-03-30(월) 07:00 UTC
    expect(eventOf("2026-03-27T08:00:00Z", "lse", "open")?.eventAt).toBe(at("2026-03-27T08:00:00Z"));
    expect(eventOf("2026-03-30T07:00:00Z", "lse", "open")?.eventAt).toBe(at("2026-03-30T07:00:00Z"));
    // 영국 겨울(2026-01-05) LSE 08:00 GMT = 08:00 UTC, 마감 16:30 UTC
    expect(eventOf("2026-01-05T08:00:00Z", "lse", "open")?.eventAt).toBe(at("2026-01-05T08:00:00Z"));
    expect(eventOf("2026-01-05T16:30:00Z", "lse", "close")?.eventAt).toBe(at("2026-01-05T16:30:00Z"));
    // 영국 여름(2026-07-14) LSE 08:00 BST = 07:00 UTC, 마감 15:30 UTC
    expect(eventOf("2026-07-14T07:00:00Z", "lse", "open")?.eventAt).toBe(at("2026-07-14T07:00:00Z"));
    expect(eventOf("2026-07-14T15:30:00Z", "lse", "close")?.eventAt).toBe(at("2026-07-14T15:30:00Z"));
  });

  it("KRX·TSE는 서머타임이 없고, 09:00 KST/JST 개장이 같은 순간에 함께 잡힌다", () => {
    // 2026-01-05 09:00 KST = 00:00 UTC · 09:00 JST = 00:00 UTC
    const due = detectDueMarketBell(at("2026-01-05T00:00:00Z"));
    expect(due.map((e) => e.id).sort()).toEqual(["krx:open:2026-01-05", "tse:open:2026-01-05"]);
    // 여름에도 같다
    const summer = detectDueMarketBell(at("2026-07-14T00:00:00Z"));
    expect(summer.map((e) => e.id).sort()).toEqual(["krx:open:2026-07-14", "tse:open:2026-07-14"]);
    // 마감 15:30 KST/JST = 06:30 UTC
    expect(eventOf("2026-07-14T06:30:00Z", "krx", "close")?.eventAt).toBe(at("2026-07-14T06:30:00Z"));
    expect(eventOf("2026-07-14T06:30:00Z", "tse", "close")?.eventAt).toBe(at("2026-07-14T06:30:00Z"));
    // 15:00은 더 이상 TSE 마감이 아니다(2024-11-05 연장)
    expect(eventOf("2026-07-14T06:00:00Z", "tse", "close")).toBeUndefined();
    expect(zonedClockParts(at("2026-07-14T06:30:00Z"), "Asia/Tokyo")).toMatchObject({ hour: 15, minute: 30 });
  });

  it("zonedWallTimeToUtcMs는 벽시계 → UTC를 두 오프셋으로 맞춘다", () => {
    expect(zonedWallTimeToUtcMs(2026, 12, 21, 9, 30, "America/New_York")).toBe(at("2026-12-21T14:30:00Z"));
    expect(zonedWallTimeToUtcMs(2026, 7, 14, 9, 30, "America/New_York")).toBe(at("2026-07-14T13:30:00Z"));
    expect(zonedWallTimeToUtcMs(2026, 12, 21, 9, 0, "Asia/Seoul")).toBe(at("2026-12-21T00:00:00Z"));
    expect(marketBellDayKey({ year: 2026, month: 1, day: 5 })).toBe("2026-01-05");
    expect(marketBellEventId("nyse", "open", "2026-01-05")).toBe("nyse:open:2026-01-05");
  });
});

describe("장 시작·마감 벨 — ±60초 창 · 주말 제외 · 중복 방지", () => {
  it("정각 ±60초 안에서만 잡고, 경계 밖은 잡지 않는다", () => {
    const t = at("2026-12-21T14:30:00Z"); // 월요일 NYSE 개장
    expect(detectDueMarketBell(t + MARKET_BELL_WINDOW_MS).some((e) => e.id === "nyse:open:2026-12-21")).toBe(true);
    expect(detectDueMarketBell(t - MARKET_BELL_WINDOW_MS).some((e) => e.id === "nyse:open:2026-12-21")).toBe(true);
    expect(detectDueMarketBell(t + MARKET_BELL_WINDOW_MS + 1).some((e) => e.id === "nyse:open:2026-12-21")).toBe(false);
    expect(detectDueMarketBell(t - MARKET_BELL_WINDOW_MS - 1).some((e) => e.id === "nyse:open:2026-12-21")).toBe(false);
    // 창 한가운데면 secondsFromEvent(초)가 정확하다
    expect(eventOf("2026-12-21T14:30:00Z", "nyse", "open")?.secondsFromEvent).toBe(0);
    expect(eventOf("2026-12-21T14:31:00Z", "nyse", "open")?.secondsFromEvent).toBe(60);
    expect(eventOf("2026-12-21T14:29:00Z", "nyse", "open")?.secondsFromEvent).toBe(-60);
  });

  it("주말(거래소 현지 토·일)에는 울리지 않는다", () => {
    // 2026-12-26(토) 14:30 UTC = NYSE 정각(토요일) — 제외
    expect(detectDueMarketBell(at("2026-12-26T14:30:00Z")).some((e) => e.market === "nyse")).toBe(false);
    // 2026-12-27(일) 00:00 UTC = KRX·TSE 09:00 KST/JST 일요일 — 제외
    expect(detectDueMarketBell(at("2026-12-27T00:00:00Z"))).toEqual([]);
    // 2026-12-28(월) 00:00 UTC = 월요일 개장 — 잡힌다
    expect(detectDueMarketBell(at("2026-12-28T00:00:00Z")).map((e) => e.id).sort()).toEqual([
      "krx:open:2026-12-28",
      "tse:open:2026-12-28",
    ]);
  });

  it("이미 울린 이벤트(fired)는 다시 잡지 않고, 다음 날 같은 이벤트는 새 키로 잡는다", () => {
    const t = at("2026-12-21T14:30:00Z");
    const id = "nyse:open:2026-12-21";
    expect(detectDueMarketBell(t, [id])).toEqual([]);
    expect(detectDueMarketBell(t + 30_000, [id])).toEqual([]);
    // 다음 날(2026-12-22 화)은 새 키
    const next = detectDueMarketBell(at("2026-12-22T14:30:00Z"), [id]);
    expect(next.find((e) => e.market === "nyse")?.id).toBe("nyse:open:2026-12-22");
  });

  it("이벤트 id는 시장·종류·현지 날짜 세 조각이다", () => {
    const ev = eventOf("2026-12-21T14:30:00Z", "nyse", "open")!;
    expect(ev.id).toBe("nyse:open:2026-12-21");
    expect(ev.dayKey).toBe("2026-12-21");
    expect(ev.badge).toBe("NYSE");
    expect(ev.labelEn).toBe("NYSE open");
  });

  it("발동 기록은 저장소에 남고 이틀 넘은 기록은 버린다", () => {
    const store = fakeStore();
    const fake = {
      localStorage: store,
      sessionStorage: fakeStore(),
    };
    vi.stubGlobal("window", fake);

    const now = at("2026-12-21T14:31:00Z");
    const event = eventOf("2026-12-21T14:31:00Z", "nyse", "open")!;
    const memory = rememberMarketBell([], event, now);
    expect(memory).toHaveLength(1);
    expect(rememberMarketBell(memory, event, now + 1000)).toHaveLength(1);

    saveMarketBellMemory(memory, now);
    expect(store.getItem(MARKET_BELL_MEMORY_KEY)).toContain(event.id);
    expect(loadMarketBellMemory(now).map((entry) => entry.key)).toEqual([event.id]);
    // 이틀 뒤에는 기록이 지워진다
    expect(loadMarketBellMemory(now + MARKET_BELL_MEMORY_TTL_MS + 3_600_000)).toEqual([]);
    resetMarketBellMemory();
    expect(store.getItem(MARKET_BELL_MEMORY_KEY)).toBeNull();
  });

  it("localStorage를 못 쓰면 sessionStorage로 기억한다", () => {
    const session = fakeStore();
    const win = {
      get localStorage(): Storage {
        throw new Error("blocked");
      },
      sessionStorage: session,
    };
    vi.stubGlobal("window", win);
    const now = at("2026-12-21T14:31:00Z");
    const event = eventOf("2026-12-21T14:31:00Z", "nyse", "open")!;
    saveMarketBellMemory(rememberMarketBell([], event, now), now);
    expect(session.getItem(MARKET_BELL_MEMORY_KEY)).toContain(event.id);
    expect(loadMarketBellMemory(now).map((entry) => entry.key)).toEqual([event.id]);
  });
});

describe("장 시작·마감 벨 — 토글 선호(기본 ON · localStorage 기억)", () => {
  it("저장값이 없거나 깨졌으면 기본 ON, off만 끔", () => {
    expect(DEFAULT_MARKET_BELL_ENABLED).toBe(true);
    expect(parseMarketBellPref("on")).toBe("on");
    expect(parseMarketBellPref("1")).toBe("on");
    expect(parseMarketBellPref("off")).toBe("off");
    expect(parseMarketBellPref("0")).toBe("off");
    expect(parseMarketBellPref(null)).toBeNull();
    expect(parseMarketBellPref("junk")).toBeNull();
  });

  it("읽기·쓰기가 저장소에 오간다", () => {
    const store = fakeStore();
    vi.stubGlobal("window", { localStorage: store });
    expect(readMarketBellEnabled()).toBe(true);
    writeMarketBellEnabled(false);
    expect(store.getItem(MARKET_BELL_PREF_KEY)).toBe("off");
    expect(readMarketBellEnabled()).toBe(false);
    writeMarketBellEnabled(true);
    expect(readMarketBellEnabled()).toBe(true);
    store.setItem(MARKET_BELL_PREF_KEY, "junk");
    expect(readMarketBellEnabled()).toBe(true);
  });
});

/* ───────────── 방송 충돌 규칙 3가지 ───────────── */

describe("장 시작·마감 벨 — 방송 충돌 규칙(영상 켰을 때는 하지 말고 껐을 때만)", () => {
  const base = { bellEnabled: true, mobileBlocked: false, reducedMotion: false };

  it("① 방송 재생 중(liveTvActive=true)에 정각 → 소리는 스킵, 토스트만 띄운다", () => {
    expect(decideMarketBellAction({ ...base, liveTvActive: true })).toBe("toast-only");

    const play = vi.fn(() => true);
    const result = runMarketBellTick({
      nowMs: at("2026-12-21T14:30:00Z"),
      fired: [],
      liveTvActive: true,
      bellEnabled: true,
      mobileBlocked: false,
      reducedMotion: false,
      play,
    });
    expect(play).not.toHaveBeenCalled();
    expect(result.played).toBe(false);
    expect(result.handled.map((h) => h.action)).toEqual(["toast-only"]);
    expect(result.toastEvents.map((e) => e.labelKo)).toEqual(["NYSE 개장"]);
  });

  it("② 벨이 울리는 도중 방송이 켜지면 stopMarketBell이 오실레이터·게인을 그 자리에서 끊는다", () => {
    const audio = installAudio("running");
    expect(playMarketBell("open")).toBe(true);
    expect(isMarketBellPlaying()).toBe(true);
    expect(audio.oscillators.length).toBeGreaterThan(0);

    // 유튜브 방송이 켜지는 순간 — 실행 중인 오실레이터와 게인을 즉시 stop·분리한다
    expect(stopMarketBell()).toBe(true);
    expect(isMarketBellPlaying()).toBe(false);
    for (const osc of audio.oscillators) {
      expect(osc.stopCalls.length).toBeGreaterThanOrEqual(2); // 예약 stop + 즉시 stop
      expect(osc.stoppedAt).toBeLessThan(osc.startedAt ?? Number.POSITIVE_INFINITY);
      expect(osc.disconnected).toBe(true);
    }
    for (const gain of audio.gains) {
      expect(gain.disconnected).toBe(true);
      expect(gain.gain.cancelCalls).toBeGreaterThan(0);
    }
    // 한 번 더 불러도 조용하다(울리는 벨 없음)
    expect(stopMarketBell()).toBe(false);

    // 훅은 liveTvActive가 true가 되는 순간 stopMarketBell을 부른다
    expect(HOOK_SRC).toContain("if (liveTvActive) stopMarketBell();");
    expect(HOOK_SRC).toContain("liveTvActiveRef.current = liveTvActive;");
    expect(HOOK_SRC).toContain("liveTvActive: liveTvActiveRef.current,");
    expect(DASHBOARD_SRC).toContain("liveTvActive: traderLiveTv.state.on");
  });

  it("③ 방송이 꺼져 있을 때(liveTvActive=false)만 벨 소리를 낸다", () => {
    expect(decideMarketBellAction({ ...base, liveTvActive: false })).toBe("ring");

    const audio = installAudio("running");
    const result = runMarketBellTick({
      nowMs: at("2026-12-21T14:30:00Z"),
      fired: [],
      liveTvActive: false,
      bellEnabled: true,
      mobileBlocked: false,
      reducedMotion: false,
    });
    expect(result.played).toBe(true);
    expect(result.toastEvents.map((e) => e.labelKo)).toEqual(["NYSE 개장"]);
    expect(isMarketBellPlaying()).toBe(true);
    expect(audio.oscillators.length).toBe(marketBellNotes("open").length);
    // 실제로 소리를 걸었다
    expect(audio.oscillators.every((osc) => osc.startedAt != null)).toBe(true);
  });

  it("벨 끔·모바일 차단이면 아무것도 안 하고(토스트·소리 0), 모션 줄이기면 소리만 스킵한다", () => {
    const play = vi.fn(() => true);
    const tick = (over: Partial<Parameters<typeof runMarketBellTick>[0]>) =>
      runMarketBellTick({
        nowMs: at("2026-12-21T14:30:00Z"),
        fired: [],
        liveTvActive: false,
        bellEnabled: true,
        mobileBlocked: false,
        reducedMotion: false,
        play,
        ...over,
      });

    const off = tick({ bellEnabled: false });
    expect(off.handled.map((h) => h.action)).toEqual(["silent"]);
    expect(off.toastEvents).toEqual([]);
    expect(off.played).toBe(false);
    expect(play).not.toHaveBeenCalled();

    const mobile = tick({ mobileBlocked: true });
    expect(mobile.handled.map((h) => h.action)).toEqual(["silent"]);
    expect(mobile.toastEvents).toEqual([]);
    expect(play).not.toHaveBeenCalled();

    const reduced = tick({ reducedMotion: true });
    expect(reduced.handled.map((h) => h.action)).toEqual(["toast-only"]);
    expect(reduced.toastEvents.length).toBe(1);
    expect(reduced.played).toBe(false);
    expect(play).not.toHaveBeenCalled();
  });

  it("한 확인에 KRX·TSE처럼 두 거래소가 동시에 열려도 벨은 한 번만 울리고 토스트는 둘 다 적는다", () => {
    const play = vi.fn(() => true);
    const result = runMarketBellTick({
      nowMs: at("2026-12-28T00:00:00Z"), // 월요일 09:00 KST/JST
      fired: [],
      liveTvActive: false,
      bellEnabled: true,
      mobileBlocked: false,
      reducedMotion: false,
      play,
    });
    expect(play).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledWith("open");
    expect(result.toastEvents.map((e) => e.labelKo)).toEqual(["KRX 개장", "TSE 개장"]);
  });

  it("정각보다 너무 이르면(±60초 창 안이어도) 다음 확인으로 미루고, 정각 2초 전부터 운다", () => {
    const play = vi.fn(() => true);
    const tick = (iso: string) =>
      runMarketBellTick({
        nowMs: at(iso),
        fired: [],
        liveTvActive: false,
        bellEnabled: true,
        mobileBlocked: false,
        reducedMotion: false,
        play,
      });
    // 30초 전 — 창 안이지만 아직 이르다: 아무것도 하지 않고 기억하지도 않는다
    const early = tick("2026-12-21T14:29:30Z");
    expect(early.handled).toEqual([]);
    expect(early.toastEvents).toEqual([]);
    expect(early.played).toBe(false);
    expect(play).not.toHaveBeenCalled();
    // 정각 2초 전 — 울린다
    expect(MARKET_BELL_LEAD_MS).toBe(2_000);
    const lead = tick("2026-12-21T14:29:58Z");
    expect(lead.handled.map((h) => h.event.labelKo)).toEqual(["NYSE 개장"]);
    expect(play).toHaveBeenCalledTimes(1);
    // 늦게 깨어난 경우(+60초 안)는 그 자리에서 울린다
    play.mockClear();
    const late = tick("2026-12-21T14:30:45Z");
    expect(late.handled.map((h) => h.event.labelKo)).toEqual(["NYSE 개장"]);
    expect(play).toHaveBeenCalledTimes(1);
  });
});

/* ───────────── Web Audio 합성 ───────────── */

describe("장 시작·마감 벨 — Web Audio 황동 벨 합성", () => {
  it("개장은 맑고 경쾌한 3연타, 마감은 깊고 안정적인 2연타 — 1.2~1.8초 안", () => {
    const open = marketBellNotes("open");
    const close = marketBellNotes("close");
    // 타격 시각(ms) 종류 — 개장 3개, 마감 2개
    expect(Array.from(new Set(open.map((n) => n.atMs)))).toEqual([0, 300, 600]);
    expect(Array.from(new Set(close.map((n) => n.atMs)))).toEqual([0, 520]);
    // 개장 기본음(최저 아닌 prime 배음)이 마감보다 높다 — 맑고 경쾌 vs 깊고 안정
    expect(Math.max(...open.map((n) => n.freq))).toBeGreaterThan(Math.max(...close.map((n) => n.freq)));
    // 전체 길이 1.2~1.8초
    expect(marketBellDurationMs("open")).toBe(MARKET_BELL_OPEN_MS);
    expect(marketBellDurationMs("close")).toBe(MARKET_BELL_CLOSE_MS);
    for (const ms of [marketBellDurationMs("open"), marketBellDurationMs("close")]) {
      expect(ms).toBeGreaterThanOrEqual(1_200);
      expect(ms).toBeLessThanOrEqual(1_800);
    }
    expect(open.every((n) => n.gain > 0 && n.durationMs > 0 && n.freq > 0)).toBe(true);
    expect(close.every((n) => n.gain > 0 && n.durationMs > 0 && n.freq > 0)).toBe(true);
  });

  it("소리는 파일 없이 Web Audio로 합성한다 — mp3·저작권 0원", () => {
    expect(MARKET_BELL_SRC).toContain("createOscillator");
    expect(MARKET_BELL_SRC).toContain("createGain");
    expect(MARKET_BELL_SRC).not.toMatch(/\.mp3/);
    expect(MARKET_BELL_SRC).not.toContain("new Audio(");
  });

  it("실제로 울린다 — 개장은 3연타 음 수만큼 오실레이터를 걸고 포락선을 붙인다", () => {
    const audio = installAudio("running");
    expect(playMarketBell("open")).toBe(true);
    expect(audio.oscillators).toHaveLength(marketBellNotes("open").length);
    expect(isMarketBellPlaying()).toBe(true);
    const first = audio.oscillators[0]!;
    expect(first.type).toBe("sine");
    expect(first.startedAt).toBeGreaterThanOrEqual(10);
    expect((first.stoppedAt ?? 0) - (first.startedAt ?? 0)).toBeGreaterThan(0);
    expect(audio.gains[0]!.gain.peak).toBeGreaterThan(0.001);
    expect(audio.gains[0]!.gain.ramps.length).toBeGreaterThan(0);
    // 마감은 더 낮고 길다
    resetMarketBellAudio();
    const closeAudio = installAudio("running");
    expect(playMarketBell("close")).toBe(true);
    expect(closeAudio.oscillators).toHaveLength(marketBellNotes("close").length);
  });

  it("모바일 소리 차단 기기에서는 울리지 않는다 — 오실레이터 0", () => {
    const audio = installAudio("running", { mobile: true });
    expect(playMarketBell("open")).toBe(false);
    expect(audio.oscillators).toHaveLength(0);
    expect(isMarketBellPlaying()).toBe(false);
  });

  it("prefers-reduced-motion이면 예외 없이 조용히 건너뛴다", () => {
    const audio = installAudio("running", { reducedMotion: true });
    expect(prefersReducedMotion()).toBe(true);
    expect(playMarketBell("open")).toBe(false);
    expect(audio.oscillators).toHaveLength(0);
  });

  it("AudioContext가 잠겨 있으면 깨워만 보고 조용히 false(예외 없음)", () => {
    const audio = installAudio("suspended");
    expect(playMarketBell("open")).toBe(false);
    expect(audio.resumeCalls()).toBeGreaterThan(0);
    expect(audio.oscillators).toHaveLength(0);
    expect(isMarketBellPlaying()).toBe(false);
  });

  it("브라우저 밖(SSR)·AudioContext 없음·AudioContext 생성 실패에서도 던지지 않고 false다", () => {
    vi.unstubAllGlobals();
    expect(typeof window).toBe("undefined");
    expect(() => playMarketBell("open")).not.toThrow();
    expect(playMarketBell("open")).toBe(false);
    expect(() => stopMarketBell()).not.toThrow();
    resetMarketBellAudio();

    const store = fakeStore();
    vi.stubGlobal("window", { localStorage: store });
    expect(playMarketBell("open")).toBe(false);
    resetMarketBellAudio();

    class ThrowingAudioContext {
      constructor() {
        throw new Error("no audio device");
      }
    }
    vi.stubGlobal("window", { localStorage: store, AudioContext: ThrowingAudioContext });
    expect(() => playMarketBell("open")).not.toThrow();
    expect(playMarketBell("open")).toBe(false);
  });
});

/* ───────────── 화면 배선(소스 검사) ───────────── */

describe("장 시작·마감 벨 — 화면 배선", () => {
  it("PC 전용·모바일 차단: 훅과 토글 UI가 compact·모바일 소리 차단에서 돌지 않는다", () => {
    expect(HOOK_SRC).toContain("if (compact || mobileBlocked || hidden) return undefined;");
    expect(HOOK_SRC).toContain("isMobileAudioBlocked()");
    expect(SWITCH_SRC).toContain("if (compact || blocked || hidden) return null;");
    expect(SWITCH_SRC).toContain("isMobileAudioBlocked()");
    expect(SWITCH_SRC).toContain("motion-reduce:transition-none");
    // 훅은 10초마다 정각 ±60초 창을 확인한다
    expect(HOOK_SRC).toContain("window.setInterval(check, MARKET_BELL_CHECK_MS)");
    expect(HOOK_SRC).toContain("runMarketBellTick({");
    expect(HOOK_SRC).toContain("saveMarketBellMemory(nextMemory, nowMs)");
  });

  it("3키 트레이더 월 머리에 벨 토글, 전역에 짧은 토스트 배지 — 기본 ON·localStorage 기억", () => {
    expect(SWITCH_SRC).toContain("data-market-bell-switch");
    expect(SWITCH_SRC).toContain("data-market-bell-on={enabled ? \"1\" : \"0\"}");
    expect(SWITCH_SRC).toContain("aria-pressed={enabled}");
    expect(SWITCH_SRC).toContain("data-market-bell-toast");
    expect(SWITCH_SRC).toContain("zc(\"toast\")");
    expect(HOOK_SRC).toContain("readMarketBellEnabled()");
    expect(HOOK_SRC).toContain("writeMarketBellEnabled(next)");
    expect(DASHBOARD_SRC).toContain("const marketBell = useMarketBell({");
    expect(DASHBOARD_SRC).toContain("marketBellEnabled={marketBell.enabled}");
    expect(DASHBOARD_SRC).toContain("onMarketBellToggle={marketBell.toggle}");
    expect(DASHBOARD_SRC).toContain("<MarketBellToast lang={labelLanguage} events={marketBell.toastEvents} onDismiss={marketBell.dismissToast} />");
  });

  it("벨 토글은 PC에서만 그려지고(켬/끔 상태), 토스트는 「NYSE 개장」 같은 짧은 배지다", () => {
    const on = renderToStaticMarkup(
      createElement(MarketBellSwitch, { lang: "ko", compact: false, enabled: true, onToggle: () => {} }),
    );
    expect(on).toContain("data-market-bell-switch");
    expect(on).toContain('data-market-bell-on="1"');
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain("벨");
    expect(on).toContain("켬");
    const off = renderToStaticMarkup(
      createElement(MarketBellSwitch, { lang: "ko", compact: false, enabled: false, onToggle: () => {} }),
    );
    expect(off).toContain('data-market-bell-on="0"');
    expect(off).toContain('aria-pressed="false"');
    expect(off).toContain("끔");
    // 모바일(compact)에서는 그리지 않는다
    expect(
      renderToStaticMarkup(createElement(MarketBellSwitch, { lang: "ko", compact: true, enabled: true, onToggle: () => {} })),
    ).toBe("");

    const nyse = eventOf("2026-12-21T14:30:00Z", "nyse", "open")!;
    const krx = eventOf("2026-12-21T06:30:00Z", "krx", "close")!;
    const toast = renderToStaticMarkup(
      createElement(MarketBellToast, { lang: "ko", events: [nyse, krx], onDismiss: () => {} }),
    );
    expect(toast).toContain("data-market-bell-toast");
    expect(toast).toContain("data-market-bell-toast-text");
    expect(toast).toContain("NYSE 개장 · KRX 마감");
    expect(toast).toContain('role="status"');
    expect(toast).toContain('aria-live="polite"');
    const none = renderToStaticMarkup(createElement(MarketBellToast, { lang: "ko", events: [], onDismiss: () => {} }));
    expect(none).toBe("");
    // 언어별 문구
    const enToast = renderToStaticMarkup(
      createElement(MarketBellToast, { lang: "en", events: [nyse], onDismiss: () => {} }),
    );
    expect(enToast).toContain("NYSE open");
  });
});
