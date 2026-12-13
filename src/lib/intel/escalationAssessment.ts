/**
 * 속보 등급 — 정보기관식 2축 분리 평가.
 *
 * 축 1: 확전 계단 (사건이 어디까지 갔는가)
 *  - 외교·수사: 성명·회담·제재·수사·경고. 말이 중심인 단계.
 *  - 국지 교전: 포격·드론·미사일·충돌. 현장에서 무력이 오간 단계.
 *  - 인프라·항로: 해협·항구·선박·전력망·통신망 같은 핵심 시설과 민간 항로가 다친 단계.
 *  - 핵·전략은 위 세 계단과 섞지 않고 따로 세운다. 수사 → 시설/훈련 → 태세 변화.
 *
 * 축 2: 동시 점등 지표 (I&W)
 *  - 보도, 위성 열점(FIRMS), 해운(UKMTO·AIS), 통신(IODA), 지진(USGS) 다섯 축 중
 *    실제로 확인된 축만 센다. 자료를 받지 못한 축은 0이 아니라 `unknown`으로 남긴다.
 *
 * 지키는 것
 *  - 없는 자료를 채우지 않는다. `signals`에 들어온 값만 점등으로 센다.
 *  - 제목을 먼저 읽는다. 본문은 제목에서 계단을 못 정했을 때만 보고,
 *    과거·회고 문장은 빼고 읽는다(과거 교전 인용으로 지금 등급을 올리지 않는다).
 *  - 핵은 직접적인 무기·시설·태세 문맥에서만 붙인다. 원자력 발전, 비핵화, 핵합의 회고,
 *    핵추진잠수함에는 두개골을 붙이지 않는다.
 *  - 단계는 낮게 잡는다. 애매하면 수사·외교 쪽으로 남긴다.
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크·Next 의존 없음).
 */

import { isSportsOrEntertainmentText } from "@/lib/news/sportEntertainmentNoise";

/* ── 타입 ─────────────────────────────────────────────────────── */

export type EscalationKind = "conventional" | "nuclear";

/** 일반 확전 계단 */
export type EscalationTier = "diplomatic" | "local" | "infrastructure";

/** 핵·전략 안에서의 세 단계 */
export type NuclearStage = "rhetoric" | "facility" | "posture";

export type IntelAxisId = "report" | "heat" | "sea" | "network" | "quake";

export type IntelAxisState = "hit" | "clear" | "unknown";

export type EscalationLevel = 1 | 2 | 3;

export type Bilingual = { ko: string; en: string };

export type EscalationInput = {
  /** 제목(원문 제목이 있으면 함께) — 계단 판별은 여기서 먼저 한다 */
  title: string;
  /** 본문·요약. 제목에서 못 정했을 때만 읽는다 */
  body?: string | null;
  /** 사건 분류(있다면). `strike`면 실제 타격 사건으로 본다 */
  category?: string | null;
  /** 실제 타격으로 확인된 사건인가 — 제목에 대상이 없어도 국지 교전 아래로 내리지 않는다 */
  strike?: boolean;
  /**
   * 교차검증 축 상태. 넣지 않은 축은 `unknown`으로 남는다.
   * `report`는 사건 자체가 보도이므로 기본 `hit`이다.
   */
  signals?: Partial<Record<IntelAxisId, IntelAxisState | undefined>> | null;
  /** 보도 축을 확인된 것으로 볼지. 기본 true */
  reportConfirmed?: boolean;
};

export type EscalationAxis = { id: IntelAxisId; state: IntelAxisState };

export type EscalationAssessment = {
  kind: EscalationKind;
  /** 핵·전략이면 null */
  tier: EscalationTier | null;
  /** 핵·전략일 때만 값이 있다 */
  nuclearStage: NuclearStage | null;
  /** 배지 강도 1~3. 핵은 단계를 그대로 쓴다 */
  level: EscalationLevel;
  label: Bilingual;
  /** 실제 점등 축 / 확인한 축 */
  lit: number;
  checked: number;
  unknown: number;
  /** 보도·시장을 뺀 물리 축(열점·해운·통신·지진) 점등 수 */
  physicalLit: number;
  /** 물리 축이 둘 이상 켜졌다 */
  multiAxis: boolean;
  axes: EscalationAxis[];
  /** 판별에 걸린 표현. 없으면 null */
  matched: string | null;
  basis: Bilingual;
};

/* ── 화면 이름 ───────────────────────────────────────────────── */

