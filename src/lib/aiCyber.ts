/**
 * AI 사이버 해킹 / AI-enabled Cyber Ops 분류 — 순수 계산만 둔다.
 *
 * 국가배후 APT가 AI·LLM을 무기화한 신호(AI 피싱·자동 익스플로잇·딥페이크 침투·AI 공급망/모델 공격)를
 * 제목·요약 문장에서 읽는다. 피드 필터(feedCatalog)·CRINK 통합 교차감시(crinkUnified)·
 * 속보수신함 사이버 태그(crinkWatch)·첩보전 카드(espionageBlocs)가 함께 쓴다.
 *
 * 지키는 것
 *  - 귀속은 단정하지 않는다. 공개 보안기관·위협인텔 보고서가 지목한 기법·행위자 평가만 옮긴다.
 *  - AI 낱말만 있거나 사이버 낱말만 있는 기사는 걸지 않는다. 두 축이 함께 있어야 한다.
 *  - AI라는 말이 일반 기술 기사에 흔해, 해킹·침해·피싱·악성코드 같은 사이버 낱말이 함께 있을 때만 통과시킨다.
 */

export type AiCyberTactic =
  | "phishing"
  | "automated-exploit"
  | "deepfake"
  | "supply-chain"
  | "ai-enabled";

export type AiCyberHit = {
  tactic: AiCyberTactic;
  label: { ko: string; en: string };
  /** 문장에서 실제로 걸린 표현(원문 그대로) */
  phrase: string;
};

/** AI 악용 기법 표기 — 화면·보고에 그대로 쓴다 */
export const AI_CYBER_TECHNIQUE_LABEL: Record<AiCyberTactic, { ko: string; en: string }> = {
  phishing: { ko: "AI 피싱·스피어피싱", en: "AI-assisted phishing" },
  "automated-exploit": { ko: "자동 익스플로잇·에이전트 침투", en: "Automated exploitation / agentic intrusion" },
  deepfake: { ko: "딥페이크·음성 복제 침투", en: "Deepfake / voice-clone intrusion" },
  "supply-chain": { ko: "AI 공급망·모델 공격", en: "AI supply-chain / model attack" },
  "ai-enabled": { ko: "AI 악용 사이버 공격", en: "AI-enabled cyber operation" },
};

/** 귀속·기법의 성격을 화면에 붙이는 문구 — 단정 금지 */
export const AI_CYBER_ATTRIBUTION_NOTE = {
  ko: "AI 악용 기법과 귀속은 공개 보안기관·위협인텔 보고서가 지목한 평가 기준이며 확정 판결이 아닙니다.",
  en: "Tactics and attribution reflect public security-agency and threat-intelligence assessments, not a court finding.",
} as const;

/** AI·LLM 관련 낱말 — 단독으로는 통과하지 않는다 */
const AI_TERM =
  /\b(?:ai|a\.i\.|artificial\s+intelligence|llm|llms|large\s+language\s+models?|chatgpt|openai|anthropic|claude|gemini|copilot|deepseek|qwen|glm|generative\s+ai|genai|agentic|ai\s+agents?|machine\s+learning|deep[- ]?fake|voice\s*clon\w*|prompt\s+injection|model\s+poisoning|data\s+poisoning|artex|promptsteal)\b|인공지능|딥\s*페이크|생성형|거대\s*언어\s*모델|대규모\s*언어\s*모델|프롬프트\s*인젝션|모델\s*오염|음성\s*복제|에이전트\s*AI|AI\s*에이전트|AI\s*해킹|AI\s*사이버/i;

/** 사이버 공격·침해 낱말 — AI 낱말과 함께 있어야 통과한다 */
const CYBER_TERM =
  /\b(?:cyber|cyberattack\w*|cyber[- ]?attack\w*|cyber\s?ops?|cyber\s+operations?|cyber\s+campaign\w*|hack\w*|breach\w*|intrusion\w*|malware|ransomware|spyware|infostealer|trojan|botnet\w*|phish\w*|spear[- ]?phish\w*|exploit\w*|vulnerab\w*|zero[- ]?day|backdoor\w*|apt\d*|threat\s+actors?|state[- ]sponsored|espionage|compromise\w*|credential\w*|account\s+takeover|social\s+engineering|supply[- ]?chain\s+attack\w*|data\s+theft|data\s+leak\w*|wiper\w*|ddos|brute[- ]?force|web\s+shell|penetration)\b|사이버|해커|해킹|침투|침해|유출|악성코드|랜섬웨어|피싱|취약점|익스플로잇|제로데이|백도어|스파이웨어|계정\s*탈취|공급망\s*공격|스피어피싱/i;

/**
 * "Agentic AI Attacks"·"AI-enabled attack"처럼 공격이라는 말 자체가 사이버 공격을 가리키는 결합 표현.
 * "AI-powered drone attack"처럼 중간에 다른 말이 끼면 걸리지 않게 AI 표현 바로 뒤만 본다.
 */
const AI_ATTACK_COMPOUND =
  /\b(?:agentic|autonomous|ai|llm|generative)[- ]?(?:ai[- ]?)?(?:driven|enabled|powered|fueled|fuelled|assisted|generated|coded|based|orchestrated)?[- ]?(?:cyber\s?)?attacks?\b/i;

const TACTIC_RULES: ReadonlyArray<{ tactic: AiCyberTactic; re: RegExp }> = [
  {
    tactic: "deepfake",
    re: /\bdeep[- ]?fake\w*\b|\bvoice\s*clon\w*\b|딥\s*페이크|음성\s*복제/i,
  },
  {
    tactic: "phishing",
    re: /\b(?:phish\w*|spear[- ]?phish\w*|social\s+engineering)\b|피싱|스피어피싱|사회\s*공학/i,
  },
  {
    tactic: "supply-chain",
    re: /\bsupply[- ]?chain\b|\bprompt\s+injection\b|\b(?:model|data)\s+poison\w*\b|공급망|모델\s*오염|프롬프트\s*인젝션/i,
  },
  {
    tactic: "automated-exploit",
    re: /\b(?:exploit\w*|vulnerab\w*|zero[- ]?day|autonomous|automated|agentic|ai\s+agents?|agents?)\b|익스플로잇|취약점|제로데이|자동화|에이전트/i,
  },
];

/**
 * 문장에서 AI 악용 사이버 해킹 신호를 읽는다. AI 낱말과 사이버 낱말이 모두 있어야 하며,
 * 없으면 null. 있으면 우선순위가 높은 기법 하나와 걸린 표현을 돌려준다.
 */
export function classifyAiCyber(text: string | null | undefined): AiCyberHit | null {
  const t = text ?? "";
  if (!t.trim()) return null;
  if (!AI_TERM.test(t)) return null;
  if (!CYBER_TERM.test(t) && !AI_ATTACK_COMPOUND.test(t)) return null;

  for (const rule of TACTIC_RULES) {
    const m = rule.re.exec(t);
    if (m) {
      return {
        tactic: rule.tactic,
        label: AI_CYBER_TECHNIQUE_LABEL[rule.tactic],
        phrase: m[0],
      };
    }
  }
  const ai = AI_TERM.exec(t);
  return {
    tactic: "ai-enabled",
    label: AI_CYBER_TECHNIQUE_LABEL["ai-enabled"],
    phrase: (ai?.[0] ?? "AI").trim(),
  };
}

/** 제목 필터용 — AI 악용 사이버 해킹 문장인가 */
export function isAiCyberText(text: string | null | undefined): boolean {
  return classifyAiCyber(text) != null;
}
