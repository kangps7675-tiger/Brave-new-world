/**
 * 외교부·국무부·영국 FCDO 여행경보 공개 피드 파서·분류기.
 *
 * 원칙
 *  - 추가 유료 API 0원. 공개 공식 피드 3곳만 읽는다(2026-12-26 curl 실접속 확인).
 *      1) 미 국무부  https://travel.state.gov/_res/rss/TAsTWs.xml         (RSS 2.0 · 218건 · 약 555KB)
 *      2) 영국 FCDO  https://www.gov.uk/foreign-travel-advice.atom        (Atom · 20건 · 약 14KB)
 *      3) 외교부     https://www.0404.go.kr/bbs/travelAlertAjmt/list      (HTML 목록 · 10건 · 약 180KB)
 *    죽은 주소(404·403·빈 피드)는 연결하지 않는다 — 「검증 안 된 소스는 넣지 않는다」.
 *      - travel.state.gov/_res/rss/TAs.xml  → 200 이지만 item 0건(빈 채널)
 *      - travel.state.gov/_res/rss/TAsTp.xml → 404(캡차 페이지)
 *      - travel.state.gov/.../traveladvisories.html → 403
 *      - www.0404.go.kr/dev/main.mofa 등 옛 .mofa 경로 → 404
 *  - 국가·지역을 하드코딩하지 않는다. 모든 분류는 피드가 준 제목·본문의 문구로만 한다.
 *  - 지어내지 않는다. 없는 레벨은 null, 해석 못 한 날짜는 null, 링크가 공식 호스트가 아니면 null.
 *  - 위험 급상향 3종: evacuation_or_departure · level_4_do_not_travel · level_3_elevated.
 *    그 밖(1·2단계·일반 갱신·해제/완화)은 advisory / downgrade 로 두고 API 는 급상향만 싣는다.
 *
 * 이 파일은 순수 파서·분류기와(테스트에서 fetchImpl 을 주입할 수 있는) 얇은 페치만 둔다.
 * React·저장소에 기대지 않는다.
 */

import { decodeEntities, stripTags } from "@/lib/warRisk/rss";
import { safeHttpUrl } from "@/lib/safeHttpUrl";

/* ── 타입 ─────────────────────────────────────────────────────── */

export type TravelAdvisorySourceId = "us-state" | "uk-fcdo" | "kr-mofa";

export type TravelAdvisorySeverity =
  | "evacuation_or_departure"
  | "level_4_do_not_travel"
  | "level_3_elevated"
  | "advisory"
  | "downgrade";

export type TravelAdvisoryLevel = 1 | 2 | 3 | 4;

export type TravelAdvisoryDatePrecision = "datetime" | "date";

export type TravelAdvisoryItem = {
  /** 소스 안에서 안정적인 id (`us-state:<country-page>` 등) */
  id: string;
  source: TravelAdvisorySourceId;
  agencyKo: string;
  agencyEn: string;
  /** 국가·지역 표기 — 피드가 준 그대로(정제만) */
  country: string;
  title: string;
  /** 본문 발췌 — HTML 태그 제거·공백 정리만 하고 내용은 바꾸지 않는다 */
  summary: string;
  /** 공식 원문 링크 — 허용 호스트의 https 주소일 때만, 아니면 null */
  url: string | null;
  /** UTC ISO. 날짜만 있으면 00:00:00Z */
  publishedAt: string | null;
  publishedAtMs: number | null;
  /** 피드가 날짜만 줬는지(datetime) 시각까지 줬는지(date) — 화면에서 시각을 지어내지 않기 위해 */
  publishedPrecision: TravelAdvisoryDatePrecision | null;
  /** 피드가 명시한 유효 종료 시각(있으면 ISO). 지금 피드 3곳은 주지 않으므로 null — 지어내지 않는다 */
  validUntil?: string | null;
  /** 명시 만료 시각의 다른 이름(expiresAt). 없으면 null */
  expiresAt?: string | null;
  /** 피드가 명시한 숫자 레벨(미 1~4 · 외교부 1~4 · FCDO 는 숫자 없음 → null) */
  level: TravelAdvisoryLevel | null;
  levelLabelKo: string;
  levelLabelEn: string;
  severity: TravelAdvisorySeverity;
  escalated: boolean;
  /** 입장 시 긴급 배너 대상 — 철수·대피 권고와 Level 4(여행금지) */
  urgent: boolean;
  /** 분류 근거가 된 문구 원문(소문자로 바꾸지 않고 피드 표기 그대로) */
  matchedTerms: string[];
};

export type TravelAdvisorySourceDef = {
  id: TravelAdvisorySourceId;
  url: string;
  host: string;
  agencyKo: string;
  agencyEn: string;
  nameKo: string;
  nameEn: string;
};

export type TravelAdvisorySourceStatus = {
  id: TravelAdvisorySourceId;
  nameKo: string;
  nameEn: string;
  url: string;
  ok: boolean;
  parsed: number;
  escalated: number;
  error: string | null;
};

export type TravelAdvisoryFeedResult = {
  items: TravelAdvisoryItem[];
  statuses: TravelAdvisorySourceStatus[];
  unavailableSources: TravelAdvisorySourceId[];
};

