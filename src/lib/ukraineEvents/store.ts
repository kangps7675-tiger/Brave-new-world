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

async function bytesOf(key: string, bucket: R2BucketLike | undefined, log?: (m: string) => void): Promise<ArrayBuffer | null> {
  if (bucket) {
    try {
      const obj = await bucket.get(key);
      return obj ? await obj.arrayBuffer() : null;
    } catch (e) {
      log?.(`ukraine events: R2 binding read failed for ${key} - ${e instanceof Error ? e.message : "unknown"}`);
      return null;
    }
  }
  const config = r2RestConfig();
  if (!config) return null;
  const read = await readR2Object(config, key);
  if (read.kind === "missing") return null;
  if (read.kind === "error") {
    log?.(`ukraine events: R2 REST read failed for ${key} - ${read.status} ${read.message}`);
    return null;
  }
  if (!read.body) return null;
  return new Response(read.body).arrayBuffer();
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

/** 월별 격자 파일들. 없는 달(아직 안 올라왔거나 데이터가 없는 달)은 건너뛰고, 하나라도 못 읽으면 failed에 적는다 */
export async function loadUkraineGridShards(
  months: readonly string[],
  options: { bucket?: R2BucketLike; log?: (message: string) => void } = {},
): Promise<{ shards: GridShard[]; missing: string[] }> {
  const shards: GridShard[] = [];
  const missing: string[] = [];
  for (const month of months) {
    const bytes = await bytesOf(gridShardKey(month), options.bucket, options.log);
    if (!bytes) {
      missing.push(month);
      continue;
    }
    try {
      const shard = parseGridShard(JSON.parse(new TextDecoder().decode(bytes)));
      if (shard) shards.push(shard);
      else missing.push(month);
    } catch {
      missing.push(month);
    }
  }
  return { shards, missing };
}
