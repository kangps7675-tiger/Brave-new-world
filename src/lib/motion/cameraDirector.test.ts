import { describe, expect, it } from "vitest";
import {
  CAMERA_DIRECTOR_CANCEL_QUIET_MS,
  CAMERA_DIRECTOR_COOLDOWN_MS,
  CAMERA_DIRECTOR_ESCALATION_COOLDOWN_MS,
  CAMERA_DIRECTOR_PRESETS,
  buildCameraDirectorCommand,
  easeInOutCubic,
  easeInOutQuint,
  easeOutCubic,
  gradeFlashAlert,
  shouldDirectCamera,
  type CameraDirectorAlertLike,
  type CameraDirectorGateInput,
  type CameraEventGrade,
} from "@/lib/motion/cameraDirector";

function alert(over: Partial<CameraDirectorAlertLike> = {}): CameraDirectorAlertLike {
  return {
    kind: "breaking",
    title: "지정학 속보",
    text: null,
    category: "flash",
    lat: 35.1,
    lng: 129.1,
    theaterConvergence: null,
    market: null,
    marketSurge: null,
    physicalAnomaly: null,
    ...over,
  };
}

function gate(over: Partial<CameraDirectorGateInput> = {}): CameraDirectorGateInput {
  return {
    grade: "routine",
    reducedMotion: false,
    ultraLite: false,
    hidden: false,
    blocked: false,
    busy: false,
    idleMs: 60_000,
    sinceLastDirectedMs: Number.POSITIVE_INFINITY,
    sinceLastCanceledMs: Number.POSITIVE_INFINITY,
    lastDirectedGrade: null,
    ...over,
  };
}

describe("등급 판정 — gradeFlashAlert", () => {
  it("전선 수렴 경보(독립 축 ≥3)는 convergence_flash다", () => {
    const a = alert({
      category: "convergence",
      theaterConvergence: {
        flashpointId: "taiwan",
        flashpointNameKo: "대만해협",
        flashpointNameEn: "Taiwan Strait",
        tier: "critical",
        axisCount: 4,
        axisLabelsKo: [],
        axisLabelsEn: [],
        titleKo: "",
        titleEn: "",
        factKo: "",
        factEn: "",
      },
    });
    expect(gradeFlashAlert(a)).toBe("convergence_flash");
  });

  it("교전 분류(타격·전선·탄도미사일·폐쇄)는 engagement다", () => {
    for (const category of ["strike", "front", "ballistic_icbm", "closure"] as const) {
      expect(gradeFlashAlert(alert({ category }))).toBe("engagement");
    }
  });

  it("그 밖의 좌표 있는 지정학 속보는 routine이다", () => {
    expect(gradeFlashAlert(alert())).toBe("routine");
  });

  it("좌표가 없거나·깨졌거나·지정학 속보가 아니면 null이다", () => {
    expect(gradeFlashAlert(alert({ lat: null }))).toBeNull();
    expect(gradeFlashAlert(alert({ lng: Number.NaN }))).toBeNull();
    expect(gradeFlashAlert(alert({ lat: 0, lng: 0 }))).toBeNull();
    expect(gradeFlashAlert(alert({ kind: "surge" }))).toBeNull();
    expect(gradeFlashAlert(alert({ kind: "drop" }))).toBeNull();
    expect(gradeFlashAlert(alert({ kind: "market_session" }))).toBeNull();
    expect(gradeFlashAlert(null)).toBeNull();
  });
});

describe("등급별 프리셋 — 카메라 파라미터", () => {
  it("등급이 높을수록 더 가깝게·더 숙이고·더 오래 간다", () => {
    const { routine, engagement, convergence_flash } = CAMERA_DIRECTOR_PRESETS;
    expect(engagement.zoom).toBeGreaterThan(routine.zoom);
    expect(convergence_flash.zoom).toBeGreaterThan(engagement.zoom);
    expect(engagement.pitch).toBeGreaterThan(routine.pitch);
    expect(convergence_flash.pitch).toBeGreaterThan(engagement.pitch);
    expect(engagement.durationMs).toBeGreaterThan(routine.durationMs);
    expect(convergence_flash.durationMs).toBeGreaterThan(engagement.durationMs);
    expect(convergence_flash.minIdleMs).toBeLessThan(engagement.minIdleMs);
    expect(engagement.minIdleMs).toBeLessThan(routine.minIdleMs);
    for (const g of Object.keys(CAMERA_DIRECTOR_PRESETS) as CameraEventGrade[]) {
      const p = CAMERA_DIRECTOR_PRESETS[g];
      expect(p.pitch).toBeGreaterThanOrEqual(0);
      expect(p.pitch).toBeLessThanOrEqual(60);
      expect(p.zoom).toBeGreaterThan(1);
      expect(Number.isFinite(p.bearing)).toBe(true);
    }
  });

  it("이징은 0에서 0, 1에서 1이고 단조 증가한다", () => {
    for (const fn of [easeOutCubic, easeInOutCubic, easeInOutQuint]) {
      expect(fn(0)).toBeCloseTo(0, 9);
      expect(fn(1)).toBeCloseTo(1, 9);
      let prev = -1;
      for (let i = 0; i <= 20; i++) {
        const v = fn(i / 20);
        expect(v).toBeGreaterThanOrEqual(prev);
        expect(v).toBeLessThanOrEqual(1);
        prev = v;
      }
    }
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });
});

