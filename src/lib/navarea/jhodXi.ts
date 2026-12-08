/**
 * JHOD NAVAREA XI 수집기 (일본 해상보안청 해양정보부)  [실응답 확인 2026-12-08]
 *
 * 예전 공개 TXT(`/TUHO/freetext/NavareaXI.txt`)는 404로 사라졌다(2023년 개편).
 * 지금은 CGI 두 개로만 준다.
 *   목록: POST /TUHO/keiho/cgi/warnings.cgi   (YEAR, TYPE=NAVAREA11, LANG=JP) → XML
 *   본문: GET  /TUHO/keiho/cgi/disp_warnings.cgi?TYPE=NAVAREA11&TANA=<tana>&LANG=JP → HTML
 * 본문은 영어, 발표시각(発表日時)은 JST다. LANG=EN은 빈 응답이라 JP로 받는다.
 *
 * 파서(parseNavareaText)는 "NO.26-0539 Date:2026/12/08 00 UTC" 헤더를 읽으므로
 * 여기서 JST를 UTC로 바꿔 그 형식으로 다시 조립해 넘긴다.
 *
 * 요청 수를 아끼려고 D1에 이미 있는 경보 본문은 다시 받지 않는다(경보 본문은 발행 뒤
 * 바뀌지 않고, 정정은 새 번호로 온다). 평소 한 번 도는 데 목록 1 + 유효목록 1 + 신규 몇 건이면 끝난다.
 */

import type { Feature, Geometry } from "geojson";
import { parseNavareaText, type NavareaFeatureProps } from "./parseNavareaText";

const JHOD_ORIGIN = "https://www1.kaiho.mlit.go.jp";
const LIST_URL = `${JHOD_ORIGIN}/TUHO/keiho/cgi/warnings.cgi`;
const DISP_URL = `${JHOD_ORIGIN}/TUHO/keiho/cgi/disp_warnings.cgi`;

const UA = "conflict-view-ingest/1.0 (+https://conflict-view.vercel.app; NAVAREA dashboard)";

export type JhodXiOptions = {
  /** 현재 시각(ms). 테스트용 */
  now?: number;
  /** 요청 사이 간격(ms). 기본 1.2초 */
  gapMs?: number;
  /** 한 번에 새로 받을 본문 상한. 넘으면 다음 크론에서 이어 받는다. 기본 24 */
  maxNewMessages?: number;
  /** 요청 타임아웃(ms). 기본 20초 */
  timeoutMs?: number;
  /** 시도 횟수. 크론에서는 1 */
  tries?: number;
};

export type JhodXiListItem = {
  /** tana = "YYNNNN" (예: 260539) */
  tana: string;
  /** 연도 2자리 */
  yy: string;
  /** 경보 번호 4자리 */
  num: string;
  title: string;
  category: string;
};

export type JhodXiMessage = {
  /** D1 id — 파서가 만드는 형식과 같다: XI-26-0539 */
  id: string;
  num: string;
  yy: string;
  dateIso: string;
  body: string;
};

/** D1에 이미 있는 XI 경보 (본문·발행시각만 있으면 된다) */
export type JhodXiExisting = { description: string; dateIso: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)));
}

function xmlTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i"));
  if (!m?.[1]) return "";
  return decodeEntities(m[1]).trim();
}

/** warnings.cgi 응답(XML) → 최신 번호 순 목록. 응답이 비면 빈 배열. */
export function parseJhodWarningsXml(xml: string): JhodXiListItem[] {
  const out: JhodXiListItem[] = [];
  for (const m of xml.matchAll(/<Member>([\s\S]*?)<\/Member>/gi)) {
    const block = m[1] ?? "";
    const tana = xmlTag(block, "tana");
    if (!/^\d{6}$/.test(tana)) continue;
    out.push({
      tana,
      yy: tana.slice(0, 2),
      num: tana.slice(2),
      title: xmlTag(block, "title"),
      category: xmlTag(block, "categoly") || xmlTag(block, "category"),
    });
  }
  out.sort((a, b) => b.tana.localeCompare(a.tana));
  return out;
}

