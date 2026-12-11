"use client";

import { useEffect, useState } from "react";
import { readLastVisit, writeLastVisit } from "@/lib/mobileApp/lastVisit";
import {
  readVerdictSnapshot,
  writeVerdictSnapshot,
  type SituationCase,
} from "@/lib/intel/situationSummary";
import type { FlashVerdict } from "@/lib/news/flashVerdict";

/**
 * 「지난 확인」 기준선 — 이 열람(페이지 로드) 동안 하나로 고정한다.
 *
 * 화면을 열 때 지난 방문 시각과 그때 본 사건별 판정을 읽고, 화면을 떠날 때 지금 것으로 바꿔 적는다.
 * 그래서 보는 동안에는 「지난 확인 이후」 숫자가 흔들리지 않고, 다음에 열면 새 기준으로 센다.
 * 저장은 이 기기 안에만 한다.
 */

type Session = { baseline: number | null; verdicts: Record<string, FlashVerdict> | null };

let session: Session | undefined;
let latestRows: readonly Pick<SituationCase, "id" | "verdict" | "at">[] = [];

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function ensureSession(): Session {
  if (session) return session;
  session = { baseline: readLastVisit(storage()), verdicts: readVerdictSnapshot(storage()) };
  const stamp = () => {
    writeLastVisit(storage(), Date.now());
    if (latestRows.length > 0) writeVerdictSnapshot(storage(), latestRows);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") stamp();
  });
  window.addEventListener("pagehide", stamp);
  // 첫 방문은 기준선이 없으니 지금으로 한 번 적어 둔다 — 다음 방문부터 센다
  if (session.baseline === null) writeLastVisit(storage(), Date.now());
  return session;
}

/** 화면을 떠날 때 적어 둘 사건 판정 — 가장 최근에 계산한 목록으로 바꿔 둔다 */
export function rememberVerdicts(rows: readonly Pick<SituationCase, "id" | "verdict" | "at">[]): void {
  latestRows = rows;
}

/** 이번 열람의 기준선. 첫 렌더(서버)에서는 undefined */
export function useVisitBaseline(): Session | undefined {
  const [value, setValue] = useState<Session | undefined>(undefined);
  useEffect(() => {
    setValue(ensureSession());
  }, []);
  return value;
}
