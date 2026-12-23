/**
 * 유럽 천연가스 저장고 충전율 — GIE AGSI+(Aggregated Gas Storage Inventory).
 *
 *  - EU 전체: `https://agsi.gie.eu/api?type=eu&size=2`
 *  - 주요국: `https://agsi.gie.eu/api?country=DE|IT|FR|NL&size=2`
 *
 * AGSI+ API 는 등록 사용자에게 개인 키(`x-key`, 무료 발급 agsi.gie.eu/account)를 준다.
 * 키 없이 기본 User-Agent 로 부르면 HTTP 200 이지만 `{"error":"access denied",
 * "message":"Invalid or missing API key"}` 와 빈 data 가 온다(2026-12-19 확인).
 * 같은 엔드포인트가 AGSI+ 공개 웹 화면에 쓰는 브라우저 User-Agent 로는 키 없이도
 * 최신 가스데이 값을 돌려준다(같은 날 curl 로 확인). 그래서 `GIE_API_KEY` 가 있으면
 * 키 헤더로, 없으면 공개 화면과 같은 브라우저 요청으로 읽는다. 둘 다 거부되면
 * 값을 지어내지 않고 `available:false`, `needsKey:"GIE_API_KEY"` 를 돌려준다.
 *
 * 받은 값만 쓴다. 하루 변화(%p)는 최신 가스데이와 그 직전 가스데이의 `full` 차이다.
 * 순유입·순인출은 GIE `netWithdrawal`(GWh/d, 양수 = 인출, 음수 = 주입)을 그대로 싣는다.
 */

export const AGSI_API_BASE = "https://agsi.gie.eu/api";
export const AGSI_SITE_URL = "https://agsi.gie.eu/";
export const AGSI_ACCOUNT_URL = "https://agsi.gie.eu/account";

/** AGSI+ 공개 화면이 스스로 쓰는 브라우저 요청 — 키가 없을 때 같은 공개 데이터를 읽는다 */
export const AGSI_PUBLIC_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
/** 키를 보낼 때의 클라이언트 이름 */
export const AGSI_KEYED_UA = "CrossCheckGlobe/1.0 eu-gas-storage (agsi.gie.eu)";

export const EU_GAS_COUNTRIES = [
  { code: "DE", nameKo: "독일", nameEn: "Germany" },
  { code: "IT", nameKo: "이탈리아", nameEn: "Italy" },
  { code: "FR", nameKo: "프랑스", nameEn: "France" },
  { code: "NL", nameKo: "네덜란드", nameEn: "Netherlands" },
] as const;

export type EuGasCountryCode = (typeof EU_GAS_COUNTRIES)[number]["code"];

export type AgsiStatus = "E" | "C" | "N";

export type EuGasSnapshot = {
  ok: boolean;
  /** 최신 가스데이 (YYYY-MM-DD) */
  gasDay: string | null;
  /** 충전율 (%) — GIE `full` */
  fillPct: number | null;
  /** 직전 가스데이 대비 충전율 변화 (%p). 직전 공개일이 없으면 null */
  fillChangePctPt: number | null;
  previousGasDay: string | null;
  previousFillPct: number | null;
  /** 저장 중인 가스 (TWh) */
  gasInStorageTwh: number | null;
  /** 기술 작업용량 (TWh) */
  workingGasVolumeTwh: number | null;
  /** 주입 (GWh/d) */
  injectionGwhD: number | null;
  /** 인출 (GWh/d) */
  withdrawalGwhD: number | null;
  /** GIE netWithdrawal (GWh/d). 양수 = 순인출, 음수 = 순주입 */
  netWithdrawalGwhD: number | null;
  /** E = estimated, C = confirmed, N = no data */
  status: AgsiStatus | null;
  updatedAt: string | null;
  error?: string;
};

export type EuGasCountry = EuGasSnapshot & {
  code: EuGasCountryCode;
  nameKo: string;
  nameEn: string;
};

export type EuGasStoragePayload = {
  /** EU 전체 또는 한 나라라도 받았으면 true */
  ok: boolean;
  /** `ok` 와 같은 뜻 — 화면이 "자료 있음/없음"을 이 이름으로도 읽는다 */
  available: boolean;
  fetchedAt: string;
  /** EU 전체 최신 가스데이 */
  gasDay: string | null;
  eu: EuGasSnapshot;
  countries: EuGasCountry[];
  /** 키 없이 공개 요청이 거부됐을 때 — GIE_API_KEY 를 설정하면 키 헤더로 읽는다 */
  needsKey?: "GIE_API_KEY";
  notes: string[];
  error?: string;
};

const FETCH_TIMEOUT_MS = 12_000;
const SERIES_SIZE = 2;

