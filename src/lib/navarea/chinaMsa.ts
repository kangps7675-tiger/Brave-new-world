/**
 * 중국 해사국(MSA) 하이난 해사국 항행경고 수집기 — 발사체·로켓 낙하 / 탄착 위험구역
 * [실응답 확인 2026-12-25]
 *
 * - 목록: https://www.msa.gov.cn/d3340711057b494b8fa09eedc4c5ead9/index.jhtml (海南海事局 · 航行警告)
 *   페이지: 같은 경로의 index_2.jhtml …
 * - 본문: 목록이 가리키는 /html/cnmsa/hxaq/article/... HTML. 같은 경보를 중문·영문으로
 *   따로 올린다(예: 火箭发射—琼航警282/26 ↔ ROCKET FIRING—HN274/26).
 *   여기에선 영문 공고(HNnnn/yy)만 골라 쓴다 — 같은 경보를 두 번 넣지 않기 위해서다.
 *
 * 파이프라인은 JHOD XI 와 같다: 목록 → (새 경보만) 본문 → FeatureCollection →
 * navarea_features 스냅샷(region "CN") 교체. region 을 "XI"로 두면 JHOD XI 스냅샷 교체 때
 * 함께 지워지므로 "CN"을 따로 쓴다(중국 연안 항행경고는 NAVAREA XI 조정국 공고 안에 산다).
 *
 * ── 이번에 확인한 다른 WWNWS 조정국 공개 피드 — 추가하지 않은 이유 ──────────────
 *  · UKHO NAVAREA I  https://msi.admiralty.co.uk/RadioNavigationalWarnings
 *      200 + HTML 파싱 가능. 그러나 약관(admiralty.co.uk/terms-and-conditions)이
 *      "© Crown copyright" · 상업적 이용·재배포 금지(UKHO 사전 서면 허락 필요) →
 *      상업 이용 가능한 공개 피드가 아니라 넣지 않는다.
 *  · 인도 NHO NAVAREA VIII  https://hydrobharat.gov.in/navarea-warnings
 *      기계가 읽을 피드 없음. 링크된 PDF "In-Force Navarea VIII Warnings.pdf" 는
 *      2025-07-07 자(2026-12-25 확인 시점에 17개월째 미갱신)이고, India-WINS
 *      (https://hydrobharat.gov.in/india-wins)는 JS 전용 포털이라 수집 불가.
 *  · 파키스탄 NHO NAVAREA IX  https://hydrography.paknavy.gov.pk/navarea-ix-warnings
 *      Cloudflare 503 "Under Maintenance" (retry-after 3600). 공개 접근 불가.
 *  · 한국 KHOA  https://khoa.go.kr/netWarningList.do
 *      접근·파싱 가능하나 본문 출처가 "11조정국(일본)"인 JHOD NAVAREA XI 미러다
 *      (예: NAVAREA11 0548/26 = JHOD XI 0548/26). 이미 수집하는 JHOD XI 와 같은
 *      경보를 두 번 넣게 되므로 넣지 않는다.
 */

import type { Feature, Geometry } from "geojson";
import type { NavareaFeatureProps } from "./parseNavareaText";

export const CHINA_MSA_ORIGIN = "https://www.msa.gov.cn";
export const CHINA_MSA_LIST_URL =
  "https://www.msa.gov.cn/d3340711057b494b8fa09eedc4c5ead9/index.jhtml";
export const CHINA_MSA_REGION = "CN";

const UA =
  "CrossCheckGlobe-ingest/1.0 (+https://www.crosscheckglobe.com; navigational warning dashboard)";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type ChinaMsaListItem = {
  /** 공고 제목 그대로 (예: "ROCKET FIRING—HN274/26") */
  title: string;
  /** 목록 표기 날짜 (YYYY-MM-DD, 중국 현지) */
  date: string;
  /** 절대 URL */
  url: string;
};

