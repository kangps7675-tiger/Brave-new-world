/**
 * Open Waters AIS (https://openwaters.io/ais/) — aisstream.io 를 대신하는 AIS 원천.
 *
 * 왜 WebSocket 이 아니라 스냅숏인가:
 * Open Waters 는 구독(그리고 /v1/vessels bbox) 총면적에 상한이 있다(익명 100, 개인 토큰 400,
 * Region 2,500, World 무제한 제곱도). 이 앱은 10분마다 D1 스냅숏을 갈아 끼우는 구조라서,
 * 12초짜리 라이브 스트림 창을 수십 번 여는 것보다 bbox 한 번에 "지금 그 해역에 있는 배"를
 * 받는 편이 같은 면적 예산으로 훨씬 많은 배를 담는다. 게다가 REST 응답에는 이름·선종·IMO·
 * 목적지·흘수까지 실려 있어 정적 메시지를 따로 기다릴 필요가 없다.
 *
 * 라이브 스트림이 필요해지면 wss://ais.openwaters.io/v0/stream 이 aisstream 과 같은 와이어
 * 포맷이다(토큰 필수, APIKey 칸). 다만 Cloudflare Worker 의 WebSocket 은 User-Agent 를 지정할 수
 * 없어서 /v1/stream 은 2027년부터 거부된다. /v0/stream 은 그 검사에서 빠져 있다.
 *
 * 이용 조건(가격·면적·라이선스)은 docs/ais-openwaters.md 참고.
 */

import type { AisVesselRow, IngestEnv } from "./env";
import { recordStaticIdentity } from "./vesselIdentity";
import { classifyCategory, rowFromParts } from "./aisRows";
import {
  AIS_AREAS,
  packAreaBatches,
  selectAreaBatchesForRun,
  type AisAreaBatch,
} from "./aisAreas";

const DEFAULT_BASE_URL = "https://ais.openwaters.io";
/** 익명 한도(제곱도) — 토큰이 없을 때 */
export const ANONYMOUS_AREA_DEG2 = 100;
/** 개인 토큰 한도(제곱도) — 무료, 비상업용 */
export const PERSONAL_AREA_DEG2 = 400;
/** 10분 크론 기준 — 배치 회전 slot 을 이 간격으로 옮긴다 */
const ROTATION_INTERVAL_MS = 10 * 60 * 1000;
const DEFAULT_MAX_AGE = "30m";
const DEFAULT_REQUESTS_PER_RUN = 8;
const DEFAULT_USER_AGENT_CONTACT = "https://github.com/kangps7675-tiger/Brave-new-world";
/** 재배포가 명시적으로 금지된 원천(AISHub). 2027-01-01 부터 위치·원문 전달 금지 조항이 적용된다. */
export const DEFAULT_EXCLUDED_SOURCES = ["aishub"];

export type OpenWatersConfig = {
  baseUrl: string;
  /** Open Waters 토큰. 없으면 익명(100 제곱도, 주소당 분 20회) */
  token: string | null;
  /** 한 요청(구독)이 담을 수 있는 총면적. Infinity 면 상한 없음(World) */
  areaCapDeg2: number;
  /** 마지막 보고가 이보다 오래된 배는 뺀다 */
  maxAge: string;
  /** 한 회차에 부를 bbox 요청 수 */
  requestsPerRun: number;
  /** 이 원천을 빼고 받는다 */
  excludeSources: string[];
  /** User-Agent 에 넣는 연락처(URL 또는 메일) */
  contact: string;
};

function readPositiveNumber(raw: string | undefined): number | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(unlimited|inf|infinity|none)$/i.test(trimmed)) return Number.POSITIVE_INFINITY;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function getOpenWatersToken(env: IngestEnv): string | null {
  const token = (env.OPENWATERS_AIS_API_KEY || env.OPENWATERS_AIS_TOKEN || "").trim();
  return token || null;
}

