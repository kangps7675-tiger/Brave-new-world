/**
 * 물리 신호 Flash 기억 — 같은 지역·사건·센서 이상은 한 번만.
 *
 * 폴링(2~5분)이 돌 때마다 같은 GPS 재밍 권역·같은 열점·같은 지진·같은 비상 스쿽이
 * 계속 잡히므로, 사건 키를 세션 메모리와 localStorage에 함께 남겨 재알림을 막는다.
 *  - 같은 키(지역/사건/센서): TTL 안에는 다시 울리지 않는다.
 *    · GPS 재밍 권역 12시간 · 위성 열점 시설 24시간 · 천층 지진 사건 72시간
 *    · 항공기 비상 스쿽(기체×코드) 12시간 · 전력 도급/전력망 24시간 · BGP 국가×이상 24시간
 *  - 같은 종류는 짧은 쿨다운을 둔다(너무 잦은 연속 알림 방지).
 *
 * 속보수신함 연동: 실제로 뜬 물리 신호를 최근 기록으로 남겨 수신함 목록에 합친다.
 * (window가 없는 테스트·SSR에서는 메모리만 쓴다.)
 */

import type { FlashAlert, PhysicalAnomalyKind } from "@/lib/flashAlert";
import type { SignalBaseline } from "@/lib/signalBaseline";

export const PHYSICAL_DEDUP_TTL_MS: Record<PhysicalAnomalyKind, number> = {
  "gps-jam": 12 * 3_600_000,
  "firms-thermal": 24 * 3_600_000,
  "shallow-quake": 72 * 3_600_000,
  "nuclear-site-seismic": 72 * 3_600_000,
  "adsb-emergency": 12 * 3_600_000,
  "energy-facility": 24 * 3_600_000,
  "power-grid": 24 * 3_600_000,
  bgp: 24 * 3_600_000,
};

/** 같은 종류가 이 안에 또 오면 삼킨다 */
export const PHYSICAL_KIND_COOLDOWN_MS: Record<PhysicalAnomalyKind, number> = {
  "gps-jam": 30 * 60_000,
  "firms-thermal": 60 * 60_000,
  "shallow-quake": 15 * 60_000,
  "nuclear-site-seismic": 15 * 60_000,
  "adsb-emergency": 60_000,
  "energy-facility": 30 * 60_000,
  "power-grid": 30 * 60_000,
  bgp: 30 * 60_000,
};

const MEMORY_KEY = "cv-physical-flash-memory-v1";
const INBOX_KEY = "cv-physical-flash-inbox-v1";
const MEMORY_MAX = 200;
export const PHYSICAL_INBOX_MAX = 30;

type SeenEntry = { k: string; at: number; exp: number };

let seen = new Map<string, SeenEntry>();
let kindLast = new Map<PhysicalAnomalyKind, number>();
let hydrated = false;

