/**
 * 미 의회 본회의 법안(congress.gov API v3 `/bill`) → 공식 문서 후보.
 *
 * 연방관보(`federalRegister.ts`)처럼 두 단으로 거른다.
 *  - 목록 응답의 제목으로 국방수권(NDAA)·국방·제재·수출통제·관세·통상·대외원조·핵·에너지 안보와
 *    닿는 법안만 남긴다. 우편시설 지정·기념주화·기념일 결의처럼 의례성 법안은 먼저 버린다.
 *  - 최근 조치(`latestAction.text`)를 상정·수정·통과·서명·부결·무산으로 나눠 제목과 요약에 싣는다.
 *
 * 열쇠(`CONGRESS_API_KEY`)는 서버 환경 변수에서만 넣고, 주소를 만들 때는 열쇠 자리를 비워 둔다
 * (`reportSources.ts`와 같은 규칙 — 로그·화면에 열쇠가 나가지 않게). 열쇠가 없으면 요청 주소를 만들지 않고
 * 빈 목록으로 safe-skip 한다.
 *
 * 응답 모양은 congress.gov API v3 문서(`/v3/bill` 목록)에서 확인한 필드만 읽는다.
 * 예: { bills: [{ congress, type, number, title, latestAction: { actionDate, text }, updateDate, url }], pagination }
 */
import type { IssuerId } from "@/data/officialDocs";
import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { weightOf } from "@/lib/officialDocs/classify";
import type { DocCandidate } from "@/lib/officialDocs/feed";

export const CONGRESS_BILL_API_BASE = "https://api.congress.gov/v3/bill";

export type CongressBillStatus = "introduced" | "failed" | "amended" | "passed" | "signed";

export const BILL_STATUS_KO: Record<CongressBillStatus, string> = {
  introduced: "상정",
  failed: "부결·무산",
  amended: "수정",
  passed: "통과",
  signed: "서명",
};

export const BILL_STATUS_EN: Record<CongressBillStatus, string> = {
  introduced: "Introduced",
  failed: "Failed",
  amended: "Amended",
  passed: "Passed",
  signed: "Signed",
};

/**
 * 법안 목록 주소. 열쇠(api_key)는 넣지 않는다 — 실제 요청 직전에 `congressApiRequestUrl`로만 붙인다.
 * `sort`는 URLSearchParams가 공백을 `+`로 부호화하므로 `updateDate desc`가 `updateDate+desc`가 된다.
 */
export function congressBillListUrl(options: { limit?: number; offset?: number; fromDateTime?: string } = {}): string {
  const url = new URL(CONGRESS_BILL_API_BASE);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", String(options.limit ?? 250));
  url.searchParams.set("sort", "updateDate desc");
  if (options.offset) url.searchParams.set("offset", String(options.offset));
  if (options.fromDateTime) url.searchParams.set("fromDateTime", options.fromDateTime);
  return url.toString();
}

/**
 * 실제 요청 주소. 열쇠가 없으면 null이고 호출부는 의회 API를 부르지 않는다.
 * 열쇠가 들어간 주소는 로그·오류 메시지에 남기지 않는다.
 */
export function congressApiRequestUrl(url: string, key: string | undefined | null): string | null {
  const trimmed = (key ?? "").trim();
  if (!trimmed) return null;
  const next = new URL(url);
  next.searchParams.set("api_key", trimmed);
  return next.toString();
}

const BILL_TYPE_PATH: Record<string, string> = {
  HR: "house-bill",
  S: "senate-bill",
  HJRES: "house-joint-resolution",
  SJRES: "senate-joint-resolution",
  HCONRES: "house-concurrent-resolution",
  SCONRES: "senate-concurrent-resolution",
  HRES: "house-resolution",
  SRES: "senate-resolution",
};

const BILL_TYPE_LABEL: Record<string, string> = {
  HR: "H.R.",
  S: "S.",
  HJRES: "H.J.Res.",
  SJRES: "S.J.Res.",
  HCONRES: "H.Con.Res.",
  SCONRES: "S.Con.Res.",
  HRES: "H.Res.",
  SRES: "S.Res.",
};

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** 법안 원문 쪽 주소(congress.gov). 과·의원(HR·S·결의안) 모두 공식 주소 규칙을 따른다. */
export function congressBillPageUrl(congress: number, type: string, number: string): string | null {
  const slug = BILL_TYPE_PATH[type.toUpperCase()];
  if (!slug || !Number.isInteger(congress) || congress < 1 || !/^\d+$/.test(number)) return null;
  return `https://www.congress.gov/bill/${ordinal(congress)}-congress/${slug}/${number}`;
}

/* ── 최근 조치 → 상태 ───────────────────────────────────────── */

