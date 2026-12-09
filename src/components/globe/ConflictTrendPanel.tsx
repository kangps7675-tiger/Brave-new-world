"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  DESK_HAIRLINE,
  DESK_LABEL,
  DESK_NUM,
  DeskPanelHeader,
} from "@/components/globe/desk/DeskPanel";
import { TrendChart } from "@/components/globe/trend/TrendChart";
import { TrendBars } from "@/components/globe/trend/TrendBars";
import { DroneTrendView } from "@/components/globe/trend/DroneTrendView";
import type { TrendPayload, TrendSeries, TrendScopeId } from "@/lib/conflictTrends";
import { seriesById } from "@/lib/conflictTrends";
import type { DroneNight, DroneSummary } from "@/lib/droneAttacks";
import type { DroneWarPayload } from "@/lib/droneWarStats";
import type { CountryStat, MonthStat } from "@/lib/ucdpMonthly";
import { decadeLabel, type DecadeStat, type YearStat } from "@/lib/ucdpAnnual";

type Tab = "live" | "monthly" | "drone";

type MonthlyPayload = {
  available: boolean;
  reason?: string;
  source?: { dataset: string; versions?: string[]; version?: string; from: string; to: string };
  months?: MonthStat[];
  peakMonth?: MonthStat | null;
  totals?: { events: number; deaths: number };
  latestMonth?: string | null;
  topCountries?: CountryStat[];
  countriesByMonth?: Record<string, CountryStat[]>;
  partial?: boolean;
  failedMonths?: string[];
  fetchedAt?: string;
};

type DronePayload = {
  mapa: {
    available: boolean;
    reason?: string;
    nights: DroneNight[];
    summary: DroneSummary | null;
  };
  global:
    | { kind: "ok"; days: Array<{ day: string; events: number }>; total: number }
    | { kind: "payment"; status: number }
    | { kind: "unavailable"; status: number | null; reason: string };
  war: DroneWarPayload | null;
};

const SCOPE_ORDER: TrendScopeId[] = ["world", "fronts", "local"];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function num(n: number): string {
  return n.toLocaleString("ko-KR");
}

function md(day: string): string {
  return day.slice(5).replace("-", "/");
}

