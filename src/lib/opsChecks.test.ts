import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isOpsDiagnosticsAuthorized,
  readOpsChecks,
  readOpsD1SchemaCheck,
  readOpsLicensingFlags,
  readOpsSecretFlags,
  readOpsSecurityFlags,
} from "@/lib/opsChecks";

/**
 * 운영 자가진단 — «무엇이 설정돼 있고 무엇이 비었는가»를 불리언으로만 돌려준다.
 * 시크릿 값·길이·해시는 어떤 경우에도 결과에 남지 않는다.
 */
const SECRET_VALUES = {
  INGEST_CRON_SECRET: "ingest-secret-value-9f8e7d6c5b4a",
  CASE_EDITOR_SECRET: "case-editor-secret-value-1a2b3c4d",
  GFW_API_TOKEN: "gfw-token-value-xyz123",
  SAM_GOV_API_KEY: "sam-gov-key-value-abc987",
  GTA_API_KEY: "gta-key-value-qwe456",
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("readOpsSecretFlags", () => {
  it("설정되면 true, 비어 있으면 false — 값은 돌려주지 않는다", () => {
    expect(readOpsSecretFlags(SECRET_VALUES)).toEqual({
      ingestCronConfigured: true,
      caseEditorConfigured: true,
      gfwTokenConfigured: true,
      samGovKeyConfigured: true,
    });
    expect(readOpsSecretFlags({ INGEST_CRON_SECRET: "   ", GFW_API_TOKEN: "" })).toEqual({
      ingestCronConfigured: false,
      caseEditorConfigured: false,
      gfwTokenConfigured: false,
      samGovKeyConfigured: false,
    });
  });

  it("결과 JSON 어디에도 시크릿 값이 들어가지 않는다", async () => {
    const result = await readOpsChecks({
      env: SECRET_VALUES,
      tier: "free",
      botGuardOff: false,
      probeNavalPositionOverrides: async () => true,
      nowMs: Date.parse("2026-12-25T00:00:00Z"),
    });
    const serialized = JSON.stringify(result);
    for (const value of Object.values(SECRET_VALUES)) {
      expect(serialized).not.toContain(value);
    }
    expect(result.secrets).toEqual({
      ingestCronConfigured: true,
      caseEditorConfigured: true,
      gfwTokenConfigured: true,
      samGovKeyConfigured: true,
    });
  });
});

describe("readOpsLicensingFlags", () => {
  it("무료 티어 · GFW 토큰 있음 → gfwActive true, GTA 키 있음 → gtaActive true", () => {
    expect(readOpsLicensingFlags(SECRET_VALUES, "free")).toEqual({
      commercialTierEnabled: false,
      gfwActive: true,
      gtaActive: true,
    });
  });

  it("유료 티어에서는 GFW·GTA 모두 license_required 로 막히므로 gfwActive·gtaActive false", () => {
    expect(readOpsLicensingFlags(SECRET_VALUES, "paid")).toEqual({
      commercialTierEnabled: true,
      gfwActive: false,
      gtaActive: false,
    });
  });

  it("유료 티어라도 GTA_COMMERCIAL_LICENSE_OK=true 면 gtaActive true (상업 허가 스위치)", () => {
    expect(readOpsLicensingFlags({ ...SECRET_VALUES, GTA_COMMERCIAL_LICENSE_OK: "true" }, "paid")).toEqual({
      commercialTierEnabled: true,
      gfwActive: false,
      gtaActive: true,
    });
    // 허가 스위치가 "false"·"1" 등이면 허가 아님
    expect(readOpsLicensingFlags({ ...SECRET_VALUES, GTA_COMMERCIAL_LICENSE_OK: "1" }, "paid").gtaActive).toBe(false);
  });

  it("토큰·키가 없으면 각 원천은 비활성", () => {
    expect(readOpsLicensingFlags({}, "free")).toEqual({
      commercialTierEnabled: false,
      gfwActive: false,
      gtaActive: false,
    });
  });
});

describe("readOpsSecurityFlags", () => {
  it("BOT_GUARD=off 면 disabled, 아니면 enabled", () => {
    expect(readOpsSecurityFlags({ botGuardOff: true })).toEqual({ botGuardMode: "disabled" });
    expect(readOpsSecurityFlags({ botGuardOff: false })).toEqual({ botGuardMode: "enabled" });
  });

  it("기본은 실제 환경변수 BOT_GUARD 를 읽는다 — 값이 없으면 enabled", () => {
    vi.stubEnv("BOT_GUARD", "");
    expect(readOpsSecurityFlags()).toEqual({ botGuardMode: "enabled" });
    vi.stubEnv("BOT_GUARD", "off");
    expect(readOpsSecurityFlags()).toEqual({ botGuardMode: "disabled" });
  });
});

describe("readOpsD1SchemaCheck", () => {
  it("표가 있으면 true, 없으면 false — 둘 다 error 는 null", async () => {
    await expect(readOpsD1SchemaCheck({ probe: async () => true })).resolves.toEqual({
      navalPositionOverridesTable: true,
      error: null,
    });
    await expect(readOpsD1SchemaCheck({ probe: async () => false })).resolves.toEqual({
      navalPositionOverridesTable: false,
      error: null,
    });
  });

  it("D1 미연결은 unavailable, 그 밖의 쿼리 실패는 query_failed — 던지지 않는다", async () => {
    const unavailable = Object.assign(new Error("no d1"), { code: "D1_UNAVAILABLE" });
    await expect(readOpsD1SchemaCheck({ probe: async () => Promise.reject(unavailable) })).resolves.toEqual({
      navalPositionOverridesTable: null,
      error: "unavailable",
    });
    await expect(
      readOpsD1SchemaCheck({ probe: async () => Promise.reject(new Error("no such table")) }),
    ).resolves.toEqual({
      navalPositionOverridesTable: null,
      error: "query_failed",
    });
  });

  it("제한 시간을 넘기면 timeout — 「없음」으로 채우지 않는다", async () => {
    const never = () => new Promise<boolean>(() => {});
    await expect(readOpsD1SchemaCheck({ probe: never, timeoutMs: 10 })).resolves.toEqual({
      navalPositionOverridesTable: null,
      error: "timeout",
    });
  });
});

describe("isOpsDiagnosticsAuthorized", () => {
  function req(auth?: string): Request {
    return new Request("https://www.crosscheckglobe.com/api/pipeline-health?ops=1", {
      headers: auth ? { authorization: auth } : {},
    });
  }

  it("INGEST_CRON_SECRET 또는 CASE_EDITOR_SECRET Bearer 와 일치할 때만 통과", () => {
    const env = { INGEST_CRON_SECRET: "ingest", CASE_EDITOR_SECRET: "editor" };
    expect(isOpsDiagnosticsAuthorized(req("Bearer ingest"), env)).toBe(true);
    expect(isOpsDiagnosticsAuthorized(req("Bearer editor"), env)).toBe(true);
  });

  it("틀린 토큰·토큰 없음·시크릿 미설정은 거부한다 (fail-closed)", () => {
    const env = { INGEST_CRON_SECRET: "ingest", CASE_EDITOR_SECRET: "editor" };
    expect(isOpsDiagnosticsAuthorized(req("Bearer nope"), env)).toBe(false);
    expect(isOpsDiagnosticsAuthorized(req(), env)).toBe(false);
    expect(isOpsDiagnosticsAuthorized(req("Bearer ingest"), {})).toBe(false);
    expect(isOpsDiagnosticsAuthorized(req("Bearer   "), env)).toBe(false);
  });
});