export type TravelAdvisoryPayload = {
  ok: boolean;
  /** live = 소스 하나 이상 정상 파싱 / unavailable = 전부 실패(또는 설정 오류) */
  status: "live" | "unavailable";
  generatedAt: string;
  /** 지금 유효한 급상향(활성·최신·신선, evacuation · level4 · level3)만, 최신순 */
  items: TravelAdvisoryItem[];
  counts: {
    parsed: number;
    escalated: number;
    bySeverity: Record<TravelAdvisorySeverity, number>;
  };
  sources: TravelAdvisorySourceStatus[];
  unavailableSources: TravelAdvisorySourceId[];
  maxItems: number;
  note: { ko: string; en: string };
};

/* ── 상수 ─────────────────────────────────────────────────────── */

export const TRAVEL_ADVISORY_TIMEOUT_MS = 8_000;
export const TRAVEL_ADVISORY_MAX_ITEMS = 80;
export const TRAVEL_ADVISORY_MAX_SUMMARY_CHARS = 1_200;
export const TRAVEL_ADVISORY_MAX_FEED_CHARS = 2_000_000;
/**
 * 「지금 유효한」 여행경보의 신선도 창(7일).
 * 피드 3곳 모두 만료 시각을 주지 않으므로, 발령·갱신 시각(publishedAt)이 이 창을 넘긴 항목은
 * 급상향 목록과 긴급 배너에서 내린다 — 끝났거나 오래된 경보를 「긴급」으로 띄우지 않기 위해서다.
 * (피드가 validUntil·expiresAt 을 명시하면 그 시각이 지날 때 바로 내린다.)
 */
export const TRAVEL_ADVISORY_FRESHNESS_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** 발령 시각이 지금보다 이보다 더 미래면 시계 오류·깨진 날짜로 보고 내린다 */
export const TRAVEL_ADVISORY_FUTURE_SKEW_MS = 24 * 60 * 60 * 1000;
export const TRAVEL_ADVISORY_USER_AGENT =
  "Mozilla/5.0 (compatible; CrossCheckGlobe/1.0; +https://crosscheckglobe.com)";

/** 실접속으로 살아 있는 것을 확인한 공식 공개 피드 3곳만 둔다 */
export const TRAVEL_ADVISORY_SOURCES: readonly TravelAdvisorySourceDef[] = [
  {
    id: "us-state",
    url: "https://travel.state.gov/_res/rss/TAsTWs.xml",
    host: "travel.state.gov",
    agencyKo: "미국 국무부",
    agencyEn: "U.S. Department of State",
    nameKo: "미 국무부 여행경보",
    nameEn: "U.S. State Dept Travel Advisories",
  },
  {
    id: "uk-fcdo",
    url: "https://www.gov.uk/foreign-travel-advice.atom",
    host: "www.gov.uk",
    agencyKo: "영국 외무·연방·개발부(FCDO)",
    agencyEn: "UK Foreign, Commonwealth & Development Office",
    nameKo: "영국 FCDO 여행경보",
    nameEn: "UK FCDO Travel Advice",
  },
  {
    id: "kr-mofa",
    url: "https://www.0404.go.kr/bbs/travelAlertAjmt/list",
    host: "www.0404.go.kr",
    agencyKo: "외교부",
    agencyEn: "Ministry of Foreign Affairs, Republic of Korea",
    nameKo: "외교부 여행경보 조정",
    nameEn: "Korea MOFA Travel Advisory Notices",
  },
];

const SOURCE_BY_ID: Record<TravelAdvisorySourceId, TravelAdvisorySourceDef> = {
  "us-state": TRAVEL_ADVISORY_SOURCES[0]!,
  "uk-fcdo": TRAVEL_ADVISORY_SOURCES[1]!,
  "kr-mofa": TRAVEL_ADVISORY_SOURCES[2]!,
};

/** SSRF 가드 — 이 호스트만 https 로 부른다(리다이렉트 금지·포트·계정 금지) */
const ALLOWED_ADVISORY_HOSTS: ReadonlySet<string> = new Set(
  TRAVEL_ADVISORY_SOURCES.map((s) => s.host.toLowerCase()),
);

export const TRAVEL_ADVISORY_SEVERITY_LABELS: Record<
  TravelAdvisorySeverity,
  { ko: string; en: string }
> = {
  evacuation_or_departure: { ko: "철수·대피 권고", en: "Evacuation / departure" },
  level_4_do_not_travel: { ko: "여행금지 (Level 4)", en: "Level 4 · Do not travel" },
  level_3_elevated: { ko: "고위험 (Level 3)", en: "Level 3 · Reconsider travel" },
  advisory: { ko: "일반 안내", en: "Advisory notice" },
  downgrade: { ko: "완화·해제", en: "Lifted / eased" },
};

export const TRAVEL_ADVISORY_ESCALATED_SEVERITIES: readonly TravelAdvisorySeverity[] = [
  "evacuation_or_departure",
  "level_4_do_not_travel",
  "level_3_elevated",
];

function severityRank(severity: TravelAdvisorySeverity): number {
  switch (severity) {
    case "evacuation_or_departure":
      return 0;
    case "level_4_do_not_travel":
      return 1;
    case "level_3_elevated":
      return 2;
    case "advisory":
      return 3;
    default:
      return 4;
  }
}

export function isEscalatedSeverity(severity: TravelAdvisorySeverity): boolean {
  return TRAVEL_ADVISORY_ESCALATED_SEVERITIES.includes(severity);
}

export function isUrgentSeverity(severity: TravelAdvisorySeverity): boolean {
  return severity === "evacuation_or_departure" || severity === "level_4_do_not_travel";
}