/**
 * 최근 조치 문구(`latestAction.text`)를 다섯 상태로 나눈다.
 * 순서가 뜻을 가른다 — "Passed Senate with an amendment"는 수정이 아니라 통과이고,
 * "Motion to reconsider laid on the table Agreed to without objection"은 표결 뒤에 늘 붙는 절차 문구라 부결로 보지 않는다.
 */
export function billStatusOf(latestActionText: string | null | undefined): CongressBillStatus {
  const t = decodeHtmlEntities(latestActionText ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!t) return "introduced";

  if (
    /\bbecame (?:a )?public law\b|\bsigned by (?:the )?president\b|\bpublic law no\b|\bapproved by (?:the )?president\b|\bveto overrid\w*|\bover (?:the )?president'?s veto\b|\bpassed over (?:the )?president'?s veto\b/.test(
      t,
    )
  ) {
    return "signed";
  }

  if (
    /\b(failed|not passed|rejected|vetoed|disagreed to|did not pass|postponed indefinitely|cloture motion\b.*\bagainst|motion to table\b.*\bagreed)\b/.test(t)
  ) {
    return "failed";
  }

  if (
    /\bpassed\/agreed to\b|\bpassed (?:the |this )?(?:house|senate)\b|\bagreed to in (?:the )?(?:house|senate)\b|\badopted in (?:the )?(?:house|senate)\b|\bpassed\b.*\bby (?:the )?(?:yeas and nays|voice vote|recorded vote|unanimous|roll call)\b/.test(
      t,
    )
  ) {
    return "passed";
  }

  if (/\bamended\b|\bamendment\b|\bsubstitute\b/.test(t)) return "amended";

  return "introduced";
}

/* ── 주요 법안 키워드 ───────────────────────────────────────── */

/** 우편시설 지정·기념주화·기념일 결의 같은 의례성 법안. 다른 낱말이 있어도 남기지 않는다. */
const CEREMONIAL =
  /\b(postal service|post office|congressional gold medal|commemorative coin|designating|designate the|renam\w+|awarding|national (?:day|week|month)|awareness month|appreciation (?:day|month)|birthday|anniversary|recognizing|honoring|congratulat\w*)\b/i;

/**
 * 주요 법안으로 보는 주제 묶음. 제목(과 있으면 정책 분야)에서 하나라도 걸리면 남긴다.
 * 일반 민생 법안(세제·의료·교육·농업)이 섞이지 않도록 "defense"처럼 넓은 낱말만 홀로 쓰지 않고
 * 국방·수권·수출통제처럼 대외·안보 조치를 가리키는 말과 함께 본다.
 */
const MAJOR_BILL_ANCHORS: ReadonlyArray<readonly [string, RegExp]> = [
  ["ndaa", /\b(NDAA|National Defense Authorization Act)\b/i],
  [
    "defense",
    /\b(Department of Defense|national defense|armed forces|military (?:activities|construction|personnel|operations|assistance|aid|sales?|cooperation|readiness|justice|training)|defense (?:activities|production|industrial|authorization|appropriations|budget|policy|priorities|contracts?|supply|technology)|Goldwater[- ]Nichols|foreign military (?:sale|financing)|arms (?:export|transfer|sales?|control)|shipbuilding|missile defense|munitions|war powers|combatant commands?|Select Committee on the Chinese Communist Party)\b/i,
  ],
  [
    "sanctions",
    /\b(sanctions?|sanctioned|embargo(?:es)?|blocking property|specially designated nationals?|secondary sanctions?|Magnitsky|Global Magnitsky|anti-?money laundering|illicit (?:finance|fentanyl)|cartel)\b/i,
  ],
  [
    "export-control",
    /\b(export (?:controls?|administration|restrictions?|licens\w+)|entity list|unverified list|dual[- ]use|foreign direct product|outbound investment|foreign investment (?:review|risk)|CFIUS|Committee on Foreign Investment)\b/i,
  ],
  [
    "tariffs-trade",
    /\b(tariffs?|customs duties|import duties|section 232|section 301|trade (?:agreement|promotion|policy|relations|act|remedy|negotiat\w+|authority)|most[- ]favored[- ]nation|Trade Act of 1974|Trade Expansion Act|dumping|antidumping|countervailing dut\w+|export-import bank|World Trade Organization|WTO|supply chain|critical minerals?|rare earths?)\b/i,
  ],
  [
    "foreign-assistance",
    /\b(foreign (?:assistance|aid|relations|policy|affairs)|international (?:affairs|security|development) assistance|security assistance|Department of State|State Department|USAID|FOREIGN ASSISTANCE ACT|(?:Ukraine|Israel|Taiwan|Indo-Pacific|Baltic)\w*[^.]{0,40}(?:assistance|appropriations)|supplemental appropriations)\b/i,
  ],
  [
    "nuclear-energy-security",
    /\b(nuclear (?:weapons?|materials?|energy|power|reactors?|proliferation|nonproliferation|fuel|safety|security|deterrence|modernization)|atomic energy|uranium|enrichment|IAEA|Strategic Petroleum Reserve|energy security|LNG|liquefied natural gas|pipeline|critical infrastructure|electric grid|grid security|cybersecurity|semiconductors?|advanced computing|artificial intelligence|quantum)\b/i,
  ],
  [
    "foreign-policy",
    /\b(international relations|diplomatic|treaty|alliance|NATO|United Nations|human rights|democracy|global health|international financial institutions|World Bank|International Monetary Fund|IMF|foreign (?:actors?|adversar\w*|influence)|espionage|visa (?:sanctions|restrictions?)|war crimes|genocide)\b/i,
  ],
];

