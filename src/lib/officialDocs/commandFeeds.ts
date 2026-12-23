import type { DocCandidate } from "@/lib/officialDocs/feed";
import { weightOf } from "@/lib/officialDocs/classify";
import { decodeHtmlEntities } from "@/lib/htmlEntities";

/**
 * 미군 전투사령부·군종·국방부 일일 방산 계약 피드의 관련성·노이즈 게이트.
 *
 * 사령부 뉴스 피드는 기념식·의장대·인사 발령·스포츠·복지·지역 행사 글이 대부분이다.
 * 여기서는 작전·전개·훈련·타격·요격·자산 이동·방산 계약 수주에 닿는 글만 통과시킨다.
 * DoD Contracts(ContentType=400)는 일일 계약 공고라 금액·상장 방산주 이름을 함께 읽는다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·React 없음).
 */

export type CommandFeedFilter = "military-ops" | "dod-contracts" | "public-briefings";

/** 작전·전개·타격·요격·자산 이동에 닿는 말 */
const OPS_RE = new RegExp(
  [
    String.raw`\b(?:operations?|operational|deploy(?:ed|s|ing|ment)?|exercises?|drills?|strikes?|airstrikes?|air strikes?|kinetic strikes?|lethal(?: kinetic)? strikes?|interdict(?:ed|s|ion)?|intercept(?:ed|s|ion)?|patrols?|patrolled|sorties?|missiles?|launch(?:ed|es|ing)?|bomb(?:ed|ing|s)?|bombardment|raids?|seiz(?:e|ed|es|ure)|boarding|counter(?:ed|ing)?|defen[cs]e|force posture|forward deployed|forward presence|rotation|transit|passage|freedom of navigation|flyovers?|reconnaissance|ISR|drones?|UAS|UAV|air defense|missile defense|cyber(?:attack|attack|war|operation|exercise|defense|security)?|strike group|carrier|warships?|submarines?|fighters?|bombers?|troops?|soldiers?|sailors?|airmen|guardsmen|guardians|task force|coalition|allied|partnership|training|live[- ]fire|firing|test launch|weapons?|munitions?|attack(?:ed|s)?|target(?:ed|ing)?|destroy(?:ed|s)?|killed|eliminated|engag(?:ed|ement)|assault|amphibious|maritime|airspace|ADIZ|incursion|buildup|surge|mobiliz(?:e|ed|ation)|readiness|combat|contingency|crisis response|humanitarian assistance|disaster relief|evacuat(?:e|ed|ion)|MEDEVAC|search and rescue|drug|narcotics?|narco|smuggling|cocaine|fentanyl|weapons shipment|arms shipment|blockade|quarantine|VBSS|mines?|countermine|EOD|special operations|SOF|intelligence|surveillance|satellites?|orbital|ASAT|GPS|early warning|hypersonic|nuclear|ICBM|strategic deterrence|global thunder|global shield|cyber flag|cyber guard|lock[ -]?shield|contracts?|contract award|award(?:ed|s)?|procurement|bomber task force|BTF|air wing|expeditionary|port visit|naval fleet|fleet|squadron|security cooperation|foreign military sale|arms sale|wargame|maneuver|maneuvers?|warfare|airstrike|drill|missile launch|flight|airdrop|airlift|refueling|tanker|transport|logistics over[- ]the[- ]shore|beach landing|strait|corridor|blockade|seizure|evacuation|embassy|airfield|runway|base defense|force protection)\b`,
    // 한국어
    String.raw`작전|전개|배치|훈련|기동|타격|요격|공습|폭격|발사|미사일|순찰|초계|기지|항모|항공모함|전투기|폭격기|전함|구축함|잠수함|함대|병력|파병|철수|방산|계약|수주|무기|탄약|방공|사이버|우주|위성|궤도|조기경보|핵|전략|억제|연합|동맹|해협|통항|항행|나포|억류|구조|대피|지원|급성|전투`,
  ].join("|"),
  "i",
);