/** "2026年12月08日 09時"(JST) → "2026-12-08T00:00:00Z". 발표시각은 시 단위다. */
export function jstStampToIso(header: string): string | undefined {
  const m = header.match(/(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日\s*(\d{1,2})時/);
  if (!m) return undefined;
  const [, yy, mo, dd, hh] = m;
  const utcMs = Date.UTC(Number(yy), Number(mo) - 1, Number(dd), Number(hh), 0, 0) - 9 * 3_600_000;
  return new Date(utcMs).toISOString().replace(".000Z", "Z");
}

/** 헤더의 발표시각과 본문을 꺼낸다. 경보가 아닌 페이지면 null. */
export function parseJhodMessageHtml(
  html: string,
  expect?: { yy: string; num: string },
): { yy: string; num: string; dateIso: string; body: string } | null {
  const head = html.match(/NO\.(\d{2})-(\d{4})[^<\n]*発表日時：([^<\n]+)/);
  if (!head) return null;
  const [, yy, num] = head;
  if (!yy || !num) return null;
  if (expect && (expect.yy !== yy || expect.num !== num)) return null;
  const dateIso = jstStampToIso(head[0]);
  if (!dateIso) return null;

  const start = (head.index ?? 0) + head[0].length;
  let rest = html.slice(start);
  // 헤더를 닫는 STRONG 태그 뒤부터 본문
  const bodyStart = rest.search(/<\/STRONG>/i);
  if (bodyStart >= 0) rest = rest.slice(bodyStart + "</STRONG>".length);
  rest = rest.split(/<\/body>/i)[0] ?? rest;
  const text = decodeEntities(
    rest.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/\r/g, ""),
  );
  const body = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .join("\n");
  if (!body) return null;
  return { yy, num, dateIso, body };
}

/** 파서가 읽는 형식으로 다시 조립한다. */
export function jhodMessagesToText(messages: JhodXiMessage[]): string {
  return messages
    .map((m) => {
      const [, mo, dd] = m.dateIso.slice(0, 10).split("-");
      const hh = m.dateIso.slice(11, 13);
      return `NO.${m.yy}-${m.num} Date:${m.dateIso.slice(0, 4)}/${mo}/${dd} ${hh} UTC\n${m.body}`;
    })
    .join("\n\n");
}

/** 유효목록(有効一覧) 본문에서 번호를 꺼낸다. "0509 0522 … 0536/26." */
export function parseInForceNumbers(body: string): { numbers: string[]; yy: string | null } {
  const listMatch = body.match(/((?:\d{4}\s+)*\d{4})\/(\d{2})\./);
  if (!listMatch?.[1] || !listMatch[2]) return { numbers: [], yy: null };
  const numbers = listMatch[1]
    .split(/\s+/)
    .map((n) => n.trim())
    .filter((n) => /^\d{4}$/.test(n));
  return { numbers, yy: listMatch[2] };
}

function isInForceBulletin(item: JhodXiListItem): boolean {
  return /有効一覧/.test(item.title);
}

async function request(url: string, init: RequestInit, opts: JhodXiOptions): Promise<Response> {
  const tries = Math.max(1, opts.tries ?? 2);
  const timeoutMs = opts.timeoutMs ?? 20_000;
  let lastError: unknown;
  for (let i = 0; i < tries; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: { "User-Agent": UA, ...(init.headers ?? {}) },
      });
      if (res.ok) return res;
      lastError = new Error(`JHOD HTTP ${res.status} ${url}`);
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timer);
    }
    if (i < tries - 1) await sleep(2_000 * (i + 1));
  }
  throw lastError instanceof Error ? lastError : new Error(`JHOD fetch failed ${url}`);
}

async function fetchList(year: number, opts: JhodXiOptions): Promise<JhodXiListItem[]> {
  const res = await request(
    LIST_URL,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
      body: `YEAR=${year}&TYPE=NAVAREA11&LANG=JP`,
    },
    opts,
  );
  return parseJhodWarningsXml(await res.text());
}

async function fetchMessage(
  item: JhodXiListItem,
  opts: JhodXiOptions,
): Promise<JhodXiMessage | null> {
  const res = await request(
    `${DISP_URL}?TYPE=NAVAREA11&TANA=${encodeURIComponent(item.tana)}&LANG=JP`,
    { method: "GET" },
    opts,
  );
  const parsed = parseJhodMessageHtml(await res.text(), { yy: item.yy, num: item.num });
  if (!parsed) return null;
  return {
    id: `XI-${parsed.yy}-${parsed.num}`,
    num: parsed.num,
    yy: parsed.yy,
    dateIso: parsed.dateIso,
    body: parsed.body,
  };
}

export type JhodXiSnapshot = {
  /** 지금 유효한 경보 id (XI-yy-nnnn). 호출부는 이 id만 D1에 남긴다 */
  activeIds: string[];
  /** D1에 없어서 이번에 새로 만든 feature만 */
  newFeatures: Feature<Geometry, NavareaFeatureProps>[];
  /** 이번에 새로 받은 본문 수 */
  fetched: number;
  /** 본문을 아직 못 받아 다음 차례로 미룬 수 */
  pending: number;
  /** 유효목록(有効一覧) 발행 시각 */
  bulletinDate?: string;
  /** 유효목록을 못 찾음 — 이때는 유효 경보 판정이 약해진다 */
  missingBulletin: boolean;
  errors: string[];
};

