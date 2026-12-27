/**
 * `/latest` · `/adsb` 진단 필드용 순수 helper.
 *
 * 두 엔드포인트 모두 공개(JSONPublic, CORS *)라서 응답에 실리는 문자열은
 * 스택트레이스·SQL 파라미터·키/토큰/Bearer 값이 새지 않도록 모양을 지우고 길이를 자른다.
 */

/** 진단 문자열 한 줄 최대 길이 */
export const MAX_DIAGNOSTIC_TEXT_LEN = 200;
/** `adsbErrors` 에서 돌려줄 최대 항목 수 */
export const MAX_DIAGNOSTIC_ERROR_ITEMS = 12;

export type AdsbModeDiag = {
  mode: string;
  count: number;
  maxIngestedAt: string | null;
};

export type AdsbRunDiagnostics = {
  adsbLastCount: number | null;
  adsbLastErrors: string[];
};

/**
 * 시크릿 모양의 부분 문자열을 `***` 로 바꾼다.
 * 순서가 중요하다 — 구체적인 패턴(헤더·쿼리·키 접두어)을 먼저 지우고 마지막에 긴 난수 토큰을 지운다.
 */
const SECRET_PATTERNS: Array<[RegExp, string]> = [
  // Authorization: Bearer xxx · Basic xxx
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, "$1 ***"],
  // URL 쿼리·헤더·로그의 key/token/secret/password/signature 값
  [
    /\b(api[-_]?key|apikey|access[-_]?token|refresh[-_]?token|token|secret|password|passwd|pwd|signature|sig|auth|x-api-key|api-auth)(\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s&;,]+)/gi,
    "$1$2***",
  ],
  // RapidAPI ADS-B Exchange 키 모양(…msh…p…jsn…)
  [/[0-9a-f]{8,12}msh[0-9a-f]+p[0-9a-f]+jsn[0-9a-f]+/gi, "***"],
  // 일반적인 API 키 접두어 (OpenAI/Stripe, GitHub, Slack, Google)
  [
    /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{12,}\b|\b(?:github_pat_[A-Za-z0-9_]{16,}|gh[pousr]_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{20,})\b/g,
    "***",
  ],
  // 길게 이어진 hex/base64 난수 토큰
  [/\b[A-Za-z0-9_+/=-]{32,}\b/g, "***"],
];

/** 한 줄로 접고, 시크릿 모양을 지우고, 길이를 자른다 */
export function sanitizeDiagnosticText(value: unknown, maxLen = MAX_DIAGNOSTIC_TEXT_LEN): string {
  let text: string;
  if (typeof value === "string") {
    text = value;
  } else if (value == null) {
    return "";
  } else if (typeof value === "object") {
    try {
      text = JSON.stringify(value);
    } catch {
      text = String(value);
    }
  } else {
    text = String(value);
  }
  // 스택트레이스·여러 줄 메시지는 첫 줄만 — 내부 경로·호출 스택을 싣지 않는다
  text = (text.split(/\r?\n/)[0] ?? "").trim();
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    text = text.replace(pattern, replacement);
  }
  text = text.replace(/\s+/g, " ").trim();
  if (text.length > maxLen) {
    text = `${text.slice(0, Math.max(0, maxLen - 1))}…`;
  }
  return text;
}

/** catch 블록에서 받은 오류를 공개 응답에 실을 짧은 한 줄로 바꾼다 (스택·파라미터 없음) */
export function sanitizeErrorMessage(error: unknown, maxLen = MAX_DIAGNOSTIC_TEXT_LEN): string {
  if (error instanceof Error) {
    const name =
      typeof error.name === "string" && error.name && error.name !== "Error" ? `${error.name}: ` : "";
    const text = sanitizeDiagnosticText(`${name}${error.message || ""}`, maxLen);
    return text || "error";
  }
  const text = sanitizeDiagnosticText(error, maxLen);
  return text || "error";
}

/** `MAX(ingested_at)` 값이 문자열이면 다듬어 돌려주고 아니면 null */
export function normalizeIngestedAt(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 64);
}

/**
 * 가장 최근 `ingest_runs.detail_json` 에서 `adsbCount` · `adsbErrors` 만 꺼낸다.
 * JSON 이 깨졌거나 필드가 없으면 지어내지 않고 null / [] 로 둔다.
 */
export function extractAdsbRunDiagnostics(detail: unknown): AdsbRunDiagnostics {
  const empty: AdsbRunDiagnostics = { adsbLastCount: null, adsbLastErrors: [] };
  let parsed: unknown = detail;
  if (typeof detail === "string") {
    const raw = detail.trim();
    if (!raw) return empty;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      return empty;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return empty;

  const record = parsed as Record<string, unknown>;
  const countRaw = record.adsbCount;
  const adsbLastCount =
    typeof countRaw === "number" && Number.isFinite(countRaw)
      ? countRaw
      : typeof countRaw === "string" && countRaw.trim() !== "" && Number.isFinite(Number(countRaw))
        ? Number(countRaw)
        : null;

  const errorsRaw = record.adsbErrors;
  const adsbLastErrors = Array.isArray(errorsRaw)
    ? errorsRaw
        .slice(0, MAX_DIAGNOSTIC_ERROR_ITEMS)
        .map((item) => sanitizeDiagnosticText(item))
        .filter((text) => text.length > 0)
    : [];

  return { adsbLastCount, adsbLastErrors };
}

export type AdsbModeRow = {
  mode?: unknown;
  count?: unknown;
  c?: unknown;
  maxIngestedAt?: unknown;
  latest?: unknown;
};

/**
 * `SELECT mode, COUNT(*) AS c, MAX(ingested_at) AS latest ... GROUP BY mode` 결과를
 * `{ mode, count, maxIngestedAt }` 목록으로 맞춘다. mil · civ 는 행이 없어도 0건으로 자리를 지키고,
 * 예상 밖의 mode 값(대문자·오타 등)은 숨기지 않고 뒤에 그대로 붙인다 — 원인 추적용.
 */
export function summarizeAdsbByMode(rows: ReadonlyArray<AdsbModeRow> | null | undefined): AdsbModeDiag[] {
  const found = new Map<string, AdsbModeDiag>();
  for (const row of rows ?? []) {
    if (!row || typeof row !== "object") continue;
    const mode = typeof row.mode === "string" ? row.mode.trim() : "";
    if (!mode) continue;
    const countRaw = row.count ?? row.c;
    const countNum = typeof countRaw === "number" ? countRaw : Number(countRaw);
    const count = Number.isFinite(countNum) ? Math.max(0, Math.trunc(countNum)) : 0;
    const maxIngestedAt = normalizeIngestedAt(row.maxIngestedAt ?? row.latest);
    found.set(mode, { mode, count, maxIngestedAt });
  }
  const ordered: AdsbModeDiag[] = [];
  for (const mode of ["mil", "civ"]) {
    ordered.push(found.get(mode) ?? { mode, count: 0, maxIngestedAt: null });
    found.delete(mode);
  }
  for (const rest of [...found.values()].sort((a, b) => a.mode.localeCompare(b.mode))) {
    ordered.push(rest);
  }
  return ordered;
}
