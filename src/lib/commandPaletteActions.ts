/**
 * ⌘K / Ctrl+K / `/` 자연어 커맨드 팔레트 — 실행 가능한 액션 목록과 결정론적 검색.
 *
 * 문법을 외울 필요가 없게 한다. "가볍게", "영어", "지형", "ukmto", "쿠슈너", "록히드"처럼
 * 한글·영어 아무 말이나 치면 아래 별칭(labelKo·labelEn·hintTag·keywords)에 맞는 액션을 찾는다.
 *
 * 이 파일은 순수하다(네트워크·DOM 없음). 실제 핸들러는 HoverNav로 넘어온 `paletteActionHandlers`
 * 에 있고, 핸들러가 없는 액션은 화면에 나오지 않는다(가짜 액션 0건).
 * 매칭 규칙은 결정론적이다 — 같은 입력이면 항상 같은 순서가 나온다.
 *
 * 한글은 세 갈래로 찾는다.
 *  - 기존 정확·접두·단어 접두·부분 일치(별칭)
 *  - 조사·어미·보조 토큰을 뗀 변형("지형으로"→"지형", "라이트 켜기"→"라이트", "피격 뉴스"→"피격")
 *  - 초성 검색("ㅈㅎ"→지형, "ㄱㅂㄱ"→가볍게) — `toHangulChoseong`은 외부 라이브러리 없이 결정론적이다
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
 * 현대 한글 음절 11,172자(U+AC00~U+D7A3)의 19개 초성(호환 자모) — 유니코드 음절 번호 순서.
 * `Math.floor((code - 0xAC00) / 588)`가 이 문자열의 인덱스가 된다.
 */
export const HANGUL_CHOSEONG = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";

/** 첫소리 선택 폭 = 중성 21 × 종성 28 */
const HANGUL_CHOSEONG_STRIDE = 21 * 28;

/**
 * 한글 문자열에서 초성만 뽑는다 — 결정론적, 외부 라이브러리 없음.
 *  - 현대 한글 음절(U+AC00~U+D7A3): `Math.floor((code - 0xAC00) / 588)` 번째 초성
 *  - 첫가끝 초성 자모(U+1100~U+1112): 같은 순서의 호환 자모로 바꾼다
 *  - 이미 호환 자모(ㄱ…ㅎ)·영문·숫자·기호 등 한글 음절이 아닌 글자는 그대로 통과
 *  - NFD(첫가끝으로 풀린 입력)는 NFC로 합친 뒤 처리한다
 */
export function toHangulChoseong(text: string): string {
  let out = "";
  for (const ch of text.normalize("NFC")) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 0xac00 && code <= 0xd7a3) {
      out += HANGUL_CHOSEONG[Math.floor((code - 0xac00) / HANGUL_CHOSEONG_STRIDE)];
    } else if (code >= 0x1100 && code <= 0x1112) {
      out += HANGUL_CHOSEONG[code - 0x1100];
    } else {
      out += ch;
    }
  }
  return out;
}

function isChoseongText(text: string): boolean {
  if (!text) return false;
  for (const ch of text) {
    if (!HANGUL_CHOSEONG.includes(ch)) return false;
  }
  return true;
}

/**
 * 사용자가 「ㅈㅎ」「ㄱㅂㄱ」처럼 초성 자모만 쳤는가.
 * 한글 음절(지형)은 초성으로 바꾸면 「ㅈㅎ」가 되지만, 그건 초성 검색이 아니라 일반 별칭 검색이다.
 * 그래서 원래 입력이 자모뿐일 때만 초성 검색으로 본다.
 */
export function isHangulChoseongQuery(query: string): boolean {
  const compact = query.normalize("NFC").replace(/\s+/g, "");
  if (compact.length < 1) return false;
  for (const ch of compact) {
    const code = ch.codePointAt(0) ?? 0;
    if (!HANGUL_CHOSEONG.includes(ch) && !(code >= 0x1100 && code <= 0x1112)) return false;
  }
  return true;
}

/** 낱말 끝에 붙는 조사 — 긴 것부터 뗀다 */
const KOREAN_PARTICLE_SUFFIXES = ["으로", "에서", "로", "을", "를", "이", "가", "은", "는", "에"] as const;

/**
 * 액션을 자연어로 부를 때 흔히 붙는 보조 말.
 *  - 낱말에 붙으면 뗀다: "라이트켜기" → "라이트", "지형전환" → "지형"
 *  - 따로 서 있으면 다른 낱말이 남을 때만 버린다: "쿠슈너 보기" → "쿠슈너", "피격 뉴스" → "피격"
 */
const KOREAN_ACTION_FILLERS = ["보여줘", "열어줘", "꺼줘", "켜줘", "해줘", "보기", "열기", "켜기", "끄기", "전환", "뉴스"] as const;

