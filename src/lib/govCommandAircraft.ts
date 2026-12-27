/**
 * 「핵지휘·정부 전용기」 기종·콜사인 순수 분류기 — 급유기·VIP 집결(`tankerVipSurge.ts`)과
 * 별개로 두는 독립 보조 헬퍼다. `tankerVipSurge.ts`는 건드리지 않았다.
 *
 * 하는 일은 하나다. ADS-B 레코드의 기종(type)과 콜사인(callsign)만 보고
 * 「국가 지휘소기·정부 전용기 콜사인」인지 결정적으로 가려낸다. 좌표·시간·국가 권역은 보지 않는다
 * (지역 하드코딩 없음). 외부 호출·LLM 없음.
 *
 * 가려내는 것
 *  - 기종: E-4B Nightwatch, E-6B Mercury, VC-25(A/B), C-32(A/B), C-40(A/B/C), C-37(A/B),
 *    Il-96-300PU, Tu-214PU, Il-80.
 *  - 콜사인만 잡히는 경우: AF1/AF2(AIR FORCE ONE/TWO), RSD(러시아 특별비행단), SAM(미 공군 특별항공수송),
 *    EXEC(미 정부 집행부 전용기).
 *
 * 한계
 *  - type 문자열이 ADS-B 수신원이 준 코드(예: E4B·VC25A)를 그대로 따른다. 어떤 수신원은 기종을
 *    일반 기종 코드(B742·B752·B737·GLF5 등)로만 보내기도 한다. 그 경우 기종 규칙에 걸리지 않는다.
 *  - RSD 콜사인에 일반 여객기 코드(IL96·T214)가 함께 와도 모델명(Il-96-300PU·Tu-214PU)으로 올리지 않고
 *    `rsd_special_flight`로만 둔다. 특수기 개조 여부는 ADS-B 기종 코드로만 확인할 수 있기 때문이다.
 *  - 이 분류는 기체의 임무를 단정하지 않는다. 콜사인은 운용사가 바꿀 수 있고, 같은 콜사인을 다른 기체가
 *    쓰는 경우도 있다.
 */

import type { LabelLanguage } from "@/lib/layerPrefs";

export type GovCommandRole =
  | "airborne_command_post"
  | "head_of_state"
  | "executive_transport"
  | "special_mission";

export type GovCommandClass =
  | "e4b_nightwatch"
  | "e6b_mercury"
  | "vc25"
  | "c32"
  | "c40"
  | "c37"
  | "il96pu"
  | "tu214pu"
  | "il80"
  | "af_one_two"
  | "rsd_special_flight"
  | "sam_special_air_mission"
  | "exec_government_executive";

export type GovCommandClassMeta = {
  /** 영문 표기 */
  label: string;
  /** 한국어 표기 */
  labelKo: string;
  role: GovCommandRole;
  /** 공중지휘소 임무로 알려진 기종인지 */
  commandPost: boolean;
};

