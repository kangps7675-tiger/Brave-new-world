/**
 * 어려운 용어 바로 뜻풀이 — 사전 데이터와 문장에서 용어를 찾는 계산.
 *
 * ── 왜 필요한가 ────────────────────────────────────────────────────
 * 속보에는 UKMTO, ADIZ, AIS, 전쟁위험 보험료처럼 처음 보면 뜻이 잡히지 않는 말이
 * 섞여 들어온다. 그 말을 만날 때마다 검색 창으로 나가면 읽던 흐름이 끊긴다.
 * 여기 한 곳에 뜻과 "내 생활·시장에 걸리는 이유"를 적어 두고, 화면은 이 값을
 * 그 자리에서 펼치기만 한다.
 *
 * ── 쓰는 곳 ────────────────────────────────────────────────────────
 *  ① `MobileGlossaryBar` — 「더보기」의 용어 줄(대표 용어 몇 개 + 전체 사전 열기)
 *  ② `MobileGlossarySheet` — 20개 전체 사전(찾기·갈래)
 *  ③ `MobileGlossaryText` — 문장을 넣으면 그 안의 용어만 칩이 되는 재사용 컴포넌트
 *     (사건 카드·내 나라 화면에서 한 줄로 붙일 수 있다)
 *
 * ── 지키는 것 ──────────────────────────────────────────────────────
 *  · 숫자는 검증된 것만 쓴다. 확인하지 않은 비율·기간은 적지 않는다.
 *  · 뜻은 한 줄, 이유도 한 줄. 더 길게 쓰면 읽지 않는다.
 *  · 한/영 모두 같은 내용을 담는다 — 영어 화면에 한국어만 남기지 않는다.
 */

/** 사전의 갈래 — 화면 위쪽 갈래 칩과 같은 순서 */
export type GlossaryCategory = "maritime" | "military" | "law" | "data";

export type GlossaryTerm = {
  id: string;
  category: GlossaryCategory;
  /** 사전에 크게 쓰는 이름 */
  ko: string;
  en: string;
  /** 처음 보는 사람도 10초 안에 읽고 넘어갈 한 줄 뜻 */
  meaningKo: string;
  meaningEn: string;
  /** 내 생활·시장에 왜 걸리는지 한 줄 */
  whyKo: string;
  whyEn: string;
  /** 문장에서 찾아낼 다른 표기 — 긴 것부터 맞춘다 */
  aliases: readonly string[];
};

export const GLOSSARY_CATEGORIES: readonly {
  id: GlossaryCategory;
  ko: string;
  en: string;
}[] = [
  { id: "maritime", ko: "바다·해협", en: "Sea" },
  { id: "military", ko: "군사", en: "Military" },
  { id: "law", ko: "법·규약", en: "Law" },
  { id: "data", ko: "자료", en: "Data" },
];

/**
 * 사전 본문. 순서는 「더보기」에 먼저 보이는 순서이기도 하다.
 * 새 용어를 넣을 때는 뜻·이유를 한 줄씩만 쓰고, 확인하지 않은 수치는 넣지 않는다.
 */
