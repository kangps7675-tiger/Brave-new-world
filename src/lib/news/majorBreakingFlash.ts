/**
 * 속보 양피지 창은 중대한 속보에만 뜬다 (2026-12-19, 필성 지시).
 *
 * 예전에는 S급이면 외교·훈련·선거처럼 분류만 된 정세 기사도 양피지로 펼쳐졌다. 화면 한가운데를
 * 덮고 타전음까지 내는 창이라, 위쪽 가운데 경보(Flash 배너)와 같은 문턱을 넘은 것만 띄운다.
 * 문턱은 `bannerSeverity` 3 이상이다: 실제로 벌어진 타격·침공·전선 기동, 핵 실험·경보,
 * 쿠데타·계엄·테러, 북한 탄도미사일, 신무기, 군사교리 변경, 봉쇄·통항 중단, 거시경제 큰 속보,
 * 국책·전략 인프라 대형 투자. 사이버·소요(2)와 외교·훈련·선거(1)는 양피지로 열지 않는다.
 *
 * 등급·신선도 검사(`shouldOpenBreakingFlash`)는 그대로 거친 뒤 이 문턱을 한 번 더 본다.
 */

import { BANNER_ALERT_MIN_SEVERITY, bannerSeverity } from "@/lib/bannerSeverity";
import type { HeroBreakingItem } from "@/lib/news/types";

type MajorInput = Pick<HeroBreakingItem, "title"> & {
  titleKo?: string | null;
  summary?: string | null;
  bodyKo?: string | null;
};

export function isMajorBreakingFlashHero(hero: MajorInput | null | undefined): boolean {
  if (!hero?.title) return false;
  const text = [hero.summary, hero.bodyKo].filter(Boolean).join(" ");
  const titles = [hero.title, hero.titleKo].filter((t): t is string => Boolean(t?.trim()));
  return titles.some((title) => bannerSeverity({ title, text }) >= BANNER_ALERT_MIN_SEVERITY);
}
