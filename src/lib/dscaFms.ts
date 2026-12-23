/**
 * U.S. DSCA 대외군사판매(FMS) 통보 피드.
 *
 * 원래 출처는 dsca.mil 「Major Arms Sales」다. 그런데 이 환경에서 dsca.mil은 모든 경로에
 * Akamai 403(Access Denied)을 돌려준다(2026-12-19 라이브 확인: `/press-media/major-arms-sales`,
 * `/rss.xml` 모두 HTTP 403). 그래서 항목은 같은 DSCA 36(b) 통보를 미 국방부가 연방관보에
 * 공식 게재한 「Arms Sales Notification」 문서(Federal Register API)에서 읽는다.
 *
 *   - 문서 본문의 Transmittal No., Prospective Purchaser, Total Estimated Value,
 *     Policy Justification 제목(예: `Australia--Tomahawk Capability Development`),
 *     Congress 통보일을 그대로 추출한다.
 *   - dsca.mil 직접 주소는 상태만 확인해 `sources`에 정직하게 남긴다(200이어도 이 모듈은
 *     dsca.mil HTML을 해석하지 않는다 — 같은 통보가 연방관보에 정본으로 실린다).
 *   - 연방관보도 실패하면 ok:false와 빈 배열이다. 없는 통보를 지어내지 않는다.
 */

/** dsca.mil 직접 주소 — 라이브 확인용(이 환경 403) */
export const DSCA_DIRECT_URL = "https://www.dsca.mil/press-media/major-arms-sales";
export const DSCA_FEDERAL_REGISTER_API_URL = "https://www.federalregister.gov/api/v1/documents.json";
export const DSCA_MAX_ITEMS = 8;
export const DSCA_RAW_BATCH = 3;
export const DSCA_RAW_PAUSE_MS = 120;
export const DSCA_FETCH_TIMEOUT_MS = 9_000;
export const DSCA_USER_AGENT = "CrossCheckGlobe/1.0 (contact@crosscheckglobe.com)";

export type DscaNoticeKind = "proposed" | "sensitivity" | "other";

export type DscaFmsItem = {
  /** Federal Register document_number — 문서 고유번호 */
  id: string;
  documentNumber: string;
  /** 본문의 Transmittal No. (예: "26-103") */
  transmittalNo: string;
  kind: DscaNoticeKind;
  /** 본문에 적힌 그대로의 구매자 (예: "Government of Australia") */
  purchaser: string;
  /** 구매자에서 "Government of" 등을 떼어낸 나라 이름. 못 읽으면 purchaser 그대로 */
  country: string;
  /** Policy Justification 제목 (예: "Australia--Tomahawk Capability Development"). 없으면 "" */
  title: string;
  /** 제목에서 `--` 뒤의 무기 체계 이름. 없으면 "" */
  system: string;
  /** 총 예상 금액(달러). 못 읽으면 null */
  valueUsd: number | null;
  /** 본문에 적힌 금액 표현 (예: "$300 million"). 없으면 "" */
  valueText: string;
  /** Date Report Delivered to Congress (원문 표기). 없으면 "" */
  congressNotified: string;
  /** 기술 민감도 보고 등에서 읽은 설명 첫머리. 제안 통보에는 "" */
  summary: string;
  /** 연방관보 게재일(YYYY-MM-DD) */
  publishedDate: string;
  /** 연방관보 원문 문서 주소 */
  sourceUrl: string;
};

export type DscaSourceStatus = {
  id: string;
  name: string;
  ok: boolean;
  count: number;
  httpStatus?: number | null;
  note?: string;
};

export type DscaFmsFeedPayload = {
  ok: boolean;
  fetchedAt: string;
  items: DscaFmsItem[];
  sources: DscaSourceStatus[];
};

export type FederalRegisterSearchHit = {
  documentNumber: string;
  title: string;
  publicationDate: string;
  htmlUrl: string;
  rawTextUrl: string;
};

