import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkCommercialGuards,
  checkOpsGuards,
  scanBotGuardConfig,
  scanBotGuardSource,
} from "../../scripts/check-ops-guards.mjs";

/**
 * 운영 가드 검사기(scripts/check-ops-guards.mjs) 자체 검증.
 *  - BOT_GUARD 를 기본 꺼짐으로 커밋하는 회귀를 잡는가
 *  - GFW·GTA 비상업 표시와 유료 티어 차단이 사라지는 회귀를 잡는가
 *  - 지금 저장소(main)에서는 통과하는가
 */
function greenSources() {
  return {
    catalog: [
      "export const CATALOG = [",
      "  {",
      '    layerId: "gfw-dark-fleet",',
      '    commercialUse: "license-required",',
      '    commercialNote: "CC BY-NC 4.0 비상업 전용",',
      "  },",
      "  {",
      '    layerId: "gta-interventions",',
      '    commercialUse: "license-required",',
      '    commercialNote: "CC BY 4.0 · 비상업 무료, 상업 허가 대기",',
      "  },",
      "];",
    ].join("\n"),
    gfwLib: [
      'export const GFW_LICENSE = "CC BY-NC 4.0 (비상업 전용)";',
      "export const GFW_LICENSE_NOTE = \u201c비상업 이용만 허용. 상업 이용은 별도 계약.\u201d;",
      'export const GFW_COMMERCIAL_USE = "license-required" as const;',
    ].join("\n"),
    darkFleetRoute: [
      "export async function GET() {",
      '  if (currentProductTier() === "paid") {',
      '    return { available: false, reason: "license_required" };',
      "  }",
      "}",
    ].join("\n"),
    gtaLib: 'export const GTA_ATTRIBUTION = "Global Trade Alert (globaltradealert.org) · CC BY 4.0";',
    gtaGate: [
      'export const GTA_COMMERCIAL_LICENSE_ENV = "GTA_COMMERCIAL_LICENSE_OK" as const;',
      "export function isGtaCommercialPermitted(env = process.env) {",
      "  return true;",
      "}",
    ].join("\n"),
    gtaRoute: [
      "export async function GET() {",
      "  if (!isGtaCommercialPermitted()) {",
      '    return { available: false, reason: "license_required" };',
      "  }",
      "}",
    ].join("\n"),
    gtaFetch: [
      "const COMMERCIAL_TIER_ON = process.env.COMMERCIAL_TIER_ENABLED === 'true';",
      "const GTA_COMMERCIAL_LICENSE_OK = process.env.GTA_COMMERCIAL_LICENSE_OK === 'true';",
      "if (COMMERCIAL_TIER_ON && !GTA_COMMERCIAL_LICENSE_OK) return;",
    ].join("\n"),
  };
}

describe("BOT_GUARD 하드코딩 검사", () => {
  it("환경변수 기본값을 off 로 두는 코드를 잡는다", () => {
    const hits = scanBotGuardSource("src/lib/example.ts", 'const off = (process.env.BOT_GUARD ?? "off") === "off";');
    expect(hits.map((h: { rule: string }) => h.rule)).toContain("bot-guard-default-off");
    expect(scanBotGuardSource("src/lib/example.ts", "const off = process.env.BOT_GUARD || 'off';")).toHaveLength(1);
    expect(scanBotGuardSource("src/lib/example.ts", 'const off = process.env["BOT_GUARD"] ?? "off";')).toHaveLength(1);
  });

  it("소스에 BOT_GUARD 를 off 로 박아 두면 잡는다", () => {
    const hits = scanBotGuardSource("src/lib/config.ts", 'export const guard = { BOT_GUARD: "off" };');
    expect(hits.map((h: { rule: string }) => h.rule)).toContain("bot-guard-literal-off");
  });

  it("정상 코드(값이 없으면 켜짐)·주석·테스트 파일은 통과한다", () => {
    const normal = 'return (process.env.BOT_GUARD ?? "").trim().toLowerCase() === "off";';
    expect(scanBotGuardSource("src/lib/botBlockGuard.ts", normal)).toEqual([]);
    expect(scanBotGuardSource("src/lib/botBlockGuard.ts", "// BOT_GUARD = 'off' 로 두면 안 됨")).toEqual([]);
    expect(scanBotGuardSource("src/lib/botBlockGuard.test.ts", 'process.env.BOT_GUARD = "off";')).toEqual([]);
    expect(scanBotGuardSource("e2e/smoke.spec.ts", 'process.env.BOT_GUARD = "off";')).toEqual([]);
  });

  it("커밋된 설정 파일의 BOT_GUARD=off 를 잡는다", () => {
    expect(scanBotGuardConfig(".env.production", "BOT_GUARD=off")).toHaveLength(1);
    expect(scanBotGuardConfig(".env.local", 'export BOT_GUARD="false"')).toHaveLength(1);
    expect(scanBotGuardConfig("vercel.json", '{ "env": { "BOT_GUARD": "off" } }')).toHaveLength(1);
    expect(scanBotGuardConfig(".github/workflows/ci.yml", "env:\n  BOT_GUARD: off")).toHaveLength(1);
    // 켜 둔 값·주석은 통과
    expect(scanBotGuardConfig(".env.example", "BOT_GUARD=on")).toEqual([]);
    expect(scanBotGuardConfig(".env.example", "# BOT_GUARD=off  (점검 중에만)")).toEqual([]);
    expect(scanBotGuardConfig("src/lib/example.ts", "BOT_GUARD=off")).toEqual([]);
  });
});