export function agsiApiUrl(scope: { type: "eu" } | { country: string }): string {
  if ("type" in scope) return `${AGSI_API_BASE}?type=${scope.type}&size=${SERIES_SIZE}`;
  return `${AGSI_API_BASE}?country=${scope.country}&size=${SERIES_SIZE}`;
}

/** GIE 가 키 없음·잘못된 키로 거절했는지 */
export function isAgsiAccessDenied(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  const error = (payload as { error?: unknown }).error;
  const message = (payload as { message?: unknown }).message;
  const text = `${typeof error === "string" ? error : ""} ${typeof message === "string" ? message : ""}`;
  return /access denied|api key/i.test(text);
}

function parseNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.toLowerCase() === "null" || text.toUpperCase() === "N/A") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function isoDateOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  return match ? match[1]! : null;
}

function statusOf(value: unknown): AgsiStatus | null {
  if (value === "E" || value === "C" || value === "N") return value;
  return null;
}

export type AgsiRow = {
  gasDay: string;
  fillPct: number | null;
  gasInStorageTwh: number | null;
  workingGasVolumeTwh: number | null;
  injectionGwhD: number | null;
  withdrawalGwhD: number | null;
  netWithdrawalGwhD: number | null;
  status: AgsiStatus | null;
  updatedAt: string | null;
};

/** AGSI+ 응답 JSON → 가스데이 내림차순(최신 먼저) 행 목록. 같은 날짜는 먼저 온 행을 쓴다. */
export function parseAgsiRows(payload: unknown): AgsiRow[] {
  const rawRows =
    payload && typeof payload === "object" && Array.isArray((payload as { data?: unknown }).data)
      ? ((payload as { data: unknown[] }).data ?? [])
      : [];

  const byDate = new Map<string, AgsiRow>();
  for (const raw of rawRows) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const gasDay = isoDateOf(row.gasDayStart);
    if (!gasDay) continue;
    if (byDate.has(gasDay)) continue;
    byDate.set(gasDay, {
      gasDay,
      fillPct: parseNumber(row.full),
      gasInStorageTwh: parseNumber(row.gasInStorage),
      workingGasVolumeTwh: parseNumber(row.workingGasVolume),
      injectionGwhD: parseNumber(row.injection),
      withdrawalGwhD: parseNumber(row.withdrawal),
      netWithdrawalGwhD: parseNumber(row.netWithdrawal),
      status: statusOf(row.status),
      updatedAt: typeof row.updatedAt === "string" && row.updatedAt.trim() !== "" ? row.updatedAt.trim() : null,
    });
  }

  return [...byDate.values()].sort((a, b) => b.gasDay.localeCompare(a.gasDay));
}

/** 최신 행을 요약하고 직전 공개일 충전율과 견준다. 행이 없으면 ok:false */
export function summarizeAgsiRows(rows: readonly AgsiRow[]): EuGasSnapshot {
  const sorted = [...rows].sort((a, b) => b.gasDay.localeCompare(a.gasDay));
  const latest = sorted[0];
  if (!latest) {
    return {
      ok: false,
      gasDay: null,
      fillPct: null,
      fillChangePctPt: null,
      previousGasDay: null,
      previousFillPct: null,
      gasInStorageTwh: null,
      workingGasVolumeTwh: null,
      injectionGwhD: null,
      withdrawalGwhD: null,
      netWithdrawalGwhD: null,
      status: null,
      updatedAt: null,
      error: "no data",
    };
  }

  const previous = sorted[1] ?? null;
  const fillChangePctPt =
    previous && previous.fillPct != null && latest.fillPct != null
      ? round(latest.fillPct - previous.fillPct, 2)
      : null;

  return {
    ok: true,
    gasDay: latest.gasDay,
    fillPct: latest.fillPct,
    fillChangePctPt,
    previousGasDay: previous?.gasDay ?? null,
    previousFillPct: previous?.fillPct ?? null,
    gasInStorageTwh: latest.gasInStorageTwh,
    workingGasVolumeTwh: latest.workingGasVolumeTwh,
    injectionGwhD: latest.injectionGwhD,
    withdrawalGwhD: latest.withdrawalGwhD,
    netWithdrawalGwhD: latest.netWithdrawalGwhD,
    status: latest.status,
    updatedAt: latest.updatedAt,
  };
}

function failedSnapshot(error: string): EuGasSnapshot {
  return { ...summarizeAgsiRows([]), error };
}

/** 라우트가 예외를 잡았을 때 돌려주는 빈 응답 — 값을 지어내지 않는다 */
export function emptyEuGasStoragePayload(error: string): EuGasStoragePayload {
  return {
    ok: false,
    available: false,
    fetchedAt: new Date().toISOString(),
    gasDay: null,
    eu: failedSnapshot(error),
    countries: EU_GAS_COUNTRIES.map((c) => ({
      code: c.code,
      nameKo: c.nameKo,
      nameEn: c.nameEn,
      ...failedSnapshot(error),
    })),
    notes: [],
    error,
  };
}

