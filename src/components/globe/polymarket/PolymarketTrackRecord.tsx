"use client";

import { useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatProbabilityPercent } from "@/lib/polymarket/format";
import {
  TRACK_HORIZONS,
  checkpointText,
  formatPp,
  heldShareText,
  statusLabel,
  tallyText,
  verdictLabel,
  type TrackHorizonHours,
  type VerdictKind,
} from "@/lib/polymarket/trackRecord";
import type {
  PolymarketTrackCheckpoint,
  PolymarketTrackHorizonSummary,
  PolymarketTrackRecordPayload,
  PolymarketTrackRecordRow,
} from "@/lib/polymarket/types";
import { PM_ALERT, PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_OK, PM_PAPER, PM_PAPER_SOFT, PM_RULE, PM_WARN } from "@/components/globe/polymarket/paper";

/**
 * 적중 기록표 — 지난 알림의 판정이 24시간·7일 뒤에도 남았는지.
 *
 * 알림 카드가 «보도 확인 / 큰손 단독 / 원인 미확인»이라고 적은 그 순간의 확률을 남기고,
 * 때가 지난 뒤 Polymarket 시계열에서 그 시각의 값을 다시 읽어 채운다.
 * 아직 때가 안 됐으면 «대기 중», 값을 못 읽었으면 «미확인»이다. 어느 쪽도 적중으로 세지 않는다.
 *
 * 읽기 전용이다. 매매를 권하지 않고, 확률이 어디로 갔는지만 적는다.
 */

function kindTone(kind: VerdictKind): string {
  if (kind === "news") return PM_OK;
  if (kind === "whale") return PM_WARN;
  return PM_FAINT;
}

