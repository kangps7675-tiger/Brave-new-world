"use client";

import { useEffect, useRef, useState } from "react";
import { UiSpotlightCoachmark } from "@/components/UiSpotlightCoachmark";
import type { LabelLanguage, LayerPrefs } from "@/lib/layerPrefs";
import {
  buildLayerOnCoachCopy,
  detectSingleLayerTurnOn,
  hasSeenLayerOnCoach,
  markLayerOnCoachSeen,
  resolveLayerCoachTarget,
  type LayerOnCoachPayload,
} from "@/lib/layerOnboarding";
import { EXTERNAL_CHIP_LAYER_IDS } from "@/lib/externalLayerChips";

type LayerTurnOnCoachProps = {
  layerPrefs: LayerPrefs;
  lang?: LabelLanguage;
  /** 다른 투어·양피지가 떠 있으면 막음 */
  blocked?: boolean;
  /**
   * 레이어 패널을 열어 두던 자리.
   * 2026-12-15에 지구본에서 레이어 서랍 단추가 빠져, 켜진 스위치를 설명하려고
   * 서랍을 강제로 열지 않는다 — 가리킬 것이 화면에 없으면 코치도 뜨지 않는다.
   */
  onEnsureLayerPanelOpen?: () => void;
  /**
   * 설명할 레이어가 생겼거나 사라졌을 때. 오버레이 큐가 코치 자리를 잡아 두는 데 쓴다.
   * `blocked`로 잠시 숨어 있는 동안에도 true다(배너가 닫히면 다시 보여야 하므로).
   */
  onActiveChange?: (active: boolean) => void;
};

/**
 * 사용자가 레이어를 하나만 새로 켰을 때 — 그 스위치를 가리키며 ELI5 설명.
 * 패키지/모드 일괄 ON은 무시 (여러 키가 동시에 바뀌면 코치하지 않음).
 */
export function LayerTurnOnCoach({
  layerPrefs,
  lang = "ko",
  blocked = false,
  onEnsureLayerPanelOpen,
  onActiveChange,
}: LayerTurnOnCoachProps) {
  const prevRef = useRef<LayerPrefs | null>(null);
  const bootstrapped = useRef(false);
  const [payload, setPayload] = useState<LayerOnCoachPayload | null>(null);
  const [targetSelector, setTargetSelector] = useState("#layer-panel-toggle");
  const active = payload !== null;

  useEffect(() => {
    onActiveChange?.(active);
  }, [active, onActiveChange]);

  useEffect(() => () => onActiveChange?.(false), [onActiveChange]);

  useEffect(() => {
    if (!bootstrapped.current) {
      prevRef.current = layerPrefs;
      bootstrapped.current = true;
      return;
    }
    const prev = prevRef.current;
    prevRef.current = layerPrefs;
    if (!prev || blocked || payload) return;
    if (hasSeenLayerOnCoach("__skip_all__")) return;

    const raw = detectSingleLayerTurnOn(prev, layerPrefs);
    if (!raw) return;
    // 지구본 위 칩으로 켜는 다섯은 이름이 이미 화면에 있다 — 코치를 또 띄우지 않는다
    if (EXTERNAL_CHIP_LAYER_IDS.has(raw.layerId)) return;
    if (hasSeenLayerOnCoach(raw.layerId)) return;

    const copy = buildLayerOnCoachCopy(raw, lang);
    setPayload(copy);

    let cancelled = false;
    let tries = 0;
    const resolveTarget = () => {
      if (cancelled) return;
      const preferred = resolveLayerCoachTarget(copy.layerId);
      const isFallback = preferred === "#layer-panel-toggle";
      if (!isFallback || tries > 20) {
        /**
         * 가리킬 스위치가 화면에 없으면 코치를 띄우지 않는다.
         * 레이어 서랍 단추가 2026-12-15에 지구본에서 빠지면서, 서랍에만 있는 레이어는
         * 스포트라이트가 허공을 가리키게 됐다.
         */
        if (typeof document !== "undefined" && !document.querySelector(preferred)) {
          setPayload(null);
          return;
        }
        setTargetSelector(preferred);
        return;
      }
      tries += 1;
      window.setTimeout(resolveTarget, 100);
    };
    window.setTimeout(resolveTarget, 280);
    return () => {
      cancelled = true;
    };
  }, [layerPrefs, blocked, lang, payload, onEnsureLayerPanelOpen]);

  if (blocked || !payload) return null;

  const en = lang === "en";

  return (
    <UiSpotlightCoachmark
      open
      targetSelector={targetSelector}
      title={payload.title}
      body={payload.body}
      placement="below"
      accent="violet"
      ctaLabel={en ? "Got it" : "알겠어요"}
      skipLabel={en ? "Don’t explain layers" : "레이어 설명 끄기"}
      onDismiss={() => {
        markLayerOnCoachSeen(payload.layerId);
        setPayload(null);
      }}
      onSkip={() => {
        // 세션에서 더 이상 레이어 ON 코치를 보지 않음
        markLayerOnCoachSeen(payload.layerId);
        markLayerOnCoachSeen("__skip_all__");
        setPayload(null);
      }}
    />
  );
}

export function shouldOfferLayerTurnOnCoach(): boolean {
  return !hasSeenLayerOnCoach("__skip_all__");
}
