import type { LabelLanguage } from "@/lib/layerPrefs";
// 워커도 이 파일을 불러 `@/` 별칭 대신 상대 경로로 둔다
import { prepareEnglishForKoreanMt } from "./news/translationKoPostEdit";

/**
 * 서버 번역 공급자. 공식 API 키가 있으면 그것을 먼저 쓰고, 없거나 실패하면 다음 순서로 넘어간다.
 *   1) DeepL        — DEEPL_API_KEY       (키가 `:fx`로 끝나면 무료 요금제 주소)
 *   2) Google Cloud — GOOGLE_TRANSLATE_API_KEY (Cloud Translation v2, 공식 API)
 *   3) Anthropic    — ANTHROPIC_API_KEY   (워커·서버에 이미 있는 키. 값이 드는 호출이라 공식 번역 키 뒤에 둔다)
 *   4) 비공식 gtx   — 공식 번역 키(DeepL·Google)가 없을 때만 쓰는 마지막 수단. 약관상 불안하고 막히면 원문이 그대로 나온다.
 *                    공식 키가 있으면 그 키가 실패해도 gtx로 넘어가지 않는다(2026-12-26). `TRANSLATE_FREE_FALLBACK=off`면 아예 끈다.
 *                    **상업 티어(`COMMERCIAL_TIER_ENABLED=true`)에서는 무조건 끈다**(노란불 3 — Google 서비스 약관상
 *                    비공식 웹 UI 엔드포인트다. 유료화 전에 DeepL·Google Cloud 공식 API 로 전환).
 *
 * 2026-12-08 확인: DeepL·Google 키가 없는 배포에서는 gtx만 남는데, 워커(Cloudflare)에서 gtx가 막혀
 * 공식 문서 제목 번역이 통째로 비어 있었다(`translate_tries`만 오르고 `title_ko`가 빈 상태).
 * 그 자리를 이미 등록된 Anthropic 키로 메운다.
 *
 * 2026-12-13: 화면을 열 때마다 도는 번역(뉴스·텔레그램·브리핑 제목, /api/translate-text)까지 문장 하나마다
 * Sonnet을 불러 크레딧이 빠르게 줄었다. 그래서 Anthropic은 `paid: true`로 부른 곳(결과를 D1에 한 번 저장하는
 * 워커 공식 문서 수집)에서만 쓰고, 모델도 가벼운 Haiku로 둔다. 화면 쪽 번역은 예전처럼 공식 키 → gtx 순이다.
 *
 * 각 함수는 실패하면 null을 돌려준다(원문을 돌려주지 않는다). 그래야 다음 공급자로 넘어갈 수 있다.
 */

export type TranslateProvider = "deepl" | "google-cloud" | "anthropic" | "gtx";

export type TranslateResult = { text: string; provider: TranslateProvider };

type Env = Record<string, string | undefined>;

/**
 * 상업(유료) 티어가 켜져 있는가. 워커도 이 파일을 불러 `@/` 별칭 없이 동작하도록 여기서 직접 env 를 본다.
 * 상업 티어에서는 비공식 gtx 폴백을 부르지 않는다(노란불 3 — @see docs/commercial-licensing.md).
 */
export function isTranslateCommercialTier(env: Env = process.env): boolean {
  return env.COMMERCIAL_TIER_ENABLED === "true" || env.NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED === "true";
}

/**
 * 비공식 gtx를 마지막 수단으로 쓸지. `TRANSLATE_FREE_FALLBACK=off`(0·false·no)면 끈다 — 공식 키가 없으면
 * 번역하지 않고 원문을 둔다. 값이 없으면 지금처럼 켜 둔다.
 * 단, 상업 티어에서는 항상 끈다 — 공식 번역 키(DeepL·Google Cloud)로만 번역한다.
 */
export function freeFallbackEnabled(env: Env = process.env): boolean {
  if (isTranslateCommercialTier(env)) return false;
  const raw = env.TRANSLATE_FREE_FALLBACK?.trim().toLowerCase();
  return !(raw === "off" || raw === "0" || raw === "false" || raw === "no");
}

export function configuredProviders(env: Env = process.env, opts: { paid?: boolean } = {}): TranslateProvider[] {
  const out: TranslateProvider[] = [];
  if (env.DEEPL_API_KEY?.trim()) out.push("deepl");
  if (env.GOOGLE_TRANSLATE_API_KEY?.trim()) out.push("google-cloud");
  const official = out.length > 0;
  // 값이 드는 호출. 결과를 저장해 두는 곳만 켠다(화면 요청마다 돌면 크레딧이 샌다)
  if (opts.paid && env.ANTHROPIC_API_KEY?.trim()) out.push("anthropic");
  // 공식 번역 키가 있으면 gtx로 넘어가지 않는다. 유료 번역이 실패하거나 하루 상한에 걸린 날은 원문을 둔다
  // (필성 2026-12-23 「지금처럼 원문 두기」). 예전에는 DeepL이 실패하면 조용히 gtx 번역이 나갔다.
  if (!official && freeFallbackEnabled(env)) out.push("gtx");
  return out;
}

