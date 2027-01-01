/**
 * 공식 원문 A4 자동 팝업 — 무엇을, 언제 띄울지 고르는 순수 규칙.
 *
 * 같은 A4 양식(`OfficialRecordA4Modal`) 하나로 두 갈래를 띄운다.
 *  1. 군사 하드 급보 — 국방부·군 사령부 공식 피드의 실전 작전·타격·요격·영공/해협 침범·
 *     미사일/핵 발사·긴급 동원·봉쇄·나포·교전 글만. 같은 A4 틀 안에 군사 급보 머리말과
 *     「당사자 성명 · 독립 교차확인 대기」 붉은 인장, 공식 사진·영상, 검증된 작전지역 이동을 얹는다.
 *  2. 비군사 고영향 정부 1차 원문 — OFAC 제재, BIS 수출통제, 대통령 행정명령·관세,
 *     중앙은행 긴급 성명, NDAA·핵심 법안 통과·부결, IAEA·운하 긴급 공지처럼
 *     시장·안보에 바로 걸리는 신규 원문만 엄격하게 고른다. 기존 PRIMARY 도장 양식 그대로다.
 *
 * 제외: 정례 브리핑·일상 훈련·방산 계약(`dod-contracts`)·기념식·인사·복지·순찰·정기 회의.
 * 좌표는 검증된 지명 사전(`commandOps.militaryDocLocation`)에 있을 때만 붙인다 — 지어내지 않는다.
 * 이 파일은 순수 함수만 둔다(네트워크·React 없음).
 */
import { isDodContractsItem } from "@/lib/officialDocs/commandFeeds";
import { isMilitaryDocSource, militaryDocLocation, type MilitaryDocLocation } from "@/lib/officialDocs/commandOps";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { OfficialHardFlashInfo, OfficialRecord, OfficialSourceId } from "@/lib/officialRecords";
import { issuerNameEn } from "@/lib/countryName";

/* ── 자동 팝업 운용 상수 ──────────────────────────────────────── */

/** 새 원문을 다시 받아 오는 간격 */
export const A4_AUTO_POPUP_POLL_MS = 3 * 60_000;
/** 접속 순간 이미 있던 원문이라도 이 안쪽이면 "방금 난 급보"로 본다 */
export const A4_AUTO_POPUP_FRESH_ON_CONNECT_MS = 45 * 60_000;
/** 접속 뒤 새로 도착한 원문이라도 이보다 오래된 발행 건은 띄우지 않는다 */
export const A4_AUTO_POPUP_MAX_AGE_MS = 36 * 3_600_000;
/** 한 건을 닫은 뒤 다음 자동 팝업까지 쉬는 시간 */
export const A4_AUTO_POPUP_COOLDOWN_MS = 4 * 60_000;
/** 이 접속에서 자동으로 띄우는 최대 건수 — 남발 금지 */
export const A4_AUTO_POPUP_MAX_PER_SESSION = 6;

/* ── 타입 ─────────────────────────────────────────────────────── */

export type A4AutoPopupKind = "military-hard" | "primary-government";

export type PrimaryGovernmentRule =
  | "ofac-sanctions"
  | "bis-export-control"
  | "executive-order"
  | "tariff"
  | "central-bank-emergency"
  | "ndaa-key-bill"
  | "iaea-emergency"
  | "unsc-action"
  | "canal-emergency";

export type A4AutoPopupCandidate = {
  /** 같은 문서를 두 번 띄우지 않기 위한 열쇠 */
  key: string;
  kind: A4AutoPopupKind;
  /** `OfficialRecordA4Modal`이 그대로 읽는 레코드(군사 급보면 hardFlash가 붙는다) */
  record: OfficialRecord;
  hits: string[];
  /** 발행 시각(ms). 발행일이 없으면 NaN */
  publishedAtMs: number;
};

export type MilitaryHardFlashHit = {
  kind: "military-hard";
  hits: string[];
  partyStatement: boolean;
  operationLocation: MilitaryDocLocation | null;
};

export type PrimaryGovernmentHit = {
  kind: "primary-government";
  rule: PrimaryGovernmentRule;
  hits: string[];
};

/* ── 공통 문자열 도우미 ───────────────────────────────────────── */

function clean(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function collectHits(re: RegExp, text: string, limit = 6): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  const global = new RegExp(re.source, flags);
  for (const m of text.matchAll(global)) {
    const hit = clean(m[0]).toLowerCase();
    if (!hit || seen.has(hit)) continue;
    seen.add(hit);
    out.push(hit);
    if (out.length >= limit) break;
  }
  return out;
}

function hostOf(url: string | null | undefined): string {
  try {
    return new URL(url ?? "").hostname.toLowerCase();
  } catch {
    return "";
  }
}

/* ── 군사 하드 급보 분류 ──────────────────────────────────────── */

type MilitaryView = {
  url: string;
  feed: string;
  agency: string;
  title: string;
  summary: string;
  titleKo?: string;
  summaryKo?: string;
  titleEn?: string;
  summaryEn?: string;
};