/* ── 텍스트 정제 가드 ─────────────────────────────────────────── */

/**
 * 피드 HTML 조각 → 평문.
 *  - script/style 블록은 통째로 버린다
 *  - 태그 제거 → entity 복원 → 제어문자 제거 → 공백 정리
 *  - 길이 상한을 넘으면 자른다
 * 내용은 바꾸지 않는다(요약·번역·윤문 없음).
 */
export function sanitizeAdvisoryText(raw: string | null | undefined, maxChars = TRAVEL_ADVISORY_MAX_SUMMARY_CHARS): string {
  const input = typeof raw === "string" ? raw : "";
  if (!input) return "";
  const withoutBlocks = input
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ");
  const stripped = stripTags(decodeEntities(withoutBlocks));
  const plain = decodeEntities(stripped)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > maxChars ? `${plain.slice(0, maxChars - 1).trimEnd()}…` : plain;
}

function cleanSingleLine(raw: string | null | undefined, maxChars = 300): string {
  return sanitizeAdvisoryText(raw, maxChars);
}

/* ── URL·SSRF 가드 ────────────────────────────────────────────── */

/** 공식 호스트(허용 목록)의 https URL 인가 — 피드 주소와 원문 링크 둘 다 이 가드를 통과해야 쓴다 */
export function isAllowedAdvisoryUrl(raw: string | null | undefined): boolean {
  const value = (raw ?? "").trim();
  if (!value) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    if (url.port) return false;
    return ALLOWED_ADVISORY_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** 아이템 원문 링크 — 안전한 http(s) 이면서 공식 호스트일 때만 돌려준다 */
export function resolveAdvisoryLink(raw: string | null | undefined, base?: string): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  let absolute = value;
  if (value.startsWith("/") && base) {
    try {
      absolute = new URL(value, base).toString();
    } catch {
      return null;
    }
  }
  const safe = safeHttpUrl(absolute);
  if (!safe) return null;
  return isAllowedAdvisoryUrl(safe) ? safe : null;
}

/* ── 날짜 ─────────────────────────────────────────────────────── */

const MONTHS: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

export type ParsedAdvisoryDate = {
  ms: number;
  iso: string;
  precision: TravelAdvisoryDatePrecision;
};

/**
 * 피드가 주는 날짜 표기를 해석한다.
 *  - "Mon, 21 Dec 2026" / "21 Dec 2026"  → 날짜만(UTC 00:00)
 *  - "2026-12-24T13:52:22+00:00"        → 시각까지
 *  - "2026-12-22"                       → 날짜만
 * 해석 못 하면 null — 지어내지 않는다.
 */
export function parseAdvisoryDate(raw: string | null | undefined): ParsedAdvisoryDate | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  const dateOnly = /^(?:[A-Za-z]{3},\s*)?(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})$/.exec(value);
  if (dateOnly) {
    const day = Number(dateOnly[1]);
    const month = MONTHS[dateOnly[2]!.toLowerCase()];
    const year = Number(dateOnly[3]);
    if (month !== undefined && day >= 1 && day <= 31) {
      const ms = Date.UTC(year, month, day);
      if (Number.isFinite(ms)) {
        return { ms, iso: new Date(ms).toISOString(), precision: "date" };
      }
    }
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const ms = Date.parse(`${value}T00:00:00Z`);
    return Number.isFinite(ms) ? { ms, iso: new Date(ms).toISOString(), precision: "date" } : null;
  }
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  return { ms, iso: new Date(ms).toISOString(), precision: "datetime" };
}

/* ── 분류기 ───────────────────────────────────────────────────── */

/**
 * 철수·대피 문구. 「medical evacuation」「evacuation insurance」 같은 보험 안내는
 * 철수 권고가 아니므로 앞뒤 문맥을 보고 거른다.
 */
const EVAC_DISPLAY_TERMS: ReadonlyArray<{ term: string; re: RegExp }> = [
  { term: "ordered departure", re: /\bordered\s+departure\b/i },
  { term: "authorized departure", re: /\bauthori[sz]ed\s+departure\b/i },
  { term: "depart immediately", re: /\bdepart\s+immediately\b/i },
  { term: "leave immediately", re: /\bleave\s+immediately\b/i },
  { term: "should leave", re: /\bshould\s+leave\b/i },
  { term: "immediately leave", re: /\bimmediately\s+leave\b/i },
  { term: "evacuate", re: /\bevacuat(?:e|ion)\b/i },
  { term: "withdraw", re: /\bwithdraw(?:al)?\s+(?:of\s+)?(?:all\s+)?(?:family|families|dependents|personnel|staff|citizens)\b/i },
  // 2027-01-01 영국 FCDO 테헤란 대사관 공지처럼 수동태·현재진행형으로 오는 철수 문구.
  // ("UK staff have been temporarily withdrawn … Our embassy continues to operate remotely")
  { term: "staff withdrawn", re: /\b(?:staff|personnel|families|dependents)\b[^.]{0,60}\b(?:temporarily\s+)?withdrawn\b/i },
  { term: "operate remotely", re: /\b(?:operat(?:e|es|ing)|working|work)\s+remotely\b/i },
  { term: "mission closed", re: /\b(?:embassy|consulate|consular)\b[^.]{0,50}\b(?:closed|suspended\s+(?:operations|services)|relocated)\b/i },
  { term: "직원 철수", re: /(?:직원|대사관|공관)[^.\n]{0,12}(?:일시\s*)?철수/ },
  { term: "원격 근무", re: /원격\s*(?:근무|운영)/ },
  { term: "철수 권고", re: /철수\s*권고/ },
  { term: "긴급 철수", re: /긴급\s*철수/ },
  { term: "대피령", re: /대피(?:령|권고)/ },
];