/** 연방관보 API 검색 주소 — 국방부의 「Arms Sales Notification」 최신순 */
export function buildFederalRegisterSearchUrl(perPage: number = DSCA_MAX_ITEMS): string {
  const params = new URLSearchParams();
  params.set("conditions[term]", '"Arms Sales Notification"');
  params.append("conditions[agencies][]", "defense-department");
  params.set("order", "newest");
  params.set("per_page", String(perPage));
  params.set("format", "json");
  for (const field of ["document_number", "title", "publication_date", "html_url", "raw_text_url"]) {
    params.append("fields[]", field);
  }
  return `${DSCA_FEDERAL_REGISTER_API_URL}?${params.toString()}`;
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isFederalRegisterUrl(url: string): boolean {
  return /^https:\/\/www\.federalregister\.gov\//.test(url);
}

/** 연방관보 검색 응답에서 국방부 「Arms Sales Notification」 문서만 고른다 */
export function parseFederalRegisterSearch(json: unknown): FederalRegisterSearchHit[] {
  if (!json || typeof json !== "object") return [];
  const results = (json as { results?: unknown }).results;
  if (!Array.isArray(results)) return [];
  const hits: FederalRegisterSearchHit[] = [];
  for (const entry of results) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const documentNumber = readString(row.document_number);
    const title = readString(row.title);
    const publicationDate = readString(row.publication_date);
    const htmlUrl = readString(row.html_url);
    const rawTextUrl = readString(row.raw_text_url);
    if (!documentNumber || !title || !publicationDate) continue;
    if (!/arms sales notification/i.test(title)) continue;
    if (!isFederalRegisterUrl(htmlUrl) || !isFederalRegisterUrl(rawTextUrl)) continue;
    hits.push({ documentNumber, title, publicationDate, htmlUrl, rawTextUrl });
  }
  return hits.slice(0, DSCA_MAX_ITEMS);
}

/** Federal Register 원문(raw text)은 HTML `<pre>` 안에 평문이 들어 있다 — 태그만 걷어 낸다 */
export function noticeHtmlToText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/\r\n?/g, "\n");
}

function cleanLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** "Government of Australia" → "Australia". 알려진 수식어만 떼고, 모르면 그대로 둔다 */
export function normalizePurchaserCountry(purchaser: string): string {
  let s = cleanLine(purchaser).replace(/\.$/, "");
  s = s.replace(/^the\s+/i, "");
  const prefix =
    /^(?:(?:Federal\s+)?Government|Kingdom|Republic|State|Sultanate|Principality|Grand\s+Duchy|Emirate|Hashemite\s+Kingdom|Federative\s+Republic|Commonwealth)\s+of\s+/i;
  for (let i = 0; i < 2; i += 1) {
    const next = s.replace(prefix, "").replace(/^the\s+/i, "");
    if (next === s) break;
    s = next;
  }
  return s.trim();
}

const VALUE_MULTIPLIERS: Record<string, number> = {
  trillion: 1e12,
  billion: 1e9,
  million: 1e6,
  thousand: 1e3,
};

function toUsd(numberText: string, unit?: string): number | null {
  const n = Number(numberText.replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  const mult = unit ? VALUE_MULTIPLIERS[unit.toLowerCase()] ?? 1 : 1;
  return n * mult;
}

/** 제목 줄 "POLICY JUSTIFICATION" 다음(또는 같은 줄 뒤)의 첫 줄을 읽는다 */
export function extractPolicyTitle(text: string): string {
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i]!.trim();
    const inline = trimmed.match(/^POLICY\s+JUSTIFICATION\s+(.+)$/i);
    if (inline) return cleanLine(inline[1]!);
    if (!/^POLICY\s+JUSTIFICATION$/i.test(trimmed)) continue;
    for (let j = i + 1; j < lines.length; j += 1) {
      const line = cleanLine(lines[j]!);
      if (line) return line;
    }
  }
  return "";
}

export type ParsedArmsNotice = {
  transmittalNo: string;
  kind: DscaNoticeKind;
  purchaser: string;
  country: string;
  title: string;
  system: string;
  valueUsd: number | null;
  valueText: string;
  congressNotified: string;
  summary: string;
};

