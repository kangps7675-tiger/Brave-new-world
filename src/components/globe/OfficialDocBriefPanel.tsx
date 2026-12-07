"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  fallbackDocBrief,
  type DocBrief,
  type DocBriefInput,
  type DocBriefResponse,
} from "@/lib/officialDocs/docBrief";

const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";

/**
 * 큰 화면에서 문서를 열었을 때 맨 위에 놓는 세 칸.
 *
 * 01 문서 내용   누가 어떤 형식으로 낸 문서인지
 * 02 핵심 요약   원문 요약에서 뽑은 3~4줄
 * 03 향후 파장   이어질 결과와 다음에 확인할 지점
 *
 * 첫 화면은 자료만으로 만든 규칙 폴백이 즉시 채운다. 서버 LLM이 답하면 그 자리에서 바꾼다.
 * 어느 쪽이든 자동 생성이며 검수 전이라는 사실을 아래에 밝힌다.
 */
export function OfficialDocBriefPanel({ input, en }: { input: DocBriefInput; en: boolean }) {
  const fallback = useMemo(() => fallbackDocBrief(input, en), [input, en]);
  const [brief, setBrief] = useState<DocBrief | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "fallback">("loading");

  useEffect(() => {
    let alive = true;
    const ac = new AbortController();
    setBrief(null);
    setState("loading");
    void fetch("/api/official-docs/brief", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang: en ? "en" : "ko", input }),
      signal: ac.signal,
    })
      .then((res) => res.json() as Promise<DocBriefResponse>)
      .then((json) => {
        if (!alive) return;
        if (json.ok && json.brief) {
          setBrief(json.brief);
          setState("ready");
        } else {
          setState("fallback");
        }
      })
      .catch(() => {
        if (alive) setState("fallback");
      });
    return () => {
      alive = false;
      ac.abort();
    };
  }, [input, en]);

  const shown = brief ?? fallback;
  const note =
    state === "ready"
      ? en
        ? "Written from the issuer's summary and publication details. Not reviewed."
        : "발행처 요약과 발행 정보로 자동 작성했습니다. 검수 전입니다."
      : state === "loading"
        ? en
          ? "Reading the original now. This can take a few seconds."
          : "원문을 읽고 있습니다. 잠시 걸립니다."
        : en
          ? "Basic note from the publication details only. The longer reading could not be loaded."
          : "발행 정보만으로 만든 기본 정리입니다. 자세한 설명을 불러오지 못했습니다.";

  return (
    <section className="space-y-2" data-doc-brief data-doc-brief-source={state}>
      <div className="grid gap-2.5 lg:grid-cols-3">
        <Block n="01" title={en ? "What this document is" : "문서 내용"}>
          <p className="font-parchment text-meta leading-relaxed">{shown.what}</p>
        </Block>
        <Block n="02" title={en ? "Key points" : "핵심 요약"}>
          <ol className="grid gap-1.5">
            {shown.points.map((p, i) => (
              <li key={`${i}-${p.slice(0, 12)}`} className="flex gap-1.5 font-parchment text-meta leading-relaxed">
                <span className="shrink-0 font-mono text-micro tabular-nums" style={{ color: FAINT }}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0">{p}</span>
              </li>
            ))}
          </ol>
        </Block>
        <Block n="03" title={en ? "What follows" : "향후 파장 예상"}>
          <p className="font-parchment text-meta leading-relaxed">{shown.outlook}</p>
          {shown.watch.length > 0 ? (
            <div className="mt-2 border-t pt-1.5" style={{ borderColor: RULE }}>
              <p className="text-micro font-semibold" style={{ color: MUTED }}>
                {en ? "Next to check" : "다음 확인 지점"}
              </p>
              <ul className="mt-0.5 grid gap-0.5">
                {shown.watch.map((w, i) => (
                  <li key={`${i}-${w.slice(0, 12)}`} className="text-micro leading-snug" style={{ color: MUTED }}>
                    <span aria-hidden style={{ color: FAINT }}>
                      ·
                    </span>{" "}
                    {w}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Block>
      </div>
      <p className="text-micro leading-snug" style={{ color: FAINT }}>
        {note}
      </p>
    </section>
  );
}

function Block({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <article
      className="rounded-sm border bg-[#fffdf6] px-3 py-2.5 text-[#2a1c0a] shadow-sm"
      style={{ borderColor: "rgba(107,74,34,0.3)" }}
    >
      <p className="flex items-baseline gap-1.5 border-b pb-1 text-micro font-semibold uppercase tracking-wide" style={{ borderColor: "rgba(107,74,34,0.22)", color: MUTED }}>
        <span className="font-mono tabular-nums" style={{ color: FAINT }}>
          {n}
        </span>
        <span>{title}</span>
      </p>
      <div className="mt-1.5">{children}</div>
    </article>
  );
}
