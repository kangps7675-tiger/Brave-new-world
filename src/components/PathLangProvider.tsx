"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * `/en`·`/ko` 진입 페이지가 화면 트리에 심는 "경로 언어".
 *
 * 지구본 셸은 클라이언트 상태(Tx·useLandingLanguage·GlobeBootLoader)가 언어를
 * 결정하는데, 그 초기값은 지금까지 항상 "ko"였다. 경로로 들어온 방문자에게는
 * URL이 말하는 언어가 첫 그림이어야 하므로(서버 HTML `<html lang>`과도 같아야
 * 하이드레이션이 안 어긋난다) 이 컨텍스트로 초기값을 넘긴다.
 *
 * ⚠️ 저장된 사용자 선택(localStorage·sessionStorage)은 덮어쓰지 않는다 —
 *    첫 방문 기본값으로만 쓰이고, 이후 판정은 `landingLanguage.ts`가 맡는다.
 */
const PathLangContext = createContext<LabelLanguage | null>(null);

export function PathLangProvider({
  lang,
  children,
}: {
  lang: LabelLanguage;
  children: ReactNode;
}) {
  return <PathLangContext.Provider value={lang}>{children}</PathLangContext.Provider>;
}

/** 경로 언어 프리셋 — `/en`·`/ko` 밖(글로벌 루트 등)에서는 null */
export function usePathLanguage(): LabelLanguage | null {
  return useContext(PathLangContext);
}
