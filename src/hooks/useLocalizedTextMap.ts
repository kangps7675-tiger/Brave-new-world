"use client";

import { useEffect, useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { isMostlyEnglish, isMostlyKorean, translateTextsBatch } from "@/lib/koreanTranslate";
import { groupTranslationBatches } from "@/lib/translationChunks";

type TextEntry = { key: string; text: string };

/**
 * 이미 번역한 글 — 컴포넌트·재실행을 넘어 재사용한다.
 *
 * 목록이 조금씩 늘어날 때(속보 수신함 이어 그리기)마다 같은 제목을 다시 번역 요청하면
 * 요청이 겹쳐 앞의 응답이 버려지고, 그만큼 API 요금만 나간다(2026-12-16).
 */
const translatedTextCache = new Map<string, string>();
const TRANSLATED_CACHE_MAX = 2400;

function cacheKeyOf(lang: LabelLanguage, text: string): string {
  return `${lang}\u0000${text}`;
}

function rememberTranslation(lang: LabelLanguage, text: string, out: string): void {
  translatedTextCache.set(cacheKeyOf(lang, text), out);
  if (translatedTextCache.size > TRANSLATED_CACHE_MAX) {
    const oldest = translatedTextCache.keys().next().value;
    if (oldest) translatedTextCache.delete(oldest);
  }
}

function sameMap(a: Map<string, string>, b: Map<string, string>): boolean {
  if (a.size !== b.size) return false;
  for (const [key, value] of a) {
    if (b.get(key) !== value) return false;
  }
  return true;
}

/** 사이드바·패널 표시용 — 제목·본문을 선택 언어로 번역 (캐시·배치) */
export function useLocalizedTextMap(
  entriesInput: TextEntry[],
  lang: LabelLanguage,
): Map<string, string> {
  const signature = useMemo(
    () => `${lang}\n${entriesInput.map((e) => `${e.key}\0${e.text}`).join("\n")}`,
    [entriesInput, lang],
  );
  // 호출부가 렌더마다 새 배열(`[]`, 인라인 리터럴)을 넘겨도 내용(signature)이 같으면 같은 배열로 본다.
  // 이게 없으면 effect 가 렌더마다 돌고, 그 안의 setMap 이 다시 렌더를 불러 React #185(무한 갱신)로 터진다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const entries = useMemo(() => entriesInput, [signature]);
  const [map, setMap] = useState<Map<string, string>>(() => new Map());

  useEffect(() => {
    if (entries.length === 0) {
      // 이미 비어 있으면 같은 상태를 돌려줘 불필요한 재렌더를 막는다
      setMap((prev) => (prev.size === 0 ? prev : new Map()));
      return;
    }

    let cancelled = false;

    void (async () => {
      const next = new Map<string, string>();
      const needsWork: TextEntry[] = [];
      for (const entry of entries) {
        const trimmed = entry.text.trim();
        if (!trimmed) continue;
        if (lang === "ko" && isMostlyKorean(trimmed)) continue;
        if (lang === "en" && isMostlyEnglish(trimmed)) continue;
        const cached = translatedTextCache.get(cacheKeyOf(lang, trimmed));
        if (cached != null) {
          if (cached !== trimmed) next.set(entry.key, cached);
          continue;
        }
        needsWork.push(entry);
      }

      // 요청 한 번은 항목 20개·4,000자 안으로 묶는다. 긴 A4 원문 전문을 한 호출에 밀어 넣어
      // 서버 글자 수 상한에서 뒷부분이 번역되지 않고 원문으로 남던 문제를 막는다.
      for (const slice of groupTranslationBatches(needsWork)) {
        const translated = await translateTextsBatch(
          slice.map((e) => e.text),
          lang,
        );
        if (cancelled) return;
        slice.forEach((entry, idx) => {
          const out = (translated[idx] ?? entry.text).trim();
          const source = entry.text.trim();
          // 번역이 실패해 원문이 돌아온 건 담지 않는다 — 다음에 다시 시도해야 한다
          if (out && out !== source) {
            next.set(entry.key, out);
            rememberTranslation(lang, source, out);
          }
        });
      }

      // 배치마다 setState 하면 뉴스 목록·지구본이 번역 덩어리 수만큼 다시 그려진다.
      if (cancelled) return;
      setMap((prev) => (sameMap(prev, next) ? prev : next));
    })();

    return () => {
      cancelled = true;
    };
  }, [signature, entries, lang]);

  return map;
}

export function localizedDisplayText(
  map: Map<string, string>,
  key: string,
  fallback: string,
): string {
  return map.get(key) ?? fallback;
}

/** @deprecated use useLocalizedTextMap */
export function useKoreanTextMap(entries: TextEntry[]): Map<string, string> {
  return useLocalizedTextMap(entries, "ko");
}

/** @deprecated use localizedDisplayText */
export function koreanDisplayText(
  map: Map<string, string>,
  key: string,
  fallback: string,
): string {
  return localizedDisplayText(map, key, fallback);
}
