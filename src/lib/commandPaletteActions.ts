/**
 * ⌘K / Ctrl+K / `/` 자연어 커맨드 팔레트 — 실행 가능한 액션 목록과 결정론적 검색.
 *
 * 문법을 외울 필요가 없게 한다. "가볍게", "영어", "지형", "ukmto", "쿠슈너", "록히드"처럼
 * 한글·영어 아무 말이나 치면 아래 별칭(labelKo·labelEn·hintTag·keywords)에 맞는 액션을 찾는다.
 *
 * 이 파일은 순수하다(네트워크·DOM 없음). 실제 핸들러는 HoverNav로 넘어온 `paletteActionHandlers`
 * 에 있고, 핸들러가 없는 액션은 화면에 나오지 않는다(가짜 액션 0건).
 * 매칭 규칙은 결정론적이다 — 같은 입력이면 항상 같은 순서가 나온다.
 */

export type CommandPaletteActionId =
  | "ukmto-a4"
  | "toggle-basemap"
  | "toggle-lite"
  | "toggle-language"
  | "open-leadership"
  | "open-prediction-market"
  | "open-corporate-news"
  | "open-signal-desk";

export type CommandPaletteActionDef = {
  id: CommandPaletteActionId;
  labelKo: string;
  labelEn: string;
  /** 우측에 아주 작은 흐릿한 키워드 힌트 태그 — 고관여 유저가 자연스럽게 익히는 말 */
  hintTag: string;
  /** 한·영 동의어·별칭 — 부분 일치·접두 일치로 찾는다 */
  keywords: string[];
  /** 빈 검색창을 열었을 때 바로 보여 줄 추천 액션인가 */
  recommended: boolean;
};

/** 등록 순서가 동점(같은 점수)일 때의 우선 순서다 */
export const COMMAND_PALETTE_ACTIONS: readonly CommandPaletteActionDef[] = [
  {
    id: "ukmto-a4",
    labelKo: "최신 UKMTO 피격 A4 보기",
    labelEn: "Open latest UKMTO attack A4",
    hintTag: "UKMTO",
    keywords: [
      "ukmto",
      "피격",
      "피습",
      "공격",
      "선박",
      "상선",
      "나포",
      "해상",
      "공문",
      "a4",
      "호르무즈",
      "홍해",
      "red sea",
      "hormuz",
      "attack",
      "strike",
      "vessel",
      "ship",
      "maritime",
    ],
    recommended: true,
  },
  {
    id: "toggle-basemap",
    labelKo: "지형 / 인텔 지도 전환",
    labelEn: "Switch terrain / intel map",
    hintTag: "TERRAIN",
    keywords: [
      "지형",
      "위성",
      "위성지도",
      "인텔",
      "지도",
      "바탕",
      "배경",
      "basemap",
      "terrain",
      "intel",
      "map",
      "satellite",
    ],
    recommended: true,
  },
  {
    id: "toggle-lite",
    labelKo: "라이트 모드(저사양) 켜기/끄기",
    labelEn: "Toggle Lite mode (low-spec)",
    hintTag: "LITE",
    keywords: [
      "라이트",
      "라이트 모드",
      "가볍게",
      "저사양",
      "경량",
      "성능",
      "렉",
      "속도",
      "lite",
      "lag",
      "light",
      "low",
      "low-spec",
      "performance",
    ],
    recommended: true,
  },
  {
    id: "toggle-language",
    labelKo: "한국어 / English 전환",
    labelEn: "Switch Korean / English",
    hintTag: "EN",
    keywords: [
      "한국어",
      "영어",
      "언어",
      "번역",
      "english",
      "korean",
      "language",
      "lang",
      "en",
      "ko",
    ],
    recommended: true,
  },
  {
    id: "open-prediction-market",
    labelKo: "예측시장 큰 창 열기",
    labelEn: "Open prediction markets window",
    hintTag: "MARKETS",
    keywords: [
      "예측시장",
      "예측 시장",
      "폴리마켓",
      "칼시",
      "시장",
      "호가",
      "확률",
      "polymarket",
      "kalshi",
      "prediction",
      "market",
      "markets",
      "odds",
    ],
    recommended: true,
  },
  {
    id: "open-corporate-news",
    labelKo: "핵심 23개사 [기업] 뉴스 열기",
    labelEn: "Open core 23 companies [Corp] news",
    hintTag: "CORP",
    keywords: [
      "기업",
      "기업 뉴스",
      "23개사",
      "핵심기업",
      "방산",
      "반도체",
      "에너지",
      "해운",
      "록히드",
      "lockheed",
      "company",
      "corporate",
      "corp",
      "companies",
      "defense",
      "stocks",
    ],
    recommended: true,
  },
  {
    id: "open-leadership",
    labelKo: "주요국 조직도 · 비공식 특사 보기",
    labelEn: "Open leadership charts · informal envoys",
    hintTag: "LEADERSHIP",
    keywords: [
      "조직도",
      "인물",
      "인물동향",
      "지도부",
      "특사",
      "비공식",
      "쿠슈너",
      "kushner",
      "envoy",
      "envoys",
      "leadership",
      "people",
      "directory",
    ],
    recommended: false,
  },
  {
    id: "open-signal-desk",
    labelKo: "시그널 데스크 열기",
    labelEn: "Open Signal Desk",
    hintTag: "DESK",
    keywords: [
      "시그널 데스크",
      "시그널",
      "속보",
      "수신함",
      "데스크",
      "signal desk",
      "signal",
      "desk",
      "flash",
      "inbox",
      "feed",
    ],
    recommended: false,
  },
];

