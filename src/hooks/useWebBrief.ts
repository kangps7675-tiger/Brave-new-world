"use client";

/**
 * 심층 보고서 본문 — 웹 사이드바와 모바일 화면이 같은 요청·같은 폴백을 쓴다.
 *
 * 서버(`/api/deep-report/brief`)가 모델 글이나 캐시를 주면 그것을, 키가 없거나 늦으면
 * 같은 근거로 화면 안에서 세운 규칙 글(`fallbackWebBrief`)을 쓴다. 어느 쪽이 와도 화면은 비지 않는다.
 *
 * 다만 검증된 본문·인용문이 있는 근거(`webBriefSourcesOf`)가 최소 기준(`MIN_BRIEF_SOURCES`)에
 * 못 미치면 글이나 폴백 서사를 만들지 않는다. 화면은 `insufficientEvidence`를 보고 검증된 원문
 * 목록만 보여 주거나 부족하다고 밝힌다.
 *
 * 사안과 근거가 바뀌면 요청 열쇠가 바뀌고, 그 전 사안의 글은 한 프레임도 보여 주지 않는다
 * (`activeRemote`가 지금 열쇠의 글만 통과시킨다).
 */

import { useEffect, useMemo, useState } from "react";
import {
  MIN_BRIEF_SOURCES,
  fallbackWebBrief,
  hasEnoughVerifiedSources,
  webBriefSourcesOf,
  type WebBrief,
  type WebBriefBody,
  type WebBriefInput,
  type WebBriefSource,
} from "@/lib/deepReport/webBrief";

export type WebBriefView = {
  /** 지금 그릴 본문 — 서버 글 → 규칙 폴백 순서. 검증 근거가 부족하면 null */
  body: WebBriefBody | null;
  /** 본문 각주 `[n]`과 짝이 맞는 출처 목록(검증된 근거만) */
  sources: WebBriefSource[];
  /** 서버 글을 기다리는 중인가 */
  loading: boolean;
  /** 서버 글(모델·캐시)이 지금 화면에 있는가 */
  hasRemote: boolean;
  /** 마지막 응답의 출처 — "claude" | "cache" | "fallback" | null */
  remoteSource: string | null;
  /** 이 본문을 AI가 썼는가. 규칙 폴백이면 false */
  aiWritten: boolean;
  /** 검증된 본문·인용문이 부족해 요약·보고서를 만들지 않았는가 */
  insufficientEvidence: boolean;
  /** 글을 쓰는 데 필요한 최소 검증 근거 수 */
  minSources: number;
};

type BriefResponse = { ok: boolean; brief: WebBrief | null; source?: string; reason?: string };

export function useWebBrief(input: WebBriefInput | null): WebBriefView {
  const sources = useMemo(() => (input ? webBriefSourcesOf(input) : []), [input]);
  const enough = Boolean(input && hasEnoughVerifiedSources(sources));
  const local = useMemo(() => (input && enough ? fallbackWebBrief(input, sources) : null), [input, sources, enough]);

  const [remote, setRemote] = useState<{ key: string; brief: WebBrief } | null>(null);
  const [blocked, setBlocked] = useState<{ key: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [remoteSource, setRemoteSource] = useState<string | null>(null);
  const requestKey = useMemo(
    () =>
      input
        ? `${input.anchorKind}:${input.title}:${input.snapshotId ?? ""}:${sources.map((s) => s.url ?? s.title).join(",")}`
        : "",
    [input, sources],
  );

  useEffect(() => {
    if (!input || !enough) {
      setLoading(false);
      setRemote(null);
      setRemoteSource(null);
      return;
    }
    let alive = true;
    const controller = new AbortController();
    setLoading(true);
    setRemote(null);
    setRemoteSource(null);
    fetch("/api/deep-report/brief", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? (res.json() as Promise<BriefResponse>) : null))
      .then((json) => {
        if (!alive) return;
        if (json?.ok && json.brief) {
          setRemote({ key: requestKey, brief: json.brief });
          setRemoteSource(json.source ?? json.brief.source ?? null);
        } else if (json && !json.ok && json.reason === "insufficient-verified-evidence") {
          setBlocked({ key: requestKey });
          setRemote(null);
        }
      })
      .catch(() => {
        if (alive) setRemote(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      controller.abort();
    };
    // requestKey가 바뀌면 같은 사안이라도 근거가 달라졌다는 뜻이다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey, enough]);

  const serverBlocked = Boolean(blocked && blocked.key === requestKey);
  const insufficientEvidence = Boolean(input && (!enough || serverBlocked));

  /** 사안이 바뀐 뒤 이전 사안의 글을 한 프레임이라도 보여 주지 않는다 */
  const activeRemote =
    !insufficientEvidence && remote && remote.key === requestKey ? remote.brief : null;
  const body: WebBriefBody | null = insufficientEvidence ? null : (activeRemote ?? local);
  const shownSources = activeRemote?.sources?.length ? activeRemote.sources : sources;
  const shownSource = activeRemote?.source ?? remoteSource;

  return {
    body,
    sources: shownSources,
    loading: insufficientEvidence ? false : loading,
    hasRemote: Boolean(activeRemote),
    remoteSource: shownSource,
    aiWritten: Boolean(activeRemote && activeRemote.source !== "fallback"),
    insufficientEvidence,
    minSources: MIN_BRIEF_SOURCES,
  };
}
