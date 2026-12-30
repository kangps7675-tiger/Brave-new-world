/**
 * 운영 자가진단 — 「무엇이 설정돼 있고 무엇이 비었는가」를 **불리언으로만** 확인하는 계기판.
 *
 * ── 지키는 선 ───────────────────────────────────────────────────────
 *  - 시크릿은 있다/없다만 돌려준다. 값·길이·해시는 응답 어디에도 싣지 않는다.
 *  - 이 묶음은 인증된 호출(`?ops=1` + `Authorization: Bearer <INGEST_CRON_SECRET | CASE_EDITOR_SECRET>`)에만
 *    붙는다. 공개 호출(`/api/pipeline-health`)에는 붙지 않는다 — 공개 저장소·공개 앱에서
 *    설정 유무만으로 내부 배선을 읽지 못하게 한다.
 *  - D1 표 확인은 실패해도 던지지 않는다. 모르면 `null` + `error` 로 남긴다 — 「정상」으로 채우지 않는다.
 *
 * 환경변수 이름은 저장소에서 실제로 쓰는 것만 읽는다.
 *  - INGEST_CRON_SECRET · CASE_EDITOR_SECRET (src/lib/auth/cronAuth.ts, apiAccessGuard.ts)
 *  - GFW_API_TOKEN (src/lib/globalFishingWatch.ts, src/app/api/dark-fleet/route.ts)
 *  - SAM_GOV_API_KEY (src/lib/dodContracts.ts)
 *  - BOT_GUARD (src/lib/botBlockGuard.ts — `off` 일 때만 차단이 풀린다)
 *  - GTA_API_KEY (scripts/fetch-gta-interventions.js)
 *  - COMMERCIAL_TIER_ENABLED · NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED (src/lib/licensing/layerPrefGate.ts)
 */

import { isBotGuardOff } from "@/lib/botBlockGuard";
import { currentProductTier } from "@/lib/licensing/layerPrefGate";
import { isGtaCommercialLicenseOk } from "@/lib/commercial/gtaGate";
import { bearerToken, safeEqual } from "@/lib/auth/cronAuth";

/** 운영 진단을 열어 주는 서버 시크릿 — Authorization: Bearer 헤더만 받는다 */
export const OPS_DIAGNOSTIC_SECRET_KEYS = ["INGEST_CRON_SECRET", "CASE_EDITOR_SECRET"] as const;

/** D1 표 확인 제한 시간 — 상태 응답이 이 안에서 끝난다 */
export const OPS_D1_PROBE_TIMEOUT_MS = 3_000;

/** drizzle/0069_naval_position_overrides.sql 이 만드는 표 이름 */
export const OPS_D1_NAVAL_TABLE = "naval_position_overrides";

export type OpsD1SchemaCheck = {
  /** 표가 있는가. 확인하지 못했으면 null (「없음」과 「모름」을 가른다) */
  navalPositionOverridesTable: boolean | null;
  /** 확인하지 못한 까닭. 확인했으면 null */
  error: "unavailable" | "timeout" | "query_failed" | null;
};

export type OpsChecks = {
  checkedAt: string;
  secrets: {
    ingestCronConfigured: boolean;
    caseEditorConfigured: boolean;
    gfwTokenConfigured: boolean;
    samGovKeyConfigured: boolean;
  };
  d1Schema: OpsD1SchemaCheck;
  security: {
    /** enabled = AI 크롤러·스크래퍼 차단 켜짐, disabled = BOT_GUARD=off 로 잠시 풀림 */
    botGuardMode: "enabled" | "disabled";
  };
  licensing: {
    commercialTierEnabled: boolean;
    /** GFW 다크 선단 피드가 지금 티어에서 실제로 응답 가능한가 (토큰 있음 + 무료 티어; 유료는 license_required 로 막힘) */
    gfwActive: boolean;
    /** GTA 무역조치가 지금 티어에서 실제로 응답 가능한가 (키 있음 + 무료 티어 또는 GTA_COMMERCIAL_LICENSE_OK) */
    gtaActive: boolean;
  };
};

type Env = Record<string, string | undefined>;

function hasEnv(env: Env, key: string): boolean {
  return Boolean(env[key]?.trim());
}

/** 시크릿 유무만 — 값은 절대 돌려주지 않는다 */
export function readOpsSecretFlags(env: Env = process.env): OpsChecks["secrets"] {
  return {
    ingestCronConfigured: hasEnv(env, "INGEST_CRON_SECRET"),
    caseEditorConfigured: hasEnv(env, "CASE_EDITOR_SECRET"),
    gfwTokenConfigured: hasEnv(env, "GFW_API_TOKEN"),
    samGovKeyConfigured: hasEnv(env, "SAM_GOV_API_KEY"),
  };
}