export const ESCALATION_TIER_LABEL: Record<EscalationTier, Bilingual> = {
  diplomatic: { ko: "외교·수사", en: "Diplomatic · Legal" },
  local: { ko: "국지 교전", en: "Local engagement" },
  infrastructure: { ko: "인프라·항로", en: "Infrastructure · Shipping" },
};

export const NUCLEAR_STAGE_LABEL: Record<NuclearStage, Bilingual> = {
  rhetoric: { ko: "핵·전략 · 수사", en: "Nuclear/Strategic · Rhetoric" },
  facility: { ko: "핵·전략 · 시설/훈련", en: "Nuclear/Strategic · Facility/Drill" },
  posture: { ko: "핵·전략 · 태세 변화", en: "Nuclear/Strategic · Posture Shift" },
};

export const INTEL_AXIS_LABEL: Record<IntelAxisId, Bilingual> = {
  report: { ko: "보도", en: "Reports" },
  heat: { ko: "위성 열점", en: "Satellite heat" },
  sea: { ko: "해운", en: "Shipping" },
  network: { ko: "통신", en: "Networks" },
  quake: { ko: "지진", en: "Seismic" },
};

/** 점등 표기 — `2/3축`, `2/3 axes` */
export function escalationAxisText(lit: number, checked: number, lang: "ko" | "en"): string {
  return lang === "en" ? `${lit}/${checked} axes` : `${lit}/${checked}축`;
}

/* ── 글 읽기 ─────────────────────────────────────────────────── */

function clean(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function firstHit(text: string, patterns: readonly RegExp[]): string | null {
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match?.[0]) return match[0].trim();
  }
  return null;
}

/** 과거·회고를 말하는 문장 — 지금 계단을 정할 때는 빼고 읽는다. */
const RETROSPECTIVE =
  /(과거|당시|회고|기념|체결|였던|지난해|작년|201\d년|202[0-5]년|이전\s*정부|옛\s|former|previous|past|retrospect|anniversary)/i;

/** 본문에서 계단을 읽을 때 쓰는 앞부분 — 회고 문장은 걷어낸다. */
export function bodyForTiering(body: string | null | undefined): string {
  const flat = clean(body);
  if (!flat) return "";
  const kept = flat
    .split(/[.!?。！？]\s+/)
    .filter((sentence) => sentence.trim() && !RETROSPECTIVE.test(sentence));
  return kept.join(" ").slice(0, 240);
}

/* ── 핵·전략 ─────────────────────────────────────────────────── */

/**
 * 핵무기·전략무기 문맥. 여기에는 `핵` 한 글자나 `원자력`을 넣지 않는다.
 * `핵합의`, `비핵화`, `핵에너지`, `핵추진잠수함`이 걸리지 않게 하기 위해서다.
 */
const NUCLEAR_WEAPON: readonly RegExp[] = [
  /핵무기|핵탄두|핵폭탄|전술핵|전략핵|핵무장|핵투발|핵전력|핵타격|핵공격|핵선제|핵사용|핵위협|핵교리|핵태세|핵실험|핵폭발|핵미사일|핵탄도|핵\s*개발/,
  /대륙간\s*탄도미사일|\bICBM\b|\bSLBM\b|전략핵잠|\bSSBN\b|핵추진\s*순항미사일/,
  /\bnuclear\s+(?:weapons?|warheads?|strikes?|attacks?|use|test|tests|arsenal|doctrine|posture|capabilit)/i,
  /\btactical\s+nuclear\b|\bstrategic\s+nuclear\b|\bICBM\b|\bSLBM\b|\bSSBN\b|\bwarheads?\b|\bplutonium\b|\buranium\s+enrichment\b|\benrichment\s+(?:plant|facility)\b|\breprocessing\b/i,
];

/** 원전·핵시설. 이 자체로는 핵 등급이 아니다 — 교전·피격·사찰 중단이 붙어야 한다. */
const NUCLEAR_FACILITY: readonly RegExp[] = [
  /원전|원자력\s*발전소|핵\s*시설|핵\s*실험장|농축\s*시설|우라늄\s*농축|재처리\s*시설|핵\s*연료\s*주기\s*시설/,
  /\bnuclear\s+(?:power\s+plant|plant|facility|site)\b|\benrichment\s+(?:plant|facility)\b|\breactor\b/i,
];

