"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AirRaidBriefingContent } from "@/components/AirRaidBriefingParchment";
import type { ExerciseBriefingContent } from "@/components/ExerciseBriefingParchment";
import {
  buildBreakingFlashBriefingForLang,
  claimBreakingFlash,
  pickNextBreakingFlashHero,
  type BreakingFlashBriefing,
} from "@/lib/news/breakingFlash";
import {
  canPublish,
  gateBreakingHero,
  type GateResult,
} from "@/lib/intelContract";
import { isMajorBreakingFlashHero } from "@/lib/news/majorBreakingFlash";
import { deepDiveBlocksFlash, type DeepDiveSession } from "@/lib/deepDive/session";
import type { NewsStreamPayload } from "@/lib/news/types";
import type { PeriodicBriefing } from "@/lib/news/periodicBriefing";
import type { TheaterSitrepRegionId } from "@/lib/theaterReport/types";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  a4AutoPopupGateServerSnapshot,
  isA4AutoPopupOpen,
  subscribeA4AutoPopupOpen,
} from "@/lib/officialDocs/a4AutoPopupGate";

const BREAKING_FLASH_AUTO_ADVANCE_MS = 20_000;
/** 접속 시점에 이미 있던 속보라도 이 안쪽이면 "방금 난 속보"로 본다 */
const BREAKING_FLASH_FRESH_MINUTES = 10;

export type UseBreakingFlashControllerOptions = {
  /** 모바일 — 신속속보 Flash 양피지를 아예 고르지 않고 내린다(2026-12-21) */
  mobileBlocked?: boolean;
  entryGate: unknown;
  showModePicker: boolean;
  /** 첫 진입 「무엇을 볼까요?」 안내 — 이 동안은 양피지를 열지 않고, 닫힌 직후 옛 속보 폭주도 막는다 */
  showPurposeJobGate?: boolean;
  langChoiceDone: boolean;
  deepDiveSession: DeepDiveSession | null;
  isEconomyViewer: boolean;
  theaterSitrepRegion: TheaterSitrepRegionId | null;
  liveuaParchmentIndex: number | null;
  dailyLampSettled: boolean;
  weeklyRecapSettled: boolean;
  periodicBriefing: PeriodicBriefing | null;
  airRaidBriefing: AirRaidBriefingContent | null;
  exerciseBriefing: ExerciseBriefingContent | null;
  weeklyExpanded: boolean;
  newsStreamPayload: NewsStreamPayload | null;
  intelDisconfirmCorpus: NonNullable<Parameters<typeof gateBreakingHero>[1]>["disconfirmCorpus"];
  peaceScienceFlashDomain: "economy" | "conflict" | null;
  labelLanguage: LabelLanguage;
};

export type UseBreakingFlashControllerResult = {
  breakingFlash: BreakingFlashBriefing | null;
  breakingFlashGate: GateResult | null;
  dismissBreakingFlash: () => void;
  clearBreakingFlash: () => void;
};

/**
 * RSS/LIVEUA 신속속보 양피지 pick·publish·강제 순환 — GlobeDashboard에서 추출.
 */