/** 동맹 국방부 호스트 — 미군 밖 국방부 공식 글도 같은 하드 급보 규칙으로 본다 */
const ALLIED_DEFENSE_HOST_RE = /(?:^|\.)(?:mod\.go\.jp|mod\.gov\.uk|ministryofdefence\.gov\.uk)$/i;
/** 기관·피드 이름이 군(국방부·사령부·함대·군종)인가 */
const DEFENSE_FEED_RE =
  /국방부|방위성|합동참모|사령부|함대|공군|해군|해병(?:대)?|해안경비대|\b(?:Ministry of Defen[cs]e|Department of (?:the )?(?:War|Defense|the Navy|the Air Force)|Armed Forces|Combatant Command|U\.S\. (?:Navy|Air Force|Army|Marine Corps|Coast Guard|[A-Z][a-z]+ Command))\b|(?:^|\s)(?:Navy|Air Force|Marine Corps|Coast Guard)\s*$/i;

/** 군 기관 공식 문서인가 — 미군 사령부(`isMilitaryDocSource`) + 동맹 국방부 피드 */
export function isDefenseOfficialDoc(view: Pick<MilitaryView, "url" | "feed" | "agency">): boolean {
  if (isMilitaryDocSource({ url: view.url, feed: view.feed, agency: view.agency })) return true;
  const host = hostOf(view.url);
  if (!host) return false;
  if (ALLIED_DEFENSE_HOST_RE.test(host)) return true;
  if (/\.(?:mil|gov|go\.jp|gov\.uk|int)$/i.test(host) && DEFENSE_FEED_RE.test(`${view.feed} ${view.agency}`)) return true;
  return false;
}

/** 정례 브리핑·기념식·인사·복지·행사·방문 — 실전 급보에서 늘 버리는 일상 소재 */
const ROUTINE_MILITARY_RE = new RegExp(
  [
    String.raw`\b(?:ceremon(?:y|ies)|change of command|assumption of command|relinquish\w*|promotion|promoted|appointed|selection board|board results|graduation|commencement|sports?|football|basketball|baseball|golf|marathon|concert|holiday|christmas|thanksgiving|halloween|toy drive|food drive|blood drive|welfare|famil(?:y|ies)|spouse|children|chaplain|chapel|religious|church|morale|wellness|health fair|fireworks|parade|festival|museum|heritage|anniversary|commemoration|memorial|retire(?:d|ment)?|farewell|welcome home|students?|school|scouting|scout|volunteer|donat(?:ed|ion)|charity|gala|picnic|barbecue|tournament|race|5k|10k|fitness|physical training|haircut|uniform|patch|insignia|book|reading|photography contest|band|music|choir|dance|movie theater|bowling|holiday party|gift|toy|hiring|job fair|recruit(?:ing|ment) event|award ceremony|honored|honor|recogniz(?:ed|es)|ribbon[ -]cutting|groundbreak\w*|open house|industry day|conference|symposium|summit|forum|seminar|workshop|panel|expo|exhibition|visits?|visited|visiting|hosted|hosts|welcomes?|celebrat\w*|kick(?:s|ed)? off|week in photos|photos? of the week|top stories|in photos|awards?|winners?|champions?|coach|athlete|player|team|port visit|goodwill visit|press briefing|daily briefing|media availability|press conference|remarks|roundtable|interview|hearing|testimony|press gaggle|gaggle|readouts?|(?:phone |video |telephone )?call with|spoke with|spoke to|spoke by phone|telephone (?:call|conversation)|phone calls?|discussed|discusses|discussing|repel(?:s|led|ling)?|fends? off|fended off|foils?|foiled|thwart(?:s|ed)?)\b`,
    String.raw`기념식|취임식|이·취임|지휘권|의장대|열병식|인사 발령|진급|임명|축하|행사|체육|스포츠|축구|야구|농구|골프|마라톤|음악회|연주회|공연|명절|크리스마스|추수감사절|복지|가족|배우자|아동|군목|예배|종교|위문|기부|자선|박람회|축제|기념|추모|은퇴|전역|환영|학생|학교|스카우트|자원봉사|헌혈|만찬|운동회|대회|시상|표창|개소식|준공식|착공|견학|방문|회의|세미나|포럼|컨퍼런스|브리핑|연설|회견|담화|인터뷰|청문회|회담|통화|논의|격퇴`,
  ].join("|"),
  "i",
);

/** 훈련·연습·기동·워게임 — 제목이 이것이면 실전 급보가 아니다(일상 훈련 제외) */
const TRAINING_TITLE_RE =
  /\b(?:exercises?|drills?|training|wargames?|war games?|maneuvers?|manoeuvres?|live[- ]fire|qualification|FOD|RIMPAC|Balikatan|Keystone|Valiant Shield|Northern Edge|Resolute Dragon|Saber Strike|Iron Fist|Cobra Gold|Talisman Sabre|Austere Challenge|Global Thunder|Global Shield|Steadfast\w*)\b|훈련|연습|기동|워게임|합동훈련|야외훈련/i;

