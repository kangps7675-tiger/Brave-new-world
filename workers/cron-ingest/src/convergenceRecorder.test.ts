
import { describe, expect, it, vi } from "vitest";
import { triggerConvergenceRecording } from "./convergenceRecorder";

describe("scheduled convergence recording", () => {
  it("calls the configured app with the internal secret", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    const result = await triggerConvergenceRecording({
      NEWS_WARM_URL: "https://app.example/api/news-stream/warm?x=1",
      EMAIL_PUBLIC_BASE: "https://other.example",
      INGEST_CRON_SECRET: "test-internal",
    }, f as unknown as typeof fetch);
    expect(result).toEqual({ ok: true, status: 200 });
    expect(f).toHaveBeenCalledWith("https://app.example/api/convergence-accuracy", expect.objectContaining({
      method: "POST",
      headers: { Accept: "application/json", Authorization: "Bearer test-internal" },
      redirect: "manual",
    }));
  });

  it("does not send an unauthenticated request", async () => {
    const f = vi.fn();
    expect(await triggerConvergenceRecording({ EMAIL_PUBLIC_BASE: "https://app.example" }, f as unknown as typeof fetch))
      .toEqual({ ok: false, status: 0, reason: "missing_secret" });
    expect(f).not.toHaveBeenCalled();
  });

  it("uses the public base as fallback and reports failures", async () => {
    const f = vi.fn(async () => new Response(null, { status: 503 }));
    expect(await triggerConvergenceRecording({
      EMAIL_PUBLIC_BASE: "https://app.example",
      INGEST_CRON_SECRET: "test-internal",
    }, f as unknown as typeof fetch)).toEqual({ ok: false, status: 503 });
    expect(f.mock.calls[0]).toBeDefined();
  });
});
