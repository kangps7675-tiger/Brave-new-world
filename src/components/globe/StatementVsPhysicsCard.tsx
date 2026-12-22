"use client";

import { useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { baselineChipTone } from "@/lib/signalBaseline";
import {
  BASELINE_MISSING_LABEL,
  SVP_LABELS,
  baselineIndicatorText,
  statementVsPhysicsReasonLabel,
  statementVsPhysicsStatusLabel,
  type BaselineIndicator,
  type PhysicalAxisEval,
  type StatementClaim,
  type StatementVsPhysicsBoard,
  type StatementVsPhysicsRow,
  type SvpLang,
} from "@/lib/statementVsPhysics";

/**
 * 「발표 vs 물리」 어긋남 대조 + 평시 30일 대비 배수 카드.
 *
 * 공개 발표 문구(완화·부인·정상 주장)와 같은 시간대 물리 지표(군용기·GPS 재밍·훈련/NAVAREA·
 * 열점/지진·BGP·UKMTO·인터넷 차단·AIS 군함)를 화약고별로 나란히 놓는다.
 *
 * 지키는 것
 *  - 단정하지 않는다 — 「공개 발표 문구와 동시간대 물리 지표 간 괴리 관측」 수준으로만 적는다.
 *  - 한쪽 자료가 비면 「대조 불가 · 데이터 미수신」과 사유를 적는다.
 *  - 30일 기준선 표본이 없는 지표는 숫자 없이 「기준선 미확보」로 둔다.
 *  - 정적 카드다. 새 애니메이션·그림자·블러를 넣지 않는다(다른 화약고 레이더와 같은 다크 터미널 결).
 */

const TERM = {
  line: "#334155",
  amber: "#f59e0b",
  cyan: "#22d3ee",
  red: "#f87171",
  green: "#34d399",
  slate: "#94a3b8",
} as const;

/** 처음에 펼쳐 보이는 화약고 수 */
export const SVP_INITIAL_VISIBLE = 6;

const STATUS_COLOR: Record<StatementVsPhysicsRow["status"], string> = {
  divergence: TERM.amber,
  "no-divergence": TERM.green,
  unavailable: TERM.slate,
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

export type StatementVsPhysicsCardProps = {
  board: StatementVsPhysicsBoard;
  lang: LabelLanguage;
  loading?: boolean;
  onFlyTo?: (lat: number, lng: number, altitude?: number) => void;
};

function StatementLine({ claim, en }: { claim: StatementClaim; en: boolean }) {
  const lang: SvpLang = en ? "en" : "ko";
  const title = en ? claim.titleEn : claim.titleKo;
  const source = en ? claim.sourceEn : claim.sourceKo;
  const when = evidenceTime(claim.publishedAt);
  const toneLabel = claim.tone === "denial" ? SVP_LABELS.denialTone[lang] : SVP_LABELS.calmTone[lang];
  return (
    <li data-svp-statement={claim.docId} className="text-micro leading-snug text-cv-termText2">
      <a
        href={claim.url}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold underline decoration-1 underline-offset-2 hover:text-cv-amberText"
      >
        {title} ↗
      </a>
      <span className="ml-1 font-mono text-micro text-cv-termMuted">
        [{source}
        {claim.partyOnly ? ` · ${SVP_LABELS.partyOnlySuffix[lang]}` : ""}
        {when ? ` · ${when}` : ""}]{" "}
        {toneLabel}: “{claim.matchedTerm}” · {claim.matchedKeyword}
      </span>
    </li>
  );
}

function PhysicalLine({ axis, en }: { axis: PhysicalAxisEval; en: boolean }) {
  return (
    <li
      data-svp-physical-axis={axis.id}
      data-svp-physical-state={axis.state}
      className="text-micro leading-snug text-cv-termText2"
    >
      <span className="font-semibold text-cv-termText">{en ? axis.labelEn : axis.labelKo}</span>{" "}
      <span>{en ? axis.detailEn : axis.detailKo}</span>
      {axis.evidence.length > 0 ? (
        <ul className="mt-0.5 space-y-0.5 pl-2">
          {axis.evidence.slice(0, 2).map((ev, i) => {
            const when = evidenceTime(ev.at);
            const label = en ? ev.labelEn : ev.labelKo;
            return (
              <li key={i} className="font-mono text-micro leading-snug text-cv-termMuted">
                [{ev.source}
                {when ? ` · ${when}` : ""}]{" "}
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

function BaselineLine({ item, en }: { item: BaselineIndicator; en: boolean }) {
  const lang: SvpLang = en ? "en" : "ko";
  const ok = Boolean(item.baseline && item.baseline.status === "ok" && item.baseline.multiple != null);
  const tone = baselineChipTone(item.baseline);
  const color = !ok
    ? TERM.slate
    : tone === "extreme"
      ? TERM.red
      : tone === "elevated"
        ? TERM.amber
        : TERM.cyan;
  return (
    <li
      data-svp-baseline={item.id}
      data-svp-baseline-state={ok ? "ok" : "missing"}
      className="flex flex-wrap items-baseline gap-x-1.5 text-micro leading-snug"
    >
      <span className="text-cv-termText2">{en ? item.labelEn : item.labelKo}</span>
      <span className="font-mono font-semibold tabular-nums" style={{ color }}>
        {baselineIndicatorText(item, lang)}
      </span>
      <span className="font-mono text-micro text-cv-termMuted">{en ? item.noteEn : item.noteKo}</span>
    </li>
  );
}

function SvpRow({
  row,
  rank,
  en,
  onFlyTo,
}: {
  row: StatementVsPhysicsRow;
  rank: number;
  en: boolean;
  onFlyTo?: (lat: number, lng: number, altitude?: number) => void;
}) {
  const lang: SvpLang = en ? "en" : "ko";
  const statusColor = STATUS_COLOR[row.status];
  const reason = statementVsPhysicsReasonLabel(row.unavailableReason, lang);
  const physicalKnown = row.physicalActive.length + row.physicalClearCount;
  const physicalTotal = physicalKnown + row.physicalUnknown.length;
  return (
    <li
      data-svp-row={row.flashpointId}
      data-svp-status={row.status}
      data-svp-reason={row.unavailableReason ?? ""}
      className="rounded-[2px] border border-cv-termLine bg-cv-termPanel"
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-2.5 py-1.5">
        <span className="font-mono text-micro tabular-nums text-cv-termMuted">{String(rank).padStart(2, "0")}</span>
        <span className="text-micro font-semibold text-cv-termText">{en ? row.nameEn : row.nameKo}</span>
        <span className="min-w-0 truncate font-mono text-micro text-cv-termMuted">
          {en ? row.placeEn : row.placeKo}
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          <span
            data-svp-status-badge
            className="rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
            style={{ borderColor: statusColor, color: statusColor }}
          >
            {statementVsPhysicsStatusLabel(row.status, lang)}
          </span>
          <span className="font-mono text-micro text-cv-termMuted">
            {en
              ? `statements ${row.statements.length} · physical on ${row.physicalActive.length}/${physicalTotal}`
              : `발표 ${row.statements.length}건 · 물리 활성 ${row.physicalActive.length}/${physicalTotal}`}
          </span>
        </span>
      </div>
      <div className="border-t border-cv-termLine bg-cv-termBg px-2.5 py-1.5">
        {row.status === "unavailable" ? (
          <p data-svp-reason-line className="text-micro leading-snug text-cv-termMuted">
            {statementVsPhysicsStatusLabel("unavailable", lang)}
            {reason ? ` — ${reason}` : ""}
            {row.physicalUnknown.length > 0
              ? en
                ? ` (unavailable: ${row.physicalUnknown.map((u) => u.labelEn).join(", ")})`
                : ` (확인 불가: ${row.physicalUnknown.map((u) => u.labelKo).join(", ")})`
              : ""}
          </p>
        ) : null}
        {row.statements.length > 0 ? (
          <div data-svp-statements className="mb-1">
            <p className="font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-termMuted">
              {en
                ? `Statement side · calm, denial or normal-claim wording (${row.statements.length})`
                : `발표 측 · 완화·부인·정상 주장 문구 (${row.statements.length})`}
            </p>
            <ul className="mt-0.5 space-y-0.5">
              {row.statements.map((claim) => (
                <StatementLine key={claim.docId} claim={claim} en={en} />
              ))}
            </ul>
          </div>
        ) : null}
        {row.physicalActive.length > 0 ? (
          <div data-svp-physical>
            <p className="font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-termMuted">
              {en ? `Physical side · active signals (${row.physicalActive.length})` : `물리 측 · 활성 신호 (${row.physicalActive.length})`}
            </p>
            <ul className="mt-0.5 space-y-0.5">
              {row.physicalActive.map((axis) => (
                <PhysicalLine key={axis.id} axis={axis} en={en} />
              ))}
            </ul>
          </div>
        ) : row.status === "no-divergence" ? (
          <p data-svp-physical-clear className="text-micro leading-snug text-cv-termMuted">
            {en
              ? `Physical side · no active signal (${physicalKnown}/${physicalTotal} axes received)`
              : `물리 측 · 활성 신호 없음 (${physicalKnown}/${physicalTotal}축 수신 기준)`}
          </p>
        ) : null}
        {row.baselines.length > 0 ? (
          <div data-svp-baselines className="mt-1 border-t border-cv-termLine/60 pt-1">
            <p className="font-mono text-micro font-semibold uppercase tracking-[0.06em] text-cv-termMuted">
              {en ? `${SVP_LABELS.baselineHeading.en} · 30d` : `${SVP_LABELS.baselineHeading.ko} · 30일`}
            </p>
            <ul className="mt-0.5 space-y-0.5">
              {row.baselines.map((item) => (
                <BaselineLine key={item.id} item={item} en={en} />
              ))}
            </ul>
          </div>
        ) : null}
        {onFlyTo ? (
          <div className="mt-1 flex justify-end">
            <button
              type="button"
              data-svp-flyto={row.flashpointId}
              onClick={() => onFlyTo(row.lat, row.lng, 0.55)}
              className={FOCUSABLE_BTN}
            >
              {en ? "Show on globe" : "지구본에서 보기"}
            </button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function StatementVsPhysicsCard({
  board,
  lang,
  loading = false,
  onFlyTo,
}: StatementVsPhysicsCardProps) {
  const en = lang === "en";
  const [showAll, setShowAll] = useState(false);
  const rows = board.rows;
  const visibleRows = showAll ? rows : rows.slice(0, SVP_INITIAL_VISIBLE);
  const hiddenCount = rows.length - visibleRows.length;
  const { counts } = board;

  return (
    <section data-svp-card className="rounded-[2px] border border-cv-termLine bg-cv-termBg p-3">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 className="font-mono text-caption font-semibold uppercase tracking-[0.06em]" style={{ color: TERM.amber }}>
          {en ? SVP_LABELS.title.en : SVP_LABELS.title.ko}
        </h3>
        <span className="font-mono text-micro text-cv-termMuted" data-svp-definition>
          {en ? SVP_LABELS.definition.en : SVP_LABELS.definition.ko}
        </span>
        <span className="ml-auto font-mono text-micro text-cv-termMuted" data-svp-counts>
          {loading
            ? en
              ? "Loading data…"
              : "자료 받는 중…"
            : en
              ? `gap ${counts.divergence} · no gap ${counts.noDivergence} · unavailable ${counts.unavailable} · 30d baseline ${counts.baselineOk} / missing ${counts.baselineMissing}`
              : `괴리 관측 ${counts.divergence} · 괴리 미관측 ${counts.noDivergence} · 대조 불가 ${counts.unavailable} · 30일 기준선 확보 ${counts.baselineOk} / 미확보 ${counts.baselineMissing}`}
        </span>
      </div>
      <p className="mt-1 font-mono text-micro leading-relaxed text-cv-termText2" data-svp-disclaimer>
        {en ? SVP_LABELS.disclaimer.en : SVP_LABELS.disclaimer.ko}
      </p>
      <ul className="mt-2 space-y-1.5" data-svp-rows>
        {visibleRows.map((row, i) => (
          <SvpRow key={row.flashpointId} row={row} rank={i + 1} en={en} onFlyTo={onFlyTo} />
        ))}
      </ul>
      {rows.length > SVP_INITIAL_VISIBLE ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1" data-svp-collapse>
          <span className="font-mono text-micro text-cv-termMuted" data-svp-collapse-summary>
            {showAll
              ? en
                ? `Showing all ${rows.length} flashpoints`
                : `전체 ${rows.length}곳 표시 중`
              : en
                ? `Top ${visibleRows.length} shown · ${hiddenCount} collapsed`
                : `상위 ${visibleRows.length}곳 표시 · 나머지 ${hiddenCount}곳 접힘`}
          </span>
          <button
            type="button"
            data-svp-toggle
            data-svp-expanded={showAll ? "true" : "false"}
            aria-expanded={showAll}
            onClick={() => setShowAll((v) => !v)}
            className={`${FOCUSABLE_BTN} border-cv-amber/60 text-cv-amberText`}
          >
            {showAll
              ? en
                ? "Collapse list"
                : "목록 접기"
              : en
                ? `Show all ${rows.length} flashpoints`
                : `전체 ${rows.length}곳 보기`}
          </button>
        </div>
      ) : null}
      <p className="mt-2 font-mono text-micro leading-relaxed text-cv-termMuted" data-svp-sources>
        {en
          ? `Sources: official docs (/api/official-docs) · pre-conflict radar feeds (ADS-B · GPSJam.org · NAVAREA · drills · USGS · NASA FIRMS · RIPE NCC RIPEstat) · UKMTO · Georgia Tech IODA · AIS (D1) · IMF PortWatch · D1 signal_baseline_daily. 30-day baseline: 7-day average ÷ 30-day average for chokepoint transits, current peak thermal FRP ÷ 30-day daily mean. Indicators without a 30-day series stay as "${BASELINE_MISSING_LABEL.en}".`
          : `출처: 공식 문서(/api/official-docs) · 화약고 레이더 피드(ADS-B · GPSJam.org · NAVAREA · 훈련 공시 · USGS · NASA FIRMS · RIPE NCC RIPEstat) · UKMTO · Georgia Tech IODA · AIS(D1) · IMF PortWatch · D1 signal_baseline_daily. 30일 기준선: 해협 통항량은 최근 7일 평균 ÷ 30일 평균, 에너지 열점은 현재 최대 FRP ÷ 30일 일별 평균. 30일 시계열이 없는 지표는 "${BASELINE_MISSING_LABEL.ko}"로 둡니다.`}
      </p>
    </section>
  );
}

export default StatementVsPhysicsCard;
