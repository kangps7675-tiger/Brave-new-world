/**
 * UKMTO 경보 목록 정리 — 테스트 글과 같은 사건의 중복을 걷어 낸다.
 *
 * 2026-12-20 2차 점검에서 `/api/ukmto`에 이런 값이 그대로 나갔다.
 *  - 사건 번호 250이 세 건, 253이 두 건(그중 하나는 번호가 `28082035`). UKMTO가 같은 사건을 갱신해 다시
 *    올리면 원천 id(sitecoreId)가 새로 붙어, id로만 쌓던 표에 같은 사건이 여러 줄 남았다.
 *  - 2026-12-09 「UKMTO TEST TEST TEST」 글이 사건으로 들어왔다.
 *
 * 원칙
 *  - 같은 사건은 하나만 남긴다. 같은 해의 같은 사건 번호이거나, 사건 시각(분)과 좌표(소수 둘째 자리)가
 *    모두 같으면 같은 사건으로 본다. 남기는 쪽은 UKMTO가 가장 늦게 게시한 글(갱신본)이다.
 *  - 사건 번호가 터무니없으면(1~9999 밖) 번호로 묶지 않는다. `28082035` 같은 값이 다른 사건과 엮이지 않게.
 *  - 테스트 글은 문구가 분명할 때만 뺀다(「TEST TEST」, 「this is a test」, 유형·선명·장소 칸이 test).
 *    「missile test」처럼 실제 경보에 나올 수 있는 낱말은 건드리지 않는다.
 *
 * 순수 함수만 둔다. 수집기(`workers/cron-ingest/src/ukmto.ts`)와 `/api/ukmto`가 같이 쓴다.
 */

export type UkmtoCleanView = {
  id: string;
  incidentNumber: number | null;
  incidentTypeName: string | null;
  lat: number;
  lng: number;
  place: string | null;
  vesselName: string | null;
  detail: string | null;
  utcDateOfIncident: string | null;
  utcDateCreated: string | null;
};

/** 사건 번호로 묶을 수 있는 범위 — UKMTO 번호는 해마다 1부터 세어 수백 건 안팎이다 */
const MAX_PLAUSIBLE_INCIDENT_NUMBER = 9_999;

/** 상세 문구로 묶을 최소 길이 — 짧은 문구(«Vessel reported an incident»)는 서로 다른 사건에도 같을 수 있다 */
const DETAIL_KEY_MIN_CHARS = 60;

const TEST_FIELD_RE = /^\s*(?:ukmto\s+)?test(?:ing)?\s*$/i;
const TEST_DETAIL_RE =
  /\btest\s+test\b|^\W*(?:ukmto\s+)?test(?:ing)?\W*$|\bthis is a test\b|\btest (?:message|entry|record|post|only|incident|alert)\b/i;

/** 문구가 분명한 테스트 글인가 */
export function isUkmtoTestRecord(view: Pick<UkmtoCleanView, "incidentTypeName" | "vesselName" | "place" | "detail">): boolean {
  for (const field of [view.incidentTypeName, view.vesselName, view.place]) {
    if (typeof field === "string" && TEST_FIELD_RE.test(field)) return true;
  }
  return typeof view.detail === "string" && TEST_DETAIL_RE.test(view.detail);
}

/**
 * 선명 칸에 선박 이름이 아닌 값이 들어온 경우를 비운다(2026-12-23 4차 점검: «tkr», «cargo», «.»).
 * UKMTO가 이름을 밝히지 않을 때 선종 약자나 문장 부호를 칸에 넣는다. 선종은 따로 있으니 이름은 null로 둔다.
 */
const GENERIC_VESSEL_NAME_RE =
  /^(?:m\/?v|m\/?t|tkr|tanker|crude tanker|product tanker|chemical tanker|lpg|lng|cargo|general cargo|bulk(?: carrier)?|bulker|container(?: ship| vessel)?|ro-?ro|dhow|fishing(?: vessel)?|merchant(?: vessel)?|vessel|ship|yacht|tug|unknown|unk|n\/?a|nil|none|tbc|tba|not (?:known|reported|disclosed))$/i;

export function cleanUkmtoVesselName(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\s+/g, " ");
  if (!/[\p{L}\p{N}]/u.test(name)) return null;
  const bare = name.replace(/[.\s]+$/u, "");
  if (bare.length < 2 || GENERIC_VESSEL_NAME_RE.test(bare)) return null;
  return name;
}