export type ChinaMsaArticle = {
  title: string;
  /** 영문 공고 번호 — "HN274/26" */
  docNo: string | null;
  source: string | null;
  /** 페이지 표기 발행 시각 그대로 ("2026-12-20 20:00", 중국 현지 UTC+8) */
  publishedLocal: string | null;
  /** UTC ISO */
  publishedAt: string | null;
  /** 본문 한 줄씩 */
  body: string;
};

const MONTH_IDX: Readonly<Record<string, number>> = {
  JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
  JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11,
};

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)));
}

function stripTags(s: string): string {
  return decodeEntities(s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "));
}

function cleanText(s: string): string {
  return s.replace(/[\u3000\u00a0]/g, " ").replace(/[ \t]+/g, " ").trim();
}

/** 목록 HTML → 공고 항목. li.main_list_li 안의 a(href) · span.name · span.time */
export function parseChinaMsaListHtml(html: string): ChinaMsaListItem[] {
  const out: ChinaMsaListItem[] = [];
  const re =
    /<li[^>]*class="[^"]*main_list_li[^"]*"[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of html.matchAll(re)) {
    const href = m[1]?.trim();
    const inner = m[2] ?? "";
    if (!href) continue;
    const name = /<span[^>]*class="[^"]*name[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(inner)?.[1] ?? "";
    const time = /<span[^>]*class="[^"]*time[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(inner)?.[1] ?? "";
    const title = cleanText(stripTags(name));
    if (!title) continue;
    out.push({
      title,
      date: cleanText(stripTags(time)),
      url: /^https?:\/\//i.test(href) ? href : `${CHINA_MSA_ORIGIN}${href.startsWith("/") ? "" : "/"}${href}`,
    });
  }
  return out;
}

/** 목록 항목에서 영문 공고 번호(HN274/26)를 꺼낸다. 영문 공고가 아니면 null. */
export function chinaMsaEnglishDocNo(title: string): string | null {
  const m = /(?:—|–|-|\s)\s*HN\s*(\d{1,4})\s*\/\s*(\d{2})\s*$/.exec(title.trim());
  if (!m) return null;
  return `HN${m[1]}/${m[2]}`;
}

/** 발사체·로켓·우주발사 관련 문구가 제목에 있는가 (영문 공고만 수집하므로 영문만 본다) */
export function isChinaMsaLaunchTitle(title: string): boolean {
  return /\b(ROCKET|MISSILE|SPACECRAFT|SPACE\s*LAUNCH|LAUNCH\s*(?:VEHICLE|OPERATIONS?|WINDOW)|RE-?ENTRY|SPACE\s*DEBRIS|FALLING\s*(?:DEBRIS|OBJECT)|WRECKAGE)\b/i.test(
    title,
  );
}

/** 목록에서 수집할 영문 발사·로켓 공고만 고른다 (중복 URL 제거) */
export function selectChinaMsaLaunchItems(items: readonly ChinaMsaListItem[]): ChinaMsaListItem[] {
  const out: ChinaMsaListItem[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (!chinaMsaEnglishDocNo(item.title)) continue;
    if (!isChinaMsaLaunchTitle(item.title)) continue;
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    out.push(item);
  }
  return out;
}

/** "2026-12-20 20:00" (중국 현지 UTC+8) → UTC ISO */
export function chinaMsaLocalToUtcIso(local: string | null | undefined): string | null {
  if (!local) return null;
  const m = /(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(local.trim());
  if (!m) return null;
  const ms = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!) - 8 * 3_600_000;
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().replace(".000Z", "Z");
}

/** 공고 HTML → 제목 · 번호 · 발행시각 · 본문 */
export function parseChinaMsaArticleHtml(html: string): ChinaMsaArticle | null {
  const titleRaw = /<h2[^>]*id="title"[^>]*>([\s\S]*?)<\/h2>/i.exec(html)?.[1];
  const title = titleRaw ? cleanText(stripTags(titleRaw)) : "";
  if (!title) return null;

  const metaSource = /<span>\s*来源[：:]\s*([\s\S]*?)<\/span>/i.exec(html)?.[1];
  const metaDoc = /<span>\s*文号[：:]\s*([\s\S]*?)<\/span>/i.exec(html)?.[1];
  const metaTime = /<span>\s*发布时间[：:]\s*([\s\S]*?)<\/span>/i.exec(html)?.[1];

  const bodyStart = html.search(/<div[^>]*id="ch_p"[^>]*>/i);
  if (bodyStart < 0) return null;
  let rest = html.slice(bodyStart);
  const startTagEnd = rest.indexOf(">");
  rest = startTagEnd >= 0 ? rest.slice(startTagEnd + 1) : rest;
  // 본문 끝 — 하단 버튼줄(.foot_but) 또는 닫는 컨테이너
  const footIdx = rest.search(/<div[^>]*class="[^"]*foot_but[^"]*"/i);
  if (footIdx >= 0) rest = rest.slice(0, footIdx);
  else {
    const endIdx = rest.search(/<!--\s*发布|<\/div>\s*<\/div>\s*<\/div>/i);
    if (endIdx > 0) rest = rest.slice(0, endIdx);
  }
  const paragraphs = [...rest.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) =>
    cleanText(stripTags(m[1] ?? "")),
  );
  const body = (paragraphs.length > 0 ? paragraphs : [cleanText(stripTags(rest))])
    .filter((line) => line.length > 0)
    .join("\n");
  if (!body) return null;

  const docNoRaw = metaDoc ? cleanText(stripTags(metaDoc)) : "";
  const publishedLocal = metaTime ? cleanText(stripTags(metaTime)) : null;
  return {
    title,
    docNo: docNoRaw || chinaMsaEnglishDocNo(title),
    source: metaSource ? cleanText(stripTags(metaSource)) : null,
    publishedLocal,
    publishedAt: chinaMsaLocalToUtcIso(publishedLocal),
    body,
  };
}

