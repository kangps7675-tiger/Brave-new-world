/**
 * 내 판단 — 소식을 보고 «진짜 같다·의심스럽다·모르겠다»를 한 줄 메모와 함께 남긴다.
 *
 * 로그인 없이 이 브라우저(localStorage)에만 둔다. 내 색인함(`userIndexStore`)과 같은 사정이다.
 * 소식 하나(docId)에 판단은 하나이고, 다시 누르면 바뀐다. 같은 값을 다시 누르면 지운다.
 *
 * 지금은 기록까지만 한다. 나중에 결과가 나왔을 때 맞았는지 대조하는 일은 붙이지 않았다(준비 중).
 * 그래서 이 파일에는 «맞았다·틀렸다» 값이 없다. 없는 값을 미리 만들어 두지 않는다.
 */

export const MY_CALLS_KEY = "cv-my-calls-v1";
export const MY_CALLS_EVENT = "cv-my-calls-change";
export const MY_CALLS_MAX = 300;
export const MY_CALL_NOTE_MAX = 140;

export const MY_CALL_KINDS = ["real", "doubt", "unsure"] as const;
export type MyCallKind = (typeof MY_CALL_KINDS)[number];

export const MY_CALL_LABEL: Record<MyCallKind, { ko: string; en: string }> = {
  real: { ko: "진짜 같다", en: "Looks real" },
  doubt: { ko: "의심스럽다", en: "Doubtful" },
  unsure: { ko: "모르겠다", en: "Not sure" },
};

export type MyCall = {
  id: string;
  /** 소식 한 건의 id — 내 색인함 항목의 docId와 같다 */
  docId: string;
  docTitle: string;
  sourceLabel: string | null;
  sourceUrl: string | null;
  call: MyCallKind;
  note: string;
  /** 판단을 남긴 시각 ISO 8601 */
  at: string;
};

export function normalizeCall(raw: unknown): MyCall | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.docId !== "string") return null;
  if (!(MY_CALL_KINDS as readonly unknown[]).includes(r.call)) return null;
  if (typeof r.at !== "string" || !Number.isFinite(Date.parse(r.at))) return null;
  return {
    id: r.id,
    docId: r.docId,
    docTitle: typeof r.docTitle === "string" ? r.docTitle : "",
    sourceLabel: typeof r.sourceLabel === "string" ? r.sourceLabel : null,
    sourceUrl: typeof r.sourceUrl === "string" ? r.sourceUrl : null,
    call: r.call as MyCallKind,
    note: typeof r.note === "string" ? r.note.slice(0, MY_CALL_NOTE_MAX) : "",
    at: r.at,
  };
}

export function parseCalls(raw: string | null): MyCall[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list.map(normalizeCall).filter((c): c is MyCall => c !== null);
  } catch {
    return [];
  }
}

export function readCalls(): MyCall[] {
  if (typeof window === "undefined") return [];
  try {
    return parseCalls(window.localStorage.getItem(MY_CALLS_KEY));
  } catch {
    return [];
  }
}

function writeCalls(list: MyCall[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(MY_CALLS_KEY, JSON.stringify(list));
  } catch {
    return false;
  }
  window.dispatchEvent(new CustomEvent(MY_CALLS_EVENT));
  return true;
}

export type NewCall = Pick<MyCall, "docId" | "docTitle" | "sourceLabel" | "sourceUrl" | "call"> & { note?: string };

/**
 * 판단을 넣는 순수 함수 — 같은 소식의 판단은 하나만 남는다.
 * 같은 판단을 다시 넣으면 지운다(토글). 메모는 140자까지.
 */
export function applyCall(list: readonly MyCall[], input: NewCall, now: Date = new Date()): MyCall[] {
  const existing = list.find((c) => c.docId === input.docId);
  const rest = list.filter((c) => c.docId !== input.docId);
  if (existing && existing.call === input.call && input.note === undefined) return rest;
  const next: MyCall = {
    id: existing?.id ?? `${input.docId}:${now.getTime()}`,
    docId: input.docId,
    docTitle: input.docTitle,
    sourceLabel: input.sourceLabel,
    sourceUrl: input.sourceUrl,
    call: input.call,
    note: (input.note ?? existing?.note ?? "").slice(0, MY_CALL_NOTE_MAX),
    at: now.toISOString(),
  };
  return [next, ...rest].slice(0, MY_CALLS_MAX);
}

export function setCall(input: NewCall): boolean {
  return writeCalls(applyCall(readCalls(), input));
}

export function callForDoc(list: readonly MyCall[], docId: string): MyCall | null {
  return list.find((c) => c.docId === docId) ?? null;
}

export function subscribeCalls(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(MY_CALLS_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(MY_CALLS_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function summarizeCalls(list: readonly MyCall[]): Record<MyCallKind, number> & { total: number } {
  const out = { real: 0, doubt: 0, unsure: 0, total: list.length };
  for (const c of list) out[c.call] += 1;
  return out;
}
