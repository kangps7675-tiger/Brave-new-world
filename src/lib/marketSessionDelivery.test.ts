import { afterEach, describe, expect, it, vi } from "vitest";
import {
  detectDueMarketSessionEvents,
  type MarketSessionAlertEvent,
} from "@/lib/marketSessionAlert";
import { deliverMarketSessionEvent, isMobileMarketSessionClient } from "@/lib/marketSessionDelivery";
import {
  MARKET_SESSION_INBOX_KEY,
  getMarketSessionInbox,
  recordMarketSessionInbox,
  resetMarketSessionInbox,
  subscribeMarketSessionInbox,
} from "@/lib/marketSessionInbox";
import {
  buildMarketSessionNotification,
  readMarketSessionNotificationPermission,
  showMarketSessionNotification,
} from "@/lib/marketSessionNotify";
import { flashTone, getFlashAlertState, resetFlashAlert } from "@/lib/flashAlert";

function usOpenEvent(): MarketSessionAlertEvent {
  const event = detectDueMarketSessionEvents(Date.parse("2026-12-21T14:30:00Z")).find(
    (e) => e.market === "us" && e.event === "market-open",
  );
  if (!event) throw new Error("fixture event missing");
  return event;
}

afterEach(() => {
  resetFlashAlert();
  resetMarketSessionInbox();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("모바일 클라이언트 판별", () => {
  it("넓은 데스크톱은 데스크톱, 768px 이하 화면이나 폰 UA는 모바일", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    expect(isMobileMarketSessionClient()).toBe(false);

    vi.stubGlobal("window", {
      matchMedia: (q: string) => ({ matches: q === "(max-width: 768px)" }),
    });
    expect(isMobileMarketSessionClient()).toBe(true);

    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    expect(isMobileMarketSessionClient()).toBe(true);
  });
});

describe("전달 분기 — 데스크톱 Flash vs 모바일 푸시·기록", () => {
  it("데스크톱은 황금 Flash를 세우고 모바일 알림·기록은 건드리지 않는다", async () => {
    resetFlashAlert();
    const event = usOpenEvent();
    const result = await deliverMarketSessionEvent(event, {
      mobile: false,
      lang: "ko",
      now: event.eventAt + 20_000,
    });
    expect(result).toMatchObject({ delivered: true, channel: "desktop-flash", notified: false, recorded: false });
    const state = getFlashAlertState();
    expect(state.edge?.kind).toBe("market_session");
    expect(state.banner?.kind).toBe("market_session");
    expect(flashTone(state.banner!)).toBe("gold");
    expect(state.banner?.marketSession).toMatchObject({ market: "us", event: "market-open", localTime: "09:30 ET" });
    expect(getMarketSessionInbox()).toHaveLength(0);
  });

  it("모바일은 Flash 팝업을 세우지 않는다 — 권한이 있으면 푸시 + 기록, 없으면 기록만", async () => {
    resetFlashAlert();
    resetMarketSessionInbox();
    const event = usOpenEvent();
    const pushFlash = vi.fn();
    const recordInbox = vi.fn();
    const notify = vi.fn(async () => "service-worker" as const);

    const pushed = await deliverMarketSessionEvent(event, {
      mobile: true,
      lang: "ko",
      now: event.eventAt + 10_000,
      pushFlash: pushFlash as never,
      recordInbox,
      notify,
    });
    expect(pushed).toMatchObject({ delivered: true, channel: "mobile-push", notified: true, recorded: true });
    expect(pushFlash).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith(event, "ko");
    expect(recordInbox).toHaveBeenCalledWith(event, "push", event.eventAt + 10_000);
    expect(getFlashAlertState().edge).toBeNull();
    expect(getFlashAlertState().banner).toBeNull();

    const noPermit = vi.fn(async () => "not-granted" as const);
    const inboxOnly = await deliverMarketSessionEvent(event, {
      mobile: true,
      lang: "en",
      now: event.eventAt + 12_000,
      pushFlash: pushFlash as never,
      recordInbox,
      notify: noPermit,
    });
    expect(inboxOnly).toMatchObject({ delivered: true, channel: "mobile-inbox", notified: false, recorded: true });
    expect(pushFlash).not.toHaveBeenCalled();
    expect(recordInbox).toHaveBeenLastCalledWith(event, "inbox", event.eventAt + 12_000);
  });

  it("모바일 실제 경로 — Flash 상태는 비고 앱 안 알림 목록에 남는다", async () => {
    resetFlashAlert();
    resetMarketSessionInbox();
    const event = usOpenEvent();
    const result = await deliverMarketSessionEvent(event, {
      mobile: true,
      lang: "ko",
      now: event.eventAt + 30_000,
      notify: async () => "not-granted",
    });
    expect(result.channel).toBe("mobile-inbox");
    expect(getFlashAlertState().edge).toBeNull();
    expect(getFlashAlertState().banner).toBeNull();
    const inbox = getMarketSessionInbox();
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({
      id: "us:market-open:2026-12-21",
      market: "us",
      event: "market-open",
      headlineKo: "미국 증시 장 시작 · 09:30 ET",
      delivery: "inbox",
    });
  });

  it("알림을 띄우다 예외가 나도 조용히 기록만 남긴다", async () => {
    resetMarketSessionInbox();
    const event = usOpenEvent();
    const notify = vi.fn(async () => {
      throw new Error("boom");
    });
    const result = await deliverMarketSessionEvent(event, { mobile: true, notify, now: event.eventAt });
    expect(result).toMatchObject({ delivered: true, channel: "mobile-inbox", notified: false, recorded: true });
    expect(getMarketSessionInbox()).toHaveLength(1);
  });
});

describe("모바일 알림 푸시 — Notification / Service Worker 안전 분기", () => {
  it("알림 문구는 언어별 제목·본문과 같은 태그를 쓴다", () => {
    const event = usOpenEvent();
    expect(buildMarketSessionNotification(event, "ko")).toEqual({
      title: "미국 증시 장 시작 · 09:30 ET",
      body: "뉴욕증권거래소(NYSE)·나스닥(NASDAQ) 정규장 개장",
      tag: "market-session:us:market-open:2026-12-21",
      url: "/",
    });
    const en = buildMarketSessionNotification(event, "en");
    expect(en.title).toBe("US market open · 09:30 ET");
    expect(en.body).toBe("NYSE · NASDAQ regular session opens");
    expect(en.title).not.toMatch(/[가-힣]/);
  });

  it("권한이 granted가 아니면 조용히 not-granted — 스스로 묻지 않는다", async () => {
    const event = usOpenEvent();
    const requestPermission = vi.fn();
    class FakeNotification {
      static permission = "default";
      static requestPermission = requestPermission;
      constructor() {
        throw new Error("should not be constructed");
      }
    }
    const result = await showMarketSessionNotification(event, "ko", {
      isNative: () => false,
      notification: FakeNotification as never,
      serviceWorker: null,
    });
    expect(result).toBe("not-granted");
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("Service Worker가 등록돼 있으면 showNotification을 먼저 쓴다", async () => {
    const event = usOpenEvent();
    const swCalls: Array<{ title: string; options?: NotificationOptions }> = [];
    const showNotification = vi.fn(async (title: string, options?: NotificationOptions) => {
      swCalls.push({ title, options });
    });
    class FakeNotification {
      static permission = "granted";
      constructor() {
        throw new Error("should not fall back to constructor");
      }
    }
    const result = await showMarketSessionNotification(event, "ko", {
      isNative: () => false,
      notification: FakeNotification as never,
      serviceWorker: { getRegistration: async () => ({ showNotification }) },
    });
    expect(result).toBe("service-worker");
    expect(swCalls).toHaveLength(1);
    expect(swCalls[0]!.title).toBe("미국 증시 장 시작 · 09:30 ET");
    expect(swCalls[0]!.options?.body).toContain("정규장 개장");
  });

  it("Service Worker가 없으면 new Notification으로 내려간다", async () => {
    const event = usOpenEvent();
    const created: Array<{ title: string; options?: NotificationOptions }> = [];
    class FakeNotification {
      static permission = "granted";
      constructor(title: string, options?: NotificationOptions) {
        created.push({ title, options });
      }
    }
    const result = await showMarketSessionNotification(event, "en", {
      isNative: () => false,
      notification: FakeNotification as never,
      serviceWorker: null,
    });
    expect(result).toBe("notification");
    expect(created).toHaveLength(1);
    expect(created[0]!.title).toBe("US market open · 09:30 ET");
    expect(created[0]!.options?.tag).toBe("market-session:us:market-open:2026-12-21");
  });

  it("Capacitor 앱은 Web Notification을 건너뛰고, Notification이 없으면 unsupported", async () => {
    const event = usOpenEvent();
    expect(
      await showMarketSessionNotification(event, "ko", { isNative: () => true, notification: undefined }),
    ).toBe("native-skipped");
    expect(
      await showMarketSessionNotification(event, "ko", { isNative: () => false, notification: undefined }),
    ).toBe("unsupported");
  });

  it("권한 상태 읽기는 묻지 않고 지금 값만 돌려준다", () => {
    vi.stubGlobal("Notification", { permission: "granted" });
    expect(readMarketSessionNotificationPermission()).toBe("granted");
    vi.stubGlobal("Notification", { permission: "denied" });
    expect(readMarketSessionNotificationPermission()).toBe("denied");
    vi.stubGlobal("Notification", { permission: "default" });
    expect(readMarketSessionNotificationPermission()).toBe("default");
  });
});

describe("모바일 알림 기록 저장소", () => {
  it("같은 이벤트는 한 번만 남고, 알림을 띄우면 delivery가 push로 올라간다", () => {
    resetMarketSessionInbox();
    const event = usOpenEvent();
    const listeners: number[] = [];
    const unsubscribe = subscribeMarketSessionInbox(() => listeners.push(1));
    recordMarketSessionInbox(event, "inbox", event.eventAt + 1_000);
    recordMarketSessionInbox(event, "inbox", event.eventAt + 2_000);
    expect(getMarketSessionInbox()).toHaveLength(1);
    expect(getMarketSessionInbox()[0]!.delivery).toBe("inbox");
    recordMarketSessionInbox(event, "push", event.eventAt + 3_000);
    expect(getMarketSessionInbox()[0]!.delivery).toBe("push");
    expect(getMarketSessionInbox()[0]!.at).toBe(event.eventAt + 1_000);
    expect(listeners.length).toBe(2);
    unsubscribe();
  });

  it("localStorage에 최근 기록을 남긴다", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
        removeItem: (key: string) => void store.delete(key),
      },
    });
    resetMarketSessionInbox();
    const event = usOpenEvent();
    recordMarketSessionInbox(event, "push", event.eventAt);
    const saved = JSON.parse(store.get(MARKET_SESSION_INBOX_KEY) ?? "[]") as unknown[];
    expect(saved).toHaveLength(1);
  });
});