function yearOf(view: UkmtoCleanView): string | null {
  for (const raw of [view.utcDateOfIncident, view.utcDateCreated]) {
    if (!raw) continue;
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return String(new Date(ms).getUTCFullYear());
  }
  return null;
}

function minuteOf(raw: string | null): string | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return null;
  return new Date(Math.floor(ms / 60_000) * 60_000).toISOString();
}

/** 이 글을 같은 사건으로 묶는 열쇠들 */
export function ukmtoDuplicateKeys(view: UkmtoCleanView): string[] {
  const keys: string[] = [];
  const n = view.incidentNumber;
  const year = yearOf(view);
  if (typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= MAX_PLAUSIBLE_INCIDENT_NUMBER && year) {
    keys.push(`n:${year}:${n}`);
  }
  const minute = minuteOf(view.utcDateOfIncident);
  if (minute && Number.isFinite(view.lat) && Number.isFinite(view.lng)) {
    keys.push(`e:${minute}:${view.lat.toFixed(2)}:${view.lng.toFixed(2)}`);
  }
  // 번호와 좌표가 둘 다 어긋나게 다시 올라온 글(번호 28082035 + 다른 좌표)도 같은 날의 같은 상세 문구면 한 사건이다.
  const day = typeof view.utcDateOfIncident === "string" ? view.utcDateOfIncident.slice(0, 10) : "";
  const text = (view.detail ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(day) && text.length >= DETAIL_KEY_MIN_CHARS) {
    keys.push(`d:${day}:${text}`);
  }
  return keys;
}

function createdMs(view: UkmtoCleanView): number {
  const ms = view.utcDateCreated ? Date.parse(view.utcDateCreated) : NaN;
  return Number.isFinite(ms) ? ms : -Infinity;
}

/** 같은 사건 여러 글 중 남길 쪽 — 늦게 게시된 갱신본, 같으면 설명이 긴 쪽, 그다음 id 순 */
function preferred(a: UkmtoCleanView, b: UkmtoCleanView): UkmtoCleanView {
  const ca = createdMs(a);
  const cb = createdMs(b);
  if (ca !== cb) return ca > cb ? a : b;
  const da = (a.detail ?? "").length;
  const db = (b.detail ?? "").length;
  if (da !== db) return da > db ? a : b;
  return a.id <= b.id ? a : b;
}

export type UkmtoCleanResult<T> = {
  kept: T[];
  droppedTest: T[];
  droppedDuplicate: T[];
};

/**
 * 테스트 글을 빼고 같은 사건을 하나로 줄인다. 남은 글의 순서는 받은 순서를 지킨다.
 * `view`는 행 모양(D1 snake_case, API camelCase)을 공통 모양으로 옮긴다.
 */
export function cleanUkmtoIncidents<T>(rows: readonly T[], view: (row: T) => UkmtoCleanView): UkmtoCleanResult<T> {
  const droppedTest: T[] = [];
  const candidates: Array<{ row: T; v: UkmtoCleanView }> = [];
  for (const row of rows) {
    const v = view(row);
    if (isUkmtoTestRecord(v)) droppedTest.push(row);
    else candidates.push({ row, v });
  }

  // 열쇠 하나라도 겹치면 한 묶음 — 간단한 union-find
  const parent = candidates.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  const firstByKey = new Map<string, number>();
  candidates.forEach((c, i) => {
    for (const key of ukmtoDuplicateKeys(c.v)) {
      const seen = firstByKey.get(key);
      if (seen == null) firstByKey.set(key, i);
      else parent[find(i)] = find(seen);
    }
  });

  const best = new Map<number, number>();
  candidates.forEach((c, i) => {
    const root = find(i);
    const cur = best.get(root);
    if (cur == null) best.set(root, i);
    else best.set(root, preferred(candidates[cur]!.v, c.v) === c.v ? i : cur);
  });
  const winners = new Set(best.values());

  const kept: T[] = [];
  const droppedDuplicate: T[] = [];
  candidates.forEach((c, i) => {
    if (winners.has(i)) kept.push(c.row);
    else droppedDuplicate.push(c.row);
  });
  return { kept, droppedTest, droppedDuplicate };
}