/** 시설이 실제로 다친 문맥 — 공격·교전·폭발·정전. */
const FACILITY_HARM =
  /(공격|타격|폭격|포격|피격|교전|충돌|폭발|화재|점거|나포|정전|통제\s*상실|가동\s*중단)|(\bstrikes?\b|\bshell(?:ing|ed)?\b|\battacks?\b|\bclash(?:es)?\b|\bexplosion\b|\bfire\b|\bseiz(?:e|ed|ure)\b|\bblackout\b|\bhit\b)/i;

/** IAEA 사찰 중단·접근 거부 — 시설 단계. */
const INSPECTION_STOP: readonly RegExp[] = [
  /(IAEA|사찰|inspection)[^.!?]{0,24}(중단|거부|접근\s*불허|차단|suspend|denied|block)/i,
  /(중단|거부|suspend|denied|block)[^.!?]{0,16}(IAEA|사찰|inspection)/i,
];

/** 핵실험 실시·준비 정황. 폐쇄·해체는 세지 않는다. */
const NUCLEAR_TEST: readonly RegExp[] = [
  /(핵실험|핵\s*실험)[^.!?]{0,16}(실시|재개|준비|정황|감지|임박|실행|강행|test)/,
  /\bnuclear\s+test(?:s|ing)?\b/i,
];

/** 전략미사일 시험 발사 — 핵 문맥이 이미 있을 때만 단계를 올린다. */
const MISSILE_TEST: readonly RegExp[] = [
  /(ICBM|대륙간\s*탄도미사일|SLBM|잠수함\s*발사|탄도미사일)[^.!?]{0,16}(시험\s*발사|발사\s*시험|시험|test[- ]?fir|test[- ]?launch)/i,
  /(시험\s*발사|test[- ]?launch)[^.!?]{0,16}(ICBM|대륙간|탄도미사일|SLBM)/i,
];

/** 전략미사일 실제 발사 — 시험·훈련 단계. `발사 준비`는 말 단계로 남긴다. */
const STRATEGIC_LAUNCH: readonly RegExp[] = [
  /(ICBM|SLBM|대륙간\s*탄도미사일|잠수함\s*발사\s*탄도미사일)[^.!?]{0,12}발사(?!\s*(?:준비|계획|예정|검토|가능성))/i,
];

/** 핵교리 개정·서명 — 문서 단계. */
const DOCTRINE_CHANGE: readonly RegExp[] = [
  /(핵교리|핵\s*교리|nuclear\s+doctrine)[^.!?]{0,24}(개정|변경|서명|발표|승인|채택|rev|sign|approv|updat)/i,
  /(개정|변경|서명|rev|sign)[^.!?]{0,16}(핵교리|nuclear\s+doctrine)/i,
];

/** 핵 훈련 — 시설/훈련 단계. */
const NUCLEAR_DRILL = /(핵\s*훈련|핵전\s*훈련|핵전력\s*훈련|전술핵\s*훈련|nuclear\s+drill|nuclear\s+exercise)/i;

/**
 * 태세 변화 — 탄두·발사대(TEL)·전략자산이 실제로 움직이거나 비상 경보가 난 경우.
 * "사용 준비" 같은 말만으로는 올리지 않는다.
 */
const POSTURE_MOVE: readonly RegExp[] = [
  /(TEL|이동식\s*발사대|발사대|핵무기|핵탄두|전술핵|전략자산|전략핵잠|SSBN)[^.!?]{0,20}(이동|전개|분산|배치|출항|이륙|재배치|순항|dispers|deploy|move|relocat)/i,
  /(이동|전개|분산|배치|출항|재배치|dispers|deploy|relocat)[^.!?]{0,20}(핵무기|핵탄두|전술핵|전략자산|전략핵잠|SSBN|TEL|발사대)/i,
];

const NUCLEAR_ALERT =
  /(핵\s*(비상\s*)?경보|핵\s*태세\s*격상|DEFCON\s*[1-3]|nuclear\s+alert|nuclear\s+posture\s+(?:shift|change|raise))/i;

/** 감축·폐쇄·해체 — 같은 핵 주제라도 단계를 올리지 않는다. */
const DEESCALATION =
  /(폐쇄|해체|철수|감축|동결|폐기|반환|shut\s*down|dismantl|withdraw|reduce|freeze|scrap)/i;

type NuclearRead = { stage: NuclearStage; matched: string };

