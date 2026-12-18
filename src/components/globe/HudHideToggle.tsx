"use client";

import { LineIcon } from "@/components/ui/LineIcon";
import { zc } from "@/lib/uiStack";

type Props = {
  hidden: boolean;
  lang: string;
  onToggle: () => void;
};

/**
 * HUD 숨김에서 돌아오는 단추. 단축키 H와 같은 상태를 쓴다.
 *
 * 숨기는 단추는 지구본 아래 체크박스 줄 맨 오른쪽 「UI 숨김」(`ExternalLayerChips`)이다.
 * 숨기고 나면 그 줄도 같이 사라지므로, 돌아오는 길은 지구본 아래 가운데에 글자가 달린
 * 알약으로 따로 남긴다(`data-hud-keep`). 예전 왼쪽 아래 구석의 작은 눈 아이콘은
 * 반투명이라 숨긴 뒤 어디서 되돌리는지 보이지 않았다(2026-12-19).
 * 숨기지 않은 동안에는 아무것도 그리지 않는다.
 */
export function HudHideToggle({ hidden, lang, onToggle }: Props) {
  if (!hidden) return null;
  const en = lang === "en";
  const label = en ? "Show the interface (H)" : "화면 UI 보이기 (H)";

  return (
    <button
      type="button"
      data-hud-keep="true"
      onClick={onToggle}
      aria-label={label}
      aria-pressed={hidden}
      title={label}
      data-hud-hide-toggle="hidden"
      style={{
        bottom: "calc(var(--bottom-intel-stack-clearance, 3.5rem) + env(safe-area-inset-bottom, 0px))",
      }}
      className={`pointer-events-auto fixed left-1/2 flex h-9 -translate-x-1/2 items-center gap-2 rounded-[2px] border border-cv-line/70 bg-cv-layer px-4 text-sm font-medium text-cv-text shadow-lg transition-colors motion-reduce:transition-none hover:border-cv-focus hover:bg-cv-focus/15 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus ${zc(
        "mapControl",
      )}`}
    >
      <LineIcon name="eye" size={16} />
      <span className="whitespace-nowrap">{en ? "Show UI" : "UI 보이기"}</span>
      <kbd className="rounded-[2px] border border-cv-line/70 px-1 font-mono text-micro text-cv-text2">H</kbd>
    </button>
  );
}
