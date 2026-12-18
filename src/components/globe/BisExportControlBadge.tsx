"use client";

import type { BisExportControlSignal } from "@/lib/bisExportControl";

// 양피지 사건 파일(ParchmentDossier)과 같은 인주색
const STAMP_RED = "#8E2A20";

/**
 * BIS(상무부 산업안보국) 수출통제 문서 표시.
 * Entity List 등재·수정 건이면 뒤에 Entity List를 덧붙인다.
 */
export function bisExportControlLabel(signal: BisExportControlSignal, en: boolean): string {
  if (en) return signal.entityList ? "BIS EXPORT CONTROL · ENTITY LIST" : "BIS EXPORT CONTROL";
  return signal.entityList ? "BIS 수출통제 · Entity List" : "BIS 수출통제";
}

export function BisExportControlBadge({
  signal,
  en,
  className = "",
}: {
  signal: BisExportControlSignal;
  en: boolean;
  className?: string;
}) {
  if (!signal.matched) return null;
  return (
    <span
      className={`inline-block shrink-0 border px-1 font-mono text-micro font-bold uppercase leading-tight tracking-[0.04em] ${className}`.trim()}
      style={{ borderColor: STAMP_RED, color: STAMP_RED }}
      data-bis-export-control-badge={signal.entityList ? "entity-list" : "export-control"}
    >
      {bisExportControlLabel(signal, en)}
    </span>
  );
}
