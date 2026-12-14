import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NAV_STRIP_RAISE_WHEN_POPOVER_OPEN } from "@/components/HoverNav";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

describe("도구 줄 팝오버가 검색창 뒤로 깔리지 않는다", () => {
  it("팝오버가 열린 동안 도구 줄을 검색 줄(300·400)보다 높게 올린다", () => {
    expect(NAV_STRIP_RAISE_WHEN_POPOVER_OPEN).toContain("has-[[data-pm-popover-open]]:z-[500]");
    expect(NAV_STRIP_RAISE_WHEN_POPOVER_OPEN).toContain("has-[[data-major-schedules-window]]:z-[500]");
    expect(NAV_STRIP_RAISE_WHEN_POPOVER_OPEN).toContain("has-[[data-situation-window]]:z-[500]");
    expect(read("./HoverNav.tsx")).toContain("${NAV_STRIP_RAISE_WHEN_POPOVER_OPEN}");
  });

  it("상단 상황 알약의 브리핑 판은 열려 있는 동안만 표식을 단다", () => {
    const src = read("./intel/SituationPill.tsx");
    expect(src).toContain("data-situation-window");
    expect(src.indexOf("{open ? (")).toBeLessThan(src.indexOf("data-situation-window"));
  });

  it("두 팝오버가 열릴 때만 표식을 단다", () => {
    expect(read("./globe/PolymarketNavChip.tsx")).toContain('data-pm-popover-open={open ? "" : undefined}');
    expect(read("./globe/MajorScheduleDesk.tsx")).toContain("data-major-schedules-window");
  });
});
