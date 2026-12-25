import { describe, expect, it } from "vitest";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import {
  UKMTO_DESK_FALLBACK_ROWS,
  UKMTO_DESK_MAX_ROWS,
  UKMTO_FLASH_MAX_AGE_MS,
  isUkmtoFresh,
  selectLatestUkmtoForDesk,
} from "@/lib/liveDesk/ukmtoDesk";

const NOW = Date.parse("2026-12-25T12:00:00Z");
const HOUR = 3600_000;

function inc(id: string, atMs: number | null): UkmtoIncidentPoint {
  return {
    id,
    lat: 12,
    lng: 44,
    incidentTypeName: "Attack",
    utcDateOfIncident: atMs == null ? null : new Date(atMs).toISOString(),
  } as unknown as UkmtoIncidentPoint;
}

describe("UKMTO 최신 사건만", () => {
  it("Flash는 12시간 안에 일어난 사건에만 선다", () => {
    expect(isUkmtoFresh(inc("a", NOW - 2 * HOUR), NOW)).toBe(true);
    expect(isUkmtoFresh(inc("b", NOW - UKMTO_FLASH_MAX_AGE_MS - HOUR), NOW)).toBe(false);
  });

  it("발생 시각을 모르면 최신으로 보지 않는다", () => {
    expect(isUkmtoFresh(inc("c", null), NOW)).toBe(false);
  });

  it("시그널 탭은 14일 안 사건을 최신순으로 최대 30건만 싣는다", () => {
    const list = Array.from({ length: 40 }, (_, i) => inc(`n${i}`, NOW - (i + 1) * HOUR));
    list.push(inc("old", NOW - 40 * 24 * HOUR));
    const out = selectLatestUkmtoForDesk(list, NOW);
    expect(out).toHaveLength(UKMTO_DESK_MAX_ROWS);
    expect(out[0].id).toBe("n0");
    expect(out.some((i) => i.id === "old")).toBe(false);
  });

  it("14일 안 사건이 없으면 가장 최근 몇 건만 둔다", () => {
    const list = Array.from({ length: 9 }, (_, i) => inc(`o${i}`, NOW - (30 + i) * 24 * HOUR));
    const out = selectLatestUkmtoForDesk(list, NOW);
    expect(out).toHaveLength(UKMTO_DESK_FALLBACK_ROWS);
    expect(out[0].id).toBe("o0");
  });
});
