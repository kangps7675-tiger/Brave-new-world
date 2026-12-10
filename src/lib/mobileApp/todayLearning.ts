/**
 * 「오늘 핵심 3장」을 오늘 안에 다 읽었는지 세는 계산.
 *
 * 저장은 기기 안(localStorage)에만 한다. 계정이 없으므로 진도도 이 폰에서만 맞는 숫자다.
 * 하루가 지나면 새로 센다 — 어제 읽은 카드가 오늘 진도를 채우면 거짓말이 된다.
 * 카드가 하루 중에 바뀌어도, 지금 화면에 놓인 세 장 중 몇 장을 읽었는지만 센다.
 *
 * 확인 상태를 푸는 문장(`verdictLearningHint`)도 여기 둔다. 화면(카드)이 아니라
 * 여기서 문장을 만들면, 같은 상태에 같은 설명이 붙는지 테스트로 잡을 수 있다.
 * 숫자는 카드가 들고 온 값(`sourceCount`, `docCount`)만 쓰고, 없는 것은 말하지 않는다.
 */

import type { MobileFeedRow } from "@/lib/mobileFeed/feedModel";

export const TODAY_READ_KEY = "straitdesk-mobile-today-read-v1";

/** 기기 시간 기준 오늘 날짜(YYYY-MM-DD). 자정이 지나면 새 하루로 센다. */
export function todayKey(now = Date.now()): string {
  const d = new Date(now);
  if (!Number.isFinite(d.getTime())) return "";
  const month = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function cleanIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const id of value) {
    if (typeof id !== "string" || !id) continue;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** 저장된 오늘 읽은 카드. 다른 날 것이거나 깨진 값이면 빈 목록으로 돌려준다. */
export function readTodayRead(
  storage: Pick<Storage, "getItem"> | null,
  day = todayKey(),
): string[] {
  try {
    const raw = storage?.getItem(TODAY_READ_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { day?: unknown; ids?: unknown };
    if (typeof parsed !== "object" || parsed === null) return [];
    if (parsed.day !== day) return [];
    return cleanIds(parsed.ids);
  } catch {
    return [];
  }
}

/** 오늘 읽은 카드 저장. 저장 공간이 없어도 화면은 계속 쓴다. */
export function writeTodayRead(
  storage: Pick<Storage, "setItem"> | null,
  day: string,
  ids: readonly string[],
): void {
  try {
    storage?.setItem(TODAY_READ_KEY, JSON.stringify({ day, ids: cleanIds(ids) }));
  } catch {
    /* 저장 못 해도 이번 화면은 그대로 쓴다 */
  }
}

/** 한 장을 읽음으로 표시한다. 이미 있으면 그대로 둔다 */
export function addReadId(ids: readonly string[], id: string): string[] {
  if (!id || ids.includes(id)) return [...ids];
  return [...ids, id];
}

/** 읽음 표시를 되돌린다 */
export function removeReadId(ids: readonly string[], id: string): string[] {
  return ids.filter((x) => x !== id);
}

/** 지금 화면의 카드 중 몇 장을 읽었나 — 화면에 없는 id는 세지 않는다 */
export function countRead(
  ids: readonly string[],
  rows: readonly Pick<MobileFeedRow, "id">[],
): number {
  return rows.reduce((n, row) => (ids.includes(row.id) ? n + 1 : n), 0);
}

/**
 * 확인 상태 옆에 붙는 한 줄 — "왜 이 상태인가요?"에 대한 답.
 *
 * 배경지식이 없는 사람에게 말을 거는 문장으로 쓴다. '1등급', '독립 매체' 같은
 * 규칙 용어 대신 "서로 다른 매체 몇 곳이 따로 보도했나"를 그대로 풀어 쓴다.
 * 카드가 들고 온 숫자만 말하고, 숫자가 없으면 숫자를 만들지 않는다.
 */
export function verdictLearningHint(
  row: Pick<MobileFeedRow, "verdict" | "sourceCount" | "docCount">,
  en: boolean,
): string {
  const sources = Number.isFinite(row.sourceCount) ? Math.max(0, Math.floor(row.sourceCount)) : 0;
  const docs = Number.isFinite(row.docCount) ? Math.max(0, Math.floor(row.docCount)) : 0;

  if (en) {
    if (row.verdict === "confirmed") {
      const base =
        sources >= 2
          ? `${sources} different outlets each reported it.`
          : "More than one outlet reported it separately.";
      return docs > 0
        ? `${base} ${docs} official government document${docs === 1 ? "" : "s"} attached.`
        : base;
    }
    if (row.verdict === "likely") {
      const base =
        sources === 1
          ? "Only one outlet reported it so far. A second outlet saying the same would make it Confirmed."
          : sources >= 2
            ? "Not yet several different outlets reporting the same thing."
            : "No outlet report has been confirmed yet.";
      return docs > 0
        ? `${base} ${docs} government document${docs === 1 ? "" : "s"} attached.`
        : base;
    }
    return docs > 0
      ? `No outlet has reported it yet — only ${docs} government document${docs === 1 ? "" : "s"}.`
      : "No outlet has reported it yet. So far only words from the parties or their government.";
  }

  if (row.verdict === "confirmed") {
    const base =
      sources >= 2
        ? `서로 다른 매체 ${sources}곳이 같은 일을 따로 보도했어요.`
        : "서로 다른 매체가 같은 일을 따로 보도했어요.";
    return docs > 0 ? `${base} 정부 문서 ${docs}건도 붙어 있고요.` : base;
  }

  if (row.verdict === "likely") {
    const base =
      sources === 1
        ? "아직 한 매체만 보도했어요. 다른 매체도 같은 말을 하면 '확인'으로 올라가요."
        : sources >= 2
          ? "아직 서로 다른 매체 여러 곳이 같은 내용을 보도하지는 않았어요."
          : "아직 어느 매체가 보도했는지 확인되지 않았어요.";
    return docs > 0 ? `${base} 정부 문서 ${docs}건은 붙어 있어요.` : base;
  }

  return docs > 0
    ? `매체 보도는 아직 없고, 정부 문서 ${docs}건만 붙어 있어요.`
    : "매체 보도는 아직 없어요. 당사자나 그 나라 정부 쪽 말만 있는 상태예요.";
}

/** 진도 줄에 쓰는 말 — "오늘 핵심 3장 중 2장 읽음" */
export function todayProgressLabel(done: number, total: number, en: boolean): string {
  if (en) return `${done} of ${total} cards read today`;
  return `오늘 핵심 ${total}장 중 ${done}장 읽음`;
}