/* ───────────────────── 좌표 · 도형 · 발효 시각 ───────────────────── */

function dmsToDecimal(deg: number, min: number, sec: number, hemi: string): number {
  let val = deg + min / 60 + sec / 3600;
  if (hemi === "S" || hemi === "W") val *= -1;
  return val;
}

const COORD_TOKEN_RE = /(\d{1,3})-(\d{1,2}(?:\.\d+)?)(?:-(\d{1,2}(?:\.\d+)?))?\s*([NSEW])/g;

/** 본문의 "19-36.00N 110-55.80E" · "18-26.90N/111-02.09E、…" 좌표를 [lng, lat] 쌍으로 읽는다 */
export function extractChinaMsaCoords(text: string): [number, number][] {
  const tokens = [...text.matchAll(COORD_TOKEN_RE)].map((m) => ({
    deg: Number(m[1]),
    min: Number(m[2]),
    sec: m[3] != null ? Number(m[3]) : 0,
    hemi: m[4]!.toUpperCase(),
  }));
  const out: [number, number][] = [];
  let pendingLat: number | null = null;
  for (const t of tokens) {
    if (t.hemi === "N" || t.hemi === "S") {
      pendingLat = dmsToDecimal(t.deg, t.min, t.sec, t.hemi);
      continue;
    }
    if (pendingLat == null) continue;
    const lng = dmsToDecimal(t.deg, t.min, t.sec, t.hemi);
    if (Number.isFinite(pendingLat) && Number.isFinite(lng)) {
      out.push([Number(lng.toFixed(5)), Number(pendingLat.toFixed(5))]);
    }
    pendingLat = null;
  }
  return out;
}

