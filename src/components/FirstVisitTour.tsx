"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { UiSpotlightCoachmark } from "@/components/UiSpotlightCoachmark";
import { markChromeCoachDone } from "@/components/ChromeOnboardingCoach";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { ViewerMode } from "@/lib/viewPackages";
import {
  FIRST_VISIT_TOUR_STEPS,
  markFirstVisitTourDone,
  tourStepCopy,
  type FirstVisitTourStepId,
} from "@/lib/firstVisitTour";
import { requestTopMenuClose, requestTopMenuOpen } from "@/lib/topMenu";
import { setFirstVisitTourActive } from "@/lib/firstVisitTourState";

type FirstVisitTourProps = {
  active: boolean;
  lang?: LabelLanguage;
  viewerMode: ViewerMode;
  onClose: () => void;
  onOpenIntel: () => void;
  onCloseIntel: () => void;
  onOpenLayers?: () => void;
  onCloseLayers?: () => void;
};

/**
 * 첫 방문 스포트라이트 투어.
 * 단계는 「다음」CTA만으로 진행 — 배경 클릭·연타로 촤르륵 넘어가지 않음.
 */
export function FirstVisitTour({
  active,
  lang = "ko",
  onClose,
  onOpenIntel,
  onCloseIntel,
  onOpenLayers,
  onCloseLayers,
}: FirstVisitTourProps) {
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const [resolvedSelector, setResolvedSelector] = useState("#map-globe-section");
  const steps = FIRST_VISIT_TOUR_STEPS;
  const step = steps[index] ?? steps[0]!;
  const total = steps.length;
  const en = lang === "en";

  const onOpenIntelRef = useRef(onOpenIntel);
  const onCloseIntelRef = useRef(onCloseIntel);
  const onOpenLayersRef = useRef(onOpenLayers);
  const onCloseLayersRef = useRef(onCloseLayers);
  onOpenIntelRef.current = onOpenIntel;
  onCloseIntelRef.current = onCloseIntel;
  onOpenLayersRef.current = onOpenLayers;
  onCloseLayersRef.current = onCloseLayers;

  const finish = useCallback(() => {
    markFirstVisitTourDone();
    markChromeCoachDone();
    onCloseIntelRef.current();
    onCloseLayersRef.current?.();
    requestTopMenuClose();
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!active) {
      setIndex(0);
      setReady(false);
      return;
    }
    setIndex(0);
  }, [active, steps.length]);

  /**
   * 투어가 화면에 떠 있는 동안 표시 — 같은 상단 가운데 자리를 쓰는 자동 알림(속보 배너·긴급 여행경보 등)이
   * 투어 말풍선을 덮지 않도록 잠시 내린다. 투어가 끝나거나 스킵되면(언마운트) 바로 풀린다.
   */
  useEffect(() => {
    if (!active) return undefined;
    setFirstVisitTourActive(true);
    return () => setFirstVisitTourActive(false);
  }, [active]);

  useEffect(() => {
    if (!active || !step) return;
    setReady(false);

    // 현행 단계는 시트·레이어 패널을 열지 않는다 — 열려 있으면 닫아 대상이 가려지지 않게 한다
    onCloseIntelRef.current();
    onCloseLayersRef.current?.();

    // 메뉴 단계에서는 드롭다운을 직접 펼쳐 보여 준다 (호버 서랍을 없앤 뒤)
    if (step.openMenu) requestTopMenuOpen();
    else requestTopMenuClose();

    let cancelled = false;
    let tries = 0;
    const wait = () => {
      if (cancelled) return;
      const el = document.querySelector(step.targetSelector);
      if (el) {
        setResolvedSelector(step.targetSelector);
        setReady(true);
        return;
      }
      if (tries > 24) {
        const fallback =
          document.querySelector("#map-globe-section") != null
            ? "#map-globe-section"
            : "#app-hover-nav";
        setResolvedSelector(fallback);
        setReady(true);
        return;
      }
      tries += 1;
      window.setTimeout(wait, 120);
    };
    // 패널/시트 열림 + 이전 오버레이 클릭 관통을 피하려고 약간 대기
    const t = window.setTimeout(wait, step.openMenu ? 200 : 80);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [active, index, step]);

  const copy = useMemo(
    () => tourStepCopy(step, lang),
    [step, lang],
  );

  if (!active || !ready) return null;

  const isLast = index >= total - 1;
  const isFirst = index <= 0;

  return (
    <UiSpotlightCoachmark
      open
      targetSelector={resolvedSelector}
      title={copy.title}
      body={copy.body}
      progressLabel={`${index + 1} / ${total}`}
      placement={step.placement}
      accent={step.accent}
      ctaLabel={isLast ? (en ? "Done" : "완료") : en ? "Next" : "다음"}
      skipLabel={en ? "Skip tour" : "투어 스킵"}
      backLabel={isFirst ? undefined : en ? "Back" : "이전"}
      onDismiss={() => {
        if (isLast) finish();
        else setIndex((i) => Math.min(i + 1, total - 1));
      }}
      onSkip={finish}
      onBack={isFirst ? undefined : () => setIndex((i) => Math.max(i - 1, 0))}
    />
  );
}

export type { FirstVisitTourStepId };
