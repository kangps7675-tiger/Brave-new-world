import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 서버 번역 공급자. 공식 API 키가 있으면 그것을 먼저 쓰고, 없거나 실패하면 다음 순서로 넘어간다.
 *   1) DeepL        — DEEPL_API_KEY       (키가 `:fx`로 끝나면 무료 요금제 주소)
 *   2) Google Cloud — GOOGLE_TRANSLATE_API_KEY (Cloud Translation v2, 공식 API)
 *   3) 비공식 gtx   — 위 둘이 없거나 실패했을 때. 약관상 불안하고 막히면 null(원문 유지)이 된다.
 *   4) Anthropic    — ANTHROPIC_API_KEY   (부르는 쪽이 allowAnthropic: true 로 허락했을 때만, 마지막 백업)
 *
 * 2026-12-08 확인: DeepL·Google 키가 없는 배포에서는 gtx만 남는데, 워커(Cloudflare)에서 gtx가 막혀
 * 공식 문서 제목 번역이 통째로 비어 있었다(`translate_tries`만 오르고 `title_ko`가 빈 상태).
 * 그 자리를 이미 등록된 Anthropic 키로 메웠다.
 *
 * 2026-12-13: 그 대가가 컸다. 번역 길목(뉴스 스트림·텔레그램·속보·UI·조직도·공식문서 열람)이 모두 같은
 * 함수를 부르는 바람에 DeepL·Google 키가 없는 환경에서 문장 하나하나가 단건 Sonnet 호출로 나갔고,
 * 한 시간여 만에 $22가 사라졌다. 그래서 정책을 다음처럼 바꿨다.
 *   - 기본값(allowAnthropic 없음/false)에는 Anthropic을 절대 넣지 않는다. 번역은 gtx가 막히면 원문을 유지한다.
 *   - Anthropic을 허락한 곳도 gtx가 먼저다. gtx까지 실패했을 때만 마지막 백업으로 부른다.
 *   - 그 백업도 경량 모델(Haiku, ANTHROPIC_LIGHT_MODEL)로만 부른다. 번역문 한 줄에 Sonnet 값을 치르지 않는다.
 * 지금 Anthropic 백업을 허락한 곳은 워커의 공식문서 수집(`workers/cron-ingest/src/officialDocsIngest.ts`) 하나뿐이다 —
 * Cloudflare에서 gtx가 막히는 자리이면서 하루 처리량이 20건으로 묶여 있다.
 *
 * 각 함수는 실패하면 null을 돌려준다(원문을 돌려주지 않는다). 그래야 다음 공급자로 넘어갈 수 있다.
 */

export type TranslateProvider = "deepl" | "google-cloud" | "anthropic" | "gtx";

export type TranslateResult = { text: string; provider: TranslateProvider };

/** Anthropic을 마지막 백업으로 써도 되는지 — 기본은 쓰지 않는다(비용) */
export type TranslateProviderOptions = { allowAnthropic?: boolean };

type Env = Record<string, string | undefined>;

export function configuredProviders(
  env: Env = process.env,
  opts: TranslateProviderOptions = {},
): TranslateProvider[] {
  const out: TranslateProvider[] = [];
  if (env.DEEPL_API_KEY?.trim()) out.push("deepl");
  if (env.GOOGLE_TRANSLATE_API_KEY?.trim()) out.push("google-cloud");
  out.push("gtx");
  // 값이 드는 호출이라 맨 뒤, 그리고 허락한 곳에서만
  if (opts.allowAnthropic === true && env.ANTHROPIC_API_KEY?.trim()) out.push("anthropic");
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
/**
 * Anthropic 백업 번역의 기본 모델 — 경량(Haiku).
 * 문장 한 줄 옮기는 일이라 Sonnet 등급이 필요 없다. ANTHROPIC_LIGHT_MODEL 로 덮어쓴다.
 */
export const DEFAULT_TRANSLATE_MODEL = "claude-haiku-4-5-20251001";

const ANTHROPIC_SYSTEM =
  "너는 각국 정부·국제기구 공식 문서의 제목과 요약을 번역한다. " +
  "원문에 없는 내용을 더하거나 빼지 않는다. 기관명·지명은 그 언어에서 널리 쓰는 표기를 쓴다. " +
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
  // ANTHROPIC_MODEL(긴 서사 등급)은 일부러 보지 않는다 — 번역이 다시 Sonnet으로 올라가지 않게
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
  opts: {
    env?: Env;
    fetchImpl?: typeof fetch;
    userAgent: string;
    /** 값이 드는 Anthropic 백업을 마지막 수단으로 허락한다 — 기본은 쓰지 않는다 */
    allowAnthropic?: boolean;
  },
): Promise<TranslateResult | null> {
  const env = opts.env ?? process.env;
  const fetchImpl = opts.fetchImpl ?? fetch;
  for (const provider of configuredProviders(env, { allowAnthropic: opts.allowAnthropic })) {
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
