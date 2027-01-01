"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { breakingCandidates, createBreakingTracker } from "@/lib/breakingCallout";
import type { EventCallout } from "@/lib/eventCallout";
import type { StackItem } from "@/lib/incidentStack/build";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";
import { visibleInterval } from "@/lib/visibleInterval";

const PREF_KEY = "straitdesk-breaking-callout";

function readEnabled(): boolean {
  try {
    return window.localStorage.getItem(PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

type Args = {
  liveua: readonly LiveuamapEvent[];
  ships: readonly StackItem[];
  /** 속보 수신함 뉴스 — 전선 도시 함락만 콜아웃 후보로 본다 */
  news?: readonly StackItem[];
  lang: LabelLanguage;
  /** 지금 지구본에 떠 있는 콜아웃의 id(없으면 null) */
  currentCalloutId: string | null;
  openCallout: (c: EventCallout) => void;
  closeCallout: () => void;
  /** 작은 화면이면 지구본 콜아웃 대신 화면 아래 토스트로 보인다 */
  phone: boolean;
};

/**
 * 새 속보 자동 콜아웃. 규칙은 lib/breakingCallout(순수 코드)에 있고, 여기서는 시계·사용자 조작·저장된 끄기 설정만 이어 붙인다.
 * 사용자가 자동 콜아웃을 누르거나 닫으면 바로 끝나고, 사용자가 직접 연 콜아웃은 덮지 않는다.
 */
export function useBreakingCallout({ liveua, ships, news, lang, currentCalloutId, openCallout, closeCallout, phone }: Args) {
  const [enabled, setEnabledState] = useState(true);
  const [toast, setToast] = useState<EventCallout | null>(null);
  const tracker = useMemo(() => createBreakingTracker(lang), [lang]);
  const shownId = useRef<string | null>(null);
  const seenOnGlobe = useRef(false);
  const idRef = useRef(currentCalloutId);
  idRef.current = currentCalloutId;

  useEffect(() => setEnabledState(readEnabled()), []);
  const setEnabled = useCallback(
    (next: boolean) => {
      setEnabledState(next);
      try {
        window.localStorage.setItem(PREF_KEY, next ? "on" : "off");
      } catch {
        /* 저장 못 해도 이번 화면에서는 적용된다 */
      }
      if (!next) {
        if (shownId.current && idRef.current === shownId.current) closeCallout();
        shownId.current = null;
        setToast(null);
      }
    },
    [closeCallout],
  );

  const candidates = useMemo(() => breakingCandidates(liveua, ships, lang, news), [liveua, ships, lang, news]);
  useEffect(() => {
    tracker.ingest(candidates, Date.now());
  }, [tracker, candidates]);

  // 사용자가 지구본을 만지는 동안은 새 콜아웃을 미룬다
  useEffect(() => {
    const touch = (e: Event) => {
      if (e.type === "pointermove" && !(e as PointerEvent).buttons) return;
      tracker.touched(Date.now());
    };
    const opts: AddEventListenerOptions = { passive: true, capture: true };
    const types = ["pointerdown", "pointermove", "wheel", "touchstart"] as const;
    for (const t of types) document.addEventListener(t, touch, opts);
    return () => {
      for (const t of types) document.removeEventListener(t, touch, opts);
    };
  }, [tracker]);

  // 자동 콜아웃을 사용자가 닫았거나 다른 콜아웃으로 바꿨으면 거기서 끝낸다
  useEffect(() => {
    const mine = shownId.current;
    if (!mine || phone) return;
    if (currentCalloutId === mine) {
      seenOnGlobe.current = true;
    } else if (seenOnGlobe.current) {
      tracker.closed(mine);
      shownId.current = null;
      seenOnGlobe.current = false;
    }
  }, [currentCalloutId, tracker, phone]);

  useEffect(() => {
    if (!enabled) return;
    return visibleInterval(() => {
      if (document.visibilityState !== "visible") return;
      const foreign = !phone && idRef.current != null && idRef.current !== shownId.current;
      const action = tracker.tick(Date.now(), { foreign });
      if (!action) return;
      if (action.type === "show") {
        shownId.current = action.callout.id;
        if (phone) setToast(action.callout);
        else {
          seenOnGlobe.current = idRef.current === action.callout.id;
          openCallout(action.callout);
        }
      } else {
        if (phone) setToast((t) => (t?.id === action.id ? null : t));
        else if (idRef.current === action.id) closeCallout();
        if (shownId.current === action.id) shownId.current = null;
        seenOnGlobe.current = false;
      }
    }, 1000);
  }, [enabled, tracker, phone, openCallout, closeCallout]);

  const dismissToast = useCallback(() => {
    setToast((t) => {
      if (t) tracker.closed(t.id);
      return null;
    });
    shownId.current = null;
  }, [tracker]);

  return { enabled, setEnabled, toast, dismissToast };
}
