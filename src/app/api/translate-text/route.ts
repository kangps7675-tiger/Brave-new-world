import { NextResponse } from "next/server";
import { isMostlyEnglish, isMostlyKorean, mapPool, translateText } from "@/lib/koreanTranslate";
import { normalizeKoMilitaryTerms } from "@/lib/militaryTerms";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { NO_STORE_HEADERS } from "@/lib/httpCacheHeaders";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { guardAiRoute } from "@/lib/auth/sessionGuard";
import { TRANSLATE_MAX_REQUEST_CHARS, TRANSLATE_MAX_TEXT_CHARS } from "@/lib/translateGuard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = {
  texts?: unknown;
  lang?: unknown;
};

/**
 * 브라우저용 번역 프록시 — 서버에서만 번역 API를 부른다 (CORS·약관 노출 최소화).
 * 클라이언트는 이 엔드포인트만 호출한다.
 *
 * 비용 방어: 같은 글은 한 번만 번역하고, 글 하나·요청 하나의 글자 수에 상한을 둔다.
 * 상한을 넘는 글은 번역하지 않고 원문을 그대로 돌려준다. 하루 상한과 D1 캐시는 koreanTranslate 쪽에 있다.
 */
export async function POST(req: Request) {
  const guard = await guardAiRoute(req);
  if (guard) return guard;
  const limited = enforceIpRateLimit(req, RATE_PRESETS.translateText);
  if (limited) return limited;
  try {
    const body = (await req.json()) as Body;
    const lang: LabelLanguage = body.lang === "en" ? "en" : "ko";
    const texts = Array.isArray(body.texts)
      ? body.texts.map((t) => (typeof t === "string" ? t : "")).slice(0, 40)
      : [];
    if (texts.length === 0) {
      return NextResponse.json({ translations: [] }, { headers: NO_STORE_HEADERS });
    }

    // 같은 글은 한 번만, 이미 목표 언어인 글은 번역기에 넘기지 않고, 너무 긴 글과 요청 합계를 넘는 글은 건너뛴다
    const unique = new Map<string, string | null>();
    let budget = TRANSLATE_MAX_REQUEST_CHARS;
    for (const raw of texts) {
      const text = raw.trim();
      if (!text || unique.has(text)) continue;
      // 이미 한국어인 글은 약어만 정리해 그대로 돌려준다 — 유료 번역·글자 수 계산 대상이 아니다
      if (lang === "ko" && isMostlyKorean(text)) {
        unique.set(text, normalizeKoMilitaryTerms(text));
        continue;
      }
      if (lang === "en" && isMostlyEnglish(text)) {
        unique.set(text, text);
        continue;
      }
      if (text.length > TRANSLATE_MAX_TEXT_CHARS || text.length > budget) {
        unique.set(text, null);
        continue;
      }
      budget -= text.length;
      unique.set(text, "todo");
    }
    const todo = [...unique.entries()].filter(([, v]) => v === "todo").map(([k]) => k);
    const done = await mapPool(todo, (text) => translateText(text, lang), 6);
    todo.forEach((text, i) => unique.set(text, done[i] ?? text));

    const translations = texts.map((raw) => {
      const text = raw.trim();
      return (text && unique.get(text)) || raw;
    });
    console.log(
      JSON.stringify({
        route: "translate-text",
        lang,
        texts: texts.length,
        chars: texts.reduce((n, t) => n + t.length, 0),
        translatedChars: todo.reduce((n, t) => n + t.length, 0),
        skipped: unique.size - todo.length,
      }),
    );
    return NextResponse.json({ translations }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    const message = err instanceof Error ? err.message : "translate failed";
    return NextResponse.json(
      { translations: [], error: message },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