function readNuclear(text: string): NuclearRead | null {
  const weapon = firstHit(text, NUCLEAR_WEAPON);
  const facility = firstHit(text, NUCLEAR_FACILITY);
  const inspection = firstHit(text, INSPECTION_STOP);
  if (!weapon && !facility && !inspection) return null;

  // 시설이라도 다친 곳이 아니면(발전 확대·정상 가동) 핵 등급이 아니다.
  const facilityHarm = Boolean(facility && FACILITY_HARM.test(text));
  const facilityConflict = facilityHarm || Boolean(inspection);
  if (!weapon && !facilityConflict) return null;

  if (DEESCALATION.test(text) && !facilityHarm && !inspection) {
    // 핵 폐쇄·감축 합의 — 주제는 전략이지만 단계는 말 단계로 남긴다.
    const matched = weapon ?? facility ?? "";
    return matched ? { stage: "rhetoric", matched } : null;
  }

  const posture = firstHit(text, POSTURE_MOVE) ?? (NUCLEAR_ALERT.exec(text)?.[0]?.trim() || null);
  if (posture && weapon) return { stage: "posture", matched: posture };

  const facilitySignal =
    firstHit(text, INSPECTION_STOP) ??
    firstHit(text, STRATEGIC_LAUNCH) ??
    firstHit(text, MISSILE_TEST) ??
    firstHit(text, DOCTRINE_CHANGE) ??
    (NUCLEAR_DRILL.exec(text)?.[0]?.trim() || null) ??
    firstHit(text, NUCLEAR_TEST) ??
    (facilityHarm ? firstHit(text, [FACILITY_HARM]) : null);
  if (facilitySignal) return { stage: "facility", matched: facilitySignal };

  const matched = weapon ?? facility ?? inspection ?? "";
  return matched ? { stage: "rhetoric", matched } : null;
}

/* ── 일반 확전 계단 ──────────────────────────────────────────── */

/** 말·준비 단계 표지 — 실제 행동 표지가 함께 있지 않으면 계단을 올리지 않는다. */
const WORDS_ONLY =
  /(경고|성명|담화|발언|논평|비판|규탄|항의|촉구|밝혔|밝혀|말했|언급|회담|정상회담|협상|대화|제재|수사|기소|발표|논의|합의|조약|협정|준비|계획|검토|위협|예고|예정|임박|가능성|우려|지원|복구|전망|분석|보고서|평가)|(warns?|warned|threaten(?:s|ed)?|statement|talks?|summit|sanctions?|indict(?:ment|ed)?|probe|announc(?:e|ed|ement)|plans?|prepares?|considers?|may|could|likely|urges?|condemn(?:s|ed)?|criticiz(?:e|ed|es)|support|recovery|outlook|analysis|report|assessment)\b/i;

/** 실제로 벌어진 행동의 완료·진행 표지 */
const ACTUAL_ACT =
  /(타격|공격|폭격|포격|공습|피격|격추|요격|발사|폭발|교전|충돌|나포|억류|봉쇄|차단|마비|정전|사망|부상|점거|침투)(?:이|가|을|를|은|는|도|만|과|와)?\s*(?:했|됐|당했다|당했|발생|중이다|중이었다|중이며|이어|계속|확대|시작|완료|벌어|일어|이뤄|들어)|(\bstrikes?\b|\bshell(?:ing|ed)?\b|\bclash(?:es|ed)?\b|\bseized\b|\bblockad(?:e|ed)\b|\bexplosion\b|\bkilled\b|\bwounded\b|\bhit\b|\battack(?:ed|s)\b)/i;

/** 시설·선박 — 이것이 다치면 인프라·항로 피해다. */
const INFRA_OBJECT =
  /(항구|항만|선박|상선|선단|상업선|유조선|화물선|컨테이너선|해운|송유관|가스관|전력망|변전소|발전소|해저\s*케이블|통신망|공항|철도|교량|댐|정유|터미널|곡물\s*수출|\bports?\b|\bvessels?\b|\btankers?\b|cargo\s+ship|pipeline|power\s+grid|substation|\bcables?\b|\bairport\b|\brailway\b|\bdam\b|refinery|terminal)/i;

/** 길목·공역 — 이름만으로는 피해가 아니다. 봉쇄·폐쇄·통행 중단이 붙어야 한다. */
const ROUTE_NOUN =
  /(해협|항로|영공|호르무즈|바브엘만데브|수에즈|대만\s*해협|\bstrait\b|shipping\s+lane|chokepoint)/i;

const ROUTE_HARM =
  /(봉쇄|폐쇄|차단|운항\s*중단|통행\s*중단|항행\s*중단|마비)|\b(blockad(?:e|ed)|closed|closure|shut\s*down)\b/i;

