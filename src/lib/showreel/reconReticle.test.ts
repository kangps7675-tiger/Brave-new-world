import { describe, expect, it } from "vitest";
import {
  RETICLE_CERTAINTY_BADGE,
  formatReticleCoords,
  makeReticleTarget,
  reticleCertaintyForNodeKind,
  reticleTargetFromShowreelStop,
  showreelStopCertainty,
} from "@/lib/showreel/reconReticle";
import type { ShowreelStop } from "@/lib/showreel/selectShowreelStops";

const STOP: ShowreelStop = {
  id: "convergence:conv-1",
  nodeId: "convergence:conv-1",
  kind: "convergence",
  lat: 24.5,
  lng: 119.5,
  title: "대만해협 수렴 경보",
  titleEn: "Taiwan Strait convergence alert",
  summaryKo: "독립 축 4개",
  summaryEn: "4 independent axes",
  at: Date.UTC(2027, 0, 1, 12, 0, 0),
  score: 130,
  source: "수렴 경보",
  altitude: 0.52,
};

describe("reconReticle — 조준경 목표와 좌표 신뢰 등급", () => {
  it("좌표 표기 — 소수 4자리 + 방위", () => {
    expect(formatReticleCoords(26.6, 56.3)).toBe("26.6000°N 56.3000°E");
    expect(formatReticleCoords(-33.9, -70.6)).toBe("33.9000°S 70.6000°W");
  });

  it("등급 문구 — 확실한 척하지 않는다", () => {
    expect(RETICLE_CERTAINTY_BADGE.unconfirmed.ko).toBe("정확한 주소 미공개");
    expect(RETICLE_CERTAINTY_BADGE.estimated.ko).toBe("추정 위치");
    expect(RETICLE_CERTAINTY_BADGE.estimated.en).toBe("Estimated position");
    expect(RETICLE_CERTAINTY_BADGE.exact.ko).toBe("원문 명시 좌표");
  });

  it("쇼릴 정류장 종류별 등급 — 속보는 정확한 주소 미공개, 집계·교전은 추정 위치", () => {
    expect(showreelStopCertainty("breaking")).toBe("unconfirmed");
    expect(showreelStopCertainty("convergence")).toBe("estimated");
    expect(showreelStopCertainty("clash")).toBe("estimated");
  });

  it("정류장 → 조준경 목표", () => {
    const t = reticleTargetFromShowreelStop(STOP, false, 15)!;
    expect(t.id).toBe(STOP.id);
    expect(t.coordText).toBe("24.5000°N 119.5000°E");
    expect(t.certainty).toBe("estimated");
    expect(t.badge.ko).toBe("추정 위치");
    expect(t.zoom).toBe(15);
    expect(t.label).toBe("대만해협 수렴 경보");
    const en = reticleTargetFromShowreelStop(STOP, true, null)!;
    expect(en.label).toBe("Taiwan Strait convergence alert");
    expect(en.zoom).toBeNull();
  });

  it("온톨로지 노드 종류별 등급 — 좌표 없는 종류는 null", () => {
    expect(reticleCertaintyForNodeKind("breaking")).toBe("unconfirmed");
    expect(reticleCertaintyForNodeKind("infra")).toBe("unconfirmed");
    expect(reticleCertaintyForNodeKind("event")).toBe("estimated");
    expect(reticleCertaintyForNodeKind("convergence")).toBe("estimated");
    expect(reticleCertaintyForNodeKind("ticker")).toBeNull();
    expect(reticleCertaintyForNodeKind("market")).toBeNull();
  });

  it("잘못된 좌표·빈 이름은 목표를 만들지 않는다", () => {
    expect(makeReticleTarget({ id: "x", lat: 91, lng: 0, label: "t", source: "s", certainty: "estimated" })).toBeNull();
    expect(makeReticleTarget({ id: "x", lat: 10, lng: 0, label: "  ", source: "s", certainty: "estimated" })).toBeNull();
    expect(makeReticleTarget({ id: "x", lat: Number.NaN, lng: 0, label: "t", source: "s", certainty: "estimated" })).toBeNull();
    // 출처가 비면 '출처 미확인'으로 표시
    const t = makeReticleTarget({ id: "x", lat: 10, lng: 20, label: "t", source: "", certainty: "unconfirmed" })!;
    expect(t.source).toBe("출처 미확인");
  });
});
