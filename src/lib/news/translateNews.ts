/**
 * RSS·GDELT 뉴스 번역 — UI 언어에 맞춤 (ko↔en).
 * Telegram OSINT 텍스트는 이 경로에 절대 넣지 않음 — @see src/lib/licensing/telegramOsintPolicy.ts
 */
import { isTranslationHeldForFlip, translateGuardStats } from "@/lib/translateGuard";
import {
  isMostlyEnglish,
  isMostlyKorean,
  isTranslationEnabled,
  mapPool,
  translateText,
} from "@/lib/koreanTranslate";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { fixKoreanTranslation } from "@/lib/news/translationKoPostEdit";
import { runNewsDesk } from "@/lib/news/newsDesk";
import { normalizeKoMilitaryTerms } from "@/lib/militaryTerms";
import type { HeroBreakingItem, NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

/**
 * 페이로드 정리 한 번에 — 편집 데스크(`newsDesk.ts`)를 거친다.
 * 캐시 사본(최대 2시간)에 이미 들어간 기사도 여기서 걸러지므로 배포 직후에도 화면이 깨끗하다.
 */
function sanitizeNewsPayload(payload: NewsStreamPayload): NewsStreamPayload {
  return runNewsDesk(payload);
}

async function translateNewsItem(
  item: NewsStreamItem,
  lang: LabelLanguage,
): Promise<NewsStreamItem> {
  // EN: 원문이 한글·히브리어 등이면 영문으로 옮긴다. 원문은 titleKo/bodyKo에 남긴다.
  if (lang === "en") return translateItemToEnglish(item);
  const titleKo = item.titleKo?.trim()
    ? normalizeKoMilitaryTerms(fixKoreanTranslation(item.title, item.titleKo))
    : await translateText(item.title, "ko");
  const bodyKo = item.bodyKo?.trim()
    ? normalizeKoMilitaryTerms(fixKoreanTranslation(item.summary ?? "", item.bodyKo))
    : item.summary
      ? await translateText(item.summary, "ko")
      : undefined;
  // 번역 길목이 뜻이 뒤집혀 내주지 않은 제목 — 원문 제목에 「(번역 보류)」를 달게 표시한다
  const held = !item.titleKo?.trim() && !isMostlyKorean(titleKo ?? "") && isTranslationHeldForFlip(item.title);
  return {
    ...item,
    titleKo,
    bodyKo,
    ...(held ? { translationHeld: true } : {}),
    // 하위 호환: 기존 카드가 item.title만 읽는 경로용 (원문은 title에 유지)
  };
}

async function translateHero(
  hero: HeroBreakingItem,
  lang: LabelLanguage,
): Promise<HeroBreakingItem> {
  const base = await translateNewsItem(hero, lang);
  return { ...hero, ...base };
}

/** 한국어 화면에서 읽을 수 없는 문자(히브리·아랍·키릴·태국·데바나가리)가 그대로 남은 제목 */
const UNREADABLE_SCRIPT_RE = /[\u0590-\u05FF\u0600-\u06FF\u0400-\u04FF\u0E00-\u0E7F\u0900-\u097F]/;

/**
 * 라틴 문자 밖의 문자 — 영문 화면이 그대로 내보내면 읽을 수 없는 제목이다.
 * 그리스·키릴·히브리·아랍·태국·데바나가리·가나·한자·한글을 한 묶음으로 본다.
 */
const NON_LATIN_SCRIPT_RE =
  /[\u0370-\u052F\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\u0900-\u097F\u0E00-\u0E7F\u1100-\u11FF\u2E80-\u2FDF\u3040-\u30FF\u3130-\u318F\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFB50-\uFDFF\uFE70-\uFEFF]/;

function koDisplayTitle(item: Pick<NewsStreamItem, "title" | "titleKo">): string {
  return item.titleKo?.trim() || item.title;
}

/** 번역이 실패해 한국어 칸에 외국어 원문이 남은 속보인가 */
export function isUntranslatedForKorean(item: Pick<NewsStreamItem, "title" | "titleKo">): boolean {
  const shown = koDisplayTitle(item);
  return UNREADABLE_SCRIPT_RE.test(shown) && !isMostlyKorean(shown);
}

/**
 * 영문 화면에 라틴 문자 밖의 글자가 남은 제목인가.
 * 2026-12-15 실서버 `?lang=en`의 `verified` 2번이 연합뉴스 북한의 한글 제목이었다.
 */
export function isUntranslatedForEnglish(item: Pick<NewsStreamItem, "title">): boolean {
  return NON_LATIN_SCRIPT_RE.test(item.title ?? "");
}

/**
 * 영문 화면에서, 영문으로 옮기지 못한 제목은 내보내지 않는다.
 * 머리기사가 걸리면 남은 타전 중 첫 번째로 대신하고, 목록에서는 그 기사만 뺀다.
 */
export function dropUntranslatedForEnglish(payload: NewsStreamPayload): NewsStreamPayload {
  const keep = <T extends NewsStreamItem>(item: T) => !isUntranslatedForEnglish(item);
  const verified = payload.verified.filter(keep);
  const stateMedia = payload.stateMedia.filter(keep);
  const flashHeroes = payload.flashHeroes?.filter(keep);
  const heroOk = payload.hero ? !isUntranslatedForEnglish(payload.hero) : true;
  const hero = heroOk ? payload.hero : (flashHeroes?.[0] ?? null);
  const unchanged =
    heroOk &&
    verified.length === payload.verified.length &&
    stateMedia.length === payload.stateMedia.length &&
    (flashHeroes?.length ?? 0) === (payload.flashHeroes?.length ?? 0);
  if (unchanged) return payload;
  return { ...payload, hero, flashHeroes, verified, stateMedia };
}

/**
 * 영문 화면용 기사 하나 — 영문이 아닌 제목·요약만 옮긴다.
 * 한국어 원문은 titleKo/bodyKo에 남겨 두어 한국어 화면이 같은 기사를 그대로 쓸 수 있게 한다.
 */
async function translateItemToEnglish(item: NewsStreamItem): Promise<NewsStreamItem> {
  const titleNeeds = !isMostlyEnglish(item.title) || NON_LATIN_SCRIPT_RE.test(item.title);
  const summary = item.summary;
  const summaryNeeds = Boolean(
    summary && (!isMostlyEnglish(summary) || NON_LATIN_SCRIPT_RE.test(summary)),
  );
  if (!titleNeeds && !summaryNeeds) return item;
  const title = titleNeeds ? await translateText(item.title, "en") : item.title;
  return {
    ...item,
    titleKo: item.titleKo || (isMostlyKorean(item.title) ? item.title : item.titleKo),
    bodyKo: item.bodyKo || (summary && isMostlyKorean(summary) ? summary : item.bodyKo),
    title,
    summary: summaryNeeds && summary ? await translateText(summary, "en") : summary,
  };
}

/**
 * 한국어 화면의 머리기사에서, 번역이 안 된 외국어 원문 속보를 뺀다.
 * 머리기사가 걸리면 번역된 다음 속보로 대신하고, 없으면 비운다. 목록(verified 등)은 건드리지 않는다.
 */
export function dropUntranslatedHeroes(payload: NewsStreamPayload): NewsStreamPayload {
  const flash = payload.flashHeroes?.filter((h) => !isUntranslatedForKorean(h));
  const flashChanged = (payload.flashHeroes?.length ?? 0) !== (flash?.length ?? 0);
  const heroBad = payload.hero ? isUntranslatedForKorean(payload.hero) : false;
  if (!heroBad && !flashChanged) return payload;
  return {
    ...payload,
    hero: heroBad ? (flash?.[0] ?? null) : payload.hero,
    flashHeroes: flashChanged ? flash : payload.flashHeroes,
  };
}

export async function translateNewsStreamPayload(
  payload: NewsStreamPayload,
  lang: LabelLanguage = "ko",
): Promise<NewsStreamPayload> {
  if (!isTranslationEnabled()) {
    const kept = lang === "ko" ? dropUntranslatedHeroes(payload) : dropUntranslatedForEnglish(payload);
    return sanitizeNewsPayload(kept);
  }

  const verified = await mapPool(payload.verified, (item) => translateNewsItem(item, lang), 6);
  const stateMedia = await mapPool(payload.stateMedia, (item) => translateNewsItem(item, lang), 4);
  const hero = payload.hero ? await translateHero(payload.hero, lang) : null;
  const flashHeroes = payload.flashHeroes?.length
    ? await mapPool(payload.flashHeroes, (item) => translateHero(item, lang), 4)
    : payload.flashHeroes;

  const translated = {
    ...payload,
    hero,
    flashHeroes,
    verified,
    stateMedia,
  };
  const localized =
    lang === "ko" ? dropUntranslatedHeroes(translated) : dropUntranslatedForEnglish(translated);
  // 히브리어·중국어 원문은 영문으로 옮긴 뒤에야 소음인지 읽힌다 — 번역 뒤에 한 번 더 거른다
  return { ...sanitizeNewsPayload(localized), translation: translateGuardStats() };
}

function collectTitles(payload: NewsStreamPayload): string[] {
  return [
    ...(payload.hero ? [payload.hero.titleKo || payload.hero.title] : []),
    ...(payload.flashHeroes ?? []).map((i) => i.titleKo || i.title),
    ...payload.verified.map((i) => i.titleKo || i.title),
    ...payload.stateMedia.map((i) => i.titleKo || i.title),
  ].filter(Boolean);
}

/**
 * ko 캐시가 영문 원문으로 남아 있으면 재번역.
 * titleKo가 없거나 비한글이면 전체 페이로드를 다시 돌린다.
 */
export async function ensureKoreanNewsPayload(
  payload: NewsStreamPayload,
): Promise<NewsStreamPayload> {
  if (!isTranslationEnabled()) return dropUntranslatedHeroes(payload);
  const titles = collectTitles(payload);
  if (titles.length === 0) return payload;
  if (titles.every((t) => isMostlyKorean(t))) return payload;
  return translateNewsStreamPayload(payload, "ko");
}

/**
 * en 캐시: 영문이 아닌 제목·요약을 영문으로 옮기고, 옮기지 못한 제목은 빼다.
 * 한 번 옮긴 문장은 `translateText` 안의 캐시에 남아 다음 빌드에서 다시 과금되지 않는다.
 */
export async function ensureEnglishNewsPayload(
  payload: NewsStreamPayload,
): Promise<NewsStreamPayload> {
  if (!isTranslationEnabled()) return dropUntranslatedForEnglish(payload);
  if (!needsLocalization(payload, "en")) return payload;
  return translateNewsStreamPayload(payload, "en");
}

/** UI 언어에 맞춰 캐시 페이로드 언어를 강제 */
export async function ensureLocalizedNewsPayload(
  payload: NewsStreamPayload,
  lang: LabelLanguage,
): Promise<NewsStreamPayload> {
  return lang === "en" ? ensureEnglishNewsPayload(payload) : ensureKoreanNewsPayload(payload);
}

/**
 * 캐시에 있던 사본을 응답에 그대로 쓸 때 — 네트워크 번역 없이 정리만 한다.
 * 번역이 꺼져 있거나 실패해 외국어가 남은 머리기사는 내보내지 않는다(목록은 그대로).
 * 저장된 번역에 알려진 오역(outlets→매장, Netherlands→네트워크)이 남아 있으면 여기서 바로잡는다 —
 * 다시 번역하지 않고 문자열만 고치므로 비용이 없다.
 */
export function localizeCachedPayload(
  payload: NewsStreamPayload,
  lang: LabelLanguage,
): NewsStreamPayload {
  // 영문 화면: 번역은 기다리지 않고, 옮기지 못한 제목만 빼다
  if (lang === "en") return sanitizeNewsPayload(dropUntranslatedForEnglish(payload));
  let changed = false;
  const fix = (item: NewsStreamItem): NewsStreamItem => {
    const titleKo = item.titleKo ? normalizeKoMilitaryTerms(fixKoreanTranslation(item.title, item.titleKo)) : item.titleKo;
    const bodyKo = item.bodyKo ? normalizeKoMilitaryTerms(fixKoreanTranslation(item.summary ?? "", item.bodyKo)) : item.bodyKo;
    if (titleKo === item.titleKo && bodyKo === item.bodyKo) return item;
    changed = true;
    return { ...item, titleKo, bodyKo };
  };
  const hero = payload.hero ? (fix(payload.hero) as HeroBreakingItem) : null;
  const flashHeroes = payload.flashHeroes?.map((h) => fix(h) as HeroBreakingItem);
  const verified = payload.verified.map(fix);
  const stateMedia = payload.stateMedia.map(fix);
  // 고칠 것이 없으면 같은 객체를 그대로 돌려준다(캐시 사본을 새 것으로 오인하지 않게)
  if (!changed) return sanitizeNewsPayload(dropUntranslatedHeroes(payload));
  return sanitizeNewsPayload(
    dropUntranslatedHeroes({ ...payload, hero, flashHeroes, verified, stateMedia }),
  );
}

/**
 * 캐시 사본이 요청 언어로 아직 다 옮겨지지 않았는가.
 * true면 응답은 지금 사본으로 내보내고, 번역은 뒤에서 돌린다.
 */
export function needsLocalization(
  payload: NewsStreamPayload,
  lang: LabelLanguage,
): boolean {
  if (!isTranslationEnabled()) return false;
  if (lang === "ko") {
    const titles = collectTitles(payload);
    return titles.length > 0 && !titles.every((t) => isMostlyKorean(t));
  }
  const originals = [
    ...(payload.hero ? [payload.hero.title] : []),
    ...(payload.flashHeroes ?? []).map((i) => i.title),
    ...payload.verified.map((i) => i.title),
    ...payload.stateMedia.map((i) => i.title),
  ].filter(Boolean);
  return (
    originals.length > 0 &&
    (!originals.every((t) => isMostlyEnglish(t)) ||
      originals.some((t) => NON_LATIN_SCRIPT_RE.test(t)))
  );
}