const EVAC_FALSE_CONTEXT = /\b(?:medical|assistance|insurance|costs?|expenses?|services?|coverage)\s+$/i;

function findEvacuationTerms(text: string): string[] {
  const hits: string[] = [];
  for (const { term, re } of EVAC_DISPLAY_TERMS) {
    const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
    const global = new RegExp(re.source, flags);
    let found: RegExpExecArray | null = null;
    for (let m = global.exec(text); m; m = global.exec(text)) {
      if (term === "evacuate") {
        const before = text.slice(Math.max(0, m.index - 24), m.index);
        if (EVAC_FALSE_CONTEXT.test(before)) continue;
      }
      found = m;
      break;
    }
    if (found) hits.push(term);
  }
  return hits;
}

const US_LEVEL_LABELS_KO: Record<TravelAdvisoryLevel, string> = {
  1: "여행 유의",
  2: "여행 자제",
  3: "여행 재고",
  4: "여행 금지",
};

const US_LEVEL_LABELS_EN: Record<TravelAdvisoryLevel, string> = {
  1: "Exercise normal precautions",
  2: "Exercise increased caution",
  3: "Reconsider travel",
  4: "Do not travel",
};

const UK_ALL_TRAVEL_RE = /\badvises\s+against\s+all\s+travel\b/i;
const UK_ALL_BUT_ESSENTIAL_RE = /\badvises\s+against\s+all\s+but\s+essential\s+travel\b/i;

function ukLevelLabels(level: TravelAdvisoryLevel | null, evacuation: boolean): { ko: string; en: string } {
  if (evacuation) return { ko: "철수·대피 권고", en: "Evacuation / departure" };
  if (level === 4) return { ko: "전 지역 여행 금지 권고 (all travel)", en: "Advise against all travel" };
  if (level === 3) return { ko: "불필요한 여행 자제 권고 (all but essential)", en: "Advise against all but essential travel" };
  return { ko: "일반 여행정보 갱신", en: "Travel advice update" };
}

function buildLabels(
  source: TravelAdvisorySourceId,
  level: TravelAdvisoryLevel | null,
  severity: TravelAdvisorySeverity,
): { ko: string; en: string } {
  if (severity === "evacuation_or_departure") {
    return { ko: "철수·대피 권고", en: "Evacuation / departure" };
  }
  if (source === "us-state" && level) {
    return { ko: `Level ${level} · ${US_LEVEL_LABELS_KO[level]}`, en: `Level ${level} · ${US_LEVEL_LABELS_EN[level]}` };
  }
  if (source === "kr-mofa") {
    if (severity === "downgrade") return { ko: "완화·해제", en: "Lifted / eased" };
    if (level === 4) return { ko: "4단계 여행금지", en: "Level 4 · Travel ban" };
    if (level === 3) return { ko: "3단계 출국권고", en: "Level 3 · Departure advised" };
    if (level === 2) return { ko: "2단계 여행자제", en: "Level 2 · Restrain travel" };
    if (level === 1) return { ko: "1단계 여행유의", en: "Level 1 · Take precautions" };
    return { ko: "여행경보 조정", en: "Travel advisory notice" };
  }
  if (source === "uk-fcdo") {
    if (severity === "downgrade") return { ko: "완화·해제", en: "Lifted / eased" };
    return ukLevelLabels(level, false);
  }
  return { ko: "여행경보", en: "Travel advisory" };
}

export type AdvisoryClassification = {
  severity: TravelAdvisorySeverity;
  level: TravelAdvisoryLevel | null;
  matchedTerms: string[];
};

/** 미 국무부 — 제목의 Level 이 기준, 본문의 철수·대피 문구는 등급을 올린다 */
export function classifyUsStateAdvisory(title: string, description: string): AdvisoryClassification {
  const levelMatch = /Level\s*([1-4])/i.exec(title) ?? /Level\s*([1-4])/i.exec(description);
  const level = levelMatch ? (Number(levelMatch[1]) as TravelAdvisoryLevel) : null;
  const text = `${title}\n${description}`;
  const evac = findEvacuationTerms(text);
  if (evac.length > 0) {
    return {
      severity: "evacuation_or_departure",
      level,
      matchedTerms: [...evac, ...(level ? [`Level ${level}`] : [])],
    };
  }
  if (level === 4) {
    return { severity: "level_4_do_not_travel", level, matchedTerms: ["Level 4: Do Not Travel"] };
  }
  if (level === 3) {
    return { severity: "level_3_elevated", level, matchedTerms: ["Level 3: Reconsider Travel"] };
  }
  return {
    severity: "advisory",
    level,
    matchedTerms: level ? [`Level ${level}`] : [],
  };
}

/**
 * 영국 FCDO — 숫자 레벨이 없다. 요약문의 「advises against all travel」 = 최고 단계,
 * 「advises against all but essential travel」 = 그 다음 단계로 본다.
 * 「continues to advise …」는 이번 변경이 아니라 기존 상태라 「now advises」 절이 있으면 그 절만 본다.
 */
