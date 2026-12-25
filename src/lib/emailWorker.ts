import { ingestWorkerBase } from "@/lib/d1LiveSnapshots";

/**
 * 확인 결과. 심층 보고서만 신청한 사람(confirmed-deep)에게는 모닝 브리핑이 온다고 적지 않는다.
 * error 는 토큰이 무효인 것이 아니라 워커에 닿지 못했거나 워커가 실패(5xx·DB 오류)한 경우다.
 */
export type EmailActionState = "confirmed" | "confirmed-deep" | "unsubscribed" | "invalid" | "error";
/** 해지한 것이 어느 메일인지 — 일간 브리핑과 심층 보고서는 따로 해지된다 */
export type EmailUnsubscribeKind = "daily" | "deep";

type WorkerResult = { state: EmailActionState; kind?: EmailUnsubscribeKind };

async function callWorker(
  path: "/email/confirm" | "/email/unsubscribe",
  token: string,
  extra?: Record<string, string>,
): Promise<WorkerResult> {
  if (!/^[a-f0-9]{64}$/.test(token)) return { state: "invalid" };
  const base = ingestWorkerBase();
  if (!base) return { state: "error" };
  const url = new URL(path, `${base}/`);
  url.searchParams.set("token", token);
  url.searchParams.set("format", "json");
  for (const [key, value] of Object.entries(extra ?? {})) url.searchParams.set(key, value);
  try {
    const res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json().catch(() => null)) as { state?: string; kind?: string } | null;
    // 5xx, state:"error", JSON 이 아닌 응답은 토큰 문제가 아니라 서버 오류다
    if (!res.ok || !json || json.state === "error") return { state: "error" };
    if (json.state === "confirmed") {
      return { state: json.kind === "deep" ? "confirmed-deep" : "confirmed" };
    }
    if (json.state === "unsubscribed") {
      return { state: "unsubscribed", kind: json.kind === "deep" ? "deep" : "daily" };
    }
    if (json.state === "invalid") return { state: "invalid" };
    return { state: "error" };
  } catch {
    // 타임아웃·네트워크 예외
    return { state: "error" };
  }
}

/** 워커에 확인·해지를 맡긴다. 토큰은 그대로 전달만 하고 로그에 남기지 않는다. */
export async function emailWorkerAction(
  path: "/email/confirm" | "/email/unsubscribe",
  token: string,
  extra?: Record<string, string>,
): Promise<EmailActionState> {
  return (await callWorker(path, token, extra)).state;
}

/** 해지를 맡기고, 어느 메일이 해지됐는지도 돌려받는다. */
export async function emailWorkerUnsubscribe(token: string): Promise<WorkerResult> {
  return callWorker("/email/unsubscribe", token);
}
