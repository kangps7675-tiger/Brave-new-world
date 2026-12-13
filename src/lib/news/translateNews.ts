/**
 * RSS·GDELT 뉴스 번역 — UI 언어에 맞춤 (ko↔en).
 * Telegram OSINT 텍스트는 이 경로에 절대 넣지 않음 — @see src/lib/licensing/telegramOsintPolicy.ts
 */
import {
  isMostlyEnglish,
  isMostlyKorean,
  isTranslationEnabled,
  mapPool,
  translateText,
} from "@/lib/koreanTranslate";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { fixKoreanTranslation } from "@/lib/news/translationKoPostEdit";
import { normalizeKoMilitaryTerms } from "@/lib/militaryTerms";
import type { HeroBreakingItem, NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

async function translateNewsItem(
  item: NewsStreamItem,
  lang: LabelLanguage,
): Promise<NewsStreamItem> {
  if (lang === "en") {
    // EN: 원문 title/summary만 — KO 필드로 덮지 않음
    return item;
  }
  const titleKo = item.titleKo?.trim()
    ? normalizeKoMilitaryTerms(fixKoreanTranslation(item.title, item.titleKo))
    : await translateText(item.title, "ko");
  const bodyKo = item.bodyKo?.trim()
    ? normalizeKoMilitaryTerms(fixKoreanTranslation(item.summary ?? "", item.bodyKo))
    : item.summary
      ? await translateText(item.summary, "ko")
      : undefined;
  return {
    ...item,
    titleKo,
    bodyKo,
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

function koDisplayTitle(item: Pick<NewsStreamItem, "title" | "titleKo">): string {
  return item.titleKo?.trim() || item.title;
}

/** 번역이 실패해 한국어 칸에 외국어 원문이 남은 속보인가 */
export function isUntranslatedForKorean(item: Pick<NewsStreamItem, "title" | "titleKo">): boolean {
  const shown = koDisplayTitle(item);
  return UNREADABLE_SCRIPT_RE.test(shown) && !isMostlyKorean(shown);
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
  if (!isTranslationEnabled()) return lang === "ko" ? dropUntranslatedHeroes(payload) : payload;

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
  return lang === "ko" ? dropUntranslatedHeroes(translated) : translated;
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
 * en 캐시: 원문 title이 한글이면 영문 번역해 title에 두고 titleKo는 보존.
 */
export async function ensureEnglishNewsPayload(
  payload: NewsStreamPayload,
): Promise<NewsStreamPayload> {
  if (!isTranslationEnabled()) return payload;
  const originals = [
    ...(payload.hero ? [payload.hero.title] : []),
    ...(payload.flashHeroes ?? []).map((i) => i.title),
    ...payload.verified.map((i) => i.title),
    ...payload.stateMedia.map((i) => i.title),
  ].filter(Boolean);
  if (originals.length === 0) return payload;
  if (originals.every((t) => isMostlyEnglish(t))) return payload;

  const translateEnItem = async (item: NewsStreamItem): Promise<NewsStreamItem> => {
    if (isMostlyEnglish(item.title)) return item;
    const title = await translateText(item.title, "en");
    const summary = item.summary
      ? isMostlyEnglish(item.summary)
        ? item.summary
        : await translateText(item.summary, "en")
      : undefined;
    return {
      ...item,
      titleKo: item.titleKo || (isMostlyKorean(item.title) ? item.title : item.titleKo),
      bodyKo:
        item.bodyKo ||
        (item.summary && isMostlyKorean(item.summary) ? item.summary : item.bodyKo),
      title,
      summary,
    };
  };

  return {
    ...payload,
    hero: payload.hero ? ((await translateEnItem(payload.hero)) as HeroBreakingItem) : null,
    flashHeroes: payload.flashHeroes?.length
      ? await mapPool(payload.flashHeroes, (item) => translateEnItem(item) as Promise<HeroBreakingItem>, 4)
      : payload.flashHeroes,
    verified: await mapPool(payload.verified, translateEnItem, 6),
    stateMedia: await mapPool(payload.stateMedia, translateEnItem, 4),
  };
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
  if (lang === "en") return payload;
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
  if (!changed) return dropUntranslatedHeroes(payload);
  return dropUntranslatedHeroes({ ...payload, hero, flashHeroes, verified, stateMedia });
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
  return originals.length > 0 && !originals.every((t) => isMostlyEnglish(t));
}