function pct(n: number): string {
  return `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;
}

/**
 * 우측 도크 '충돌 추세' — 세 갈래 통계.
 *
 *  실시간(GDELT)   : 최근 30일 뉴스에서 충돌 보도가 차지한 비중. 오늘·어제 흐름.
 *  월간(UCDP)      : 실제로 확인된 교전 사건과 사망자. 매달 21일 전월분까지.
 *  드론            : 개전일(2022-02-24)부터의 발사·격추를 년·월·일·시간으로. 두 모드로 나눈다.
 *
 * 실시간은 GDELT가 IP당 5초에 1회만 받아 주므로 scope를 전 세계 → 전선 → 국지전
 * 순서로 나눠 부르고, 응답에 남은 수가 있으면 잠시 뒤 한 번 더 부른다.
 */
export function ConflictTrendPanel({
  lang,
  compact = false,
  flush = false,
}: {
  lang: LabelLanguage;
  compact?: boolean;
  flush?: boolean;
}) {
  const en = lang === "en";
  const [tab, setTab] = useState<Tab>("live");

  const [world, setWorld] = useState<TrendSeries | null>(null);
  const [fronts, setFronts] = useState<TrendSeries[]>([]);
  const [locals, setLocals] = useState<TrendSeries[]>([]);
  const [liveFailed, setLiveFailed] = useState(false);
  const [liveLoading, setLiveLoading] = useState(false);
  const [selected, setSelected] = useState<string>("world");
  const [liveFetchedAt, setLiveFetchedAt] = useState<string | null>(null);

  const [monthly, setMonthly] = useState<MonthlyPayload | null>(null);
  const [monthRange, setMonthRange] = useState<12 | 24>(12);
  const [drone, setDrone] = useState<DronePayload | null>(null);
  const [slowNote, setSlowNote] = useState(false);

  const [failedIds, setFailedIds] = useState<Record<string, string>>({});
  const [staleIds, setStaleIds] = useState<string[]>([]);

  const liveStarted = useRef(false);
  const monthlyLoadedFor = useRef<number | null>(null);
  const droneStarted = useRef(false);

  const applyPayload = useCallback((payload: TrendPayload) => {
    if (payload.scope === "world") {
      setWorld(payload.series.find((s) => s.id === "world") ?? null);
    } else if (payload.scope === "fronts") {
      setFronts(payload.series);
    } else {
      setLocals(payload.series);
    }
    setStaleIds((prev) => [...new Set([...prev, ...(payload.stale ?? [])])]);
    setFailedIds((prev) => {
      const next = { ...prev };
      for (const item of payload.unavailable) next[item.id] = item.reason;
      for (const serie of payload.series) delete next[serie.id];
      return next;
    });
    setLiveFetchedAt(payload.fetchedAt);
  }, []);

  const loadLive = useCallback(async () => {
    setLiveLoading(true);
    setLiveFailed(false);
    setSlowNote(false);
    const slow = window.setTimeout(() => setSlowNote(true), 6000);
    try {
      let gotAny = false;
      for (const scope of SCOPE_ORDER) {
        let scopeGot = false;
        for (let round = 0; round < 2; round += 1) {
          const res = await fetch(`/api/conflict-trends?scope=${scope}&days=30`);
          if (!res.ok) break;
          const payload = (await res.json()) as TrendPayload;
          if (payload.series.length > 0) {
            gotAny = true;
            scopeGot = true;
            applyPayload(payload);
          }
          if (!payload.remaining) break;
          await sleep(1500);
        }
        // 첫 묶음부터 아무것도 못 받았으면 GDELT가 막힌 것 — 뒤 두 묶음을 기다리게 하지 않는다
        if (!scopeGot && !gotAny) break;
      }
      setLiveFailed(!gotAny);
    } catch {
      setLiveFailed(true);
    } finally {
      window.clearTimeout(slow);
      setSlowNote(false);
      setLiveLoading(false);
    }
  }, [applyPayload]);

  useEffect(() => {
    if (tab !== "live" || liveStarted.current) return;
    liveStarted.current = true;
    void loadLive();
  }, [tab, loadLive]);

  useEffect(() => {
    if (tab !== "monthly" || monthlyLoadedFor.current === monthRange) return;
    monthlyLoadedFor.current = monthRange;
    setMonthly(null);
    void fetch(`/api/ucdp-monthly?months=${monthRange}`)
      .then((r) => (r.ok ? (r.json() as Promise<MonthlyPayload>) : null))
      .then((data) => setMonthly(data ?? { available: false, reason: "error" }))
      .catch(() => setMonthly({ available: false, reason: "error" }));
  }, [tab, monthRange]);

  useEffect(() => {
    if (tab !== "drone" || droneStarted.current) return;
    droneStarted.current = true;
    void fetch("/api/drone-attacks")
      .then((r) => (r.ok ? (r.json() as Promise<DronePayload>) : null))
      .then((data) => setDrone(data))
      .catch(() => setDrone(null));
  }, [tab]);

  const allSeries = useMemo(
    () => [...(world ? [world] : []), ...fronts, ...locals],
    [world, fronts, locals],
  );
  const active = allSeries.find((s) => s.id === selected) ?? world ?? null;

  // 집계하지 못한 전선·국지전도 목록에 남긴다 — 다섯 중 넷만 보이면 이유를 알 수 없다
  const missingFor = (scope: TrendScopeId, got: TrendSeries[]) =>
    Object.keys(failedIds)
      .filter((id) => {
        const def = seriesById(id);
        return def?.scope === scope && !got.some((s) => s.id === id);
      })
      .map((id) => {
        const def = seriesById(id);
        return {
          id,
          label: en ? (def?.labelEn ?? id) : (def?.labelKo ?? id),
          value: null,
          failed: true as const,
        };
      });

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "live", label: en ? "Live" : "실시간" },
    { id: "monthly", label: en ? "Monthly" : "월간" },
    { id: "drone", label: en ? "Drones" : "드론" },
  ];

  return (
    <section
      aria-label={en ? "Conflict trends" : "충돌 추세"}
      className={`${flush ? "w-full" : "pointer-events-auto w-[min(20rem,84vw)] self-end rounded-[3px] border border-amber-600/30 bg-[#0d0a06]/94 shadow-lg backdrop-blur-md"} overflow-hidden ${compact ? "text-micro" : ""}`}
    >
      <DeskPanelHeader
        label={en ? "Conflict trends" : "충돌 추세"}
        right={
          active?.windowEnd && tab === "live"
            ? `${md(active.days[0]?.day ?? "")}–${md(active.windowEnd)}`
            : en
              ? "GDELT · UCDP"
              : "GDELT · UCDP"
        }
      />

      <div role="tablist" aria-label={en ? "Statistic type" : "통계 종류"} className="flex divide-x divide-amber-600/20 border-b border-amber-600/20">
        {tabs.map((item) => {
          const on = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(item.id)}
              className={`flex-1 px-1 py-1 font-mono text-micro font-semibold tracking-[0.04em] ${
                on ? "bg-amber-500/20 text-amber-50" : "text-amber-200/65 hover:bg-amber-500/10"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <p className="border-b border-amber-600/15 bg-amber-500/[0.04] px-2 py-1 text-micro leading-snug text-amber-100/70">
        {tab === "live"
          ? en
            ? "How often conflict shows up in news coverage over the last 30 days (GDELT). Coverage lags by a day or two."
            : "뉴스에 충돌 소식이 얼마나 많이 나왔는지, 최근 30일 흐름입니다(GDELT). 오늘·어제 움직임은 바로 보이고, 기사 집계는 하루이틀 늦습니다."
          : tab === "monthly"
            ? en
              ? "Events confirmed after the fact and the deaths recorded with them (UCDP). Updated each month on the 21st for the previous month."
              : "실제로 확인된 교전 사건과 그 사망자입니다(UCDP). 매달 21일에 지난달까지 갱신됩니다."
            : en
              ? "Drones launched at and shot down over Ukraine since the war began, by year, month, day and hour."
              : "개전일부터 우크라이나로 날아온 공격 드론과 격추된 무인기를 년·월·일·시간 단위로 봅니다."}
      </p>

      {tab === "live" ? (
        <LiveView
          en={en}
          active={active}
          fronts={fronts}
          locals={locals}
          missingFronts={missingFor("fronts", fronts)}
          missingLocals={missingFor("local", locals)}
          loading={liveLoading}
          stale={active ? staleIds.includes(active.id) : false}
          failed={liveFailed}
          slow={slowNote}
          fetchedAt={liveFetchedAt}
          onSelect={setSelected}
          onRetry={loadLive}
        />
      ) : null}

      {tab === "monthly" ? (
        <MonthlyView en={en} data={monthly} range={monthRange} onRange={setMonthRange} />
      ) : null}

      {tab === "drone" ? <DroneTrendView en={en} data={drone} /> : null}
    </section>
  );
}

