/**
 * Anthropic Prompt Caching 판단.
 *
 * 시스템 지침처럼 매 요청에 똑같이 실리는 앞부분에 `cache_control`을 달면,
 * 5분 안에 같은 앞부분으로 다시 부를 때 입력 토큰을 0.1배 가격으로 읽는다.
 * 다만 모델마다 캐시할 수 있는 최소 길이가 있어, 그보다 짧으면 표시해도
 * 캐시되지 않고 그냥 지나간다(오류는 나지 않는다).
 *
 * 그래서 짧은 시스템 지침에는 표시를 달지 않는다. 표시를 달아 봐야
 * 캐시 쓰기(1.25배)도 읽기(0.1배)도 일어나지 않기 때문이다.
 */

/**
 * 모델별 최소 캐시 길이(토큰). Anthropic 문서 기준(2026-12).
 * - Sonnet 4.6 · Sonnet 5 · Opus 4.8 : 1,024
 * - Opus 4.7 : 2,048
 * - Opus 4.6 · Opus 4.5 · Haiku 4.5 : 4,096
 * - 5세대(Sonnet 5.5 · Haiku 5.5 · Opus 5.5 등) : 512
 */
export function promptCacheMinTokens(model: string): number {
  const id = model.trim().toLowerCase();
  // 5세대 — 별칭·스냅샷·Bedrock 접두(global./anthropic.) 이름 모두 512
  if (/\b(haiku|sonnet|opus)-(5|5-\d|6)/.test(id)) return 512;
  if (id.includes("opus-4-7") || id.includes("mythos-preview")) return 2_048;
  if (
    id.includes("opus-4-6") ||
    id.includes("opus-4-5") ||
    id.includes("haiku-4-5") ||
    id.includes("haiku-4.5")
  ) {
    return 4_096;
  }
  // sonnet-4-6, sonnet-5, opus-4-8, sonnet-4, opus-4, opus-4-1, 모르는 이름
  return 1_024;
}

/**
 * 토큰 수 어림. 정확한 토크나이저가 아니라 "캐시 최소 길이를 넘는가"만 가리는 용도다.
 * 한글·한자·가나는 글자당 1.4개, 라틴 문자는 4글자당 1개로 잡는다.
 * 어림이 실제보다 조금 낮게 나오도록 잡아, 경계선에서는 캐시를 달지 않는 쪽으로 둔다.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  let wide = 0;
  let narrow = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (
      (code >= 0xac00 && code <= 0xd7a3) || // 한글 음절
      (code >= 0x3131 && code <= 0x318e) || // 한글 자모
      (code >= 0x3040 && code <= 0x30ff) || // 가나
      (code >= 0x4e00 && code <= 0x9fff) // 한자
    ) {
      wide += 1;
    } else {
      narrow += 1;
    }
  }
  return Math.ceil(wide / 1.4 + narrow / 4);
}

/** 이 시스템 지침을 캐시할 만한가 — 모델 최소 길이를 넘고, 달라고 했을 때만 */
export function shouldCacheSystemPrompt(options: {
  system: string;
  model: string;
  /** 호출부가 캐시를 켰는가 */
  requested: boolean;
  /** 어림 대신 실제 입력 토큰을 아는 경우 */
  knownTokens?: number;
}): boolean {
  if (!options.requested) return false;
  if (!options.system.trim()) return false;
  const tokens = options.knownTokens ?? estimateTokens(options.system);
  return tokens >= promptCacheMinTokens(options.model);
}