/** 실전 하드 급보 낱말 — 작전·타격·요격·영공/해협 침범·미사일/핵 발사·긴급 동원·봉쇄·나포·교전 */
const HARD_FLASH_RE = new RegExp(
  [
    // 공격·타격·요격 (실제 교전)
    String.raw`\b(?:airstrikes?|air strikes?|kinetic strikes?|precision strikes?|targeted strikes?|lethal strikes?|lethal(?: kinetic)? strikes?|defensive strikes?|offensive strikes?|retaliatory strikes?|counter-?strikes?|strikes? (?:on|against|targeting|in response)|conduct(?:s|ed)? (?:a |an )?(?:strike|airstrike)|launch(?:ed|es|ing)? (?:a |an )?(?:strike|airstrike)|strikes? targeting)\b`,
    String.raw`\b(?:intercepts?|intercepted|interception|intercepting|shot down|shoot down|shoots down|shot down by|downed (?:a |an |multiple |several )?(?:drone|drones|missile|missiles|aircraft|UAV|UAS)|defeated (?:an? )?(?:incoming )?(?:drone|drones|missile|missiles|UAV|UAS))\b`,
    // 영공·해협 침범
    String.raw`\b(?:incursion|incursions|incurs\w*|violat(?:ed|es|ing|ion)|breach(?:ed|es|ing)?|penetrat(?:ed|es|ion)|intrud(?:ed|es|ing)|ent(?:er|ers|ered|ering))\b[^.]{0,40}\b(?:airspace|ADIZ|air defense identification zone|territorial waters|territorial seas|sovereign (?:airspace|waters))\b`,
    // 미사일·핵 발사
    String.raw`\b(?:missile launch(?:es|ed)?|launch(?:ed|es|ing)?\b[^.]{0,30}\b(?:ballistic|missile|missiles|rocket|rockets|ICBM|SLBM|submarine-launched|nuclear)\b|ballistic missile (?:launch|launched|fired)|fir(?:ed|es|ing) (?:a |an |multiple |several )?(?:ballistic |cruise |anti-ship )?(?:missile|missiles|rocket|rockets)|nuclear (?:launch|strike|detonation|test|explosion)|detonat(?:ed|es|ion) (?:a )?nuclear|ICBM launch|SLBM launch|hypersonic (?:launch|missile launch)|test launch|test-fired)\b`,
    // 긴급 동원·봉쇄·나포
    String.raw`\b(?:blockade|blockaded|blockading|maritime blockade|quarantine|emergency mobilization|mobiliz(?:e|ed|es|ation)|mobilization order|reserve call[- ]up|recall(?:ed)? to active duty|activation of (?:the )?reserve)\b`,
    String.raw`\b(?:seiz(?:e|ed|es|ure)|detain(?:ed|s|ing)?|board(?:ed|s|ing)?)\b[^.]{0,30}\b(?:vessel|tanker|ship|boat|barge|fishing boat)\b|\bhijack(?:ed|ing)?\b`,
    // 실전 공격·교전
    String.raw`\b(?:drone attack|missile attack|rocket attack|air attack|attacked|attacks? (?:on|against)|under attack|hostile fire|direct fire|incoming fire|small arms fire|explosive device|IED|suicide (?:drone|bomb|attack)|loitering munition|kamikaze drone|one[- ]way attack drone|combat operations?|combat engagement|troops in contact|engaged (?:enemy|hostile|in combat)|return(?:ed)? fire|raids? (?:on|against|targeting)|conduct(?:s|ed)? (?:a |an )?raid)\b`,
    // 한국어
    String.raw`타격|요격|공습|폭격|미사일\s*(?:발사|공격)|(?:발사|발사됐|발사한)\s*(?:미사일|탄도탄)|(?:영공|영해|ADIZ)\s*(?:침범|침입)|침범|봉쇄|긴급\s*동원|동원령|나포|억류|교전|실전\s*작전|핵\s*(?:발사|실험|폭발|공격)|피격|공격(?:받|당|했)`,
  ].join("|"),
  "i",
);

/** 나포·검문 표현 — 아래 단속 문맥이면 군사 급보에서 뺀다 */
const SEIZURE_HIT_RE =
  /\b(?:seiz(?:e|ed|es|ure)|detain(?:ed|s|ing)?|board(?:ed|s|ing)?)\b[^.]{0,30}\b(?:vessel|tanker|ship|boat|barge)\b|\bhijack(?:ed|ing)?\b|나포|억류/i;
/** 마약·밀수·불법조업 단속 문맥 — 해안경비대·해군의 법집행 보도는 실전 급보가 아니다 */
const LAW_ENFORCEMENT_SEIZURE_RE =
  /\b(?:cocaine|narcotics?|drugs?|smuggl(?:e|ed|es|ing|er|ers)|illegal fishing|iuu fishing|poaching|fisheries enforcement|contraband)\b|마약|밀수|불법\s*조업/i;

function militaryViewOfDoc(doc: PolledDoc): MilitaryView {
  return {
    url: doc.url,
    feed: doc.feed,
    agency: doc.agency,
    title: doc.title,
    summary: doc.summary,
    titleKo: doc.titleKo,
    summaryKo: doc.summaryKo,
    titleEn: doc.titleEn,
    summaryEn: doc.summaryEn,
  };
}

function militaryViewOfRecord(record: OfficialRecord): MilitaryView {
  return {
    url: record.sourceUrl,
    feed: `${record.source} ${record.agency}`,
    agency: record.agency,
    title: record.title,
    summary: record.summary,
  };
}

/**
 * 군사 하드 급보인가 — 실전 작전·타격·요격·영공/해협 침범·미사일/핵 발사·긴급 동원·봉쇄·나포·교전만.
 * 정례 브리핑·일상 훈련·방산 계약·기념식·인사·복지·순찰은 null이다.
 */
