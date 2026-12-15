import { LEADERS, LEADERSHIP_AS_OF } from "@/data/leadership";
import type { Leader } from "@/lib/leadership/types";
import { recentChanges } from "@/lib/leadership/trends";

/** 도구 독의 조직도 칸에 숫자를 붙일 때 세는 기간. 목록 화면의 180일보다 짧게 잡아 눈에 띄게 한다 */
export const DOCK_BADGE_DAYS = 30;

export type DockBadge = {
  /** 신임과 역할 변동 건수. 0이면 배지를 달지 않는다 */
  count: number;
  /** 후임이 지명만 된 자리. 건수에는 넣지 않고 설명에만 쓴다 */
  pending: number;
  /** 자료를 마지막으로 확인한 날 */
  asOf: string;
};

export function dockBadgeOf(leaders: readonly Leader[], asOf: string, days: number = DOCK_BADGE_DAYS): DockBadge {
  const rows = recentChanges(leaders, asOf, days);
  const pending = rows.filter((row) => row.kind === "pending").length;
  return { count: rows.length - pending, pending, asOf };
}

export function leadershipDockBadge(): DockBadge {
  return dockBadgeOf(LEADERS, LEADERSHIP_AS_OF);
}

/** 독 설명 문구. 숫자와 자료 기준일을 같이 적는다 */
export function dockBadgeHint(badge: DockBadge, en: boolean): string {
  const base = en ? "Open the org chart and people watch" : "주요국 조직도 및 인물동향 열기";
  if (badge.count === 0 && badge.pending === 0) return base;
  const parts: string[] = [];
  if (badge.count > 0) parts.push(en ? `${badge.count} changes in ${DOCK_BADGE_DAYS} days` : `최근 ${DOCK_BADGE_DAYS}일 교체·변동 ${badge.count}건`);
  if (badge.pending > 0) parts.push(en ? `${badge.pending} nominated` : `교체 예정 ${badge.pending}건`);
  return `${base} · ${parts.join(", ")} (${en ? "as of" : "자료 기준"} ${badge.asOf})`;
}
