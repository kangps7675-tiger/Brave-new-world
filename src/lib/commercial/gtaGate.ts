/**
 * Global Trade Alert (GTA) — 상업 티어 런타임 게이트.
 *
 * GTA 데이터는 CC BY 4.0 이지만 **서비스 약관이 비상업 무료 이용만 허락**한다
 * (`src/data/sourceCatalog.ts` 의 `gta-interventions` = `license-required`).
 * 요금제를 붙이는 순간 유료 화면에 남는 GTA 레이어는 약관 위반이 된다.
 *
 * ── 두 겹으로 막는다 ────────────────────────────────────────────────
 *  1) 수집(적재): `scripts/fetch-gta-interventions.js` — 상업 티어에서 허가 스위치가 없으면
 *     GTA API 를 부르지 않고 바로 건너뛴다(기존 정적 JSON 도 덮어쓰지 않는다).
 *  2) 서빙: `src/app/api/layers/gta-interventions/route.ts` — 상업 티어에서 허가 스위치가
 *     없으면 정적 파일을 읽지 않고 빈 응답(`reason: "license_required"`)으로 막는다.
 *  3) 화면: `layerPrefGate.PREF_TO_LAYER_ID` 의 `showGtaInterventions → gta-interventions`
 *     매핑이 유료 티어에서 토글을 강제로 끈다.
 *  4) 계기판: `opsChecks.readOpsLicensingFlags().gtaActive` 도 같은 조건을 본다.
 *
 * ── 허가 스위치 ─────────────────────────────────────────────────────
 *  상업 이용 조건을 서면으로 확인(globaltradealert.org · data@globaltradealert.org)한 뒤에만
 *  `GTA_COMMERCIAL_LICENSE_OK=true` 를 환경변수로 둔다. 기본은 꺼짐(허가 없음)이다.
 *
 * @see docs/commercial-licensing.md — "비상업 소스 3종" · "노란불 4종"
 * @see scripts/check-ops-guards.mjs — 이 가드가 사라지면 CI 가 잡는다
 */

export type GtaGateEnv = Record<string, string | undefined>;

/** 상업 이용 허가 스위치 이름 — 서면 허가 전에는 설정하지 않는다 */
export const GTA_COMMERCIAL_LICENSE_ENV = "GTA_COMMERCIAL_LICENSE_OK" as const;

/** 유료(상업) 티어인가. 서버 env 와 빌드에 박히는 NEXT_PUBLIC_ 쌍을 함께 본다 */
export function isCommercialTierEnv(env: GtaGateEnv = process.env): boolean {
  const server = env.COMMERCIAL_TIER_ENABLED === "true";
  const client = env.NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED === "true";
  return server || client;
}

/** GTA 상업 라이선스 허가 스위치가 켜져 있는가 */
export function isGtaCommercialLicenseOk(env: GtaGateEnv = process.env): boolean {
  return env[GTA_COMMERCIAL_LICENSE_ENV] === "true";
}

/**
 * 지금 GTA 를 부르고 보여 줘도 되는가.
 * 무료 티어는 항상 허용. 상업 티어는 허가 스위치(`GTA_COMMERCIAL_LICENSE_OK=true`)가 있어야만 허용.
 */
export function isGtaCommercialPermitted(env: GtaGateEnv = process.env): boolean {
  if (!isCommercialTierEnv(env)) return true;
  return isGtaCommercialLicenseOk(env);
}

/** GTA 가 상업 티어 게이트로 막혔을 때 응답에 쓰는 사유 코드 */
export const GTA_LICENSE_REQUIRED_REASON = "license_required" as const;

/** 상업 티어에서 막혔을 때 화면·로그에 남기는 문구 */
export const GTA_COMMERCIAL_BLOCKED_NOTICE_KO =
  "Global Trade Alert 데이터는 제공처 약관상 비상업 이용만 허용되어 유료 플랜에서는 상업 라이선스 허가 전까지 제공하지 않습니다.";