export function useBreakingFlashController({
  mobileBlocked = false,
  entryGate,
  showModePicker,
  showPurposeJobGate = false,
  langChoiceDone,
  deepDiveSession,
  isEconomyViewer,
  theaterSitrepRegion,
  liveuaParchmentIndex,
  dailyLampSettled,
  weeklyRecapSettled,
  periodicBriefing,
  airRaidBriefing,
  exerciseBriefing,
  weeklyExpanded,
  newsStreamPayload,
  intelDisconfirmCorpus,
  peaceScienceFlashDomain,
  labelLanguage,
}: UseBreakingFlashControllerOptions): UseBreakingFlashControllerResult {
  const [breakingFlash, setBreakingFlash] = useState<BreakingFlashBriefing | null>(null);
  const [breakingFlashGate, setBreakingFlashGate] = useState<GateResult | null>(null);
  /** A4 자동 팝업(공식 원문·군사 하드 급보)이 화면에 떠 있는 동안 양피지를 겹쳐 열지 않는다 */
  const a4AutoPopupOpen = useSyncExternalStore(
    subscribeA4AutoPopupOpen,
    isA4AutoPopupOpen,
    a4AutoPopupGateServerSnapshot,
  );

  /** 이 접속에서 첫 스트림에 이미 들어 있던 id — 접속 직후 옛 속보가 튀지 않게 한다 */
  const baselineIdsRef = useRef<Set<string> | null>(null);
  /** 첫 진입 안내 중에 이미 떠 있던 속보 — 안내를 닫은 직후에도 기준선으로만 둔다 */
  const onboardingSkippedIdsRef = useRef<Set<string>>(new Set());
  const prevOnboardingGateRef = useRef(false);
  const newsStreamRef = useRef(newsStreamPayload);
  newsStreamRef.current = newsStreamPayload;
  useEffect(() => {
    if (baselineIdsRef.current || !newsStreamPayload) return;
    baselineIdsRef.current = new Set(
      [newsStreamPayload.hero, ...(newsStreamPayload.flashHeroes ?? [])]
        .map((h) => h?.id)
        .filter((id): id is string => Boolean(id)),
    );
  }, [newsStreamPayload]);

  const clearBreakingFlash = useCallback(() => {
    setBreakingFlash(null);
    setBreakingFlashGate(null);
  }, []);

  const dismissBreakingFlash = clearBreakingFlash;

  /** 모바일로 바뀌면 이미 서 있던 신속속보 양피지도 내린다 */
  useEffect(() => {
    if (!mobileBlocked) return;
    setBreakingFlash(null);
    setBreakingFlashGate(null);
  }, [mobileBlocked]);

  useEffect(() => {
    if (mobileBlocked) return;
    if (a4AutoPopupOpen) return;
    if (entryGate !== null || showModePicker || showPurposeJobGate) {
      // 안내가 떠 있는 동안 이미 들어와 있던 속보는 받아 두되, 안내가 닫힌 직후 양피지로 터뜨리지 않는다
      if (showPurposeJobGate) {
        prevOnboardingGateRef.current = true;
        const payload = newsStreamRef.current;
        if (payload) {
          for (const h of [payload.hero, ...(payload.flashHeroes ?? [])]) {
            if (h?.id) onboardingSkippedIdsRef.current.add(h.id);
          }
        }
      }
      return;
    }
    if (prevOnboardingGateRef.current) {
      prevOnboardingGateRef.current = false;
      const payload = newsStreamRef.current;
      if (payload) {
        for (const h of [payload.hero, ...(payload.flashHeroes ?? [])]) {
          if (h?.id) onboardingSkippedIdsRef.current.add(h.id);
        }
      }
    }
    if (!langChoiceDone) return;
    if (deepDiveBlocksFlash(deepDiveSession)) {
      if (breakingFlash) setBreakingFlash(null);
      return;
    }
    if (theaterSitrepRegion) {
      if (breakingFlash) setBreakingFlash(null);
      return;
    }
    if (!dailyLampSettled || !weeklyRecapSettled) return;
    if (periodicBriefing || airRaidBriefing || exerciseBriefing || weeklyExpanded) return;
    if (breakingFlash) return;

    // 신규 속보만 — 접속 전부터 있던 건 제외 (단, 10분 이내면 방금 난 속보로 취급)
    const baseline = baselineIdsRef.current;
    if (!baseline) return;
    // 중대한 속보만 양피지로 연다 — 위쪽 가운데 경보와 같은 문턱(isMajorBreakingFlashHero)
    const isNewHero = (h: Parameters<typeof isMajorBreakingFlashHero>[0] & { id: string; ageMinutes?: number | null }) =>
      isMajorBreakingFlashHero(h) &&
      !onboardingSkippedIdsRef.current.has(h.id) &&
      (!baseline.has(h.id) ||
        (typeof h.ageMinutes === "number" &&
          h.ageMinutes <= BREAKING_FLASH_FRESH_MINUTES));
    const baseHero = newsStreamPayload?.hero ?? null;
    const mergedPayload = {
      hero: baseHero && isNewHero(baseHero) ? baseHero : null,
      flashHeroes: (newsStreamPayload?.flashHeroes ?? []).filter(isNewHero),
    };
    // 등급·신선도 기준(shouldOpenBreakingFlash)과 중대 속보 문턱을 함께 적용
    const hero = pickNextBreakingFlashHero(mergedPayload, isEconomyViewer);
    if (!hero) return;

    const flashGate = gateBreakingHero(hero, {
      disconfirmCorpus: intelDisconfirmCorpus,
      windowHours: 72,
    });
    if (!canPublish("breaking_flash", flashGate.grade)) return;

    let cancelled = false;
    void (async () => {
      const briefing = await buildBreakingFlashBriefingForLang(
        hero,
        labelLanguage,
        isEconomyViewer,
        { peaceScienceDomain: peaceScienceFlashDomain },
      );
      if (cancelled) return;
      // 세션 중 한 번 본 신속속보는 다시 안 띄움 (관측대 포함)
      if (!claimBreakingFlash(hero.id)) return;
      setBreakingFlashGate(flashGate);
      setBreakingFlash(briefing);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    mobileBlocked,
    a4AutoPopupOpen,
    newsStreamPayload?.hero,
    newsStreamPayload?.flashHeroes,
    newsStreamPayload?.hero?.id,
    newsStreamPayload?.hero?.breakingRank,
    newsStreamPayload?.hero?.breakingGrade,
    newsStreamPayload?.hero?.title,
    newsStreamPayload?.hero?.summary,
    intelDisconfirmCorpus,
    isEconomyViewer,
    peaceScienceFlashDomain,
    labelLanguage,
    entryGate,
    showModePicker,
    showPurposeJobGate,
    langChoiceDone,
    dailyLampSettled,
    weeklyRecapSettled,
    periodicBriefing,
    airRaidBriefing,
    exerciseBriefing,
    weeklyExpanded,
    breakingFlash,
    deepDiveSession,
    theaterSitrepRegion,
    liveuaParchmentIndex,
  ]);

  useEffect(() => {
    if (!breakingFlash) return;
    const timer = window.setTimeout(() => {
      setBreakingFlash(null);
      setBreakingFlashGate(null);
    }, BREAKING_FLASH_AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [breakingFlash]);

  return {
    breakingFlash,
    breakingFlashGate,
    dismissBreakingFlash,
    clearBreakingFlash,
  };
}