/** 잡음이 어려도 이것이 있으면 작전 글로 본다(예: "Exercise … during a ceremony") */
const STRONG_OPS_RE =
  /\b(?:airstrikes?|air strikes?|kinetic strikes?|lethal(?: kinetic)? strikes?|strikes? targeting|deploy(?:ed|ment|s|ing)?|exercises?|interdict(?:ed|ion)|intercept(?:ed|ion)|seiz(?:e|ed|ure)|missile launch|test launch|patrols?|sorties?|raids?|combat(?: operation)?|live[ -]fire|contracts? for|contract award|strike group|bomber task force|wargame|maneuvers?)\b|작전|전개|배치|훈련|타격|요격|발사|나포|방산\s*계약|수주/i;

/** 기념식·의장대·인사 발령·스포츠·복지·지역 행사 — 일상 보도 */
const NOISE_RE = new RegExp(
  [
    String.raw`\b(?:ceremon(?:y|ies)|change of command|assumption of command|relinquish\w*|promotion|promoted|appointed|selection board|board results|graduation|commencement|sports?|football|basketball|baseball|golf|marathon|concert|holiday|christmas|thanksgiving|halloween|toy drive|food drive|blood drive|welfare|famil(?:y|ies)|spouse|children|chaplain|chapel|religious|church|morale|wellness|health fair|fireworks|parade|festival|museum|heritage|anniversary|commemoration|memorial|retire(?:d|ment)?|farewell|welcome home|students?|school|scouting|scout|volunteer|donat(?:ed|ion)|charity|gala|picnic|barbecue|tournament|race|5k|10k|fitness|physical training|haircut|uniform|patch|insignia|book|reading|photography contest|band|music|choir|dance|movie theater|bowling|holiday party|gift|toy|hiring|job fair|recruit(?:ing|ment) event|award ceremony|honored|honor|recogniz(?:ed|es)|ribbon[ -]cutting|groundbreak\w*|open house|industry day|conference|symposium|summit|forum|seminar|workshop|panel|expo|exhibition|visits?|visited|visiting|hosted|hosts|welcomes?|celebrat\w*|kick(?:s|ed)? off|week in photos|photos? of the week|top stories|in photos|awards?|winners?|champions?|coach|athlete|player|team)\b`,
    // 한국어
    String.raw`기념식|취임식|이·취임|지휘권|의장대|열병식|인사 발령|진급|임명|축하|행사|체육|스포츠|축구|야구|농구|골프|마라톤|음악회|연주회|공연|명절|크리스마스|추수감사절|복지|가족|배우자|아동|군목|예배|종교|위문|기부|자선|박람회|축제|기념|추모|은퇴|전역|환영|학생|학교|스카우트|자원봉사|헌혈|만찬|운동회|대회|시상|표창|개소식|준공식|착공|견학|방문|회의|세미나|포럼|컨퍼런스|박람회|채용|모집`,
  ].join("|"),
  "i",
);

