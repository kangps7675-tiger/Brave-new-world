"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouteCheck } from "@/hooks/useRouteCheck";
import { usePortWatchObservations } from "@/hooks/usePortWatchObservations";
import { useRouteSignals } from "@/hooks/useRouteSignals";
import { ACTOR_LABEL, type Actor } from "@/lib/attackActor";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { PORTS, portById } from "@/lib/portCatalog";
import type { FreightIndex } from "@/lib/freightIndicesFetch";
import {
  daysAtSpeed,
  warRiskRegionsForRoute,
  type RouteOption,
  type RouteOptionId,
  type RoutePort,
  type RouteSegment,
} from "@/lib/routeCheck";
import { routeMidpoint } from "@/lib/seaRoutes";
import { setRouteStripOpen } from "@/lib/routeStripStore";
import { formatWarRiskRate, quotesForRegions, warRiskRegionLabel, type WarRiskQuote } from "@/lib/warRiskQuotes";
import { PortCombobox } from "@/components/globe/PortCombobox";
import { RouteRiskStrip } from "@/components/globe/RouteRiskStrip";
import { RouteTradeoffCard, SPEED_DEFAULT_KN, clampSpeed } from "@/components/globe/RouteTradeoffCard";
import { RoutePortWatchBadges } from "@/components/globe/RoutePortWatchBadges";

type Props = {
  lang: LabelLanguage;
  onShowRoute?: (lat: number, lng: number) => void;
  /** 하단 위험도 스트립(화면 아래 고정)을 이 창 안에서도 띄울지 — 항로 위험도 모달은 끔 */
  showBottomStrip?: boolean;
};

const STANCE = {
  avoid: { ko: "우회 검토", en: "Consider rerouting", cls: "bg-rose-600 text-white" },
  caution: { ko: "주의하며 통항", en: "Transit with caution", cls: "bg-amber-500 text-black" },
  normal: { ko: "특이 신호 없음", en: "No notable signal", cls: "bg-emerald-600 text-white" },
  nodata: { ko: "자료 없음", en: "No data", cls: "bg-slate-600 text-white" },
} as const;

const RISK_DOT: Record<RouteSegment["risk"], string> = {
  high: "bg-rose-500",
  medium: "bg-amber-400",
  low: "bg-sky-500",
  none: "bg-slate-600",
};

const PRESETS: Array<{ from: string; to: string; ko: string; en: string }> = [
  { from: "ras-tanura", to: "ulsan", ko: "라스타누라 → 울산", en: "Ras Tanura → Ulsan" },
  { from: "jebel-ali", to: "rotterdam", ko: "제벨알리 → 로테르담", en: "Jebel Ali → Rotterdam" },
  { from: "jeddah", to: "singapore", ko: "제다 → 싱가포르", en: "Jeddah → Singapore" },
];

function asRoutePort(p: (typeof PORTS)[number]): RoutePort {
  return {
    id: p.id,
    ko: p.ko,
    en: p.en,
    countryKo: p.countryKo,
    countryEn: p.countryEn,
    lat: p.lat,
    lng: p.lng,
    gateway: p.gateway,
  };
}

function stanceFor(option: RouteOption, hasData: boolean): keyof typeof STANCE {
  if (!hasData) return "nodata";
  if (option.strikes30d >= 2) return "avoid";
  if (option.strikes30d >= 1) return "caution";
  if (option.riskySegments > 0) return "caution";
  return "normal";
}

/**
 * 항로 확인 — 출발·도착 항구를 전 세계에서 검색해 고르면, 해협·운하를 따라 실제로 이어지는
 * 대표 항로를 세우고 구간별 위험도와 대안 항로를 함께 보여 준다.
 */