export function classifyMilitaryHardFlash(view: MilitaryView): MilitaryHardFlashHit | null {
  if (!isDefenseOfficialDoc(view)) return null;
  const title = clean(view.title);
  // 제목(원문·번역 제목)에서만 실전 동사를 본다 — 요약 한 줄의 낱말로 군사 급보를 열지 않는다
  const titleText = clean([view.title, view.titleKo, view.titleEn].filter(Boolean).join(" "));
  const body = clean([view.summary, view.summaryKo, view.summaryEn].filter(Boolean).join(" "));
  const full = `${titleText} ${body}`.trim();
  if (!full) return null;

  // 방산 계약 일일 공고·계약 수주 글은 하드 급보가 아니다
  if (isDodContractsItem(title, body) || /^(?:contracts?\s+for|계약\s*공고)\b/i.test(title)) return null;
  // 정례 브리핑·연설·회담/통화 요약·격퇴 보도·기념식 등 일상 보도 (제목 기준)
  if (ROUTINE_MILITARY_RE.test(titleText)) return null;
  // 훈련·연습·기동·워게임 (제목 기준) — 실전 급보가 아니다
  if (TRAINING_TITLE_RE.test(titleText)) return null;

  let hits = collectHits(HARD_FLASH_RE, titleText);
  if (hits.length === 0) return null;
  // 마약·밀수·불법조업 단속을 위한 나포·검문은 실전 급보가 아니다
  if (LAW_ENFORCEMENT_SEIZURE_RE.test(full)) {
    hits = hits.filter((hit) => !SEIZURE_HIT_RE.test(hit));
    if (hits.length === 0) return null;
  }

  return {
    kind: "military-hard",
    hits,
    // 군사 하드 급보는 그 작전을 한 당사자(군·국방부)가 낸 발표다 — 독립 교차확인 대기 인장
    partyStatement: true,
    operationLocation: militaryDocLocationFor(view),
  };
}

function militaryDocLocationFor(view: MilitaryView): MilitaryDocLocation | null {
  try {
    return militaryDocLocation({
      title: view.title,
      summary: view.summary,
      titleKo: view.titleKo,
      summaryKo: view.summaryKo,
      titleEn: view.titleEn,
      summaryEn: view.summaryEn,
    });
  } catch {
    return null;
  }
}

export function classifyMilitaryHardFlashDoc(doc: PolledDoc): MilitaryHardFlashHit | null {
  return classifyMilitaryHardFlash(militaryViewOfDoc(doc));
}

export function classifyMilitaryHardFlashRecord(record: OfficialRecord): MilitaryHardFlashHit | null {
  return classifyMilitaryHardFlash(militaryViewOfRecord(record));
}

/* ── 비군사 고영향 정부 1차 원문 분류 ────────────────────────── */

type PrimaryView = {
  url: string;
  sourceId?: string;
  agency: string;
  feed: string;
  title: string;
  summary: string;
  excerpt?: string;
  bisMatched?: boolean;
  issuerId?: string;
};

const OFAC_VIEW_RE = /ofac\.treasury\.gov|\bOFAC\b|Foreign Assets Control|해외자산통제/i;
const OFAC_HIT_RE =
  /\b(?:designat\w*|sanctions?|sanctioned|SDN|specially designated|blocking property|blocked property|asset freeze|freezes?|embargo(?:es)?|general license|prohibit\w*|export ban|import ban)\b|제재|지정|자산\s*동결|수출\s*금지|금수/i;
/** 지정 해제·정정·연장 절차는 새 고영향 조치가 아니다 */
const OFAC_REMOVE_RE = /\b(?:remov(?:al|e|ed|es)|delist\w*|unblock\w*|lifting|lifted|termination|technical correction)\b|해제|말소|정정/i;

const BIS_VIEW_RE = /Industry and Security|산업안보|\bBIS\b|Bureau of Industry and Security/i;
const BIS_ROUTINE_RE = /\b(?:information collection|paperwork reduction)\b/i;
const BIS_HIT_RE =
  /\b(?:entity list|export (?:controls?|administration regulations?|licensing|restrictions?)|EAR|commerce control list|semiconductors?|advanced computing|quantum|foreign direct product|military end[- ]users?|denied persons?(?: list)?|unverified list|outbound investment)\b|수출\s*통제|엔티티\s*리스트|반도체|첨단\s*컴퓨팅/i;

const PRESIDENTIAL_CONTEXT_RE =
  /whitehouse\.gov|ustr\.gov|\b(?:white house|executive office of the president|president(?:ial)?|proclamation|memorandum|U\.S\. Trade Representative|USTR)\b|백악관|대통령|무역대표부/i;
const EO_HIT_RE = /\bexecutive orders?\b|행정명령/i;
const EO_SUBSTANCE_RE =
  /\b(?:sanctions?|tariffs?|trade|export|import|foreign|border|national security|national emergency|defense|military|armed forces|energy|critical minerals?|semiconductors?|china|russia|iran|venezuela|terror\w*|cyber|nuclear|arms|mobiliz\w*|emergency|war|hostilities|ieepa|international emergency economic powers|outbound investment)\b|제재|관세|수출|수입|국가안보|비상사태|방위|군사|핵/i;
const CEREMONIAL_RE =
  /\b(?:national (?:day|week|month|flag day|sheriffs? day)|thanksgiving|memorial day|veterans day|independence day|holiday|awareness (?:month|day|week)|birthday|anniversary|commemorat\w*|honoring)\b|기념일|국경일|추수감사절/i;
const TARIFF_HIT_RE =
  /\b(?:tariffs?|section 232|section 301|ieepa|import duties|customs duties|trade act|trade expansion act|adjustment of imports|quantitative restrictions?)\b|관세|무역법|수입\s*금지/i;

const CENTRAL_BANK_RE =
  /federalreserve\.gov|ecb\.europa\.eu|boj\.or\.jp|\b(?:Federal Reserve|European Central Bank|ECB|Bank of Japan|BOJ)\b|연준|유럽중앙은행|일본은행|중앙은행/i;
