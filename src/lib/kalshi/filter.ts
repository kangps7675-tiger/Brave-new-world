import { hasVariant } from "@/lib/polymarket/keywords";

/**
 * Kalshi 목록에 올릴 사건인지 가린다.
 *
 * Kalshi에는 열린 사건이 8천 개 넘게 있고 그 절반이 미국 주의회 선거구 마켓이다.
 * 전부 받아 오면 요청 수와 응답 크기가 감당이 안 되고, 화면에도 스포츠·연예가 섞인다.
 * 그래서 갈래와 사건 코드로 먼저 걷어내고, 남은 것 중에서도 지정학·거시와 닿는
 * 말이 실제로 있는 사건만 올린다. 말이 하나도 없으면 올리지 않는다(넉넉히 잡으면
 * 「Will NYC ban boiling live lobsters?」 같은 것이 섞인다).
 */

/** 이 갈래는 받지 않는다 — 스포츠·연예·일기예보·수학 문제는 이 제품의 사안이 아니다 */
export const KALSHI_BLOCKED_CATEGORIES: ReadonlySet<string> = new Set([
  "sports",
  "entertainment",
  "climate and weather",
  "health",
  "crypto",
  "science and technology",
  "ai",
  "social",
]);

/**
 * 사건 코드로 걷어내는 것 — 미국 주·카운티 선거, 대선 경선, 시장·주지사 선거.
 * 이런 사건이 6천 건이 넘어서, 갈래(Elections)만으로는 걸러지지 않는다.
 */
export const KALSHI_NOISE_PREFIXES: readonly string[] = [
  "KXSTATELEG",
  "KXLOCALELECTION",
  "KXDPRESPRIMARY-",
  "KXRPRESPRIMARY-",
  "KXPRESSTATE",
  "KXHOUSEDEMLEADER",
  "KXDECLAREPRES",
  "KXVPRESPERSON",
  "KXMAYOR",
  "KXGOVRACE",
  "KXSENATERACE",
  "KXCONTROL",
];

/** 지정학 — 나라·수장·해협·국제기구, 그리고 그 나라를 움직이는 자리 */
const GEO_CUES: readonly string[] = [
  "iran",
  "israel",
  "gaza",
  "hamas",
  "hezbollah",
  "lebanon",
  "syria",
  "yemen",
  "houthi",
  "hormuz",
  "persian gulf",
  "red sea",
  "bab el",
  "saudi",
  "qatar",
  "uae",
  "united arab emirates",
  "turkey",
  "turkiye",
  "egypt",
  "iraq",
  "ukraine",
  "russia",
  "putin",
  "zelensky",
  "kremlin",
  "belarus",
  "taiwan",
  "china",
  "xi jinping",
  "north korea",
  "kim jong",
  "south korea",
  "japan",
  "india",
  "pakistan",
  "afghanistan",
  "venezuela",
  "maduro",
  "cuba",
  "brazil",
  "mexico",
  "canada",
  "nato",
  "european union",
  "european commission",
  "greenland",
  "arctic",
  "panama canal",
  "suez",
  "opec",
  "brics",
  "g20",
  "g7",
  "united nations",
  "un secretary",
  "armenia",
  "azerbaijan",
  "serbia",
  "moldova",
  "secretary of state",
  "secretary of defense",
  "national security advisor",
  "commerce secretary",
  "secretary of commerce",
  "treasury secretary",
  "secretary of the treasury",
  "homeland security",
  "attorney general",
  "trade deal",
  "export control",
];

/** 거시 — 금리·물가·고용·관세·원자재. 지구본 옆에 두는 숫자는 이 정도가 한계다 */
const MACRO_CUES: readonly string[] = [
  "fed funds",
  "federal reserve",
  "rate cut",
  "rate hike",
  "interest rate",
  "cpi",
  "inflation",
  "recession",
  "gdp",
  "unemployment",
  "tariff",
  "crude",
  "oil",
  "brent",
  "wti",
  "natural gas",
  "gold price",
  "copper",
  "treasury yield",
  "10-year",
  "central bank",
  "ecb",
  "bank of japan",
  "trade deficit",
  "sanction",
  "semiconductor",
  "rare earth",
  "debt ceiling",
  "government shutdown",
];

export type KalshiCue = "geo" | "macro";

function hit(text: string, cues: readonly string[]): boolean {
  return cues.some((cue) => hasVariant(text, cue));
}

/**
 * 사건 하나가 우리 목록에 맞는지. `text`는 사건 제목과 부제를 합친 소문자 문자열.
 * 맞으면 걸린 갈래를, 아니면 빈 배열을 준다.
 */
export function kalshiCues(text: string, options: { category?: string | null; eventTicker?: string | null } = {}): KalshiCue[] {
  const category = (options.category ?? "").trim().toLowerCase();
  if (category && KALSHI_BLOCKED_CATEGORIES.has(category)) return [];
  const ticker = (options.eventTicker ?? "").trim();
  if (ticker && KALSHI_NOISE_PREFIXES.some((prefix) => ticker.startsWith(prefix))) return [];

  const lower = text.toLowerCase();
  const cues: KalshiCue[] = [];
  if (hit(lower, GEO_CUES)) cues.push("geo");
  if (hit(lower, MACRO_CUES)) cues.push("macro");
  return cues;
}

/** 목록에 올릴 만한 사건인지 (테스트·화면에서 같이 쓴다) */
export function isRelevantKalshiEvent(
  text: string,
  options: { category?: string | null; eventTicker?: string | null } = {},
): boolean {
  return kalshiCues(text, options).length > 0;
}
