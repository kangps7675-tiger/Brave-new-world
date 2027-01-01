import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GTA_COMMERCIAL_LICENSE_ENV,
  GTA_LICENSE_REQUIRED_REASON,
  isCommercialTierEnv,
  isGtaCommercialLicenseOk,
  isGtaCommercialPermitted,
} from "@/lib/commercial/gtaGate";

const ROOT = process.cwd();

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("gtaGate — 판정", () => {
  it("무료 티어는 허가 스위치 없이도 GTA 를 허용한다", () => {
    expect(isCommercialTierEnv({})).toBe(false);
    expect(isGtaCommercialPermitted({})).toBe(true);
    expect(isGtaCommercialPermitted({ COMMERCIAL_TIER_ENABLED: "false" })).toBe(true);
  });

  it("상업 티어에서 허가 스위치가 없으면 막는다 (서버 env · NEXT_PUBLIC_ 둘 다)", () => {
    expect(isCommercialTierEnv({ COMMERCIAL_TIER_ENABLED: "true" })).toBe(true);
    expect(isGtaCommercialPermitted({ COMMERCIAL_TIER_ENABLED: "true" })).toBe(false);
    expect(isGtaCommercialPermitted({ NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED: "true" })).toBe(false);
  });

  it("상업 티어라도 GTA_COMMERCIAL_LICENSE_OK=true 면 허용한다 — \"true\" 만 인정", () => {
    expect(isGtaCommercialPermitted({ COMMERCIAL_TIER_ENABLED: "true", GTA_COMMERCIAL_LICENSE_OK: "true" })).toBe(true);
    expect(isGtaCommercialLicenseOk({ GTA_COMMERCIAL_LICENSE_OK: "1" })).toBe(false);
    expect(isGtaCommercialLicenseOk({ GTA_COMMERCIAL_LICENSE_OK: "TRUE" })).toBe(false);
    expect(isGtaCommercialPermitted({ COMMERCIAL_TIER_ENABLED: "true", GTA_COMMERCIAL_LICENSE_OK: "false" })).toBe(false);
  });

  it("허가 스위치 이름과 사유 코드가 계약대로다", () => {
    expect(GTA_COMMERCIAL_LICENSE_ENV).toBe("GTA_COMMERCIAL_LICENSE_OK");
    expect(GTA_LICENSE_REQUIRED_REASON).toBe("license_required");
  });
});

describe("gtaGate — 배선 회귀 (파일이 가드를 계속 들고 있는가)", () => {
  const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

  it("GTA 라우트가 상업 게이트를 타고 license_required 로 막는다", () => {
    const route = read("src/app/api/layers/gta-interventions/route.ts");
    expect(route).toContain("isGtaCommercialPermitted");
    expect(route).toContain("GTA_LICENSE_REQUIRED_REASON");
    expect(route).toMatch(/if\s*\(\s*!isGtaCommercialPermitted\(\)\s*\)/);
    // 게이트 검사가 정적 파일 읽기(cachedFetchJson)보다 먼저 와야 한다
    const gateAt = route.indexOf("if (!isGtaCommercialPermitted())");
    const loadAt = route.indexOf("await cachedFetchJson(");
    expect(gateAt).toBeGreaterThan(-1);
    expect(loadAt).toBeGreaterThan(-1);
    expect(gateAt).toBeLessThan(loadAt);
  });

  it("수집 스크립트가 상업 티어에서 GTA API 를 부르기 전에 건너뛴다", () => {
    const script = read("scripts/fetch-gta-interventions.js");
    expect(script).toContain("GTA_COMMERCIAL_LICENSE_OK");
    expect(script).toContain("COMMERCIAL_TIER_ENABLED");
    const gateAt = script.indexOf("if (COMMERCIAL_TIER_ON && !GTA_COMMERCIAL_LICENSE_OK)");
    const apiAt = script.indexOf("const API = ");
    expect(gateAt).toBeGreaterThan(-1);
    expect(apiAt).toBeGreaterThan(-1);
    // 게이트는 main() 안에서 first fetch 이전에 있다
    const fetchAt = script.indexOf("await fetchPage(");
    expect(gateAt).toBeLessThan(fetchAt);
  });

  it("상업 티어에서 수집 스크립트를 실제로 돌리면 외부 호출 없이 0 으로 끝난다", () => {
    const script = path.join(ROOT, "scripts/fetch-gta-interventions.js");
    const res = spawnSync(process.execPath, [script], {
      cwd: ROOT,
      env: {
        ...process.env,
        COMMERCIAL_TIER_ENABLED: "true",
        NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED: "",
        GTA_COMMERCIAL_LICENSE_OK: "",
        GTA_API_KEY: "should-not-be-used",
      },
      encoding: "utf8",
      timeout: 15_000,
    });
    expect(res.status).toBe(0);
    expect(res.stdout).toContain("건너뜀");
    expect(res.stderr).not.toContain("GTA API");
  });

  it("계기판(opsChecks)과 레이어 게이트가 GTA 를 상업 티어에서 꺼진 것으로 본다", () => {
    const ops = read("src/lib/opsChecks.ts");
    expect(ops).toContain("isGtaCommercialLicenseOk");
    expect(ops).toMatch(/gtaActive:.*isGtaCommercialLicenseOk/);

    const prefGate = read("src/lib/licensing/layerPrefGate.ts");
    expect(prefGate).toMatch(/showGtaInterventions:\s*"gta-interventions"/);
  });
});

describe("GTA 라우트 GET — 상업 티어 런타임 차단", () => {
  it("상업 티어 + 허가 없음 → 빈 응답 · license_required", async () => {
    vi.stubEnv("COMMERCIAL_TIER_ENABLED", "true");
    vi.stubEnv("GTA_COMMERCIAL_LICENSE_OK", "");
    vi.stubEnv("API_STUB_MODE", "false");
    vi.resetModules();
    const { GET } = await import("@/app/api/layers/gta-interventions/route");
    const res = await GET(new Request("http://localhost/api/layers/gta-interventions?inForce=1"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      interventions: unknown[];
      count: number;
      available: boolean;
      reason: string;
    };
    expect(body.reason).toBe("license_required");
    expect(body.available).toBe(false);
    expect(body.count).toBe(0);
    expect(body.interventions).toEqual([]);
  });

  it("무료 티어에서는 게이트를 타지 않는다 (license_required 가 아니다)", async () => {
    vi.stubEnv("COMMERCIAL_TIER_ENABLED", "");
    vi.stubEnv("NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED", "");
    vi.stubEnv("API_STUB_MODE", "false");
    vi.resetModules();
    const { GET } = await import("@/app/api/layers/gta-interventions/route");
    const res = await GET(new Request("http://localhost/api/layers/gta-interventions"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { reason?: string };
    expect(body.reason).not.toBe("license_required");
  });
});
