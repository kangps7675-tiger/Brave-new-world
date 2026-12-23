/**
 * 내 색인함 — 로그인 없이 브라우저에 남기는 형광펜·메모·스크랩.
 *
 * 왜 localStorage인가
 *  - 처음 쓰는 사람에게 회원가입을 먼저 요구하면 아무것도 남기지 못한다. 형광펜 한 줄을 긋는
 *    데 계정이 필요하면 그 줄은 긋지 않는다.
 *  - 나중에 계정 동기화를 붙일 때 서버 스키마로 그대로 옮길 수 있게, 화면(DOM)과 무관한 값만 담는다.
 *    DOM 위치는 `anchor`(블록 번호·따옴표 안 자리)로만 남기고 노드 참조는 저장하지 않는다.
 *
 * 한 항목(entry)의 모양
 *  - kind "highlight": 본문에서 그은 문장 한 토막. `quote`가 복원의 열쇠다.
 *  - kind "scrap": 문서·속보 한 건 통째로. `quote`에는 그 문서의 첫 문장이 들어간다.
 *  - 두 갈래 모두 메모(note)·태그(tags)·출처(sourceLabel·sourceUrl)·좌표(coord)를 가질 수 있다.
 *
 * 저장 규칙
 *  - 실패(시크릿 모드·용량 초과·JSON 깨짐)는 던지지 않는다. 읽기는 빈 색인으로 돌아간다.
 *  - 쓰기는 항상 전체를 다시 쓰고, 바뀌었음을 같은 창(이벤트)과 다른 창(storage) 양쪽에 알린다.
 */

export const USER_INDEX_STORAGE_KEY = "cv-user-index-v1";
export const USER_INDEX_EVENT = "cv-user-index-change";
export const USER_INDEX_VERSION = 1;

/** 형광펜 색 — 화면의 단추 세 개와 1:1 */
export const INDEX_COLORS = ["yellow", "pink", "blue"] as const;
export type IndexColor = (typeof INDEX_COLORS)[number];

export const INDEX_COLOR_LABEL: Record<IndexColor, { ko: string; en: string }> = {
  yellow: { ko: "노랑", en: "Yellow" },
  pink: { ko: "분홍", en: "Pink" },
  blue: { ko: "파랑", en: "Blue" },
};

/** 색의 실제 칠 — 종이(양피지) 위에서도 글자가 죽지 않는 값 */
export const INDEX_COLOR_FILL: Record<IndexColor, string> = {
  yellow: "rgba(240, 200, 60, 0.42)",
  pink: "rgba(240, 130, 160, 0.36)",
  blue: "rgba(120, 170, 235, 0.36)",
};

export type IndexEntryKind = "highlight" | "scrap";

/** 원문이 어떤 화면에서 왔는지 — 다시 열 때 어디로 보낼지 정한다 */
export type IndexDocKind = "event" | "flash" | "doc" | "report" | "other";

export type IndexCoord = { lat: number; lng: number };

/**
 * 본문 안 자리.
 *  - block: 본문을 이루는 문단 상자들의 **번호**(문서 순서대로 0,1,2…)
 *  - occurrence: 그 상자 안에서 같은 따옴표가 몇 번째로 나오는지(0부터)
 *  - start/end: 상자 글자 안에서의 자리(없으면 -1). 따옴표가 안 맞으면 이 값은 버린다.
 */
export type IndexAnchor = {
  block: number;
  occurrence: number;
  start: number;
  end: number;
};

export type IndexEntry = {
  id: string;
  kind: IndexEntryKind;
  /** 사건 id·공식문서 id — 같은 문서를 다시 열 때 쓴다 */
  docId: string;
  docKind: IndexDocKind;
  /** 머리말에 보여 줄 문서 제목 */
  docTitle: string;
  /** 원문 출처 이름 — 언론사·발행 기관. 모르면 null */
  sourceLabel: string | null;
  /** 원문 주소 — 출처를 여는 유일한 길. 모르면 null */
  sourceUrl: string | null;
  /** 지구본 좌표 — 항목을 누르면 이 자리로 간다 */
  coord: IndexCoord | null;
  /** 그은 문장(형광펜) 또는 문서 첫 문장(스크랩) */
  quote: string;
  /** 내가 쓴 메모 */
  note: string;
  /** 형광펜 색. 스크랩은 null */
  color: IndexColor | null;
  tags: string[];
  anchor: IndexAnchor | null;
  createdAt: string;
  updatedAt: string;
};