function localTime(epochSec: number, en: boolean): string {
  return new Date(epochSec * 1000).toLocaleString(en ? "en-GB" : "ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function checkpointOf(row: PolymarketTrackRecordRow, horizonHours: number): PolymarketTrackCheckpoint | null {
  return row.checkpoints.find((cp) => cp.horizonHours === horizonHours) ?? null;
}

function horizonSummary(
  data: PolymarketTrackRecordPayload,
  horizonHours: number,
): PolymarketTrackHorizonSummary | null {
  return data.summary.find((entry) => entry.horizonHours === horizonHours) ?? null;
}

export function PolymarketTrackRecord({ lang }: { lang: LabelLanguage }) {
  const en = lang === "en";
  const [horizon, setHorizon] = useState<TrackHorizonHours>(TRACK_HORIZONS[0]);
  const [data, setData] = useState<PolymarketTrackRecordPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setFailed(false);
    fetch("/api/polymarket/track-record?limit=40", { cache: "no-store" })
      .then((res) => res.json() as Promise<PolymarketTrackRecordPayload>)
      .then((payload) => {
        if (!alive) return;
        setData(payload && typeof payload === "object" ? payload : null);
        setFailed(!payload || payload.ok !== true);
      })
      .catch(() => {
        if (!alive) return;
        setData(null);
        setFailed(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const summary = data ? horizonSummary(data, horizon) : null;

  return (
    <div className="border-b px-2 py-1.5" style={{ borderColor: PM_RULE, background: PM_PAPER_SOFT }} data-pm-track-record>
      <div className="flex flex-wrap items-center gap-1">
        <span className="font-mono text-micro uppercase tracking-[0.1em]" style={{ color: PM_FAINT }}>
          {en ? "Verdict track record" : "판정 적중 기록"}
        </span>
        <span className="mx-1 h-3 w-[1px]" style={{ background: PM_RULE }} aria-hidden />
        {TRACK_HORIZONS.map((hours) => {
          const on = hours === horizon;
          return (
            <button
              key={hours}
              type="button"
              onClick={() => setHorizon(hours)}
              aria-pressed={on}
              className="border px-1.5 py-0.5 font-mono text-micro"
              style={on ? { borderColor: PM_INK, background: PM_INK, color: PM_PAPER } : { borderColor: PM_RULE, color: PM_MUTED }}
              data-pm-track-horizon={hours}
            >
              {hours === 24 ? (en ? "24h" : "24시간") : en ? "7d" : "7일"}
            </button>
          );
        })}
        <span className="ml-auto font-mono text-micro" style={{ color: PM_FAINT }}>
          {loading
            ? en
              ? "reading…"
              : "읽는 중…"
            : data?.ok
              ? en
                ? `${data.rows.length} alerts`
                : `${data.rows.length}건`
              : ""}
        </span>
      </div>

      {loading ? (
        <p className="mt-1 text-micro" style={{ color: PM_MUTED }}>
          {en ? "Reading past verdicts…" : "지난 판정을 읽는 중…"}
        </p>
      ) : failed || !data ? (
        <p className="mt-1 text-micro" style={{ color: PM_MUTED }}>
          {en
            ? "The track record could not be loaded. This is not the same as «no alerts yet»."
            : "적중 기록을 받지 못했습니다. 「알림 없음」과는 다릅니다."}
        </p>
      ) : data.rows.length === 0 ? (
        <p className="mt-1 text-micro" style={{ color: PM_MUTED }}>
          {en
            ? "Nothing yet. A row appears when a spike alert fires and its 24h check falls due later."
            : "아직 기록이 없습니다. 급변 알림이 울리면 한 줄이 생기고, 24시간이 지난 뒤에 채점됩니다."}
        </p>
      ) : (
        <>
          {summary ? (
            <div className="mt-1" data-pm-track-summary>
              <p className="text-micro" style={{ color: PM_BODY }}>
                {tallyText(summary.overall, lang)}
                {heldShareText(summary.overall, lang) ? ` · ${heldShareText(summary.overall, lang)}` : ""}
              </p>
              <p className="mt-0.5 flex flex-wrap gap-x-2 font-mono text-micro" style={{ color: PM_FAINT }}>
                {(["news", "whale", "unknown"] as const).map((kind) => {
                  const tally = summary.byKind[kind];
                  return (
                    <span key={kind} style={{ color: kindTone(kind) }}>
                      {verdictLabel(kind, lang)} {tally.held + tally.resolved}/{tally.decided}
                    </span>
                  );
                })}
              </p>
            </div>
          ) : null}

          <ul className="mt-1 divide-y" style={{ borderColor: PM_RULE }}>
            {data.rows.map((row) => {
              const cp = checkpointOf(row, horizon);
              const text = cp
                ? checkpointText(
                    {
                      status: cp.status,
                      deltaPp: cp.deltaPp,
                      pAt: cp.pAt,
                      resolvedOutcome: cp.resolvedOutcome,
                      note: cp.note,
                    },
                    lang,
                    Math.max(0, cp.checkpointAt * 1000 - now),
                  )
                : statusLabel("unknown", lang);
              return (
                <li key={row.id} className="py-1" data-pm-track-row={cp?.status ?? "unknown"}>
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-mono text-micro" style={{ color: kindTone(row.verdictKind) }}>
                      {verdictLabel(row.verdictKind, lang)}
                    </span>
                    <span className="font-mono text-micro" style={{ color: PM_MUTED }}>
                      {localTime(row.spikeAt, en)}
                    </span>
                    <span className="font-mono text-micro" style={{ color: PM_INK }}>
                      {formatProbabilityPercent(row.pFrom)} → {formatProbabilityPercent(row.pTo)}
                    </span>
                    <span
                      className="font-mono text-micro"
                      style={{ color: row.deltaPp > 0 ? PM_OK : PM_ALERT }}
                    >
                      {formatPp(row.deltaPp)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    {row.url ? (
                      <a
                        href={row.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 flex-1 truncate text-micro underline-offset-2 hover:underline"
                        style={{ color: PM_BODY }}
                        title={row.question}
                      >
                        {row.question} ↗
                      </a>
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-micro" style={{ color: PM_BODY }} title={row.question}>
                        {row.question}
                      </span>
                    )}
                    <span
                      className="shrink-0 font-mono text-micro"
                      style={{ color: cp?.status === "held" || cp?.status === "resolved" ? PM_OK : PM_MUTED }}
                    >
                      {text}
                    </span>
                  </div>
                  {cp?.priceAt ? (
                    <p className="mt-0.5 font-mono text-micro" style={{ color: PM_FAINT }}>
                      {en ? "price read at " : "값을 읽은 시각 "}
                      {localTime(cp.priceAt, en)}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <p className="mt-1 font-mono text-micro leading-snug" style={{ color: PM_FAINT }}>
        {en
          ? "Each alert is recorded with the price at that moment. After 24h and 7d the price at that hour is read again from Polymarket's public history. Waiting and unconfirmed rows are not counted as hits."
          : "알림이 울린 순간의 확률을 적어 두고, 24시간·7일이 지나면 Polymarket 공개 시계열에서 그 시각의 값을 다시 읽어 채웁니다. 대기 중·미확인은 적중으로 세지 않습니다."}
      </p>
      <p className="mt-0.5 font-mono text-micro leading-snug" style={{ color: PM_FAINT }}>
        {en
          ? "Read only. This is not a call to trade; it only says where the probability went."
          : "읽기 전용입니다. 매매를 권하지 않고 확률이 어디로 갔는지만 적습니다."}
      </p>
    </div>
  );
}