function hasWindow(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  if (!hasWindow()) return;
  try {
    const raw = window.localStorage.getItem(MEMORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object") return;
    const rec = parsed as { seen?: unknown; kindLast?: unknown };
    if (Array.isArray(rec.seen)) {
      for (const item of rec.seen) {
        if (!item || typeof item !== "object") continue;
        const e = item as { k?: unknown; at?: unknown; exp?: unknown };
        if (typeof e.k !== "string" || typeof e.at !== "number" || typeof e.exp !== "number") continue;
        seen.set(e.k, { k: e.k, at: e.at, exp: e.exp });
      }
    }
    if (rec.kindLast && typeof rec.kindLast === "object") {
      for (const [kind, at] of Object.entries(rec.kindLast as Record<string, unknown>)) {
        if (typeof at === "number" && Number.isFinite(at)) kindLast.set(kind as PhysicalAnomalyKind, at);
      }
    }
  } catch {
    // 저장소가 깨져 있으면 빈 기억으로 시작한다
  }
}

function persist(): void {
  if (!hasWindow()) return;
  try {
    const payload = {
      seen: [...seen.values()].slice(-MEMORY_MAX),
      kindLast: Object.fromEntries(kindLast.entries()),
    };
    window.localStorage.setItem(MEMORY_KEY, JSON.stringify(payload));
  } catch {
    // 저장이 안 되면 이번 탭 세션 안에서만 막는다
  }
}

function prune(now: number): void {
  for (const [key, entry] of seen) {
    if (entry.exp <= now) seen.delete(key);
  }
}

/**
 * 지금 이 물리 신호를 울려도 되는가 — 같은 키의 TTL과 같은 종류의 쿨다운을 본다.
 * 순수 판단이 아니라 기억을 읽기만 한다(울릴 때 rememberPhysicalFlash가 기록한다).
 */
export function canEmitPhysicalFlash(
  kind: PhysicalAnomalyKind,
  dedupKey: string,
  now: number = Date.now(),
): boolean {
  hydrate();
  prune(now);
  // dedupKey는 이미 종류별 접두사(gpsjam:·firms:·usgs-quake:·squawk:·power:·bgp:)를 갖는다.
  // 같은 지진이 «시설 반경 지진»과 «천층 지진» 두 갈래로 와도 한 번만 울리도록 키에 kind를 또 붙이지 않는다.
  const key = dedupKey;
  const hit = seen.get(key);
  if (hit && hit.exp > now) return false;
  const last = kindLast.get(kind);
  if (last != null && now - last < PHYSICAL_KIND_COOLDOWN_MS[kind] && now >= last) return false;
  return true;
}

/** 실제로 울린 물리 신호를 기억한다 — 같은 키·같은 종류가 다시 오면 막힌다 */
export function rememberPhysicalFlash(
  kind: PhysicalAnomalyKind,
  dedupKey: string,
  now: number = Date.now(),
): void {
  hydrate();
  prune(now);
  seen.set(dedupKey, {
    k: dedupKey,
    at: now,
    exp: now + PHYSICAL_DEDUP_TTL_MS[kind],
  });
  if (seen.size > MEMORY_MAX) {
    const oldest = [...seen.values()].sort((a, b) => a.at - b.at).slice(0, seen.size - MEMORY_MAX);
    for (const entry of oldest) seen.delete(entry.k);
  }
  kindLast.set(kind, now);
  persist();
}

/* ───────────── 속보수신함 연동 ───────────── */

export type PhysicalFlashInboxItem = {
  id: string;
  kind: PhysicalAnomalyKind;
  sensorKo: string;
  sensorEn: string;
  title: string;
  factKo: string;
  factEn: string;
  lat: number | null;
  lng: number | null;
  at: number;
  relatedAssets: string[];
  sourceUrl: string | null;
  /** 평시 대비 배수 — 있으면 수신함 카드에도 같이 보인다 */
  baseline?: SignalBaseline | null;
};

let inbox: PhysicalFlashInboxItem[] = [];
let inboxHydrated = false;
const inboxListeners = new Set<() => void>();

function hydrateInbox(): void {
  if (inboxHydrated) return;
  inboxHydrated = true;
  if (!hasWindow()) return;
  try {
    const raw = window.localStorage.getItem(INBOX_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return;
    inbox = parsed.filter(
      (item): item is PhysicalFlashInboxItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as PhysicalFlashInboxItem).id === "string" &&
        typeof (item as PhysicalFlashInboxItem).title === "string" &&
        typeof (item as PhysicalFlashInboxItem).at === "number",
    );
  } catch {
    inbox = [];
  }
}

function emitInbox(): void {
  for (const listener of inboxListeners) listener();
}

function persistInbox(): void {
  if (!hasWindow()) return;
  try {
    window.localStorage.setItem(INBOX_KEY, JSON.stringify(inbox.slice(0, PHYSICAL_INBOX_MAX)));
  } catch {
    // 저장이 안 되면 이번 탭에서만 보인다
  }
}

/** FlashAlertOverlay가 물리 신호를 실제로 세운 순간 — 수신함에도 한 줄 남긴다 */
export function recordPhysicalFlashInbox(alert: FlashAlert): void {
  const physical = alert.physicalAnomaly;
  if (!physical) return;
  hydrateInbox();
  const id = `sensor:${physical.kind}:${physical.dedupKey}`;
  if (inbox.some((item) => item.id === id)) return;
  const item: PhysicalFlashInboxItem = {
    id,
    kind: physical.kind,
    sensorKo: physical.sensorKo,
    sensorEn: physical.sensorEn,
    title: alert.title,
    factKo: physical.factKo,
    factEn: physical.factEn,
    lat: alert.lat,
    lng: alert.lng,
    at: alert.at,
    relatedAssets: [...physical.relatedAssets],
    sourceUrl: physical.sourceUrl ?? null,
    baseline: physical.baseline ?? null,
  };
  inbox = [item, ...inbox].slice(0, PHYSICAL_INBOX_MAX);
  persistInbox();
  emitInbox();
}

export function getPhysicalFlashInbox(): PhysicalFlashInboxItem[] {
  hydrateInbox();
  return inbox;
}

export function subscribePhysicalFlashInbox(listener: () => void): () => void {
  hydrateInbox();
  inboxListeners.add(listener);
  return () => {
    inboxListeners.delete(listener);
  };
}

/** 테스트 전용 — 메모리와 (window가 있으면) 저장소까지 비운다 */
export function resetPhysicalFlashMemory(): void {
  seen = new Map();
  kindLast = new Map();
  hydrated = true;
  inbox = [];
  inboxHydrated = true;
  if (hasWindow()) {
    try {
      window.localStorage.removeItem(MEMORY_KEY);
      window.localStorage.removeItem(INBOX_KEY);
    } catch {
      // ignore
    }
  }
  emitInbox();
}
