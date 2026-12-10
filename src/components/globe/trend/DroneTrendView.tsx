"use client";

import { useState } from "react";
import { DESK_HAIRLINE, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { TrendBarChart, type BarDatum } from "@/components/globe/trend/TrendBarChart";
import type { DroneHour, DroneWarPayload, WarPoint } from "@/lib/droneWarStats";

export type DroneTrendPayload = {
  war: DroneWarPayload | null;
  global:
    | { kind: "ok"; days: Array<{ day: string; events: number }>; total: number }
    | { kind: "payment"; status: number }
    | { kind: "unavailable"; status: number | null; reason: string };
};

function num(n: number): string {
  return n.toLocaleString("ko-KR");
}

/** UTC 정시 → 한국 시각 표기 (예: "12/09 15시"). 화면에서만 쓰는 작은 함수라 여기 둔다. */
function kstHourLabel(hour: string): string {
  const ms = Date.parse(hour);
  if (!Number.isFinite(ms)) return hour;
  const kst = new Date(ms + 9 * 3_600_000);
  const mm = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(kst.getUTCDate()).padStart(2, "0");
  return `${mm}/${dd} ${String(kst.getUTCHours()).padStart(2, "0")}시`;
}

type WarMode = "launch" | "kill";
type WarUnit = "year" | "month" | "day" | "hour";

function shortAxis(bucket: string, unit: WarUnit): string {
  if (unit === "year") return bucket;
  if (unit === "month") return bucket.slice(2).replace("-", "/");
  if (unit === "day") return bucket.slice(5).replace("-", "/");
  return kstHourLabel(bucket).replace("시", "");
}

function fullTitle(bucket: string, unit: WarUnit): string {
  if (unit === "year") return `${bucket}년`;
  if (unit === "month") return `${bucket.slice(0, 4)}년 ${Number(bucket.slice(5))}월`;
  if (unit === "day") return `${bucket.slice(0, 4)}-${bucket.slice(5)}`;
  return kstHourLabel(bucket);
}

function sumOf(values: Array<number | null>, take?: number): { sum: number; days: number } {
  const list = take ? values.slice(-take) : values;
  let sum = 0;
  let days = 0;
  for (const v of list) {
    if (v == null) continue;
    sum += v;
    days += 1;
  }
  return { sum, days };
}

/**
 * 드론 탭 — 개전일(2022-02-24)부터 지금까지.
 *
 * 위쪽에서 무엇을 셀지 고른다(발사(폭격) | 격추), 아래에서 기간 단위를 고른다(년|월|일|시간).
 * 두 모드는 재는 대상이 달라서 한 그래프에 섞지 않는다.
 *  - 발사: 러시아가 우크라이나로 띄운 장거리 공격 드론 (공군 발표, 최근은 mapa.ua)
 *  - 격추: 총참모부가 매일 발표하는 전선 전체 무인기 격추
 */
export function DroneTrendView({ en, data }: { en: boolean; data: DroneTrendPayload | null }) {
  const [mode, setMode] = useState<WarMode>("launch");
  const [unit, setUnit] = useState<WarUnit>("month");

  if (!data) {
    return (
      <p className="px-2 py-3 text-micro text-amber-200/60">
        {en ? "Loading drone figures." : "드론 통계를 불러오는 중입니다."}
      </p>
    );
  }

  const war = data.war;
  const launch = mode === "launch";
  const series: Array<WarPoint | DroneHour> = !war
    ? []
    : unit === "year"
      ? war.yearly
      : unit === "month"
        ? war.monthly
        : unit === "day"
          ? war.daily
          : war.hourly;

  const items: BarDatum[] = series.map((point) => {
    const bucket = "bucket" in point ? point.bucket : point.hour;
    const value = launch ? point.launched : point.uavKills;
    const detail: Array<{ label: string; text: string }> = [];
    if (launch) {
      if (point.launchedDestroyed != null) {
        detail.push({
          label: en ? "shot down" : "격추",
          text: `${num(point.launchedDestroyed)}${en ? "" : "대"}`,
        });
      }
      if (point.hitLocations != null && point.hitLocations > 0) {
        detail.push({
          label: en ? "hit sites" : "피격 지점",
          text: `${num(point.hitLocations)}${en ? "" : "곳"}`,
        });
      }
      if (unit === "hour" && "startedAttacks" in point) {
        detail.push({
          label: en ? "attacks" : "공습",
          text: `${point.startedAttacks}${en ? "" : "건"}`,
        });
      }
    }
    return {
      key: bucket,
      axis: shortAxis(bucket, unit),
      title: fullTitle(bucket, unit),
      value: value ?? null,
      detail: detail.length > 0 ? detail : undefined,
    };
  });

  const dailyLaunched = war?.daily.map((d) => d.launched) ?? [];
  const dailyShot = war?.daily.map((d) => d.launchedDestroyed) ?? [];
  const dailyHit = war?.daily.map((d) => d.hitLocations) ?? [];
  const dailyKills = war?.daily.map((d) => d.uavKills) ?? [];

  const month30 = sumOf(launch ? dailyLaunched : dailyKills, 30);
  const week7 = sumOf(launch ? dailyLaunched : dailyKills, 7);
  const shot30 = sumOf(dailyShot, 30);
  const hit30 = sumOf(dailyHit, 30);

  const units: Array<{ id: WarUnit; label: string }> = [
    { id: "year", label: en ? "Year" : "년" },
    { id: "month", label: en ? "Month" : "월" },
    { id: "day", label: en ? "Day" : "일" },
    { id: "hour", label: en ? "Hour" : "시간" },
  ];

  const modes: Array<{ id: WarMode; label: string }> = [
    { id: "launch", label: en ? "Launched" : "발사(폭격)" },
    { id: "kill", label: en ? "Shot down" : "격추" },
  ];

  const hourEmpty = unit === "hour" && items.every((item) => item.value == null);
  const launchMissing = launch && items.every((item) => item.value == null);

  const note = launch
    ? unit === "hour"
      ? en
        ? "Each hour holds the drones from attacks that started in it. From the moment the automatic record is on, the hourly kill count keeps filling in."
        : "공습이 시작된 시각 칸에 그 공습의 드론 수를 세웠습니다. 자동기록이 켜진 뒤부터는 시간마다 격추 누계도 함께 쌓입니다."
      : en
        ? "Long-range attack drones (Shahed and Geran) launched at Ukraine. Air Force figures through 7 Nov 2026, then the per-attack tallies mapa.ua collects. Reconnaissance and frontline drones are left out."
        : "러시아가 우크라이나로 띄운 장거리 공격 드론(샤헤드·게란 계열)입니다. 2026년 11월 7일까지는 공군 발표, 그 뒤는 mapa.ua가 모은 공습별 드론 수입니다. 정찰·전선 드론은 넣지 않았습니다."
    : en
      ? "Every Ukrainian drone the General Staff reports shot down, across the whole front. That includes reconnaissance and frontline drones, so the scale differs from the launch figures."
      : "총참모부가 매일 발표하는 전선 전체 무인기 격추 수입니다. 정찰·전술 드론까지 들어가서 위의 발사 수와 규모가 다릅니다.";

  const footnote = launch
    ? en
      ? "Air Force figures (ua-air-defense-tracker.org) · mapa.ua · days without a report are left empty."
      : "공군 발표(ua-air-defense-tracker.org) · mapa.ua · 발표가 없는 날은 비워 둡니다."
    : en
      ? "Ukrainian General Staff daily figures (russianwarship.rip)"
      : "우크라이나 총참모부 일일 발표(russianwarship.rip)";

  return (
    <div>
      <div className="flex items-center justify-between border-b border-amber-600/15 px-2 py-1 text-micro text-amber-200/55">
        <span className="font-mono">
          {en ? "War day 1 · 2022-02-24" : "개전일 2022.02.24"}
        </span>
        {war?.latestDay ? (
          <span className="font-mono text-amber-200/40">
            {en ? `to ${war.latestDay}` : `${war.latestDay}까지`}
          </span>
        ) : null}
      </div>

      <div
        role="tablist"
        aria-label={en ? "What to count" : "무엇을 셀지"}
        className="flex divide-x divide-amber-600/20 border-b border-amber-600/20"
      >
        {modes.map((item) => {
          const on = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setMode(item.id)}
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
        {note}
      </p>

      <div className="grid grid-cols-3 gap-x-1 px-2 py-1.5">
        {launch ? (
          <>
            <Stat
              label={en ? "Launched 30d" : "30일 발사"}
              value={month30.days > 0 ? num(month30.sum) : "—"}
              unit={month30.days > 0 ? (en ? "" : "대") : ""}
            />
            <Stat
              label={
                shot30.days > 0 && shot30.days < month30.days
                  ? en
                    ? `Shot down (${shot30.days}d)`
                    : `격추(${shot30.days}일분)`
                  : en
                    ? "Shot down 30d"
                    : "30일 격추"
              }
              value={shot30.days > 0 ? num(shot30.sum) : "—"}
              unit={shot30.days > 0 ? (en ? "" : "대") : ""}
            />
            <Stat
              label={
                hit30.days > 0 && hit30.days < month30.days
                  ? en
                    ? `Hit sites (${hit30.days}d)`
                    : `피격 지점(${hit30.days}일분)`
                  : en
                    ? "Hit sites 30d"
                    : "30일 피격 지점"
              }
              value={hit30.days > 0 ? num(hit30.sum) : "—"}
              unit={hit30.days > 0 ? (en ? "" : "곳") : ""}
            />
          </>
        ) : (
          <>
            <Stat
              label={en ? "Shot down 30d" : "30일 격추"}
              value={month30.days > 0 ? num(month30.sum) : "—"}
              unit={month30.days > 0 ? (en ? "" : "대") : ""}
            />
            <Stat
              label={en ? "Per day" : "하루 평균"}
              value={month30.days > 0 ? num(Math.round(month30.sum / month30.days)) : "—"}
              unit={month30.days > 0 ? (en ? "" : "대") : ""}
            />
            <Stat
              label={en ? "Last 7d" : "최근 7일"}
              value={week7.days > 0 ? num(week7.sum) : "—"}
              unit={week7.days > 0 ? (en ? "" : "대") : ""}
            />
          </>
        )}
      </div>

      <div className="flex items-center justify-between px-2 pb-0.5">
        <div className="flex gap-1">
          {units.map((item) => {
            const on = unit === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setUnit(item.id)}
                aria-pressed={on}
                className={`border px-1.5 py-[1px] font-mono text-micro ${
                  on
                    ? "border-amber-500/50 bg-amber-500/20 text-amber-50"
                    : "border-amber-600/25 text-amber-200/60 hover:bg-amber-500/10"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <span className="font-mono text-micro text-amber-200/45">
          {launch ? (en ? "launched" : "발사") : en ? "shot down" : "격추"}
          {unit === "hour" ? (en ? " · KST" : " · KST") : ""}
        </span>
      </div>

      <TrendBarChart
        data={items}
        unit={en ? "" : "대"}
        ariaLabel={
          launch
            ? en
              ? "Attack drones launched, by period"
              : "기간별 공격 드론 발사 수"
            : en
              ? "Drones shot down, by period"
              : "기간별 드론 격추 수"
        }
        color={launch ? "rgb(251 191 36)" : "rgb(110 231 183)"}
        missingText={en ? "no data" : "자료 없음"}
        emptyText={
          !war
            ? en
              ? "The war-long figures did not come back."
              : "개전일 기준 집계를 받지 못했습니다."
            : hourEmpty
            ? en
              ? "Hourly records start once the automatic record is on. Nothing has piled up in this window yet."
              : "시간 기록은 자동기록이 켜진 뒤부터 쌓입니다. 이 구간에는 아직 남은 기록이 없습니다."
            : launchMissing
              ? en
                ? "No launch figures came back for this window."
                : "이 구간의 발사 기록을 받지 못했습니다."
              : en
                ? "No figures recorded for this window."
                : "이 구간에 기록된 값이 없습니다."
        }
      />

      {launch && unit !== "hour" ? (
        <p className="px-2 pb-1 text-micro leading-snug text-amber-200/45">
          {en
            ? "2026-11-07 is where the Air Force series ends and mapa.ua takes over, so the height can step there. Both count drones, but not the same way."
            : "공군 발표는 2026년 11월 7일까지만 있고, 그 뒤는 mapa.ua 기록입니다. 둘 다 드론을 세지만 기준이 달라 그 지점에서 높이가 달라질 수 있습니다."}
        </p>
      ) : null}

      {war && !war.autoRecordEnabled ? (
        <p className="px-2 pb-1 text-micro leading-snug text-amber-200/45">
          {en
            ? "Automatic hourly record: not running yet. It fills in once the D1 migration and the cron worker are in place."
            : "시간 자동기록은 아직 켜지지 않았습니다. D1 마이그레이션과 크론 워커가 돌기 시작하면 채워집니다."}
        </p>
      ) : null}

      {data.global.kind === "payment" ? (
        <p className="px-2 pb-1 text-micro leading-snug text-amber-200/40">
          {en
            ? "The worldwide drone attack list is not here: war-tracker.com charges per request."
            : "전 세계 드론 공격 목록은 war-tracker.com이 호출마다 결제를 요구해 여기서 받지 못합니다."}
        </p>
      ) : null}

      <footer className={`border-t ${DESK_HAIRLINE} px-2 py-1 text-micro text-amber-200/40`}>
        {footnote}
      </footer>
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
