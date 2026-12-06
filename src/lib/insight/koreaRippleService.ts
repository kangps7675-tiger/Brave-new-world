import type { RippleDraft, RippleEvent } from "./koreaRipple";
import { buildRipplePrompt, catalogFor, parseRipple } from "./koreaRipple";

/**
 * 파장 초안 생성 서비스 — 캐시·동시 요청 합치기·시간당 생성 상한을 한곳에서 지킨다(순수 모듈, LLM 호출은 주입).
 * 서버 키로 돈이 나가는 경로라서, 사건 번호는 서버가 가진 최근 뉴스에서만 찾고(클라이언트 글을 프롬프트에 쓰지 않는다),
 * 같은 사건은 TTL 안에 한 번만 만들고, 시간당 생성 수에 상한을 둔다.
 */

export const RIPPLE_TTL_MS = 6 * 3_600_000;
export const RIPPLE_MAX_PER_HOUR = 40;

export type RippleOutcome =
  | { status: "ok"; draft: RippleDraft; cached: boolean }
  | { status: "unavailable"; reason: "no-draft" | "llm-failed" | "capped" };

export type RippleLlm = (system: string, user: string) => Promise<{ ok: true; text: string; model: string } | { ok: false; error: string }>;

type Store = {
  done: Map<string, { draft: RippleDraft; at: number }>;
  inflight: Map<string, Promise<RippleOutcome>>;
  starts: number[];
};

export function createRippleService(llm: RippleLlm, now: () => number = Date.now) {
  const st: Store = { done: new Map(), inflight: new Map(), starts: [] };

  async function generate(ev: RippleEvent): Promise<RippleOutcome> {
    const t = now();
    st.starts = st.starts.filter((x) => t - x < 3_600_000);
    if (st.starts.length >= RIPPLE_MAX_PER_HOUR) return { status: "unavailable", reason: "capped" };
    st.starts.push(t);
    const catalog = catalogFor(ev.theater, t);
    const { system, user } = buildRipplePrompt(ev, catalog);
    const res = await llm(system, user);
    if (!res.ok) return { status: "unavailable", reason: "llm-failed" };
    const draft = parseRipple(res.text, ev, catalog, now(), res.model);
    if (!draft) return { status: "unavailable", reason: "no-draft" };
    st.done.set(ev.id, { draft, at: now() });
    return { status: "ok", draft, cached: false };
  }

  return async function ripple(ev: RippleEvent): Promise<RippleOutcome> {
    const hit = st.done.get(ev.id);
    if (hit && now() - hit.at < RIPPLE_TTL_MS) return { status: "ok", draft: hit.draft, cached: true };
    const running = st.inflight.get(ev.id);
    if (running) return running;
    const p = generate(ev).finally(() => st.inflight.delete(ev.id));
    st.inflight.set(ev.id, p);
    return p;
  };
}