describe("GFW·GTA 약관 가드 검사", () => {
  it("정상 소스는 통과한다", () => {
    expect(checkCommercialGuards(greenSources())).toEqual([]);
  });

  it("카탈로그 commercialUse 가 allowed 로 내려가면 잡는다", () => {
    const sources = greenSources();
    sources.catalog = sources.catalog.replace('layerId: "gfw-dark-fleet",\n    commercialUse: "license-required"', 'layerId: "gfw-dark-fleet",\n    commercialUse: "allowed"');
    const rules = checkCommercialGuards(sources).map((v: { rule: string }) => v.rule);
    expect(rules).toContain("commercial-use-downgraded");
  });

  it("GTA 항목이 사라지면 잡는다", () => {
    const sources = greenSources();
    sources.catalog = sources.catalog.replace('layerId: "gta-interventions"', 'layerId: "other-layer"');
    const rules = checkCommercialGuards(sources).map((v: { rule: string }) => v.rule);
    expect(rules).toContain("commercial-layer-missing");
  });

  it("GFW 라이선스 표시·상업 마커가 사라지면 잡는다", () => {
    const sources = greenSources();
    sources.gfwLib = sources.gfwLib.replace('"CC BY-NC 4.0 (비상업 전용)"', '"CC BY 4.0"').replace('"license-required"', '"allowed"');
    const rules = checkCommercialGuards(sources).map((v: { rule: string }) => v.rule);
    expect(rules).toContain("gfw-commercial-marker-missing");
    expect(rules).toContain("gfw-license-marker-missing");
  });

  it("다크 선단 라우트의 유료 티어 차단이 사라지면 잡는다", () => {
    const sources = greenSources();
    sources.darkFleetRoute = 'export async function GET() { return { available: true }; }';
    const rules = checkCommercialGuards(sources).map((v: { rule: string }) => v.rule);
    expect(rules).toContain("gfw-paid-tier-gate-missing");
    expect(rules).toContain("gfw-license-required-missing");
  });

  it("GTA 귀속 표시가 사라지면 잡는다", () => {
    const sources = greenSources();
    sources.gtaLib = 'export const GTA_ATTRIBUTION = "Global Trade Alert";';
    const rules = checkCommercialGuards(sources).map((v: { rule: string }) => v.rule);
    expect(rules).toContain("gta-attribution-missing");
  });

  it("GTA 상업 티어 런타임 가드(게이트 · 라우트 · 수집 스크립트)가 사라지면 잡는다", () => {
    const gateGone = greenSources();
    gateGone.gtaGate = "export const GTA_ATTRIBUTION = 1;";
    expect(checkCommercialGuards(gateGone).map((v: { rule: string }) => v.rule)).toContain("gta-gate-broken");

    const routeGone = greenSources();
    routeGone.gtaRoute = "export async function GET() { return { available: true }; }";
    expect(checkCommercialGuards(routeGone).map((v: { rule: string }) => v.rule)).toContain(
      "gta-paid-tier-gate-missing",
    );

    const fetchGone = greenSources();
    fetchGone.gtaFetch = "const API_KEY = process.env.GTA_API_KEY;";
    expect(checkCommercialGuards(fetchGone).map((v: { rule: string }) => v.rule)).toContain(
      "gta-fetch-commercial-gate-missing",
    );
  });
});

describe("현재 저장소(main) 검사", () => {
  it("위반 없이 통과한다", () => {
    const violations = checkOpsGuards(path.resolve(process.cwd()));
    expect(violations).toEqual([]);
  });
});