export const GLOSSARY_TERMS: readonly GlossaryTerm[] = [
  {
    id: "ukmto",
    category: "maritime",
    ko: "UKMTO",
    en: "UKMTO",
    meaningKo:
      "영국 해군이 상선에 띄우는 해상 보안 경보 창구입니다. 배를 노린 공격과 나포 소식이 여기 먼저 올라옵니다.",
    meaningEn:
      "The UK Navy office that sends maritime security warnings to merchant ships. Attacks and hijackings at sea are posted here first.",
    whyKo: "홍해나 호르무즈를 지나는 배가 무사한지 확인하는 첫 화면입니다.",
    whyEn: "It is the first place to check when you want to know whether ships through the Red Sea or Hormuz are safe.",
    aliases: ["UKMTO"],
  },
  {
    id: "ais",
    category: "maritime",
    ko: "AIS",
    en: "AIS",
    meaningKo:
      "배가 자기 이름·위치·속도를 계속 내보내는 무선 신호입니다. 관제소와 다른 배가 이 신호로 서로를 봅니다.",
    meaningEn:
      "A radio signal a ship uses to broadcast its name, position and speed. Ports and other ships watch each other through it.",
    whyKo: "이 신호가 끊긴 배는 나포됐거나 숨으려는 배로 먼저 의심합니다.",
    whyEn: "A ship that goes dark is suspected first of being seized, or of hiding.",
    aliases: ["AIS", "선박자동식별장치"],
  },
  {
    id: "adiz",
    category: "military",
    ko: "방공식별구역(ADIZ)",
    en: "ADIZ (air defense identification zone)",
    meaningKo:
      "영공은 아니지만 들어오는 항공기를 먼저 확인하려고 나라가 정해 둔 공역입니다.",
    meaningEn:
      "Airspace a country watches before its own airspace, so it can identify aircraft coming in.",
    whyKo: "중국·일본과 겹치는 구역에 군용기가 뜨면 그 자체로 긴장이 오릅니다.",
    whyEn: "When military aircraft appear in zones that overlap China or Japan, tension rises without a shot being fired.",
    aliases: ["ADIZ", "방공식별구역", "방공 식별 구역"],
  },
  {
    id: "hormuz",
    category: "maritime",
    ko: "호르무즈 해협",
    en: "Strait of Hormuz",
    meaningKo:
      "페르시아만 원유가 바다로 나가는 좁은 길입니다. 배들이 줄을 서서 지나갑니다.",
    meaningEn:
      "The narrow channel that Persian Gulf crude leaves by. Ships pass through it in line.",
    whyKo: "여기가 막히면 기름값과 배 삯이 같이 오릅니다.",
    whyEn: "If it closes, oil prices and freight rates rise together.",
    aliases: ["호르무즈 해협", "호르무즈", "Strait of Hormuz", "Hormuz"],
  },
  {
    id: "war-risk",
    category: "maritime",
    ko: "전쟁위험 보험료",
    en: "War risk premium",
    meaningKo: "전쟁이나 공격 위험이 큰 바다를 지나는 배에 따로 붙는 보험료입니다.",
    meaningEn:
      "An extra insurance charge for ships crossing water where war or attack is a real risk.",
    whyKo: "보험료가 오르면 배 삯이 오르고, 그 값은 결국 물건값에 붙습니다.",
    whyEn: "When the premium rises, freight rises with it, and the cost ends up in shop prices.",
    aliases: ["전쟁위험 보험료", "전쟁 위험 보험료", "전쟁위험보험료", "war risk premium", "war-risk premium"],
  },
  {
    id: "bab-el-mandeb",
    category: "maritime",
    ko: "바브엘만데브 해협",
    en: "Bab el-Mandeb",
    meaningKo: "홍해 남쪽 입구입니다. 수에즈 운하로 가는 배가 여기를 지나야 합니다.",
    meaningEn: "The southern gate of the Red Sea. Ships heading for the Suez Canal have to pass it.",
    whyKo: "후티 반군이 배를 노리는 곳이라, 여기를 피하면 유럽행 화물이 아프리카를 돌아갑니다.",
    whyEn: "Houthi forces have attacked ships here, so traffic that avoids it goes round Africa instead.",
    aliases: [
      "바브엘만데브 해협",
      "바브엘만데브",
      "Bab el-Mandeb",
      "Bab-el-Mandeb",
      "Bab al-Mandab",
      "Bab al-Mandeb",
    ],
  },
  {
    id: "suez",
    category: "maritime",
    ko: "수에즈 운하",
    en: "Suez Canal",
    meaningKo: "지중해와 홍해를 잇는 인공 운하입니다. 아시아와 유럽을 잇는 가장 짧은 배길입니다.",
    meaningEn: "A man-made canal linking the Mediterranean and the Red Sea. It is the shortest sea route between Asia and Europe.",
    whyKo: "막히면 배가 아프리카 남단을 크게 돌아가야 하고, 도착일이 밀립니다.",
    whyEn: "When it is blocked, ships have to go round southern Africa and arrive late.",
    aliases: ["수에즈 운하", "수에즈", "Suez Canal", "Suez"],
  },
  {
    id: "gps-jamming",
    category: "military",
    ko: "GPS 교란",
    en: "GPS jamming",
    meaningKo: "위성 위치 신호를 전파로 덮어, 위치를 못 잡게 만드는 것입니다.",
    meaningEn: "Drowning out satellite positioning signals with noise so a receiver cannot get a fix.",
    whyKo: "배와 비행기가 항로를 잃고, 드론은 엉뚱한 곳으로 떨어집니다.",
    whyEn: "Ships and aircraft lose their line, and drones go down in the wrong place.",
    aliases: ["GPS 교란", "GPS 재밍", "전파 교란", "GPS jamming"],
  },
  {
    id: "gps-spoofing",
    category: "military",
    ko: "GPS 기만",
    en: "GPS spoofing",
    meaningKo:
      "가짜 위치 신호를 진짜처럼 보내, 배나 비행기가 다른 곳에 있는 것처럼 보이게 하는 것입니다.",
    meaningEn:
      "Sending a fake but realistic position signal, so a ship or aircraft appears to be somewhere it is not.",
    whyKo: "지도에 뜬 배 위치를 그대로 믿을 수 없는 이유입니다.",
    whyEn: "It is why a ship's dot on the map cannot be taken at face value.",
    aliases: ["GPS 기만", "위치 기만", "GPS spoofing"],
  },
  {
    id: "navarea",
    category: "maritime",
    ko: "항행경보(NAVAREA)",
    en: "NAVAREA warning",
    meaningKo: "각국 해군이 자기 바다를 지나는 배들에게 알리는 위험 구역과 훈련 일정입니다.",
    meaningEn:
      "Warnings navies send to ships in their waters: danger areas, exercises, closures.",
    whyKo: "어느 바다에서 사격 훈련이 있는지 미리 알 수 있습니다.",
    whyEn: "It tells you in advance where gunnery practice is scheduled at sea.",
    aliases: ["NAVAREA", "항행경보", "항행 경보", "NAVAREA warning"],
  },
  {
    id: "notam",
    category: "military",
    ko: "항공고시보(NOTAM)",
    en: "NOTAM",
    meaningKo: "공항이나 공역이 언제 닫히는지 비행사에게 알리는 공지입니다.",
    meaningEn: "A notice to pilots saying when an airport or a block of airspace is closed.",
    whyKo: "영공이 닫히면 항공편이 돌아가거나 취소됩니다.",
    whyEn: "When airspace closes, flights reroute or are cancelled.",
    aliases: ["NOTAM", "항공고시보", "항공 고시보"],
  },
  {
    id: "crs",
    category: "data",
    ko: "CRS(미국 의회조사국)",
    en: "CRS (Congressional Research Service)",
    meaningKo: "미국 의회가 의원 질문에 답하려고 만드는 공식 연구 보고서입니다.",
    meaningEn: "The official research service that answers questions from members of the US Congress.",
    whyKo: "출처가 분명한 배경 자료라, 기사에 인용된 말을 확인할 때 쓰기 좋습니다.",
    whyEn: "It is a background source with a clear author, useful for checking what an article quotes.",
    aliases: ["CRS", "의회조사국", "Congressional Research Service"],
  },
  {
    id: "innocent-passage",
    category: "law",
    ko: "무해통항",
    en: "Innocent passage",
    meaningKo: "외국 배가 다른 나라 영해를 지나갈 수 있는 국제법상 권리입니다.",
    meaningEn: "The legal right of a foreign ship to pass through another country's territorial sea.",
    whyKo: "군함과 상선이 어디까지 지나갈 수 있는지 다툴 때 기준이 됩니다.",
    whyEn: "It is the yardstick when countries argue about how far warships and merchant ships may go.",
    aliases: ["무해통항", "무해 통항", "innocent passage"],
  },
  {
    id: "eez",
    category: "law",
    ko: "배타적경제수역(EEZ)",
    en: "EEZ (exclusive economic zone)",
    meaningKo: "영해 밖 200해리 안에서 물고기와 석유를 쓰는 권리를 그 나라가 갖는 바다입니다.",
    meaningEn:
      "Water up to 200 nautical miles beyond the territorial sea, where one country holds the rights to fish and oil.",
    whyKo: "배는 지나갈 수 있지만 자원을 캐는 권리는 그 나라에만 있습니다.",
    whyEn: "Ships may pass, but only that country may take the fish and oil.",
    aliases: ["EEZ", "배타적경제수역", "배타적 경제수역", "exclusive economic zone"],
  },
  {
    id: "sanctions",
    category: "law",
    ko: "제재",
    en: "Sanctions",
    meaningKo: "특정 인물·회사·배와 거래하지 못하게 막는 조치입니다.",
    meaningEn: "Measures that stop people and companies from dealing with a named person, firm or ship.",
    whyKo: "제재를 피하려는 배는 이름을 바꾸고 신호를 끄고 다닙니다.",
    whyEn: "Ships trying to dodge sanctions change names and sail with their signal off.",
    aliases: ["제재", "경제제재", "sanctions"],
  },
  {
    id: "carrier-strike-group",
    category: "military",
    ko: "항모전단",
    en: "Carrier strike group",
    meaningKo: "항공모함 한 척에 구축함·보급함이 붙어 함께 움직이는 함대입니다.",
    meaningEn: "A fleet built around one aircraft carrier, with destroyers and supply ships moving with it.",
    whyKo: "어느 바다로 가는지가 곧 그 나라의 압박 신호입니다.",
    whyEn: "Which sea it sails to is itself a signal of pressure.",
    aliases: ["항모전단", "항모 전단", "CSG", "carrier strike group"],
  },
  {
    id: "ucdp",
    category: "data",
    ko: "UCDP",
    en: "UCDP",
    meaningKo: "해마다 무장 충돌로 숨진 사람 수를 정리한 웁살라 대학 자료입니다.",
    meaningEn: "Uppsala University's yearly count of people killed in armed conflict.",
    whyKo: "뉴스 제목 대신 숫자로 분쟁 규모를 견줄 수 있습니다.",
    whyEn: "It lets you compare conflicts by numbers instead of headlines.",
    aliases: ["UCDP", "웁살라 분쟁데이터"],
  },
  {
    id: "gdelt",
    category: "data",
    ko: "GDELT",
    en: "GDELT",
    meaningKo: "전 세계 뉴스에서 사건과 감정을 자동으로 뽑아 내는 공개 자료입니다.",
    meaningEn: "A public dataset that pulls events and tone out of news worldwide, automatically.",
    whyKo: "30일 충돌 추세 그래프가 이 자료로 그려집니다.",
    whyEn: "The 30-day conflict trend chart on this site is drawn from it.",
    aliases: ["GDELT"],
  },
  {
    id: "firms",
    category: "data",
    ko: "FIRMS 열점",
    en: "FIRMS fire alerts",
    meaningKo: "위성이 지구를 자주 훑어 불과 폭발이 난 자리를 열로 찍어 올리는 자료입니다.",
    meaningEn: "Satellites pass over the earth many times a day and log heat from fires and explosions.",
    whyKo: "공격이 있었는지 사진이 올라오기 전에 열로 먼저 확인합니다.",
    whyEn: "It shows heat before any photo of the strike is published.",
    aliases: ["FIRMS 열점", "FIRMS"],
  },
  {
    id: "ioda",
    category: "data",
    ko: "IODA",
    en: "IODA",
    meaningKo: "나라나 지역의 인터넷이 끊겼는지 겉에서 관측한 자료입니다.",
    meaningEn: "Outside measurements of whether the internet has gone down in a country or region.",
    whyKo: "통신 두절이 정전인지 공격인지 가늠하는 데 씁니다.",
    whyEn: "It helps tell a power cut apart from an attack when communications drop.",
    aliases: ["IODA"],
  },
];