export function resolveOpenWatersConfig(env: IngestEnv): OpenWatersConfig {
  const token = getOpenWatersToken(env);
  const baseUrl = (env.OPENWATERS_AIS_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  const capOverride = readPositiveNumber(env.OPENWATERS_AIS_AREA_DEG2);
  const areaCapDeg2 = capOverride ?? (token ? PERSONAL_AREA_DEG2 : ANONYMOUS_AREA_DEG2);
  const requestsPerRun =
    readPositiveNumber(env.OPENWATERS_AIS_REQUESTS_PER_RUN) ?? DEFAULT_REQUESTS_PER_RUN;
  const excludeRaw = env.OPENWATERS_AIS_EXCLUDE_SOURCES;
  const excludeSources =
    excludeRaw === undefined
      ? [...DEFAULT_EXCLUDED_SOURCES]
      : excludeRaw
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
  return {
    baseUrl,
    token,
    areaCapDeg2,
    maxAge: (env.OPENWATERS_AIS_MAX_AGE || DEFAULT_MAX_AGE).trim(),
    requestsPerRun: Math.max(1, Math.min(60, Math.floor(requestsPerRun))),
    excludeSources,
    contact: (env.OPENWATERS_AIS_CONTACT || DEFAULT_USER_AGENT_CONTACT).trim(),
  };
}

/** Open Waters 는 앱 이름·버전·연락처가 든 User-Agent 를 요구한다(없으면 403). */
export function openWatersUserAgent(config: OpenWatersConfig): string {
  return `conflict-view-ais/1.0 (${config.contact})`;
}

type OpenWatersFeature = {
  id?: number | string;
  geometry?: { coordinates?: unknown };
  properties?: Record<string, unknown>;
};

type OpenWatersSnapshot = {
  features?: OpenWatersFeature[];
  attribution?: Record<string, string>;
  truncated?: boolean;
};

function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function bboxQueryValue(boxes: AisAreaBatch["boxes"]): string[] {
  return boxes.map((box) => `${box[0][0]},${box[0][1]},${box[1][0]},${box[1][1]}`);
}

export function openWatersRequestUrl(
  config: OpenWatersConfig,
  batch: AisAreaBatch,
): string {
  const url = new URL(`${config.baseUrl}/v1/vessels`);
  for (const bbox of bboxQueryValue(batch.boxes)) url.searchParams.append("bbox", bbox);
  url.searchParams.set("kind", "vessel");
  url.searchParams.set("max_age", config.maxAge);
  return url.toString();
}

/** 응답 feature 하나 → ais_vessels 행. 위치가 없거나 MMSI 가 없으면 null. */
export function vesselFromFeature(
  feature: OpenWatersFeature,
  options: { excludeSources?: string[] } = {},
): AisVesselRow | null {
  const props = feature.properties ?? {};
  const source = stringOrNull(props.source)?.toLowerCase() ?? null;
  const excluded = (options.excludeSources ?? []).map((s) => s.toLowerCase());
  if (source && excluded.includes(source)) return null;

  const coords = feature.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const lng = numOrNull(coords[0]);
  const lat = numOrNull(coords[1]);
  if (lat === null || lng === null) return null;

  const mmsiRaw = props.mmsi ?? feature.id;
  if (mmsiRaw === null || mmsiRaw === undefined) return null;
  const mmsi = String(mmsiRaw).trim();
  if (!mmsi) return null;

  const shipType = numOrNull(props.type);
  const shipName = stringOrNull(props.name);
  const row = rowFromParts(
    mmsi,
    lat,
    lng,
    shipName,
    shipType,
    numOrNull(props.sog),
    numOrNull(props.cog),
    numOrNull(props.heading),
    stringOrNull(props.seen),
    "openwaters",
    numOrNull(props.draught),
    stringOrNull(props.destination),
    numOrNull(props.length),
    numOrNull(props.beam),
  );
  // 응답의 type 이 비어 있으면 이름 휴리스틱만 남는다 — 분류를 그 값으로 다시 맞춘다.
  if (shipType === null) row.category = classifyCategory(null, shipName);

  // IMO·호출부호는 피격 확인(vessel_identity)에 쓰인다. 정적 메시지를 따로 받지 않아도 여기서 모인다.
  const imo = numOrNull(props.imo);
  const callsign = stringOrNull(props.callsign);
  if (imo !== null || callsign) {
    recordStaticIdentity(mmsi, {
      ImoNumber: imo ?? undefined,
      CallSign: callsign ?? undefined,
      Name: shipName ?? undefined,
      Type: shipType ?? undefined,
    });
  }
  return row;
}

export type OpenWatersResult = {
  vessels: AisVesselRow[];
  errors: string[];
  /** 이번 회차에 실제로 부른 요청 수 */
  requests: number;
  /** 응답이 준 원천 이름(attribution 키) */
  sources: string[];
  /** 면적 상한 때문에 이번 회차에 못 돈 배치 수 */
  deferredBatches: number;
};

async function fetchOpenWatersBatch(
  config: OpenWatersConfig,
  batch: AisAreaBatch,
): Promise<{ vessels: AisVesselRow[]; sources: string[]; error: string | null; fatal: boolean }> {
  const url = openWatersRequestUrl(config, batch);
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": openWatersUserAgent(config),
  };
  if (config.token) headers.Authorization = `Bearer ${config.token}`;

  try {
    const res = await fetch(url, { headers });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const detail = body.slice(0, 160).replace(/\s+/g, " ").trim();
      const retryAfter = res.headers.get("Retry-After");
      const suffix = retryAfter ? ` (Retry-After ${retryAfter})` : "";
      // 401/403 은 토큰·UA 문제라 다음 배치도 같은 결과다 — 회차를 접는다.
      const fatal = res.status === 401 || res.status === 403;
      return {
        vessels: [],
        sources: [],
        error: `openwaters: HTTP ${res.status}${suffix}${detail ? ` — ${detail}` : ""}`,
        fatal: fatal || res.status === 429,
      };
    }
    const data = (await res.json()) as OpenWatersSnapshot;
    const vessels: AisVesselRow[] = [];
    const usedSources = new Set<string>();
    for (const feature of data.features ?? []) {
      const row = vesselFromFeature(feature, { excludeSources: config.excludeSources });
      if (!row) continue;
      vessels.push(row);
      const source = stringOrNull(feature.properties?.source);
      if (source) usedSources.add(source.toLowerCase());
    }
    return {
      vessels,
      sources: [...usedSources],
      error: data.truncated
        ? "openwaters: 응답이 잘렸다(30분 넘은 정박 선박 500척 상한) — max_age 를 줄이면 사라진다"
        : null,
      fatal: false,
    };
  } catch (error) {
    return {
      vessels: [],
      sources: [],
      error: `openwaters: ${error instanceof Error ? error.message : "요청 실패"}`,
      fatal: false,
    };
  }
}

