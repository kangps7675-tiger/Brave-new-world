import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SIPRI_ARMS_EVIDENCE_ENABLED,
  SIPRI_ARMS_LENS_ENABLED,
  isSipriArmsEvidenceActive,
  isSipriArmsLensActive,
  isSipriCommercialBlocked,
} from "@/lib/licensing/sipriPolicy";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sipriPolicy — 상업 티어 런타임 가드 (노란불 1)", () => {
  it("플래그 원본: 렌즈는 꺼짐, 속보 기록 칸은 켜짐 (무료 티어 기능 유지)", () => {
    expect(SIPRI_ARMS_LENS_ENABLED).toBe(false);
    expect(SIPRI_ARMS_EVIDENCE_ENABLED).toBe(true);
  });

  it("무료 티어: 속보 기록 칸은 켜짐, 렌즈는 꺼짐", () => {
    expect(isSipriCommercialBlocked({})).toBe(false);
    expect(isSipriArmsEvidenceActive({})).toBe(true);
    expect(isSipriArmsLensActive({})).toBe(false);
  });

  it("상업 티어 + SIPRI 허가 스위치 없음: 플래그가 켜져 있어도 둘 다 비활성", () => {
    const paid = {
      COMMERCIAL_TIER_ENABLED: "true",
    };
    expect(isSipriCommercialBlocked(paid)).toBe(true);
    expect(isSipriArmsEvidenceActive(paid)).toBe(false);
    expect(isSipriArmsLensActive(paid)).toBe(false);
    // NEXT_PUBLIC_ 만 켜진 빌드도 상업 티어로 본다
    expect(isSipriCommercialBlocked({ NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED: "true" })).toBe(true);
  });

  it("상업 티어라도 SIPRI_COMMERCIAL_LICENSE_OK=true 면 속보 기록 칸이 다시 켜진다", () => {
    const licensed = {
      COMMERCIAL_TIER_ENABLED: "true",
      SIPRI_COMMERCIAL_LICENSE_OK: "true",
    };
    expect(isSipriCommercialBlocked(licensed)).toBe(false);
    expect(isSipriArmsEvidenceActive(licensed)).toBe(true);
    // 렌즈는 별도 원시 플래그가 false 라 여전히 꺼짐
    expect(isSipriArmsLensActive(licensed)).toBe(false);
    // "1"·"TRUE" 는 허가로 인정하지 않는다
    expect(isSipriCommercialBlocked({ COMMERCIAL_TIER_ENABLED: "true", SIPRI_COMMERCIAL_LICENSE_OK: "1" })).toBe(true);
  });

  it("env 를 주지 않으면 실제 process.env 를 읽는다", () => {
    vi.stubEnv("COMMERCIAL_TIER_ENABLED", "true");
    vi.stubEnv("SIPRI_COMMERCIAL_LICENSE_OK", "");
    expect(isSipriCommercialBlocked()).toBe(true);
    expect(isSipriArmsEvidenceActive()).toBe(false);

    vi.stubEnv("SIPRI_COMMERCIAL_LICENSE_OK", "true");
    expect(isSipriArmsEvidenceActive()).toBe(true);
  });
});

describe("SIPRI API 라우트 — 상업 티어 404", () => {
  it("상업 티어 + 허가 없음 → 404 disabled", async () => {
    vi.stubEnv("COMMERCIAL_TIER_ENABLED", "true");
    vi.stubEnv("SIPRI_COMMERCIAL_LICENSE_OK", "");
    vi.resetModules();
    const { GET } = await import("@/app/api/sipri/arms/route");
    const res = await GET(new Request("http://localhost/api/sipri/arms?a=PRK&b=RUS"));
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: string; reason?: string };
    expect(body.error).toBe("disabled");
    expect(body.reason).toBe("license_required");
  });

  it("무료 티어에서는 응답한다", async () => {
    vi.stubEnv("COMMERCIAL_TIER_ENABLED", "");
    vi.stubEnv("NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED", "");
    vi.resetModules();
    const { GET } = await import("@/app/api/sipri/arms/route");
    const res = await GET(new Request("http://localhost/api/sipri/arms?a=PRK&b=RUS"));
    expect(res.status).toBe(200);
  });
});