export function classifyUkFcdoAdvice(summary: string, title = ""): AdvisoryClassification {
  const text = `${title}\n${summary}`;
  // 「Removal of information on temporary withdrawal of UK staff … operating remotely」는
  // 철수 조치를 **지운** 갱신이다. 철수 문구보다 먼저 완화로 판정한다(2026-08-13 실제 사례).
  if (/\bno longer advises\b/i.test(summary) || /\bremoval of information\b/i.test(summary)) {
    return {
      severity: "downgrade",
      level: null,
      matchedTerms: [/\bno longer advises\b/i.test(summary) ? "no longer advises" : "removal of information"],
    };
  }
  const evac = findEvacuationTerms(text);
  if (evac.length > 0) {
    return { severity: "evacuation_or_departure", level: null, matchedTerms: evac };
  }
  const nowClauses = summary.match(/\bnow advises\b[^.]*/gi) ?? [];
  const scope = nowClauses.length > 0 ? nowClauses.join(" ") : summary;
  const allTravel = UK_ALL_TRAVEL_RE.test(scope);
  const allButEssential = UK_ALL_BUT_ESSENTIAL_RE.test(scope);
  if (allTravel) {
    return {
      severity: "level_4_do_not_travel",
      level: 4,
      matchedTerms: ["advises against all travel"],
    };
  }
  if (allButEssential) {
    return {
      severity: "level_3_elevated",
      level: 3,
      matchedTerms: ["advises against all but essential travel"],
    };
  }
  return { severity: "advisory", level: null, matchedTerms: [] };
}

const KR_CHANGE_VERB_RE = /(발령|상향|확대|신규)/;

/**
 * 외교부 「여행경보 조정」 공지 제목 분류.
 *  - 「해제·완화·하향」만 있으면 완화·해제
 *  - 「연장」이 있고 새 발령·상향·확대가 없으면 일반 안내(연장은 급상향이 아니다 — 「지정 기간 연장」 포함)
 *  - 철수 권고 → 4단계 여행금지 → 3단계 출국권고·특별여행주의보 순으로 본다
 *  - 2단계 이하 발령은 급상향으로 올리지 않는다(advisory)
 */
export function classifyKrMofaNotice(title: string): AdvisoryClassification {
  const text = title;
  const stepMatch = /([1-4])\s*단계/.exec(text);
  const explicitLevel = stepMatch ? (Number(stepMatch[1]) as TravelAdvisoryLevel) : null;

  const evac = findEvacuationTerms(text);
  if (evac.length > 0) {
    return { severity: "evacuation_or_departure", level: explicitLevel, matchedTerms: evac };
  }

  const hasLift = /(해제|완화|하향)/.test(text);
  const hasExtend = /연장/.test(text);
  const hasChange = KR_CHANGE_VERB_RE.test(text);

  if (hasLift && hasExtend) {
    // 「연장 또는 해제」 처럼 섞인 공지 — 방향이 하나가 아니라 급상향으로 올리지 않는다
    return { severity: "advisory", level: explicitLevel, matchedTerms: ["연장", "해제"] };
  }
  if (hasLift) {
    const term = /(해제|완화|하향)/.exec(text)?.[1] ?? "해제";
    return { severity: "downgrade", level: explicitLevel, matchedTerms: [term] };
  }
  if (hasExtend && !hasChange) {
    return { severity: "advisory", level: explicitLevel, matchedTerms: ["연장"] };
  }

  const isBan = /여행금지/.test(text) || explicitLevel === 4;
  if (isBan && (hasChange || explicitLevel === 4)) {
    const terms: string[] = [];
    if (/여행금지/.test(text)) terms.push("여행금지");
    if (/4\s*단계/.test(text)) terms.push("4단계");
    if (/발령/.test(text)) terms.push("발령");
    if (/상향/.test(text)) terms.push("상향");
    return { severity: "level_4_do_not_travel", level: 4, matchedTerms: terms };
  }

  const isElevated =
    explicitLevel === 3 || /출국권고/.test(text) || /특별여행주의보/.test(text) || /상향/.test(text);
  if (isElevated) {
    const terms: string[] = [];
    if (/출국권고/.test(text)) terms.push("출국권고");
    if (/3\s*단계/.test(text)) terms.push("3단계");
    if (/특별여행주의보/.test(text)) terms.push("특별여행주의보");
    if (/상향/.test(text)) terms.push("상향");
    if (/발령/.test(text)) terms.push("발령");
    if (hasChange || explicitLevel === 3) {
      return { severity: "level_3_elevated", level: explicitLevel, matchedTerms: terms };
    }
  }

  return { severity: "advisory", level: explicitLevel, matchedTerms: explicitLevel ? [`${explicitLevel}단계`] : [] };
}

/* ── 파서 ─────────────────────────────────────────────────────── */

function unwrapCdata(s: string): string {
  return s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
}

function readTag(block: string, name: string): string | null {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(block);
  return m ? unwrapCdata(m[1]!) : null;
}

function readAttr(tagSource: string, attr: string): string | null {
  const m = new RegExp(`\\b${attr}\\s*=\\s*"([^"]*)"`, "i").exec(tagSource);
  return m ? decodeEntities(m[1]!) : null;
}

