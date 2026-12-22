"use client";

import { useState } from "react";
import type { IntelWatch } from "@/components/intel/useIntelWatch";
import {
  WARNING_MIN_INDEPENDENT_SOURCES,
  WARNING_STEP_DOWN_MS,
  WARNING_THEATER_LABEL,
  warningChangeText,
  type TheaterWarning,
  type WarningBasis,
} from "@/lib/intel/theaterWarnings";
import { WATCH_KIND_LABEL, type AgendaRow, type WatchSignal } from "@/lib/intel/watchAgenda";
import { orderedSchedules } from "@/lib/majorSchedule";

type BriefingTone = "paper" | "terminal";

type BriefingPalette = {
  paper: string;
  card: string;
  ink: string;
  body: string;
  muted: string;
  rule: string;
  warm: string;
  alert: string;
  /** 켜진 탭 — 터미널은 호박색 바탕에 검은 글자, 종이는 먹색 바탕에 종이 글자 */
  tabActiveBg: string;
  tabActiveFg: string;
  level: Record<number, { bg: string; fg: string }>;
};

/** 종이 — 모바일 사건 탭·요약 데스크 */
const PAPER_PALETTE: BriefingPalette = {
  paper: "#F5EFE4",
  card: "#FBF6EA",
  ink: "#141310",
  body: "#3A3327",
  muted: "#5B4F3D",
  rule: "#DDD4C3",
  warm: "#8A5A12",
  alert: "#8B2E1F",
  tabActiveBg: "#141310",
  tabActiveFg: "#F5EFE4",
  level: {
    0: { bg: "#E9DFCC", fg: "#141310" },
    1: { bg: "#6B6459", fg: "#F2EFE6" },
    2: { bg: "#8A5A12", fg: "#FBF3E2" },
    3: { bg: "#8B2E1F", fg: "#FBF3E2" },
  },
};

/** 터미널 — 상단 상황 알약을 눌렀을 때 펼쳐지는 판. Figma 색 정리 시안 한 벌만 쓴다. */
const TERMINAL_PALETTE: BriefingPalette = {
  paper: "#02040a",
  card: "#0f172a",
  ink: "#f1f5f9",
  body: "#cbd5e1",
  muted: "#64748b",
  rule: "#334155",
  warm: "#f59e0b",
  alert: "#ef4444",
  tabActiveBg: "#f59e0b",
  tabActiveFg: "#02040a",
  level: {
    0: { bg: "rgba(100,116,139,0.18)", fg: "#94a3b8" },
    1: { bg: "rgba(100,116,139,0.22)", fg: "#cbd5e1" },
    2: { bg: "rgba(245,158,11,0.16)", fg: "#f59e0b" },
    3: { bg: "rgba(239,68,68,0.18)", fg: "#ef4444" },
  },
};

export type IntelBriefingTab = "warnings" | "watch" | "agenda";

const STEP_HOURS = Math.round(WARNING_STEP_DOWN_MS / 3_600_000);