describe("게이트 — 조작권을 빼앗지 않는다", () => {
  it("기본(유휴 충분·차단 없음)은 허용한다", () => {
    expect(shouldDirectCamera(gate())).toBe(true);
  });

  it("모션 줄이기·초경량·숨은 탭·차단·이동 중이면 거부한다", () => {
    expect(shouldDirectCamera(gate({ reducedMotion: true }))).toBe(false);
    expect(shouldDirectCamera(gate({ ultraLite: true }))).toBe(false);
    expect(shouldDirectCamera(gate({ hidden: true }))).toBe(false);
    expect(shouldDirectCamera(gate({ blocked: true }))).toBe(false);
    expect(shouldDirectCamera(gate({ busy: true }))).toBe(false);
  });

  it("등급별 최소 유휴 시간을 지킨다", () => {
    expect(shouldDirectCamera(gate({ grade: "routine", idleMs: 7_999 }))).toBe(false);
    expect(shouldDirectCamera(gate({ grade: "routine", idleMs: 8_000 }))).toBe(true);
    expect(shouldDirectCamera(gate({ grade: "engagement", idleMs: 3_999 }))).toBe(false);
    expect(shouldDirectCamera(gate({ grade: "convergence_flash", idleMs: 2_499 }))).toBe(false);
    expect(shouldDirectCamera(gate({ grade: "convergence_flash", idleMs: 2_500 }))).toBe(true);
  });

  it("직전 자동 이동 쿨다운 안에서는 같은/낮은 등급을 거부한다", () => {
    expect(
      shouldDirectCamera(gate({ grade: "routine", sinceLastDirectedMs: 5_000, lastDirectedGrade: "routine" })),
    ).toBe(false);
    expect(
      shouldDirectCamera(gate({ grade: "routine", sinceLastDirectedMs: CAMERA_DIRECTOR_COOLDOWN_MS - 1 })),
    ).toBe(false);
    expect(
      shouldDirectCamera(gate({ grade: "routine", sinceLastDirectedMs: CAMERA_DIRECTOR_COOLDOWN_MS })),
    ).toBe(true);
  });

  it("상위 등급은 쿨다운 중에도 최소 간격(5초) 뒤에는 예외로 허용한다", () => {
    const last: CameraEventGrade = "routine";
    expect(
      shouldDirectCamera(
        gate({
          grade: "engagement",
          sinceLastDirectedMs: CAMERA_DIRECTOR_ESCALATION_COOLDOWN_MS - 1,
          lastDirectedGrade: last,
        }),
      ),
    ).toBe(false);
    expect(
      shouldDirectCamera(
        gate({
          grade: "engagement",
          sinceLastDirectedMs: CAMERA_DIRECTOR_ESCALATION_COOLDOWN_MS,
          lastDirectedGrade: last,
        }),
      ),
    ).toBe(true);
    expect(
      shouldDirectCamera(
        gate({ grade: "routine", sinceLastDirectedMs: 6_000, lastDirectedGrade: "convergence_flash" }),
      ),
    ).toBe(false);
  });

  it("사용자가 자동 이동을 끊은 뒤에는 25초 동안 다시 움직이지 않는다", () => {
    expect(
      shouldDirectCamera(gate({ sinceLastCanceledMs: CAMERA_DIRECTOR_CANCEL_QUIET_MS - 1 })),
    ).toBe(false);
    expect(shouldDirectCamera(gate({ sinceLastCanceledMs: CAMERA_DIRECTOR_CANCEL_QUIET_MS }))).toBe(true);
  });
});

describe("명령 생성 — buildCameraDirectorCommand", () => {
  it("게이트를 통과하면 등급 프리셋대로 flyTo 인자를 만든다", () => {
    const cmd = buildCameraDirectorCommand({
      grade: "engagement",
      lat: 35.1,
      lng: 129.1,
      currentZoom: 2,
      gate: gate({ grade: "engagement" }),
    });
    expect(cmd).not.toBeNull();
    expect(cmd!.center).toEqual([129.1, 35.1]);
    expect(cmd!.zoom).toBe(CAMERA_DIRECTOR_PRESETS.engagement.zoom);
    expect(cmd!.pitch).toBe(CAMERA_DIRECTOR_PRESETS.engagement.pitch);
    expect(cmd!.durationMs).toBe(CAMERA_DIRECTOR_PRESETS.engagement.durationMs);
    expect(cmd!.easing).toBe(CAMERA_DIRECTOR_PRESETS.engagement.easing);
  });

  it("이미 더 가까이 보고 있으면 줌아웃하지 않는다", () => {
    const cmd = buildCameraDirectorCommand({
      grade: "routine",
      lat: 35.1,
      lng: 129.1,
      currentZoom: 7.5,
      gate: gate(),
    });
    expect(cmd!.zoom).toBe(7.5);
  });

  it("게이트가 막거나 좌표가 깨졌으면 null이다", () => {
    expect(
      buildCameraDirectorCommand({
        grade: "routine",
        lat: 35.1,
        lng: 129.1,
        currentZoom: 2,
        gate: gate({ reducedMotion: true }),
      }),
    ).toBeNull();
    expect(
      buildCameraDirectorCommand({
        grade: "routine",
        lat: 91,
        lng: 129.1,
        currentZoom: 2,
        gate: gate(),
      }),
    ).toBeNull();
    expect(
      buildCameraDirectorCommand({
        grade: "routine",
        lat: 35.1,
        lng: 129.1,
        currentZoom: 2,
        gate: gate({ idleMs: 100 }),
      }),
    ).toBeNull();
  });
});