function LiveView({
  en,
  active,
  fronts,
  locals,
  missingFronts,
  missingLocals,
  loading,
  stale,
  failed,
  slow,
  fetchedAt,
  onSelect,
  onRetry,
}: {
  en: boolean;
  active: TrendSeries | null;
  fronts: TrendSeries[];
  locals: TrendSeries[];
  missingFronts: Array<{ id: string; label: string; value: null; failed: true }>;
  missingLocals: Array<{ id: string; label: string; value: null; failed: true }>;
  loading: boolean;
  stale: boolean;
  failed: boolean;
  slow: boolean;
  fetchedAt: string | null;
  onSelect: (id: string) => void;
  onRetry: () => void;
}) {
  const labels = (active?.days ?? []).map((d) => d.day);
  const shares = (active?.days ?? []).map((d) => d.sharePct);

  if (!active) {
    return (
      <div className="px-2 py-3">
        <p className="text-micro leading-snug text-amber-200/60">
          {loading
            ? slow
              ? en
                ? "GDELT is slow to answer. Gathering 30 days of coverage, about a minute."
                : "GDELT 응답이 느립니다. 30일치를 모으는 중이라 1분쯤 걸립니다."
              : en
                ? "Gathering 30 days of coverage from GDELT."
                : "GDELT에서 30일치를 모으는 중입니다."
            : en
              ? "Could not read GDELT just now."
              : "지금은 GDELT에서 받지 못했습니다."}
        </p>
        {!loading ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 border border-amber-500/40 px-2 py-1 font-mono text-micro text-amber-100 hover:bg-amber-500/15"
          >
            {en ? "Try again" : "다시 시도"}
          </button>
        ) : null}
      </div>
    );
  }

  const change = active.change7dPct;

  return (
    <div>
      <div className="grid grid-cols-3 gap-x-1 border-b border-amber-600/15 px-2 py-1.5">
        <Stat
          label={en ? "30-day reports" : "30일 보도"}
          value={num(active.totalCount)}
          unit={en ? "" : "건"}
        />
        <Stat
          label={en ? "Share of coverage" : "보도 비중"}
          value={active.avgSharePct == null ? "—" : active.avgSharePct.toFixed(2)}
          unit="%"
        />
        <Stat
          label={en ? "vs prior 7d" : "직전 7일 대비"}
          value={change == null ? "—" : pct(change)}
        />
      </div>

      <div className="flex items-center justify-between px-2 pt-1">
        <span className={`${DESK_LABEL} truncate`}>
          {en ? active.labelEn : active.labelKo}
        </span>
        {active.peak ? (
          <span className="text-micro text-amber-200/50">
            {en
              ? `biggest jump ${md(active.peak.day)} +${active.peak.deltaPct.toFixed(2)}%p`
              : `가장 크게 뛴 날 ${md(active.peak.day)} +${active.peak.deltaPct.toFixed(2)}%p`}
          </span>
        ) : null}
      </div>

      <TrendChart
        labels={labels}
        series={[{ key: active.id, label: en ? "Share" : "비중", values: shares, fill: true }]}
        unit="%"
        digits={2}
        ariaLabel={en ? "Daily conflict coverage share" : "일별 충돌 보도 비중"}
        missingText={en ? "no data" : "집계 없음"}
        emptyText={en ? "No coverage recorded for this window." : "이 기간에 집계된 보도가 없습니다."}
      />

      <p className="px-2 pb-1.5 text-micro leading-snug text-amber-200/45">
        {en
          ? "Line is the share of all articles GDELT indexed that day. Daily article volume swings widely, so raw counts are not comparable day to day."
          : "선은 그날 GDELT가 모은 기사 가운데 충돌 보도의 비중입니다. 하루 기사량 자체가 크게 흔들려 건수만으로는 날짜끼리 견주기 어렵습니다."}
      </p>

      <SectionTitle en={en} ko="5대 전선" english="Five fronts" />
      <TrendBars
        items={[
          ...fronts.map((s) => ({
            id: s.id,
            label: en ? s.labelEn : s.labelKo,
            value: s.avgSharePct,
            note: `${num(s.totalCount)}${en ? "" : "건"}`,
          })),
          ...missingFronts,
        ]}
        unit="%"
        digits={2}
        selectedId={active.id}
        onSelect={onSelect}
        missingText={en ? "no data" : "집계 없음"}
        emptyText={
          loading
            ? en
              ? "Gathering fronts…"
              : "전선 집계 중…"
            : en
              ? "No front data came back."
              : "전선 집계를 받지 못했습니다."
        }
      />

      <SectionTitle en={en} ko="국지전" english="Local wars" />
      <TrendBars
        items={[
          ...locals.map((s) => ({
            id: s.id,
            label: en ? s.labelEn : s.labelKo,
            value: s.avgSharePct,
            note: `${num(s.totalCount)}${en ? "" : "건"}`,
          })),
          ...missingLocals,
        ]}
        unit="%"
        digits={2}
        selectedId={active.id}
        onSelect={onSelect}
        missingText={en ? "no data" : "집계 없음"}
        emptyText={
          loading
            ? en
              ? "Gathering local wars…"
              : "국지전 집계 중…"
            : en
              ? "No local-war data came back."
              : "국지전 집계를 받지 못했습니다."
        }
      />

      <footer className={`border-t ${DESK_HAIRLINE} px-2 py-1 text-micro text-amber-200/40`}>
        {stale
          ? en
            ? `GDELT is not answering, so the last reading${fetchedAt ? ` (${fetchedAt.slice(11, 16)}Z)` : ""} is shown.`
            : `GDELT가 응답하지 않아 마지막으로 받은 집계${fetchedAt ? `(${fetchedAt.slice(11, 16)}Z)` : ""}를 보여 줍니다.`
          : failed
          ? en
            ? "GDELT rate limit hit. Try again in a minute."
            : "GDELT가 호출을 막았습니다(5초에 1회 제한). 1분 뒤 다시 시도해 주세요."
          : en
            ? `GDELT 2.0 DOC · 30 days${fetchedAt ? ` · read ${fetchedAt.slice(11, 16)}Z` : ""}`
            : `GDELT 2.0 DOC · 30일${fetchedAt ? ` · ${fetchedAt.slice(11, 16)}Z 집계` : ""}`}
      </footer>
      {failed ? (
        <div className="px-2 pb-2">
          <button
            type="button"
            onClick={onRetry}
            className="border border-amber-500/40 px-2 py-1 font-mono text-micro text-amber-100 hover:bg-amber-500/15"
          >
            {en ? "Try again" : "다시 시도"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="truncate text-micro text-amber-200/55">{label}</div>
      <div className={`${DESK_NUM} text-caption font-semibold text-amber-50`}>
        {value}
        {unit ? <span className="ml-[1px] text-micro font-normal text-amber-200/60">{unit}</span> : null}
      </div>
    </div>
  );
}

function SectionTitle({ en, ko, english }: { en: boolean; ko: string; english: string }) {
  return (
    <h4
      className={`border-y ${DESK_HAIRLINE} bg-amber-500/[0.04] px-2 py-0.5 ${DESK_LABEL}`}
    >
      {en ? english : ko}
    </h4>
  );
}

type AnnualPayload = {
  available: boolean;
  reason?: string;
  version?: string | null;
  generatedAt?: string | null;
  years?: YearStat[];
  decades?: DecadeStat[];
  lastYear?: number | null;
};

type Grain = "month" | "year" | "decade";

/** 월·연·10년 단위 전환. 연·10년은 월 단위와 같은 GED 자료를 1989년부터 합친 것이다. */
function MonthlyView({
  en,
  data,
  range,
  onRange,
}: {
  en: boolean;
  data: MonthlyPayload | null;
  range: 12 | 24;
  onRange: (r: 12 | 24) => void;
}) {
  const [grain, setGrain] = useState<Grain>("month");
  const grains: Array<[Grain, string, string]> = [
    ["month", "월 단위", "Monthly"],
    ["year", "연 단위", "Yearly"],
    ["decade", "10년 단위", "By decade"],
  ];
  return (
    <>
      <div
        className={`flex gap-1 border-b ${DESK_HAIRLINE} px-2 py-1.5`}
        role="group"
        aria-label={en ? "Time unit" : "보는 단위"}
        data-grain-toggle
      >
        {grains.map(([id, ko, english]) => (
          <button
            key={id}
            type="button"
            aria-pressed={grain === id}
            onClick={() => setGrain(id)}
            className={`flex-1 border px-1.5 py-1 font-mono text-micro ${
              grain === id
                ? "border-amber-500/60 bg-amber-500/20 text-amber-50"
                : "border-amber-600/25 text-amber-200/70 hover:bg-amber-500/10"
            }`}
          >
            {en ? english : ko}
          </button>
        ))}
      </div>
      {grain === "month" ? (
        <MonthView en={en} data={data} range={range} onRange={onRange} />
      ) : (
        <AnnualView en={en} grain={grain} />
      )}
    </>
  );
}

let annualPromise: Promise<AnnualPayload> | null = null;
function loadAnnual(): Promise<AnnualPayload> {
  if (!annualPromise) {
    annualPromise = fetch("/api/ucdp-annual")
      .then((r) => (r.ok ? (r.json() as Promise<AnnualPayload>) : { available: false, reason: "error" }))
      .catch(() => ({ available: false, reason: "error" }) as AnnualPayload)
      .then((d) => {
        if (!d.available) annualPromise = null; // 실패는 다음에 다시 시도
        return d;
      });
  }
  return annualPromise;
}

function AnnualView({ en, grain }: { en: boolean; grain: "year" | "decade" }) {
  const [data, setData] = useState<AnnualPayload | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void loadAnnual().then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => setPicked(null), [grain]);

  if (!data) {
    return (
      <p className="px-2 py-3 text-micro text-amber-200/60">
        {en ? "Loading long-run figures." : "연도별 통계를 불러오는 중입니다."}
      </p>
    );
  }
  if (!data.available || !(data.years?.length)) {
    return (
      <div className="px-2 py-3">
        <p className="text-micro leading-snug text-amber-100/75">
          {data.reason === "missing_token"
            ? en
              ? "UCDP data is not connected yet. Access to their API needs a key held on the server."
              : "UCDP 자료가 아직 연결되지 않았습니다. 서버에 열쇠(토큰)를 둔 뒤에 채워집니다."
            : data.reason === "no_history_file"
              ? en
                ? "The long-run file has not been built yet."
                : "연·10년 단위 자료 파일이 아직 만들어지지 않았습니다."
              : en
              ? "UCDP did not answer just now."
              : "지금은 UCDP에서 받지 못했습니다."}
        </p>
        <p className="mt-1.5 text-micro leading-snug text-amber-200/45">
          {en ? "Nothing here is estimated or filled in by hand." : "비어 있는 숫자를 추정해서 채우지는 않습니다."}
        </p>
      </div>
    );
  }

  // 연 단위는 가장 최근 10년만 보인다 (그 앞은 10년 단위에서)
  const years = data.years.slice(-10);
  const decades = data.decades ?? [];
  const note = (
    <p className="px-2 pb-1.5 text-micro leading-snug text-amber-200/45">
      {en
        ? `Same UCDP GED data as the monthly view (best estimate of deaths per event), added up per year. The yearly view shows the latest 10 years; earlier ones are in the decade view. ${data.lastYear ? `Months after ${data.lastYear} are in the monthly view.` : ""}`
        : `월 단위와 같은 UCDP GED 자료(사건마다 best 사망자)를 해마다 합친 값입니다. 연 단위는 최근 10년만, 그 앞은 10년 단위에서 봅니다. ${data.lastYear ? `${data.lastYear + 1}년 이후는 월 단위에서 봅니다.` : ""}`}
    </p>
  );

  if (grain === "decade") {
    const sel = decades.find((d) => d.decade === picked) ?? decades[decades.length - 1];
    return (
      <>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 px-2 py-1.5">
          <Stat
            label={sel ? decadeLabel(sel.decade, en) : ""}
            value={sel ? num(sel.deaths) : "—"}
            unit={en ? "" : "명"}
          />
          <Stat
            label={en ? "Events" : "사건"}
            value={sel ? num(sel.events) : "—"}
            unit={en ? "" : "건"}
          />
        </div>
        {sel?.partial ? (
          <p className="px-2 pb-1 text-micro text-amber-300/80">
            {sel.decade === Math.floor((data.lastYear ?? 0) / 10) * 10
              ? en
                ? "This decade is still in progress."
                : "이 10년은 아직 진행 중이라 지금까지의 합입니다."
              : en
                ? "Data starts in 1989, so this decade is incomplete."
                : "자료가 1989년부터라 이 10년은 1년뿐입니다."}
          </p>
        ) : null}
        <SectionTitle en={en} ko="10년 단위 — 눌러서 보기" english="By decade — tap to pick" />
        <TrendBars
          items={decades.map((d) => ({
            id: String(d.decade),
            label: `${decadeLabel(d.decade, en)}${d.partial ? (en ? " (partial)" : " (일부)") : ""}`,
            value: d.deaths,
          }))}
          unit={en ? "" : "명"}
          digits={0}
          selectedId={sel ? String(sel.decade) : undefined}
          onSelect={(id) => setPicked(Number(id))}
          emptyText={en ? "No decade figures." : "10년 단위 자료가 없습니다."}
        />
        {note}
      </>
    );
  }

  const selYear = years.find((y) => y.year === picked) ?? years[years.length - 1];
  const prev = selYear ? years.find((y) => y.year === selYear.year - 1) : undefined;
  const change =
    selYear && prev && prev.deaths > 0 ? Math.round(((selYear.deaths - prev.deaths) / prev.deaths) * 100) : null;
  return (
    <>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 px-2 py-1.5">
        <Stat
          label={selYear ? `${selYear.year}${en ? "" : "년"}` : ""}
          value={selYear ? num(selYear.deaths) : "—"}
          unit={en ? "" : "명"}
        />
        <Stat
          label={en ? "Events" : "사건"}
          value={selYear ? num(selYear.events) : "—"}
          unit={en ? "" : "건"}
        />
        <Stat
          label={en ? "vs previous year" : "전년 대비"}
          value={change == null ? "—" : `${change > 0 ? "+" : ""}${change}%`}
        />
      </div>
      <div className="px-2 pt-1">
        <span className={DESK_LABEL}>{en ? "Deaths by year" : "연도별 사망자"}</span>
      </div>
      <TrendChart
        labels={years.map((y) => String(y.year))}
        series={[{ key: "year-deaths", label: en ? "Deaths" : "사망자", values: years.map((y) => y.deaths), fill: true }]}
        unit={en ? "" : "명"}
        digits={0}
        ariaLabel={en ? "Yearly conflict deaths" : "연도별 교전 사망자"}
        emptyText={en ? "No yearly figures." : "연도별 자료가 없습니다."}
      />
      <SectionTitle
        en={en}
        ko={`해 고르기 — ${years[0]?.year}~${years[years.length - 1]?.year}년`}
        english={`Pick a year — ${years[0]?.year}–${years[years.length - 1]?.year}`}
      />
      <ul className="grid grid-cols-5 gap-1 px-2 py-1.5" data-year-picker>
        {[...years].reverse().map((y) => {
          const on = y.year === selYear?.year;
          return (
            <li key={y.year}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => setPicked(y.year)}
                className={`w-full border px-1 py-1 text-left font-mono text-micro leading-tight ${
                  on
                    ? "border-amber-500/70 bg-amber-500/25 text-amber-50"
                    : "border-amber-600/20 text-amber-200/75 hover:bg-amber-500/10"
                }`}
              >
                <span className="block">{y.year}</span>
                <span className={`${DESK_NUM} block`}>{num(y.deaths)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {note}
    </>
  );
}

function MonthView({
  en,
  data,
  range,
  onRange,
}: {
  en: boolean;
  data: MonthlyPayload | null;
  range: 12 | 24;
  onRange: (r: 12 | 24) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  if (!data) {
    return (
      <p className="px-2 py-3 text-micro text-amber-200/60">
        {en ? "Loading monthly figures." : "월간 통계를 불러오는 중입니다."}
      </p>
    );
  }
  if (!data.available) {
    const token = data.reason === "missing_token";
    return (
      <div className="px-2 py-3">
        <p className="text-micro leading-snug text-amber-100/75">
          {token
            ? en
              ? "UCDP data is not connected yet. Access to their API needs a key held on the server."
              : "UCDP 자료가 아직 연결되지 않았습니다. UCDP API는 서버에 열쇠(토큰)를 두고 받는 구조라, 승인이 끝나면 이 칸에 채워집니다."
            : en
              ? "UCDP did not answer just now."
              : "지금은 UCDP에서 받지 못했습니다."}
        </p>
        <p className="mt-1.5 text-micro leading-snug text-amber-200/45">
          {en
            ? "Nothing here is estimated or filled in by hand."
            : "비어 있는 숫자를 추정해서 채우지는 않습니다."}
        </p>
      </div>
    );
  }

  const months = data.months ?? [];
  const latest = [...months].reverse().find((m) => m.covered) ?? months[months.length - 1];
  const shown = months.find((m) => m.month === picked) ?? latest;
  const shownCountries =
    data.countriesByMonth?.[shown?.month ?? ""] ?? (shown?.month === data.latestMonth ? data.topCountries : []) ?? [];
  const labels = months.map((m) => m.month);
  const missing = data.failedMonths?.length ?? 0;
  return (
    <div>
      <div className="grid grid-cols-3 gap-x-1 border-b border-amber-600/15 px-2 py-1.5">
        <Stat
          label={shown ? (en ? `Deaths (${shown.month})` : `사망자 (${shown.month})`) : en ? "Deaths" : "사망자"}
          value={shown?.covered ? num(shown.deaths) : "—"}
          unit={en ? "" : "명"}
        />
        <Stat
          label={en ? "Events" : "사건"}
          value={shown?.covered ? num(shown.events) : "—"}
          unit={en ? "" : "건"}
        />
        <Stat
          label={en ? `${range}-month deaths` : `${range}개월 사망자`}
          value={data.totals ? num(data.totals.deaths) : "—"}
          unit={en ? "" : "명"}
        />
      </div>

      <div className="flex items-center justify-between px-2 pt-1">
        <span className={DESK_LABEL}>{en ? "Deaths by month" : "월별 사망자"}</span>
        <span className="flex gap-0.5" role="group" aria-label={en ? "Months shown" : "보는 기간"}>
          {([12, 24] as const).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => onRange(r)}
              className={`border px-1.5 py-0.5 font-mono text-micro ${
                range === r
                  ? "border-amber-500/60 bg-amber-500/20 text-amber-50"
                  : "border-amber-600/25 text-amber-200/65 hover:bg-amber-500/10"
              }`}
            >
              {en ? `${r} mo` : `${r}개월`}
            </button>
          ))}
        </span>
      </div>
      <TrendChart
        labels={labels}
        series={[
          {
            key: "deaths",
            label: en ? "Deaths" : "사망자",
            values: months.map((m) => (m.covered ? m.deaths : null)),
            fill: true,
          },
        ]}
        unit={en ? "" : "명"}
        digits={0}
        ariaLabel={en ? "Monthly conflict deaths" : "월별 교전 사망자"}
        missingText={en ? "no data" : "집계 없음"}
        emptyText={en ? "No monthly figures in this window." : "이 기간에 집계된 월 자료가 없습니다."}
      />

      <p className="px-2 pb-1.5 text-micro leading-snug text-amber-200/45">
        {en
          ? "Each event's best estimate of deaths, added up. The high estimate is not summed in."
          : "사건마다 가장 신뢰할 수 있는 추정치(best)를 더한 값입니다. 상한 추정치(high)는 더하지 않습니다."}
      </p>

      <SectionTitle en={en} ko="달 고르기 — 눌러서 그 달 보기" english="Pick a month" />
      <ul className="grid grid-cols-3 gap-1 px-2 py-1.5" data-month-picker>
        {[...months].reverse().map((m) => {
          const on = m.month === shown?.month;
          return (
            <li key={m.month}>
              <button
                type="button"
                aria-pressed={on}
                disabled={!m.covered}
                onClick={() => setPicked(m.month)}
                className={`w-full border px-1 py-1 text-left font-mono text-micro leading-tight ${
                  on
                    ? "border-amber-500/70 bg-amber-500/25 text-amber-50"
                    : "border-amber-600/20 text-amber-200/75 hover:bg-amber-500/10 disabled:opacity-40"
                }`}
              >
                <span className="block">{m.month}</span>
                <span className={`${DESK_NUM} block`}>
                  {m.covered ? `${num(m.deaths)}${en ? "" : "명"}` : en ? "no data" : "집계 없음"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <SectionTitle en={en} ko={`국가별 · ${shown?.month ?? ""}`} english={`By country · ${shown?.month ?? ""}`} />
      <TrendBars
        items={shownCountries.map((c) => ({
          id: c.country,
          label: c.country,
          value: c.deaths,
          note: `${num(c.events)}${en ? "" : "건"}`,
        }))}
        unit={en ? "" : "명"}
        digits={0}
        missingText={en ? "no data" : "집계 없음"}
        emptyText={en ? "No country figures for this month." : "이 달 국가별 자료가 없습니다."}
      />

      <footer className={`border-t ${DESK_HAIRLINE} px-2 py-1 text-micro text-amber-200/40`}>
        {`UCDP GED · ${data.source?.from ?? ""}~${data.source?.to ?? ""}${
          missing > 0 ? (en ? ` · ${missing} month(s) missing` : ` · ${missing}개월 누락`) : ""
        }${data.partial ? (en ? " · partial" : " · 일부만") : ""}`}
      </footer>
    </div>
  );
}
