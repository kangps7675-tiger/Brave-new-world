import { readR2Object, r2RestConfig } from "@/lib/officialDocs/r2Object";
import { gridShardKey, parseGridShard, type GridShard } from "./grid";
import {
  parseUkraineEventSummary,
  UKRAINE_EVENT_SUMMARY_KEY,
  type UkraineEventSummary,
} from "./summary";

/**
 * R2에 올라 있는 우크라이나 사건 지도와 요약을 읽는다.
 *
 * 워커는 `DATA_BUCKET` 바인딩을, Vercel은 R2 REST를 쓴다(공식 문서 PDF와 같은 길).
 * 못 읽으면 null이다. 지도 문단이 없는 보고서가 나갈 뿐, 보고서 자체는 막지 않는다.
 */

export type R2BucketLike = {
  get: (key: string) => Promise<{ arrayBuffer: () => Promise<ArrayBuffer> } | null>;
};

/**
 * R2 REST 한 번에 기다리는 최대 시간(응답 머리 + 본문). 격자 한 달 파일은 작아서 평소엔 1초 안에 온다.
 * 시한이 없던 때는 응답이 멈추면 지구본 렌더 경로가 300초를 다 채우고 끊겼다(2027-01-02, 3시간 93번).
 */
export const UKRAINE_R2_READ_TIMEOUT_MS = 15_000;

type ReadOptions = { bucket?: R2BucketLike; log?: (message: string) => void; timeoutMs?: number };

/** 읽은 바이트, 없는 파일이면 null, 읽다가 실패(시한 초과 포함)하면 "failed" */
async function readBytes(key: string, options: ReadOptions): Promise<ArrayBuffer | null | "failed"> {
  const { bucket, log } = options;
  if (bucket) {
    try {
      const obj = await bucket.get(key);
      return obj ? await obj.arrayBuffer() : null;
    } catch (e) {
      log?.(`ukraine events: R2 binding read failed for ${key} - ${e instanceof Error ? e.message : "unknown"}`);
      return "failed";
    }
  }
  const config = r2RestConfig();
  if (!config) return null;
  const read = await readR2Object(config, key, { timeoutMs: options.timeoutMs ?? UKRAINE_R2_READ_TIMEOUT_MS });
  if (read.kind === "missing") return null;
  if (read.kind === "error") {
    log?.(`ukraine events: R2 REST read failed for ${key} - ${read.status} ${read.message}`);
    return "failed";
  }
  if (!read.body) return null;
  try {
    // 본문도 readR2Object에 건 시한 신호 안에서만 읽힌다
    return await new Response(read.body).arrayBuffer();
  } catch (e) {
    log?.(`ukraine events: R2 REST body read failed for ${key} - ${e instanceof Error ? e.message : "unknown"}`);
    return "failed";
  }
}

async function bytesOf(key: string, bucket: R2BucketLike | undefined, log?: (m: string) => void): Promise<ArrayBuffer | null> {
  const bytes = await readBytes(key, { bucket, log });
  return bytes === "failed" ? null : bytes;
}

export async function readUkraineEventBytes(
  key: string,
  options: { bucket?: R2BucketLike; log?: (message: string) => void } = {},
): Promise<ArrayBuffer | null> {
  return bytesOf(key, options.bucket, options.log);
}

export async function loadUkraineEventSummary(
  options: { bucket?: R2BucketLike; log?: (message: string) => void } = {},
): Promise<UkraineEventSummary | null> {
  const bytes = await bytesOf(UKRAINE_EVENT_SUMMARY_KEY, options.bucket, options.log);
  if (!bytes) return null;
  try {
    return parseUkraineEventSummary(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    options.log?.("ukraine events: summary.json is not valid JSON");
    return null;
  }
}

/**
 * 월별 격자 파일들. 없는 달(아직 안 올라왔거나 데이터가 없는 달)은 missing에 적는다.
 * 읽다가 실패한 달(시한 초과 포함)은 failed에도 적는다(예전처럼 missing에도 들어간다).
 * 달마다 따로 기다리지 않도록 한꺼번에 읽고, 결과는 달 순서대로 둔다.
 */
export async function loadUkraineGridShards(
  months: readonly string[],
  options: ReadOptions = {},
): Promise<{ shards: GridShard[]; missing: string[]; failed: string[] }> {
  const reads = await Promise.all(months.map((month) => readBytes(gridShardKey(month), options)));
  const shards: GridShard[] = [];
  const missing: string[] = [];
  const failed: string[] = [];
  reads.forEach((bytes, i) => {
    const month = months[i];
    if (bytes === "failed") {
      failed.push(month);
      missing.push(month);
      return;
    }
    if (!bytes) {
      missing.push(month);
      return;
    }
    try {
      const shard = parseGridShard(JSON.parse(new TextDecoder().decode(bytes)));
      if (shard) shards.push(shard);
      else missing.push(month);
    } catch {
      missing.push(month);
    }
  });
  return { shards, missing, failed };
}