export type UserIndex = {
  version: number;
  entries: IndexEntry[];
};

export const EMPTY_INDEX: UserIndex = { version: USER_INDEX_VERSION, entries: [] };

/* ── 저장소 ───────────────────────────────────────────────────── */

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    const s = window.localStorage;
    if (!s) return null;
    // 사파리 프라이빗 모드 등 — 읽기는 되지만 쓰기가 막히는 경우를 여기서 걸러 둔다
    const probe = "__cv_index_probe__";
    s.setItem(probe, "1");
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

function isColor(value: unknown): value is IndexColor {
  return typeof value === "string" && (INDEX_COLORS as readonly string[]).includes(value);
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizeCoord(raw: unknown): IndexCoord | null {
  if (!raw || typeof raw !== "object") return null;
  const lat = asNumber((raw as IndexCoord).lat, Number.NaN);
  const lng = asNumber((raw as IndexCoord).lng, Number.NaN);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function normalizeAnchor(raw: unknown): IndexAnchor | null {
  if (!raw || typeof raw !== "object") return null;
  const block = asNumber((raw as IndexAnchor).block, -1);
  if (block < 0) return null;
  return {
    block,
    occurrence: Math.max(0, asNumber((raw as IndexAnchor).occurrence, 0)),
    start: Math.max(-1, asNumber((raw as IndexAnchor).start, -1)),
    end: Math.max(-1, asNumber((raw as IndexAnchor).end, -1)),
  };
}

function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const tag = item.trim().slice(0, 24);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out.slice(0, 12);
}

export function normalizeEntry(raw: unknown): IndexEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const id = asString(value.id).trim();
  const quote = asString(value.quote).trim();
  if (!id || !quote) return null;
  const kind: IndexEntryKind = value.kind === "scrap" ? "scrap" : "highlight";
  const docKindRaw = asString(value.docKind, "other");
  const docKind: IndexDocKind =
    docKindRaw === "event" || docKindRaw === "flash" || docKindRaw === "doc" || docKindRaw === "report"
      ? docKindRaw
      : "other";
  const createdAt = asString(value.createdAt) || new Date(0).toISOString();
  return {
    id,
    kind,
    docId: asString(value.docId, "unknown"),
    docKind,
    docTitle: asString(value.docTitle).trim(),
    sourceLabel: asString(value.sourceLabel).trim() || null,
    sourceUrl: asString(value.sourceUrl).trim() || null,
    coord: normalizeCoord(value.coord),
    quote: quote.slice(0, 2000),
    note: asString(value.note).slice(0, 2000),
    color: kind === "scrap" ? null : isColor(value.color) ? value.color : "yellow",
    tags: normalizeTags(value.tags),
    anchor: kind === "scrap" ? null : normalizeAnchor(value.anchor),
    createdAt,
    updatedAt: asString(value.updatedAt) || createdAt,
  };
}

/** 저장된 값을 읽는다 — 깨진 항목은 버리고 살릴 수 있는 것만 돌려준다 */
export function parseIndex(raw: string | null): UserIndex {
  if (!raw) return { ...EMPTY_INDEX, entries: [] };
  try {
    const parsed = JSON.parse(raw) as unknown;
    const entriesRaw = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as UserIndex).entries)
        ? (parsed as UserIndex).entries
        : [];
    const entries: IndexEntry[] = [];
    const seen = new Set<string>();
    for (const row of entriesRaw) {
      const entry = normalizeEntry(row);
      if (!entry || seen.has(entry.id)) continue;
      seen.add(entry.id);
      entries.push(entry);
    }
    return { version: USER_INDEX_VERSION, entries };
  } catch {
    return { ...EMPTY_INDEX, entries: [] };
  }
}

export function readIndex(): UserIndex {
  const s = storage();
  if (!s) return { ...EMPTY_INDEX, entries: [] };
  try {
    return parseIndex(s.getItem(USER_INDEX_STORAGE_KEY));
  } catch {
    return { ...EMPTY_INDEX, entries: [] };
  }
}

/**
 * 전체를 쓴다. 성공하면 바뀌었음을 알린다.
 * 용량 초과(QuotaExceeded)면 oldest 항목부터 덜어 내며 한 번 더 시도한다 — 형광펜 하나가
 * 안 써져서 화면이 조용히 어긋나는 것보다, 오래된 것부터 잃는 편이 낫다.
 */