function radiusNmFromChinaMsaText(text: string): number | null {
  const m =
    /WITHIN\s+([\d.]+)\s*(?:SEA\s*MILES?|NAUTICAL\s*MILES?|N\.?\s*M\.?|NM|MILES?|MI)\b/i.exec(text) ??
    /RADIUS(?:\s+OF)?\s+([\d.]+)\s*(?:SEA\s*MILES?|NAUTICAL\s*MILES?|N\.?\s*M\.?|NM|MILES?|MI)\b/i.exec(text);
  if (!m?.[1]) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function chinaMsaGeometryFromText(text: string): {
  geometry: Geometry | null;
  radiusNm: number | null;
} {
  const coords = extractChinaMsaCoords(text);
  if (coords.length === 0) return { geometry: null, radiusNm: null };

  const radiusNm = radiusNmFromChinaMsaText(text);
  if (radiusNm != null) {
    return { geometry: { type: "Point", coordinates: coords[0]! }, radiusNm };
  }
  if (coords.length >= 3 && /\bAREA(?:\(S\)|S)?\s+BOUND(?:ED)?\s+BY\b|\bLINES?\s+JOINING\b/i.test(text)) {
    const ring = [...coords];
    const first = ring[0]!;
    const last = ring[ring.length - 1]!;
    if (first[0] !== last[0] || first[1] !== last[1]) ring.push(first);
    return { geometry: { type: "Polygon", coordinates: [ring] }, radiusNm: null };
  }
  if (coords.length >= 2 && /\bLINE\s+JOINING\b/i.test(text)) {
    return { geometry: { type: "LineString", coordinates: coords }, radiusNm: null };
  }
  return { geometry: { type: "Point", coordinates: coords[0]! }, radiusNm: null };
}

function utcIso(year: number, month0: number, day: number, hour: number, min: number): string | null {
  const ms = Date.UTC(year, month0, day, hour, min);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  if (d.getUTCMonth() !== ((month0 % 12) + 12) % 12 || d.getUTCDate() !== day) return null;
  return d.toISOString().replace(".000Z", "Z");
}

function settleYear(year: number, month0: number, issuedMonth0: number): number {
  // 연말·연초 넘김: 발행 달보다 6개월 이상 이른 달이면 다음 해로 본다
  return month0 + 6 < issuedMonth0 ? year + 1 : year;
}

/**
 * 중국 해사국 공고의 발효 구간 — 원문에 적힌 시각만 읽는다.
 *   "FROM 2340 UTC TO 0140 UTC DAILY FROM 20 TO 22 DEC"
 *   "FROM 241400 UTC TO 241500 UTC DEC"
 * 못 읽으면 null — 지어내지 않는다.
 */
export function parseChinaMsaWindow(
  text: string,
  issuedIso: string | null,
): { fromIso: string | null; toIso: string | null } {
  const flat = text.replace(/\s+/g, " ").toUpperCase().trim();
  const issuedMs = issuedIso ? Date.parse(issuedIso) : NaN;
  const issued = Number.isFinite(issuedMs) ? new Date(issuedMs) : new Date();
  const year = issued.getUTCFullYear();
  const issuedMonth = issued.getUTCMonth();

  // 1) 매일 반복: FROM 2340 UTC TO 0140 UTC DAILY FROM 20 TO 22 DEC
  {
    const m =
      /FROM\s+(\d{2})(\d{2})\s*UTC\s+TO\s+(\d{2})(\d{2})\s*UTC\s+DAILY\s+(?:FROM\s+)?(\d{1,2})\s*(?:TO|THRU|AND)\s*(\d{1,2})\s+([A-Z]{3})/.exec(
        flat,
      );
    if (m) {
      const month = MONTH_IDX[m[7]!];
      if (month != null) {
        const y = settleYear(year, month, issuedMonth);
        const startDay = Number(m[5]);
        const endDay = Number(m[6]);
        const fromIso = utcIso(y, month, startDay, Number(m[1]), Number(m[2]));
        let toMs = Date.parse(utcIso(y, month, endDay, Number(m[3]), Number(m[4])) ?? "");
        if (Number.isFinite(toMs) && Number(m[3]) * 60 + Number(m[4]) <= Number(m[1]) * 60 + Number(m[2])) {
          toMs += 86_400_000; // 자정을 넘는 창(예: 2340→0140)
        }
        if (fromIso && Number.isFinite(toMs)) {
          return { fromIso, toIso: new Date(toMs).toISOString().replace(".000Z", "Z") };
        }
      }
    }
  }

  // 2) 단일 구간: FROM 241400 UTC TO 241500 UTC DEC
  {
    const m =
      /FROM\s+(\d{2})(\d{2})(\d{2})\s*UTC\s+TO\s+(\d{2})(\d{2})(\d{2})\s*UTC(?:\s+([A-Z]{3}))?/.exec(
        flat,
      );
    if (m) {
      const monthName = m[7] ?? "";
      const month = monthName in MONTH_IDX ? MONTH_IDX[monthName]! : issuedMonth;
      const y = settleYear(year, month, issuedMonth);
      const fromIso = utcIso(y, month, Number(m[1]), Number(m[2]), Number(m[3]));
      const toIso = utcIso(y, month, Number(m[4]), Number(m[5]), Number(m[6]));
      if (fromIso && toIso) return { fromIso, toIso };
    }
  }

  return { fromIso: null, toIso: null };
}

/** 종료 시각이 지났는가 — 발효 구간을 못 읽으면 null(모름: 살려 둔다) */
export function isChinaMsaWarningExpired(
  text: string,
  issuedIso: string | null,
  now: number = Date.now(),
): boolean | null {
  const { toIso } = parseChinaMsaWindow(text, issuedIso);
  if (!toIso) return null;
  const t = Date.parse(toIso);
  if (!Number.isFinite(t)) return null;
  return t <= now;
}

/* ───────────────────────── 공고 → 피처 ───────────────────────── */

function areaHintFromBody(body: string, fallback: string): string {
  const m = /^[A-Z]{2}\d+\/\d+\s+(.+?)\s*\./.exec(body);
  if (m?.[1]) return m[1].trim().slice(0, 60);
  return fallback.slice(0, 60);
}

/**
 * 공고 → navarea_features 스냅샷 피처.
 * id = `CN-26-HN274` (region-연도2자리-문서번호). geometry 는 본문 좌표 원문에서만 만든다.
 */
export function chinaMsaArticleToFeature(
  article: ChinaMsaArticle,
  opts: { now?: number } = {},
): Feature<Geometry, NavareaFeatureProps> | null {
  const docNo = article.docNo ?? chinaMsaEnglishDocNo(article.title);
  if (!docNo) return null;
  const dm = /^([A-Z]{2})(\d{1,4})\/(\d{2})$/.exec(docNo.toUpperCase());
  if (!dm) return null;
  const prefix = dm[1]!;
  const num = dm[2]!.padStart(3, "0");
  const yy = dm[3]!;
  const id = `${CHINA_MSA_REGION}-${yy}-${prefix}${num}`;

  const date = article.publishedAt ?? null;
  if (!date) return null; // 발행 시각을 못 읽으면 넣지 않는다 — 시각을 지어내지 않는다

  const now = opts.now ?? Date.now();
  if (isChinaMsaWarningExpired(article.body, date, now) === true) return null;

  const { geometry, radiusNm } = chinaMsaGeometryFromText(article.body);
  if (!geometry) return null; // 좌표가 없으면 그리지 않는다

  const props: NavareaFeatureProps = {
    id,
    date,
    areaHint: areaHintFromBody(article.body, article.title),
    description: article.body,
    region: CHINA_MSA_REGION,
    source: "msa",
    ...(radiusNm != null ? { radiusNm } : {}),
  };
  return { type: "Feature", geometry, properties: props };
}

/* ───────────────────────── 수집 (Worker 크론) ───────────────────────── */

export type ChinaMsaFetchOptions = {
  /** 목록 몇 페이지를 볼지 (기본 2페이지 = 최근 40건) */
  pages?: number;
  /** 목록 1페이지 주소 덮어쓰기 — 비우면 CHINA_MSA_LIST_URL */
  listUrl?: string;
  /** 테스트용 현재 시각(ms) */
  now?: number;
  /** D1 에 이미 있는 공고 id — 있으면 본문을 다시 받지 않는다 */
  existing?: ReadonlySet<string>;
  /** 요청 사이 간격(ms). 기본 1초 */
  gapMs?: number;
  timeoutMs?: number;
  tries?: number;
};

export type ChinaMsaFetchResult = {
  /** 지금 유효한(만료 전) 중국 해사국 발사·로켓 경고 id */
  activeIds: string[];
  /** 이번에 새로 받아 만든 피처만 */
  newFeatures: Feature<Geometry, NavareaFeatureProps>[];
  /** 이번에 받은 목록 페이지 수 */
  listPages: number;
  /** 이번에 받은 본문 수 */
  fetchedArticles: number;
  errors: string[];
};

async function requestText(url: string, opts: ChinaMsaFetchOptions): Promise<string> {
  const tries = Math.max(1, opts.tries ?? 2);
  const timeoutMs = opts.timeoutMs ?? 20_000;
  let lastError: unknown;
  for (let i = 0; i < tries; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "text/html, */*", "User-Agent": UA },
      });
      if (res.ok) return await res.text();
      lastError = new Error(`China MSA HTTP ${res.status} ${url}`);
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timer);
    }
    if (i < tries - 1) await sleep(1_500 * (i + 1));
  }
  throw lastError instanceof Error ? lastError : new Error(`China MSA fetch failed ${url}`);
}

