"use client";

import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import { chipsForMode, isChipOn, type ExternalLayerChipMode } from "@/lib/externalLayerChips";
import { LineIcon } from "@/components/ui/LineIcon";

/**
 * 지구본 아래 가운데 체크박스 줄 — 선박 · 민항기 · 군용기 · 진영색 · 전선 · 구름.
 *
 * 레이어 서랍을 열지 않고, 보면서 바로 켜고 끄는 것만 꺼내 두었다. 칸마다 네모 체크
 * 표시가 있어서 켜짐과 꺼짐이 색을 보지 않아도 읽힌다. 단추 본체는 그대로 토글 단추라
 * `aria-pressed`가 바뀐다.
 *
 * 맨 오른쪽 「UI 숨김」은 화면의 다른 UI를 한 번에 감춘다(단축키 H). 숨기고 나면 이 줄도
 * 사라지므로 복귀 단추는 `HudHideToggle`이 따로 그린다.
 *
 * `prefs`에는 지도에 이미 올라간 값(layerPrefs)이 아니라, 방금 누른 값(draftPrefs)을 받는다.
 * 지도 상태는 startTransition 에서 한 박자 늦게 따라오므로 그걸 보여 주면 선박을 켜는 동안
 * 칩이 1초씩 굳어 보인다(2026-12-16 웹킷 스모크 ②).
 */
export function ExternalLayerChips({
  lang,
  prefs,
  onToggle,
  mode = "conflict",
  onHideHud,
  compact = false,
}: {
  lang: LabelLanguage;
  prefs: LayerPrefs;
  onToggle: (key: keyof LayerPrefs, next: boolean) => void;
  /** 진영색처럼 지정학 모드에서만 뜻이 있는 칸을 거른다 */
  mode?: ExternalLayerChipMode;
  /** 있으면 맨 오른쪽에 「UI 숨김」 단추를 단다 */
  onHideHud?: () => void;
  compact?: boolean;
}) {
  const en = lang === "en";
  const chips = chipsForMode(mode);
  return (
    <div
      id="external-layer-chips"
      data-external-layer-chips
      role="group"
      aria-label={en ? "Map layers" : "지도 레이어"}
      className={`pointer-events-auto flex max-w-full flex-wrap items-center justify-center rounded-2xl border border-cv-line/50 bg-cv-layer/92 shadow-lg ${
        compact ? "gap-0 p-0.5" : "gap-0.5 p-1"
      }`}
    >
      {chips.map((chip) => {
        const on = isChipOn(prefs, chip);
        return (
          <button
            key={chip.id}
            type="button"
            data-layer-chip={chip.id}
            /* 레이어를 켰을 때 뜨는 설명 코치가 서랍이 아니라 이 칩을 가리키게 */
            data-layer-toggle={chip.layerId}
            aria-pressed={on}
            aria-label={en ? chip.hintEn : chip.hintKo}
            title={en ? chip.hintEn : chip.hintKo}
            onClick={() => onToggle(chip.prefKey, !on)}
            className={`flex shrink-0 items-center rounded-xl border font-medium transition ${
              compact ? "h-8 gap-1.5 px-2 text-xs" : "h-8 gap-1.5 px-2 text-sm"
            } ${
              on
                ? "border-cv-focus/50 bg-cv-focus/15 text-cv-text"
                : "border-transparent text-cv-text2 hover:bg-cv-layer2 hover:text-cv-text"
            }`}
          >
            <span
              aria-hidden
              data-chip-box
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition ${
                on
                  ? "border-cv-focus bg-cv-focus text-cv-void"
                  : "border-cv-text3/70 bg-transparent text-transparent"
              }`}
            >
              <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3.5 8.5l3 3 6-6.5" />
              </svg>
            </span>
            <span className="whitespace-nowrap">{en ? chip.en : chip.ko}</span>
          </button>
        );
      })}
      {onHideHud ? (
        <>
          <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-cv-line/60" />
          <button
            type="button"
            data-hud-hide-in-bar
            onClick={onHideHud}
            aria-label={en ? "Hide the interface (H)" : "화면 UI 숨기기 (H)"}
            title={en ? "Hide the interface (H)" : "화면 UI 숨기기 (H)"}
            className={`flex shrink-0 items-center rounded-xl border border-transparent font-medium text-cv-text2 transition hover:bg-cv-layer2 hover:text-cv-text ${
              compact ? "h-8 gap-1.5 px-2 text-xs" : "h-8 gap-1.5 px-2 text-sm"
            }`}
          >
            <LineIcon name="eyeOff" size={16} />
            <span className="whitespace-nowrap">{en ? "Hide UI" : "UI 숨김"}</span>
            <kbd className="rounded border border-cv-line/60 px-1 font-mono text-micro text-cv-text3">H</kbd>
          </button>
        </>
      ) : null}
    </div>
  );
}
