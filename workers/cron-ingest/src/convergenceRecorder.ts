
import type { IngestEnv } from "./env";

type RecorderEnv = Pick<IngestEnv, "NEWS_WARM_URL" | "EMAIL_PUBLIC_BASE" | "INGEST_CRON_SECRET">;

export async function triggerConvergenceRecording(
  env: RecorderEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; status: number; reason?: string }> {
  const secret = env.INGEST_CRON_SECRET?.trim();
  if (!secret) return { ok: false, status: 0, reason: "missing_secret" };
  const base = env.NEWS_WARM_URL?.trim() || env.EMAIL_PUBLIC_BASE?.trim();
  if (!base) return { ok: false, status: 0, reason: "missing_url" };
  try {
    const url = new URL("/api/convergence-accuracy", base);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) {
      return { ok: false, status: 0, reason: "invalid_url" };
    }
    const response = await fetchImpl(url.toString(), {
      method: "POST",
      headers: { Accept: "application/json", Authorization: "Bearer " + secret },
      redirect: "manual",
      signal: AbortSignal.timeout(120_000),
    });
    await response.body?.cancel();
    return { ok: response.ok, status: response.status };
  } catch {
    return { ok: false, status: 0, reason: "request_failed" };
  }
}
