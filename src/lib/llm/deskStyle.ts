/**
 * LLM 프롬프트 공용 문체 규칙 — 지정학 데스크 정례 보고.
 *
 * 브리핑·심층 보고서·요약을 만드는 모든 시스템 프롬프트가 이 블록을 함께 쓴다.
 * `CLAUDE.md`·`AGENTS.md`의 AI 문체 방지 규칙을 프롬프트 안으로 옮긴 것이고,
 * 새 프롬프트를 추가할 때도 `deskStyle()`을 붙이면 같은 기준이 걸린다.
 *
 * 원칙
 *  - 규칙 문장 자체에는 엠대시(U+2014)를 쓰지 않는다. 프롬프트가 금지한 표기를 프롬프트가 쓰면 규칙이 약해진다.
 *  - 금지어는 낱말 하나가 아니라 문장 꼴로 적는다. 낱말 하나만 막으면 같은 티가 다른 꼴로 돌아온다.
 *  - 사실·수치·판정 규칙은 문체 규칙과 분리하지 않는다. 문장을 다듬다 값이 바뀌면 안 된다.
 *
 * 이 파일은 문자열만 둔다(네트워크·시각·환경 변수 없음).
 */

export type DeskStyleLang = "ko" | "en";

/**
 * 극단적 팩트주의 ACH 인사이트 규칙 — 한국어 (간결판).
 * `.agents/skills/extreme-fact-insight/SKILL.md`의 요약이다.
 *
 * 적용 대상은 기존의 모든 AI 분석·요약·인사이트 데스크 프롬프트다(추가 LLM 호출 없이 기존 프롬프트에만 붙인다).
 * 심층보고서, 사안 요약, 공식 문서·교차 신호 브리핑, 쟁점 분해, 뉴스 인사이트, 「왜 중요?」,
 * 공습경보·등불 원고, 한국 파장, 트레이더 교차 인사이트, 사용자 분석이 `deskStyle()`을 통해 이 규칙을 싣는다.
 * 번역·RSS 수집·알림 문구처럼 분석·인사이트가 아닌 경로에는 붙이지 않는다. 출력 토큰을 아끼도록 짧게 쓴다.
 */
export const FACT_INSIGHT_KO: readonly string[] = [
  "관측·주장·추론·미확인을 구분한다. 자료에 적힌 사실(관측), 누군가 한 말(주장), 해석(추론), 자료에 없는 것(미확인)을 섞지 않는다.",
  "가설은 최소 3개를 두고(평시 가동·우연 같은 반증 가설 포함), 반박 증거로만 지운다. 모든 가설에 맞는 근거는 쓰지 않는다.",
  "단일 출처·언론 보도만으로 결론을 굳히지 않는다. 사실이 없으면 '자료 없음·미확인', 인과가 확정되지 않았으면 '연관 가능성'으로 쓴다.",
  "단정과 수식어를 쓰지 않는다: '확실히', '명백히', '틀림없이', '긴장이 고조되고 있다', 'clearly', 'obviously', 'proves', 'definitely'. 설명을 늘어놓지 말고 사실만 짧게 쓴다.",
];

/** 극단적 팩트주의 ACH 인사이트 규칙 — 영어 (간결판) */
export const FACT_INSIGHT_EN: readonly string[] = [
  "Separate observation, assertion, inference and unknown: a fact in the material, what someone said, an analyst's reading and a gap are different sentences.",
  "Keep at least three hypotheses, including a counter-hypothesis such as normal operations or coincidence, and eliminate only by evidence that contradicts them. Drop evidence that fits every hypothesis.",
  "Do not rest a conclusion on a single source or a press-only report. With no confirmed fact write 'no material' or 'unconfirmed'; when causation is not established write only 'possible link'.",
  "No certainty or filler words: 'clearly', 'obviously', 'proves', 'definitely', 'tensions are escalating'. Cut modifiers and write only the confirmed fact, short.",
];

/** 한국어 프롬프트 공용 문체 규칙. 프롬프트 본문에 그대로 붙인다 */
export const DESK_STYLE_KO: readonly string[] = [
  "문체는 데스크 정례 보고다. 결론과 사실을 먼저 쓰고, 짧은 문장으로 끊는다. 한 문장에 한 가지만 말한다.",
  "번역투를 쓰지 않는다. '~를 통해'는 '~로', '~에 있어서'는 '~에서', '~하는 것이 중요합니다'는 무엇이 왜 중요한지 문장으로 쓴다. '되어집니다' 같은 피동과 '~임·~함' 명사형 종결을 쓰지 않는다.",
  "상투어를 쓰지 않는다: '주목됩니다', '시사하는 바가 큽니다', '종합적으로 볼 때', '다양한 시각이 존재합니다', '~로 보입니다', '확인해 볼 필요가 있습니다'.",
  "기계적으로 잇지 않는다. '첫째/둘째/셋째' 나열, 항목마다 같은 길이로 끊기, 'A가 아니라 B다' 대조투, 앞 문단을 되풀이하는 마지막 문장을 쓰지 않는다.",
  "엠대시(U+2014)와 엔대시(U+2013)를 연결어로 쓰지 않는다. 문장을 끊으려면 쉼표·마침표·콜론을 쓴다. 한 문장에 대시를 두 번 넘게 쓰지 않는다.",
  "'(추정)' 같은 괄호 꼬리표를 붙이지 않는다. 확실하지 않으면 문장으로 밝힌다.",
  "수식어를 덜어 낸다. '혁신적인·압도적인·완벽한·차세대·강력한' 같은 홍보성 형용사를 쓰지 않는다.",
  "숫자·날짜·출처·판정은 넘겨받은 자료의 값 그대로 쓴다. 없는 값을 만들지 않고, 확인하지 못한 것은 확인하지 못했다고 쓴다.",
  ...FACT_INSIGHT_KO,
];

