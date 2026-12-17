/**
 * LLM 결과 캐시 (D1).
 *
 * 웹에서 사용자가 클릭할 때 서버 키로 만드는 글(심층 보고서, 공식문서 브리핑, 쟁점 분해)은
 * 라우트마다 프로세스 메모리 캐시를 두고 있었다. 그런데 워커 인스턴스는 여럿이라
 * 같은 사건·문서를 다시 열어도 다른 인스턴스가 같은 글을 또 사 오는 일이 생긴다.
 * 여기서는 그 결과를 D1에 남겨 인스턴스가 달라도 재사용한다.
 *
 * 원칙
 *  - 실패는 조용히 넘어간다. D1 바인딩·자격 증명이 없는 곳(Vercel 등)에서는 null을 돌려주고
 *    호출부는 원래 하던 대로 메모리 캐시나 모델 호출로 간다. 캐시 때문에 요청이 깨지지 않는다.
 *  - 모델이 만든 글만 저장한다. 규칙 폴백은 저장하지 않는다 — 키를 나중에 넣었을 때
 *    폴백이 몇 시간씩 남아 화면이 계속 규칙 글로 보이는 일을 막는다.
 *  - 값은 JSON 문자열로만 다룬다. 호출부 타입이 바뀌어도 표는 그대로다.
 */

