/**
 * 사건 앵커(위치·시각)에 물리 센서 근거를 자동으로 붙인다.
 *
 * 편집자가 관측 탭에서 손으로 붙이던 근거(`/api/cases/[id]/evidence`)를 같은 함수로 돌린다.
 * 조회·봉인(serverFreeze), 강도 상한(strengthCaps), 거리·시간 강등(applyEvidenceRelevance)을 그대로 거친다.
 * 사람이 없으니 편집자 기본값보다 좁게 본다.
 *
 * - 위성 열점(FIRMS): 사건 지점 8km, 사건 시각 ±12시간. 신뢰도 낮음(l·low) 열점은 맥락으로만 둔다.
 * - 공습 위협(NEPTUN)·이스라엘 공습경보(Tzeva Adom): 30km, ±2시간. 타격 사건(strike)에만 본다.
 *   Tzeva 경보는 구역 이름이 정확히 맞은 것(evidenceGrade)만 뒷받침으로 센다.
 * - UKMTO 공격 경보: 30km, ±12시간. 해상 사건(maritime)에만 본다.
 *
 * 선박 위치(AIS)·군용기 항적(ADS-B)은 붙이지 않는다. 그 자리에 배나 비행기가 있었다는 것은
 * 사건이 일어났다는 근거가 아니어서, 사람이 보지 않고 뒷받침으로 쓰면 거짓 확인이 된다.
 *
 * 모든 근거는 「사건 발생」 주장에만 붙인다. 근거가 없다는 것은 반박이 아니므로 반박 근거는 만들지 않는다.
 */

import { and, gte, lte } from "drizzle-orm";
import type { AppDb } from "@/db/client";
import { ukmtoIncidents } from "@/db/schema";
import { haversineKm } from "@/lib/conflictEvents/geo";
import {
  applyEvidenceRelevance,
  buildEvidenceRelevance,
  buildProvenEvidenceLink,
  firmsAcqToIso,
  freezeAirRaidEvidence,
  freezeFirmsEvidence,
  resolveAirRaidQueryFromIncident,
  resolveFirmsQueryFromIncident,
  sealServerFrozenPayload,
} from "@/lib/caseFile/serverFreeze";
import type {
  CaseEventType,
  CaseFile,
  CaseIncident,
  ClaimKind,
  EvidenceLink,
} from "@/lib/caseFile/types";

export const AUTO_FIRMS_RADIUS_KM = 8;
export const AUTO_AIR_RAID_RADIUS_KM = 30;
export const AUTO_AIR_RAID_WINDOW_HOURS = 2;
export const AUTO_UKMTO_RADIUS_KM = 30;
export const AUTO_UKMTO_WINDOW_HOURS = 12;

/** 자동으로 붙이는 근거의 주장 칸 */
export const AUTO_SENSOR_CLAIM: ClaimKind = "occurrence";

/** UKMTO 경보 한 건 — D1 행이나 화면 자료 어느 쪽이든 이 모양만 있으면 된다 */
export type AutoUkmtoRow = {
  id: string;
  incidentTypeName: string;
  lat: number;
  lng: number;
  place?: string | null;
  utcDateOfIncident?: string | null;
  utcDateCreated?: string | null;
};

export type AutoSensorOptions = {
  eventType: CaseEventType;
  /** 과거 사건이면 NASA FIRMS 보관 자료까지 본다. 48시간 안의 속보는 false(D1만) */
  firmsArchive?: boolean;
  /** 해상 사건 대조용 UKMTO 경보. 없으면 UKMTO는 건너뛴다 */
  ukmto?: readonly AutoUkmtoRow[];
  /** UKMTO 자신의 경보를 판정할 때는 UKMTO를 근거로 다시 세지 않는다 */
  skipUkmto?: boolean;
};

export type AutoSensorResult = {
  /** 붙인 근거 (뒷받침·맥락 모두). 조회가 실패한 센서는 없다 */
  links: EvidenceLink[];
  /** 못 읽은 센서 이름 — 화면에 「못 받음」으로 남긴다 */
  unavailable: Array<"firms" | "air-raid" | "ukmto">;
};

function isLowConfidence(raw: string | null | undefined): boolean {
  const c = (raw ?? "").trim().toLowerCase();
  return c === "l" || c === "low";
}

