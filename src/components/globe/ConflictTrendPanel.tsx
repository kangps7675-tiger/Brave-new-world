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
import type { TrendPayload, TrendSeries, TrendScopeId } from "@/lib/conflictTrends";
import { seriesById } from "@/lib/conflictTrends";
import type { DroneNight, DroneSummary } from "@/lib/droneAttacks";
import type { CountryStat, MonthStat } from "@/lib/ucdpMonthly";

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
 *  드론(mapa.ua)   : 우크라이나 공식 발표로 본 야간 드론 발사·격추.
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
  const [drone, setDrone] = useState<DronePayload | null>(null);
  const [slowNote, setSlowNote] = useState(false);

  const [failedIds, setFailedIds] = useState<Record<string, string>>({});
  const [staleIds, setStaleIds] = useState<string[]>([]);

  const liveStarted = useRef(false);
  const monthlyStarted = useRef(false);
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
    if (tab !== "monthly" || monthlyStarted.current) return;
    monthlyStarted.current = true;
    void fetch("/api/ucdp-monthly?months=12")
      .then((r) => (r.ok ? (r.json() as Promise<MonthlyPayload>) : null))
      .then((data) => setMonthly(data ?? { available: false, reason: "error" }))
      .catch(() => setMonthly({ available: false, reason: "error" }));
  }, [tab]);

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
              ? "Drones launched at and shot down over Ukraine, from the Ukrainian Air Force figures (mapa.ua)."
              : "우크라이나로 날아온 드론을 몇 대 쏘아 올리고 몇 대 격추했는지, 우크라이나 공군 발표 기준입니다(mapa.ua)."}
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

      {tab === "monthly" ? <MonthlyView en={en} data={monthly} /> : null}

      {tab === "drone" ? <DroneView en={en} data={drone} /> : null}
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

function MonthlyView({ en, data }: { en: boolean; data: MonthlyPayload | null }) {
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
  const labels = months.map((m) => m.month);
  const missing = data.failedMonths?.length ?? 0;
  return (
    <div>
      <div className="grid grid-cols-3 gap-x-1 border-b border-amber-600/15 px-2 py-1.5">
        <Stat
          label={latest ? (en ? `Deaths (${latest.month})` : `사망자 (${latest.month})`) : en ? "Deaths" : "사망자"}
          value={latest ? num(latest.deaths) : "—"}
          unit={en ? "" : "명"}
        />
        <Stat
          label={en ? "Events" : "사건"}
          value={latest ? num(latest.events) : "—"}
          unit={en ? "" : "건"}
        />
        <Stat
          label={en ? "12-month deaths" : "12개월 사망자"}
          value={data.totals ? num(data.totals.deaths) : "—"}
          unit={en ? "" : "명"}
        />
      </div>

      <div className="px-2 pt-1">
        <span className={DESK_LABEL}>
          {en ? "Deaths by month" : "월별 사망자"}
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

      <SectionTitle en={en} ko="국가별" english="By country" />
      <TrendBars
        items={(data.topCountries ?? []).map((c) => ({
          id: c.country,
          label: c.country,
          value: c.deaths,
          note: `${num(c.events)}${en ? "" : "건"}`,
        }))}
        unit={en ? "" : "명"}
        digits={0}
        missingText={en ? "no data" : "집계 없음"}
        emptyText={en ? "No country figures for the latest month." : "최근 달 국가별 자료가 없습니다."}
      />

      <footer className={`border-t ${DESK_HAIRLINE} px-2 py-1 text-micro text-amber-200/40`}>
        {`UCDP GED · ${data.source?.from ?? ""}~${data.source?.to ?? ""}${
          missing > 0 ? (en ? ` · ${missing} month(s) missing` : ` · ${missing}개월 누락`) : ""
        }${data.partial ? (en ? " · partial" : " · 일부만") : ""}`}
      </footer>
    </div>
  );
}