const CENTRAL_BANK_EMERGENCY_RE =
  /\b(?:emergency|unscheduled|inter[- ]?meeting|surprise (?:rate|cut|hike)|emergency rate|emergency meeting|emergency lending|lender of last resort|swap line|crisis)\b|긴급|임시\s*(?:회의|성명)|회의\s*외|깜짝/i;

const IAEA_VIEW_RE = /iaea\.org|\bIAEA\b|International Atomic Energy|국제원자력기구/i;
/**
 * IAEA 핵 긴급 공지 — 핵시설 피격·비상 전력 상실·방사능 누출·사찰 거부·핵무기급 같은 비상 사유만.
 * 정례 사찰 보고·이사회 결의·일반 보고서의 `nuclear facilities`·`enrichment` 언급은 띄우지 않는다.
 */
const IAEA_HIT_RE = new RegExp(
  [
    String.raw`\b(?:emergency|alert|alarm|incident|damage[sd]?|attack(?:ed|s|ing)?|strikes?|shelling|bombard\w*|drone|power (?:loss|outage|cut|failure)|off[- ]site power|blackout|explosion|radioactive|leak|zaporizh\w*)\b`,
    String.raw`\b(?:inspectors? (?:denied|barred|expelled|blocked)|safeguards? (?:violation|non-?compliance|breach|concerns?)|access (?:denied|refused|blocked)|weapon[- ]grade|military (?:activity|use|equipment)|undeclared (?:nuclear )?(?:material|facilit(?:y|ies)|site))\b`,
    String.raw`긴급|비상|경보|방사능|누출|손상|파손|피격|공격|폭격|포격|드론|정전|전력\s*(?:상실|차단|중단)|사찰\s*(?:거부|차단|금지|방해)|핵무기급|무기급\s*농축`,
  ].join("|"),
  "i",
);

const UNSC_VIEW_RE = /un\.org\/securitycouncil|\bSecurity Council\b|\bUNSC\b|안보리/i;
/**
 * 안보리 사건 — 결의 채택·부결, 거부권 행사, 제재·무기금수 채택, 긴급회의 소집, 휴전 결의 표결만.
 * 인도적 상황 정례 브리핑·`humanitarian`·`resolution` 단순 언급·전문가 패널 소식은 띄우지 않는다.
 */
const UNSC_HIT_RE = new RegExp(
  [
    String.raw`\b(?:adopt(?:ed|s|ing)?|pass(?:ed|es|ing)?|approv(?:ed|es|ing)?)\b[^.]{0,40}\bresolution\b`,
    String.raw`\bveto(?:ed|es)\b|\b(?:casts?|cast|using|used|wields?|wielded|exercis(?:e|es|ed))\s+(?:a\s+|its\s+|the\s+)?veto\b`,
    String.raw`\b(?:impose[sd]?|adopt(?:ed|s|ing)?|renew(?:ed|s|ing)?|extend(?:ed|s|ing)?|tighten(?:ed|s|ing)?|ease[sd]?|lift(?:ed|s|ing)?)\s+(?:new\s+|further\s+|targeted\s+|additional\s+|sectoral\s+|international\s+){0,2}(?:arms\s+)?(?:sanctions?|embargo)\b`,
    String.raw`\bsanctions?\s+(?:imposed|adopted|renewed|extended|tightened|eased|lifted)\b`,
    String.raw`\b(?:emergency|urgent|extraordinary|special)\s+(?:meeting|session|consultations?|debate|briefing)\b`,
    String.raw`\b(?:ceasefire|truce)\s+(?:resolution|vote|demand)\b|\bvote[sd]?\s+on\s+(?:a\s+|the\s+)?(?:draft\s+)?resolution\b`,
    String.raw`결의\s*(?:채택|통과|부결)|결의안\s*(?:채택|통과|부결|표결)|거부권\s*(?:행사|남발)|제재\s*(?:채택|부과|연장|강화|결의)|긴급\s*(?:회의|소집|세션)|휴전\s*결의|규탄\s*결의`,
  ].join("|"),
  "i",
);

const CONGRESS_VIEW_RE = /congress\.gov|\bU\.S\. Congress\b|미\s*의회/i;
const BILL_PASSED_RE =
  /\b(?:passed|signed (?:by the president|into law)|became (?:a )?public law|public law|vetoed|failed|rejected|overrode|override)\b|가결|통과|서명|부결/i;
const BILL_INTRODUCED_ONLY_RE = /\bStatus:\s*(?:Introduced|Amended)\b/i;
const BILL_ANCHOR_RE =
  /\b(?:NDAA|National Defense Authorization Act|defense authorization|defense appropriations|sanctions?|export controls?|tariffs?|foreign military|Ukraine|Israel|Taiwan|nuclear|border security)\b|국방\s*수권|국방비|제재|수출\s*통제|관세/i;

const CANAL_RE = /\b(?:Suez|Panama)\s+Canal\b|수에즈\s*운하|파나마\s*운하/i;
const CANAL_EVENT_RE =
  /\b(?:closed|closure|suspended|suspension|blocked|blockage|disrupt\w*|halt\w*|stoppage|emergency|restricted|restriction|transit (?:halt|ban|suspension)|collision|grounding|stranded)\b|운항\s*중단|폐쇄|봉쇄|긴급|좌초|충돌/i;