function finalizeItem(input: {
  id: string;
  source: TravelAdvisorySourceId;
  country: string;
  title: string;
  rawDescription: string;
  link: string | null;
  date: ParsedAdvisoryDate | null;
  classification: AdvisoryClassification;
}): TravelAdvisoryItem {
  const def = SOURCE_BY_ID[input.source];
  const { severity, level } = input.classification;
  const labels = buildLabels(input.source, level, severity);
  const escalated = isEscalatedSeverity(severity);
  return {
    id: input.id,
    source: input.source,
    agencyKo: def.agencyKo,
    agencyEn: def.agencyEn,
    country: input.country,
    title: input.title,
    summary: sanitizeAdvisoryText(input.rawDescription),
    url: resolveAdvisoryLink(input.link, def.url),
    publishedAt: input.date?.iso ?? null,
    publishedAtMs: input.date?.ms ?? null,
    publishedPrecision: input.date?.precision ?? null,
    validUntil: null,
    expiresAt: null,
    level,
    levelLabelKo: labels.ko,
    levelLabelEn: labels.en,
    severity,
    escalated,
    urgent: isUrgentSeverity(severity),
    matchedTerms: input.classification.matchedTerms,
  };
}

function slugKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[^a-z0-9가-힣]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

/** 미 국무부 여행경보 RSS (`TAsTWs.xml`) */
export function parseUsStateTravelAdvisories(xml: string): TravelAdvisoryItem[] {
  const out: TravelAdvisoryItem[] = [];
  const itemRe = /<item[\s>][\s\S]*?<\/item>/gi;
  for (let m = itemRe.exec(xml); m; m = itemRe.exec(xml)) {
    const block = m[0];
    const title = cleanSingleLine(decodeEntities(readTag(block, "title") ?? ""), 200);
    if (!title) continue;
    const link = (readTag(block, "link") ?? "").trim();
    const rawDescription = readTag(block, "description") ?? "";
    const date = parseAdvisoryDate(readTag(block, "pubDate"));
    const country =
      cleanSingleLine(title.split(/\s+[-–—]\s+Level\s*[1-4]/i)[0] ?? title, 120) || title;
    const classification = classifyUsStateAdvisory(title, sanitizeAdvisoryText(rawDescription, 4_000));
    out.push(
      finalizeItem({
        id: `us-state:${slugKey(country || title || link)}`,
        source: "us-state",
        country,
        title,
        rawDescription,
        link: link || null,
        date,
        classification,
      }),
    );
  }
  return out;
}

/** 영국 FCDO 여행정보 Atom (`foreign-travel-advice.atom`) */
export function parseUkFcdoTravelAdvice(atom: string): TravelAdvisoryItem[] {
  const out: TravelAdvisoryItem[] = [];
  const entryRe = /<entry[\s>][\s\S]*?<\/entry>/gi;
  for (let m = entryRe.exec(atom); m; m = entryRe.exec(atom)) {
    const block = m[0];
    const title = cleanSingleLine(decodeEntities(readTag(block, "title") ?? ""), 200);
    if (!title) continue;
    const updated = readTag(block, "updated") ?? readTag(block, "published");
    const date = parseAdvisoryDate(updated);
    const summaryRaw = readTag(block, "summary") ?? "";
    const summaryText = sanitizeAdvisoryText(summaryRaw, 4_000);
    const linkTag = /<link\b[^>]*rel\s*=\s*"alternate"[^>]*>/i.exec(block) ?? /<link\b[^>]*>/i.exec(block);
    const link = linkTag ? readAttr(linkTag[0], "href") : null;
    const classification = classifyUkFcdoAdvice(summaryText, "");
    // Atom id 는 「url#updated」 꼴이라 업데이트마다 바뀐다 — 국가 페이지 주소로 안정 id 를 만든다
    const stableKey = slugKey(link ?? title);
    out.push(
      finalizeItem({
        id: `uk-fcdo:${stableKey}`,
        source: "uk-fcdo",
        country: title,
        title,
        rawDescription: summaryText,
        link,
        date,
        classification,
      }),
    );
  }
  return out;
}

/** 외교부 해외안전여행 「여행경보 조정」 목록 HTML */
export function parseKrMofaTravelNotices(html: string): TravelAdvisoryItem[] {
  const out: TravelAdvisoryItem[] = [];
  const rowRe = /<tr[\s>][\s\S]*?<\/tr>/gi;
  for (let m = rowRe.exec(html); m; m = rowRe.exec(html)) {
    const row = m[0];
    const linkMatch = /href="(\/bbs\/travelAlertAjmt\/(ATC\d+)\/detail)"/i.exec(row);
    if (!linkMatch) continue;
    const anchor = /<a\b[^>]*class="[^"]*btn title[^"]*"[^>]*>([\s\S]*?)<\/a>/i.exec(row);
    if (!anchor) continue;
    const anchorInner = anchor[1]!.replace(/<span\b[^>]*class="[^"]*box-tag-01[^"]*"[^>]*>[\s\S]*?<\/span>/gi, " ");
    const title = cleanSingleLine(anchorInner, 240);
    if (!title) continue;
    const tds = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) => x[1] ?? "");
    const country = tds.length > 1 ? cleanSingleLine(tds[1], 120) : "";
    const rawDate = tds.length > 0 ? cleanSingleLine(tds[tds.length - 1], 40) : "";
    const date = parseAdvisoryDate(rawDate);
    const classification = classifyKrMofaNotice(title);
    const rawId = linkMatch[2]!;
    out.push(
      finalizeItem({
        id: `kr-mofa:${rawId}`,
        source: "kr-mofa",
        country: country || title,
        title,
        rawDescription: title,
        link: linkMatch[1]!,
        date,
        classification,
      }),
    );
  }
  return out;
}