/**
 * 라이선스 플래그 — 상업 이용이 막힌 원천이 지금 무엇으로 살아 있는가.
 * 유료 티어를 켜면 GFW 는 /api/dark-fleet 이, GTA 는 /api/layers/gta-interventions 가
 * license_required 로 막으므로 gfwActive·gtaActive 가 false 가 된다.
 * GTA 는 상업 라이선스 허가 스위치(GTA_COMMERCIAL_LICENSE_OK=true)가 있을 때만 유료 티어에서도 true.
 * (docs/commercial-licensing.md · src/lib/commercial/gtaGate.ts)
 */
export function readOpsLicensingFlags(
  env: Env = process.env,
  tier: "free" | "paid" = currentProductTier(),
): OpsChecks["licensing"] {
  const commercialTierEnabled = tier === "paid";
  return {
    commercialTierEnabled,
    gfwActive: hasEnv(env, "GFW_API_TOKEN") && !commercialTierEnabled,
    gtaActive: hasEnv(env, "GTA_API_KEY") && (!commercialTierEnabled || isGtaCommercialLicenseOk(env)),
  };
}

/** 봇 가드 상태 — 실제 스위치(`isBotGuardOff`)를 그대로 읽는다 */
export function readOpsSecurityFlags(
  options: { botGuardOff?: boolean } = {},
): OpsChecks["security"] {
  const off = options.botGuardOff ?? isBotGuardOff();
  return { botGuardMode: off ? "disabled" : "enabled" };
}

/**
 * `?ops=1` 요청이 진짜 서버 시크릿을 갖고 있는가.
 * fail-closed — 시크릿이 설정돼 있지 않으면 누구도 통과하지 못한다.
 */
export function isOpsDiagnosticsAuthorized(request: Request, env: Env = process.env): boolean {
  const supplied = bearerToken(request);
  if (!supplied) return false;
  for (const key of OPS_DIAGNOSTIC_SECRET_KEYS) {
    const expected = env[key]?.trim();
    if (expected && safeEqual(supplied, expected)) return true;
  }
  return false;
}

export type OpsD1Probe = () => Promise<boolean>;

async function defaultProbeNavalPositionOverrides(): Promise<boolean> {
  const [{ getDb }, { sql }] = await Promise.all([import("@/db"), import("drizzle-orm")]);
  const db = await getDb();
  const rows = await db.all<{ name: string }>(
    sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ${OPS_D1_NAVAL_TABLE} LIMIT 1`,
  );
  return rows.length > 0;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * D1 표 확인 — 실패해도 던지지 않는다.
 *  - 없는 표(false)와 확인하지 못함(null)을 가른다.
 *  - D1 미연결은 `unavailable`, 제한 시간 초과는 `timeout`, 그 밖의 쿼리 실패는 `query_failed`.
 */
export async function readOpsD1SchemaCheck(
  deps: { probe?: OpsD1Probe; timeoutMs?: number } = {},
): Promise<OpsD1SchemaCheck> {
  const probe = deps.probe ?? defaultProbeNavalPositionOverrides;
  try {
    const exists = await withTimeout(probe(), deps.timeoutMs ?? OPS_D1_PROBE_TIMEOUT_MS);
    return { navalPositionOverridesTable: Boolean(exists), error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const code = (error as { code?: unknown } | null)?.code;
    if (message === "timeout") return { navalPositionOverridesTable: null, error: "timeout" };
    if (code === "D1_UNAVAILABLE") return { navalPositionOverridesTable: null, error: "unavailable" };
    return { navalPositionOverridesTable: null, error: "query_failed" };
  }
}

export async function readOpsChecks(
  deps: {
    env?: Env;
    tier?: "free" | "paid";
    botGuardOff?: boolean;
    probeNavalPositionOverrides?: OpsD1Probe;
    d1TimeoutMs?: number;
    nowMs?: number;
  } = {},
): Promise<OpsChecks> {
  const env = deps.env ?? process.env;
  const tier = deps.tier ?? currentProductTier();
  const d1Schema = await readOpsD1SchemaCheck({
    probe: deps.probeNavalPositionOverrides,
    timeoutMs: deps.d1TimeoutMs,
  });
  return {
    checkedAt: new Date(deps.nowMs ?? Date.now()).toISOString(),
    secrets: readOpsSecretFlags(env),
    d1Schema,
    security: readOpsSecurityFlags({ botGuardOff: deps.botGuardOff }),
    licensing: readOpsLicensingFlags(env, tier),
  };
}
