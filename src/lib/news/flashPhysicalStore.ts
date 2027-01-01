import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import {
  flashPhysicalAnchor,
  parseFlashPhysical,
  type FlashPhysical,
  type FlashPhysicalAnchor,
  type FlashPhysicalLookup,
} from "@/lib/news/flashPhysical";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 속보 배지 물리 근거 — 화면 전체가 함께 쓰는 저장소.
 *
 * 수신함·사건 파일·지도 콜아웃·모바일이 같은 속보를 따로 물으면 배지가 화면마다 달라질 수 있다.
 * 그래서 조회 결과를 컴포넌트 밖 한 곳에 두고, 각 화면은 `useFlashPhysical(items)`로 같은 표를 읽는다.
 * 지도 레이어를 켰는지와 상관없이 서버(`/api/flash-physical`)에 묻는다. 배지가 레이어 설정에 따라 바뀌면 안 된다.
 */

/** 이만큼 지난 결과는 다시 묻는다. 위성 열점은 몇 시간마다 새로 들어온다 */
export const FLASH_PHYSICAL_REFRESH_MS = 10 * 60_000;
const BATCH_DELAY_MS = 400;
const BATCH_MAX = 60;

const results = new Map<string, { at: number; value: FlashPhysical }>();
const inFlight = new Set<string>();
const queue = new Map<string, FlashPhysicalAnchor>();
const listeners = new Set<() => void>();
let snapshot: FlashPhysicalLookup = new Map();
let timer: ReturnType<typeof setTimeout> | null = null;

const EMPTY: FlashPhysicalLookup = new Map();

function emit(): void {
  const next = new Map<string, FlashPhysical>();
  for (const [id, row] of results) next.set(id, row.value);
  snapshot = next;
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

async function flush(): Promise<void> {
  timer = null;
  const batch = [...queue.values()].slice(0, BATCH_MAX);
  for (const a of batch) {
    queue.delete(a.id);
    inFlight.add(a.id);
  }
  if (queue.size > 0) schedule();
  if (batch.length === 0) return;
  let changed = false;
  try {
    const res = await fetch("/api/flash-physical", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ anchors: batch }),
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean; byId?: Record<string, unknown> };
      const now = Date.now();
      for (const [id, raw] of Object.entries(json.byId ?? {})) {
        const parsed = parseFlashPhysical(raw);
        if (!parsed) continue;
        results.set(id, { at: now, value: parsed });
        changed = true;
      }
    }
  } catch {
    // 물리 근거를 못 받으면 배지는 매체 판정 그대로다. 다음 새로 고침에 다시 묻는다
  } finally {
    for (const a of batch) inFlight.delete(a.id);
  }
  if (changed) emit();
}

function schedule(): void {
  if (timer != null) return;
  timer = setTimeout(() => {
    void flush();
  }, BATCH_DELAY_MS);
}

/** 아직 없거나 오래된 속보만 묶어서 묻는다 */
export function requestFlashPhysical(anchors: readonly FlashPhysicalAnchor[], now: number = Date.now()): void {
  let added = false;
  for (const a of anchors) {
    if (inFlight.has(a.id) || queue.has(a.id)) continue;
    const have = results.get(a.id);
    if (have && now - have.at < FLASH_PHYSICAL_REFRESH_MS) continue;
    queue.set(a.id, a);
    added = true;
  }
  if (added) schedule();
}

export function getFlashPhysicalLookup(): FlashPhysicalLookup {
  return snapshot;
}

/**
 * 속보 목록의 물리 근거 표. `flashVerdictFor(item, pool, docs, lookup)`에 그대로 넘긴다.
 * 좌표를 출처가 준 타격·선박 피격 속보만 묻고, 나머지는 표에 없어 매체 판정 그대로다.
 */
export function useFlashPhysical(items: readonly StackItem[] | null | undefined): FlashPhysicalLookup {
  const anchors = useMemo(() => {
    const out: FlashPhysicalAnchor[] = [];
    for (const it of items ?? []) {
      const a = flashPhysicalAnchor(it);
      if (a) out.push(a);
    }
    return out;
  }, [items]);
  const key = anchors.map((a) => a.id).join("\u0001");
  useEffect(() => {
    if (anchors.length === 0) return;
    requestFlashPhysical(anchors);
    return visibleInterval(() => requestFlashPhysical(anchors), FLASH_PHYSICAL_REFRESH_MS);
    // 같은 속보 묶음이면 다시 걸지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return useSyncExternalStore(subscribe, getFlashPhysicalLookup, () => EMPTY);
}

/** 테스트용 */
export function __resetFlashPhysicalStore(): void {
  results.clear();
  inFlight.clear();
  queue.clear();
  if (timer != null) clearTimeout(timer);
  timer = null;
  snapshot = new Map();
}