function clock(t: number, en: boolean): string {
  const d = new Date(t);
  if (!Number.isFinite(d.getTime())) return "";
  return en
    ? d.toLocaleString("en-GB", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : d.toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
}

function SourceLine({ row, en, c }: { row: WarningBasis; en: boolean; c: BriefingPalette }) {
  const outlets =
    row.sources.length > 0
      ? en
        ? `${row.independentCount} outlet${row.independentCount === 1 ? "" : "s"}: ${row.sources.join(", ")}`
        : `매체 ${row.independentCount}곳: ${row.sources.join(", ")}`
      : en
        ? "No outlet report"
        : "매체 보도 없음";
  return (
    <p className="mt-0.5 text-micro leading-snug" style={{ color: c.muted }} data-intel-warning-sources={row.id}>
      {outlets}
      {row.docs.map((doc) => (
        <span key={doc.url}>
          {" · "}
          <a href={doc.url} target="_blank" rel="noreferrer" className="underline" style={{ color: c.ink }}>
            {en ? "Gov document" : "정부 문서"}: {doc.title}
          </a>
        </span>
      ))}
    </p>
  );
}

function BasisRow({
  row,
  en,
  onOpenCase,
  c,
}: {
  row: WarningBasis;
  en: boolean;
  onOpenCase?: (id: string) => void;
  c: BriefingPalette;
}) {
  return (
    <li className="border-t pt-1" style={{ borderColor: c.rule }}>
      <p className="text-micro leading-snug" style={{ color: c.body }}>
        <span className="font-semibold" style={{ color: c.ink }}>
          {en ? row.label.en : row.label.ko}
        </span>
        <span style={{ color: c.muted }}> · {clock(row.at, en)}</span>
      </p>
      {onOpenCase ? (
        <button
          type="button"
          onClick={() => onOpenCase(row.id)}
          className="block w-full text-left text-micro font-semibold leading-snug underline"
          style={{ color: c.ink }}
        >
          {row.title}
        </button>
      ) : (
        <p className="text-micro font-semibold leading-snug" style={{ color: c.ink }}>
          {row.title}
        </p>
      )}
      <SourceLine row={row} en={en} c={c} />
    </li>
  );
}

function TheaterCard({
  w,
  en,
  onOpenCase,
  c,
}: {
  w: TheaterWarning;
  en: boolean;
  onOpenCase?: (id: string) => void;
  c: BriefingPalette;
}) {
  const ink = c.level[w.level] ?? c.level[1]!;
  return (
    <li
      className="rounded-[2px] border px-2.5 py-2"
      style={{ borderColor: w.changed ? c.warm : c.rule, background: c.card }}
      data-intel-warning-theater={w.theater}
      data-intel-warning-level={w.level}
      data-intel-warning-changed={w.changed ? "1" : "0"}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-caption font-bold" style={{ color: c.ink }}>
          {en ? w.label.en : w.label.ko}
        </span>
        <span className="rounded-[2px] px-1.5 py-0.5 text-micro font-semibold" style={{ background: ink.bg, color: ink.fg }}>
          {en ? w.levelLabel.en : w.levelLabel.ko}
        </span>
        {w.changed && w.log[0] ? (
          <span className="text-micro font-semibold" style={{ color: c.warm }}>
            {en ? "Changed: " : "바뀜: "}
            {warningChangeText(w.log[0], en)}
          </span>
        ) : null}
      </div>

      {w.basis.length > 0 ? (
        <>
          <p className="mt-1 text-micro font-semibold" style={{ color: c.muted }}>
            {en ? "Why this step" : "이 단계인 근거"}
          </p>
          <ul className="mt-0.5 space-y-1">
            {w.basis.map((row) => (
              <BasisRow key={row.id} row={row} en={en} onOpenCase={onOpenCase} c={c} />
            ))}
          </ul>
        </>
      ) : null}

      {w.unconfirmed.length > 0 ? (
        <>
          <p className="mt-1.5 text-micro font-semibold" style={{ color: c.alert }}>
            {en ? "Unconfirmed indications (not counted in the step)" : "미확인 징후 (단계에 넣지 않음)"}
          </p>
          <ul className="mt-0.5 space-y-1" data-intel-warning-unconfirmed={w.theater}>
            {w.unconfirmed.map((row) => (
              <BasisRow key={row.id} row={row} en={en} onOpenCase={onOpenCase} c={c} />
            ))}
          </ul>
        </>
      ) : null}

      {w.nextStepDownAt !== null ? (
        <p className="mt-1.5 text-micro" style={{ color: c.muted }}>
          {en
            ? `With no new indication, this steps down one level at ${clock(w.nextStepDownAt, true)}.`
            : `새 징후가 없으면 ${clock(w.nextStepDownAt, false)}에 한 단계 내려갑니다.`}
        </p>
      ) : null}

      {w.log.length > 0 ? (
        <details className="mt-1" data-intel-warning-log={w.theater}>
          <summary className="text-micro font-semibold" style={{ color: c.ink }}>
            {en ? `Change log (${w.log.length})` : `변화 기록 ${w.log.length}건`}
          </summary>
          <ol className="mt-0.5 space-y-0.5">
            {w.log.map((l) => (
              <li key={`${l.at}-${l.to}`} className="text-micro leading-snug" style={{ color: c.body }}>
                <span className="tabular-nums" style={{ color: c.muted }}>
                  {clock(l.at, en)}
                </span>{" "}
                {warningChangeText(l, en)}
                {l.causeTitle ? <span style={{ color: c.muted }}> · {l.causeTitle}</span> : null}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </li>
  );
}

function WarningsView({
  watch,
  en,
  onOpenCase,
  c,
}: {
  watch: IntelWatch;
  en: boolean;
  onOpenCase?: (id: string) => void;
  c: BriefingPalette;
}) {
  return (
    <div data-intel-warnings>
      {watch.theaters.length === 0 ? (
        <p className="text-micro" style={{ color: c.muted }}>
          {en
            ? "No theater has a raised step backed by evidence in the last 7 days."
            : "최근 7일 안에 근거로 올라간 단계가 있는 전장은 없습니다."}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {watch.theaters.map((w) => (
            <TheaterCard key={w.theater} w={w} en={en} onOpenCase={onOpenCase} c={c} />
          ))}
        </ul>
      )}
      <p className="mt-2 text-micro leading-relaxed" style={{ color: c.muted }}>
        {en
          ? `This is an assessment of indications already received, not a forecast. A theater's step rises only when ${WARNING_MIN_INDEPENDENT_SOURCES} or more independent outlets reported it or a government document is attached. With no new indication it drops one step every ${STEP_HOURS} hours.`
          : `이미 들어온 징후를 평가한 것이고 예측이 아닙니다. 서로 다른 독립 매체 ${WARNING_MIN_INDEPENDENT_SOURCES}곳 이상이 보도했거나 정부 문서가 붙어야 전장 단계를 올립니다. 새 징후가 없으면 ${STEP_HOURS}시간마다 한 단계씩 내려갑니다.`}
      </p>
    </div>
  );
}

function SignalPlace({
  row,
  en,
  c,
  onFlyTo,
}: {
  row: WatchSignal;
  en: boolean;
  c: BriefingPalette;
  onFlyTo?: (lat: number, lng: number) => void;
}) {
  const name = row.place ? (en ? row.place.en : row.place.ko) : null;
  const point = row.lat !== null && row.lng !== null ? { lat: row.lat, lng: row.lng } : null;
  const label = name
    ? `${name}${row.coarse ? (en ? " (country-level position)" : " (나라 단위 위치)") : ""}`
    : point
      ? en
        ? "Position given, no place name"
        : "좌표만 있고 지명은 없음"
      : en
        ? "No position in the source"
        : "자료에 위치 없음";
  return (
    <p className="text-micro leading-snug" style={{ color: c.muted }} data-watch-place>
      {en ? "Where: " : "위치: "}
      {point && onFlyTo ? (
        <button
          type="button"
          onClick={() => onFlyTo(point.lat, point.lng)}
          className="underline"
          style={{ color: c.ink }}
          data-watch-flyto
          title={en ? "Fly the globe there" : "지구본을 그 자리로 보냅니다"}
        >
          {label} {en ? "· show on globe" : "· 지도에서 보기"}
        </button>
      ) : (
        label
      )}
    </p>
  );
}

function SignalRow({
  row,
  en,
  c,
  onFlyTo,
}: {
  row: WatchSignal | AgendaRow;
  en: boolean;
  c: BriefingPalette;
  onFlyTo?: (lat: number, lng: number) => void;
}) {
  const kind = WATCH_KIND_LABEL[row.kind];
  const theater = row.theater ? WARNING_THEATER_LABEL[row.theater] : null;
  return (
    <>
      <p className="text-micro leading-snug" style={{ color: c.muted }}>
        <span className="font-semibold" style={{ color: c.warm }}>
          {en ? kind.en : kind.ko}
        </span>
        {theater ? ` · ${en ? theater.en : theater.ko}` : ""} · {en ? row.when.en : row.when.ko}
      </p>
      <p className="text-micro font-semibold leading-snug" style={{ color: c.ink }}>
        {en ? row.title.en : row.title.ko}
      </p>
      {"lat" in row ? <SignalPlace row={row} en={en} c={c} onFlyTo={onFlyTo} /> : null}
      <p className="text-micro leading-snug" style={{ color: c.muted }}>
        {en ? "Source: " : "출처: "}
        {row.sourceUrl ? (
          <a href={row.sourceUrl} target="_blank" rel="noreferrer" className="underline" style={{ color: c.ink }}>
            {(en ? row.sourceName.en : row.sourceName.ko) || (en ? "original" : "원문")}
          </a>
        ) : (
          (en ? row.sourceName.en : row.sourceName.ko) || (en ? "not given" : "표기 없음")
        )}
      </p>
    </>
  );
}

function WatchView({
  watch,
  en,
  c,
  onFlyTo,
}: {
  watch: IntelWatch;
  en: boolean;
  c: BriefingPalette;
  onFlyTo?: (lat: number, lng: number) => void;
}) {
  return (
    <div data-intel-watch-signals>
      {watch.watchSignals.length === 0 ? (
        <p className="text-micro" style={{ color: c.muted }}>
          {en
            ? "Nothing on the lists for the next 48 hours: no official date, exercise, fresh military navigation warning or fleet movement report."
            : "앞으로 48시간 안에 잡힌 공식 일정·훈련, 최근 나온 군사 항행경보·함대 이동 보도가 없습니다."}
        </p>
      ) : (
        <ul className="space-y-1">
          {watch.watchSignals.map((row) => (
            <li key={row.id} className="rounded-[2px] border px-2 py-1.5" style={{ borderColor: c.rule, background: c.card }}>
              <SignalRow row={row} en={en} c={c} onFlyTo={onFlyTo} />
            </li>
          ))}
        </ul>
      )}
      {watch.navalFailed || watch.exercisesFailed ? (
        <p className="mt-1.5 text-micro" style={{ color: c.alert }} role="status">
          {en
            ? `Could not fetch ${[watch.navalFailed ? "navigation warnings" : null, watch.exercisesFailed ? "exercises" : null].filter(Boolean).join(" and ")} this time.`
            : `이번에 ${[watch.navalFailed ? "항행경보" : null, watch.exercisesFailed ? "훈련 일정" : null].filter(Boolean).join("·")}을 받지 못했습니다.`}
        </p>
      ) : null}
      <p className="mt-2 text-micro leading-relaxed" style={{ color: c.muted }}>
        {en
          ? "Troop movements on land: coming soon. Ground force movements are not on this list yet."
          : "지상 병력 이동: 준비 중. 땅 위 병력 움직임은 아직 이 목록에 넣지 않습니다."}
      </p>
    </div>
  );
}

/**
 * 이번 주 바깥의 선거·당대회. 예전에는 상단 「각국 정치일정」 쪽지에 따로 있었는데,
 * 일정이 두 군데 나오지 않도록 이 판 한곳으로 모았다(2026-12-12).
 */
function LaterSchedules({ watch, en, c }: { watch: IntelWatch; en: boolean; c: BriefingPalette }) {
  const shown = new Set(watch.agenda.map((r) => r.id));
  const rows = orderedSchedules(watch.now).filter((r) => !shown.has(`schedule:${r.id}`));
  if (rows.length === 0) return null;
  return (
    <details className="mt-2" data-intel-later-schedules>
      <summary className="text-micro font-semibold" style={{ color: c.ink }}>
        {en ? `Later elections and party congresses (${rows.length})` : `이후 선거·당대회 ${rows.length}건`}
      </summary>
      <ul className="mt-1 space-y-1">
        {rows.map((row) => (
          <li key={row.id} className="border-t pt-1 text-micro leading-snug" style={{ borderColor: c.rule, color: c.body }}>
            <span className="font-semibold" style={{ color: c.ink }}>
              {en ? row.countryEn : row.countryKo} · {en ? row.titleEn : row.titleKo}
            </span>
            <span style={{ color: c.muted }}> · {en ? row.whenEn : row.whenKo} · </span>
            <a href={row.sourceUrl} target="_blank" rel="noreferrer" className="underline" style={{ color: c.muted }}>
              {en ? row.sourceNameEn : row.sourceNameKo}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

function AgendaView({
  watch,
  en,
  onOpenCase,
  c,
}: {
  watch: IntelWatch;
  en: boolean;
  onOpenCase?: (id: string) => void;
  c: BriefingPalette;
}) {
  return (
    <div data-intel-week-agenda>
      {watch.agenda.length === 0 ? (
        <p className="text-micro" style={{ color: c.muted }}>
          {en
            ? "No official date or exercise on the lists for the next 7 days."
            : "앞으로 7일 안에 목록에 잡힌 공식 일정·훈련이 없습니다."}
        </p>
      ) : (
        <ul className="space-y-1">
          {watch.agenda.map((row) => (
            <li key={row.id} className="rounded-[2px] border px-2 py-1.5" style={{ borderColor: c.rule, background: c.card }}>
              <SignalRow row={row} en={en} c={c} />
              {row.caseId && onOpenCase ? (
                <button
                  type="button"
                  onClick={() => onOpenCase(row.caseId!)}
                  className="mt-0.5 block w-full truncate text-left text-micro underline"
                  style={{ color: c.ink }}
                  data-intel-agenda-case={row.caseId}
                >
                  {en ? "Related case file: " : "관련 사건 파일: "}
                  {row.caseTitle}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <LaterSchedules watch={watch} en={en} c={c} />
      <p className="mt-2 text-micro leading-relaxed" style={{ color: c.muted }}>
        {en
          ? "Summits and votes at international bodies: coming soon. Only national dates and exercises are listed for now."
          : "정상회담·국제기구 표결 일정: 준비 중. 지금은 국가 중대 일정과 훈련 일정만 싣습니다."}
      </p>
    </div>
  );
}

/**
 * 정보 브리핑 판 — 징후 평가 · 주시 신호(48시간) · 이번 주 국제 일정.
 * 웹 상단 요약 바에서 펼치면 터미널 판(tone="terminal"), 폰 사건 탭·요약 데스크는 종이 판(기본)이다.
 */
export function IntelBriefingPanel({
  watch,
  en,
  onOpenCase,
  onFlyTo,
  initialTab = "warnings",
  className = "",
  tone = "paper",
}: {
  watch: IntelWatch;
  en: boolean;
  onOpenCase?: (id: string) => void;
  /** 주시 신호의 위치를 누르면 부른다. 없으면 위치만 적는다 */
  onFlyTo?: (lat: number, lng: number) => void;
  initialTab?: IntelBriefingTab;
  className?: string;
  /** paper — 종이 판(기본). terminal — 흑요석 상황 알약 판 */
  tone?: BriefingTone;
}) {
  const [tab, setTab] = useState<IntelBriefingTab>(initialTab);
  const c = tone === "terminal" ? TERMINAL_PALETTE : PAPER_PALETTE;
  const tabs: { id: IntelBriefingTab; ko: string; en: string }[] = [
    { id: "warnings", ko: "징후 평가", en: "Indications" },
    { id: "watch", ko: "주시 신호 48시간", en: "Watch, next 48h" },
    { id: "agenda", ko: "이번 주 일정", en: "This week" },
  ];
  return (
    <section className={className} style={{ color: c.ink }} data-intel-briefing-panel data-briefing-tone={tone}>
      <div className="flex gap-1" role="tablist" aria-label={en ? "Intelligence briefing" : "정보 브리핑"}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className="rounded-[2px] border px-2 py-0.5 font-mono text-micro font-semibold uppercase tracking-[0.06em]"
            style={{
              borderColor: tab === t.id ? c.tabActiveBg : c.rule,
              background: tab === t.id ? c.tabActiveBg : c.paper,
              color: tab === t.id ? c.tabActiveFg : c.ink,
            }}
            data-intel-briefing-tab={t.id}
          >
            {en ? t.en : t.ko}
          </button>
        ))}
      </div>
      <div className="mt-2">
        {tab === "warnings" ? <WarningsView watch={watch} en={en} onOpenCase={onOpenCase} c={c} /> : null}
        {tab === "watch" ? <WatchView watch={watch} en={en} c={c} onFlyTo={onFlyTo} /> : null}
        {tab === "agenda" ? <AgendaView watch={watch} en={en} onOpenCase={onOpenCase} c={c} /> : null}
      </div>
    </section>
  );
}