import { eq, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { llmResultCache } from "@/db/schema";

export type LlmCacheKind =
  | "deep-report-brief"
  | "official-doc-brief"
  | "dossier-claims"
  | "lamp-narrative"
  | "translation";

export type LlmCacheEntry<T> = {
  value: T;
  model: string | null;
  createdAt: string;
};

export type LlmCacheRow = {
  key: string;
  kind: string;
  model: string | null;
  payloadJson: string;
  createdAt: string;
  expiresAt: number;
};

/** 읽을 때 돌려주는 행 — 키는 이미 안다 */
export type LlmCacheStoredRow = Omit<LlmCacheRow, "key" | "kind">;

/** 저장소 — 테스트가 갈아 끼울 수 있게 좁게 잡는다 */
export type LlmResultStore = {
  get(key: string): Promise<LlmCacheStoredRow | null>;
  set(row: LlmCacheRow): Promise<void>;
  prune(now: number): Promise<void>;
};

/** 한 행이 이보다 크면 저장하지 않는다(D1 행 한도는 1MB). 심층 보고서 한 편이 20KB 안쪽이다 */
const MAX_PAYLOAD_CHARS = 400_000;
/** D1이 없거나 실패한 뒤 이만큼은 다시 붙여 보지 않는다 */
const UNAVAILABLE_RETRY_MS = 60_000;
/** 저장할 때 이 확률로 지난 행을 지운다 */
const PRUNE_CHANCE = 0.02;

let storeOverride: LlmResultStore | null = null;
let unavailableUntil = 0;
const warned = new Set<string>();

/**
 * D1 캐시를 쓸 수 있는 환경인가.
 * - LLM_RESULT_CACHE_D1=on/off 로 강제할 수 있다(테스트·로컬).
 * - 지정이 없으면 프로덕션(Workers 바인딩)이거나 HTTP D1 자격 증명이 다 있을 때만 켠다.
 *   next dev 에서는 wrangler 프록시를 띄우게 되므로 건드리지 않는다.
 */
export function isLlmResultCacheEnabled(): boolean {
  const flag = process.env.LLM_RESULT_CACHE_D1?.trim().toLowerCase();
  if (flag === "off" || flag === "false" || flag === "0") return false;
  if (flag === "on" || flag === "true" || flag === "1") return true;
  if (process.env.NODE_ENV === "production") return true;
  return Boolean(
    process.env.CLOUDFLARE_ACCOUNT_ID?.trim() &&
      process.env.CLOUDFLARE_D1_DATABASE_ID?.trim() &&
      process.env.CLOUDFLARE_D1_API_TOKEN?.trim(),
  );
}

function warnOnce(scope: string, error: unknown): void {
  if (warned.has(scope)) return;
  warned.add(scope);
  const message = error instanceof Error ? error.message : String(error);
  console.warn(JSON.stringify({ route: "llm-result-cache", level: "warn", scope, message }));
}

function drizzleStore(): LlmResultStore {
  return {
    async get(key) {
      const db = await getDb();
      const rows = await db
        .select({
          payloadJson: llmResultCache.payloadJson,
          model: llmResultCache.model,
          createdAt: llmResultCache.createdAt,
          expiresAt: llmResultCache.expiresAt,
        })
        .from(llmResultCache)
        .where(eq(llmResultCache.cacheKey, key))
        .limit(1);
      return rows[0] ?? null;
    },
    async set(row) {
      const db = await getDb();
      const values = {
        cacheKey: row.key,
        kind: row.kind,
        model: row.model,
        payloadJson: row.payloadJson,
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
      };
      await db
        .insert(llmResultCache)
        .values(values)
        .onConflictDoUpdate({ target: [llmResultCache.cacheKey], set: values });
    },
    async prune(now) {
      const db = await getDb();
      await db.delete(llmResultCache).where(lt(llmResultCache.expiresAt, now));
    },
  };
}

async function store(): Promise<LlmResultStore | null> {
  if (storeOverride) return storeOverride;
  if (!isLlmResultCacheEnabled()) return null;
  if (Date.now() < unavailableUntil) return null;
  try {
    // 바인딩이 없으면 getDb 가 던진다 — 그때는 잠시 쉬고 메모리 캐시로 간다
    await getDb();
  } catch (error) {
    unavailableUntil = Date.now() + UNAVAILABLE_RETRY_MS;
    warnOnce("unavailable", error);
    return null;
  }
  return drizzleStore();
}

/** 키 하나를 읽는다. 없거나 지난 값이면 null */
export async function readLlmCache<T>(
  kind: LlmCacheKind,
  key: string,
  now: number = Date.now(),
): Promise<LlmCacheEntry<T> | null> {
  const target = await store();
  if (!target) return null;
  try {
    const row = await target.get(key);
    if (!row) return null;
    if (row.expiresAt <= now) return null;
    return { value: JSON.parse(row.payloadJson) as T, model: row.model, createdAt: row.createdAt };
  } catch (error) {
    warnOnce(`${kind}:read`, error);
    return null;
  }
}

/**
 * 결과를 저장한다. 저장에 성공했으면 true.
 * 모델이 만든 글만 부른다(규칙 폴백은 저장하지 않는다).
 */
export async function writeLlmCache<T>(
  kind: LlmCacheKind,
  key: string,
  value: T,
  options: { model?: string | null; ttlMs: number; now?: number },
): Promise<boolean> {
  const target = await store();
  if (!target) return false;
  const now = options.now ?? Date.now();
  let payloadJson: string;
  try {
    payloadJson = JSON.stringify(value);
  } catch (error) {
    warnOnce(`${kind}:stringify`, error);
    return false;
  }
  if (payloadJson.length > MAX_PAYLOAD_CHARS) return false;
  try {
    await target.set({
      key,
      kind,
      model: options.model ?? null,
      payloadJson,
      createdAt: new Date(now).toISOString(),
      expiresAt: now + Math.max(60_000, options.ttlMs),
    });
    if (Math.random() < PRUNE_CHANCE) {
      try {
        await target.prune(now);
      } catch (error) {
        warnOnce("prune", error);
      }
    }
    return true;
  } catch (error) {
    warnOnce(`${kind}:write`, error);
    return false;
  }
}

/** 테스트가 저장소를 갈아 끼우거나 되돌릴 때 */
export function __setLlmResultStoreForTests(store: LlmResultStore | null): void {
  storeOverride = store;
}

/** 테스트가 실패 기억·경고를 초기화할 때 */
export function resetLlmResultCacheForTests(): void {
  storeOverride = null;
  unavailableUntil = 0;
  warned.clear();
}
