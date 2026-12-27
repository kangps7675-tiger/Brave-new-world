"use client";

import { useEffect } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  FLASH_ARRIVAL_EVENT,
  runFlashArrivalFlight,
  type FlashArrivalDetail,
} from "@/lib/liveDesk/flashArrivalFlight";

/**
 * 새 속보 도착 비행 모션 감시자 — GlobeDashboard가 늘 마운트해 둔다.
 * 속보 창이 닫혀 있어도 우측 「속보」 단추(`data-desk-inbox-toggle`)로, 열려 있으면
 * 창 머리말(`data-flash-desk-header`)로 날아간다.
 */
export function FlashArrivalWatcher({ lang }: { lang: LabelLanguage }) {
  useEffect(() => {
    const onArrive = (e: Event) => {
      const detail = (e as CustomEvent<FlashArrivalDetail>).detail ?? null;
      runFlashArrivalFlight({ en: lang === "en", detail });
    };
    window.addEventListener(FLASH_ARRIVAL_EVENT, onArrive);
    return () => window.removeEventListener(FLASH_ARRIVAL_EVENT, onArrive);
  }, [lang]);
  return null;
}
