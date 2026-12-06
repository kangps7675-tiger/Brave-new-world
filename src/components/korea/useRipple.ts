"use client";

import { useCallback, useRef, useState } from "react";
import type { RippleDraft } from "@/lib/insight/koreaRipple";

export type RippleState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "ok"; draft: RippleDraft; cached: boolean }
  | { phase: "disabled" }
  | { phase: "unavailable"; reason: string };

/** 사건 하나의 외교·경제 파장 초안을 열 때 한 번 받아 둔다(같은 사건을 다시 열어도 다시 부르지 않는다) */
export function useRipple(eventId: string): { state: RippleState; load: () => void } {
  const [state, setState] = useState<RippleState>({ phase: "idle" });
  const started = useRef(false);

  const load = useCallback(() => {
    if (started.current) return;
    started.current = true;
    setState({ phase: "loading" });
    fetch("/api/korea/ripple", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: eventId }),
    })
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { status?: string; draft?: RippleDraft; cached?: boolean; reason?: string };
        if (j.status === "ok" && j.draft) setState({ phase: "ok", draft: j.draft, cached: Boolean(j.cached) });
        else if (j.status === "disabled") setState({ phase: "disabled" });
        else {
          started.current = false; // 실패는 다시 눌러 재시도할 수 있게 한다
          setState({ phase: "unavailable", reason: j.reason ?? String(r.status) });
        }
      })
      .catch(() => {
        started.current = false;
        setState({ phase: "unavailable", reason: "network" });
      });
  }, [eventId]);

  return { state, load };
}
