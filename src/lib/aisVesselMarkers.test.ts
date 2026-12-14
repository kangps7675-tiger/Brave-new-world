import { describe, expect, it } from "vitest";
import { aisTrackerArrowSvg, aisTrackerKind, aisTrackerMark } from "@/lib/aisVesselMarkers";

describe("aisTrackerKind", () => {
  it("picks a different mark per vessel class", () => {
    expect(aisTrackerKind({ shipType: 70, category: "commercial" })).toBe("cargo");
    expect(aisTrackerKind({ shipType: 80, category: "commercial" })).toBe("tanker");
    expect(aisTrackerKind({ shipType: 60, category: "commercial" })).toBe("passenger");
    expect(aisTrackerKind({ shipType: 30, category: "commercial" })).toBe("fishing");
    expect(aisTrackerKind({ shipType: 2, category: "commercial" })).toBe("fishing");
    expect(aisTrackerKind({ shipType: 40, category: "commercial" })).toBe("hsc");
    expect(aisTrackerKind({ shipType: 52, category: "other" })).toBe("special");
    expect(aisTrackerKind({ shipType: 7, category: "commercial" })).toBe("cargo");
    expect(aisTrackerKind({ shipType: 37, category: "other" })).toBe("pleasure");
    expect(aisTrackerKind({ shipType: 35, category: "military" })).toBe("military");
    expect(aisTrackerKind({ shipType: 70, category: "commercial", disguised: true })).toBe(
      "disguised",
    );
  });

  it("draws a distinct arrow silhouette per kind", () => {
    const cargo = aisTrackerArrowSvg("cargo", "#1B8F3A", 32);
    const tanker = aisTrackerArrowSvg("tanker", "#E10600", 32);
    const military = aisTrackerArrowSvg("military", "#111827", 32);
    expect(cargo).not.toBe(tanker);
    expect(military).toContain("M16 1 L26 13.5");
    expect(cargo).not.toContain("M16 1 L26 13.5");
  });

  it("위장선은 빈 화살이 아니라 어두운 헐 + 주황 경고 테두리로 그린다", () => {
    const svg = aisTrackerArrowSvg("disguised", "#F59E0B", 30);
    // 예전: fill="none" + rgba(15,23,42,0.55) 짙은 테두리 → 어두운 바다에서 비가시
    expect(svg).not.toContain("rgba(15,23,42,0.55)");
    expect(svg).toContain('#1e293b');
    expect(svg).toContain('#f59e0b');
    expect(svg).toContain('width="30"');
    // 일반 상선 화살 실루엣을 그대로 쓰지 않는다 — 俯視 상선 헐
    expect(svg).not.toContain("M16 1.4 L25.2 30");
  });

  it("위장선 트래커 표시는 채움·경고 테두리를 전제로 hollow가 아니다", () => {
    expect(aisTrackerMark({ shipType: 70, disguised: true }).hollow).toBe(false);
  });
});