function DroneView({ en, data }: { en: boolean; data: DronePayload | null }) {
  if (!data) {
    return (
      <p className="px-2 py-3 text-micro text-amber-200/60">
        {en ? "Loading drone figures." : "드론 통계를 불러오는 중입니다."}
      </p>
    );
  }
  const nights = data.mapa.nights ?? [];
  const summary = data.mapa.summary;
  // 공식 발표가 없는 밤도 축에 남긴다 — 있는 밤끼리 이어 붙이면 간격이 거짓이 된다
  const window = nights.slice(-30);

  return (
    <div>
      {data.mapa.available && summary ? (
        <>
          <div className="grid grid-cols-3 gap-x-1 border-b border-amber-600/15 px-2 py-1.5">
            <Stat
              label={en ? "Launched" : "발사"}
              value={num(summary.officialLaunched)}
              unit={en ? "" : "대"}
            />
            <Stat
              label={en ? "Shot down" : "격추"}
              value={num(summary.officialShotDown)}
              unit={en ? "" : "대"}
            />
            <Stat
              label={en ? "Intercept rate" : "격추율"}
              value={summary.shootDownPct == null ? "—" : summary.shootDownPct.toFixed(1)}
              unit="%"
            />
          </div>

          <div className="flex items-center justify-between px-2 pt-1">
            <span className={DESK_LABEL}>{en ? "By night (official)" : "밤별 (공식 발표)"}</span>
            <span className="text-micro text-amber-200/50">
              {en
                ? `${summary.nightsWithOfficial} of ${summary.nights} nights`
                : `${summary.nights}번 중 ${summary.nightsWithOfficial}번 발표`}
            </span>
          </div>

          <TrendChart
            labels={window.map((n) => n.day)}
            series={[
              {
                key: "launched",
                label: en ? "Launched" : "발사",
                values: window.map((n) => n.launched),
                fill: true,
              },
              {
                key: "shot",
                label: en ? "Shot down" : "격추",
                values: window.map((n) => n.shotDown),
                color: "rgb(110 231 183)",
              },
            ]}
            unit={en ? "" : "대"}
            digits={0}
            ariaLabel={en ? "Drones launched and shot down by night" : "밤별 드론 발사·격추 대수"}
            missingText={en ? "no data" : "집계 없음"}
        emptyText={
              en
                ? "No nights with official figures in this window."
                : "이 기간에 공식 발표가 있는 밤이 없습니다."
            }
          />

          <p className="px-2 pb-1.5 text-micro leading-snug text-amber-200/45">
            {en
              ? "Only nights with Air Force figures are drawn. Site tallies come later and are not mixed in."
              : "공군 발표가 있는 밤만 그립니다. 사이트 자체 집계는 발표와 값이 달라 섞지 않았습니다."}
          </p>
        </>
      ) : (
        <p className="px-2 py-3 text-micro leading-snug text-amber-100/75">
          {en
            ? "The Ukraine attack feed is not answering right now."
            : "우크라이나 공격 집계를 지금은 받지 못했습니다."}
        </p>
      )}

      <SectionTitle en={en} ko="전 세계 드론 공격" english="Worldwide drone attacks" />
      <div className="px-2 py-1.5">
        {data.global.kind === "payment" ? (
          <p className="text-micro leading-snug text-amber-100/70">
            {en
              ? "war-tracker.com asks for payment per request, so its worldwide event list cannot be read here."
              : "war-tracker.com은 호출마다 결제를 요구해서, 전 세계 드론 공격 목록은 여기서 받아올 수 없습니다."}
          </p>
        ) : data.global.kind === "ok" ? (
          <p className={`${DESK_NUM} text-micro text-amber-100/80`}>
            {en
              ? `${num(data.global.total)} events on record`
              : `기록된 사건 ${num(data.global.total)}건`}
          </p>
        ) : (
          <p className="text-micro leading-snug text-amber-100/70">
            {en
              ? "The worldwide drone feed did not answer."
              : "전 세계 드론 공격 자료를 받지 못했습니다."}
          </p>
        )}
      </div>

      <footer className={`border-t ${DESK_HAIRLINE} px-2 py-1 text-micro text-amber-200/40`}>
        {en
          ? "mapa.ua · Ukrainian Air Force figures"
          : "mapa.ua · 우크라이나 공군 발표"}
      </footer>
    </div>
  );
}