async function viaDeepl(
  text: string,
  target: LabelLanguage,
  key: string,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  const host = key.endsWith(":fx") ? "api-free.deepl.com" : "api.deepl.com";
  const res = await fetchImpl(`https://${host}/v2/translate`, {
    method: "POST",
    headers: {
      Authorization: `DeepL-Auth-Key ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text: [text], target_lang: target === "ko" ? "KO" : "EN-US" }),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { translations?: Array<{ text?: unknown }> };
  const out = data.translations?.[0]?.text;
  return typeof out === "string" && out.trim() ? out.trim() : null;
}

async function viaGoogleCloud(
  text: string,
  target: LabelLanguage,
  key: string,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  const res = await fetchImpl(
    `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: text, target: target === "ko" ? "ko" : "en", format: "text" }),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    },
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    data?: { translations?: Array<{ translatedText?: unknown }> };
  };
  const out = data.data?.translations?.[0]?.translatedText;
  return typeof out === "string" && out.trim() ? out.trim() : null;
}

/** Anthropic Messages API 주소 — 메일 언어판 번역(`briefLocale.ts`)과 같은 주소를 쓴다 */
export const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
/** 키 발급 후 ANTHROPIC_MODEL 로 덮어쓰기 — 워커·서버의 다른 LLM 경로와 같은 기본값 */
/** 번역은 짧은 제목이 대부분이라 가벼운 모델로 충분하다 */
export const DEFAULT_TRANSLATE_MODEL = "claude-haiku-4-5-20251001";

/**
 * 한국어 번역문이 기계 번역처럼 읽히지 않도록 하는 공용 문체 규칙.
 * Anthropic 번역 경로(워커·공식 문서·급한 번역)의 시스템 프롬프트에 그대로 붙는다.
 * DeepL·Google Cloud·gtx 처럼 프롬프트를 받지 않는 공급자에는 사후 교정(`fixKoreanTranslation`)이
 * 같은 규칙의 흔한 형태를 잡는다.
 */
export const KOREAN_TRANSLATION_RULES = [
  "한국어 어문(맞춤법·조사·어순)에 맞는 자연스러운 한국어로 의역한다. 영어 어순을 따라 단어를 하나씩 옮기지 않는다.",
  "주어·목적어·서술어 순서를 지키고, 조사(이/가, 을/를, 은/는, 에/에서, 으로/로)를 빠뜨리지 않는다. '이(가)' 같은 플레이스홀더를 쓰지 않는다.",
  "영어 대명사를 그대로 옮기지 않는다. '그것은·그것이·그들은·당신은·그들의'처럼 한국어 문장에서 군더더기인 주어·소유격은 생략하고, 필요한 곳에만 쓴다.",
  "번역투 피동을 쓰지 않는다. '~에 의해 ~되었다', '~되어졌다', '~되어집니다', '~되어진' 대신 주어와 동작을 살린 능동·자연스러운 피동('~로 ~되었다', '~이 ~됐다')으로 쓴다.",
  "직역투를 쓰지 않는다. 'This is a way to ~'는 '이것은 ~한 방법입니다'처럼 옮기지 말고 동작을 주어로 써서 '~하면 된다'로 푼다. '~에 관한'은 '~에 대한', '~에 있어서'는 '~에서', '~할 것을 촉구한다'는 '~하도록 촉구한다', '~를 통해'는 '~로', '~할 필요가 있습니다'는 '~해야 합니다'로 바꾼다.",
  "명사를 영어식으로 쌓아 올리지 않는다. '~하는 것이 중요합니다', '~이라는 사실', '~을 가능하게 합니다'처럼 주어·서술어 없는 번역투 대신 무엇이 왜 중요한지 문장으로 풀어 쓴다.",
  "기계 번역 상투어를 쓰지 않는다: '주목됩니다', '시사하는 바가 큽니다', '종합적으로 볼 때', '다양한 시각이 존재합니다', '~로 보입니다', '확인해 볼 필요가 있습니다'.",
  "문장은 짧고 간결하게 끊는다. 엠대시(—)·엔대시(–)로 문장을 잇지 않는다.",
  "기관명·지명·인물명은 그 언어에서 널리 쓰는 표기를 쓰고, 원문에 있는 고유명사·약어(UKMTO, NATO, IAEA, Polymarket, Kalshi 등)와 숫자·날짜·단위·티커는 바꾸지 않는다. 원문에 없는 내용을 더하거나 빼지 않는다.",
  "제목처럼 짧은 글은 명사형·간결한 서술형으로, 문단은 '-다' 또는 '-습니다' 중 하나로 통일한다. 번역문만 출력하고 따옴표·설명·머리말·주석을 붙이지 않는다.",
] as const;

