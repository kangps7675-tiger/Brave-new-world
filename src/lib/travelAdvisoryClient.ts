/**
 * 여행경보 클라이언트 저장소 — 화면 하나가 아니라 몇 곳(긴급 배너 호스트 · 아래 목록)이
 * 같은 응답을 같이 쓴다. `useSyncExternalStore` 로 구독한다.
 *
 * 한 번 받은 응답은 10분 동안 다시 부르지 않는다(서버 10분 기억·CDN 5분과 맞춤).
 * 실패 응답(ok:false·네트워크 오류)은 기억하지 않고 지난 사본이 있으면 그대로 둔다 —
 * 지어내지 않는다. 추가 유료 호출 0원(우리 라우트 하나).
 */

import type { TravelAdvisoryItem, TravelAdvisoryPayload } from "@/lib/travelAdvisorySignal";

export const TRAVEL_ADVISORY_CLIENT_TTL_MS = 10 * 60_000;

export type TravelAdvisoryClientState = {
  payload: TravelAdvisoryPayload | null;
  loading: boolean;
  fetchedAt: number | null;
  /** A4 문서 창으로 연 항목 (없으면 null) */
  selected: TravelAdvisoryItem | null;
};

const INITIAL_STATE: TravelAdvisoryClientState = {
  payload: null,
  loading: false,
  fetchedAt: null,
  selected: null,
};

let state: TravelAdvisoryClientState = { ...INITIAL_STATE };
const listeners = new Set<() => void>();
let inflight: Promise<void> | null = null;

function setState(patch: Partial<TravelAdvisoryClientState>): void {
  state = { ...state, ...patch };
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      /* 한 구독자의 오류가 다른 구독자를 막지 않는다 */
    }
  }
}

export function getTravelAdvisoryState(): TravelAdvisoryClientState {
  return state;
}

export function subscribeTravelAdvisories(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function refreshTravelAdvisories(options: {
  force?: boolean;
  fetchImpl?: typeof fetch;
  now?: number;
} = {}): Promise<void> {
  const now = options.now ?? Date.now();
  if (
    !options.force &&
    state.fetchedAt != null &&
    now - state.fetchedAt < TRAVEL_ADVISORY_CLIENT_TTL_MS
  ) {
    return;
  }
  if (inflight) return inflight;
  const fetchImpl = options.fetchImpl ?? fetch;
  setState({ loading: true });
  const job = (async () => {
    try {
      const res = await fetchImpl("/api/travel-advisories", {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        setState({ loading: false });
        return;
      }
      const payload = (await res.json()) as Partial<TravelAdvisoryPayload>;
      if (!payload || typeof payload !== "object" || !Array.isArray(payload.items) || payload.ok !== true) {
        setState({ loading: false });
        return;
      }
      setState({
        payload: payload as TravelAdvisoryPayload,
        loading: false,
        fetchedAt: now,
      });
    } catch {
      setState({ loading: false });
    } finally {
      inflight = null;
    }
  })();
  inflight = job;
  return job;
}

export function selectTravelAdvisory(item: TravelAdvisoryItem | null): void {
  setState({ selected: item });
}

/** 테스트 전용 */
export function __resetTravelAdvisoryClientForTests(): void {
  state = { ...INITIAL_STATE };
  inflight = null;
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      /* ignore */
    }
  }
}