async function firmsLink(
  db: AppDb,
  incident: CaseIncident,
  archive: boolean,
): Promise<EvidenceLink | null> {
  const query = resolveFirmsQueryFromIncident(incident, { radiusKm: AUTO_FIRMS_RADIUS_KM, max: 40 });
  if ("error" in query) return null;
  const frozen = await freezeFirmsEvidence(db, query, { archive });
  const pick = frozen.pick;
  const lowConf = pick ? isLowConfidence(pick.confidence) : false;
  const shows =
    frozen.hits === 0
      ? `위성 열점(FIRMS) 반경 ${AUTO_FIRMS_RADIUS_KM}km 안 탐지 없음`
      : pick
        ? "위성 열점(FIRMS)"
        : `위성 열점(FIRMS) 반경 ${AUTO_FIRMS_RADIUS_KM}km 안 ${frozen.hits}건`;
  const limits = lowConf
    ? "FIRMS는 열원 후보만 보여 주고 주체·수단을 확인하지 않음. 가장 가까운 열점의 신뢰도가 낮아 맥락으로만 둠"
    : "FIRMS는 열원·화재 후보만 보여 주고 주체·수단을 확인하지 않음";
  let link = buildProvenEvidenceLink({
    claimKind: AUTO_SENSOR_CLAIM,
    role: frozen.hits === 0 || lowConf ? "context" : "supports",
    sourceKey: pick ? `firms:${pick.id}` : "firms",
    payload: frozen.payload,
    shows,
    limits,
    requestedStrength: "medium",
  });
  if (pick) {
    link = applyEvidenceRelevance(
      link,
      buildEvidenceRelevance({
        incident,
        evidenceLat: pick.lat,
        evidenceLng: pick.lng,
        evidenceAtIso: firmsAcqToIso(pick.acqDate, pick.acqTime),
      }),
    );
  }
  return link;
}

async function airRaidLink(db: AppDb, incident: CaseIncident): Promise<EvidenceLink | null> {
  const query = resolveAirRaidQueryFromIncident(incident, {
    radiusKm: AUTO_AIR_RAID_RADIUS_KM,
    windowHours: AUTO_AIR_RAID_WINDOW_HOURS,
  });
  if ("error" in query) return null;
  const frozen = await freezeAirRaidEvidence(db, query);
  if ("error" in frozen) return null;
  const { payload, sourceKind } = frozen;
  const results = payload.results as {
    threat?: { lat?: number; lon?: number; distanceKm?: number; threatType?: string | null; sampledAt?: string } | null;
    alert?: {
      regionName?: string | null;
      distanceKm?: number | null;
      startedAt?: string;
      evidenceGrade?: boolean;
    } | null;
  };
  const threat = results.threat ?? null;
  const alert = results.alert ?? null;
  // 위협 항적은 좌표가 있어 뒷받침이 된다. 경보는 구역 이름이 정확히 맞은 Tzeva만 센다
  const qualifies = Boolean(threat) || Boolean(alert && sourceKind === "tzeva-adom" && alert.evidenceGrade);
  const shows =
    payload.resultCount === 0
      ? `공습 위협·경보 반경 ${AUTO_AIR_RAID_RADIUS_KM}km, ±${AUTO_AIR_RAID_WINDOW_HOURS}시간 안 기록 없음`
      : threat
        ? `공습 위협(NEPTUN) ${threat.threatType ?? "비행체"}`
        : alert
          ? `공습경보(${sourceKind === "tzeva-adom" ? "Tzeva Adom" : "NEPTUN"}) ${alert.regionName ?? ""}`.trim()
          : `공습 이력 ${payload.resultCount}건`;
  const limits =
    sourceKind === "tzeva-adom"
      ? "경보 구역·시각만 확인. 정확한 타격 좌표·피해는 별도 근거가 필요함"
      : "위협 좌표·시각은 센서 추정. 주체·수단은 지도만으로 확정하지 않음";
  let link = buildProvenEvidenceLink({
    claimKind: AUTO_SENSOR_CLAIM,
    role: qualifies ? "supports" : "context",
    sourceKey: `${sourceKind}:${payload.pickId ?? "search"}`,
    payload,
    shows,
    limits: qualifies ? limits : `${limits}. 구역 이름이 정확히 맞지 않은 경보라 맥락으로만 둠`,
    requestedStrength: "medium",
  });
  link = applyEvidenceRelevance(
    link,
    buildEvidenceRelevance({
      incident,
      evidenceLat: threat?.lat ?? null,
      evidenceLng: threat?.lon ?? null,
      evidenceAtIso: threat?.sampledAt ?? alert?.startedAt ?? null,
    }),
  );
  return link;
}