/** 인프라가 실제로 막히거나 다친 표현 — 인프라 명사와 함께일 때만 3단계로 센다. */
const INFRA_HARM =
  /(공격|타격|폭격|포격|피격|교전|충돌|봉쇄|나포|억류|차단|마비|정전|두절|단절|절단|폐쇄|운항\s*중단|통행\s*중단|가동\s*중단)|\b(closed|closure|cut|cable\s+cut|shut\s*down|blockad(?:e|ed)|seized)\b/i;

/** 훈련·연습 — 실제 행동 표지가 없으면 계단을 올리지 않는다. */
const DRILL_ONLY = /(훈련|연습|\bdrill\b|\bexercise\b)/i;

/** 공격 행위 — 인프라와 함께 오면 인프라·항로, 아니면 국지 교전 */
const ATTACK_EVENT =
  /(공격|타격|폭격|포격|공습|피격|발사|교전|충돌|전투|격추|요격|나포|억류|봉쇄|차단|마비|정전|두절|단절|폭발|습격|침투|사상자|사망자|부상자)|вибух[а-яіїєґ]*|\b(airstrikes?|strikes?|shelling|clash(?:es)?|offensive|assault|raid|explosion|casualt)/i;

/** 분석·전망 글의 표지 — 본문에서 계단을 올릴 때는 이 글이 아닐 때만 본다 */
const ANALYSIS_CONTEXT =
  /(전망|분석|보고서|평가|회고|전문가|연구|설명|배경|특집|인터뷰|칼럼|논평|outlook|analysis|assessment|report|expert|background|interview|column)/i;

const WEAPON_EVENT =
  /(미사일|드론|로켓)[^.!?]{0,12}(발사|공격|요격|격추|투하|폭발)|\b(missiles?|drones?|rockets?)\b[^.!?]{0,16}\b(launch|attack|intercept|fire|hit)/i;

/**
 * 공중 위협 물체. 우크라이나 공군·총참모부 텔레그램은 "Реактивні БпЛА в напрямку…", "КАБи на Донеччину…"처럼
 * 한국어·영어가 아닌 약어로만 알린다. 이 낱말이 없으면 판정이 null로 떨어져 "계단을 가를 표현이 없다"며
 * 외교·수사(1단계)에 앉았다 — 실제로는 드론·유도폭탄이 날아오는 경보다. 우크라이나어·러시아어 변화형을 함께 읽는다.
 */
const AIR_THREAT_WEAPON =
  /\b(uavs?|drones?|shaheds?|gerans?|geran-\d+|loitering munitions?|jet[- ]powered (?:uavs?|drones?)|cruise missiles?|ballistic missiles?|missiles?|rockets?|guided bombs?|glide bombs?|kabs?)\b|БпЛА|БПЛА|BpLA|дрон\w*|безпілотн\w*|беспилотн\w*|шахед\w*|герань|ракет[а-яіїєґ]*|крилат[а-яіїєґ]*|баліст[а-яіїєґ]*|КАБ[а-яіїєґ]*|авіабомб[а-яіїєґ]*|무인기|드론|샤헤드|게란|미사일|탄도\s*미사일|순항\s*미사일|유도\s*폭탄|활공\s*폭탄|공습/i;

/** 그 물체가 실제로 움직이거나 맞았다는 표지 — 무기 이름만 스쳐 간 정치 논평과 가른다 */
const AIR_THREAT_MOTION =
  /(курс|напрям|руха|загроз|тривог|наближ|пуск|запуск|удар|вибух|пожеж|пошкодж|руйнуван|збит|перехоп|влучив|атакував|атак)|\b(heading|course|toward|towards|approach|incoming|over|above|launch|fired|struck|hit|impact|attack|intercept|shot down|air[- ]?raid|siren|alert)\b|(경보|접근|진입|비행|향해|향하|향한|발사|타격|피격|폭발|격추|요격|공습|공격)|(?:^|\s)(?:на|в|у|до|над)\s+[А-ЯІЇЄҐ]/iu;

/**
 * 경고문("warns of drone attacks")과 실제 경보를 가르는 표지 — 발사·명중·요격·경보·항로 진입.
 * 위협을 말로만 한 글은 말 단계(diplomatic)에 남긴다.
 */
const AIR_THREAT_HARD =
  /(курс|напрям|руха|тривог|наближ|пуск|запуск|удар|вибух|збит|перехоп|влучив)|\b(heading|course|toward|towards|incoming|launch|fired|struck|hit|impact|intercept|shot down|air[- ]?raid|siren|alert)\b|(경보|접근|진입|비행|향해|향하|향한|발사|타격|피격|폭발|격추|요격|공습)/i;