export type MajorBillVerdict = { keep: boolean; anchors: string[]; reason: "empty" | "ceremonial" | "no-anchor" | null };

/** 법안 한 건의 판정. 순수 함수라 픽스처로 그대로 시험한다. */
export function majorBillVerdict(title: string, policyArea = ""): MajorBillVerdict {
  const t = decodeHtmlEntities(title ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return { keep: false, anchors: [], reason: "empty" };
  if (CEREMONIAL.test(t)) return { keep: false, anchors: [], reason: "ceremonial" };
  const text = `${t} ${policyArea}`;
  const anchors = MAJOR_BILL_ANCHORS.filter(([, re]) => re.test(text)).map(([id]) => id);
  if (anchors.length === 0) return { keep: false, anchors, reason: "no-anchor" };
  return { keep: true, anchors, reason: null };
}

export function isMajorBill(title: string, policyArea = ""): boolean {
  return majorBillVerdict(title, policyArea).keep;
}

/** `topic:` 태그로 붙일 주제. 표시 이름 표(TOPIC_KO)에 있는 id만 쓴다 */
const ANCHOR_TOPIC: Record<string, string> = {
  ndaa: "defense-industry",
  defense: "defense-industry",
  sanctions: "sanctions",
  "export-control": "export-control",
  "tariffs-trade": "tariff",
  "nuclear-energy-security": "energy",
};

/* ── 응답 읽기 ──────────────────────────────────────────────── */

type ApiBill = {
  congress?: number | string;
  number?: string | number;
  type?: string;
  title?: string;
  latestAction?: { actionDate?: string; text?: string } | null;
  updateDate?: string;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function dayOf(value: string | undefined | null): string | null {
  if (!value) return null;
  const head = value.slice(0, 10);
  return DAY.test(head) ? head : null;
}

/**
 * congress.gov `/v3/bill` 목록 응답 → 후보. 본회의 법안 중 주요 법안만 남기고,
 * 최근 조치의 날짜(없으면 갱신일)를 발행일로 쓴다.
 */
export function parseCongressBills(json: unknown, issuerId: IssuerId = "us"): DocCandidate[] {
  const bills = (json as { bills?: unknown } | null)?.bills;
  if (!Array.isArray(bills)) return [];
  const out: DocCandidate[] = [];
  for (const raw of bills as ApiBill[]) {
    const plain = decodeHtmlEntities(raw.title ?? "")
      .replace(/\s+/g, " ")
      .trim();
    const verdict = majorBillVerdict(plain);
    if (!verdict.keep) continue;
    const congress = Number(raw.congress);
    const number = String(raw.number ?? "").trim();
    const type = String(raw.type ?? "").toUpperCase();
    const url = congressBillPageUrl(congress, type, number);
    if (!url) continue;

    const actionText = decodeHtmlEntities(raw.latestAction?.text ?? "")
      .replace(/\s+/g, " ")
      .trim();
    const status = billStatusOf(actionText);
    const actionDate = dayOf(raw.latestAction?.actionDate);
    const publishedAt = actionDate ?? dayOf(raw.updateDate);
    const billNo = `${BILL_TYPE_LABEL[type] ?? type} ${number}`;
    const summaryParts = [`Status: ${BILL_STATUS_EN[status]} (${status})`];
    if (actionText) summaryParts.push(`Latest action: ${actionText}${actionDate ? ` (${actionDate})` : ""}`);
    const summary = summaryParts.join(" · ").slice(0, 280);

    // 법안은 발의·표결 기록이라 종류는 statement로 둔다(가결 후 서명 여부는 요약의 상태에 적는다)
    const kind = "statement";
    const topics = [...new Set(verdict.anchors.map((a) => ANCHOR_TOPIC[a]).filter((t): t is string => Boolean(t)))];

    out.push({
      issuerId,
      title: `${billNo} — ${plain}`,
      url,
      publishedAt,
      kind,
      weight: weightOf(kind),
      summary,
      agency: "U.S. Congress",
      topics,
    });
  }
  return out;
}