/** UKMTO 공격 경보 대조. 서버가 읽은 행만 받고, 고른 한 건과 조회 조건을 봉인한다 */
export function ukmtoLink(
  incident: CaseIncident,
  rows: readonly AutoUkmtoRow[],
): EvidenceLink | null {
  if (!incident.place || !incident.occurredAt) return null;
  const at = Date.parse(incident.occurredAt);
  if (!Number.isFinite(at)) return null;
  const { lat, lng } = incident.place;
  const windowMs = AUTO_UKMTO_WINDOW_HOURS * 3_600_000;
  const hits = rows
    .filter((u) => u.incidentTypeName === "Attack")
    .map((u) => {
      const when = Date.parse(u.utcDateOfIncident ?? u.utcDateCreated ?? "");
      const distanceKm = haversineKm({ lat, lng }, { lat: u.lat, lng: u.lng });
      return { u, when, distanceKm };
    })
    .filter(
      (h) =>
        Number.isFinite(h.when) &&
        Math.abs(h.when - at) <= windowMs &&
        Number.isFinite(h.distanceKm) &&
        h.distanceKm <= AUTO_UKMTO_RADIUS_KM,
    )
    .sort((a, b) => a.distanceKm - b.distanceKm);
  const pick = hits[0] ?? null;
  const payload = sealServerFrozenPayload({
    serverProven: true,
    sourceKind: "ukmto",
    queriedAt: new Date().toISOString(),
    query: {
      lat,
      lng,
      radiusKm: AUTO_UKMTO_RADIUS_KM,
      windowHours: AUTO_UKMTO_WINDOW_HOURS,
      at: incident.occurredAt,
      type: "Attack",
    },
    resultHash: "",
    resultCount: hits.length,
    results: pick
      ? {
          id: pick.u.id,
          lat: pick.u.lat,
          lng: pick.u.lng,
          place: pick.u.place ?? null,
          at: new Date(pick.when).toISOString(),
          distanceKm: Math.round(pick.distanceKm * 10) / 10,
        }
      : { hits: [] },
    pickId: pick?.u.id,
  });
  let link = buildProvenEvidenceLink({
    claimKind: AUTO_SENSOR_CLAIM,
    role: pick ? "supports" : "context",
    sourceKey: pick ? `ukmto:${pick.u.id}` : "ukmto",
    payload,
    shows: pick
      ? `UKMTO 공격 경보${pick.u.place ? ` ${pick.u.place}` : ""}`
      : `UKMTO 공격 경보 반경 ${AUTO_UKMTO_RADIUS_KM}km, ±${AUTO_UKMTO_WINDOW_HOURS}시간 안 없음`,
    limits: "UKMTO는 영국 해군 상선 경보. 공격 신고 위치·시각만 보여 주고 주체·피해는 확인하지 않음",
    requestedStrength: "medium",
  });
  if (pick) {
    link = applyEvidenceRelevance(
      link,
      buildEvidenceRelevance({
        incident,
        evidenceLat: pick.u.lat,
        evidenceLng: pick.u.lng,
        evidenceAtIso: new Date(pick.when).toISOString(),
      }),
    );
  }
  return link;
}

/**
 * 사건 앵커 하나에 붙일 센서 근거를 모은다. 센서 하나가 실패해도 나머지는 붙인다.
 * 위치·시각이 없으면 아무것도 붙이지 않는다.
 */
export async function buildAutoSensorLinks(
  db: AppDb,
  incident: CaseIncident,
  opts: AutoSensorOptions,
): Promise<AutoSensorResult> {
  const links: EvidenceLink[] = [];
  const unavailable: AutoSensorResult["unavailable"] = [];
  if (!incident.place || !incident.occurredAt || !Number.isFinite(Date.parse(incident.occurredAt))) {
    return { links, unavailable };
  }
  if (opts.eventType !== "strike" && opts.eventType !== "maritime") return { links, unavailable };

  const tasks: Array<Promise<void>> = [];
  tasks.push(
    firmsLink(db, incident, opts.firmsArchive ?? false)
      .then((l) => {
        if (l) links.push(l);
      })
      .catch(() => {
        unavailable.push("firms");
      }),
  );
  if (opts.eventType === "strike") {
    tasks.push(
      airRaidLink(db, incident)
        .then((l) => {
          if (l) links.push(l);
        })
        .catch(() => {
          unavailable.push("air-raid");
        }),
    );
  }
  if (opts.eventType === "maritime" && !opts.skipUkmto && opts.ukmto) {
    try {
      const l = ukmtoLink(incident, opts.ukmto);
      if (l) links.push(l);
    } catch {
      unavailable.push("ukmto");
    }
  }
  await Promise.all(tasks);
  // 센서 순서를 고정해 같은 사건이면 같은 순서로 보인다
  const order = (key: string) => (key.startsWith("firms") ? 0 : key.startsWith("ukmto") ? 2 : 1);
  links.sort((a, b) => order(a.sourceKey) - order(b.sourceKey));
  return { links, unavailable };
}

