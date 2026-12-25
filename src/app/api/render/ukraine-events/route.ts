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

/** 격자는 하루 한 번 올라온다. 읽는 값은 인스턴스 메모리에 20분 둔다(시작값). */
const MEMO_MS = 20 * 60_000;
let memo: { at: number; value: ViinaRecentDots } | null = null;
/** 자료가 없을 때도 2분은 R2를 다시 두드리지 않는다(시작값). */
const MISSING_MEMO_MS = 2 * 60_000;
let missingAt = 0;
/** 동시에 들어온 요청은 R2를 한 번만 읽는다. */
let inflight: Promise<ViinaRecentDots> | null = null;

function loadRecent(now: number): Promise<ViinaRecentDots> {
  if (inflight) return inflight;
  const today = new Date(now).toISOString().slice(0, 10);
  // 자료가 며칠 늦어도 마지막 날을 찾도록 오늘 기준 앞 10일이 걸치는 달을 읽는다
  inflight = loadUkraineGridShards(gridMonthsFor(today, 10, 0))
    .then(({ shards }) => recentViinaDots(shards))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export async function GET(request: Request) {
  if (!VIINA_POLICY.renderingOnly) {
    return Response.json({ error: "viina-rendering-disabled" }, { status: 404 });
  }
  const gate = assertViinaRenderAccess(request);
  if (!gate.ok) return gate.response;

  const now = Date.now();
  if (memo && now - memo.at < MEMO_MS) {
    return Response.json({ ...memo.value, exportForbidden: true }, { headers: HEADERS });
  }
  if (missingAt && now - missingAt < MISSING_MEMO_MS) {
    return Response.json({ error: "viina-events-missing" }, { status: 404, headers: HEADERS });
  }

  let value: ViinaRecentDots;
  try {
    value = await loadRecent(now);
  } catch {
    return Response.json({ error: "viina-events-read-failed" }, { status: 502, headers: HEADERS });
  }
  if (value.latestDay == null) {
    missingAt = now;
    return Response.json(
      { error: "viina-events-missing", hint: "R2 viina/ukraine-events/grid 를 확인한다" },
      { status: 404, headers: HEADERS },
    );
  }
  missingAt = 0;
  memo = { at: now, value };
  return Response.json({ ...value, exportForbidden: true }, { headers: HEADERS });
}