function stripAttachedSuffix(token: string, suffixes: readonly string[]): string | null {
  for (const suffix of suffixes) {
    if (token.length > suffix.length && token.endsWith(suffix)) {
      return token.slice(0, token.length - suffix.length);
    }
  }
  return null;
}

/** 낱말 하나에서 붙은 동작 말·조사를 차례로 뗀다 (예: "라이트를켜기" → "라이트") */
function stripKoreanToken(raw: string): string {
  let token = raw;
  for (let pass = 0; pass < 2; pass++) {
    const afterFiller = stripAttachedSuffix(token, KOREAN_ACTION_FILLERS);
    if (afterFiller) {
      token = afterFiller;
      continue;
    }
    const afterParticle = stripAttachedSuffix(token, KOREAN_PARTICLE_SUFFIXES);
    if (afterParticle) {
      token = afterParticle;
      continue;
    }
    break;
  }
  return token;
}

/**
 * 한글 조사·어미·보조 토큰을 뗀 변형 검색어.
 * 변하지 않았거나 보조 토큰만 남으면 원래 검색어를 그대로 돌려준다.
 */
export function stripKoreanQuery(query: string): string {
  const tokens = query.split(" ").filter(Boolean);
  const kept: string[] = [];
  for (const token of tokens) {
    const reduced = stripKoreanToken(token);
    if (!reduced) continue;
    if ((KOREAN_ACTION_FILLERS as readonly string[]).includes(reduced)) continue;
    kept.push(reduced);
  }
  if (kept.length === 0) return tokens.join(" ");
  return kept.join(" ");
}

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

/** 한글 조사·보조 토큰을 뗀 변형 일치는 원래 검색어의 직접 일치보다 한 칸 뒤에 세운다 */
const KOREAN_VARIANT_PENALTY = 0.25;
/** 초성 일치는 한글 음절 직접 일치보다 한 칸 뒤에 세운다 */
const CHOSEONG_MATCH_PENALTY = 0.5;

/**
 * 별칭 하나와 초성 검색어의 일치 등급 — aliasScore와 같은 눈금을 쓴다.
 *  0: 별칭 전체 초성 == 검색어 · 0.5: 낱말 하나 초성이 똑같음 · 1: 별칭 전체가 검색어로 시작
 *  2: 낱말 하나가 검색어로 시작 · 3: 낱말 안에 포함(두 자 이상)
 */
function choseongAliasScore(alias: string, compactQuery: string): number | null {
  const text = norm(alias);
  if (!text) return null;
  const whole = toHangulChoseong(text).replace(/\s+/g, "");
  if (isChoseongText(whole)) {
    if (whole === compactQuery) return 0;
    if (whole.startsWith(compactQuery)) return 1;
    if (compactQuery.length >= 2 && whole.includes(compactQuery)) return 3;
  }
  const words = text
    .split(WORD_SPLIT)
    .map((word) => toHangulChoseong(word))
    .filter((word) => isChoseongText(word));
  if (words.some((word) => word === compactQuery)) return 0.5;
  if (words.some((word) => word.startsWith(compactQuery))) return 2;
  if (compactQuery.length >= 2 && words.some((word) => word.includes(compactQuery))) return 3;
  return null;
}

/**
 * 기존 별칭 직접 일치(전체·접두·단어 접두·부분)와 띄어쓴 여러 낱말 일치.
 * 직접 일치(0~3)가 먼저이고, 여러 낱말은 모든 낱말이 각각 걸릴 때만 받는다(예: "라이트 모드").
 */
function directScoreAction(def: CommandPaletteActionDef, query: string): number | null {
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

/**
 * 액션 하나의 점수.
 *  1) 기존 별칭 직접 일치(정확·접두·단어 접두·부분, 여러 낱말)
 *  2) 한글 조사·어미·보조 토큰을 뗀 변형("지형으로"→"지형", "라이트 켜기"→"라이트", "피격 뉴스"→"피격")
 *  3) 한글 초성 검색("ㅈㅎ"→지형, "ㄱㅂㄱ"→가볍게)
 */
function scoreAction(def: CommandPaletteActionDef, query: string): number | null {
  const scores: number[] = [];

  const direct = directScoreAction(def, query);
  if (direct !== null) scores.push(direct);

  const stripped = stripKoreanQuery(query);
  if (stripped !== query) {
    const variant = directScoreAction(def, stripped);
    if (variant !== null) scores.push(variant + KOREAN_VARIANT_PENALTY);
  }

  if (isHangulChoseongQuery(query)) {
    const compact = toHangulChoseong(query).replace(/\s+/g, "");
    const choseong = actionAliases(def)
      .map((alias) => choseongAliasScore(alias, compact))
      .filter((score): score is number => score !== null);
    if (choseong.length > 0) scores.push(Math.min(...choseong) + CHOSEONG_MATCH_PENALTY);
  }

  return scores.length > 0 ? Math.min(...scores) : null;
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
