import { decodeHtmlEntities } from "@/lib/htmlEntities";
import type { IssuerId } from "@/data/officialDocs";
import { classifyDocKind, weightOf } from "@/lib/officialDocs/classify";
import type { DocCandidate } from "@/lib/officialDocs/feed";

/**
 * 미국 연방관보(federalregister.gov) JSON → 후보.
 * 연방관보는 모든 연방기관(상무부 BIS·재무부 OFAC·국무부·국방부·법무부·국토안보부 등)과 대통령 문서(행정명령·포고문)가
 * 정식으로 공시되는 곳이라, 기관별 RSS를 일일이 찾는 대신 이 한 API로 넓게 덮는다. 키가 필요 없다.
 * 미국 연방정부가 만든 저작물은 일반적으로 저작권이 없다(17 U.S.C. §105). 사이트 자체가 "공식 법률판은 아니다"라고
 * 밝히므로 원문은 항상 링크로 연결한다. 여기서는 제목·링크·초록만 쓴다.
 *
 * 연방관보는 하루 수백 건이라 그대로 두면 속보 근거가 아니라 행정 게시판이 된다. 그래서 두 단으로 거른다.
 *
 *  1) 절차 공고를 먼저 버린다 — 정보수집(Paperwork Reduction Act)·프라이버시법 시스템·자문위원회 회의·
 *     소기업 프로그램·연방획득규정(FAR/DFARS)·해안경비대 안전수역·어류·항공 감항성 같은 것은
 *     제목에 어떤 나라 이름이 섞여 있어도 "공식 성명"이 아니다.
 *  2) 남은 문서에서 실제 대외 행동(제재·수출통제·무기수출·무역조치·국가비상사태·난민·TPS·군사·해사·전략기술)을
 *     확인한다. 대통령 문서라도 이 확인을 건너뛰지 않는다 — 포고문 절반은 기념일이고, 법무부 '직무 승계 명령'처럼
 *     지정학과 무관한 행정명령도 같은 종류로 실린다.
 *
 * @see https://www.federalregister.gov/api/v1/documents.json — 실제 응답으로 검증한 규칙은 federalRegister.test.ts
 */

type FrAgency = { name?: string; raw_name?: string; slug?: string };
type FrDoc = {
  title?: string;
  html_url?: string;
  publication_date?: string;
  abstract?: string | null;
  type?: string;
  agencies?: FrAgency[];
};

/**
 * 안보화된 주제들. id는 D1 tags 칸에 "topic:<id>"로 저장돼 나중에 속보와 맞댈 때 쓴다.
 * 제목+초록에서 하나라도 걸리면 주제 태그를 붙인다. 태그는 근거를 맞대는 단서일 뿐이고,
 * 남길지 버릴지는 아래 `federalRegisterVerdict`가 정한다(태그가 붙었다고 통과시키지 않는다).
 */
const TOPICS: Array<[string, RegExp]> = [
  ["semiconductor", /\b(semiconductor\w*|integrated circuits?|advanced (computing|node)\w*|chip(s|making)?|wafer\w*|lithography|foundr(y|ies)|polysilicon|CHIPS (Act|and Science))\b/i],
  ["ai-compute", /\b(artificial intelligence|AI (model|chip|diffusion)\w*|model weights|data ?center\w*|supercomput\w+|GPU\w*)\b/i],
  ["defense-industry", /\b(defense industrial base|defense article\w*|munitions?|ITAR|international traffic in arms|DFARS|NDAA|arms (export|transfer)\w*|military (end|use)\w*|shipbuilding|hypersonic\w*|missile\w*|nuclear|military)\b/i],
  ["export-control", /\b(export (control|administration)\w*|entity list|EAR\b|license requirement\w*|foreign direct product|end[- ]use)\b/i],
  ["sanctions", /\b(sanction\w*|designat\w+|blocking property|embargo\w*|national emergency|OFAC|specially designated)\b/i],
  ["investment-screening", /\b(CFIUS|outbound investment|covered foreign person|foreign investment|committee on foreign investment)\b/i],
  ["critical-minerals", /\b(critical minerals?|rare earth\w*|lithium|cobalt|graphite|gallium|germanium|antimony|tungsten|permanent magnets?)\b/i],
  ["tech-supply-chain", /\b(foreign adversar\w+|covered list|ICTS|information and communications technology|connected vehicles?|unmanned aircraft\w*|drones?|telecommunications equipment|5G|forced labor|UFLPA|Section 232|Section 301)\b/i],
  ["biotech-quantum", /\b(biotechnolog\w+|biosecurity|quantum|genomic\w*|pharmaceutical supply|active pharmaceutical)\b/i],
  ["geopolitics", /\b(russia\w*|china|chinese|iran\w*|north korea\w*|dprk|ukrain\w+|syria\w*|venezuela\w*|belarus\w*|cuba\w*|taiwan\w*|hong kong|israel\w*|gaza|houthi\w*|red sea|hormuz|hezbollah|hamas)\b/i],
];