/** 영어 프롬프트 공용 문체 규칙 */
export const DESK_STYLE_EN: readonly string[] = [
  "Write like a geopolitics desk officer: conclusion and facts first, short sentences, one idea per sentence.",
  "No translationese and no filler. Explain what matters in the sentence itself instead of saying that it matters.",
  "No stock phrases: 'it is worth noting', 'it remains to be seen', 'various perspectives exist', 'delve', 'seamless', 'unlock', 'elevate', 'leverage', 'pivotal', 'robust', 'landscape', 'testament'.",
  "No mechanical joins: no 'first/second/third' scaffolding, no equal-length bullets, no 'not just X but Y', no closing sentence that restates the paragraph.",
  "Do not use em dashes (U+2014) or en dashes (U+2013) as connectors. Use commas, periods or colons, and never more than two dashes in one sentence.",
  "Do not attach parenthetical hedges such as '(likely)'. Say in a sentence what is not confirmed.",
  "Cut adjectives. No promotional words such as 'groundbreaking', 'powerful', 'perfect', 'next-generation'.",
  "Numbers, dates, sources and verdicts come from the material as given. Invent nothing, and say plainly what could not be confirmed.",
  ...FACT_INSIGHT_EN,
];

/** 프롬프트에 붙일 블록 한 덩이. 제목 줄까지 포함한다 */
export function deskStyle(lang: DeskStyleLang): string {
  const lines = lang === "en" ? DESK_STYLE_EN : DESK_STYLE_KO;
  const head = lang === "en" ? "STYLE RULES (shared by every report prompt):" : "문체 규칙(모든 보고서 프롬프트 공통):";
  return [head, ...lines.map((line) => `- ${line}`)].join("\n");
}

/** 이미 쓴 시스템 프롬프트 뒤에 공용 문체 블록을 붙인다 */
export function withDeskStyle(system: string, lang: DeskStyleLang): string {
  const body = system.trim();
  return body ? `${body}\n\n${deskStyle(lang)}` : deskStyle(lang);
}

/**
 * 예전 보고서가 기계적으로 되풀이하던 연결 문구. 프롬프트·폴백·화면 문구에서 다시 나오면 안 된다.
 * `deskStyle.test.ts`가 저장소 전체에서 이 문구를 찾는다.
 */
export const RETIRED_TEMPLATE_PHRASES: readonly string[] = [
  "가장 큰 빈칸은 이것입니다",
  "다음에 흐름을 바꿀 신호는 아래 세 가지이고",
  "아래 출처에서 원문을 비교해 주세요",
  "우리 수집에 없는 것은 일이 없었다거나 분석이 없다는 뜻이 아닙니다",
  "이 글은 기관별 결론이 어디서 갈리는지 가리지 않았으니",
  "당신은 지정학 데스크의 심층 보고서를 쓰는 분석가다",
];

/**
 * 문장 표면에서 잡히는 AI 티. 프롬프트 출력 점검과 테스트가 같이 쓴다.
 * 사실 문장을 바꾸지 않도록 표기만 보는 규칙으로 둔다.
 */
export const DESK_TELL_PATTERNS: readonly { id: string; re: RegExp }[] = [
  { id: "em-dash", re: /[\u2014\u2013]/ },
  { id: "through-calque", re: /를\s*통해/ },
  { id: "in-terms-of", re: /에\s*있어서/ },
  { id: "matters-that", re: /것이\s*중요(합니다|하다)/ },
  { id: "passive-calque", re: /되어집니다|지어집니다/ },
  { id: "parenthetical-hedge", re: /\(\s*(추정|예상|사료)\s*\)/ },
  { id: "not-x-but-y", re: /아니라\s+[^.]{0,20}(이다|입니다)/ },
  { id: "stock-notable", re: /주목됩니다|시사하는\s*바가/ },
  { id: "certainty-adverb", re: /확실히|명백히|틀림없이/ },
  { id: "escalation-cliche", re: /긴장(?:이|은|감이)?\s*(?:고조|격화|악화)(?:되고|되어|돼|된다|됐다)/ },
  { id: "certainty-en", re: /\b(?:clearly|obviously|definitely|undoubtedly)\b|\bproves\b/i },
];

/** 글에서 걸린 AI 티의 이름 목록. 비어 있으면 통과 */
export function deskStyleTells(text: string): string[] {
  return DESK_TELL_PATTERNS.filter((row) => row.re.test(text)).map((row) => row.id);
}