function hasAirThreat(text: string): boolean {
  return AIR_THREAT_WEAPON.test(text) && AIR_THREAT_MOTION.test(text);
}

/**
 * 판정 근거로 인용하는 무기 이름 — 우크라이나어 약어가 한국어 화면에 그대로 남지 않게 옮긴다.
 * (`БпЛА`·`BpLA`는 번역기가 그대로 두는 일이 잦다)
 */
const TERM_LABELS: ReadonlyArray<readonly [RegExp, string, string]> = [
  [/БпЛА|БПЛА|BpLA|\bUAV/i, "무인기", "UAV"],
  [/беспилотн|безпілотн|дрон|\bdrone/i, "무인기", "drone"],
  [/КАБ|KAB/i, "유도폭탄", "guided bomb"],
  [/ракет/i, "미사일", "missile"],
  [/шахед|shahed/i, "샤헤드", "Shahed"],
  [/герань|geran(?!-?\d)/i, "게란", "Geran"],
  [/вибух/i, "폭발", "explosion"],
  [/удар/i, "타격", "strike"],
  [/атак/i, "공격", "attack"],
  [/загроз/i, "위협", "threat"],
  [/тривог/i, "공습 경보", "air-raid alert"],
  [/курс/i, "방향", "course"],
  [/напрям/i, "방향", "direction"],
];

function termLabel(term: string, lang: "ko" | "en"): string {
  const t = term.trim();
  for (const [re, ko, en] of TERM_LABELS) if (re.test(t)) return lang === "ko" ? ko : en;
  return t;
}

type TierRead = { tier: EscalationTier; matched: string };

function readTier(text: string): TierRead | null {
  if (!text) return null;
  // 스포츠·연예 기사의 clash·strike는 현장의 무력 사용이 아니다. 계단을 올리지 않는다.
  if (isSportsOrEntertainmentText(text)) return null;
  const wordsOnly = WORDS_ONLY.exec(text)?.[0]?.trim() ?? null;
  const acted = ACTUAL_ACT.test(text) || WEAPON_EVENT.test(text);
  if (wordsOnly && !acted) return { tier: "diplomatic", matched: wordsOnly };

  const drill = DRILL_ONLY.exec(text)?.[0]?.trim() ?? null;
  if (drill && !acted) return { tier: "diplomatic", matched: drill };

  const infra = INFRA_OBJECT.exec(text)?.[0]?.trim() ?? null;
  if (infra && (acted || ATTACK_EVENT.test(text) || INFRA_HARM.test(text))) {
    const attack = INFRA_HARM.exec(text)?.[0]?.trim() || ATTACK_EVENT.exec(text)?.[0]?.trim() || "";
    return { tier: "infrastructure", matched: attack || infra };
  }
  const route = ROUTE_NOUN.exec(text)?.[0]?.trim() ?? null;
  if (route && ROUTE_HARM.test(text)) {
    return { tier: "infrastructure", matched: ROUTE_HARM.exec(text)?.[0]?.trim() || route };
  }
  const attack = ATTACK_EVENT.exec(text)?.[0]?.trim() ?? null;
  if (attack) return { tier: "local", matched: attack };
  // 드론·미사일·유도폭탄이 날아오거나 맞았다는 경보 — 실제 무력이 오간 현장의 소식이다.
  // "경고한다"는 말뿐인 글("warns of drone attacks")은 AIR_THREAT_HARD가 없으므로 아래 말 단계로 남는다.
  const airWeapon = AIR_THREAT_WEAPON.exec(text)?.[0]?.trim() ?? null;
  if (airWeapon && AIR_THREAT_MOTION.test(text) && (!wordsOnly || AIR_THREAT_HARD.test(text))) {
    return { tier: "local", matched: airWeapon };
  }
  if (wordsOnly) return { tier: "diplomatic", matched: wordsOnly };
  return null;
}

/** 제목에서 못 정했을 때만 본문을 본다 — 분석·전망 글과 행동 표지가 없는 글은 건너뛴다. */
function readTierFromBody(body: string): TierRead | null {
  if (!body) return null;
  if (ANALYSIS_CONTEXT.test(body)) return null;
  if (!ACTUAL_ACT.test(body) && !WEAPON_EVENT.test(body) && !hasAirThreat(body)) return null;
  return readTier(body);
}

/**
 * 확인된 해상·통신 신호가 인프라 피해를 가리키면 3단계로 올린다.
 * 말 단계(diplomatic)는 올리지 않는다 — 성명에 신호가 붙었다고 타격은 아니다.
 */