/** 「더보기」 용어 줄에 먼저 놓는 다섯 개 — 속보에서 가장 자주 만나는 말 */
export const FEATURED_GLOSSARY_IDS: readonly string[] = [
  "ukmto",
  "ais",
  "adiz",
  "hormuz",
  "war-risk",
];

const BY_ID = new Map(GLOSSARY_TERMS.map((t) => [t.id, t]));

/** id로 한 용어. 없으면 null (화면은 빈칸으로 둔다) */
export function glossaryTerm(id: string): GlossaryTerm | null {
  return BY_ID.get(id) ?? null;
}

export function glossaryLabel(term: GlossaryTerm, en = false): string {
  return en ? term.en : term.ko;
}

/**
 * 칩에 들어갈 짧은 이름 — 괄호 앞부분만 쓴다.
 * 「방공식별구역(ADIZ)」는 칩에서 「방공식별구역」, 「CRS(미국 의회조사국)」는 「CRS」.
 * 뜻은 카드에서 괄호까지 다 보여 주므로, 칩에서는 좁은 화면을 아낀다.
 */
export function glossaryChipLabel(term: GlossaryTerm, en = false): string {
  const full = glossaryLabel(term, en);
  const cut = full.indexOf("(");
  const short = cut > 0 ? full.slice(0, cut).trim() : full;
  return short || full;
}

