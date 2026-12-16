"use client";

import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import { EXTERNAL_LAYER_CHIPS, isChipOn } from "@/lib/externalLayerChips";

/**
 * 지구본 위 레이어 칩 다섯 — 전선 · 군용기 · 민항기 · 선박 · 구름.
 *
 * 레이어 서랍을 열지 않고, 보면서 바로 켜고 끄는 것만 꺼내 두었다. 슬림한 유리 막대
 * 하나에 담아 지구본 아래 가운데(시간 막대 위)에 세운다 — 위쪽 검색 줄·왼쪽 독·
 * 오른쪽 도크·아래 시트 어느 것과도 겹치지 않는 자리다.
 *
 * 켜짐/꺼짐은 색만으로 구분하지 않는다. 점이 채워지고 `aria-pressed`가 바뀌므로
 * 색을 구분하기 어려운 화면에서도 상태를 읽을 수 있다.
 *
 * `prefs`에는 지도에 이미 올라간 값(layerPrefs)이 아니라, 방금 누른 값(draftPrefs)을 받는다.
 * 지도 상태는 startTransition 에서 한 박자 늦게 따라오므로 그걸 보여 주면 선박을 켜는 동안
 * 칩이 1초씩 굳어 보인다(2026-12-16 웹킷 스모크 ②).
 */
export function ExternalLayerChips({
  lang,
  prefs,
  onToggle,
  compact = false,
}: {
  lang: LabelLanguage;
  prefs: LayerPrefs;
  onToggle: (key: keyof LayerPrefs, next: boolean) => void;
  compact?: boolean;
}) {
  const en = lang === "en";
  return (
    <div
      id="external-layer-chips"
      data-external-layer-chips
      role="group"
      aria-label={en ? "Map layers" : "지도 레이어"}
      className={`pointer-events-auto flex max-w-full items-center gap-0.5 rounded-full border border-cv-line/40 bg-cv-layer/60 shadow-lg backdrop-blur-xl ${
        compact ? "p-0.5" : "p-1"
      }`}
    >
      {EXTERNAL_LAYER_CHIPS.map((chip) => {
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
            className={`flex h-7 shrink-0 items-center rounded-full border font-medium transition ${
              compact ? "gap-0 px-1.5 text-micro" : "gap-1 px-2 text-micro"
            } ${
              on
                ? "border-cv-focus/50 bg-cv-focus/15 text-cv-text"
                : "border-transparent text-cv-text3 hover:bg-cv-layer2 hover:text-cv-text"
            }`}
          >
            {/* 좁은 화면(390)에서는 점을 빼고 색만 남긴다 — 오른쪽 아래 FAB와 6px까지 붙는 폭이라
                점 다섯 개(50px)가 곧 겹침이 된다. 넓은 화면에서는 점이 켜짐을 한 번 더 알린다. */}
            {compact ? null : (
              <span
                aria-hidden
                className={`h-1.5 w-1.5 shrink-0 rounded-full transition ${
                  on ? "bg-cv-ok" : "bg-cv-text3/40"
                }`}
              />
            )}
            <span className="whitespace-nowrap">{en ? chip.en : chip.ko}</span>
          </button>
        );
      })}
    </div>
  );
}