export const GOV_COMMAND_CLASS_META: Record<GovCommandClass, GovCommandClassMeta> = {
  e4b_nightwatch: {
    label: "E-4B Nightwatch",
    labelKo: "미 공군 E-4B 나이트워치(국가공중작전센터기)",
    role: "airborne_command_post",
    commandPost: true,
  },
  e6b_mercury: {
    label: "E-6B Mercury",
    labelKo: "미 해군 E-6B 머큐리(공중지휘·TACAMO기)",
    role: "airborne_command_post",
    commandPost: true,
  },
  vc25: {
    label: "VC-25",
    labelKo: "미 공군 VC-25(대통령 전용기)",
    role: "head_of_state",
    commandPost: false,
  },
  c32: {
    label: "C-32",
    labelKo: "미 공군 C-32(부통령·고위 인사 전용기)",
    role: "executive_transport",
    commandPost: false,
  },
  c40: {
    label: "C-40 Clipper",
    labelKo: "미 공군·해군 C-40 클리퍼(고위 인사 수송기)",
    role: "executive_transport",
    commandPost: false,
  },
  c37: {
    label: "C-37",
    labelKo: "미 정부·군 C-37(고위 인사 수송기)",
    role: "executive_transport",
    commandPost: false,
  },
  il96pu: {
    label: "Il-96-300PU",
    labelKo: "러시아 Il-96-300PU(대통령 전용기)",
    role: "head_of_state",
    commandPost: false,
  },
  tu214pu: {
    label: "Tu-214PU",
    labelKo: "러시아 Tu-214PU(공중지휘기)",
    role: "airborne_command_post",
    commandPost: true,
  },
  il80: {
    label: "Il-80",
    labelKo: "러시아 Il-80(공중지휘소기)",
    role: "airborne_command_post",
    commandPost: true,
  },
  af_one_two: {
    label: "AIR FORCE ONE/TWO",
    labelKo: "미 대통령·부통령 탑승 콜사인",
    role: "head_of_state",
    commandPost: false,
  },
  rsd_special_flight: {
    label: "RSD",
    labelKo: "러시아 특별비행단(RSD) 콜사인",
    role: "special_mission",
    commandPost: false,
  },
  sam_special_air_mission: {
    label: "SAM",
    labelKo: "미 공군 특별항공수송(SAM) 콜사인",
    role: "special_mission",
    commandPost: false,
  },
  exec_government_executive: {
    label: "EXEC",
    labelKo: "미 정부 집행부 전용기(EXEC) 콜사인",
    role: "special_mission",
    commandPost: false,
  },
};

/** 지도 라벨·배지용 짧은 표기 — 정식 이름(label)과 따로 쓴다 */
export const GOV_COMMAND_SHORT_LABELS: Record<GovCommandClass, string> = {
  e4b_nightwatch: "E-4B",
  e6b_mercury: "E-6B",
  vc25: "VC-25",
  c32: "C-32",
  c40: "C-40",
  c37: "C-37",
  il96pu: "Il-96PU",
  tu214pu: "Tu-214PU",
  il80: "Il-80",
  af_one_two: "AF1/2",
  rsd_special_flight: "RSD",
  sam_special_air_mission: "SAM",
  exec_government_executive: "EXEC",
};

/** 분류 하나의 짧은 표기(지도 태그·배지). null·모르는 값이면 빈 문자열 */
export function govCommandShortLabel(
  classification: Pick<GovCommandClassification, "class"> | null | undefined,
): string {
  return classification ? GOV_COMMAND_SHORT_LABELS[classification.class] ?? "" : "";
}

const GOV_COMMAND_ROLE_BADGE: Record<GovCommandRole, { ko: string; en: string }> = {
  airborne_command_post: { ko: "공중지휘소기", en: "Airborne command post" },
  head_of_state: { ko: "국가원수 전용기", en: "Head-of-state aircraft" },
  executive_transport: { ko: "고위 인사 수송기", en: "Executive transport" },
  special_mission: { ko: "정부 특별임무기", en: "Special mission" },
};

/** 분류의 역할을 화면 배지 한 낱말로 — 「공중지휘소기」·「국가원수 전용기」 같은 */
export function govCommandRoleBadge(
  classification: Pick<GovCommandClassification, "role"> | null | undefined,
  lang: LabelLanguage,
): string {
  if (!classification) return "";
  const label = GOV_COMMAND_ROLE_BADGE[classification.role];
  if (!label) return "";
  return lang === "en" ? label.en : label.ko;
}

export type GovCommandInput = {
  type?: string | null;
  callsign?: string | null;
};

export type GovCommandEvidence = {
  kind: "type" | "callsign";
  /** 입력에 들어온 원문(정규화 전, 앞뒤 공백만 다듬음) */
  observed: string;
  /** 걸린 규칙 설명 */
  rule: string;
};