/** 빈 검색창에서 추천 액션 최대 개수 (5~6개) */
export const COMMAND_PALETTE_RECOMMENDED_LIMIT = 6;

function norm(value: string): string {
  return value.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
}

const WORD_SPLIT = /[\s/·|,()[\]{}_-]+/;

/**
 * 별칭 하나와 검색어의 일치 등급 — 낮을수록 정확하다.
 *  0: 전체가 똑같음 · 1: 앞에서 시작함 · 2: 한 단어의 앞에서 시작함 · 3: 중간에 포함(두 글자 이상)
 */
function aliasScore(alias: string, query: string): number | null {
  const text = norm(alias);
  if (!text) return null;
  if (text === query) return 0;
  if (text.startsWith(query)) return 1;
  const words = text.split(WORD_SPLIT).filter(Boolean);
  if (words.some((word) => word.startsWith(query))) return 2;
  if (query.length >= 2 && text.includes(query)) return 3;
  return null;
}

function actionAliases(def: CommandPaletteActionDef): string[] {
  return [def.labelKo, def.labelEn, def.hintTag, ...def.keywords];
}

/**
 * 액션 하나의 점수. 직접 일치(전체·접두·단어 접두·부분)가 먼저이고,
 * 띄어쓴 여러 낱말은 모든 낱말이 각각 걸릴 때만 받는다(예: "라이트 모드").
 */
function scoreAction(def: CommandPaletteActionDef, query: string): number | null {
  const aliases = actionAliases(def);
  const direct = aliases
    .map((alias) => aliasScore(alias, query))
    .filter((score): score is number => score !== null);
  if (direct.length > 0) return Math.min(...direct);

  const tokens = query.split(" ").filter(Boolean);
  if (tokens.length < 2) return null;
  let sum = 0;
  for (const token of tokens) {
    const scores = aliases
      .map((alias) => aliasScore(alias, token))
      .filter((score): score is number => score !== null);
    if (scores.length === 0) return null;
    sum += Math.min(...scores);
  }
  // 직접 일치(0~3)보다는 뒤로, 그러나 결정론적으로
  return sum / tokens.length + 4;
}

export type SearchCommandPaletteOptions = {
  /** 실제 핸들러가 있어 실행할 수 있는 액션 id만 넘긴다. 없으면 등록된 액션 전체로 본다 */
  availableIds?: readonly CommandPaletteActionId[];
  limit?: number;
};

/**
 * 검색어에 맞는 액션을 정렬해 돌려준다.
 * - 빈 검색어: 추천 액션(5~6개)
 * - 검색어 있음: 별칭 일치 점수 낮은 순, 동점이면 등록 순
 * - availableIds가 주어지면 그 안에 없는 액션은 절대 나오지 않는다(없는 액션 미노출)
 */
export function searchCommandPaletteActions(
  query: string,
  options: SearchCommandPaletteOptions = {},
): CommandPaletteActionDef[] {
  const available = options.availableIds;
  const isAvailable = (def: CommandPaletteActionDef) =>
    available === undefined || available.includes(def.id);
  const limit = Math.max(1, options.limit ?? COMMAND_PALETTE_RECOMMENDED_LIMIT);
  const q = norm(query);

  if (!q) {
    return COMMAND_PALETTE_ACTIONS.filter((def) => def.recommended && isAvailable(def)).slice(0, limit);
  }

  const ranked: { def: CommandPaletteActionDef; score: number; order: number }[] = [];
  COMMAND_PALETTE_ACTIONS.forEach((def, order) => {
    if (!isAvailable(def)) return;
    const score = scoreAction(def, q);
    if (score === null) return;
    ranked.push({ def, score, order });
  });
  ranked.sort((a, b) => a.score - b.score || a.order - b.order);
  return ranked.slice(0, limit).map((row) => row.def);
}

/** 액션의 화면 표시 라벨 */
export function commandPaletteActionLabel(def: CommandPaletteActionDef, en: boolean): string {
  return en ? def.labelEn : def.labelKo;
}
