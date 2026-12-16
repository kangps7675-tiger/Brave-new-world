"use client";

import { useTr } from "@/hooks/useTr";
import type { EventCallout } from "@/lib/eventCallout";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { flashVerdictLabel } from "@/lib/news/flashVerdict";
import { zc } from "@/lib/uiStack";

type Props = {
  lang: LabelLanguage;
  /** 새 속보 한 건. 없으면 아무것도 그리지 않는다 */
  event: EventCallout | null;
  /** 누르면 바로 닫힌다(자동으로 닫는 시간은 useBreakingCallout이 센다) */
  onDismiss: () => void;
};

/**
 * 작은 화면용 새 속보 알림 — 지구본 위 콜아웃(300px)이 화면을 너무 가려서 아래쪽 띠로 보인다.
 * 한 번에 하나만 뜨고, 눌러서 닫는다.
 */
export function LiveuaFlashToast({ lang, event, onDismiss }: Props) {
  const tr = useTr([event?.title], lang);
  if (!event) return null;
  return (
    <button
      type="button"
      onClick={onDismiss}
      className={`pointer-events-auto fixed inset-x-3 ${zc("toast")} rounded-sm border border-amber-700/40 bg-[#1a140c]/94 px-3 py-2 text-left shadow-lg backdrop-blur-sm`}
      style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)" }}
      role="status"
      aria-live="polite"
      aria-label={lang === "en" ? "Dismiss breaking alert" : "속보 알림 닫기"}
      data-breaking-toast
    >
      <p className="text-micro uppercase tracking-wide text-amber-200/70">
        {lang === "en" ? "Breaking" : "새 속보"}
        {event.meta ? ` · ${event.meta}` : ""}
      </p>
      {/* 막 들어온 속보가 확인된 사실처럼 읽히지 않게 판정 이름을 함께 단다. 판정이 없으면 「확인 중」 */}
      <p className="mt-0.5 text-micro text-amber-100/80" data-breaking-toast-verdict>
        {event.status ? flashVerdictLabel(event.status, lang === "en" ? "en" : "ko") : lang === "en" ? "Checking" : "확인 중"}
      </p>
      <p className="mt-0.5 line-clamp-2 text-meta text-amber-50">{tr(event.title)}</p>
      <p className="mt-0.5 text-micro text-amber-200/55">{lang === "en" ? "Tap to dismiss" : "눌러서 닫기"}</p>
    </button>
  );
}