/* ── 페치 ─────────────────────────────────────────────────────── */

export type FetchTravelAdvisoryFeedsOptions = {
  fetchImpl?: typeof fetch;
  now?: number;
  timeoutMs?: number;
};

function describeSourceError(error: unknown): string {
  if (error && typeof error === "object" && "name" in error && (error as { name?: unknown }).name === "TimeoutError") {
    return "timeout";
  }
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/\s+/g, " ").slice(0, 120) || "fetch_failed";
}

async function fetchOneSource(
  def: TravelAdvisorySourceDef,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<{ items: TravelAdvisoryItem[]; error: string | null }> {
  if (!isAllowedAdvisoryUrl(def.url)) {
    return { items: [], error: "url_not_allowed" };
  }
  try {
    const res = await fetchImpl(def.url, {
      method: "GET",
      headers: {
        "User-Agent": TRAVEL_ADVISORY_USER_AGENT,
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.1",
      },
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return { items: [], error: `http_${res.status}` };
    const text = (await res.text()).slice(0, TRAVEL_ADVISORY_MAX_FEED_CHARS);
    if (def.id === "us-state") return { items: parseUsStateTravelAdvisories(text), error: null };
    if (def.id === "uk-fcdo") return { items: parseUkFcdoTravelAdvice(text), error: null };
    return { items: parseKrMofaTravelNotices(text), error: null };
  } catch (error) {
    return { items: [], error: describeSourceError(error) };
  }
}

/**
 * 공식 피드 3곳을 병렬로 읽는다. 한 곳이 실패해도 나머지는 살린다 — 실패는 statuses 에 그대로 적는다.
 * 모든 소스의 응답은 `isAllowedAdvisoryUrl` 가 허용한 호스트일 때만 부른다.
 */
export async function fetchTravelAdvisoryFeeds(
  options: FetchTravelAdvisoryFeedsOptions = {},
): Promise<TravelAdvisoryFeedResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? TRAVEL_ADVISORY_TIMEOUT_MS;
  const settled = await Promise.all(
    TRAVEL_ADVISORY_SOURCES.map(async (def) => {
      const result = await fetchOneSource(def, fetchImpl, timeoutMs);
      const status: TravelAdvisorySourceStatus = {
        id: def.id,
        nameKo: def.nameKo,
        nameEn: def.nameEn,
        url: def.url,
        ok: result.error === null,
        parsed: result.items.length,
        escalated: result.items.filter((item) => item.escalated).length,
        error: result.error,
      };
      return { items: result.items, status };
    }),
  );

  const items: TravelAdvisoryItem[] = [];
  const statuses: TravelAdvisorySourceStatus[] = [];
  const unavailableSources: TravelAdvisorySourceId[] = [];
  for (const entry of settled) {
    items.push(...entry.items);
    statuses.push(entry.status);
    if (!entry.status.ok) unavailableSources.push(entry.status.id);
  }
  return { items, statuses, unavailableSources };
}

/* ── 응답 모델 ────────────────────────────────────────────────── */

export const TRAVEL_ADVISORY_NOTE = {
  ko: "미 국무부·영국 FCDO·외교부의 공개 공식 피드만 읽습니다. 등급과 급상향 분류는 피드 문구에서 뽑은 키워드 규칙 결과이며, 공식 원문 확인을 대신하지 않습니다.",
  en: "Reads only public official feeds from the U.S. State Department, UK FCDO and Korea MOFA. Level and escalation labels are keyword rules over feed text, not a substitute for the official source.",
} as const;

export function compareAdvisoriesNewestFirst(a: TravelAdvisoryItem, b: TravelAdvisoryItem): number {
  const at = a.publishedAtMs ?? -Infinity;
  const bt = b.publishedAtMs ?? -Infinity;
  if (bt !== at) return bt - at;
  const rank = severityRank(a.severity) - severityRank(b.severity);
  if (rank !== 0) return rank;
  return a.id.localeCompare(b.id);
}

/** 같은 기관 안에서 국가를 묶을 키 — 대소문자·공백·전각 차이만 지운다 */
export function travelAdvisoryCountryKey(
  item: Pick<TravelAdvisoryItem, "source" | "country" | "id">,
): string {
  const country = (item.country ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  return `${item.source}:${country || item.id}`;
}

/** 피드가 명시한 만료 시각(validUntil·expiresAt) 중 가장 이른 시각. 없거나 해석 못 하면 null */
export function travelAdvisoryExpiryMs(item: {
  validUntil?: string | number | null;
  expiresAt?: string | number | null;
}): number | null {
  const times: number[] = [];
  for (const raw of [item.validUntil, item.expiresAt]) {
    if (raw == null) continue;
    const ms = typeof raw === "number" ? raw : Date.parse(String(raw));
    if (Number.isFinite(ms)) times.push(ms);
  }
  return times.length > 0 ? Math.min(...times) : null;
}

/**
 * 같은 기관·국가 기록 중 「최신」을 고르는 순서 — 음수면 a 가 더 최신.
 *  - 발령 시각이 있는 쪽이 없던 쪽보다 최신
 *  - 같은 시각이면 덜 급한 쪽(해제·안내)을 남긴다(경합 시 조용한 쪽)
 *  - 그래도 같으면 id 순
 */
function compareRecordPriority(a: TravelAdvisoryItem, b: TravelAdvisoryItem): number {
  const at = a.publishedAtMs;
  const bt = b.publishedAtMs;
  if (at != null && bt != null && at !== bt) return bt - at;
  if (at != null && bt == null) return -1;
  if (at == null && bt != null) return 1;
  const rank = severityRank(b.severity) - severityRank(a.severity);
  if (rank !== 0) return rank;
  return a.id.localeCompare(b.id);
}

/**
 * 「지금 유효한」 여행경보만 골라 낸다 — API 응답과 클라이언트 배너가 같은 규칙을 쓴다.
 *
 *  1) 같은 기관(source) + 같은 국가(country) 안에서 가장 최근 발령 1건만 남긴다.
 *     예전 Level 4 뒤에 같은 국가의 하향(Level 3)·해제(downgrade)·일반 안내가 오면
 *     최신 기록이 그 하향·해제·안내이므로 예전 Level 4 는 즉시 사라진다.
 *  2) 피드가 만료 시각(validUntil·expiresAt)을 명시했고 지금 지났으면 내린다.
 *  3) 발령 시각(publishedAtMs)이 없거나, 지금보다 24시간 넘게 미래거나,
 *     지금으로부터 freshnessWindowMs(기본 7일)를 넘겼으면 내린다.
 *     날짜는 피드가 준 값만 쓴다(지어내지 않는다).
 */
export function resolveActiveTravelAdvisories(
  items: readonly TravelAdvisoryItem[],
  now: number,
  options: { freshnessWindowMs?: number } = {},
): TravelAdvisoryItem[] {
  const windowMs = Math.max(0, options.freshnessWindowMs ?? TRAVEL_ADVISORY_FRESHNESS_WINDOW_MS);
  const latestByCountry = new Map<string, TravelAdvisoryItem>();
  for (const item of items) {
    const key = travelAdvisoryCountryKey(item);
    const current = latestByCountry.get(key);
    if (!current || compareRecordPriority(item, current) < 0) latestByCountry.set(key, item);
  }
  const active: TravelAdvisoryItem[] = [];
  for (const item of latestByCountry.values()) {
    const expiry = travelAdvisoryExpiryMs(item);
    if (expiry != null && expiry <= now) continue;
    const published = item.publishedAtMs;
    if (published == null || !Number.isFinite(published)) continue;
    if (published > now + TRAVEL_ADVISORY_FUTURE_SKEW_MS) continue;
    if (now - published > windowMs) continue;
    active.push(item);
  }
  return active.sort(compareAdvisoriesNewestFirst);
}

function emptySeverityCounts(): Record<TravelAdvisorySeverity, number> {
  return {
    evacuation_or_departure: 0,
    level_4_do_not_travel: 0,
    level_3_elevated: 0,
    advisory: 0,
    downgrade: 0,
  };
}

/**
 * 활성(최신·신선·미만료) 급상향 건만 최신순으로 싣는다 — 0건이면 0건이라고 그대로 적는다.
 * 해제·하향된 국가의 예전 긴급 경보와 오래된 경보는 여기서 빠진다(resolveActiveTravelAdvisories).
 * bySeverity 는 원시 파싱 분포(진단용), escalated 는 실제로 싣는 활성 급상향 건수다.
 */
export function buildTravelAdvisoryPayload(
  feeds: TravelAdvisoryFeedResult,
  now: number,
  maxItems: number = TRAVEL_ADVISORY_MAX_ITEMS,
): TravelAdvisoryPayload {
  const cap = Math.max(1, Math.min(Math.floor(maxItems), 120));
  const bySeverity = emptySeverityCounts();
  for (const item of feeds.items) bySeverity[item.severity] += 1;
  const activeItems = resolveActiveTravelAdvisories(feeds.items, now);
  const escalatedItems = activeItems.filter((item) => item.escalated);
  const okSources = feeds.statuses.filter((s) => s.ok).length;
  return {
    ok: okSources > 0,
    status: okSources > 0 ? "live" : "unavailable",
    generatedAt: new Date(now).toISOString(),
    items: escalatedItems.slice(0, cap),
    counts: {
      parsed: feeds.items.length,
      escalated: escalatedItems.length,
      bySeverity,
    },
    sources: feeds.statuses,
    unavailableSources: feeds.unavailableSources,
    maxItems: cap,
    note: { ...TRAVEL_ADVISORY_NOTE },
  };
}

export function unavailableTravelAdvisories(now: number = Date.now()): TravelAdvisoryPayload {
  return {
    ok: false,
    status: "unavailable",
    generatedAt: new Date(now).toISOString(),
    items: [],
    counts: { parsed: 0, escalated: 0, bySeverity: emptySeverityCounts() },
    sources: TRAVEL_ADVISORY_SOURCES.map((def) => ({
      id: def.id,
      nameKo: def.nameKo,
      nameEn: def.nameEn,
      url: def.url,
      ok: false,
      parsed: 0,
      escalated: 0,
      error: "unavailable",
    })),
    unavailableSources: TRAVEL_ADVISORY_SOURCES.map((def) => def.id),
    maxItems: TRAVEL_ADVISORY_MAX_ITEMS,
    note: { ...TRAVEL_ADVISORY_NOTE },
  };
}
