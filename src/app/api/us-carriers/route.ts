import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import type { UsCarrier } from "@/data/usCarriers";
import { US_CARRIERS_SEED } from "@/data/usCarriers";
import { FOREIGN_CARRIERS_SEED } from "@/data/foreignCarriers";
import { loadCloudStaticJson } from "@/lib/cloudStaticJson";
import { CDN_CACHE, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { loadMergedForeignCarriers } from "@/lib/navalPositions/store";
import { loadUsCarrierSnapshot } from "@/lib/usCarriers/snapshotStore";
import { refreshCarriersFromUsniNews } from "@/lib/usCarriers/refreshFromNews";
import { carrierStaleAfterMs, isCarrierSnapshotStale } from "@/lib/usCarriers/freshness";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CARRIERS_CDN = publicCacheHeaders(CDN_CACHE.carriers);

/** 스냅샷이 이보다 오래되면 USNI Fleet Tracker를 그 자리에서 한 번 읽어 본다. */
const STALE_AFTER_MS = carrierStaleAfterMs(process.env.US_CARRIERS_STALE_HOURS);
/** 실패했을 때 같은 인스턴스에서 다시 외부를 두드리지 않는 간격 */
const RETRY_AFTER_FAILURE_MS = 10 * 60_000;

type CarrierPayload = {
  carriers?: UsCarrier[];
  updatedAt?: string;
  source?: string;
  generatedAt?: string;
};

type LoadedCarriers = {
  carriers: UsCarrier[];
  updatedAt: string;
  source: string;
  /** 이번 요청에서 USNI를 새로 읽었는가 */
  refreshed?: boolean;
  /** 새로 읽었지만 저장하지는 못했는가 (내부 오류 문구는 내보내지 않는다) */
  refreshUnsaved?: boolean;
};

let inFlightRefresh: Promise<Awaited<ReturnType<typeof refreshCarriersFromUsniNews>> | null> | null =
  null;
let lastAttemptAt = 0;
let lastFailedAttemptAt = 0;

function isStale(updatedAt: string | undefined): boolean {
  return isCarrierSnapshotStale(updatedAt, Date.now(), STALE_AFTER_MS);
}

/**
 * 온디맨드 갱신 — 워커 배포 없이 Vercel 요청 안에서 USNI를 읽고 D1 스냅샷을 덮어쓴다.
 * 동시에 여러 요청이 들어와도 인스턴스 안에서는 한 번만 나가고, 자동 갱신은 10분에 한 번만 시도한다.
 */
async function refreshCarriersOnce(force: boolean) {
  if (inFlightRefresh) return inFlightRefresh;
  if (!force) {
    if (Date.now() - lastAttemptAt < RETRY_AFTER_FAILURE_MS) return null;
    if (Date.now() - lastFailedAttemptAt < RETRY_AFTER_FAILURE_MS) return null;
  }
  lastAttemptAt = Date.now();
  inFlightRefresh = refreshCarriersFromUsniNews()
    .then((result) => {
      if (!result.ok) lastFailedAttemptAt = Date.now();
      return result;
    })
    .catch(() => {
      lastFailedAttemptAt = Date.now();
      return null;
    })
    .finally(() => {
      inFlightRefresh = null;
    });
  return inFlightRefresh;
}

async function loadCarrierFile(forceRefresh: boolean): Promise<LoadedCarriers> {
  const snapshot = await loadUsCarrierSnapshot();
  const needRefresh = forceRefresh || !snapshot || isStale(snapshot.updatedAt);

  if (needRefresh) {
    const result = await refreshCarriersOnce(forceRefresh);
    if (result && result.updatedIds && result.updatedIds.length > 0) {
      return {
        carriers: result.carriers,
        updatedAt: result.updatedAt,
        source: result.source,
        refreshed: true,
        refreshUnsaved: !result.ok,
      };
    }
    // 갱신 실패·새 위치 없음 — 있는 스냅샷을 그대로 쓴다.
    if (snapshot) {
      return {
        carriers: snapshot.carriers,
        updatedAt: snapshot.updatedAt,
        source: snapshot.source,
        refreshUnsaved: Boolean(result && !result.ok),
      };
    }
    if (result) {
      return {
        carriers: result.carriers,
        updatedAt: result.updatedAt,
        source: result.source,
        refreshUnsaved: !result.ok,
      };
    }
  }

  if (snapshot) {
    return {
      carriers: snapshot.carriers,
      updatedAt: snapshot.updatedAt,
      source: snapshot.source,
    };
  }

  const payload = await loadCloudStaticJson<CarrierPayload>("us-carriers.json");
  if (payload) {
    return {
      carriers: payload.carriers || US_CARRIERS_SEED,
      updatedAt: payload.updatedAt || payload.generatedAt || new Date().toISOString(),
      source: payload.source || "cloud JSON",
    };
  }
  return {
    carriers: US_CARRIERS_SEED,
    updatedAt: "2026-07-10",
    source: "built-in seed",
  };
}

/** D1 뉴스 스냅샷(필요하면 USNI 즉시 갱신) → 클라우드 JSON → seed 순으로 항모 좌표 제공 */
export async function GET(request: Request) {
  try {
    const forceRefresh = new URL(request.url).searchParams.get("refresh") === "1";
    const { carriers, updatedAt, source, refreshed, refreshUnsaved } =
      await loadCarrierFile(forceRefresh);
    // 외국 항모·키로프급 기함 — 시드 기본값 + D1 오버라이드(3요소·출처 등급 통과 행만).
    // D1 미연결·실패면 loadMergedForeignCarriers가 조용히 시드만 돌려준다.
    let foreign = null as Awaited<ReturnType<typeof loadMergedForeignCarriers>> | null;
    try {
      foreign = await loadMergedForeignCarriers();
    } catch {
      foreign = null;
    }
    return NextResponse.json(
      {
        receivedAt: new Date().toISOString(),
        updatedAt,
        source,
        refreshed: Boolean(refreshed),
        refreshUnsaved: Boolean(refreshUnsaved),
        count: carriers.length,
        carriers,
        foreignCarriers: foreign?.carriers ?? FOREIGN_CARRIERS_SEED,
        foreignCarriersSource: foreign?.source ?? "seed-fallback",
        foreignCarrierOverrideIds: foreign?.appliedIds ?? [],
      },
      { headers: CARRIERS_CDN },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: publicErrorMessage(error, "항모 데이터 로드 실패"),
        carriers: US_CARRIERS_SEED,
        count: US_CARRIERS_SEED.length,
        foreignCarriers: FOREIGN_CARRIERS_SEED,
      },
      { status: 500, headers: CARRIERS_CDN },
    );
  }
}
