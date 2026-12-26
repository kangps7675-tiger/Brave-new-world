"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { ensurePushSubscription, readPushLang } from "@/lib/pushClient";
import { useLandingCurtainActive } from "@/lib/landingCurtainState";
import { isNativeApp } from "@/lib/native/nativeApp";
import { ensureNativePushToken, nativePushPermission } from "@/lib/native/nativePush";
import { trackEvent } from "@/lib/trackClient";
import { bumpVisitCountOncePerSession, getVisitCount } from "@/lib/visitPrefs";
import { zc } from "@/lib/uiStack";
import {
  claimNonUrgentNotice,
  isOtherNonUrgentNoticeActive,
  subscribeNonUrgentNotices,
} from "@/lib/nonUrgentNotices";

/**
 * 재방문 푸시 옵트인 — PWA 설치와 분리.
 * sitrep 변화 알림을 받을 구독자를 모으는 Step 2.
 *
 * 노출:
 *  - 2회 이상 방문
 *  - Notification permission === default
 *  - 온보딩과 겹치지 않게 dwell 후 (랜딩 히어로가 걷힌 뒤부터 55초 — 2026-12-26)
 *  - 시그널 데스크 「매일 07:00 브리핑 받기」 버튼이 보이면 그 위로 올린다
 *  - 닫으면 쿨다운
 *  - 데스크톱·모바일 공통 (홈화면 추가와 무관)
 *  - 스토어 앱: Web Push 대신 FCM. 첫 방문부터 조금 일찍 묻는다(앱을 받은 사람은 알림을 기대한다).
 *  - 코치마크·토스트 같은 비-긴급 안내가 떠 있는 동안에는 미룬다 — 그 안내가 닫히면 그제야 뜬다(2026-12-26).
 */

const DISMISS_KEY = "cv-push-optin-dismissed-at";
const DISMISS_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;
const SHOW_DELAY_MS = 55_000;
const MIN_VISITS = 2;
const NATIVE_SHOW_DELAY_MS = 20_000;
const NATIVE_MIN_VISITS = 1;

