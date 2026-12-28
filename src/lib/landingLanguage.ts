"use client";

import { useEffect, useState } from "react";
import { markLangChoiceDone } from "@/components/globe/formatters";
import { usePathLanguage } from "@/components/PathLangProvider";
import {
  hasSavedLayerPrefs,
  loadLayerPrefs,
  saveLayerPrefs,
  type LabelLanguage,
} from "@/lib/layerPrefs";

/** 이번 탭에서 랜딩 네비가 고른 언어. dev는 레이어 prefs를 저장하지 않아서 따로 둔다. */
const LANDING_LANG_KEY = "straitdesk-landing-lang";

export const LANDING_LANG_EVENT = "straitdesk:landing-lang";

export function readLandingLanguageChoice(): LabelLanguage | null {
  if (typeof window === "undefined") return null;
  try {
    const value = sessionStorage.getItem(LANDING_LANG_KEY);
    return value === "ko" || value === "en" ? value : null;
  } catch {
    return null;
  }
}

/** 랜딩 네비에서 언어를 고르거나, 지구본을 열 때 지금 언어를 확정한다. */
export function publishLandingLanguage(lang: LabelLanguage) {
  try {
    sessionStorage.setItem(LANDING_LANG_KEY, lang);
  } catch {
    // ignore
  }
  const prefs = loadLayerPrefs();
  if (prefs.labelLanguage !== lang) {
    saveLayerPrefs({ ...prefs, labelLanguage: lang });
  }
  markLangChoiceDone();
  if (typeof document !== "undefined") document.documentElement.lang = lang;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<LabelLanguage>(LANDING_LANG_EVENT, { detail: lang }));
  }
}

/**
 * 지금 화면이 써야 하는 언어 — `/en`·`/ko` 경로 프리셋(pathLang)을 첫 방문 기본값으로만 쓴다.
 *
 *  1. 이번 탭에서 고른 언어(sessionStorage) → 그대로
 *  2. 저장된 사용자 설정(localStorage layerPrefs)이 있으면 → 그대로 (경로가 덮어쓰지 않는다)
 *  3. 저장된 설정이 없으면 → 경로 언어(`/en`이면 en, `/ko`이면 ko)
 *  4. 경로 프리셋도 없으면(글로벌 루트 등) → 기존처럼 브라우저·리퍼러로 추정
 */
export function resolveLandingLanguage(pathLang: LabelLanguage | null = null): LabelLanguage {
  const choice = readLandingLanguageChoice();
  if (choice) return choice;
  if (pathLang && !hasSavedLayerPrefs()) return pathLang;
  return loadLayerPrefs().labelLanguage;
}

/** 랜딩 전 구간이 같은 언어를 본다. 첫 그림은 경로 언어(없으면 한국어)로 맞추고, 저장된 선택은 마운트 뒤에 반영한다. */
export function useLandingLanguage(): LabelLanguage {
  const pathLang = usePathLanguage();
  const [lang, setLang] = useState<LabelLanguage>(pathLang ?? "ko");
  useEffect(() => {
    const read = () => {
      const next = resolveLandingLanguage(pathLang);
      setLang(next);
      document.documentElement.lang = next;
    };
    read();
    window.addEventListener(LANDING_LANG_EVENT, read);
    return () => window.removeEventListener(LANDING_LANG_EVENT, read);
  }, [pathLang]);
  return lang;
}
