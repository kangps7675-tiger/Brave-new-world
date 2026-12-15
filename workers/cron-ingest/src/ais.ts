import { flushVesselIdentities, recordStaticIdentity } from "./vesselIdentity";
import { fetchDatalasticZones } from "./datalastic";
import { isHistoryKeepPoint } from "../../../src/lib/datalasticAis";
import { thinWorldwide } from "../../../src/lib/adsbWorld";
import type { AisVesselRow, IngestEnv } from "./env";
import { getAisstreamKey, getMarineTrafficKey } from "./db";
import { AISSTREAM_BBOXES, type AisBbox } from "./aisAreas";
import { preferVesselRow, rowFromParts } from "./aisRows";
import { fetchOpenWatersVessels } from "./openwatersAis";

export { AISSTREAM_BBOXES };

const MT_BASE = "https://services.marinetraffic.com/api";
/** aisstream.io 는 2026-12-31 UTC 에 종료 — 레거시 폴백 전용(AIS_PROVIDER=aisstream/auto) */
const LEGACY_AISSTREAM_URL = "wss://stream.aisstream.io/v0/stream";

const AISSTREAM_BATCH_DURATION_MS = 12_000;
const AISSTREAM_BBOX_BATCH_SIZE = 12;

function parseNumber(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

type AisRawMessage = {
  MessageType?: string;
  error?: string;
  Error?: string;
  MetaData?: {
    MMSI?: number | string;
    ShipName?: string;
    latitude?: number;
    longitude?: number;
    time_utc?: string;
  };
  Message?: {
    PositionReport?: {
      UserID?: number | string;
      Latitude?: number;
      Longitude?: number;
      Sog?: number;
      Cog?: number;
      TrueHeading?: number;
    };
    ShipStaticData?: {
      UserID?: number | string;
      Type?: number;
      Name?: string;
      ImoNumber?: number;
      CallSign?: string;
      MaximumStaticDraught?: number;
      Destination?: string;
      Dimension?: {
        A?: number;
        B?: number;
        C?: number;
        D?: number;
      };
    };
  };
};

function chunkBboxes(boxes: AisBbox[], size: number): AisBbox[][] {
  const out: AisBbox[][] = [];
  for (let i = 0; i < boxes.length; i += size) out.push(boxes.slice(i, i + size));
  return out;
}

async function fetchMarineTraffic(
  apiKey: string,
  max: number,
): Promise<{ vessels: AisVesselRow[]; errors: string[] }> {
  const shiptypes = [6, 7, 8];
  const vessels: AisVesselRow[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();

  for (const shiptype of shiptypes) {
    if (vessels.length >= max) break;
    const url = new URL(`${MT_BASE}/exportvessels/${encodeURIComponent(apiKey)}`);
    url.searchParams.set("v", "8");
    url.searchParams.set("timespan", "10");
    url.searchParams.set("shiptype", String(shiptype));
    url.searchParams.set("protocol", "jsono");

    try {
      const res = await fetch(url.toString(), {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        errors.push(`shiptype-${shiptype}: HTTP ${res.status}`);
        continue;
      }
      const data = (await res.json()) as unknown;
      const rows = Array.isArray(data)
        ? data
        : Array.isArray((data as { DATA?: unknown[] })?.DATA)
          ? (data as { DATA: unknown[] }).DATA
          : [];

      for (const row of rows) {
        if (vessels.length >= max) break;
        const r = row as Record<string, unknown>;
        const lat = parseNumber(r.LAT ?? r.lat);
        const lng = parseNumber(r.LON ?? r.lng ?? r.LONGTITUDE);
        const mmsi = r.MMSI != null ? String(r.MMSI) : null;
        if (lat === null || lng === null || !mmsi || seen.has(mmsi)) continue;
        seen.add(mmsi);
        const shipType =
          parseNumber(r.SHIPTYPE ?? r.TYPE ?? shiptype * 10) ?? shiptype * 10;
        const shipName =
          typeof r.SHIPNAME === "string"
            ? r.SHIPNAME
            : typeof r.NAME === "string"
              ? r.NAME
              : null;
        vessels.push(
          rowFromParts(
            mmsi,
            lat,
            lng,
            shipName,
            shipType,
            parseNumber(r.SPEED ?? r.SOG),
            parseNumber(r.COURSE ?? r.COG),
            parseNumber(r.HEADING),
            typeof r.TIMESTAMP === "string" ? r.TIMESTAMP : null,
            "marinetraffic",
          ),
        );
      }
    } catch (error) {
      errors.push(
        `shiptype-${shiptype}: ${error instanceof Error ? error.message : "fetch failed"}`,
      );
    }
  }

  return { vessels, errors };
}

async function websocketDataToText(data: unknown): Promise<string> {
  if (typeof data === "string") return data;
  if (data instanceof ArrayBuffer) return new TextDecoder().decode(data);
  if (ArrayBuffer.isView(data)) {
    return new TextDecoder().decode(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  }
  if (data instanceof Blob) return data.text();
  return String(data);
}

async function fetchAisstreamBoxes(
  apiKey: string,
  max: number,
  boxes: AisBbox[],
  durationMs: number,
): Promise<{ vessels: AisVesselRow[]; errors: string[] }> {
  const errors: string[] = [];
  const vessels = new Map<string, AisVesselRow>();
  const staticByMmsi = new Map<
    string,
    {
      shipType: number | null;
      shipName: string | null;
      draught: number | null;
      destination: string | null;
      lengthM: number | null;
      beamM: number | null;
    }
  >();

  return new Promise((resolve) => {
    const ws = new WebSocket(LEGACY_AISSTREAM_URL);
    let settled = false;

    const finish = (err?: string) => {
      if (settled) return;
      settled = true;
      if (err) errors.push(err);
      try {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      } catch {
        // no-op
      }
      const merged = Array.from(vessels.values()).map((v) => {
        const cached = staticByMmsi.get(v.mmsi);
        if (!cached) return v;
        return rowFromParts(
          v.mmsi,
          v.lat,
          v.lng,
          v.ship_name || cached.shipName,
          cached.shipType ?? v.ship_type,
          v.sog,
          v.cog,
          v.true_heading,
          v.timestamp,
          "aisstream",
          cached.draught ?? v.draught,
          cached.destination || v.destination,
          cached.lengthM ?? v.length_m,
          cached.beamM ?? v.beam_m,
        );
      });
      resolve({ vessels: merged, errors });
    };

    const timer = setTimeout(() => finish(), durationMs);

    ws.addEventListener("open", () => {
      try {
        ws.send(
          JSON.stringify({
            APIKey: apiKey,
            BoundingBoxes: boxes,
            FilterMessageTypes: ["PositionReport", "ShipStaticData"],
          }),
        );
      } catch (error) {
        clearTimeout(timer);
        finish(error instanceof Error ? error.message : "aisstream subscribe failed");
      }
    });

    ws.addEventListener("message", async (event) => {
      try {
        const parsed = JSON.parse(await websocketDataToText(event.data)) as AisRawMessage;
        const streamErr = parsed.error || parsed.Error;
        if (streamErr) {
          clearTimeout(timer);
          finish(String(streamErr));
          return;
        }

        if (parsed.MessageType === "ShipStaticData") {
          const staticMsg = parsed.Message?.ShipStaticData;
          const mmsi =
            parsed.MetaData?.MMSI != null
              ? String(parsed.MetaData.MMSI)
              : staticMsg?.UserID != null
                ? String(staticMsg.UserID)
                : null;
          if (!mmsi) return;
          recordStaticIdentity(mmsi, staticMsg);
          const shipType = parseNumber(staticMsg?.Type);
          const shipName =
            staticMsg?.Name?.trim() || parsed.MetaData?.ShipName?.trim() || null;
          // MaximumStaticDraught: 만재 설계 흘수 상한(실측 흘수 아님) — DWT 가중 물동량의 크기
          // 프록시로만 사용. Dimension A+B=선수+선미 길이, C+D=좌+우 폭 (AIS 안테나 기준 분할값).
          const draught = parseNumber(staticMsg?.MaximumStaticDraught);
          const destination = staticMsg?.Destination?.trim() || null;
          const dim = staticMsg?.Dimension;
          const lengthM =
            dim?.A != null && dim?.B != null ? parseNumber(dim.A)! + parseNumber(dim.B)! : null;
          const beamM =
            dim?.C != null && dim?.D != null ? parseNumber(dim.C)! + parseNumber(dim.D)! : null;
          const prev = staticByMmsi.get(mmsi);
          staticByMmsi.set(mmsi, {
            shipType: shipType ?? prev?.shipType ?? null,
            shipName: shipName || prev?.shipName || null,
            draught: draught ?? prev?.draught ?? null,
            destination: destination || prev?.destination || null,
            lengthM: lengthM ?? prev?.lengthM ?? null,
            beamM: beamM ?? prev?.beamM ?? null,
          });
          // 이미 PositionReport로 들어온 선박이면 즉시 type·이름 반영
          const existing = vessels.get(mmsi);
          if (existing) {
            vessels.set(
              mmsi,
              rowFromParts(
                mmsi,
                existing.lat,
                existing.lng,
                shipName || existing.ship_name,
                shipType ?? existing.ship_type,
                existing.sog,
                existing.cog,
                existing.true_heading,
                existing.timestamp,
                "aisstream",
                draught ?? existing.draught,
                destination || existing.destination,
                lengthM ?? existing.length_m,
                beamM ?? existing.beam_m,
              ),
            );
          }
          return;
        }

        if (parsed.MessageType && parsed.MessageType !== "PositionReport") return;
        const position = parsed.Message?.PositionReport;
        const lat = parseNumber(position?.Latitude ?? parsed.MetaData?.latitude);
        const lng = parseNumber(position?.Longitude ?? parsed.MetaData?.longitude);
        const mmsiSource = parsed.MetaData?.MMSI ?? position?.UserID;
        const mmsi = mmsiSource ? String(mmsiSource) : null;
        if (lat === null || lng === null || !mmsi) return;

        const cached = staticByMmsi.get(mmsi);
        const shipName = parsed.MetaData?.ShipName?.trim() || cached?.shipName || null;
        vessels.set(
          mmsi,
          rowFromParts(
            mmsi,
            lat,
            lng,
            shipName,
            cached?.shipType ?? null,
            parseNumber(position?.Sog),
            parseNumber(position?.Cog),
            parseNumber(position?.TrueHeading),
            parsed.MetaData?.time_utc || null,
            "aisstream",
            cached?.draught ?? null,
            cached?.destination ?? null,
            cached?.lengthM ?? null,
            cached?.beamM ?? null,
          ),
        );

        if (vessels.size >= Math.max(max * 2, max + 50)) {
          clearTimeout(timer);
          finish();
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.addEventListener("error", () => {
      clearTimeout(timer);
      finish("aisstream websocket error");
    });

    ws.addEventListener("close", () => {
      clearTimeout(timer);
      finish();
    });
  });
}

async function fetchAisstream(
  apiKey: string,
  max: number,
): Promise<{ vessels: AisVesselRow[]; errors: string[] }> {
  const errors: string[] = [];
  const byMmsi = new Map<string, AisVesselRow>();
  const batches = chunkBboxes(AISSTREAM_BBOXES, AISSTREAM_BBOX_BATCH_SIZE);

  // 배치마다 몫을 나눠 준다 — 앞 배치가 한도를 다 쓰면 뒤 해역(북극·먼바다)이 통째로 빠진다.
  const perBatch = Math.max(50, Math.ceil(max / batches.length));

  for (const boxes of batches) {
    const part = await fetchAisstreamBoxes(
      apiKey,
      perBatch,
      boxes,
      AISSTREAM_BATCH_DURATION_MS,
    );
    errors.push(...part.errors);
    for (const vessel of part.vessels) {
      byMmsi.set(vessel.mmsi, preferVesselRow(byMmsi.get(vessel.mmsi), vessel));
    }
  }

  return { vessels: Array.from(byMmsi.values()), errors };
}

export async function fetchAisVessels(
  env: IngestEnv,
  max = 3000,
): Promise<{ vessels: AisVesselRow[]; historyVessels: AisVesselRow[]; errors: string[] }> {
  const mtKey = getMarineTrafficKey(env);
  const aisstreamKey = getAisstreamKey(env);
  const provider = (env.AIS_PROVIDER || "auto").trim().toLowerCase();
  const errors: string[] = [];
  const byMmsi = new Map<string, AisVesselRow>();

  // 지경학용 민간(화물·탱커·여객) — MarineTraffic
  if (mtKey) {
    const mt = await fetchMarineTraffic(mtKey, max);
    errors.push(...mt.errors);
    for (const vessel of mt.vessels) {
      byMmsi.set(vessel.mmsi, vessel);
    }
  }

  // 지정학용 군함 포함 — 원천은 Open Waters AIS(기본), aisstream 은 종료 전 레거시 폴백.
  // (MT만 쓰면 민간만 D1에 쌓여 지정학에 일반 AIS가 섞이거나 군용이 비는 문제)
  const mergeStream = (vessels: AisVesselRow[]) => {
    for (const vessel of vessels) {
      byMmsi.set(vessel.mmsi, preferVesselRow(byMmsi.get(vessel.mmsi), vessel));
    }
  };
  const flushIdentities = async () => {
    // 정적 메시지·스냅숏에서 모은 IMO → vessel_identity (피격 확인용). 실패해도 위치 수집은 계속.
    try {
      await flushVesselIdentities(env.DB);
    } catch (error) {
      errors.push(
        `vessel_identity: ${error instanceof Error ? error.message : "flush failed"} (migration 0033?)`,
      );
    }
  };

  if (provider === "aisstream") {
    if (aisstreamKey) {
      const stream = await fetchAisstream(aisstreamKey, max);
      errors.push("AIS_PROVIDER=aisstream — 종료 예정 원천(2026-12-31 UTC)으로 돈다", ...stream.errors);
      await flushIdentities();
      mergeStream(stream.vessels);
    } else {
      errors.push("AIS_PROVIDER=aisstream 인데 AISSTREAM_API_KEY 가 없다 — AIS skipped");
    }
  } else {
    const openWaters = await fetchOpenWatersVessels(env, max);
    errors.push(...openWaters.errors);
    await flushIdentities();
    mergeStream(openWaters.vessels);

    // auto: Open Waters 가 한 척도 못 주면(토큰·한도·장애) 종료 전인 aisstream 으로 한 번 더.
    if (openWaters.vessels.length === 0 && provider === "auto" && aisstreamKey) {
      errors.push("openwaters: 0척 — aisstream 레거시로 한 번 더 시도한다(2026-12-31 까지)");
      const stream = await fetchAisstream(aisstreamKey, max);
      errors.push(...stream.errors);
      await flushIdentities();
      mergeStream(stream.vessels);
    }
  }

  // AIS 지상 수신이 없는 해역(홍해 등)만 Datalastic 으로 보강 — 키·예산 가드는 datalastic.ts
  try {
    const dl = await fetchDatalasticZones(env);
    errors.push(...dl.errors);
    for (const vessel of dl.vessels) {
      byMmsi.set(vessel.mmsi, preferVesselRow(byMmsi.get(vessel.mmsi), vessel));
    }
    await flushVesselIdentities(env.DB);
  } catch (error) {
    errors.push(`datalastic: ${error instanceof Error ? error.message : "failed"}`);
  }

  if (byMmsi.size === 0 && !mtKey && !aisstreamKey) {
    errors.push("MARINETRAFFIC_API_KEY·AISSTREAM_API_KEY·Open Waters 모두 비어 있다 — AIS skipped");
  } else if (!mtKey && byMmsi.size > 0) {
    errors.push("MARINETRAFFIC_API_KEY missing — Open Waters/aisstream 단독 수집");
  }

  const merged = Array.from(byMmsi.values());
  // 밀집 해역(말라카 등)이 전량 잠식하지 않도록 셀 단위 라운드로빈
  const thinned = thinWorldwide(merged, {
    cellDeg: 10,
    perCell: 24,
    max,
  });
  // 이력(피격 매칭용)은 초크포인트 박스 안 선박을 솎아내지 않고 보존한다.
  // Datalastic 은 유료 크레딧으로 받은 표본이라 솎아내기에서 지워지면 낭비다 — 솎은 뒤 되돌려 담는다
  const thinnedIds = new Set(thinned.map((v) => v.id));
  for (const v of merged) {
    if (v.provider === "datalastic" && !thinnedIds.has(v.id)) thinned.push(v);
  }
  const keptIds = new Set(thinned.map((v) => v.id));
  const historyVessels = [
    ...thinned,
    ...merged.filter((v) => !keptIds.has(v.id) && isHistoryKeepPoint(v.lat, v.lng)),
  ];
  return { vessels: thinned, historyVessels, errors };
}
