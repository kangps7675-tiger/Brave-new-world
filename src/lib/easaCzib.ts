/**
 * EASA 분쟁지역 공지(CZIB, Conflict Zone Information Bulletin) — 읽기·해석.
 *
 * 유럽연합 항공안전청(EASA)이 고위험 공역마다 내는 공식 공지다. EASA는 목록을 CSV로 직접 내주므로
 * 페이지를 긁지 않고 그 CSV(`czibs/export?_format=csv`)를 읽는다. 저작권 안내는 «출처를 밝히면 복제 허용»이다
 * (https://www.easa.europa.eu/en/copyright-disclaimer, 2027-01-02 확인).
 *
 * 말하는 범위
 *  - 공지는 «그 공역이 고위험이라고 EASA가 알렸다»는 뜻이다. 그 나라 공역이 닫혔다는 뜻이 아니다.
 *    닫힘은 그 나라가 NOTAM으로 선언하며, 우리는 NOTAM 원문을 모으지 않는다.
 *  - 유효 기간이 지났거나 상태가 Active가 아닌 공지는 싣지 않는다. 공지를 지어내지 않는다.
 */

import { iso2ForCountryName } from "@/lib/dossierSignals";

export const EASA_CZIB_LIST_URL = "https://www.easa.europa.eu/en/domains/air-operations/czibs";
export const EASA_CZIB_CSV_URL = `${EASA_CZIB_LIST_URL}/export?page&_format=csv`;
export const EASA_CZIB_COPYRIGHT_URL = "https://www.easa.europa.eu/en/copyright-disclaimer";
export const EASA_CZIB_USER_AGENT = "CrossCheckGlobe/1.0 (contact@crosscheckglobe.com)";

export type EasaCzibItem = {
  /** 공지 번호(`CZIB-2026-10`, `2025-01 R3` 같은 원문 표기 그대로) */
  number: string;
  /** 제목(`Airspace of Cuba`) */
  subject: string;
  /** 영향 나라의 ISO2 — 표에서 읽은 나라 이름을 바꾼 값. 못 바꾼 이름은 빠진다 */
  countries: string[];
  /** 영향 나라 이름(원문 그대로) */
  countryNames: string[];
  /** 영향 공역 한 줄(비행정보구역 코드 포함) */
  airspace: string;
  /** 발행일 YYYY-MM-DD(UTC 날짜) */
  issuedOn: string;
  /** 유효 마감 YYYY-MM-DD. 원문에 없으면 null */
  validUntil: string | null;
  /** 원문 수정 번호(`R3`)가 있으면 */
  revision: string | null;
  url: string;
};

export type EasaCzibPayload = {
  ok: boolean;
  fetchedAt: string;
  items: EasaCzibItem[];
  sourceUrl: string;
  error?: string;
};

/** 큰따옴표·줄바꿈이 든 CSV를 읽는다(RFC 4180 수준) */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  }
  return rows;
}

function clean(value: string | undefined): string {
  return (value ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

/** `28/12/2026` → `2026-12-28`. 모양이 다르면 null */
export function easaDateToIso(value: string | undefined): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(clean(value));
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** 공지 번호를 원문 페이지 주소 꼬리로 바꾼다(`CZIB-2026-05-R2` → `czib-2026-05-r2`, `2025-01 R3` → `2025-01-r3`) */
export function czibSlug(number: string): string {
  return clean(number).toLowerCase().replace(/\s+/g, "-");
}

function revisionOf(number: string): string | null {
  const m = /-?R(\d+)\s*$/i.exec(clean(number));
  return m ? `R${m[1]}` : null;
}

/**
 * `iso2ForCountryName("Russia")`가 옛 코드 SU를 돌려줘서(2027-01-02 확인) 이름 표에서 어긋나는 나라만 여기서 먼저 바로잡는다.
 * 공용 함수는 다른 화면이 쓰므로 건드리지 않는다.
 */
const CZIB_COUNTRY_OVERRIDES: Record<string, string> = {
  russia: "RU",
  "russian federation": "RU",
  "democratic people's republic of korea": "KP",
};

function isoForCzibCountry(name: string): string | null {
  const direct = CZIB_COUNTRY_OVERRIDES[name.trim().toLowerCase()];
  if (direct) return direct;
  const iso = iso2ForCountryName(name);
  return iso && /^[A-Z]{2}$/.test(iso) && iso !== "SU" ? iso : null;
}

function countryNamesOf(cell: string | undefined): string[] {
  return clean(cell)
    .split(/[,;]/)
    .map((name) => name.trim())
    .filter(Boolean);
}

/** CSV 본문 → 지금 유효한 공지. `today`는 YYYY-MM-DD(UTC) */
export function parseEasaCzibCsv(csv: string, today: string): EasaCzibItem[] {
  const rows = parseCsv(csv);
  const header = rows[0]?.map((cell) => clean(cell).toLowerCase());
  if (!header) return [];
  const col = (name: string): number => header.indexOf(name.toLowerCase());
  const iSubject = col("Subject");
  const iNumber = col("CZIB number");
  const iIssue = col("Issue date");
  const iValid = col("Valid until");
  const iStatus = col("Status");
  const iAirspace = col("Affected Airspace");
  const iCountry = col("Affected Country");
  if ([iSubject, iNumber, iIssue, iStatus, iCountry].some((i) => i < 0)) return [];

  const items: EasaCzibItem[] = [];
  for (const row of rows.slice(1)) {
    if (clean(row[iStatus]).toLowerCase() !== "active") continue;
    const number = clean(row[iNumber]);
    const issuedOn = easaDateToIso(row[iIssue]);
    if (!number || !issuedOn) continue;
    const validUntil = iValid >= 0 ? easaDateToIso(row[iValid]) : null;
    if (validUntil && validUntil < today) continue;
    const countryNames = countryNamesOf(row[iCountry]);
    const countries = [
      ...new Set(countryNames.map((name) => isoForCzibCountry(name)).filter((iso): iso is string => Boolean(iso))),
    ];
    if (countries.length === 0) continue;
    items.push({
      number,
      subject: clean(row[iSubject]),
      countries,
      countryNames,
      airspace: iAirspace >= 0 ? clean(row[iAirspace]).slice(0, 220) : "",
      issuedOn,
      validUntil,
      revision: revisionOf(number),
      url: `${EASA_CZIB_LIST_URL}/${czibSlug(number)}`,
    });
  }
  return items.sort((a, b) => b.issuedOn.localeCompare(a.issuedOn));
}

export async function fetchEasaCzib(now: Date = new Date(), fetchImpl: typeof fetch = fetch): Promise<EasaCzibPayload> {
  const fetchedAt = now.toISOString();
  try {
    const res = await fetchImpl(EASA_CZIB_CSV_URL, {
      headers: { "user-agent": EASA_CZIB_USER_AGENT, accept: "text/csv" },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!res.ok) {
      return { ok: false, fetchedAt, items: [], sourceUrl: EASA_CZIB_LIST_URL, error: `EASA HTTP ${res.status}` };
    }
    const items = parseEasaCzibCsv(await res.text(), fetchedAt.slice(0, 10));
    if (items.length === 0) {
      return { ok: false, fetchedAt, items: [], sourceUrl: EASA_CZIB_LIST_URL, error: "EASA 공지 목록을 읽지 못했습니다" };
    }
    return { ok: true, fetchedAt, items, sourceUrl: EASA_CZIB_LIST_URL };
  } catch (error) {
    const message = error instanceof Error ? error.message : "EASA 요청 실패";
    return { ok: false, fetchedAt, items: [], sourceUrl: EASA_CZIB_LIST_URL, error: message };
  }
}