/** 운하 당국(수에즈운하청·파나마운하청) — 다른 기관 문서가 본문에 운하를 언급한 것만으로는 띄우지 않는다 */
const CANAL_AUTHORITY_HOST_RE = /(?:^|\.)(?:suezcanal\.gov\.eg|pancanal\.com|panamacanalauthority\.com)$/i;
const CANAL_AUTHORITY_NAME_RE =
  /\b(?:Suez|Panama)\s+Canal\s+Authority\b|\bCanal\s+Authority\b|수에즈\s*운하청|파나마\s*운하청|운하\s*당국|운하청/i;

function isCanalAuthorityIssuer(view: Pick<PrimaryView, "url" | "agency" | "feed">): boolean {
  const host = hostOf(view.url);
  if (host && CANAL_AUTHORITY_HOST_RE.test(host)) return true;
  return CANAL_AUTHORITY_NAME_RE.test(`${view.agency} ${view.feed}`);
}

function primaryViewOfDoc(doc: PolledDoc): PrimaryView {
  return {
    url: doc.url,
    sourceId: undefined,
    agency: doc.agency ?? "",
    feed: doc.feed ?? "",
    title: doc.title ?? "",
    summary: doc.summary ?? "",
    excerpt: "",
    bisMatched: undefined,
    issuerId: doc.issuerId,
  };
}

function primaryViewOfRecord(record: OfficialRecord): PrimaryView {
  return {
    url: record.sourceUrl,
    sourceId: record.sourceId,
    agency: record.agency,
    feed: record.source,
    title: record.title,
    summary: record.summary,
    excerpt: record.excerpt,
    bisMatched: record.bisExportControl?.matched,
  };
}

/**
 * 비군사 고영향 정부 1차 원문인가 — OFAC 제재·BIS 수출통제·대통령 행정명령/관세·
 * 중앙은행 긴급 성명·NDAA/핵심 법안 통과·부결·IAEA/운하 긴급 공지만. 나머지는 null.
 */
export function classifyPrimaryGovernment(view: PrimaryView & { isDefense?: boolean }): PrimaryGovernmentHit | null {
  // 군사 문서는 군사 분기에서만 다룬다(중복 금지)
  if (view.isDefense) return null;
  const title = clean(view.title);
  const body = clean([view.summary, view.excerpt].filter(Boolean).join(" "));
  const full = `${title} ${body}`.trim();
  if (!full) return null;

  // 방산 계약 일일 공고는 제외
  if (view.sourceId === "dod-contracts" || isDodContractsItem(title, body) || /^contracts?\s+for\s+/i.test(title)) {
    return null;
  }

  const agencyFeed = `${view.agency} ${view.feed}`;

  // 1) OFAC 제재 — 지정·동결·금수. 해제·정정은 뺀다.
  if (
    view.sourceId === "ofac" ||
    OFAC_VIEW_RE.test(`${view.url} ${agencyFeed}`)
  ) {
    if (OFAC_HIT_RE.test(full) && !OFAC_REMOVE_RE.test(title)) {
      const hits = collectHits(OFAC_HIT_RE, full).slice(0, 4);
      return { kind: "primary-government", rule: "ofac-sanctions", hits: hits.length ? hits : ["ofac"] };
    }
  }

  // 2) BIS 수출통제 (Entity List·EAR·반도체·첨단컴퓨팅)
  if (view.bisMatched === true) {
    const hits = collectHits(BIS_HIT_RE, full).slice(0, 4);
    return { kind: "primary-government", rule: "bis-export-control", hits: hits.length ? hits : ["bis-export-control"] };
  }
  if (
    (view.sourceId === "federal-register" || /federalregister\.gov|bis\.doc\.gov/i.test(view.url) || BIS_VIEW_RE.test(agencyFeed)) &&
    BIS_VIEW_RE.test(agencyFeed) &&
    BIS_HIT_RE.test(full) &&
    !BIS_ROUTINE_RE.test(full)
  ) {
    const hits = collectHits(BIS_HIT_RE, full).slice(0, 4);
    return { kind: "primary-government", rule: "bis-export-control", hits };
  }

  // 3) 대통령 행정명령 / 관세
  if (EO_HIT_RE.test(full) && EO_SUBSTANCE_RE.test(full) && !CEREMONIAL_RE.test(title)) {
    const hits = collectHits(EO_HIT_RE, full).slice(0, 4);
    return { kind: "primary-government", rule: "executive-order", hits };
  }
  if (
    TARIFF_HIT_RE.test(title) &&
    (PRESIDENTIAL_CONTEXT_RE.test(`${view.url} ${agencyFeed} ${title}`) || /\bproclamation\b/i.test(title)) &&
    !CEREMONIAL_RE.test(title) &&
    !/\b(?:information collection|paperwork reduction|comment request)\b/i.test(title)
  ) {
    const hits = collectHits(TARIFF_HIT_RE, title).slice(0, 4);
    return { kind: "primary-government", rule: "tariff", hits };
  }

  // 4) 중앙은행 긴급 성명 — 정기 회의·연설은 뺀다
  if (CENTRAL_BANK_RE.test(`${view.url} ${agencyFeed}`) && CENTRAL_BANK_EMERGENCY_RE.test(full)) {
    const hits = collectHits(CENTRAL_BANK_EMERGENCY_RE, full).slice(0, 4);
    return { kind: "primary-government", rule: "central-bank-emergency", hits };
  }

  // 5) IAEA 핵 긴급 공지
  if (
    view.sourceId === "iaea" ||
    IAEA_VIEW_RE.test(`${view.url} ${agencyFeed}`)
  ) {
    if (IAEA_HIT_RE.test(full)) {
      const hits = collectHits(IAEA_HIT_RE, full).slice(0, 4);
      return { kind: "primary-government", rule: "iaea-emergency", hits };
    }
  }

  // 6) UN 안보리 제재·결의·휴전
  if ((view.sourceId === "unsc" || UNSC_VIEW_RE.test(`${view.url} ${agencyFeed}`)) && UNSC_HIT_RE.test(full)) {
    const hits = collectHits(UNSC_HIT_RE, full).slice(0, 4);
    return { kind: "primary-government", rule: "unsc-action", hits };
  }

  // 7) NDAA·핵심 법안 통과·부결 (상정·수정만 된 단계는 뺀다)
  if (CONGRESS_VIEW_RE.test(`${view.url} ${agencyFeed}`)) {
    const passedStatus = /\bStatus:\s*(?:Passed|Signed|Failed)\b/i.test(full);
    const statusOnlyIntro = BILL_INTRODUCED_ONLY_RE.test(full) && !passedStatus;
    if (!statusOnlyIntro && BILL_PASSED_RE.test(full) && BILL_ANCHOR_RE.test(title)) {
      const hits = collectHits(BILL_ANCHOR_RE, title).slice(0, 4);
      return { kind: "primary-government", rule: "ndaa-key-bill", hits };
    }
  }

  // 8) 수에즈·파나마 운하 긴급 공지 — 운하 당국이 낸 원문만
  if (
    isCanalAuthorityIssuer(view) &&
    CANAL_RE.test(`${full} ${view.agency} ${view.feed}`) &&
    CANAL_EVENT_RE.test(full)
  ) {
    const hits = collectHits(CANAL_EVENT_RE, full).slice(0, 4);
    return { kind: "primary-government", rule: "canal-emergency", hits };
  }

  return null;
}