/** 사건 시각 앞뒤 하루의 UKMTO 경보. 못 읽으면 null */
export async function loadUkmtoAround(db: AppDb, occurredAtIso: string): Promise<AutoUkmtoRow[] | null> {
  const t = Date.parse(occurredAtIso);
  if (!Number.isFinite(t)) return null;
  try {
    return await db
      .select({
        id: ukmtoIncidents.id,
        incidentTypeName: ukmtoIncidents.incidentTypeName,
        lat: ukmtoIncidents.lat,
        lng: ukmtoIncidents.lng,
        place: ukmtoIncidents.place,
        utcDateOfIncident: ukmtoIncidents.utcDateOfIncident,
        utcDateCreated: ukmtoIncidents.utcDateCreated,
      })
      .from(ukmtoIncidents)
      .where(
        and(
          gte(ukmtoIncidents.utcDateOfIncident, new Date(t - 24 * 3_600_000).toISOString()),
          lte(ukmtoIncidents.utcDateOfIncident, new Date(t + 24 * 3_600_000).toISOString()),
        ),
      )
      .limit(200);
  } catch {
    return null;
  }
}

const UNAVAILABLE_KO: Record<AutoSensorResult["unavailable"][number], string> = {
  firms: "위성 열점",
  "air-raid": "공습 위협·경보",
  ukmto: "UKMTO 경보",
};

export type AutoSensorAttachResult =
  | { attached: true; nextCase: CaseFile; note: string }
  | { attached: false; note: string | null };

/**
 * 사건 파일의 「사건 발생」 주장에 센서 근거를 자동으로 붙인다(autoViina와 같은 자리).
 * 타격·해상 사건이고 위치·시각이 모두 있을 때만 돈다. 판정은 저장할 때 규칙으로 다시 계산된다.
 */
export async function buildAutoSensorEvidence(db: AppDb, caseFile: CaseFile): Promise<AutoSensorAttachResult> {
  const incident = caseFile.incident;
  if (!incident?.place || !incident.occurredAt) return { attached: false, note: null };
  if (caseFile.eventType !== "strike" && caseFile.eventType !== "maritime") return { attached: false, note: null };
  const claim = caseFile.claims.find((c) => c.kind === AUTO_SENSOR_CLAIM);
  if (!claim) return { attached: false, note: null };

  const ukmto = caseFile.eventType === "maritime" ? await loadUkmtoAround(db, incident.occurredAt) : [];
  const { links, unavailable } = await buildAutoSensorLinks(db, incident, {
    eventType: caseFile.eventType,
    firmsArchive: true,
    ukmto: ukmto ?? undefined,
  });
  if (caseFile.eventType === "maritime" && ukmto === null) unavailable.push("ukmto");
  const missing = unavailable.length
    ? ` ${unavailable.map((u) => UNAVAILABLE_KO[u]).join("·")} 기록은 읽지 못해 붙이지 않았습니다.`
    : "";
  if (links.length === 0) {
    return { attached: false, note: missing ? missing.trim() : null };
  }
  const nextCase: CaseFile = {
    ...caseFile,
    claims: caseFile.claims.map((c) => (c.id === claim.id ? { ...c, evidence: [...c.evidence, ...links] } : c)),
  };
  const supports = links.filter((l) => l.role === "supports");
  const head = supports.length
    ? `사건 지점·시각에서 센서 근거 ${supports.length}건을 찾아 사건 발생에 붙였습니다: ${supports.map((l) => l.shows).join("; ")}.`
    : "사건 지점·시각에 맞는 센서 기록이 없어 맥락으로만 붙였습니다. 기록이 없다는 것이 일이 없었다는 뜻은 아닙니다.";
  return { attached: true, nextCase, note: `${head}${missing}` };
}