export function chinaMsaListPageUrl(page: number, baseUrl: string = CHINA_MSA_LIST_URL): string {
  if (page <= 1) return baseUrl;
  return baseUrl.replace(/index\.jhtml$/i, `index_${page}.jhtml`);
}

export async function fetchChinaMsaLaunchHazards(
  opts: ChinaMsaFetchOptions = {},
): Promise<ChinaMsaFetchResult> {
  const pages = Math.max(1, opts.pages ?? 2);
  const gapMs = opts.gapMs ?? 1_000;
  const now = opts.now ?? Date.now();
  const errors: string[] = [];

  const listItems: ChinaMsaListItem[] = [];
  let listPages = 0;
  for (let p = 1; p <= pages; p++) {
    try {
      if (listPages > 0 && gapMs > 0) await sleep(gapMs);
      const html = await requestText(chinaMsaListPageUrl(p, opts.listUrl), opts);
      listPages += 1;
      const items = parseChinaMsaListHtml(html);
      if (items.length === 0) {
        errors.push(`China MSA 목록 ${p}페이지에서 항목 0건`);
        break;
      }
      listItems.push(...items);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : `China MSA 목록 ${p}페이지 실패`);
      break;
    }
  }
  if (listItems.length === 0) {
    throw new Error(errors[0] ?? "China MSA 목록을 받지 못했습니다");
  }

  const candidates = selectChinaMsaLaunchItems(listItems);
  const activeIds: string[] = [];
  const newFeatures: Feature<Geometry, NavareaFeatureProps>[] = [];
  let fetchedArticles = 0;

  for (const [i, item] of candidates.entries()) {
    const docNo = chinaMsaEnglishDocNo(item.title);
    const dm = docNo ? /^([A-Z]{2})(\d+)\/(\d{2})$/.exec(docNo) : null;
    if (!dm) continue;
    const candidateId = `${CHINA_MSA_REGION}-${dm[3]}-${dm[1]}${dm[2]!.padStart(3, "0")}`;

    if (opts.existing?.has(candidateId)) {
      // D1 에 이미 있는 공고 — 본문은 안 받는다. 만료 여부는 D1 설명문으로 worker 가 판단한다.
      activeIds.push(candidateId);
      continue;
    }
    if (i > 0 && gapMs > 0) await sleep(gapMs);
    try {
      const html = await requestText(item.url, opts);
      fetchedArticles += 1;
      const article = parseChinaMsaArticleHtml(html);
      if (!article) {
        errors.push(`China MSA ${candidateId}: 본문 형식 인식 실패`);
        continue;
      }
      const feature = chinaMsaArticleToFeature(article, { now });
      if (!feature) {
        // 만료됐거나 좌표·시각이 없는 공고 — 스냅샷에 넣지 않는다
        continue;
      }
      activeIds.push(feature.properties.id);
      newFeatures.push(feature);
    } catch (error) {
      errors.push(
        error instanceof Error ? error.message : `China MSA ${item.title} 본문 실패`,
      );
    }
  }

  return { activeIds, newFeatures, listPages, fetchedArticles, errors };
}