export function glossaryMeaning(term: GlossaryTerm, en = false): string {
  return en ? term.meaningEn : term.meaningKo;
}

export function glossaryWhy(term: GlossaryTerm, en = false): string {
  return en ? term.whyEn : term.whyKo;
}

export function glossaryCategoryLabel(category: GlossaryCategory, en = false): string {
  const found = GLOSSARY_CATEGORIES.find((c) => c.id === category);
  if (!found) return "";
  return en ? found.en : found.ko;
}

/** 갈래별 목록. 갈래를 비우면 전체 */
export function glossaryTerms(category?: GlossaryCategory): readonly GlossaryTerm[] {
  if (!category) return GLOSSARY_TERMS;
  return GLOSSARY_TERMS.filter((t) => t.category === category);
}

/**
 * 찾기 — 이름·다른 표기·뜻·이유를 모두 훑는다.
 * 한국어 화면에서 「UKMTO」를 치든, 영어 화면에서 「호르무즈」를 치든 찾히게
 * 두 언어를 함께 본다. 빈 검색어는 전체를 돌려준다.
 */
export function searchGlossary(query: string, category?: GlossaryCategory): GlossaryTerm[] {
  const q = query.trim().toLowerCase();
  const pool = glossaryTerms(category);
  if (!q) return [...pool];
  return pool.filter((t) => {
    const hay = [
      t.ko,
      t.en,
      t.meaningKo,
      t.meaningEn,
      t.whyKo,
      t.whyEn,
      ...t.aliases,
    ]
      .join("\n")
      .toLowerCase();
    return hay.includes(q);
  });
}