function liftWithSignals(
  tier: EscalationTier,
  text: string,
  signals: EscalationInput["signals"],
): EscalationTier {
  if (tier !== "local" || !signals) return tier;
  if (signals.sea === "hit" && /(해협|항로|항구|항만|선박|유조선|화물선|해운|해상|\bstrait\b|\bport\b|\bvessel\b|\btanker\b|shipping)/i.test(text)) {
    return "infrastructure";
  }
  if (signals.network === "hit" && /(통신|인터넷|케이블|두절|단절|\bnetwork|\binternet\b)/i.test(text)) {
    return "infrastructure";
  }
  return tier;
}

/* ── 축 세기 ─────────────────────────────────────────────────── */

const AXIS_ORDER: readonly IntelAxisId[] = ["report", "heat", "sea", "network", "quake"];
const PHYSICAL_AXES: ReadonlySet<IntelAxisId> = new Set<IntelAxisId>(["heat", "sea", "network", "quake"]);

function readAxes(input: EscalationInput): EscalationAxis[] {
  const report: IntelAxisState = input.reportConfirmed === false ? "unknown" : "hit";
  return AXIS_ORDER.map((id) => {
    if (id === "report") return { id, state: report };
    const state = input.signals?.[id];
    return { id, state: state === "hit" || state === "clear" ? state : "unknown" };
  });
}

/* ── 평가 ────────────────────────────────────────────────────── */

const TIER_LEVEL: Record<EscalationTier, EscalationLevel> = {
  diplomatic: 1,
  local: 2,
  infrastructure: 3,
};

const STAGE_LEVEL: Record<NuclearStage, EscalationLevel> = {
  rhetoric: 1,
  facility: 2,
  posture: 3,
};

function axisNote(axes: readonly EscalationAxis[]): { confirmed: string[]; unchecked: string[] } {
  const confirmed = axes.filter((row) => row.state !== "unknown").map((row) => INTEL_AXIS_LABEL[row.id].ko);
  const unchecked = axes.filter((row) => row.state === "unknown").map((row) => INTEL_AXIS_LABEL[row.id].ko);
  return { confirmed, unchecked };
}

function axisNoteEn(axes: readonly EscalationAxis[]): { confirmed: string[]; unchecked: string[] } {
  const confirmed = axes.filter((row) => row.state !== "unknown").map((row) => INTEL_AXIS_LABEL[row.id].en);
  const unchecked = axes.filter((row) => row.state === "unknown").map((row) => INTEL_AXIS_LABEL[row.id].en);
  return { confirmed, unchecked };
}

/**
 * 속보 한 건의 등급을 정한다.
 *
 * 제목 → 본문(회고 문장 제외) 순서로 읽고, 핵·전략 문맥이 있으면 그쪽을 먼저 낸다.
 * 점등 수는 `signals`에 실제로 들어온 축만 센다.
 */
