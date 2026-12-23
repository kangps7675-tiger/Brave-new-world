/**
 * 중국 최고위급 동향 키워드 — 전구·로켓군 시찰, 정치국·중앙군사위 회의, 해외 순방, 장기 부재·숙청·문책.
 *
 * 인물 동향(`leadership/attribution`)이 「한 일」로 잡아야 하는데 일반 동사 목록에 없다가 빠지기 쉬운
 * 중국 특유의 표현을 모은다. 여기서는 분류만 하고, 판정(주어 자리·부정 표현 제외)은 기존 규칙을 그대로 따른다.
 *
 * 이 파일은 순수 함수만 둔다.
 */

export type ChinaSeniorWatchKind =
  | "theater-inspection"
  | "cmc-meeting"
  | "politburo-meeting"
  | "foreign-tour"
  | "purge"
  | "absence"
  | "space-forces";

export const CHINA_SENIOR_WATCH_LABEL: Record<ChinaSeniorWatchKind, { ko: string; en: string }> = {
  "theater-inspection": { ko: "전구·로켓군 시찰", en: "theater / Rocket Force inspection" },
  "cmc-meeting": { ko: "중앙군사위 회의", en: "CMC meeting" },
  "politburo-meeting": { ko: "정치국 회의", en: "Politburo meeting" },
  "foreign-tour": { ko: "해외 순방", en: "foreign tour" },
  purge: { ko: "숙청·문책", en: "purge or discipline" },
  absence: { ko: "장기 부재", en: "prolonged absence" },
  "space-forces": { ko: "우주·신설 병종", en: "space / new service branch" },
};

const PATTERNS: ReadonlyArray<readonly [ChinaSeniorWatchKind, RegExp]> = [
  [
    "theater-inspection",
    /(전구|로켓군|火箭军|战区)[^.!?]{0,20}(시찰|방문|지도|점검|시험|inspect|visit|tour|inspect)|(inspect\w*|visit\w*|tour\w*|oversee\w*)[^.!?]{0,20}(theater command|rocket force|PLARF)|시찰|시찰했|현지\s*지도/i,
  ],
  [
    "cmc-meeting",
    /(중앙군사위|中央军委|Central Military Commission|CMC)[^.!?]{0,20}(회의|소집|개최|모임|meeting|convene|session)|(중앙군사위원회|중앙군사위)[^.!?]{0,10}(비상|긴급|확대)/i,
  ],
  [
    "politburo-meeting",
    /(정치국|政治局|Politburo|정무국)[^.!?]{0,30}(회의|집단\s*학습|소집|개최)/i,
  ],
  [
    "politburo-meeting",
    /(정치국|政治局|Politburo)[^.!?]{0,60}(meeting|session|study|gathers|convenes)/i,
  ],
  [
    "foreign-tour",
    /(해외\s*순방|순방|국빈\s*방문|국사\s*방문|foreign tour|state visit|tour of|visits? (Russia|Europe|Africa|Latin America|Central Asia|Southeast Asia))|(출국|도착)[^.!?]{0,12}(방문|순방)/i,
  ],
  [
    "purge",
    /(숙청|문책|면직|파면|해임|징계|제명|조사\s*착수|실각|이중\s*공작|수사\s*중)|(purge\w*|expelled|expulsion|removed from|dismissed|disciplined|under investigation|probe into|ousted|sacked)/i,
  ],
  [
    "absence",
    /(장기\s*부재|자리\s*비웠|오랜\s*부재|모습을\s*드러내지|공개\s*석상[^.!?]{0,8}없|불참|건강\s*이상|실종\s*설|long absence|not seen in public|absent from|missing from|health rumors?|disappearance)/i,
  ],
  [
    "space-forces",
    /(항공우주군|사이버우주군|정보지원군|Aerospace Force|Cyberspace Force|Information Support Force|우주군|전략지원부대|Strategic Support Force)/i,
  ],
];

/** 글에서 중국 최고위급 동향 키워드를 모두 찾는다 */
export function chinaSeniorWatchKinds(text: string): ChinaSeniorWatchKind[] {
  const out: ChinaSeniorWatchKind[] = [];
  for (const [kind, re] of PATTERNS) {
    if (re.test(text)) out.push(kind);
  }
  return out;
}

/** 인물 동향의 「한 일」로 볼 수 있는 중국 최고위급 표현이 있는지 */
export function isChinaSeniorWatchActivity(text: string): boolean {
  const kinds = chinaSeniorWatchKinds(text);
  // space-forces는 단독으로 행동이 아니라 대상 표기라서 행동 판정에는 쓰지 않는다
  return kinds.some((k) => k !== "space-forces");
}

/** 사건 교차검증·브리핑에 붙이는 짧은 꼬리표 */
export function chinaSeniorWatchLabel(text: string, lang: "ko" | "en"): string | null {
  const kinds = chinaSeniorWatchKinds(text);
  if (kinds.length === 0) return null;
  return kinds.map((k) => CHINA_SENIOR_WATCH_LABEL[k][lang]).join(" · ");
}