export function classifyPrimaryGovernmentDoc(doc: PolledDoc): PrimaryGovernmentHit | null {
  const view = primaryViewOfDoc(doc);
  return classifyPrimaryGovernment({
    ...view,
    isDefense: isDefenseOfficialDoc({ url: doc.url, feed: doc.feed, agency: doc.agency }),
  });
}

export function classifyPrimaryGovernmentRecord(record: OfficialRecord): PrimaryGovernmentHit | null {
  if (record.sourceId === "dod") return null;
  const view = primaryViewOfRecord(record);
  return classifyPrimaryGovernment({
    ...view,
    isDefense:
      record.sourceId === "dod-contracts" ||
      isDefenseOfficialDoc({ url: record.sourceUrl, feed: `${record.source} ${record.agency}`, agency: record.agency }),
  });
}

/* ── PolledDoc → A4 레코드 ────────────────────────────────────── */

function sourceIdForDoc(doc: PolledDoc, military: boolean): OfficialSourceId {
  if (military) return "dod";
  const host = hostOf(doc.url);
  const blob = `${doc.url} ${doc.feed ?? ""} ${doc.agency ?? ""}`;
  if (OFAC_VIEW_RE.test(blob)) return "ofac";
  if (IAEA_VIEW_RE.test(blob) || doc.issuerId === "iaea") return "iaea";
  if (UNSC_VIEW_RE.test(blob) || (doc.issuerId === "un" && /security council|안보리/i.test(blob))) return "unsc";
  if (/federalregister\.gov$/.test(host)) return "federal-register";
  return "official";
}

/**
 * `/api/official-docs`의 문서 한 건을 `OfficialRecordA4Modal`이 읽는 레코드로 옮긴다.
 * 제목·요약·원문 주소는 발행처가 준 그대로다(지어내지 않는다).
 */
export function polledDocToOfficialRecord(
  doc: PolledDoc,
  hardFlash?: OfficialHardFlashInfo,
): OfficialRecord {
  const title = clean(doc.title);
  const summary = clean(doc.summary);
  const agency = clean(doc.agency) || clean(doc.feed) || issuerNameEn(doc.issuerId || "us");
  const source = clean(doc.feed) || agency;
  return {
    id: `docs:${doc.id}`,
    docNumber: doc.id,
    agency,
    source,
    sourceId: sourceIdForDoc(doc, Boolean(hardFlash)),
    publishedAt: doc.publishedAt ?? "",
    tier: 1,
    importanceTier: 1,
    title,
    summary,
    // 발행처 피드의 요약문을 이미 `summary`로 싣는다 — 같은 글을 원문 발췌 칸에 두 번 쓰지 않는다
    excerpt: "",
    sourceUrl: doc.url,
    countries: [],
    matchedKeywords: hardFlash?.hits ? hardFlash.hits.slice(0, 4) : [],
    ...(doc.mediaUrl
      ? {
          mediaUrl: doc.mediaUrl,
          mediaType: doc.mediaType === "video" ? ("video" as const) : ("image" as const),
          ...(doc.mediaThumbUrl ? { mediaThumbUrl: doc.mediaThumbUrl } : {}),
        }
      : {}),
    ...(hardFlash ? { hardFlash } : {}),
  };
}

/* ── 후보 만들기·중복 열쇠 ────────────────────────────────────── */