export function topicsOf(title: string, abstract: string): string[] {
  const text = `${title} ${abstract}`;
  return TOPICS.filter(([, re]) => re.test(text)).map(([id]) => id);
}

/* ── 1단: 절차·행정 공고 ─────────────────────────────────────── */

/**
 * "공식 성명"이 아니라 기관의 사무 공고. 제목 앞머리로 판정한다.
 * 초록까지 보지 않는 이유: 초록에는 그 사안을 다루는 법률 이름(예: "National Defense Authorization Act")이
 * 거의 항상 들어가서, 초록을 보면 모든 정보수집 공고가 국방·안보로 걸린다.
 */
const ROUTINE_TITLE: ReadonlyArray<readonly [string, RegExp]> = [
  ["paperwork", /\b(Information Collection|Paperwork Reduction Act)\b/i],
  ["privacy-act", /^Privacy Act of 1974\b|\b(Computer )?Matching Program\b/i],
  ["sunshine-act", /\bSunshine Act\b/i],
  ["succession", /\bOrder of Succession\b/i],
  ["advisory-body", /\b(Advisory (?:Committee|Group|Board|Council|Panel)|Federal Advisory Committee)\b/i],
  ["small-business", /\b(Small Business (?:Size|Administration|Program)|Small Disadvantaged Business|HUBZone|Women-Owned Small Business|Service-Disabled Veteran-Owned)\b/i],
  ["procurement", /\b(DFARS|Defense Federal Acquisition Regulation Supplement|Federal Acquisition Regulation|FAR (?:Part|Case|Subpart)|Acquisition Regulation|Acquisition Workforce|Defense Procurement|Procurement Agreement|Profit Policy)\b/i],
  ["coast-guard-local", /\b(Safety Zones?|Security Zone|Special Local Regulations?|Regulated Navigation Area|Anchorage Grounds?|Drawbridge|Restricted Area)\b/i],
  ["environment-wildlife", /\b(Air Plan|State Implementation Plan|Air Quality|Flood Hazard|Endangered (?:and Threatened )?(?:Species|Wildlife)|Critical Habitat|Marine Mammals?|Fisheries|Migratory Bird|National Environmental Policy Act|Environmental (?:Impact Statement|Assessment))\b/i],
  ["aviation-routine", /\b(Airworthiness Directive|Standard Instrument Approach|Federal Airway|Airspace (?:Designation|Amendment)|Inspection Programs? for .*Airplanes|Noise Compatibility)\b/i],
  ["foreign-trade-zone", /\bForeign-Trade Zone\b/i],
  ["controlled-substances", /\b(Controlled Substances?|Aggregate Production Quota|Importer of Controlled|Bulk Manufacturer of Controlled|Exempt Chemical Preparations?)\b/i],
  ["securities-filing", /\b(Self-Regulatory Organizations?|Notice of Filing of Proposed Rule Change)\b/i],
  ["individual-enforcement", /^In the Matter of\b/i],
  ["meetings", /\b(Notice of (?:Open |Closed |Public )?Meeting|Public Meeting|Notice of Federal Advisory)\b/i],
  ["grants", /\b(Funding Opportunity|Grants? (?:Opportunity|Availability|Program)|American SI Exports Program)\b/i],
  ["cultural-property", /\bImport Restrictions Imposed on Archaeological and Ethnological Material\b/i],
  ["deadline-extension", /^\s*(Extending|Extension of) (?:the )?Deadlines?\b/i],
];

