import type { Metadata } from "next";
import { GlobeBootLoader } from "@/components/GlobeBootLoader";
import { PathLangProvider } from "@/components/PathLangProvider";
import { getRuntimeConfig } from "@/lib/serverEnv";
import { loadViinaRenderMeta } from "@/lib/viinaServerData";
import { languageLandingMetadata } from "@/lib/seo/siteMeta";

/**
 * `/ko` — 명시적 한국어 진입점 (2026-12-28 영문권 SEO 2단계).
 *
 * 글로벌 루트 `/`와 같은 지구본 셸이지만, 경로가 언어를 정한다:
 *  - SSR `<html lang="ko">` (미들웨어 `x-cv-html-lang` → 루트 레이아웃)
 *  - canonical 자기 자신(`/ko`), hreflang은 `/`·`/en`·`/ko` 공통 대칭 묶음
 *  - 클라이언트 첫 그림도 한국어(`PathLangProvider`) — 저장된 사용자 선택이 있으면 그쪽을 따른다
 */
export const metadata: Metadata = languageLandingMetadata("ko");

export default function KoreanLandingPage() {
  const viinaMeta = loadViinaRenderMeta();
  const runtimeConfig = getRuntimeConfig();
  return (
    <PathLangProvider lang="ko">
      <GlobeBootLoader viinaMeta={viinaMeta} runtimeConfig={runtimeConfig} />
    </PathLangProvider>
  );
}
