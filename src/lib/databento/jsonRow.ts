/**
 * Databento Historical `encoding=json` 한 줄을 읽는다.
 *
 * Databento JSON 레코드는 `ts_event`를 맨 위가 아니라 레코드 머리 `hd` 안에 둔다.
 * 기본값(`pretty_ts=false`)이면 그 값은 나노초 문자열이고, 가격도 1e-9 고정소수점 문자열이다.
 * `symbol`은 `map_symbols=true`를 줄 때만 붙고, 연속 계약을 물어도 실제 월물 이름(예: CLF7)이 온다.
 *
 * 예전 코드는 `row.ts_event`를 맨 위에서 찾았고 `Date.parse`로만 읽어, 봉을 한 개도 못 건졌다.
 * 그래서 일봉 경로는 늘 Yahoo로 떨어졌고, 1초봉 경로는 늘 빈 값이었다(2026-12-20 점검).
 */

export type DatabentoOhlcvRow = {
  /** `map_symbols=true`일 때 붙는 원래 심볼. 없으면 null */
  symbol: string | null;
  close: number;
  tsMs: number;
};

type RawRow = {
  hd?: { ts_event?: unknown } | null;
  ts_event?: unknown;
  close?: unknown;
  symbol?: unknown;
};

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** 고정소수점 원값(1e-9 단위)이면 내린다. `pretty_px=true` 값은 그대로 둔다 */
export function normalizeDatabentoPrice(raw: number): number {
  if (Math.abs(raw) >= 1e6) return raw / 1e9;
  return raw;
}

/** 나노초·마이크로초·밀리초 숫자, 나노초 숫자 문자열, ISO 문자열을 epoch ms로 */
export function parseDatabentoTsMs(ts: unknown): number | null {
  if (ts == null) return null;
  if (typeof ts === "number") {
    if (!Number.isFinite(ts)) return null;
    if (ts > 1e17) return Math.floor(ts / 1e6);
    if (ts > 1e14) return Math.floor(ts / 1e3);
    return ts;
  }
  if (typeof ts !== "string") return null;
  const trimmed = ts.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return parseDatabentoTsMs(Number(trimmed));
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/** JSON 한 줄 → 봉. 종가나 시각을 못 읽으면 null */
export function parseDatabentoOhlcvLine(line: string): DatabentoOhlcvRow | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  let row: RawRow;
  try {
    row = JSON.parse(trimmed) as RawRow;
  } catch {
    return null;
  }
  if (!row || typeof row !== "object") return null;
  const closeRaw = finiteNumber(row.close);
  const tsMs = parseDatabentoTsMs(row.hd?.ts_event ?? row.ts_event);
  if (closeRaw == null || tsMs == null) return null;
  const symbol = typeof row.symbol === "string" && row.symbol.trim() ? row.symbol.trim() : null;
  return { symbol, close: normalizeDatabentoPrice(closeRaw), tsMs };
}

/** 응답 본문 전체 → 시각 순 봉 목록 */
export function parseDatabentoOhlcvBody(text: string): DatabentoOhlcvRow[] {
  const rows: DatabentoOhlcvRow[] = [];
  for (const line of text.split("\n")) {
    const row = parseDatabentoOhlcvLine(line);
    if (row) rows.push(row);
  }
  rows.sort((a, b) => a.tsMs - b.tsMs);
  return rows;
}

const MONTH_CODES = "FGHJKMNQUVXZ";

/**
 * 심볼의 상품 뿌리. "CL.c.0" → "CL", 실제 월물 "CLF7"·"CLF27" → "CL".
 * 월물 꼴이 아니면 점 앞까지를 돌려준다.
 */
export function databentoRootSymbol(symbol: string): string {
  const head = symbol.split(".")[0] ?? symbol;
  const month = new RegExp(`^([A-Z0-9]{1,3}?)[${MONTH_CODES}]\\d{1,2}$`).exec(head);
  if (month?.[1]) return month[1];
  return head;
}

/** Databento 요청에 늘 붙이는 서식 — 가격·시각을 읽기 쉬운 꼴로, 심볼을 줄마다 */
export const DATABENTO_JSON_PARAMS: Readonly<Record<string, string>> = {
  encoding: "json",
  pretty_px: "true",
  pretty_ts: "true",
  map_symbols: "true",
};