export type GovCommandClassification = {
  class: GovCommandClass;
  label: string;
  labelKo: string;
  role: GovCommandRole;
  commandPost: boolean;
  /** 걸린 근거(기종 규칙·콜사인 규칙 모두) */
  evidence: GovCommandEvidence[];
  /** model = 기종 코드로 모델명까지 확인, callsign_only = 콜사인만으로 분류 */
  confidence: "model" | "callsign_only";
};

type Rule = { cls: GovCommandClass; re: RegExp; rule: string };

/** ADS-B 기종 코드(영숫자만 남긴 대문자)로 모델을 가린다. */
const TYPE_RULES: readonly Rule[] = [
  { cls: "e4b_nightwatch", re: /^E4B?$/, rule: "type=E-4B" },
  { cls: "e6b_mercury", re: /^E6B?$/, rule: "type=E-6B" },
  { cls: "vc25", re: /^VC25[AB]?$/, rule: "type=VC-25(A/B)" },
  { cls: "c32", re: /^C32[AB]?$/, rule: "type=C-32(A/B)" },
  { cls: "c40", re: /^C40[ABC]?$/, rule: "type=C-40(A/B/C)" },
  { cls: "c37", re: /^C37[AB]?$/, rule: "type=C-37(A/B)" },
  { cls: "il96pu", re: /^IL96(?:300)?PU$/, rule: "type=Il-96-300PU" },
  { cls: "tu214pu", re: /^(?:TU214|T214)PU$/, rule: "type=Tu-214PU" },
  { cls: "il80", re: /^IL80$/, rule: "type=Il-80" },
];

/** 콜사인(영숫자만 남긴 대문자)으로 운용·임무를 가린다. */
const CALLSIGN_RULES: readonly Rule[] = [
  { cls: "af_one_two", re: /^(?:AF[12]|AIRFORCEONE|AIRFORCETWO)$/, rule: "callsign=AF1/AF2" },
  { cls: "rsd_special_flight", re: /^RSD\d{0,6}$/, rule: "callsign=RSD" },
  { cls: "sam_special_air_mission", re: /^SAM\d{0,4}$/, rule: "callsign=SAM" },
  { cls: "exec_government_executive", re: /^EXEC\d{0,4}$/, rule: "callsign=EXEC" },
];

function cleanRaw(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function normalizeCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function firstMatch(rules: readonly Rule[], code: string): Rule | null {
  if (code === "") return null;
  for (const rule of rules) {
    if (rule.re.test(code)) return rule;
  }
  return null;
}

/**
 * 기종·콜사인 하나를 보고 특수 지휘·정부 전용기로 분류한다. 어느 규칙에도 안 걸리면 null.
 * 기종 규칙이 콜사인 규칙보다 우선한다. 둘 다 걸리면 evidence 에 둘 다 남긴다.
 */
export function classifyGovCommandAircraft(
  input: GovCommandInput | null | undefined,
): GovCommandClassification | null {
  if (!input) return null;
  const rawType = cleanRaw(input.type);
  const rawCallsign = cleanRaw(input.callsign);
  const typeCode = normalizeCode(rawType);
  const callsignCode = normalizeCode(rawCallsign);

  const typeRule = firstMatch(TYPE_RULES, typeCode);
  const callsignRule = firstMatch(CALLSIGN_RULES, callsignCode);
  const primary = typeRule ?? callsignRule;
  if (!primary) return null;

  const meta = GOV_COMMAND_CLASS_META[primary.cls];
  const evidence: GovCommandEvidence[] = [];
  if (typeRule) evidence.push({ kind: "type", observed: rawType, rule: typeRule.rule });
  if (callsignRule) {
    evidence.push({ kind: "callsign", observed: rawCallsign, rule: callsignRule.rule });
  }

  return {
    class: primary.cls,
    label: meta.label,
    labelKo: meta.labelKo,
    role: meta.role,
    commandPost: meta.commandPost,
    evidence,
    confidence: typeRule ? "model" : "callsign_only",
  };
}