export function writeIndex(index: UserIndex): boolean {
  const s = storage();
  if (!s) return false;
  let entries = index.entries.slice();
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      s.setItem(USER_INDEX_STORAGE_KEY, JSON.stringify({ version: USER_INDEX_VERSION, entries }));
      notify();
      return true;
    } catch {
      if (entries.length === 0) return false;
      entries = entries.slice(Math.max(1, Math.ceil(entries.length / 4)));
    }
  }
  return false;
}

function notify() {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new Event(USER_INDEX_EVENT));
  } catch {
    /* 알림은 실패해도 값은 이미 저장됐다 */
  }
}

/**
 * 색인이 바뀌면 부른다. 같은 창의 변경(이벤트)과 다른 창의 변경(storage)을 함께 듣는다.
 * 돌려주는 함수를 부르면 그만 듣는다.
 */
export function subscribeIndex(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key && event.key !== USER_INDEX_STORAGE_KEY) return;
    listener();
  };
  window.addEventListener(USER_INDEX_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(USER_INDEX_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

/* ── 쓰기 ─────────────────────────────────────────────────────── */

function newId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `idx-${Date.now().toString(36)}-${rand}`;
}

export type NewIndexEntry = {
  kind: IndexEntryKind;
  docId: string;
  docKind: IndexDocKind;
  docTitle: string;
  sourceLabel?: string | null;
  sourceUrl?: string | null;
  coord?: IndexCoord | null;
  quote: string;
  note?: string;
  color?: IndexColor | null;
  tags?: string[];
  anchor?: IndexAnchor | null;
  /** 테스트·가져오기용 — 없으면 지금 시각 */
  at?: string;
};

/** 항목 하나를 더한다. 같은 자리에 같은 색 형광펜이 이미 있으면 그것을 돌려준다(중복 방지). */
export function addEntry(input: NewIndexEntry): IndexEntry | null {
  const now = input.at ?? new Date().toISOString();
  const quote = input.quote.trim();
  if (!quote) return null;
  const index = readIndex();
  const kind = input.kind;
  const anchor = kind === "scrap" ? null : (input.anchor ?? null);
  const color = kind === "scrap" ? null : (input.color ?? "yellow");

  const duplicate = index.entries.find(
    (entry) =>
      entry.kind === kind &&
      entry.docId === input.docId &&
      entry.quote === quote.slice(0, 2000) &&
      entry.color === color &&
      (entry.anchor?.block ?? -1) === (anchor?.block ?? -1) &&
      (entry.anchor?.occurrence ?? -1) === (anchor?.occurrence ?? -1),
  );
  if (duplicate) return duplicate;

  const entry: IndexEntry = {
    id: newId(),
    kind,
    docId: input.docId,
    docKind: input.docKind,
    docTitle: input.docTitle.trim(),
    sourceLabel: input.sourceLabel?.trim() || null,
    sourceUrl: input.sourceUrl?.trim() || null,
    coord: normalizeCoord(input.coord ?? null),
    quote: quote.slice(0, 2000),
    note: (input.note ?? "").slice(0, 2000),
    color,
    tags: normalizeTags(input.tags ?? []),
    anchor,
    createdAt: now,
    updatedAt: now,
  };
  writeIndex({ version: USER_INDEX_VERSION, entries: [entry, ...index.entries] });
  return entry;
}

export type IndexEntryPatch = {
  note?: string;
  tags?: string[];
  color?: IndexColor;
};

export function updateEntry(id: string, patch: IndexEntryPatch): IndexEntry | null {
  const index = readIndex();
  const at = index.entries.findIndex((entry) => entry.id === id);
  if (at < 0) return null;
  const prev = index.entries[at];
  const next: IndexEntry = {
    ...prev,
    note: patch.note !== undefined ? patch.note.slice(0, 2000) : prev.note,
    tags: patch.tags !== undefined ? normalizeTags(patch.tags) : prev.tags,
    color: patch.color && prev.kind === "highlight" ? patch.color : prev.color,
    updatedAt: new Date().toISOString(),
  };
  const entries = index.entries.slice();
  entries[at] = next;
  writeIndex({ version: USER_INDEX_VERSION, entries });
  return next;
}

export function removeEntry(id: string): boolean {
  const index = readIndex();
  const entries = index.entries.filter((entry) => entry.id !== id);
  if (entries.length === index.entries.length) return false;
  return writeIndex({ version: USER_INDEX_VERSION, entries });
}

export function clearIndex(): boolean {
  return writeIndex({ version: USER_INDEX_VERSION, entries: [] });
}

/* ── 읽기 도우미 ───────────────────────────────────────────────── */

/** 문서 하나에 달린 항목 — 본문에 다시 그을 때 쓴다 */
export function entriesForDoc(entries: readonly IndexEntry[], docId: string): IndexEntry[] {
  return entries.filter((entry) => entry.kind === "highlight" && entry.docId === docId);
}

/** 색인함에 실제로 있는 태그와 개수 — 필터 칩을 만들 때 */
export function collectTags(entries: readonly IndexEntry[]): { tag: string; count: number }[] {
  const map = new Map<string, { tag: string; count: number }>();
  for (const entry of entries) {
    for (const tag of entry.tags) {
      const key = tag.toLowerCase();
      const prev = map.get(key);
      if (prev) prev.count += 1;
      else map.set(key, { tag, count: 1 });
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export type IndexFilter = {
  /** 제목·따옴표·메모·태그·출처를 한 번에 훑는 말 */
  query?: string;
  tags?: readonly string[];
  colors?: readonly IndexColor[];
  kinds?: readonly IndexEntryKind[];
};

function haystack(entry: IndexEntry): string {
  return [entry.docTitle, entry.quote, entry.note, entry.sourceLabel ?? "", entry.tags.join(" ")]
    .join(" ")
    .toLowerCase();
}

/** 검색어·태그·색·갈래로 거른다. 태그는 모두 들어 있어야 하고(AND), 색은 하나라도 맞으면 된다. */
export function filterEntries(
  entries: readonly IndexEntry[],
  filter: IndexFilter = {},
): IndexEntry[] {
  const words = (filter.query ?? "")
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);
  const tags = (filter.tags ?? []).map((t) => t.toLowerCase());
  const colors = filter.colors ?? [];
  const kinds = filter.kinds ?? [];

  return entries.filter((entry) => {
    if (kinds.length > 0 && !kinds.includes(entry.kind)) return false;
    if (colors.length > 0 && (!entry.color || !colors.includes(entry.color))) return false;
    if (tags.length > 0) {
      const own = entry.tags.map((t) => t.toLowerCase());
      if (!tags.every((tag) => own.includes(tag))) return false;
    }
    if (words.length > 0) {
      const text = haystack(entry);
      if (!words.every((word) => text.includes(word))) return false;
    }
    return true;
  });
}

/** 최근에 손댄 것부터 */
export function sortEntries(entries: readonly IndexEntry[]): IndexEntry[] {
  return entries
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.createdAt.localeCompare(a.createdAt));
}

/* ── 내보내기 ─────────────────────────────────────────────────── */

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** 사람이 읽는 Markdown — 인용 → 메모 → 태그 → 출처 */
export function toMarkdown(entries: readonly IndexEntry[], title = "내 색인함"): string {
  const lines: string[] = [`# ${title}`, ""];
  if (entries.length === 0) {
    lines.push("_아직 담은 것이 없습니다._", "");
    return lines.join("\n");
  }
  for (const entry of sortEntries(entries)) {
    const head = entry.docTitle || oneLine(entry.quote).slice(0, 60) || "제목 없음";
    lines.push(`## ${head}`);
    lines.push(`- 담은 날: ${entry.createdAt.slice(0, 10)}${entry.kind === "scrap" ? " · 문서 스크랩" : ""}`);
    if (entry.kind === "highlight") lines.push(`- 색: ${INDEX_COLOR_LABEL[entry.color ?? "yellow"].ko}`);
    if (entry.tags.length > 0) lines.push(`- 태그: ${entry.tags.map((t) => `#${t}`).join(" ")}`);
    lines.push("");
    lines.push(`> ${oneLine(entry.quote)}`);
    if (entry.note.trim()) {
      lines.push("");
      lines.push(entry.note.trim());
    }
    if (entry.sourceUrl) {
      lines.push("");
      lines.push(`출처: ${entry.sourceLabel ? `${entry.sourceLabel} — ` : ""}${entry.sourceUrl}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

/** 그대로 다시 넣을 수 있는 JSON — 스키마를 바꾸지 않고 내보낸다 */
export function toJson(entries: readonly IndexEntry[]): string {
  return `${JSON.stringify({ version: USER_INDEX_VERSION, entries }, null, 2)}\n`;
}

/** 내보낸 JSON을 되읽는다 — 모르는 칸은 버리고 아는 칸만 살린다 */
export function importFromJson(raw: string): IndexEntry[] {
  return parseIndex(raw).entries;
}

/** 파일 이름 — 색인함-2026-12-14.md */
export function exportFileName(extension: "md" | "json", at = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `내-색인함-${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}.${extension}`;
}