function plain(text: string): string {
  return decodeHtmlEntities(text ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 작전·전개·타격·요격·자산 이동·방산 계약 수주에 닿는 글인가. 일상 보도는 버린다. */
export function militaryOpsRelevant(title: string, summary = ""): boolean {
  const text = plain(`${title ?? ""} ${summary ?? ""}`);
  if (!text) return false;
  if (!OPS_RE.test(text)) return false;
  if (NOISE_RE.test(text) && !STRONG_OPS_RE.test(text)) return false;
  return true;
}

/** 일일 방산 계약 공고인가 — 제목("Contracts for Dec. 18, 2026")이나 본문의 계약 공고 표현 */
export function isDodContractsItem(title: string, summary = ""): boolean {
  const text = plain(`${title ?? ""} ${summary ?? ""}`);
  return /\bcontracts?\s+for\s+[A-Z][a-z]{2,8}\.?\s+\d{1,2},?\s+\d{4}/i.test(text) || /\b(?:department of war|department of defense|dod|pentagon)\b[^.]{0,80}\bcontracts?\b/i.test(text);
}

/** 국방부·국무부·백악관 대변인 브리핑·성명·연설에 닿는 말 */
const PUBLIC_BRIEFING_RE = new RegExp(
  [
    String.raw`\b(?:briefing|press briefing|press secretary|spokesperson|spokesman|spokeswoman|press gaggle|gaggle|press conference|press availability|remarks|statement|address|transcript|daily press|white house press|readout|meeting with|call with|spoke with|sanctions?|export controls?|tariffs?|trade (?:deal|agreement)|defen[cs]e|military|national security|security|nuclear|war|ceasefire|peace|strikes?|missiles?|troops?|foreign policy|diplomatic|diplomacy|treaty|summit|alliance|NATO|Ukraine|China|Taiwan|Iran|Israel|Gaza|Venezuela|Russia|North Korea|DPRK|Indo-Pacific|Middle East|Red Sea|Hormuz|arms|weapons?|border|migration|energy)\b`,
    String.raw`브리핑|대변인|성명|연설|회견|담화|국무부|국방부|백악관|제재|수출통제|관세|통상|안보|국방|군사|핵|전쟁|휴전|평화|미사일|병력|외교|정상회담|조약|동맹|우크라이나|중국|대만|이란|이스라엘|가자|베네수엘라|러시아|북한|인도태평양|중동|홍해|호르무즈|무기|국경|이민|에너지`,
  ].join("|"),
  "i",
);

/** 브리핑인데도 이것이 있으면 일상 소식으로 보고 버린다(단, 브리핑·성명 자체 낱말이 있으면 남긴다) */
const BRIEFING_KEEP_RE = /\b(?:briefing|press secretary|spokesperson|spokesman|spokeswoman|gaggle|press conference|transcript|statement|readout|remarks|address)\b|브리핑|대변인|성명|연설|회견|담화/i;

/** 미 국방부·국무부·백악관 대변인 브리핑·성명 글인가 */
export function publicBriefingRelevant(title: string, summary = ""): boolean {
  const text = plain(`${title ?? ""} ${summary ?? ""}`);
  if (!text) return false;
  if (militaryOpsRelevant(title, summary)) return true;
  if (!PUBLIC_BRIEFING_RE.test(text)) return false;
  if (NOISE_RE.test(text) && !BRIEFING_KEEP_RE.test(text)) return false;
  return true;
}

/** 상장 방산주 — 회사 이름 또는 티커가 글에 나오면 연결한다. */
const DEFENSE_TICKER_RULES: ReadonlyArray<{ ticker: string; re: RegExp }> = [
  { ticker: "LMT", re: /\bLockheed Martin\b|\bLMT\b/ },
  { ticker: "RTX", re: /\bRaytheon\b|\bPratt\s*&\s*Whitney\b|\bCollins Aerospace\b|\bRTX\b/ },
  { ticker: "NOC", re: /\bNorthrop Grumman\b|\bNOC\b/ },
  { ticker: "GD", re: /\bGeneral Dynamics\b|\bGD\b/ },
  { ticker: "BA", re: /\bBoeing\b|\bBA\b/ },
  { ticker: "HII", re: /\bHuntington Ingalls\b|\bHII\b/ },
  { ticker: "LHX", re: /\bL3Harris\b|\bL3 Harris\b|\bLHX\b/ },
  { ticker: "TXT", re: /\bTextron\b|\bTXT\b/ },
  { ticker: "LDOS", re: /\bLeidos\b|\bLDOS\b/ },
  { ticker: "BAH", re: /\bBooz Allen\b|\bBAH\b/ },
  { ticker: "CACI", re: /\bCACI\b/ },
  { ticker: "SAIC", re: /\bSAIC\b/ },
  { ticker: "KTOS", re: /\bKratos\b|\bKTOS\b/ },
  { ticker: "AVAV", re: /\bAeroVironment\b|\bAVAV\b/ },
  { ticker: "RKLB", re: /\bRocket Lab\b|\bRKLB\b/ },
  { ticker: "PLTR", re: /\bPalantir\b|\bPLTR\b/ },
  { ticker: "BAESY", re: /\bBAE Systems\b/ },
];

/**
 * 대소문자를 가리지 않는 판 — USAspending 수주사 이름은 「LOCKHEED MARTIN CORPORATION」처럼
 * 전부 대문자로 온다. war.gov 공고문 같은 대소문자 혼용 문장과 똑같이 읽으려고 규칙마다 i 플래그를 붙인다.
 */
const DEFENSE_TICKER_RULES_CI: ReadonlyArray<{ ticker: string; re: RegExp }> = DEFENSE_TICKER_RULES.map(
  (rule) => ({ ticker: rule.ticker, re: new RegExp(rule.re.source, rule.re.flags.includes("i") ? rule.re.flags : `${rule.re.flags}i`) }),
);

/** 글에 나온 상장 방산주 티커(위 목록 순서). 없으면 빈 배열. */
export function defenseTickersOf(text: string): string[] {
  const blob = plain(text);
  if (!blob) return [];
  const out: string[] = [];
  for (const rule of DEFENSE_TICKER_RULES_CI) {
    if (rule.re.test(blob)) out.push(rule.ticker);
  }
  return out;
}

const MONEY_RE = /\$\s*(\d[\d,]*(?:\.\d+)?)\s*(trillion|billion|million|thousand)?/gi;
const MULTIPLIERS: Record<string, number> = { trillion: 1e12, billion: 1e9, million: 1e6, thousand: 1e3 };

export type ContractAmount = { usd: number; text: string };

/** 글에 나온 달러 금액(수주 금액). 없으면 빈 배열. */
export function contractAmountsOf(text: string): ContractAmount[] {
  const blob = plain(text);
  const out: ContractAmount[] = [];
  const seen = new Set<string>();
  for (const m of blob.matchAll(MONEY_RE)) {
    const n = Number(m[1]!.replace(/,/g, ""));
    const mult = m[2] ? MULTIPLIERS[m[2].toLowerCase()] ?? 1 : 1;
    const usd = Number.isFinite(n) ? Math.round(n * mult) : NaN;
    if (!Number.isFinite(usd) || usd <= 0) continue;
    const label = m[0].replace(/\s+/g, " ").trim();
    if (seen.has(label)) continue;
    seen.add(label);
    out.push({ usd, text: label });
  }
  return out;
}

/** 계약 항목에 붙일 태그 — `ticker:LMT`, `contract-usd:250000000` 꼴 */
export function commandFeedTags(title: string, summary = ""): string[] {
  const text = `${title ?? ""} ${summary ?? ""}`;
  const tags: string[] = [];
  for (const ticker of defenseTickersOf(text)) tags.push(`ticker:${ticker}`);
  for (const amount of contractAmountsOf(text).slice(0, 3)) tags.push(`contract-usd:${amount.usd}`);
  return tags;
}

export type CommandSourceMeta = {
  issuerId: string;
  url: string;
  label: string;
  filter?: string;
  agency?: string;
};

/**
 * 수집원 규칙을 후보에 적용한다.
 *  - `military-ops`: 작전·전개·훈련·타격·요격·자산 이동 관련 글만 남긴다.
 *  - `dod-contracts`: 일일 계약 공고만 남기고, 금액·상장 방산주 태그를 붙인다.
 * 통과한 글은 보도자료·발언으로 분류돼도 `worthKeeping`에서 버려지지 않게 `statement`로 둔다
 * (관련성 필터를 이미 통과했으므로 속보 근거로 쓸 수 있는 발표문이다).
 */
export function applyCommandSourceRules<T extends Pick<DocCandidate, "title" | "summary" | "kind" | "weight" | "agency" | "tags">>(
  parsed: T[],
  source: CommandSourceMeta,
): T[] {
  if (source.filter !== "military-ops" && source.filter !== "dod-contracts" && source.filter !== "public-briefings") return parsed;
  const out: T[] = [];
  for (const c of parsed) {
    const keep =
      source.filter === "dod-contracts"
        ? isDodContractsItem(c.title, c.summary) || militaryOpsRelevant(c.title, c.summary)
        : source.filter === "public-briefings"
          ? publicBriefingRelevant(c.title, c.summary)
          : militaryOpsRelevant(c.title, c.summary);
    if (!keep) continue;
    const extra = commandFeedTags(c.title, c.summary);
    const kind = c.kind === "press-release" || c.kind === "remarks" ? "statement" : c.kind;
    out.push({
      ...c,
      kind,
      weight: kind === c.kind ? c.weight : weightOf("statement"),
      agency: c.agency || source.agency,
      tags: [...new Set([...(c.tags ?? []), ...extra])],
    });
  }
  return out;
}