export class AgsiAccessDeniedError extends Error {
  constructor() {
    super("access_denied");
    this.name = "AgsiAccessDeniedError";
  }
}

async function fetchAgsi(
  fetchImpl: typeof fetch,
  url: string,
  apiKey: string | null,
  timeoutMs: number,
): Promise<unknown> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": apiKey ? AGSI_KEYED_UA : AGSI_PUBLIC_UA,
  };
  if (apiKey) headers["x-key"] = apiKey;

  const res = await fetchImpl(url, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`upstream_http_${res.status}`);
  const json = (await res.json()) as unknown;
  if (isAgsiAccessDenied(json)) throw new AgsiAccessDeniedError();
  return json;
}

function errorText(reason: unknown): string {
  return reason instanceof Error ? reason.message || "fetch_failed" : String(reason);
}

export type LoadEuGasStorageOptions = {
  fetchImpl?: typeof fetch;
  /** undefined면 process.env.GIE_API_KEY, null·""면 키 없이 공개 요청만 */
  apiKey?: string | null;
  timeoutMs?: number;
};

/**
 * EU 전체와 주요국(DE·IT·FR·NL) 저장고를 동시에 읽는다.
 * 한 나라가 실패해도 나머지는 그대로 싣는다. EU 전체가 키 거부로 실패하면 needsKey를 단다.
 */
export async function loadEuGasStorage(
  options: LoadEuGasStorageOptions = {},
): Promise<EuGasStoragePayload> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;
  const apiKey =
    options.apiKey === undefined ? (process.env.GIE_API_KEY?.trim() || null) : options.apiKey?.trim() || null;

  const scopes: Array<{ type: "eu" } | { country: EuGasCountryCode }> = [
    { type: "eu" },
    ...EU_GAS_COUNTRIES.map((c) => ({ country: c.code })),
  ];

  const settled = await Promise.allSettled(
    scopes.map((scope) =>
      fetchAgsi(fetchImpl, agsiApiUrl(scope), apiKey, timeoutMs).then((json) =>
        summarizeAgsiRows(parseAgsiRows(json)),
      ),
    ),
  );

  const euResult = settled[0]!;
  let eu: EuGasSnapshot;
  let euAccessDenied = false;
  if (euResult.status === "fulfilled") {
    eu = euResult.value;
    if (!eu.ok) eu.error = "no AGSI+ rows";
  } else {
    euAccessDenied = euResult.reason instanceof AgsiAccessDeniedError;
    eu = failedSnapshot(euAccessDenied ? "access_denied" : errorText(euResult.reason));
  }

  const countries: EuGasCountry[] = [];
  let countryAccessDenied = 0;
  settled.slice(1).forEach((result, index) => {
    const meta = EU_GAS_COUNTRIES[index]!;
    if (result.status === "fulfilled" && result.value.ok) {
      countries.push({ code: meta.code, nameKo: meta.nameKo, nameEn: meta.nameEn, ...result.value });
    } else if (result.status === "rejected") {
      const denied = result.reason instanceof AgsiAccessDeniedError;
      if (denied) countryAccessDenied += 1;
      countries.push({
        code: meta.code,
        nameKo: meta.nameKo,
        nameEn: meta.nameEn,
        ...failedSnapshot(denied ? "access_denied" : errorText(result.reason)),
      });
    } else {
      countries.push({
        code: meta.code,
        nameKo: meta.nameKo,
        nameEn: meta.nameEn,
        ...failedSnapshot("no AGSI+ rows"),
      });
    }
  });

  const okCountries = countries.filter((c) => c.ok).length;
  const ok = eu.ok || okCountries > 0;
  const needsKey = !ok && (euAccessDenied || countryAccessDenied === EU_GAS_COUNTRIES.length);

  const notes = [
    "GIE AGSI+ (Aggregated Gas Storage Inventory) — agsi.gie.eu.",
    "EU aggregate = type=eu; countries = DE, IT, FR, NL.",
    "Daily change (%p) = latest gas day fill minus previous gas day fill.",
    "Net flow = GIE netWithdrawal (GWh/d). Positive = net withdrawal, negative = net injection.",
    apiKey
      ? "GIE_API_KEY is set: requests carry the x-key header."
      : "No GIE_API_KEY: requests use the same public browser endpoint as the AGSI+ website. Free key: agsi.gie.eu/account.",
  ];

  return {
    ok,
    available: ok,
    fetchedAt: new Date().toISOString(),
    gasDay: eu.gasDay,
    eu,
    countries,
    ...(needsKey ? { needsKey: "GIE_API_KEY" as const } : {}),
    notes,
    ...(ok
      ? {}
      : {
          error: needsKey
            ? "GIE AGSI+ refused the request without a key — set GIE_API_KEY."
            : (eu.error ?? "no AGSI+ data"),
        }),
  };
}
