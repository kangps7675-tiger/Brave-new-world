/**
 * RapidAPI ADS-B Exchange 전 세계 군용기 — 5분 크론에서 `/v2/mil/` 한 번.
 *
 * 월 플랜(1만 회)을 넘기지 않게 D1(`adsbx_rapid_state`, migration 0041)에 먼저 세고 부른다.
 * 표를 못 읽으면 부르지 않는다. 웹의 하루 25회(paidApiGuard)와 합쳐 월 1만 안이다.
 */
import { normalizeMilPayload } from "./adsb";
import { getRapidAdsbKey, upsertAdsbAircraft } from "./db";
import type { IngestEnv } from "./env";
import { appendMilAdsbHistory } from "./trackHistory";

const MIL_URL = "https://adsbexchange-com1.p.rapidapi.com/v2/mil/";
const DEFAULT_MONTHLY_CAP = 9_000;

export type MilRapidResult = { called: boolean; count: number; monthCalls: number; error?: string };

export async function runAdsbMilRapid(env: IngestEnv, now = new Date()): Promise<MilRapidResult> {
  const idle = { called: false, count: 0, monthCalls: 0 };
  const key = getRapidAdsbKey(env);
  if (!key) return idle;

  const raw = Number((env.ADSBX_RAPID_MONTHLY_CAP || "").trim());
  const cap = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_MONTHLY_CAP;
  const row = await env.DB.prepare(
    `INSERT INTO adsbx_rapid_state (key, n, at) VALUES (?1, 1, ?2)
     ON CONFLICT(key) DO UPDATE SET n = n + 1, at = excluded.at WHERE n < ?3
     RETURNING n`,
  )
    .bind(`calls:${now.toISOString().slice(0, 7)}`, now.toISOString(), cap)
    .first<{ n: number }>();
  if (!row) return { ...idle, monthCalls: cap };

  const res = await fetch(MIL_URL, {
    headers: {
      Accept: "application/json",
      "x-rapidapi-key": key,
      "x-rapidapi-host": "adsbexchange-com1.p.rapidapi.com",
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return { called: true, count: 0, monthCalls: row.n, error: `HTTP ${res.status}` };

  const aircraft = normalizeMilPayload(await res.json());
  const count = await upsertAdsbAircraft(env.DB, aircraft);
  await appendMilAdsbHistory(env.DB, aircraft);
  return { called: true, count, monthCalls: row.n };
}
