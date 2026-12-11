import type { FlashVerdict } from "@/lib/news/flashVerdict";

/**
 * 판정 변경(Flipped) 기록 — 사건마다 마지막으로 본 판정을 브라우저에 남긴다.
 *
 * 이 칸은 「새 근거가 붙어 판정이 실제로 달라졌다」만 말한다. 처음 본 사건은 그 판정을
 * 기준선으로 저장할 뿐 배지를 달지 않고, 같은 판정이 이어지면 아무것도 달지 않는다.
 * 판정 계산(`flashVerdictFor`)은 그대로 두고, 계산 결과의 **변화만** 여기서 잡는다.
 *
 * 저장 키는 localStorage다(`straitdesk-*` 관례). 저장이 막힌 브라우저(사생활 모드)에서는
 * 조용히 아무 배지도 달지 않는다 — 화면이 깨지느니 배지가 없는 편이 낫다.
 */

export type VerdictFlip = {
  /** 바뀌기 전 판정 */
  from: FlashVerdict;
  /** 지금 판정 */
  to: FlashVerdict;
  /** 판정이 바뀐 것으로 관측된 시각 (epoch ms) */
  observedAt: number;
};

const STORAGE_KEY = "straitdesk-flash-verdicts";
/** 배지를 보여 주는 기간 — 지난주에 바뀐 판정을 오늘 카드에 달지 않는다 */
const SHOW_FOR_MS = 7 * 24 * 3_600_000;
/** 저장 상한 — 사건이 아무리 많아도 이만큼만 */
const KEEP = 500;

type Record_ = {
  /** 지금 판정 */
  v: FlashVerdict;
  /** 이 판정을 처음 관측한 시각 */
  seenAt: number;
  /** 마지막으로 판정이 바뀐 기록 */
  flip?: { from: FlashVerdict; at: number };
};

type Store = Record<string, Record_>;

const VERDICTS: readonly FlashVerdict[] = ["confirmed", "likely", "solo", "nodata"];

function isVerdict(v: unknown): v is FlashVerdict {
  return typeof v === "string" && (VERDICTS as readonly string[]).includes(v);
}

function readStore(): Store {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const out: Store = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== "object") continue;
      const row = value as Record<string, unknown>;
      if (!isVerdict(row.v)) continue;
      const seenAt = Number(row.seenAt);
      const rec: Record_ = { v: row.v, seenAt: Number.isFinite(seenAt) ? seenAt : 0 };
      const flip = row.flip as Record<string, unknown> | undefined;
      if (flip && isVerdict(flip.from)) {
        const at = Number(flip.at);
        if (Number.isFinite(at)) rec.flip = { from: flip.from, at };
      }
      out[id] = rec;
    }
    return out;
  } catch {
    return {};
  }
}

function writeStore(store: Store) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* 저장 실패해도 화면은 동작 — 배지만 빠진다 */
  }
}

/** 오래된 기록을 버린다: 이번 목록에 있는 사건 + 최근 7일 안에 본 사건만 KEEP개까지 */
function trim(store: Store, liveIds: ReadonlySet<string>, nowMs: number) {
  const rows = Object.entries(store)
    .filter(([id, rec]) => liveIds.has(id) || nowMs - rec.seenAt <= SHOW_FOR_MS)
    .sort(([, a], [, b]) => b.seenAt - a.seenAt)
    .slice(0, KEEP);
  for (const key of Object.keys(store)) delete store[key];
  for (const [id, rec] of rows) store[id] = rec;
}

/**
 * 이번에 화면에 있는 사건들의 판정을 기록하고, 「판정이 달라진」 사건만 돌려준다.
 * 처음 본 사건은 기준선만 남기고 조용히 지나간다.
 */
export function recordFlashVerdicts(
  entries: readonly { id: string; verdict: FlashVerdict }[],
  nowMs: number = Date.now(),
): Map<string, VerdictFlip> {
  const flips = new Map<string, VerdictFlip>();
  if (typeof window === "undefined" || entries.length === 0) return flips;

  const store = readStore();
  for (const entry of entries) {
    const prev = store[entry.id];
    if (!prev) {
      store[entry.id] = { v: entry.verdict, seenAt: nowMs };
      continue;
    }
    if (prev.v !== entry.verdict) {
      // 실제로 달라졌다 — 이 순간을 남기고 배지를 단다
      store[entry.id] = { v: entry.verdict, seenAt: nowMs, flip: { from: prev.v, at: nowMs } };
      flips.set(entry.id, { from: prev.v, to: entry.verdict, observedAt: nowMs });
      continue;
    }
    if (prev.flip) {
      if (nowMs - prev.flip.at <= SHOW_FOR_MS) {
        flips.set(entry.id, { from: prev.flip.from, to: entry.verdict, observedAt: prev.flip.at });
      } else {
        // 오래된 변경 표시는 지운다 — 카드에 지난주 화살표가 계속 붙어 있지 않게
        store[entry.id] = { v: prev.v, seenAt: prev.seenAt };
      }
    }
  }
  trim(store, new Set(entries.map((e) => e.id)), nowMs);
  writeStore(store);
  return flips;
}

/** 저장된 판정 기록 전부(디버그·테스트용) */
export function readFlashVerdicts(): Readonly<Record<string, Record_>> {
  return readStore();
}

export const FLIP_STORAGE_KEY = STORAGE_KEY;
export const FLIP_SHOW_FOR_MS = SHOW_FOR_MS;
