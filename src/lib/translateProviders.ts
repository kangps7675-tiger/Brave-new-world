import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 서버 번역 공급자. 공식 API 키가 있으면 그것을 먼저 쓰고, 없거나 실패하면 다음 순서로 넘어간다.
 *   1) DeepL        — DEEPL_API_KEY       (키가 `:fx`로 끝나면 무료 요금제 주소)
 *   2) Google Cloud — GOOGLE_TRANSLATE_API_KEY (Cloud Translation v2, 공식 API)
 *   3) Anthropic    — ANTHROPIC_API_KEY   (워커·서버에 이미 있는 키. 값이 드는 호출이라 공식 번역 키 뒤에 둔다)
 *   4) 비공식 gtx   — 위 셋이 없거나 실패했을 때의 마지막 수단. 약관상 불안하고 막히면 원문이 그대로 나온다.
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

export function configuredProviders(env: Env = process.env, opts: { paid?: boolean } = {}): TranslateProvider[] {
  const out: TranslateProvider[] = [];
  if (env.DEEPL_API_KEY?.trim()) out.push("deepl");
  if (env.GOOGLE_TRANSLATE_API_KEY?.trim()) out.push("google-cloud");
  // 값이 드는 호출. 결과를 저장해 두는 곳만 켠다(화면 요청마다 돌면 크레딧이 샌다)
  if (opts.paid && env.ANTHROPIC_API_KEY?.trim()) out.push("anthropic");
  out.push("gtx");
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

const ANTHROPIC_SYSTEM =
  "너는 각국 정부·국제기구 공식 문서의 제목과 요약을 번역한다. " +
  "원문에 없는 내용을 더하거나 빼지 않는다. 기관명·지명은 그 언어에서 널리 쓰는 표기를 쓴다. " +
  "한국어로 옮길 때는 한국 외교부·국방부 보도자료와 통신 기자가 쓴 듯한 간결한 문체로 옮긴다. " +
  "'~에 관한', '~할 것을 촉구한다', '~되어졌다' 같은 직역투와 군더더기 피동, 영어 어순을 피한다. " +
  "문장을 엠대시로 끊지 않고, 번역문만 출력한다. 따옴표·설명·머리말을 붙이지 않는다.";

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
          content: `다음 문장을 ${want}로 번역해라. 원문:\n${text}`,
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
      if (out && isUsableTranslation(text, out, target)) return { text: out, provider };
    } catch {
      /* 다음 공급자로 */
    }
  }
  return null;
}