export function assessEscalation(input: EscalationInput): EscalationAssessment {
  const title = clean(input.title);
  const body = bodyForTiering(input.body);
  const axes = readAxes(input);
  const lit = axes.filter((row) => row.state === "hit").length;
  const checked = axes.filter((row) => row.state !== "unknown").length;
  const unknown = axes.length - checked;
  const physicalLit = axes.filter((row) => PHYSICAL_AXES.has(row.id) && row.state === "hit").length;
  const multiAxis = physicalLit >= 2;

  // 핵·전략: 제목이 우선. 제목이 회고·배경 글이면 본문으로 내려가지 않는다.
  const titleHasNuclearSubject = /핵|원전|원자력|IAEA|ICBM|SLBM|SSBN|nuclear/i.test(title);
  const nuclear =
    readNuclear(title) ??
    (!RETROSPECTIVE.test(title) && titleHasNuclearSubject ? readNuclear(body) : null);
  if (nuclear) {
    const level = STAGE_LEVEL[nuclear.stage];
    const ko = axisNote(axes);
    const en = axisNoteEn(axes);
    const headKo =
      nuclear.stage === "posture"
        ? "탄두·발사대·전략자산이 움직였다는 표현이 기준입니다."
        : nuclear.stage === "facility"
          ? "핵시설·시험·교리처럼 시설과 훈련 단계의 표현이 기준입니다."
          : "핵무기 언급·경고처럼 말 단계의 표현이 기준입니다.";
    const headEn =
      nuclear.stage === "posture"
        ? "Based on wording that warheads, launchers or strategic assets actually moved."
        : nuclear.stage === "facility"
          ? "Based on facility or drill wording such as a nuclear site, test or doctrine change."
          : "Based on rhetorical wording such as a nuclear threat or warning.";
    return {
      kind: "nuclear",
      tier: null,
      nuclearStage: nuclear.stage,
      level,
      label: NUCLEAR_STAGE_LABEL[nuclear.stage],
      lit,
      checked,
      unknown,
      physicalLit,
      multiAxis,
      axes,
      matched: nuclear.matched,
      basis: {
        ko: `${headKo} 확인 ${lit}/${checked}축${ko.confirmed.length > 0 ? `(${ko.confirmed.join("·")})` : ""}.${ko.unchecked.length > 0 ? ` 확인 못 한 축: ${ko.unchecked.join("·")}.` : ""}`,
        en: `${headEn} Confirmed ${lit}/${checked} axes${en.confirmed.length > 0 ? ` (${en.confirmed.join(", ")})` : ""}.${en.unchecked.length > 0 ? ` Not checked: ${en.unchecked.join(", ")}.` : ""}`,
      },
    };
  }

  const read = readTier(title) ?? readTierFromBody(body);
  const strikeEvent = input.strike === true || (input.category ?? "").toLowerCase() === "strike";
  const baseTier: EscalationTier = read?.tier ?? (strikeEvent ? "local" : "diplomatic");
  const tier = liftWithSignals(baseTier, `${title} ${body}`, input.signals);
  const litLevel: EscalationLevel = lit >= 3 ? 3 : lit === 2 ? 2 : 1;
  const level = (Math.max(TIER_LEVEL[tier], litLevel) as EscalationLevel);
  const ko = axisNote(axes);
  const en = axisNoteEn(axes);
  const whereKo = read
    ? `제목·본문의 "${termLabel(read.matched, "ko")}" 기준입니다.`
    : strikeEvent
      ? "타격 사건으로 분류된 속보입니다."
      : "계단을 가를 표현이 없어 가장 낮은 단계로 둡니다.";
  const whereEn = read
    ? `Based on "${termLabel(read.matched, "en")}" in the title or lead.`
    : strikeEvent
      ? "Tagged as a strike event."
      : "No wording that lifts the tier, so it stays at the lowest step.";

  return {
    kind: "conventional",
    tier,
    nuclearStage: null,
    level,
    label: ESCALATION_TIER_LABEL[tier],
    lit,
    checked,
    unknown,
    physicalLit,
    multiAxis,
    axes,
    matched: read?.matched ?? null,
    basis: {
      ko: `${whereKo} 확인 ${lit}/${checked}축${ko.confirmed.length > 0 ? `(${ko.confirmed.join("·")})` : ""}.${ko.unchecked.length > 0 ? ` 확인 못 한 축: ${ko.unchecked.join("·")}.` : ""}`,
      en: `${whereEn} Confirmed ${lit}/${checked} axes${en.confirmed.length > 0 ? ` (${en.confirmed.join(", ")})` : ""}.${en.unchecked.length > 0 ? ` Not checked: ${en.unchecked.join(", ")}.` : ""}`,
    },
  };
}

/* ── 다른 모듈의 축을 이 모듈의 축으로 ───────────────────────── */

export type CrossAxisLike = {
  id: string;
  state: "hit" | "clear" | "unknown";
  outOfScope?: boolean;
};

/**
 * 양피지 교차검증 축(`CrossAxis`)을 점등 표기로 옮긴다.
 * 같은 이름의 축이 여러 블록에 나오면 하나라도 켜졌을 때 `hit`으로 센다.
 */
export function intelSignalsFromCrossAxes(
  rows: readonly CrossAxisLike[],
): Partial<Record<IntelAxisId, IntelAxisState>> {
  const states: Partial<Record<IntelAxisId, IntelAxisState>> = {};
  const put = (id: IntelAxisId, state: IntelAxisState) => {
    const prev = states[id];
    if (prev === "hit") return;
    if (state === "hit") {
      states[id] = "hit";
      return;
    }
    if (prev === "clear") return;
    states[id] = state;
  };
  for (const row of rows) {
    if (row.outOfScope) continue;
    if (row.id === "firms") put("heat", row.state);
    else if (row.id === "ukmto" || row.id === "ais") put("sea", row.state);
    else if (row.id === "ioda") put("network", row.state);
    else if (row.id === "usgs") put("quake", row.state);
  }
  return states;
}
