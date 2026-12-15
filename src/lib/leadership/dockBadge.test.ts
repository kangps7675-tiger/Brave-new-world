import { describe, expect, it } from "vitest";
import { LEADERS, LEADERSHIP_AS_OF } from "@/data/leadership";
import { DOCK_BADGE_DAYS, dockBadgeHint, dockBadgeOf, leadershipDockBadge } from "@/lib/leadership/dockBadge";
import type { Leader } from "@/lib/leadership/types";

function leader(over: Partial<Leader>): Leader {
  return { ...(LEADERS[0] as Leader), since: "2020-01-01", update: undefined, pending: undefined, vacant: false, ...over };
}

describe("조직도 칸 숫자 배지", () => {
  it("30일 안에 취임했거나 역할이 바뀐 사람만 센다", () => {
    const rows = [
      leader({ since: "2026-12-01" }),
      leader({ update: { date: "2026-11-20", ko: "역할이 바뀌었다.", en: "Role changed." } }),
      leader({ since: "2026-05-01" }),
    ];
    expect(dockBadgeOf(rows, "2026-12-12").count).toBe(2);
  });

  it("지명만 된 자리는 건수에 넣지 않고 따로 센다", () => {
    const rows = [leader({ pending: { nominatedAt: "2026-12-05" } as Leader["pending"] })];
    const badge = dockBadgeOf(rows, "2026-12-12");
    expect(badge.count).toBe(0);
    expect(badge.pending).toBe(1);
  });

  it("설명 문구에 건수와 자료 기준일을 적고, 변동이 없으면 이름만 둔다", () => {
    expect(dockBadgeHint({ count: 3, pending: 1, asOf: "2026-12-12" }, false)).toBe(
      `주요국 조직도 및 인물동향 열기 · 최근 ${DOCK_BADGE_DAYS}일 교체·변동 3건, 교체 예정 1건 (자료 기준 2026-12-12)`,
    );
    expect(dockBadgeHint({ count: 0, pending: 0, asOf: "2026-12-12" }, false)).toBe("주요국 조직도 및 인물동향 열기");
  });

  it("실제 자료로 셀 수 있고 기준일은 자료 기준일이다", () => {
    const badge = leadershipDockBadge();
    expect(badge.asOf).toBe(LEADERSHIP_AS_OF);
    expect(badge.count).toBeGreaterThanOrEqual(0);
  });
});