/** 제목만으로 절차 공고인가. 맞으면 이유 id, 아니면 null */
export function routineNoticeOf(title: string): string | null {
  const t = decodeHtmlEntities(title ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "empty";
  for (const [id, re] of ROUTINE_TITLE) if (re.test(t)) return id;
  return null;
}

/* ── 2단: 대외 행동 ──────────────────────────────────────────── */

/** 문서에 나오는 나라·비국가 행위자·분쟁 지역. 이 낱말이 없으면 대외 정책 문서로 보지 않는다 */
const FOREIGN_ACTOR =
  /\b(afghanistan|afghan|albania|algeria|algerian|angola|argentina|armenia|australia|austria|azerbaijan|bahrain|bangladesh|belarus\w*|belgium|bolivia|bosnia|brazil|bulgaria|burkina faso|cambodia|cameroon|canada|chad|chile|china|chinese|colombia|congo|croatia|cuba\w*|cyprus|czech|denmark|ecuador|egypt\w*|eritrea|estonia|ethiopia|finland|france|french|germany|german|ghana|greece|greek|guatemala|haiti\w*|honduras|hungary|iceland|india(n)?|indonesia|iran\w*|iraq\w*|ireland|irish|israel\w*|italy|italian|ivory coast|japan\w*|jordan|kazakh\w*|kenya|korea\w*|kosovo|kuwait|kyrgyz\w*|laos|latvia|lithuania|lebanon\w*|liberia|libya\w*|malaysia|mali|malta|mauritania|mexico|mexican|moldova|mongolia|montenegro|morocco|mozambique|myanmar|nepal|netherlands|dutch|new zealand|nicaragua|niger(?:ia|ian)?|north macedonia|norway|oman|pakistan\w*|palestin\w*|panama|papua new guinea|paraguay|peru\w*|philippin\w*|poland|polish|portugal|qatar|romania|russia\w*|rwanda|saudi|senegal|serbia|singapore|slovak\w*|sloven\w*|somal\w*|south africa|south sudan|spain|spanish|sri lanka|sudan\w*|sweden|swedish|switzerland|swiss|syria\w*|taiwan\w*|tajik\w*|tanzania|thailand|thai|tunisia|turkey|turkish|turkmen\w*|uganda|ukrain\w*|united arab emirates|emirati|uruguay|uzbek\w*|venezuela\w*|vietnam\w*|yemen\w*|zambia|zimbabwe|nato|european union|african union|gulf states?|indo-pacific|middle east|persian gulf|red sea|black sea|baltic|arctic|south china sea|taiwan strait|hormuz|bab el[- ]mandeb|suez|houthi\w*|hezbollah|hamas|taliban|irgc|wagner|isis|al[- ]qaeda|dprk|boko haram|junta)\b/i;

/** 제재·수출통제처럼 그 자체로 대외 행동인 문서. 나라 이름이 제목·초록에 없어도(OFAC 일괄 지정 고시) 남긴다 */
const INHERENT_ANCHORS: ReadonlyArray<readonly [string, RegExp]> = [
  ["sanctions", /\b(sanctions?|sanctioned|specially designated nationals?|SDN List|blocking property|embargo(?:es)?|OFAC|Magnitsky|special measure|transmittal of funds|Section 1245)\b/i],
  ["export-control", /\b(export (?:controls?|privileges?|administration|licensing|restrictions?|requirements?)|entity list|unverified list|denied persons?|deemed export|foreign direct product|military end[- ]use|end[- ]user|reexport)\b/i],
  ["arms-export", /\b(ITAR|international traffic in arms|arms (?:embargo|exports?|sales?|transfers?)|foreign military sales?|direct commercial sale|defense (?:articles?|services?|trade controls?)|political-military affairs|arms sales notification)\b/i],
  ["foreign-assistance", /\b(FREEDOM Support Act|foreign (?:assistance|military financing)|security assistance|refugee admissions?|trafficking in persons|Migration and Refugee Assistance Act)\b/i],
];

/** 나라·행위자가 함께 있어야 하는 대외 행동 */
const FOREIGN_ANCHORS: ReadonlyArray<readonly [string, RegExp]> = [
  ["national-emergency", /\b(national emergency|presidential determination|executive order|presidential proclamation)\b/i],
  ["trade-action", /\b(adjusting imports|additional duties|section 232|section 301|safeguard measures?|trade (?:action|remedy)|import (?:restrictions?|prohibitions?)|export bans?)\b/i],
  ["immigration-policy", /\b(temporary protected status|deferred enforced departure|visa (?:restrictions?|revocations?)|restriction on entry)\b/i],
  ["military-security", /\b(military (?:exercise|deployment|presence|assistance|sales?|cooperation|end[- ]use)|troop (?:deployment|movement)|force posture|nuclear (?:weapons?|proliferation|nonproliferation|materials?)|weapons of mass destruction|arms control|missile (?:proliferation|technology control regime)|submarine cable|undersea cable|Chinese military compan\w*)\b/i],
  ["maritime-security", /\b(maritime|shipping|vessel|tanker|port (?:security|access)|naval|strait|chokepoint|piracy)\b/i],
  ["foreign-policy", /\b(foreign (?:policy|relations|investment)|diplomatic|treaty|bilateral|multilateral|human rights|democracy|corruption)\b/i],
  ["strategic-tech", /\b(semiconductors?|advanced computing|artificial intelligence|critical (?:minerals?|materials?)|rare earths?|quantum|biotechnolog|ICTS|connected vehicles?|unmanned aircraft|drones?|telecommunications?|5G|polysilicon)\b/i],
];

/** 전략기술 문서는 기술 이름만으로 통과시키지 않는다 — 수출입·안보·공급망을 다루는 조치여야 한다 */
const TECH_ACTION =
  /\b(rule|determination|restriction|prohibit\w*|licen[cs]\w*|control\w*|review|addition|list|ban|requirements?|security|supply chain|adversar\w*|export|import)\b/i;

/** 규칙 정비·기술 수정 — 나라·행위자가 없으면 대외 행동이 아니라 판을 고치는 문서다 */
const HOUSEKEEPING =
  /^\s*(removing|reorganiz\w*|technical (?:amendment|correction)|conforming (?:change|amendment)|clarif\w*|correcting amendment|extension of (?:temporary )?modification|revision of (?:license|the))/i;

export type FederalRegisterVerdict = {
  /** 연방관보에서 이 문서를 남길 것인가 */
  keep: boolean;
  /** 남긴 이유가 된 대외 행동(진단·테스트용) */
  anchor: string | null;
  /** 버린 이유(진단·테스트용) */
  reason: "empty" | "routine" | "housekeeping" | "no-foreign-actor" | "no-anchor" | null;
};

/**
 * 연방관보 문서 한 건의 판정. 순수 함수라 실응답 픽스처로 그대로 시험한다.
 * 문서 종류(`type`)는 보지 않는다 — "Presidential Document"라는 이유로 통과시키던 예외가 직무 승계·기념일
 * 포고문을 공식 성명 자리에 올렸다.
 */
export function federalRegisterVerdict(title: string, abstract: string): FederalRegisterVerdict {
  const t = decodeHtmlEntities(title ?? "").replace(/\s+/g, " ").trim();
  const a = decodeHtmlEntities((abstract ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  if (!t) return { keep: false, anchor: null, reason: "empty" };

  const routine = routineNoticeOf(t);
  if (routine) return { keep: false, anchor: null, reason: "routine" };

  const text = `${t} ${a}`;
  const foreign = FOREIGN_ACTOR.test(text);

  for (const [id, re] of INHERENT_ANCHORS) {
    if (re.test(text)) {
      if (id === "sanctions" && !foreign && (HOUSEKEEPING.test(t) || /\bRegulations?\s*$/i.test(t))) {
        return { keep: false, anchor: id, reason: "housekeeping" };
      }
      return { keep: true, anchor: id, reason: null };
    }
  }

  if (!foreign) return { keep: false, anchor: null, reason: "no-foreign-actor" };

  for (const [id, re] of FOREIGN_ANCHORS) {
    if (!re.test(text)) continue;
    if (id === "strategic-tech" && !TECH_ACTION.test(text)) continue;
    return { keep: true, anchor: id, reason: null };
  }

  return { keep: false, anchor: null, reason: "no-anchor" };
}

/** 지정학과 닿는 문서인가 — 적재와 조회가 같은 판정을 쓴다 */
export function isGeoRelevant(title: string, abstract: string): boolean {
  return federalRegisterVerdict(title, abstract).keep;
}

/** 적재된 행이 연방관보 문서인가 — 이미 들어간 잡음 행을 조회에서도 거르려고 주소로 알아본다 */
export function isFederalRegisterUrl(url: string): boolean {
  return /^https:\/\/(?:www\.)?federalregister\.gov\//i.test(url ?? "");
}

/**
 * 저장된 행을 화면·메일에 내보낼지. 규칙을 고치기 전에 적재된 절차 공고(DFARS 정보수집·직무 승계 등)는
 * DB에 남아 있으므로, 읽는 쪽에서도 같은 판정을 한 번 더 건다.
 */
export function isPublishableStoredDoc(row: { url: string; title: string; summary?: string | null }): boolean {
  if (!isFederalRegisterUrl(row.url)) return true;
  return federalRegisterVerdict(row.title, row.summary ?? "").keep;
}

/* ── 날짜 ────────────────────────────────────────────────────── */

/**
 * 연방관보의 "오늘". 관보 발행일은 미국 동부 날짜로 매겨지고, 다음 호는 발행 전날 오후(동부)에
 * API에 먼저 올라온다. 그래서 오늘(한국) 12-13에 12-14자 문서가 `order=newest` 상위를 차지한다.
 * 발행일이 아직 오지 않은 문서는 싣지 않는다 — 날짜가 오면 그때 다시 받아 정식 발행일로 들어온다.
 *
 * `effective_on`(시행일)은 발행일과 다른 날이라 화면 날짜로 쓰지 않는다. 목록에 보이는 날짜는
 * `publication_date` 하나이고, 수집 시각(`ingested_at`)도 발행일 대신 쓰지 않는다.
 */
export function federalRegisterToday(now: Date = new Date()): string {
  // 워커 런타임의 시간대 데이터에 기대지 않도록 미국 동부의 서머타임 규칙을 직접 계산한다.
  // (2007년 이후: 3월 둘째 일요일 07:00 UTC ~ 11월 첫째 일요일 06:00 UTC가 EDT)
  const utc = now.getTime();
  const year = now.getUTCFullYear();
  const dstStart = nthSundayUtc(year, 2, 2, 7);
  const dstEnd = nthSundayUtc(year, 10, 1, 6);
  const offsetHours = utc >= dstStart && utc < dstEnd ? -4 : -5;
  return new Date(utc + offsetHours * 3_600_000).toISOString().slice(0, 10);
}

/** 그 달 n번째 일요일의 UTC 시각 */
function nthSundayUtc(year: number, month: number, n: number, hourUtc: number): number {
  const firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const day = 1 + ((7 - firstDow) % 7) + (n - 1) * 7;
  return Date.UTC(year, month, day, hourUtc);
}

function agencyName(doc: FrDoc): string {
  const first = doc.agencies?.find((a) => a.name || a.raw_name);
  return decodeHtmlEntities(first?.name ?? first?.raw_name ?? "").trim();
}

export function parseFederalRegister(
  json: unknown,
  issuerId: IssuerId = "us",
  options: { now?: Date; today?: string } = {},
): DocCandidate[] {
  const results = (json as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  const today = options.today ?? federalRegisterToday(options.now ?? new Date());
  const out: DocCandidate[] = [];
  for (const raw of results as FrDoc[]) {
    const title = decodeHtmlEntities(raw.title ?? "").replace(/\s+/g, " ").trim();
    const url = raw.html_url ?? "";
    if (!title || !/^https:\/\//i.test(url)) continue;
    const abstract = decodeHtmlEntities((raw.abstract ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (!federalRegisterVerdict(title, abstract).keep) continue;
    const day = raw.publication_date && /^\d{4}-\d{2}-\d{2}$/.test(raw.publication_date) ? raw.publication_date : null;
    // 발행 예정일이 오지 않은 문서(사전 공개분)는 그날 다시 받는다
    if (day && day > today) continue;
    let kind = classifyDocKind(title);
    if (kind === "press-release" || kind === "remarks") kind = "statement";
    out.push({
      issuerId,
      title,
      url,
      publishedAt: day,
      kind,
      weight: weightOf(kind),
      summary: abstract.slice(0, 280),
      agency: agencyName(raw) || undefined,
      topics: topicsOf(title, abstract),
    });
  }
  return out;
}
