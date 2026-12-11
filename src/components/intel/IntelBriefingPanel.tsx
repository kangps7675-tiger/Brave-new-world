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

const PAPER = "#F5EFE4";
const CARD = "#FBF6EA";
const INK = "#141310";
const BODY = "#3A3327";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";
const WARM = "#8A5A12";
const ALERT = "#8B2E1F";

const LEVEL_INK: Record<number, { bg: string; fg: string }> = {
  0: { bg: "#E9DFCC", fg: INK },
  1: { bg: "#6B6459", fg: "#F2EFE6" },
  2: { bg: "#8A5A12", fg: "#FBF3E2" },
  3: { bg: "#8B2E1F", fg: "#FBF3E2" },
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

function SourceLine({ row, en }: { row: WarningBasis; en: boolean }) {
  const outlets =
    row.sources.length > 0
      ? en
        ? `${row.independentCount} outlet${row.independentCount === 1 ? "" : "s"}: ${row.sources.join(", ")}`
        : `매체 ${row.independentCount}곳: ${row.sources.join(", ")}`
      : en
        ? "No outlet report"
        : "매체 보도 없음";
  return (
    <p className="mt-0.5 text-micro leading-snug" style={{ color: MUTED }} data-intel-warning-sources={row.id}>
      {outlets}
      {row.docs.map((doc) => (
        <span key={doc.url}>
          {" · "}
          <a href={doc.url} target="_blank" rel="noreferrer" className="underline" style={{ color: INK }}>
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
}: {
  row: WarningBasis;
  en: boolean;
  onOpenCase?: (id: string) => void;
}) {
  return (
    <li className="border-t pt-1" style={{ borderColor: RULE }}>
      <p className="text-micro leading-snug" style={{ color: BODY }}>
        <span className="font-semibold" style={{ color: INK }}>
          {en ? row.label.en : row.label.ko}
        </span>
        <span style={{ color: MUTED }}> · {clock(row.at, en)}</span>
      </p>
      {onOpenCase ? (
        <button
          type="button"
          onClick={() => onOpenCase(row.id)}
          className="block w-full text-left text-micro font-semibold leading-snug underline"
          style={{ color: INK }}
        >
          {row.title}
        </button>
      ) : (
        <p className="text-micro font-semibold leading-snug" style={{ color: INK }}>
          {row.title}
        </p>
      )}
      <SourceLine row={row} en={en} />
    </li>
  );
}

function TheaterCard({
  w,
  en,
  onOpenCase,
}: {
  w: TheaterWarning;
  en: boolean;
  onOpenCase?: (id: string) => void;
}) {
  const ink = LEVEL_INK[w.level];
  return (
    <li
      className="rounded-sm border px-2.5 py-2"
      style={{ borderColor: w.changed ? WARM : RULE, background: CARD }}
      data-intel-warning-theater={w.theater}
      data-intel-warning-level={w.level}
      data-intel-warning-changed={w.changed ? "1" : "0"}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-caption font-bold" style={{ color: INK }}>
          {en ? w.label.en : w.label.ko}
        </span>
        <span className="rounded-sm px-1.5 py-0.5 text-micro font-semibold" style={{ background: ink.bg, color: ink.fg }}>
          {en ? w.levelLabel.en : w.levelLabel.ko}
        </span>
        {w.changed && w.log[0] ? (
          <span className="text-micro font-semibold" style={{ color: WARM }}>
            {en ? "Changed: " : "바뀜: "}
            {warningChangeText(w.log[0], en)}
          </span>
        ) : null}
      </div>

      {w.basis.length > 0 ? (
        <>
          <p className="mt-1 text-micro font-semibold" style={{ color: MUTED }}>
            {en ? "Why this step" : "이 단계인 근거"}
          </p>
          <ul className="mt-0.5 space-y-1">
            {w.basis.map((row) => (
              <BasisRow key={row.id} row={row} en={en} onOpenCase={onOpenCase} />
            ))}
          </ul>
        </>
      ) : null}

      {w.unconfirmed.length > 0 ? (
        <>
          <p className="mt-1.5 text-micro font-semibold" style={{ color: ALERT }}>
            {en ? "Unconfirmed indications (not counted in the step)" : "미확인 징후 (단계에 넣지 않음)"}
          </p>
          <ul className="mt-0.5 space-y-1" data-intel-warning-unconfirmed={w.theater}>
            {w.unconfirmed.map((row) => (
              <BasisRow key={row.id} row={row} en={en} onOpenCase={onOpenCase} />
            ))}
          </ul>
        </>
      ) : null}

      {w.nextStepDownAt !== null ? (
        <p className="mt-1.5 text-micro" style={{ color: MUTED }}>
          {en
            ? `With no new indication, this steps down one level at ${clock(w.nextStepDownAt, true)}.`
            : `새 징후가 없으면 ${clock(w.nextStepDownAt, false)}에 한 단계 내려갑니다.`}
        </p>
      ) : null}

      {w.log.length > 0 ? (
        <details className="mt-1" data-intel-warning-log={w.theater}>
          <summary className="text-micro font-semibold" style={{ color: INK }}>
            {en ? `Change log (${w.log.length})` : `변화 기록 ${w.log.length}건`}
          </summary>
          <ol className="mt-0.5 space-y-0.5">
            {w.log.map((c) => (
              <li key={`${c.at}-${c.to}`} className="text-micro leading-snug" style={{ color: BODY }}>
                <span className="tabular-nums" style={{ color: MUTED }}>
                  {clock(c.at, en)}
                </span>{" "}
                {warningChangeText(c, en)}
                {c.causeTitle ? <span style={{ color: MUTED }}> · {c.causeTitle}</span> : null}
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
}: {
  watch: IntelWatch;
  en: boolean;
  onOpenCase?: (id: string) => void;
}) {
  return (
    <div data-intel-warnings>
      {watch.theaters.length === 0 ? (
        <p className="text-micro" style={{ color: MUTED }}>
          {en
            ? "No theater has a raised step backed by evidence in the last 7 days."
            : "최근 7일 안에 근거로 올라간 단계가 있는 전장은 없습니다."}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {watch.theaters.map((w) => (
            <TheaterCard key={w.theater} w={w} en={en} onOpenCase={onOpenCase} />
          ))}
        </ul>
      )}
      <p className="mt-2 text-micro leading-relaxed" style={{ color: MUTED }}>
        {en
          ? `This is an assessment of indications already received, not a forecast. A theater's step rises only when ${WARNING_MIN_INDEPENDENT_SOURCES} or more independent outlets reported it or a government document is attached. With no new indication it drops one step every ${STEP_HOURS} hours.`
          : `이미 들어온 징후를 평가한 것이고 예측이 아닙니다. 서로 다른 독립 매체 ${WARNING_MIN_INDEPENDENT_SOURCES}곳 이상이 보도했거나 정부 문서가 붙어야 전장 단계를 올립니다. 새 징후가 없으면 ${STEP_HOURS}시간마다 한 단계씩 내려갑니다.`}
      </p>
    </div>
  );
}

function SignalRow({ row, en }: { row: WatchSignal | AgendaRow; en: boolean }) {
  const kind = WATCH_KIND_LABEL[row.kind];
  const theater = row.theater ? WARNING_THEATER_LABEL[row.theater] : null;
  return (
    <>
      <p className="text-micro leading-snug" style={{ color: MUTED }}>
        <span className="font-semibold" style={{ color: WARM }}>
          {en ? kind.en : kind.ko}
        </span>
        {theater ? ` · ${en ? theater.en : theater.ko}` : ""} · {en ? row.when.en : row.when.ko}
      </p>
      <p className="text-micro font-semibold leading-snug" style={{ color: INK }}>
        {en ? row.title.en : row.title.ko}
      </p>
      <p className="text-micro leading-snug" style={{ color: MUTED }}>
        {en ? "Source: " : "출처: "}
        {row.sourceUrl ? (
          <a href={row.sourceUrl} target="_blank" rel="noreferrer" className="underline" style={{ color: INK }}>
            {(en ? row.sourceName.en : row.sourceName.ko) || (en ? "original" : "원문")}
          </a>
        ) : (
          (en ? row.sourceName.en : row.sourceName.ko) || (en ? "not given" : "표기 없음")
        )}
      </p>
    </>
  );
}

function WatchView({ watch, en }: { watch: IntelWatch; en: boolean }) {
  return (
    <div data-intel-watch-signals>
      {watch.watchSignals.length === 0 ? (
        <p className="text-micro" style={{ color: MUTED }}>
          {en
            ? "Nothing on the lists for the next 48 hours: no official date, exercise, fresh military navigation warning or fleet movement report."
            : "앞으로 48시간 안에 잡힌 공식 일정·훈련, 최근 나온 군사 항행경보·함대 이동 보도가 없습니다."}
        </p>
      ) : (
        <ul className="space-y-1">
          {watch.watchSignals.map((row) => (
            <li key={row.id} className="rounded-sm border px-2 py-1.5" style={{ borderColor: RULE, background: CARD }}>
              <SignalRow row={row} en={en} />
            </li>
          ))}
        </ul>
      )}
      {watch.navalFailed || watch.exercisesFailed ? (
        <p className="mt-1.5 text-micro" style={{ color: ALERT }} role="status">
          {en
            ? `Could not fetch ${[watch.navalFailed ? "navigation warnings" : null, watch.exercisesFailed ? "exercises" : null].filter(Boolean).join(" and ")} this time.`
            : `이번에 ${[watch.navalFailed ? "항행경보" : null, watch.exercisesFailed ? "훈련 일정" : null].filter(Boolean).join("·")}을 받지 못했습니다.`}
        </p>
      ) : null}
      <p className="mt-2 text-micro leading-relaxed" style={{ color: MUTED }}>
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
function LaterSchedules({ watch, en }: { watch: IntelWatch; en: boolean }) {
  const shown = new Set(watch.agenda.map((r) => r.id));
  const rows = orderedSchedules(watch.now).filter((r) => !shown.has(`schedule:${r.id}`));
  if (rows.length === 0) return null;
  return (
    <details className="mt-2" data-intel-later-schedules>
      <summary className="text-micro font-semibold" style={{ color: INK }}>
        {en ? `Later elections and party congresses (${rows.length})` : `이후 선거·당대회 ${rows.length}건`}
      </summary>
      <ul className="mt-1 space-y-1">
        {rows.map((row) => (
          <li key={row.id} className="border-t pt-1 text-micro leading-snug" style={{ borderColor: RULE, color: BODY }}>
            <span className="font-semibold" style={{ color: INK }}>
              {en ? row.countryEn : row.countryKo} · {en ? row.titleEn : row.titleKo}
            </span>
            <span style={{ color: MUTED }}> · {en ? row.whenEn : row.whenKo} · </span>
            <a href={row.sourceUrl} target="_blank" rel="noreferrer" className="underline" style={{ color: MUTED }}>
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
}: {
  watch: IntelWatch;
  en: boolean;
  onOpenCase?: (id: string) => void;
}) {
  return (
    <div data-intel-week-agenda>
      {watch.agenda.length === 0 ? (
        <p className="text-micro" style={{ color: MUTED }}>
          {en
            ? "No official date or exercise on the lists for the next 7 days."
            : "앞으로 7일 안에 목록에 잡힌 공식 일정·훈련이 없습니다."}
        </p>
      ) : (
        <ul className="space-y-1">
          {watch.agenda.map((row) => (
            <li key={row.id} className="rounded-sm border px-2 py-1.5" style={{ borderColor: RULE, background: CARD }}>
              <SignalRow row={row} en={en} />
              {row.caseId && onOpenCase ? (
                <button
                  type="button"
                  onClick={() => onOpenCase(row.caseId!)}
                  className="mt-0.5 block w-full truncate text-left text-micro underline"
                  style={{ color: INK }}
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
      <LaterSchedules watch={watch} en={en} />
      <p className="mt-2 text-micro leading-relaxed" style={{ color: MUTED }}>
        {en
          ? "Summits and votes at international bodies: coming soon. Only national dates and exercises are listed for now."
          : "정상회담·국제기구 표결 일정: 준비 중. 지금은 국가 중대 일정과 훈련 일정만 싣습니다."}
      </p>
    </div>
  );
}

/**
 * 정보 브리핑 판 — 징후 평가 · 주시 신호(48시간) · 이번 주 국제 일정.
 * 웹 상단 요약 바에서 펼치고, 폰 사건 탭에도 같은 판을 놓는다.
 */
export function IntelBriefingPanel({
  watch,
  en,
  onOpenCase,
  initialTab = "warnings",
  className = "",
}: {
  watch: IntelWatch;
  en: boolean;
  onOpenCase?: (id: string) => void;
  initialTab?: IntelBriefingTab;
  className?: string;
}) {
  const [tab, setTab] = useState<IntelBriefingTab>(initialTab);
  const tabs: { id: IntelBriefingTab; ko: string; en: string }[] = [
    { id: "warnings", ko: "징후 평가", en: "Indications" },
    { id: "watch", ko: "주시 신호 48시간", en: "Watch, next 48h" },
    { id: "agenda", ko: "이번 주 일정", en: "This week" },
  ];
  return (
    <section className={className} style={{ color: INK }} data-intel-briefing-panel>
      <div className="flex gap-1" role="tablist" aria-label={en ? "Intelligence briefing" : "정보 브리핑"}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className="rounded-sm border px-2 py-0.5 text-micro font-semibold"
            style={{
              borderColor: tab === t.id ? INK : RULE,
              background: tab === t.id ? INK : PAPER,
              color: tab === t.id ? PAPER : INK,
            }}
            data-intel-briefing-tab={t.id}
          >
            {en ? t.en : t.ko}
          </button>
        ))}
      </div>
      <div className="mt-2">
        {tab === "warnings" ? <WarningsView watch={watch} en={en} onOpenCase={onOpenCase} /> : null}
        {tab === "watch" ? <WatchView watch={watch} en={en} /> : null}
        {tab === "agenda" ? <AgendaView watch={watch} en={en} onOpenCase={onOpenCase} /> : null}
      </div>
    </section>
  );
}
