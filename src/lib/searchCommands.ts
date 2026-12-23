/**
 * 검색창 «바로가기» — 페이지와 사건 파일로 곧장 가는 줄.
 *
 * 지명·속보·문서·마켓은 통합 검색이 이미 찾는다. 이 모듈은 거기에 없는 두 가지만 더한다.
 *  1) 사이트 안 페이지(정정 기록, 선행 기록 같은 곳)를 이름으로 찾아 열기
 *  2) 사건 파일 번호(`case_…`)를 치면 그 사건으로 가기
 * 새로 저장하거나 외부로 보내는 값은 없다. 점수는 낮을수록 정확하다(다른 갈래와 같은 방향).
 */

export type CommandHit = {
  kind: "command";
  /** 안정된 키(목록 key용) */
  id: string;
  href: string;
  title: { ko: string; en: string };
  /** 한 줄 설명 */
  hint: { ko: string; en: string };
  score: number;
};

type CommandDef = {
  id: string;
  href: string;
  title: { ko: string; en: string };
  hint: { ko: string; en: string };
  keywords: string[];
};

export const COMMAND_DEFS: CommandDef[] = [
  {
    id: "corrections",
    href: "/corrections",
    title: { ko: "정정 기록", en: "Corrections" },
    hint: { ko: "틀렸던 판정과 고친 내용", en: "Wrong grades and what changed" },
    keywords: ["정정", "오류", "틀린", "correction", "errata"],
  },
  {
    id: "sources",
    href: "/sources",
    title: { ko: "출처와 한계", en: "Sources and limits" },
    hint: { ko: "원천별 갱신 주기·지연·빈 곳", en: "Refresh, delay and gaps by feed" },
    keywords: ["출처", "한계", "방법론", "지연", "원천", "sources", "methodology", "limits", "delay"],
  },
  {
    id: "lead-record",
    href: "/lead-record",
    title: { ko: "시장·뉴스 시차 기록", en: "Market vs news lead" },
    hint: { ko: "보도와 마켓 중 어느 쪽이 먼저였나", en: "Which moved first, the news or the market" },
    keywords: ["선행", "시차", "lead", "record", "폴리마켓"],
  },
  {
    id: "missile-tracker",
    href: "/missile-tracker",
    title: { ko: "북한 미사일 발표 추적", en: "DPRK missile announcements" },
    hint: { ko: "합참·일본 방위성·미 국방부 발표 비교", en: "JCS, Japan MoD and Pentagon compared" },
    keywords: ["미사일", "북한", "합참", "missile", "dprk", "north korea"],
  },
  {
    id: "korea",
    href: "/korea",
    title: { ko: "한국 시사점 브리핑", en: "Korea implications briefing" },
    hint: { ko: "오늘 사건이 한국에 주는 뜻", en: "What today's events mean for Korea" },
    keywords: ["한국", "시사점", "브리핑", "korea", "briefing"],
  },
  {
    id: "investigate",
    href: "/investigate",
    title: { ko: "기사 확인하기", en: "Check an article" },
    hint: { ko: "기사를 넣고 근거로 판정을 만든다", en: "Paste an article and build a verdict from evidence" },
    keywords: ["기사", "확인", "조사", "판정", "investigate", "check", "verify"],
  },
  {
    id: "chokepoints",
    href: "/chokepoints",
    title: { ko: "해상 초크포인트", en: "Maritime chokepoints" },
    hint: { ko: "호르무즈·말라카·수에즈 등 물동량", en: "Hormuz, Malacca, Suez and oil flows" },
    keywords: ["초크포인트", "해협", "호르무즈", "수에즈", "chokepoint", "strait", "hormuz", "suez"],
  },
  {
    id: "leadership",
    href: "/leadership",
    title: { ko: "주요국 조직도 및 인물동향", en: "Leadership charts" },
    hint: { ko: "신임과 역할 변동", en: "New appointments and role changes" },
    keywords: ["조직도", "인물", "지도부", "leadership", "org chart"],
  },
];

/** 사건 파일 번호 — `createCaseFile`이 만드는 `case_` + 영숫자 */
const CASE_ID = /^case_[a-z0-9]{6,40}$/i;

function norm(value: string): string {
  return value.normalize("NFC").trim().toLowerCase();
}

function scoreText(text: string, q: string): number | null {
  const t = norm(text);
  if (!t) return null;
  if (t === q) return 0;
  if (t.startsWith(q)) return 0.1;
  if (t.includes(q)) return 0.25;
  return null;
}

/**
 * 검색어에 맞는 바로가기. 한 글자는 너무 많이 걸려서 받지 않는다(두 글자부터).
 * `사건 case_xxx`처럼 앞에 «사건»·«case»를 붙여도 번호만 뽑는다.
 */
export function searchCommands(query: string, limit = 4): CommandHit[] {
  const q = norm(query);
  if (q.length < 2) return [];

  const out: CommandHit[] = [];

  const idText = q.replace(/^(사건|case|케이스)\s+/, "");
  if (CASE_ID.test(idText)) {
    const id = idText.toLowerCase();
    out.push({
      kind: "command",
      id: `case-${id}`,
      href: `/case/${id}`,
      title: { ko: `사건 ${id}`, en: `Case ${id}` },
      hint: { ko: "사건 파일 열기", en: "Open the case file" },
      score: 0,
    });
  }

  for (const def of COMMAND_DEFS) {
    const scores = [def.title.ko, def.title.en, ...def.keywords]
      .map((text) => scoreText(text, q))
      .filter((s): s is number => s !== null);
    if (scores.length === 0) continue;
    out.push({
      kind: "command",
      id: def.id,
      href: def.href,
      title: def.title,
      hint: def.hint,
      score: Math.min(...scores),
    });
  }

  return out.sort((a, b) => a.score - b.score).slice(0, limit);
}