export function RouteCheckBlock({ lang, onShowRoute, showBottomStrip = true }: Props) {
  const en = lang === "en";
  const [from, setFrom] = useState<RoutePort | null>(null);
  const [to, setTo] = useState<RoutePort | null>(null);
  const [optionId, setOptionId] = useState<RouteOptionId>("direct");
  const [stripOpen, setStripOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [warRisk, setWarRisk] = useState<WarRiskQuote[] | null>(null);
  const [freight, setFreight] = useState<FreightIndex[] | null>(null);
  const [speedKn, setSpeedKn] = useState(SPEED_DEFAULT_KN);
  const changeSpeed = (kn: number) => setSpeedKn(Number.isFinite(kn) ? kn : SPEED_DEFAULT_KN);
  const spd = clampSpeed(speedKn);

  const { loading, brief } = useRouteCheck(from, to);
  const selected = useMemo(
    () => brief?.options.find((o) => o.id === optionId) ?? brief?.selected ?? null,
    [brief, optionId],
  );
  const portwatch = usePortWatchObservations();
  const signals = useRouteSignals(selected, stripOpen);
  const warRegions = useMemo(() => (selected ? warRiskRegionsForRoute(selected) : []), [selected]);
  const premiums = useMemo(() => quotesForRegions(warRisk ?? [], warRegions), [warRisk, warRegions]);
  const shipping = useMemo(
    () => (freight ?? []).filter((f) => ["BDRY", "ZIM", "SBLK"].includes(f.symbol)),
    [freight],
  );

  useEffect(() => setMounted(true), []);

  // 새 조회 결과가 나오면 하단 스트립을 연다 (스트립을 쓰지 않는 창에서는 그대로 둔다)
  useEffect(() => {
    if (!showBottomStrip) return;
    if (brief) setStripOpen(true);
    else setStripOpen(false);
  }, [brief, showBottomStrip]);

  useEffect(() => {
    setRouteStripOpen(showBottomStrip && stripOpen && Boolean(brief));
  }, [stripOpen, brief, showBottomStrip]);

  useEffect(() => () => setRouteStripOpen(false), []);

  // 항로가 잡히면 보험료(보도 기준)와 운임 지표를 함께 받아 온다
  useEffect(() => {
    if (!brief) return;
    let alive = true;
    void (async () => {
      const [w, f] = await Promise.all([
        fetch("/api/war-risk?days=120")
          .then((r) => (r.ok ? (r.json() as Promise<{ quotes?: WarRiskQuote[] }>) : { quotes: [] }))
          .catch(() => ({ quotes: [] as WarRiskQuote[] })),
        fetch("/api/freight-indices")
          .then((r) => (r.ok ? (r.json() as Promise<{ indices?: FreightIndex[] }>) : { indices: [] }))
          .catch(() => ({ indices: [] as FreightIndex[] })),
      ]);
      if (!alive) return;
      setWarRisk(Array.isArray(w.quotes) ? w.quotes : []);
      setFreight(Array.isArray(f.indices) ? f.indices : []);
    })();
    return () => {
      alive = false;
    };
  }, [brief]);

  const chooseOption = (id: RouteOptionId) => {
    setOptionId(id);
    const option = brief?.options.find((o) => o.id === id);
    if (option && onShowRoute) {
      const mid = routeMidpoint(option.points);
      onShowRoute(mid.lat, mid.lng);
    }
  };

  const swap = () => {
    setFrom(to);
    setTo(from);
    setOptionId("direct");
  };

  const stance = selected && brief ? STANCE[stanceFor(selected, brief.stance !== "nodata")] : null;
  const actorParts =
    brief && selected
      ? (Object.keys(brief.actors) as Actor[])
          .filter((a) => brief.actors[a] > 0)
          .map((a) => `${en ? ACTOR_LABEL[a].en : ACTOR_LABEL[a].ko} ${brief.actors[a]}`)
      : [];

  const strip =
    showBottomStrip && mounted && brief && selected && stripOpen
      ? createPortal(
          <RouteRiskStrip
            lang={lang}
            brief={brief}
            selected={selected}
            onSelectOption={chooseOption}
            onClose={() => setStripOpen(false)}
            onFlyTo={(lat, lng) => onShowRoute?.(lat, lng)}
            warRisk={warRisk}
            warRiskRegions={warRegions}
            freight={freight}
            speedKn={speedKn}
            onSpeedChange={changeSpeed}
            transits={portwatch.transits}
            portwatchLatestDate={portwatch.latestDate}
            portwatchLoaded={portwatch.loaded}
            signals={signals}
          />,
          document.body,
        )
      : null;

  return (
    <div className="border-t border-sky-300/15 pt-3" data-route-check>
      <div className="mb-1 flex items-center justify-between">
        <p className="text-micro font-semibold text-sky-200/80">{en ? "Route check" : "항로 확인"}</p>
        <span className="text-micro text-sky-100/45">
          {en ? "any port worldwide" : "전 세계 항구"}
        </span>
      </div>

      <div className="mb-1 flex flex-wrap gap-1">
        {PRESETS.map((p) => (
          <button
            key={`${p.from}-${p.to}`}
            type="button"
            onClick={() => {
              const a = portById(p.from);
              const b = portById(p.to);
              if (!a || !b) return;
              setFrom(asRoutePort(a));
              setTo(asRoutePort(b));
              setOptionId("direct");
            }}
            className="rounded-sm bg-sky-950/50 px-1.5 py-1 text-micro text-sky-100/80 hover:bg-sky-500/20"
          >
            {en ? p.en : p.ko}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1">
        <PortCombobox
          lang={lang}
          label={en ? "From port" : "출발 항구"}
          placeholder={en ? "From port" : "출발 항구 검색"}
          value={from}
          onSelect={(p) => {
            setFrom(p);
            setOptionId("direct");
          }}
        />
        <button
          type="button"
          onClick={swap}
          aria-label={en ? "Swap ports" : "출발·도착 바꾸기"}
          className="shrink-0 rounded px-1 py-1 text-micro text-sky-100/70 hover:bg-sky-500/20"
        >
          ⇄
        </button>
        <PortCombobox
          lang={lang}
          label={en ? "To port" : "도착 항구"}
          placeholder={en ? "To port" : "도착 항구 검색"}
          value={to}
          onSelect={(p) => {
            setTo(p);
            setOptionId("direct");
          }}
        />
      </div>

      {from && to && from.id === to.id && !from.custom ? (
        <p className="mt-1 text-micro text-sky-100/60">
          {en ? "Pick two different ports." : "서로 다른 항구를 고르세요."}
        </p>
      ) : null}
      {loading ? <p className="mt-1 text-micro text-sky-100/60">{en ? "Checking…" : "확인 중…"}</p> : null}
      {from && to && !loading && !brief && from.id !== to.id ? (
        <p className="mt-1 text-micro text-amber-200/80">
          {en ? "This pair has no sea route in the data." : "이 조합은 자료상 바다 항로를 이을 수 없습니다."}
        </p>
      ) : null}

      {brief && selected && stance ? (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-sm px-2 py-1 text-caption font-bold ${stance.cls}`}>
              {en ? stance.en : stance.ko}
            </span>
            <span className="text-micro text-sky-100/70">
              {en
                ? `~${selected.lengthNm.toLocaleString()} nm · ~${daysAtSpeed(selected.lengthNm, spd).toFixed(1)} days at ${spd} kn`
                : `약 ${selected.lengthNm.toLocaleString()}해리 · ${spd}노트로 약 ${daysAtSpeed(selected.lengthNm, spd).toFixed(1)}일`}
            </span>
          </div>

          <RoutePortWatchBadges
            lang={lang}
            nodeIds={selected.nodeIds}
            transits={portwatch.transits}
            latestDate={portwatch.latestDate}
            loaded={portwatch.loaded}
          />

          <p className="text-meta text-sky-50/95">
            {en
              ? `Last 30 days: ${selected.strikes30d} attack/boarding/hijack (prev 30 days: ${selected.strikesPrev30d})`
              : `최근 30일 피격·나포·승선 ${selected.strikes30d}건 (직전 30일 ${selected.strikesPrev30d}건)`}
            {actorParts.length ? ` · ${en ? "actors" : "주체"}: ${actorParts.join(" · ")}` : ""}
          </p>

          {warRisk !== null || freight !== null ? (
            <div className="space-y-1 rounded-sm bg-sky-950/45 px-2 py-1">
              {premiums.length > 0 ? (
                <div>
                  <p className="text-micro font-semibold text-sky-200/80">
                    {en ? "Premium reports · source links" : "보험료 보도 원문"}
                  </p>
                  <ul className="space-y-0.5">
                    {premiums.map((q) => (
                      <li key={q.id} className="text-micro text-sky-100/85">
                        <span className="font-medium">{warRiskRegionLabel(q.region, en)}</span>{" "}
                        <span className="text-amber-100">
                          {q.ratePrevPct !== null ? (
                            <span className="text-sky-100/50">{q.ratePrevPct}% → </span>
                          ) : null}
                          {formatWarRiskRate(q)}
                        </span>
                        {q.direction ? (
                          <span
                            className={
                              q.direction === "up"
                                ? "text-rose-300"
                                : q.direction === "down"
                                  ? "text-emerald-300"
                                  : "text-slate-300"
                            }
                          >
                            {q.direction === "up" ? " ▲" : q.direction === "down" ? " ▼" : " ■"}
                          </span>
                        ) : null}
                        <a
                          href={q.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-1 underline decoration-sky-300/40 underline-offset-2 hover:text-sky-50"
                          title={q.outlet ?? "news"}
                        >
                          {(q.headline || q.outlet || (en ? "source" : "출처")).slice(0, 70)}
                        </a>
                        {q.publishedAt ? (
                          <span className="ml-1 text-sky-100/45">{q.publishedAt.slice(5, 10)}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-0.5 text-micro text-sky-100/45">
                    {en
                      ? "Figures are quoted from news reports, not an official market rate."
                      : "기사에 실린 수치입니다. 공식 시세가 아니고 실제 견적은 선박·선주마다 다릅니다."}
                  </p>
                </div>
              ) : warRisk !== null ? (
                <p className="text-micro text-sky-100/55">
                  {en
                    ? "No premium figure was reported for the waters this route crosses."
                    : "이 항로가 지나는 해역의 보험료 보도가 최근 120일 안에 없습니다."}
                </p>
              ) : null}
              {freight !== null && shipping.length === 0 ? (
                <p className="text-micro text-sky-100/55">
                  {en ? "Freight proxy quotes are unavailable right now." : "해상운임 지표를 지금 불러오지 못했습니다."}
                </p>
              ) : null}
              {shipping.length > 0 ? (
                <div>
                  <p className="text-micro font-semibold text-sky-200/80">
                    {en ? "Freight proxies" : "해상운임 지표"}
                  </p>
                  <p className="flex flex-wrap gap-1 text-micro text-sky-100/85">
                    {shipping.map((f) => (
                      <span key={f.symbol} className="rounded-sm bg-sky-500/15 px-1.5 py-0.5">
                        {f.symbol} {f.value ? f.value.toFixed(2) : "—"}
                        <span
                          className={
                            f.changePercent > 0
                              ? "ml-1 text-rose-300"
                              : f.changePercent < 0
                                ? "ml-1 text-emerald-300"
                                : "ml-1 text-slate-300"
                          }
                        >
                          {f.changePercent > 0 ? "▲" : f.changePercent < 0 ? "▼" : "■"}
                          {Math.abs(f.changePercent).toFixed(1)}%
                        </span>
                      </span>
                    ))}
                  </p>
                  <p className="mt-0.5 text-micro text-sky-100/45">
                    {en
                      ? "BDRY·ZIM·SBLK are listed proxies, not spot container/tanker rates."
                      : "BDRY·ZIM·SBLK는 상장 지표/선사 주가입니다. 스팟 운임($/TEU)이 아닙니다."}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          <RouteTradeoffCard
            lang={lang}
            options={brief.options}
            selectedId={selected.id}
            speedKn={speedKn}
            onSpeedChange={changeSpeed}
            warRisk={warRisk}
          />

          {selected.via.length > 0 ? (
            <p className="flex flex-wrap gap-1 text-micro text-sky-100/80">
              <span className="text-sky-200/70">{en ? "via" : "경유"}</span>
              {selected.via.map((v) => (
                <span key={v.id} className="rounded-sm bg-sky-500/15 px-1.5 py-0.5">
                  {en ? v.en : v.ko}
                </span>
              ))}
            </p>
          ) : null}

          {brief.options.length > 1 ? (
            <div className="grid grid-cols-1 gap-1">
              {brief.options.map((o) => {
                const on = o.id === selected.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => chooseOption(o.id)}
                    aria-pressed={on}
                    className={`rounded-sm border px-2 py-1 text-left text-micro ${
                      on
                        ? "border-sky-300/60 bg-sky-500/20 text-sky-50"
                        : "border-sky-300/20 bg-sky-950/40 text-sky-100/80 hover:bg-sky-500/10"
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{en ? o.en : o.ko}</span>
                      <span className="shrink-0 text-sky-100/70">
                        {o.lengthNm.toLocaleString()}nm · {en ? `${daysAtSpeed(o.lengthNm, spd).toFixed(1)} d` : `${daysAtSpeed(o.lengthNm, spd).toFixed(1)}일`}
                        {o.extraNm > 0 ? (
                          <span className="text-amber-200/80">
                            {" "}
                            (+{o.extraNm.toLocaleString()}nm, +
                            {Math.max(0, Math.round((daysAtSpeed(o.lengthNm, spd) - daysAtSpeed(brief.options[0]!.lengthNm, spd)) * 10) / 10).toFixed(1)}
                            {en ? " d" : "일"})
                          </span>
                        ) : null}
                      </span>
                    </span>
                    <span className="mt-0.5 flex flex-wrap gap-x-2 text-micro text-sky-100/60">
                      <span>{en ? `30d strikes ${o.strikes30d}` : `30일 피격 ${o.strikes30d}`}</span>
                      <span>{en ? `risky segments ${o.riskySegments}` : `위험 구간 ${o.riskySegments}`}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {selected.noteKo || selected.noteEn ? (
            <p className="rounded-sm bg-amber-500/10 px-2 py-1 text-micro text-amber-100/85">
              {en ? selected.noteEn ?? selected.noteKo : selected.noteKo ?? selected.noteEn}
            </p>
          ) : null}

          <div>
            <p className="mb-1 flex items-center justify-between text-micro font-semibold text-sky-200/80">
              <span>{en ? "Segments" : "구간별 위험"}</span>
              {showBottomStrip ? (
                <button
                  type="button"
                  onClick={() => setStripOpen(true)}
                  className="rounded-sm bg-sky-500/20 px-1.5 py-0.5 text-micro font-normal text-sky-100/85 hover:bg-sky-500/30"
                >
                  {en ? "Open bottom graph" : "하단 그래프 열기"}
                </button>
              ) : null}
            </p>
            <ul className="space-y-0.5">
              {selected.segments.map((s) => {
                const mid = routeMidpoint(s.points);
                const body = (
                  <>
                    <i className={`h-2 w-2 shrink-0 rounded-full ${RISK_DOT[s.risk]}`} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{en ? s.en : s.ko}</span>
                    <span className="shrink-0 text-sky-100/55">{s.lengthNm.toLocaleString()}nm</span>
                    {s.strikes30d > 0 ? (
                      <span className="shrink-0 rounded-sm bg-rose-600/30 px-1 text-rose-100">
                        {en ? `${s.strikes30d} strikes` : `피격 ${s.strikes30d}`}
                      </span>
                    ) : null}
                    {s.warnings > 0 ? (
                      <span className="shrink-0 rounded-sm bg-amber-500/20 px-1 text-amber-100">
                        {en ? `${s.warnings} warn` : `경보 ${s.warnings}`}
                      </span>
                    ) : null}
                  </>
                );
                const rowClass = "flex w-full items-center gap-1.5 rounded-sm px-1 py-0.5 text-left text-micro text-sky-100/85";
                return (
                  <li key={s.id}>
                    {onShowRoute ? (
                      <button
                        type="button"
                        onClick={() => onShowRoute(mid.lat, mid.lng)}
                        className={`${rowClass} hover:bg-sky-500/10`}
                      >
                        {body}
                      </button>
                    ) : (
                      <div className={rowClass}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {brief.recent.length > 0 ? (
            <ul className="space-y-1">
              {brief.recent.slice(0, 4).map((r) => (
                <li
                  key={r.id}
                  className="rounded-sm bg-sky-950/50 px-2 py-1 text-micro text-sky-100/90"
                  title={r.evidence}
                >
                  {(r.at ?? "").slice(5, 10)} · {r.type}
                  {r.vesselType ? ` · ${r.vesselType}` : ""} ·{" "}
                  {en ? `${r.distanceNm} nm off route` : `항로에서 ${r.distanceNm}해리`} ·{" "}
                  <span className="font-semibold">{en ? ACTOR_LABEL[r.actor].en : ACTOR_LABEL[r.actor].ko}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-micro text-sky-100/70">
              {en ? "No incidents within the route buffer in the data." : "항로 근처에 자료상 사건이 없습니다."}
            </p>
          )}

          {brief.warningList.length > 0 ? (
            <div>
              <p className="text-micro font-semibold text-sky-200/80">
                {en ? "Navigation warnings nearby" : "근처 항행경보"}
                {!brief.warningsFresh ? (
                  <span className="ml-1 font-normal text-amber-200/75">
                    {en ? "(stale, reference only)" : "(갱신 지연, 참고용)"}
                  </span>
                ) : null}
              </p>
              <ul className="list-disc space-y-0.5 pl-4 text-micro text-sky-100/80">
                {brief.warningList.slice(0, 4).map((w) => (
                  <li key={w.id}>
                    {w.areaHint ? `${w.areaHint} · ` : ""}
                    {w.text}
                  </li>
                ))}
              </ul>
              {brief.warningAsOf ? (
                <p className="mt-0.5 text-micro text-sky-100/45">
                  {en
                    ? `Newest warning in data: ${brief.warningAsOf.slice(0, 10)}`
                    : `자료상 가장 최근 경보: ${brief.warningAsOf.slice(0, 10)}`}
                </p>
              ) : null}
            </div>
          ) : null}

          {onShowRoute ? (
            <div className="flex gap-1">
              <button
                type="button"
                className="rounded-sm bg-sky-500/25 px-2 py-1 text-micro"
                onClick={() => {
                  const mid = routeMidpoint(selected.points);
                  onShowRoute(mid.lat, mid.lng);
                }}
              >
                {en ? "Center map on route" : "지도를 항로 가운데로"}
              </button>
            </div>
          ) : null}

          <ul className="list-disc space-y-0.5 pl-4 text-micro leading-snug text-sky-100/55">
            {brief.limits.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {strip}
    </div>
  );
}
