"use client";

import { LineIcon } from "@/components/ui/LineIcon";
import { zc } from "@/lib/uiStack";

type Props = {
  hidden: boolean;
  lang: string;
  onToggle: () => void;
};

/**
 * HUD 숨김 토글 — 화면 UI를 감추고 지구본만 남긴다. 단축키 H와 같은 상태를 쓴다.
 * 숨김 중에는 이 단추도 `data-hud-keep`으로 남아 반투명해지고, 마우스를 올리면 선명해진다.
 */
export function HudHideToggle({ hidden, lang, onToggle }: Props) {
  const en = lang === "en";
  const label = hidden
    ? en
      ? "Show the interface (H)"
      : "화면 UI 보이기 (H)"
    : en
      ? "Hide the interface (H)"
      : "화면 UI 숨기기 (H)";

  return (
    <button
      type="button"
      data-hud-keep="true"
      onClick={onToggle}
      aria-label={label}
      aria-pressed={hidden}
      title={label}
      data-hud-hide-toggle={hidden ? "hidden" : "shown"}
      className={`pointer-events-auto fixed left-2 bottom-[calc(2.5rem+env(safe-area-inset-bottom,0px))] flex h-7 w-7 items-center justify-center rounded-md border border-cv-line/60 bg-cv-layer/70 text-cv-text2 shadow-sm transition-opacity motion-reduce:transition-none hover:border-cv-lineStrong hover:text-cv-text ${zc(
        "mapControl",
      )} ${hidden ? "opacity-40 hover:opacity-100 focus-visible:opacity-100" : "opacity-75 hover:opacity-100"}`}
    >
      <LineIcon name={hidden ? "eyeOff" : "eye"} size={16} />
    </button>
  );
}
