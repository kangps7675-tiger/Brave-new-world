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

  // 자료가 며칠 늦어도 마지막 날을 찾도록 오늘 기준 앞 10일이 걸치는 달을 읽는다
  const today = new Date(now).toISOString().slice(0, 10);
  const months = gridMonthsFor(today, 10, 0);
  const { shards } = await loadUkraineGridShards(months);
  const value = recentViinaDots(shards);
  if (value.latestDay == null) {
    return Response.json(
      { error: "viina-events-missing", hint: "R2 viina/ukraine-events/grid 를 확인한다" },
      { status: 404, headers: HEADERS },
    );
  }
  memo = { at: now, value };
  return Response.json({ ...value, exportForbidden: true }, { headers: HEADERS });
}