/** 연방관보에 실린 DSCA 36(b) 통보 본문에서 나라·무기·금액·전달번호를 읽는다 */
export function parseArmsSalesNoticeText(raw: string): ParsedArmsNotice {
  const text = noticeHtmlToText(raw);

  let kind: DscaNoticeKind = "other";
  if (/REPORT\s+OF\s+ENHANCEMENT\s+OR\s+UPGRADE\s+OF\s+SENSITIVITY/i.test(text)) kind = "sensitivity";
  else if (/Notice\s+of\s+Proposed\s+Issuance\s+of\s+Letter\s+of\s+Offer/i.test(text)) kind = "proposed";

  const bracket = text.match(/\[\s*Transmittal\s+No\.?\s*([^\]\n]+)\]/i);
  const plain = text.match(/Transmittal\s+No\.?\s*([^\n]+)/i);
  const transmittalNo = cleanLine(bracket?.[1] ?? plain?.[1] ?? "").slice(0, 40);

  const purchaserMatch = text.match(/\(i\)\s*(?:Prospective\s+Purchaser|Purchaser)\s*:\s*([^\n]+)/i);
  const purchaser = cleanLine(purchaserMatch?.[1] ?? "").slice(0, 160);
  let country = purchaser ? normalizePurchaserCountry(purchaser) : "";

  // POLICY JUSTIFICATION 바로 다음 줄이 보통 "Country--Weapon System" 제목이다.
  // 본문 앞 "Transmittal ..., Policy Justification, and Sensitivity of Technology" 문장의
  // 같은 낱말을 붙잡지 않도록, 줄 하나가 "POLICY JUSTIFICATION"인 제목을 찾는다.
  let title = "";
  let system = "";
  const policyTitle = extractPolicyTitle(text);
  if (policyTitle) {
    const candidate = policyTitle.slice(0, 180);
    const sep = candidate.match(/^(.{2,60}?)\s*(?:--|—|–)\s*(.+)$/);
    if (sep) {
      title = candidate;
      system = cleanLine(sep[2]);
      if (!country) country = normalizePurchaserCountry(sep[1]);
    } else if (!/^\(\w+\)/.test(candidate)) {
      title = candidate;
    }
  }

  // 금액: 총계 줄(TOTAL ... $X)을 먼저 보고, 없으면 본문의 "estimated total cost/value ... $X"
  const totalMatch = text.match(
    /\bTOTAL\b[\s.]*\$\s*([\d,]+(?:\.\d+)?)\s*(trillion|billion|million|thousand)?/i,
  );
  const estMatch = text.match(
    /estimated\s+total\s+(?:cost|value)[^$\n]{0,40}\$\s*([\d,]+(?:\.\d+)?)\s*(trillion|billion|million|thousand)?/i,
  );
  const valueMatch = totalMatch ?? estMatch;
  const valueUsd = valueMatch ? toUsd(valueMatch[1]!, valueMatch[2]) : null;
  const valueText = valueMatch
    ? `$${valueMatch[1]!}${valueMatch[2] ? ` ${valueMatch[2]!.toLowerCase()}` : ""}`
    : "";

  const congressMatch = text.match(
    /Date\s+Report\s+Delivered\s+to\s+Congress\s*:\s*([A-Za-z]+\.?\s+\d{1,2},\s*\d{4})/i,
  );
  const congressNotified = cleanLine(congressMatch?.[1] ?? "").replace(/\.$/, "");

  // 제안 통보는 제목·금액이 이미 있고, 기술 민감도 보고만 설명 첫머리를 남긴다
  let summary = "";
  if (kind === "sensitivity") {
    const descMatch = text.match(/\(iii\)\s*Description[^:]*:\s*([\s\S]*?)(?=\n\s*\(iv\)\s)/i);
    const desc = cleanLine(descMatch?.[1] ?? "");
    if (desc) summary = desc.length > 220 ? `${desc.slice(0, 219).trimEnd()}…` : desc;
  }

  return {
    transmittalNo,
    kind,
    purchaser,
    country,
    title,
    system,
    valueUsd,
    valueText,
    congressNotified,
    summary,
  };
}

