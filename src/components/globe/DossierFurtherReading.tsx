"use client";

import { useEffect, useState } from "react";

type Reading = { source: string; title: string; url: string; at: string; shared: string[] };
type State = { phase: "loading" } | { phase: "ok"; items: Reading[]; checked: number } | { phase: "unavailable" } | { phase: "failed" };

const INK = "#141310";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";

/** 같은 사건 파일을 다시 열 때 다시 묻지 않는다 */
const memo = new Map<string, State>();

/** 사건 한 건을 영문 한 줄로 — 연구기관 글이 영어라서 영문 제목·요약·장소만 쓴다 */
export function readingQuery(parts: readonly (string | null | undefined)[]): string {
  return parts
    .filter((p): p is string => Boolean(p && /[A-Za-z]{3}/.test(p)))
    .join(". ")
    .replace(/\s+/g, " ")
    .slice(0, 800);
}

function useFurtherReading(q: string): State {
  const [state, setState] = useState<State>(() => memo.get(q) ?? { phase: "loading" });
  useEffect(() => {
    if (q.length < 20) return;
    const hit = memo.get(q);
    if (hit) {
      setState(hit);
      return;
    }
    setState({ phase: "loading" });
    const ctrl = new AbortController();
    fetch("/api/dossier-reading", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q }), signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: { state: string; items?: Reading[]; checked?: number }) => {
        const next: State = data.state === "ok" ? { phase: "ok", items: data.items ?? [], checked: data.checked ?? 0 } : { phase: "unavailable" };
        if (next.phase === "ok") memo.set(q, next);
        setState(next);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setState({ phase: "failed" });
      });
    return () => ctrl.abort();
  }, [q]);
  return state;
}

/**
 * 사건 파일 맨 아래 — 이 사건의 배경을 더 확인할 수 있게, 같은 사안을 다룬 연구기관 글 링크.
 * 이 글들은 속보를 뒷받침하는 근거가 아니라 배경 읽을거리다. 위의 판정 근거와 섞이지 않게 따로 둔다.
 */
export function DossierFurtherReading({ en, query }: { en: boolean; query: string }) {
  const state = useFurtherReading(query);
  if (query.length < 20) return null;
  return (
    <section aria-label={en ? "Further reading from research institutes" : "연구기관 더 읽을거리"} data-dossier-further-reading className="mt-5">
      <div className="flex items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: RULE }}>
        <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
          {en ? "Further reading · research institutes" : "더 읽을거리 · 연구기관 글"}
        </h3>
      </div>
      {state.phase === "loading" ? (
        <p className="py-2 text-micro" style={{ color: MUTED }}>{en ? "Looking for related analysis…" : "같은 사안을 다룬 연구기관 글을 찾는 중…"}</p>
      ) : null}
      {state.phase === "failed" || state.phase === "unavailable" ? (
        <p className="py-2 text-micro" style={{ color: MUTED }}>
          {en ? "Could not reach the research-institute feeds just now. This is not the same as “no related analysis”." : "지금은 연구기관 글을 불러오지 못했습니다. 「관련 글 없음」이라는 뜻은 아닙니다."}
        </p>
      ) : null}
      {state.phase === "ok" && state.items.length === 0 ? (
        <p className="py-2 text-micro" style={{ color: MUTED }}>
          {en ? "No recent institute analysis matched this event closely enough to link." : "최근 연구기관 글 중 이 사건과 충분히 겹쳐 연결할 만한 것을 찾지 못했습니다."}
        </p>
      ) : null}
      {state.phase === "ok" && state.items.length > 0 ? (
        <>
          <ul>
            {state.items.map((r) => (
              <li key={r.url} className="border-b py-2" style={{ borderColor: RULE_ROW }}>
                <p className="font-mono text-micro leading-[1.6]" style={{ color: MUTED }}>
                  <span className="font-semibold" style={{ color: INK }}>{r.source}</span>
                  <span style={{ color: FAINT }}>{` · ${r.at.slice(0, 10)}`}</span>
                </p>
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 block text-micro font-semibold leading-snug underline decoration-1 underline-offset-2" style={{ color: INK }}>
                  {r.title} ↗
                </a>
                <p className="mt-0.5 text-micro leading-snug" style={{ color: FAINT }}>
                  {en ? "Linked because both mention: " : "이 낱말이 겹쳐 연결했습니다: "}
                  {r.shared.slice(0, 4).join(", ")}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-micro leading-snug" style={{ color: FAINT, opacity: 0.8 }}>
            {en
              ? "Background reading on the same subject, not proof of this report. Institutes may reach different conclusions. Rights stay with the publisher."
              : "같은 사안을 다룬 배경 글이며 이 속보를 뒷받침한다는 뜻이 아닙니다. 기관마다 결론이 다를 수 있고, 권리는 원 발행처에 있습니다."}
          </p>
        </>
      ) : null}
    </section>
  );
}