/* ── 문장에서 용어 찾기 ─────────────────────────────────────────── */

export type GlossaryHit = {
  termId: string;
  /** 원문에서 시작 위치 */
  index: number;
  /** 원문에서 차지한 길이 */
  length: number;
};

type AliasEntry = { termId: string; alias: string; lower: string; latin: boolean };

const LATIN_CHAR = /[A-Za-z0-9]/;

function isLatinChar(ch: string | undefined): boolean {
  return !!ch && LATIN_CHAR.test(ch);
}

/**
 * 긴 표기부터 맞춘다. 「호르무즈 해협」이 있는 자리에서 「호르무즈」가 먼저 걸리면
 * 「해협」이 문장에 남아 어색해진다.
 */
const ALIAS_INDEX: readonly AliasEntry[] = GLOSSARY_TERMS.flatMap((t) =>
  t.aliases.map((alias) => ({
    termId: t.id,
    alias,
    lower: alias.toLowerCase(),
    latin: /[A-Za-z]/.test(alias),
  })),
).sort((a, b) => b.lower.length - a.lower.length);

/**
 * 라틴 문자 약어는 단어 경계를 본다. 「AISLE」이나 「ACRS」 안의 글자를 AIS·CRS로
 * 잘못 잡으면 문장 한가운데 엉뚱한 칩이 생긴다. 한글은 조사가 붙어도 같은 말이라
 * 경계를 보지 않는다(「제재를」, 「호르무즈가」).
 */
function matchesAt(lower: string, at: number, entry: AliasEntry): boolean {
  if (!lower.startsWith(entry.lower, at)) return false;
  if (!entry.latin) return true;
  const before = at > 0 ? lower[at - 1] : undefined;
  const after = lower[at + entry.lower.length];
  return !isLatinChar(before) && !isLatinChar(after);
}

/**
 * 문장 안에서 사전에 있는 말을 찾는다. 겹치는 자리는 긴 표기가 이기고,
 * 같은 용어가 여러 번 나와도 자리마다 한 번씩만 돌려준다.
 *
 * `limit`은 화면 보호용이다. 긴 문단에 칩이 스무 개를 넘으면 읽기보다 방해가 된다.
 */
export function findGlossaryHits(text: string, limit = 24): GlossaryHit[] {
  if (!text) return [];
  const lower = text.toLowerCase();
  const hits: GlossaryHit[] = [];
  let i = 0;
  while (i < text.length) {
    const entry = ALIAS_INDEX.find((e) => matchesAt(lower, i, e));
    if (entry) {
      hits.push({ termId: entry.termId, index: i, length: entry.alias.length });
      if (hits.length >= limit) break;
      i += entry.alias.length;
    } else {
      i += 1;
    }
  }
  return hits;
}

export type GlossarySegment =
  | { kind: "text"; text: string }
  | { kind: "term"; text: string; termId: string };

/**
 * 문장을 「보통 글」과 「용어 칩」 조각으로 나눈다.
 * 조각을 그대로 이으면 원문이 되므로, 화면이 문장을 바꾸지 않고 칩만 끼워 넣는다.
 */
export function annotateGlossary(text: string, limit = 24): GlossarySegment[] {
  const hits = findGlossaryHits(text, limit);
  if (hits.length === 0) return text ? [{ kind: "text", text }] : [];

  const out: GlossarySegment[] = [];
  let cursor = 0;
  for (const hit of hits) {
    if (hit.index > cursor) out.push({ kind: "text", text: text.slice(cursor, hit.index) });
    out.push({ kind: "term", text: text.slice(hit.index, hit.index + hit.length), termId: hit.termId });
    cursor = hit.index + hit.length;
  }
  if (cursor < text.length) out.push({ kind: "text", text: text.slice(cursor) });
  return out;
}