function normalizeUrlKey(url: string | null | undefined): string {
  const raw = (url ?? "").trim();
  if (!raw) return "";
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const path = u.pathname.replace(/\/+$/, "");
    return `${host}${path}${u.search}`.toLowerCase();
  } catch {
    return raw.split("#")[0]!.split("?")[0]!.replace(/\/+$/, "").toLowerCase();
  }
}

function normalizeTitleKey(title: string): string {
  return clean(title)
    .toLowerCase()
    .replace(/[^a-z0-9\uac00-\ud7a3]+/g, "");
}

/** 같은 문서를 두 번 띄우지 않기 위한 열쇠 — 정규화한 원문 주소(없으면 id) */
export function a4PopupKeyOf(record: Pick<OfficialRecord, "id" | "sourceUrl">): string {
  const url = normalizeUrlKey(record.sourceUrl);
  return url ? `url:${url}` : `id:${record.id}`;
}

function publishedMsOf(value: string | null | undefined): number {
  const ms = Date.parse(value ?? "");
  return Number.isFinite(ms) ? ms : Number.NaN;
}

/**
 * 두 원문 목록(`/api/official-records`·`/api/official-docs`)에서 자동 팝업 후보를 고른다.
 * 군사 하드 급보 → 비군사 고영향 원문 순, 같은 갈래에서는 최신 발행 순.
 * 같은 URL·같은 제목은 한 번만 남긴다.
 */
export function collectA4AutoPopupCandidates(input: {
  records?: readonly OfficialRecord[];
  docs?: readonly PolledDoc[];
}): A4AutoPopupCandidate[] {
  const out: A4AutoPopupCandidate[] = [];
  const seenKeys = new Set<string>();
  const seenTitles = new Set<string>();

  const push = (record: OfficialRecord, kind: A4AutoPopupKind, hits: string[]) => {
    const key = a4PopupKeyOf(record);
    if (!key || seenKeys.has(key)) return;
    const titleKey = normalizeTitleKey(record.title);
    if (titleKey.length >= 16) {
      if (seenTitles.has(titleKey)) return;
      seenTitles.add(titleKey);
    }
    seenKeys.add(key);
    out.push({
      key,
      kind,
      record,
      hits,
      publishedAtMs: publishedMsOf(record.publishedAt),
    });
  };

  // 1) 군사 하드 급보 — 사령부·국방부 피드(사진·영상·작전지역 좌표 포함)
  for (const doc of input.docs ?? []) {
    const cls = classifyMilitaryHardFlashDoc(doc);
    if (!cls) continue;
    const hardFlash: OfficialHardFlashInfo = {
      kind: "military-hard",
      partyStatement: cls.partyStatement,
      hits: cls.hits,
      ...(cls.operationLocation ? { operationLocation: cls.operationLocation } : {}),
    };
    push(polledDocToOfficialRecord(doc, hardFlash), "military-hard", cls.hits);
  }

  // 2) /api/official-records — 도드는 하드 급보만, 계약 공고는 제외, 나머지는 비군사 고영향 분류
  for (const record of input.records ?? []) {
    if (record.sourceId === "dod-contracts") continue;
    if (record.sourceId === "dod") {
      const cls = classifyMilitaryHardFlashRecord(record);
      if (!cls) continue;
      const hardFlash: OfficialHardFlashInfo = {
        kind: "military-hard",
        partyStatement: cls.partyStatement,
        hits: cls.hits,
        ...(cls.operationLocation ? { operationLocation: cls.operationLocation } : {}),
      };
      push({ ...record, hardFlash }, "military-hard", cls.hits);
      continue;
    }
    const cls = classifyPrimaryGovernmentRecord(record);
    if (cls) push(record, "primary-government", cls.hits);
  }

  // 3) 비군사 고영향 공식 문서(백악관·연준·의회·IAEA·연방관보 등)
  for (const doc of input.docs ?? []) {
    const cls = classifyPrimaryGovernmentDoc(doc);
    if (!cls) continue;
    push(polledDocToOfficialRecord(doc), "primary-government", cls.hits);
  }

  out.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "military-hard" ? -1 : 1;
    const at = Number.isFinite(a.publishedAtMs) ? a.publishedAtMs : 0;
    const bt = Number.isFinite(b.publishedAtMs) ? b.publishedAtMs : 0;
    return bt - at;
  });
  return out;
}

/** 접속 직후·새 도착 건이 지금 띄워도 될 만큼 최신인가 */
export function isA4CandidateFreshEnough(
  candidate: Pick<A4AutoPopupCandidate, "publishedAtMs">,
  now: number,
  maxAgeMs: number,
  opts: { allowUndated?: boolean } = {},
): boolean {
  if (!Number.isFinite(candidate.publishedAtMs)) return Boolean(opts.allowUndated);
  const age = now - candidate.publishedAtMs;
  // 미래 시각(시계 오차)은 10분까지만 허용
  if (age < -10 * 60_000) return false;
  return age <= maxAgeMs;
}

/* ── 이미 본 문서 ID 재노출 방지 ──────────────────────────────── */

const claimedKeys = new Set<string>();

/** 처음 보는 팝업 열쇠면 true — 이미 본(ID·URL)이면 false */
export function claimA4AutoPopup(key: string): boolean {
  if (!key || claimedKeys.has(key)) return false;
  claimedKeys.add(key);
  return true;
}

export function wasA4AutoPopupClaimed(key: string): boolean {
  return Boolean(key) && claimedKeys.has(key);
}

/** 테스트 전용 */
export function resetA4AutoPopupClaimsForTests(): void {
  claimedKeys.clear();
}
