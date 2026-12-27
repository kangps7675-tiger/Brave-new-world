"use client";

import { useEffect } from "react";
import { ensurePushSubscription } from "@/lib/pushClient";
import { trackEvent } from "@/lib/trackClient";
import { reloadPreservingGlobeSession } from "@/lib/sessionAutoReload";
import { shouldApplySwReloadNow, type SwReloadVisibility } from "@/lib/swUpdateReload";

const RELOAD_AT_KEY = "cv-sw-reload-at";
/** 같은 세션에서 연속 리로드 루프 방지 */
const RELOAD_DEBOUNCE_MS = 12_000;
/** 설치된 PWA가 오래 켜져 있어도 주기적으로 새 sw.js 를 확인 */
const UPDATE_POLL_MS = 5 * 60_000;

function currentVisibility(): SwReloadVisibility {
  if (typeof document === "undefined") return "visible";
  return document.visibilityState === "hidden" ? "hidden" : "visible";
}

/** 화면이 보이는 중이라 미뤄 둔 갱신 리로드 — 탭이 뒤로 가면 그때 한 번 새로 연다 */
let pendingHiddenReload: (() => void) | null = null;

function armReloadWhenHidden(): void {
  if (typeof document === "undefined" || pendingHiddenReload) return;
  const onVisibility = () => {
    if (!shouldApplySwReloadNow(currentVisibility())) return;
    document.removeEventListener("visibilitychange", onVisibility);
    pendingHiddenReload = null;
    reloadPreservingGlobeSession();
  };
  pendingHiddenReload = onVisibility;
  document.addEventListener("visibilitychange", onVisibility);
}

function reloadOnceForNewSw() {
  try {
    const prev = Number(sessionStorage.getItem(RELOAD_AT_KEY) || "0");
    if (Number.isFinite(prev) && Date.now() - prev < RELOAD_DEBOUNCE_MS) return;
    sessionStorage.setItem(RELOAD_AT_KEY, String(Date.now()));
  } catch {
    /* private mode */
  }
  /**
   * 사용자가 화면을 보고 있는 동안에는 새로 열지 않는다(2026-12-26).
   * 예전에는 `controllerchange`가 오는 즉시 리로드해서, `1 관측`을 누른 순간
   * 새로고침되며 54% 로딩이 다시 뜬 것처럼 보였다. 이제는 탭이 뒤로 간 뒤에만 새로 연다.
   */
  if (shouldApplySwReloadNow(currentVisibility())) {
    reloadPreservingGlobeSession();
    return;
  }
  armReloadWhenHidden();
}

/**
 * 서비스워커 등록 + 이미 허용된 푸시만 조용히 재동기화.
 * 설치된 크롬 데스크톱 앱이 옛 셸에 묶이지 않도록 update·controllerchange 처리.
 */
export function ServiceWorkerBoot() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") return;

    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    /**
     * 이 문서가 이미 SW 제어 하에 있었는가.
     * 첫 설치의 clients.claim()도 controllerchange / CV_SW_UPDATED를 쏘는데,
     * 그때 새로고침하면 로딩 화면이 하얗게 끊기고 처음부터 다시 시작한다.
     * 갱신 리로드는 예전 셸을 쓰고 있던 경우만 한다.
     */
    const hadController = Boolean(navigator.serviceWorker.controller);

    const onControllerChange = () => {
      if (!hadController) return;
      reloadOnceForNewSw();
    };

    const onSwMessage = (event: MessageEvent) => {
      if (!hadController) return;
      const data = event.data as { type?: string } | null;
      if (data?.type === "CV_SW_UPDATED") reloadOnceForNewSw();
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    navigator.serviceWorker.addEventListener("message", onSwMessage);

    const boot = async () => {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", {
          updateViaCache: "none",
        });
        if (cancelled) return;

        const checkUpdate = () => {
          void registration.update();
        };
        checkUpdate();

        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            // skipWaiting() 후 activated → controllerchange / CV_SW_UPDATED 로 리로드
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              checkUpdate();
            }
          });
        });

        const onVisible = () => {
          if (document.visibilityState === "visible") checkUpdate();
        };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("focus", checkUpdate);
        pollTimer = setInterval(checkUpdate, UPDATE_POLL_MS);

        void ensurePushSubscription({ requestIfNeeded: false }).then((result) => {
          if (result.ok) trackEvent("push_subscribed", { quiet: true });
        });

        return () => {
          document.removeEventListener("visibilitychange", onVisible);
          window.removeEventListener("focus", checkUpdate);
        };
      } catch {
        /* SW 실패는 앱 동작에 영향 없음 */
      }
    };

    let removeVisibility: (() => void) | undefined;
    const onLoad = () => {
      void boot().then((cleanup) => {
        removeVisibility = cleanup;
      });
    };

    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener("load", onLoad);
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      navigator.serviceWorker.removeEventListener("message", onSwMessage);
      if (pollTimer) clearInterval(pollTimer);
      removeVisibility?.();
      if (pendingHiddenReload) {
        document.removeEventListener("visibilitychange", pendingHiddenReload);
        pendingHiddenReload = null;
      }
    };
  }, []);

  return null;
}