/** 한국어 번역용 시스템 프롬프트 — 테스트·다른 번역 경로가 같은 규칙을 쓰도록 내보낸다 */
export const ANTHROPIC_SYSTEM =
  "너는 지정학·외교·안보 소식과 각국 정부·국제기구 공식 문서를 한국어와 영어로 번역하는 데스크 번역가다. " +
  "원문의 사실·수치·인용을 그대로 두고, 읽는 사람이 번역문이라고 느끼지 못할 만큼 자연스러운 한국어 어문으로 옮긴다. " +
  "한국 외교부·국방부 보도자료와 통신사 기자가 쓴 듯한 담백한 문체를 쓴다. " +
  KOREAN_TRANSLATION_RULES.join(" ");

/** 모델이 붙이는 따옴표·머리말을 걷어 낸다 — 제목 칸에 그대로 들어가기 때문 */
export function cleanTranslatedText(raw: string): string {
  let out = raw.trim();
  out = out.replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/, "").trim();
  out = out.replace(/^(번역|translation|translated text)\s*[:：]\s*/i, "").trim();
  if (out.length > 1 && /^["'“”‘’].*["'“”‘’]$/.test(out)) out = out.slice(1, -1).trim();
  return out;
}

async function viaAnthropic(
  text: string,
  target: LabelLanguage,
  env: Env,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;
  const model = env.ANTHROPIC_LIGHT_MODEL?.trim() || DEFAULT_TRANSLATE_MODEL;
  const want = target === "ko" ? "한국어" : "영어";
  const res = await fetchImpl(ANTHROPIC_MESSAGES_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 600,
      temperature: 0,
      system: ANTHROPIC_SYSTEM,
      messages: [
        {
          role: "user",
          content:
            target === "ko"
              ? `다음 글을 자연스러운 한국어 어문으로 번역해라. 영어 어순·번역투·불필요한 대명사를 쓰지 말고, 뜻과 정보는 원문 그대로 유지해라. 번역문만 출력해라.\n원문:\n${text}`
              : `다음 글을 자연스러운 ${want}로 번역해라. 뜻과 정보는 원문 그대로 유지하고 번역문만 출력해라.\n원문:\n${text}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { content?: Array<{ type?: string; text?: unknown }> };
  const raw = (data.content ?? [])
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => String(block.text))
    .join("\n");
  const out = cleanTranslatedText(raw);
  return out || null;
}

async function viaGtx(
  text: string,
  target: LabelLanguage,
  userAgent: string,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  const tl = target === "ko" ? "ko" : "en";
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${tl}&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetchImpl(url, {
    signal: AbortSignal.timeout(8000),
    headers: { "User-Agent": userAgent },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as unknown;
  if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
  const out = (data[0] as Array<[string] | string>)
    .map((part) => (Array.isArray(part) ? part[0] : String(part)))
    .join("")
    .trim();
  return out || null;
}

/** 번역이 쓸 만한가. 원문과 같거나, 한국어 목표인데 한글이 전혀 없으면 실패로 본다. */
export function isUsableTranslation(
  source: string,
  out: string,
  target: LabelLanguage,
): boolean {
  const o = out.trim();
  if (!o) return false;
  if (target === "ko") {
    if (o === source.trim()) return false;
    if (!/[가-힯]/.test(o)) return false;
  } else if (o === source.trim()) {
    return false;
  }
  return true;
}

export async function translateWithProviders(
  text: string,
  target: LabelLanguage,
  opts: { env?: Env; fetchImpl?: typeof fetch; userAgent: string; paid?: boolean },
): Promise<TranslateResult | null> {
  const env = opts.env ?? process.env;
  const fetchImpl = opts.fetchImpl ?? fetch;
  // 원문은 그대로 두고 번역기에 넘기는 글만 뜻이 갈리는 동사를 풀어 둔다(struck mines·Iran courts)
  const source = text;
  text = target === "ko" ? prepareEnglishForKoreanMt(text) : text;
  for (const provider of configuredProviders(env, { paid: opts.paid })) {
    try {
      let out: string | null = null;
      if (provider === "deepl") {
        out = await viaDeepl(text, target, env.DEEPL_API_KEY!.trim(), fetchImpl);
      } else if (provider === "google-cloud") {
        out = await viaGoogleCloud(text, target, env.GOOGLE_TRANSLATE_API_KEY!.trim(), fetchImpl);
      } else if (provider === "anthropic") {
        out = await viaAnthropic(text, target, env, fetchImpl);
      } else {
        out = await viaGtx(text, target, opts.userAgent, fetchImpl);
      }
      if (out && isUsableTranslation(source, out, target)) return { text: out, provider };
    } catch {
      /* 다음 공급자로 */
    }
  }
  return null;
}