/** 이번 회차에 부를 배치. slot 은 10분 단위 시각에서 만든다. */
export function selectOpenWatersBatches(
  config: OpenWatersConfig,
  nowMs: number,
): { selected: AisAreaBatch[]; deferred: number; runsPerSweep: number; fullSweep: boolean } {
  const batches = packAreaBatches(AIS_AREAS, config.areaCapDeg2);
  const slot = Math.floor(nowMs / ROTATION_INTERVAL_MS);
  const selection = selectAreaBatchesForRun(batches, {
    perRun: config.requestsPerRun,
    slot,
  });
  return {
    selected: selection.selected,
    deferred: selection.totalBatches - selection.selected.length,
    runsPerSweep: selection.runsPerSweep,
    fullSweep: selection.fullSweep,
  };
}

export async function fetchOpenWatersVessels(
  env: IngestEnv,
  max = 3000,
  options: { nowMs?: number } = {},
): Promise<OpenWatersResult> {
  const config = resolveOpenWatersConfig(env);
  const nowMs = options.nowMs ?? Date.now();
  const plan = selectOpenWatersBatches(config, nowMs);
  const errors: string[] = [];
  const vessels: AisVesselRow[] = [];
  const sources = new Set<string>();
  let requests = 0;

  const commercialTier = (env.COMMERCIAL_TIER_ENABLED ?? "").trim().toLowerCase() === "true";
  if (!config.token && commercialTier) {
    // 무료 등급(익명)은 비상업 전용이다. 상업 등급 빌드에서는 토큰(=유료·기여자 등급)이 있어야 부른다.
    return {
      vessels: [],
      errors: [
        "openwaters: 상업 등급(COMMERCIAL_TIER_ENABLED=true)인데 OPENWATERS_AIS_API_KEY 가 없다 — 무료 익명 등급은 비상업 전용이라 부르지 않는다(docs/ais-openwaters.md)",
      ],
      requests: 0,
      sources: [],
      deferredBatches: plan.deferred,
    };
  }
  if (!config.token) {
    errors.push(
      "OPENWATERS_AIS_API_KEY 없음 — 익명 Open Waters(100 제곱도, 주소당 분 20회). Worker 는 여러 고객과 IP 를 공유하니 토큰을 넣어야 안정적이다",
    );
  }
  if (!Number.isFinite(config.areaCapDeg2)) {
    errors.push("openwaters: 면적 상한 없음(World 플랜) — 배치 하나로 전 세계를 받는다");
  }

  for (const batch of plan.selected) {
    if (vessels.length >= max * 2) break;
    const part = await fetchOpenWatersBatch(config, batch);
    requests += 1;
    if (part.error) errors.push(part.error);
    for (const source of part.sources) sources.add(source);
    for (const vessel of part.vessels) vessels.push(vessel);
    if (part.fatal) break;
  }

  if (plan.deferred > 0) {
    errors.push(
      `openwaters: 면적 상한 ${Number.isFinite(config.areaCapDeg2) ? `${config.areaCapDeg2} 제곱도` : "없음"} — 이번 회차 ${plan.selected.length}개 배치, 남은 ${plan.deferred}개는 다음 회차(전체 ${plan.runsPerSweep}회에 한 바퀴)`,
    );
  }

  return {
    vessels,
    errors,
    requests,
    sources: [...sources],
    deferredBatches: plan.deferred,
  };
}