/**
 * JHOD XI 유효 경보 스냅샷.
 * `existing`(D1에 있는 XI 경보)은 본문을 다시 받지 않고, 그 안의 설명문으로 취소 판정만 함께 한다.
 */
export async function fetchJhodXiSnapshot(
  existing: ReadonlyMap<string, JhodXiExisting> = new Map(),
  opts: JhodXiOptions = {},
): Promise<JhodXiSnapshot> {
  const now = opts.now ?? Date.now();
  const gapMs = opts.gapMs ?? 1_200;
  const maxNew = Math.max(1, opts.maxNewMessages ?? 24);
  const errors: string[] = [];
  const nowDate = new Date(now);
  const nowYear = nowDate.getUTCFullYear();

  // 연말·연초에는 지난해 12월 경보가 아직 유효하다
  const years = [nowYear];
  if (nowDate.getUTCMonth() <= 1) years.push(nowYear - 1);

  const list: JhodXiListItem[] = [];
  for (const [i, year] of years.entries()) {
    if (i && gapMs > 0) await sleep(gapMs);
    try {
      list.push(...(await fetchList(year, opts)));
    } catch (error) {
      errors.push(error instanceof Error ? error.message : `JHOD list ${year} failed`);
    }
  }
  if (list.length === 0) throw new Error(errors[0] ?? "JHOD XI 목록을 받지 못했습니다");

  // 유효목록(有効一覧)이 있으면 그 번호가 기준, 없으면 최신 번호로 대신한다
  const bulletinItem = list.find(isInForceBulletin);
  const fetchedMessages: JhodXiMessage[] = [];
  let bulletinDate: string | undefined;
  let inForceNums: string[] = [];

  if (bulletinItem) {
    try {
      const bulletin = await fetchMessage(bulletinItem, opts);
      if (bulletin) {
        fetchedMessages.push(bulletin);
        bulletinDate = bulletin.dateIso;
        inForceNums = parseInForceNumbers(bulletin.body).numbers;
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "JHOD 유효목록 본문 실패");
    }
  }

  const wantedIds = new Set<string>();
  for (const num of inForceNums) {
    if (bulletinItem) wantedIds.add(`XI-${bulletinItem.yy}-${num}`);
  }
  // 유효목록 발행 뒤에 나온 번호(정정·신규) — 번호가 더 큰 것
  for (const item of list) {
    if (bulletinItem && item.tana <= bulletinItem.tana) continue;
    wantedIds.add(`XI-${item.yy}-${item.num}`);
  }
  if (wantedIds.size === 0) {
    for (const item of list.slice(0, 12)) wantedIds.add(`XI-${item.yy}-${item.num}`);
  }

  const wanted: JhodXiListItem[] = [];
  for (const id of wantedIds) {
    if (existing.has(id)) continue; // D1 행 재사용 — 본문 요청 생략
    const item = list.find((x) => `XI-${x.yy}-${x.num}` === id);
    if (item) wanted.push(item);
  }

  let fetched = 0;
  const limited = wanted.slice(0, maxNew);
  const pending = wanted.length - limited.length;
  if (pending > 0) errors.push(`JHOD XI 본문 ${pending}건은 다음 차례로 미뤘습니다`);
  for (const [i, item] of limited.entries()) {
    if (i && gapMs > 0) await sleep(gapMs);
    try {
      const msg = await fetchMessage(item, opts);
      if (msg) {
        fetchedMessages.push(msg);
        fetched += 1;
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : `JHOD ${item.tana} 실패`);
    }
  }

  // 취소 판정은 이번에 받은 본문 + D1에 있는 본문을 함께 봐야 맞다
  const reusedMessages: JhodXiMessage[] = [];
  for (const id of wantedIds) {
    const row = existing.get(id);
    if (!row) continue;
    const [, yy, num] = id.split("-");
    if (!yy || !num) continue;
    reusedMessages.push({ id, yy, num, dateIso: row.dateIso, body: row.description });
  }

  const text = jhodMessagesToText([...fetchedMessages, ...reusedMessages]);
  const parsed = parseNavareaText(text, { source: "jhod", jhodRegion: "XI" });

  const activeIds: string[] = [];
  const newFeatures: Feature<Geometry, NavareaFeatureProps>[] = [];
  for (const f of parsed.features) {
    const props = f.properties as NavareaFeatureProps;
    if ((props.description ?? "").includes("WARNING MESSAGES IN FORCE")) continue; // 유효목록 자체는 그리지 않는다
    activeIds.push(props.id);
    if (!existing.has(props.id)) {
      newFeatures.push({ ...f, properties: props } as Feature<Geometry, NavareaFeatureProps>);
    }
  }

  return {
    activeIds,
    newFeatures,
    fetched,
    pending,
    bulletinDate,
    missingBulletin: !bulletinItem || !bulletinDate,
    errors,
  };
}