function recentlyDismissed(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const at = Number(raw);
    if (!Number.isFinite(at)) return false;
    return Date.now() - at < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function pushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function PushOptInBanner() {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState<"ko" | "en">("ko");
  /**
   * 띄울 차례가 됐지만 다른 안내(코치마크·토스트)가 먼저 차 있는 중.
   * 그 안내가 닫히면 그제야 이 배너를 띄운다 — 우선순위는 코치마크·토스트가 앞이다.
   */
  const [wantShow, setWantShow] = useState<null | "native" | "web">(null);
  const [otherNoticeActive, setOtherNoticeActive] = useState(false);

  useEffect(() => {
    const sync = () => setOtherNoticeActive(isOtherNonUrgentNoticeActive("pushOptIn"));
    sync();
    return subscribeNonUrgentNotices(sync);
  }, []);

  /** 차례가 오면 띄운다 — 다른 안내가 닫히기를 기다렸다가 한 번만 */
  useEffect(() => {
    if (!wantShow || otherNoticeActive) return;
    if (recentlyDismissed()) {
      setWantShow(null);
      return;
    }
    setWantShow(null);
    setVisible(true);
    trackEvent("push_optin_shown", wantShow === "native" ? { source: "native" } : undefined);
  }, [wantShow, otherNoticeActive]);

  /** 이 배너가 떠 있는 동안에는 이 배너 자리를 잡아 둔다 */
  useEffect(() => {
    if (!visible) return undefined;
    return claimNonUrgentNotice("pushOptIn");
  }, [visible]);
  /** 랜딩(360° 히어로)이 덮고 있는 동안에는 체류 시간을 세지 않는다 */
  const landingCurtainActive = useLandingCurtainActive();
  /**
   * 시그널 데스크의 「매일 07:00 브리핑 받기」 버튼이 화면에 있으면 그 위로 올린다.
   * 예전에는 우측 하단 고정이라 바로 그 버튼을 덮었다(2026-12-26).
   */
  const [liftPx, setLiftPx] = useState(0);

  useLayoutEffect(() => {
    if (!visible) return undefined;
    const measure = () => {
      const el = document.querySelector<HTMLElement>("[data-desk-briefing-signup]");
      let next = 0;
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight) {
          next = Math.max(0, Math.ceil(window.innerHeight - r.top)) + 8;
        }
      }
      setLiftPx((cur) => (cur === next ? cur : next));
    };
    measure();
    window.addEventListener("resize", measure);
    // 데스크가 열리거나 닫힐 때도 버튼 자리가 바뀐다
    const id = window.setInterval(measure, 500);
    return () => {
      window.removeEventListener("resize", measure);
      window.clearInterval(id);
    };
  }, [visible]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isNativeApp()) return;

    bumpVisitCountOncePerSession();
    if (getVisitCount() < NATIVE_MIN_VISITS) return;
    if (recentlyDismissed()) return;

    let cancelled = false;
    let timer: number | undefined;
    void nativePushPermission().then((permission) => {
      if (cancelled || permission !== "prompt") return;
      setLang(readPushLang());
      timer = window.setTimeout(() => {
        if (recentlyDismissed()) return;
        setWantShow("native");
      }, NATIVE_SHOW_DELAY_MS);
    });

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isNativeApp()) return;
    if (!pushSupported()) return;
    if (process.env.NODE_ENV !== "production") {
      // 개발에서도 UI 확인 가능 — 권한 요청은 동일
    }
    // 히어로를 보는 시간까지 55초에 넣으면 입장하자마자 배너가 떠서 지구본을 덮는다 — 입장한 뒤부터 센다
    if (landingCurtainActive) return;

    bumpVisitCountOncePerSession();
    const visits = getVisitCount();
    if (visits < MIN_VISITS) return;
    if (recentlyDismissed()) return;

    const permission = Notification.permission;
    if (permission === "granted" || permission === "denied") return;

    setLang(readPushLang());

    const timer = window.setTimeout(() => {
      if (Notification.permission !== "default") return;
      if (recentlyDismissed()) return;
      setWantShow("web");
    }, SHOW_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [landingCurtainActive]);

  const dismiss = useCallback(() => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    setVisible(false);
    trackEvent("push_optin_dismiss");
  }, []);

  const accept = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    trackEvent("push_optin_accept");
    try {
      const result = isNativeApp()
        ? await ensureNativePushToken({ requestIfNeeded: true, lang: readPushLang() })
        : await ensurePushSubscription({
            requestIfNeeded: true,
            lang: readPushLang(),
          });
      if (result.ok) {
        trackEvent("push_subscribed", { source: "optin" });
        try {
          localStorage.setItem(DISMISS_KEY, String(Date.now()));
        } catch {
          /* ignore */
        }
        setVisible(false);
      } else if (result.reason === "denied") {
        trackEvent("push_subscribe_denied", { source: "optin" });
        try {
          localStorage.setItem(DISMISS_KEY, String(Date.now()));
        } catch {
          /* ignore */
        }
        setVisible(false);
      }
    } finally {
      setBusy(false);
    }
  }, [busy]);

  // 다른 코치마크·토스트가 떠 있으면 자리를 비운다 — 그것이 닫히면 그제야 다시 보인다
  if (!visible || otherNoticeActive) return null;

  const en = lang === "en";

  return (
    <div
      className={`pointer-events-auto fixed inset-x-0 bottom-0 ${zc("panel")} px-3 sm:bottom-4 sm:left-auto sm:right-4 sm:w-auto sm:px-0`}
      style={{
        paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)",
        ...(liftPx > 0 ? { bottom: `${liftPx}px` } : null),
      }}
      data-push-optin
      data-push-optin-lift={liftPx > 0 ? String(liftPx) : undefined}
      role="dialog"
      aria-modal="false"
      aria-label={en ? "Situation change alerts" : "상황 변화 알림"}
    >
      <div className="mx-auto flex w-[min(96vw,420px)] items-start gap-3 rounded-2xl border border-amber-300/30 bg-[#12100c] p-3.5 shadow-2xl sm:mx-0">
        <span aria-hidden className="mt-0.5 shrink-0 text-[18px] text-amber-100/90">
          ●
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold text-amber-50">
            {en ? "Get a ping when something shifts" : "상황이 바뀌면 알려드릴까요?"}
          </p>
          <p className="mt-1 text-meta leading-4 text-stone-300/85">
            {en
              ? "Only when our desk judgment changes — score jump or verification flip. Quiet days stay quiet."
              : "판단이 바뀐 날만 보냅니다 — 점수 급변·검증 등급 전환. 아무 일 없는 날은 보내지 않습니다."}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void accept()}
              className="tap-target min-h-[36px] rounded-lg border border-amber-300/40 bg-amber-500/15 px-3 text-caption font-medium text-amber-50 transition hover:border-amber-200/55 hover:bg-amber-500/25 disabled:opacity-60"
            >
              {busy
                ? en
                  ? "Connecting…"
                  : "연결 중…"
                : en
                  ? "Turn on alerts"
                  : "알림 받기"}
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="tap-target min-h-[36px] rounded-lg px-2.5 text-caption text-stone-400 transition hover:text-stone-200"
            >
              {en ? "Not now" : "나중에"}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={en ? "Close" : "닫기"}
          className="tap-target -mr-1 -mt-1 flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded-lg text-body text-stone-500 transition hover:text-stone-300"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