/** 달러 금액을 $300M · $2.68B처럼 짧게 적는다 */
export function formatUsdCompact(usd: number | null): string {
  if (usd == null || !Number.isFinite(usd)) return "";
  const trim = (value: number): string => {
    const rounded = value >= 100 ? Math.round(value) : value >= 10 ? Math.round(value * 10) / 10 : Math.round(value * 100) / 100;
    return String(rounded);
  };
  if (usd >= 1e12) return `$${trim(usd / 1e12)}T`;
  if (usd >= 1e9) return `$${trim(usd / 1e9)}B`;
  if (usd >= 1e6) return `$${trim(usd / 1e6)}M`;
  if (usd >= 1e3) return `$${trim(usd / 1e3)}K`;
  return `$${Math.round(usd)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

/**
 * DSCA FMS 통보를 읽는다.
 * 1) dsca.mil 직접 주소는 HTTP 상태만 확인한다(이 환경은 403 Akamai 차단).
 * 2) 연방관보 API에서 국방부 「Arms Sales Notification」 최신 8건을 찾고,
 *    3건씩 본문(raw text)을 받아 나라·무기·금액을 추출한다.
 */
export async function loadDscaFmsFeed(
  options: { fetchImpl?: typeof fetch; pauseMs?: number } = {},
): Promise<DscaFmsFeedPayload> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const pauseMs = options.pauseMs ?? DSCA_RAW_PAUSE_MS;
  const fetchedAt = new Date().toISOString();
  const sources: DscaSourceStatus[] = [];

  // 1) dsca.mil 직접 — 상태만 본다
  let directStatus: number | null = null;
  try {
    const res = await fetchImpl(DSCA_DIRECT_URL, {
      headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": BROWSER_UA },
      cache: "no-store",
      signal: AbortSignal.timeout(DSCA_FETCH_TIMEOUT_MS),
    });
    directStatus = res.status;
  } catch {
    directStatus = null;
  }
  sources.push({
    id: "dsca-direct",
    name: "DSCA Major Arms Sales (direct)",
    ok: directStatus === 200,
    httpStatus: directStatus,
    count: 0,
    note:
      directStatus === 200
        ? "reachable; notices below are read from the Federal Register"
        : "blocked or unavailable from this server",
  });

  // 2) 연방관보 검색
  let hits: FederalRegisterSearchHit[] = [];
  try {
    const res = await fetchImpl(buildFederalRegisterSearchUrl(), {
      headers: { Accept: "application/json", "User-Agent": DSCA_USER_AGENT },
      cache: "no-store",
      signal: AbortSignal.timeout(DSCA_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`http_${res.status}`);
    hits = parseFederalRegisterSearch(await res.json());
  } catch (error) {
    sources.push({
      id: "federal-register",
      name: "Federal Register — DSCA arms sales notices",
      ok: false,
      count: 0,
      note: error instanceof Error ? error.message : "fetch_failed",
    });
    return { ok: false, fetchedAt, items: [], sources };
  }

  // 3) 각 문서 본문 — 3건씩 받는다
  const items: DscaFmsItem[] = [];
  let failedDetails = 0;
  for (let start = 0; start < hits.length; start += DSCA_RAW_BATCH) {
    const batch = hits.slice(start, start + DSCA_RAW_BATCH);
    const settled = await Promise.allSettled(
      batch.map(async (hit) => {
        const res = await fetchImpl(hit.rawTextUrl, {
          headers: { Accept: "text/plain, text/html;q=0.9, */*;q=0.1", "User-Agent": DSCA_USER_AGENT },
          cache: "no-store",
          signal: AbortSignal.timeout(DSCA_FETCH_TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(`http_${res.status}`);
        return parseArmsSalesNoticeText(await res.text());
      }),
    );
    settled.forEach((result, index) => {
      const hit = batch[index]!;
      if (result.status === "rejected") {
        failedDetails += 1;
        return;
      }
      items.push({
        id: hit.documentNumber,
        documentNumber: hit.documentNumber,
        publishedDate: hit.publicationDate,
        sourceUrl: hit.htmlUrl,
        ...result.value,
      });
    });
    const more = start + DSCA_RAW_BATCH < hits.length;
    if (more && pauseMs > 0) await sleep(pauseMs);
  }

  const ok = hits.length === 0 || items.length > 0;
  sources.push({
    id: "federal-register",
    name: "Federal Register — DSCA arms sales notices",
    ok,
    count: items.length,
    note: failedDetails > 0 ? `${failedDetails} detail fetch failed` : undefined,
  });

  return {
    ok,
    fetchedAt,
    items: ok ? items : [],
    sources,
  };
}
