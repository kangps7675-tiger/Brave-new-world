import { VIINA_POLICY } from "@/lib/licensing/viinaPolicy";
import { assertViinaRenderAccess } from "@/lib/licensing/viinaRenderGate";
import { gridMonthsFor } from "@/lib/ukraineEvents/grid";
import { recentViinaDots, type ViinaRecentDots } from "@/lib/ukraineEvents/recentDots";
import { loadUkraineGridShards } from "@/lib/ukraineEvents/store";

/**
 * 지구본 렌더 전용 — VIINA 최근 72시간(자료 마지막 날 포함 3일) 사건 점.
 * 세션 쿠키·same-origin 게이트를 통과한 같은 앱 화면에만 준다. 공개 API가 아니다.
 * 월별 격자(0.01도 칸, 유형 표시·기사 수)만 쓰고 기사 제목·주소·본문은 싣지 않는다.
 * @see docs/copyright-checklist.md
 */
const HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Viina-Policy": "rendering-only",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
} as const;

/**
 * R2를 못 읽을 때 함수가 300초를 다 채우던 것을 막는 상한. 정상 읽기는 1초 안팎이다.
 * R2 한 번의 시한(`UKRAINE_R2_READ_TIMEOUT_MS`, 15초)과 아래 읽기 시한(20초)보다 넉넉히 잡는다.
 */
export const maxDuration = 30;

/** 격자는 하루 한 번 올라온다. 읽는 값은 인스턴스 메모리에 20분 둔다(시작값). */
const MEMO_MS = 20 * 60_000;
/** 달 하나라도 못 읽은 채 만든 값은 2분만 둔다(시작값). */
const PARTIAL_MEMO_MS = 2 * 60_000;
/** R2가 안 될 때 내줄 수 있는 마지막 좋은 값의 나이 상한(시작값). 점은 자료 마지막 날 기준이라 하루 지나도 같다. */
const STALE_MAX_MS = 24 * 60 * 60_000;
let memo: { at: number; ttl: number; value: ViinaRecentDots } | null = null;
/** 자료가 없을 때도 2분은 R2를 다시 두드리지 않는다(시작값). */
const MISSING_MEMO_MS = 2 * 60_000;
let missingAt = 0;
/** 읽기가 실패(시한 초과 포함)하면 2분은 다시 기다리지 않고 바로 답한다(시작값). */
const FAILED_MEMO_MS = 2 * 60_000;
let failedAt = 0;
/** 한 번 읽기 전체의 시한. 넘으면 그 읽기를 버리고 다음 요청이 새로 읽는다. */
const READ_DEADLINE_MS = 20_000;
/**
 * 동시에 들어온 요청은 R2를 한 번만 읽는다.
 * 예전에는 이 약속이 한 번 멈추면 같은 인스턴스의 다음 요청이 모두 그 약속을 기다리다 300초에 끊겼다.
 * 지금은 시한이 지나면 약속이 실패로 끝나고 자리도 비운다.
 */
type Loaded = ViinaRecentDots & { partial: boolean };
let inflight: Promise<Loaded> | null = null;

class ViinaReadFailed extends Error {}

function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ViinaReadFailed(`deadline ${ms}ms`)), ms);
  });
  return Promise.race([promise, deadline]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

const log = (m: string) => console.warn(`[render/ukraine-events] ${m}`);

function loadRecent(now: number): Promise<Loaded> {
  if (inflight) return inflight;
  const today = new Date(now).toISOString().slice(0, 10);
  // 자료가 며칠 늦어도 마지막 날을 찾도록 오늘 기준 앞 10일이 걸치는 달을 읽는다
  const read = loadUkraineGridShards(gridMonthsFor(today, 10, 0), { log }).then(({ shards, failed }): Loaded => {
    const value = recentViinaDots(shards);
    // 점을 하나도 못 만들었는데 실패한 달이 있으면 "자료 없음"이 아니라 "못 읽음"이다
    if (value.latestDay == null && failed.length > 0) throw new ViinaReadFailed(`failed months ${failed.join(",")}`);
    return { ...value, partial: failed.length > 0 };
  });
  const promise = withDeadline(read, READ_DEADLINE_MS).finally(() => {
    if (inflight === promise) inflight = null;
  });
  inflight = promise;
  return promise;
}

function staleOrFailed(now: number): Response {
  if (memo && now - memo.at < STALE_MAX_MS) {
    return Response.json(
      { ...memo.value, exportForbidden: true },
      { headers: { ...HEADERS, "X-Viina-Stale": "1" } },
    );
  }
  return Response.json({ error: "viina-events-read-failed" }, { status: 502, headers: HEADERS });
}

export async function GET(request: Request) {
  if (!VIINA_POLICY.renderingOnly) {
    return Response.json({ error: "viina-rendering-disabled" }, { status: 404 });
  }
  const gate = assertViinaRenderAccess(request);
  if (!gate.ok) return gate.response;

  const now = Date.now();
  if (memo && now - memo.at < memo.ttl) {
    return Response.json({ ...memo.value, exportForbidden: true }, { headers: HEADERS });
  }
  if (missingAt && now - missingAt < MISSING_MEMO_MS) {
    return Response.json({ error: "viina-events-missing" }, { status: 404, headers: HEADERS });
  }
  if (failedAt && now - failedAt < FAILED_MEMO_MS) {
    return staleOrFailed(now);
  }

  let loaded: Loaded;
  try {
    loaded = await loadRecent(now);
  } catch (e) {
    failedAt = now;
    log(`read failed - ${e instanceof Error ? e.message : "unknown"}`);
    return staleOrFailed(now);
  }
  failedAt = 0;
  const { partial, ...value } = loaded;
  if (value.latestDay == null) {
    missingAt = now;
    return Response.json(
      { error: "viina-events-missing", hint: "R2 viina/ukraine-events/grid 를 확인한다" },
      { status: 404, headers: HEADERS },
    );
  }
  missingAt = 0;
  memo = { at: now, ttl: partial ? PARTIAL_MEMO_MS : MEMO_MS, value };
  return Response.json({ ...value, exportForbidden: true }, { headers: HEADERS });
}
