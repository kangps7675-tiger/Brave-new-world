/**
 * LLM 크롤러·스크래퍼 User-Agent 차단.
 *
 * robots.txt 는 규칙을 지키는 봇만 막는다. UA 를 그대로 보내며 페이지나 API 를
 * 긁어 가는 GPTBot·ClaudeBot 같은 학습·수집 크롤러와 파이썬 스크립트는 요청이
 * 들어오는 순간 403 으로 끊는다.
 *
 * 허용 목록을 먼저 본다. 검색 색인(Googlebot), 스레드·X·페북 카드 미리보기
 * (Twitterbot·facebookexternalhit·Threads), AI 검색·인용봇(OAI-SearchBot·
 * ChatGPT-User·PerplexityBot·Perplexity-User·Claude-SearchBot·Claude-User),
 * 내부 크론·워커(vercel-cron, Cloudflare-Workers)는 차단하지 않는다. /robots.txt 도
 * 막지 않는다 — 봇이 Disallow: / 를 읽을 수 있어야 한다.
 */

/** AI 학습·수집 크롤러와 스크래퍼. UA 어디에 있어도 잡히도록 경계를 둔다. */
const BLOCKED_BOT_UA_PATTERNS: readonly RegExp[] = [
  // LLM 서비스의 학습·수집 크롤러 (검색·인용봇은 아래 허용 목록)
  /\bgptbot\b/i,
  /\bclaudebot\b/i,
  /\bclaude-web\b/i,
  /\banthropic-ai\b/i,
  /\bcohere-ai\b/i,
  // 공통 AI 수집 봇
  /\bccbot\b/i,
  /\bbytespider\b/i,
  /\bdiffbot\b/i,
  /\bamazonbot\b/i,
  /\bmeta-externalagent\b/i,
  /\bimagesiftbot\b/i,
  /\bomgilibot\b/i,
  /\bomgili\b/i,
  // 스크래퍼 라이브러리 기본 UA
  /\bpython-requests\b/i,
  /\bpython-urllib\b/i,
  /\bscrapy\b/i,
  /\baiohttp\b/i,
  /\bhttpx\b/i,
  /\bgo-http-client\b/i,
  /\bhttpie\b/i,
  /\blibwww-perl\b/i,
  /\baxios\/\d/i,
  /\bnode-fetch\b/i,
];

/** 차단하지 않을 검색·소셜 미리보기·내부 서비스 UA. 차단 목록보다 우선한다. */
const ALLOWED_BOT_UA_PATTERNS: readonly RegExp[] = [
  // 검색 색인
  /\bgooglebot\b/i,
  /\bgoogle-inspectiontool\b/i,
  /\bapplebot\b/i,
  // AI 검색·인용봇 — 답변에 출처를 달기 위해 페이지를 읽는다 (학습 크롤러는 계속 차단)
  /\boai-searchbot\b/i,
  /\bopenai-searchbot\b/i,
  /\bchatgpt-user\b/i,
  /\bperplexitybot\b/i,
  /\bperplexity-user\b/i,
  /\bclaude-searchbot\b/i,
  /\bclaude-user\b/i,
  // 소셜 카드·링크 미리보기
  /\btwitterbot\b/i,
  /\bfacebookexternalhit\b/i,
  /\bthreads\b/i,
  /\blinkedinbot\b/i,
  /\bslackbot\b/i,
  /\bdiscordbot\b/i,
  /\btelegrambot\b/i,
  /\bwhatsapp\b/i,
  // 내부 크론·워커·헬스체크·자사 클라이언트
  /\bvercel-cron\b/i,
  /\bcloudflare-workers\b/i,
  /\bcloudflare-healthcheck/i,
  /\bcrosscheckglobe\b/i,
  /\bverdictglobe\b/i,
  /\bstraitdesk\b/i,
  /\bconflictview(bot|app)?\b/i,
  /\bconflict-view\b/i,
  /\bkube-probe\b/i,
  /\belb-healthchecker\b/i,
  /\bgooglehc\b/i,
  /\buptimerobot\b/i,
  /\bbetter\s?uptime\b/i,
  /\bpingdom\b/i,
];

/**
 * 진단·점검 때 차단을 잠시 끄는 스위치. `BOT_GUARD=off` 일 때만 꺼진다.
 * 값이 없거나 다른 값이면 평소처럼 막는다. robots.txt 의 AI 크롤러 Disallow 도
 * 같이 풀린다(`src/app/robots.ts`). 끝나면 환경 변수를 지우고 다시 배포한다.
 */
export function isBotGuardOff(): boolean {
  return (process.env.BOT_GUARD ?? "").trim().toLowerCase() === "off";
}

/** 봇이 robots.txt 를 읽어야 하므로 이 경로만 UA 차단에서 뺀다 */
export function isBotBlockExemptPath(pathname: string): boolean {
  return pathname === "/robots.txt";
}

export function isAllowedBotUserAgent(userAgent: string | null | undefined): boolean {
  const ua = (userAgent || "").trim();
  if (!ua) return false;
  return ALLOWED_BOT_UA_PATTERNS.some((pattern) => pattern.test(ua));
}

export function isBlockedBotUserAgent(userAgent: string | null | undefined): boolean {
  const ua = (userAgent || "").trim();
  if (!ua) return false;
  if (isAllowedBotUserAgent(ua)) return false;
  return BLOCKED_BOT_UA_PATTERNS.some((pattern) => pattern.test(ua));
}

/** 차단 응답 — 403 + no-store */
export function botBlockedResponse(): Response {
  return Response.json(
    {
      error: "bot_blocked",
      message: "Automated crawling by AI bots or scrapers is not permitted.",
    },
    {
      status: 403,
      headers: {
        "Cache-Control": "no-store",
        "X-Bot-Guard": "blocked",
      },
    },
  );
}

/** 차단 대상이면 403 Response, 아니면 null */
export function rejectBlockedBot(
  pathname: string,
  userAgent: string | null | undefined,
): Response | null {
  if (isBotGuardOff()) return null;
  if (isBotBlockExemptPath(pathname)) return null;
  if (!isBlockedBotUserAgent(userAgent)) return null;
  return botBlockedResponse();
}
