"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  PRECONFLICT_AXES,
  preConflictAxisDef,
  preConflictStateLabel,
  type PreConflictAxisResult,
  type PreConflictAxisState,
  type PreConflictRadar as PreConflictRadarData,
  type PreConflictRadarRow,
} from "@/lib/preConflictConvergence";

const TERM = {
  panel: "#0f172a",
  line: "#334155",
  amber: "#f59e0b",
  cyan: "#22d3ee",
  red: "#f87171",
  green: "#34d399",
  slate: "#94a3b8",
} as const;

const STATE_COLOR: Record<PreConflictAxisState, string> = {
  active: TERM.red,
  clear: TERM.green,
  unknown: TERM.slate,
};

const FOCUSABLE_BTN =
  "inline-flex items-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 py-1 font-mono text-micro text-cv-termText transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber";

function evidenceTime(at: string | null): string | null {
  if (!at) return null;
  const trimmed = at.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  if (Number.isFinite(ms)) {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}Z`;
  }
  return /^\d{4}-\d{2}-\d{2}/.test(trimmed) ? trimmed.slice(5, 10) : trimmed.slice(0, 16);
}

export type PreConflictRadarProps = {
  radar: PreConflictRadarData;
  lang: LabelLanguage;
  loading?: boolean;
  onFlyTo?: (lat: number, lng: number, altitude?: number) => void;
};

function AxisRow({ en, axis }: { en: boolean; axis: PreConflictAxisResult }) {
  const def = preConflictAxisDef(axis.id);
  const color = STATE_COLOR[axis.state];
  return (
    <li
      data-preconf-axis={axis.id}
      data-preconf-axis-state={axis.state}
      className="border-b border-cv-termLine py-1.5 last:border-b-0"
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span
          className="inline-flex shrink-0 items-center gap-1 font-mono text-micro font-semibold leading-none"
          style={{ color }}
        >
          <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: color }} />
          {preConflictStateLabel(axis.state, en ? "en" : "ko")}
        </span>
        <span className="text-micro font-semibold text-cv-termText">{en ? def.labelEn : def.labelKo}</span>
        <span className="font-mono text-micro text-cv-termText2">{en ? axis.detailEn : axis.detailKo}</span>
      </div>
      {axis.evidence.length > 0 ? (
        <ul className="mt-1 space-y-1 pl-2">
          {axis.evidence.map((ev, i) => {
            const when = evidenceTime(ev.at);
            const label = en ? ev.labelEn : ev.labelKo;
            return (
              <li key={i} data-preconf-evidence={ev.source} className="text-micro leading-snug text-cv-termText2">
                <span className="font-mono text-micro text-cv-termMuted">
                  [{ev.source}
                  {when ? ` · ${when}` : ""}]{" "}
                </span>
                {ev.url ? (
                  <a
                    href={ev.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-1 underline-offset-2 hover:text-cv-amberText"
                  >
                    {label} ↗
                  </a>
                ) : (
                  <span>{label}</span>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </li>
  );
}

function RadarRow({
  row,
  rank,
  en,
  open,
  onFlyTo,
}: {
  row: PreConflictRadarRow;
  rank: number;
  en: boolean;
  open: boolean;
  onFlyTo?: (lat: number, lng: number, altitude?: number) => void;
}) {
  const countLabel = en
    ? `${row.activeCount}/6 on${row.unknownCount > 0 ? ` · ${row.unknownCount} unavailable` : ""}`
    : `${row.activeCount}/6 활성${row.unknownCount > 0 ? ` · 확인 불가 ${row.unknownCount}` : ""}`;
  return (
    <li>
      <details
        data-preconf-row={row.id}
        data-preconf-active={row.activeCount}
        data-preconf-unknown={row.unknownCount}
        open={open}
        className="group rounded-[2px] border border-cv-termLine bg-cv-termPanel"
      >
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-2 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber [&::-webkit-details-marker]:hidden">
          <span className="font-mono text-micro tabular-nums text-cv-termMuted">{String(rank).padStart(2, "0")}</span>
          <span className="text-micro font-semibold text-cv-termText">{en ? row.nameEn : row.nameKo}</span>
          <span className="min-w-0 truncate font-mono text-micro text-cv-termMuted">{en ? row.placeEn : row.placeKo}</span>
          <span className="ml-auto flex items-center gap-1.5">
            <span className="flex items-center gap-0.5" aria-hidden>
              {PRECONFLICT_AXES.map((a) => {
                const state = row.axes.find((x) => x.id === a.id)?.state ?? "unknown";
                return (
                  <span
                    key={a.id}
                    data-preconf-dot={a.id}
                    data-preconf-dot-state={state}
                    title={`${en ? a.labelEn : a.labelKo} · ${preConflictStateLabel(state, en ? "en" : "ko")}`}
                    className="inline-block h-2 w-2 rounded-[1px] border"
                    style={
                      state === "active"
                        ? { borderColor: TERM.red, background: TERM.red }
                        : state === "clear"
                          ? { borderColor: TERM.line, background: "rgba(52,211,153,0.25)" }
                          : { borderColor: TERM.slate, background: "transparent" }
                    }
                  />
                );
              })}
            </span>
            <span
              data-preconf-count={row.id}
              className="rounded-[2px] border border-cv-termLine px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
              style={{ color: row.activeCount > 0 ? TERM.red : TERM.slate }}
            >
              {countLabel}
            </span>
          </span>
        </summary>
        <div className="border-t border-cv-termLine bg-cv-termBg px-2.5 py-2">
          <ul className="space-y-0">
            {row.axes.map((axis) => (
              <AxisRow key={axis.id} en={en} axis={axis} />
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-micro text-cv-termMuted">
              {row.lat.toFixed(2)}°, {row.lng.toFixed(2)}°
            </span>
            {onFlyTo ? (
              <button
                type="button"
                data-preconf-flyto={row.id}
                onClick={() => onFlyTo(row.lat, row.lng, 0.55)}
                className={FOCUSABLE_BTN}
              >
                {en ? "Show on globe" : "지구본에서 보기"}
              </button>
            ) : null}
          </div>
        </div>
      </details>
    </li>
  );
}

export function PreConflictRadar({ radar, lang, loading = false, onFlyTo }: PreConflictRadarProps) {
  const en = lang === "en";
  const rows = radar.rows;
  const topActive = rows.some((r) => r.activeCount > 0);

  return (
    <section data-preconf-radar className="rounded-[2px] border border-cv-termLine bg-cv-termBg p-3">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 className="font-mono text-caption font-semibold uppercase tracking-[0.06em]" style={{ color: TERM.amber }}>
          {en ? "Pre-Conflict Convergence Radar" : "화약고 동시 징후 레이더"}
        </h3>
        <span className="font-mono text-micro text-cv-termMuted">
          {en ? `${rows.length} latent flashpoints · simultaneous observed signals` : `미발화 잠재 화약고 ${rows.length}곳 · 실측 신호 동시 점등`}
        </span>
        <span className="ml-auto font-mono text-micro text-cv-termMuted" data-preconf-sort-note>
          {loading
            ? en
              ? "Loading signals…"
              : "자료 받는 중…"
            : en
              ? "Sorted by count of active axes"
              : "활성 축이 많은 순서"}
        </span>
      </div>
      <p className="mt-1 font-mono text-micro leading-relaxed text-cv-termText2" data-preconf-disclaimer>
        {en
          ? `Not a probability score. Counts how many of six observed signal axes are on at the same time within the last ${radar.windowHours} hours. Axes with no data are shown as unavailable, not as zero.`
          : `예측 점수가 아닙니다. 최근 ${radar.windowHours}시간 안에 실제로 관측된 신호 6개 축 가운데 몇 개가 동시에 켜졌는지만 셉니다. 받지 못한 축은 0이 아니라 확인 불가로 따로 적습니다.`}
      </p>
      {!topActive && !loading ? (
        <p className="mt-1.5 font-mono text-micro leading-relaxed text-cv-termMuted" data-preconf-empty>
          {en
            ? "No flashpoint has an active observed signal right now. Rows still show which axes are unavailable."
            : "지금은 활성으로 잡힌 축이 있는 화약고가 없습니다. 줄마다 어느 축이 확인 불가인지 그대로 적습니다."}
        </p>
      ) : null}
      <ul className="mt-2 space-y-1.5" data-preconf-rows>
        {rows.map((row, i) => (
          <RadarRow
            key={row.id}
            row={row}
            rank={i + 1}
            en={en}
            open={i === 0 && row.activeCount > 0}
            onFlyTo={onFlyTo}
          />
        ))}
      </ul>
      <p className="mt-2 font-mono text-micro leading-relaxed text-cv-termMuted" data-preconf-sources>
        {en
          ? "Sources: ADS-B (adsb.lol · ADSBexchange) · GPSJam.org · JHOD/NGA NAVAREA · exercise notices · RIPE NCC RIPEstat (non-commercial) · USGS · NASA FIRMS · Polymarket/Kalshi · FAA TFR · Tier 1 reports. Live snapshots are counted as they are now; reports use the last 48 hours and market moves the last 24 hours. The NOTAM feed covers US FAA airspace only."
          : "출처: ADS-B(adsb.lol · ADSBexchange) · GPSJam.org · JHOD·NGA NAVAREA · 훈련 공시 · RIPE NCC RIPEstat(비상업) · USGS · NASA FIRMS · Polymarket·Kalshi · FAA TFR · Tier 1 보도. 항적·GPS·BGP·훈련·NAVAREA는 지금 스냅숏 그대로, 보도는 최근 48시간, 시장 변동은 24시간을 셉니다. NOTAM 피드는 미국 FAA 공역만 다룹니다."}
      </p>
    </section>
  );
}

export default PreConflictRadar;
