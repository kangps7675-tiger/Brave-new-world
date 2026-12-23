"use client";

import { useMemo, useState } from "react";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import {
  WAR_HISTORY_ANALOGS,
  WAR_HISTORY_ERAS,
  WAR_HISTORY_MARKET_VERDICTS,
  WAR_HISTORY_OUTCOMES,
  WAR_HISTORY_SIGNAL_DEFS,
  WAR_HISTORY_SIGNAL_ORDER,
  findWarHistoryAnalog,
  formatSignedPct,
  matchWarHistoryAnalogs,
  summarizeWarHistoryD30,
  warHistoryQuantLine,
  type WarHistoryAnalog,
  type WarHistoryMarketVerdict,
  type WarHistoryMatch,
  type WarHistoryMatchResult,
  type WarHistoryOutcome,
  type WarHistorySignalTag,
} from "@/lib/warHistoryAnalogs";

/** Figma Terminal 팔레트 — 다른 터미널 HUD 부품과 같은 값 */
const TERM = {
  bg: "#02040a",
  panel: "#0f172a",
  raised: "#1e293b",
  line: "#334155",
  amber: "#f59e0b",
  cyan: "#22d3ee",
} as const;

/** 원사료 이미지 — 로드가 깨지면 깨진 아이콘 대신 단정한 아카이브 판을 그린다 */
function ArchiveFrame({ label }: { label: string }) {
  const short = label.length > 26 ? `${label.slice(0, 25)}…` : label;
  return (
    <div
      className="flex h-full w-full items-center justify-center bg-cv-termPanel"
      role="img"
      aria-label={`${label} (이미지 대체 아카이브 판)`}
      data-war-history-image-fallback
    >
      <svg viewBox="0 0 320 200" className="h-full w-full" aria-hidden>
        <rect x="6" y="6" width="308" height="188" fill={TERM.bg} stroke={TERM.line} strokeWidth="1.5" />
        <rect x="16" y="16" width="288" height="168" fill={TERM.panel} stroke={TERM.raised} />
        <line x1="16" y1="52" x2="304" y2="52" stroke={TERM.line} />
        <line x1="16" y1="150" x2="304" y2="150" stroke={TERM.line} />
        <path d="M36 150 L96 110 M76 150 L136 110 M116 150 L176 110 M156 150 L216 110" stroke={TERM.raised} strokeWidth="6" />
        <text x="24" y="40" fill={TERM.amber} fontFamily="monospace" fontSize="12" letterSpacing="1.5">
          ARCHIVE FRAME
        </text>
        <text x="24" y="92" fill="#94a3b8" fontFamily="monospace" fontSize="11">
          {short}
        </text>
        <text x="24" y="172" fill={TERM.cyan} fontFamily="monospace" fontSize="9" letterSpacing="1">
          WIKIMEDIA COMMONS · PUBLIC DOMAIN
        </text>
      </svg>
    </div>
  );
}

function ArchiveImage({ src, alt, label }: { src: string; alt: string; label: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <ArchiveFrame label={label} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover"
      data-war-history-image
    />
  );
}

function SignalChip({
  tag,
  en,
  active,
  onPress,
}: {
  tag: WarHistorySignalTag;
  en: boolean;
  active?: boolean;
  onPress?: () => void;
}) {
  const def = WAR_HISTORY_SIGNAL_DEFS[tag];
  const cls = `rounded-[2px] border px-1.5 py-0.5 font-mono text-micro leading-none transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
    active
      ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
      : "border-cv-termLine bg-cv-termBg text-cv-termText2 hover:border-cv-amber/60 hover:text-cv-termText"
  }`;
  if (!onPress) {
    return (
      <span className={cls} title={def.hint[en ? "en" : "ko"]}>
        {def.label[en ? "en" : "ko"]}
      </span>
    );
  }
  return (
    <button type="button" onClick={onPress} aria-pressed={Boolean(active)} className={cls}>
      {def.label[en ? "en" : "ko"]}
    </button>
  );
}

function OutcomeBadge({ outcome, en }: { outcome: WarHistoryOutcome; en: boolean }) {
  const escalated = outcome === "escalated";
  return (
    <span
      data-war-history-outcome={outcome}
      className="inline-flex shrink-0 items-center rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
      style={{
        borderColor: escalated ? TERM.amber : TERM.cyan,
        color: escalated ? TERM.amber : TERM.cyan,
        background: "rgba(2,4,10,0.72)",
      }}
    >
      {WAR_HISTORY_OUTCOMES[outcome][en ? "en" : "ko"]}
    </span>
  );
}

function VerdictBadge({ verdict, en }: { verdict: WarHistoryMarketVerdict; en: boolean }) {
  const style =
    verdict === "faded"
      ? { borderColor: TERM.cyan, color: TERM.cyan }
      : verdict === "held"
        ? { borderColor: TERM.amber, color: TERM.amber }
        : undefined;
  return (
    <span
      data-war-history-verdict={verdict}
      className={`inline-flex shrink-0 items-center rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none ${
        style ? "" : "border-cv-termLine text-cv-termText2"
      }`}
      style={style}
    >
      {WAR_HISTORY_MARKET_VERDICTS[verdict][en ? "en" : "ko"]}
    </span>
  );
}

function ComparisonSourceLinks({ match }: { match: WarHistoryMatch }) {
  const sources = match.analog.marketReaction?.sources ?? [];
  if (sources.length === 0) return null;
  return (
    <ul className="space-y-0.5">
      {sources.map((source) => {
        const href = safeHttpUrl(source.url);
        return (
          <li key={source.url} className="text-micro leading-snug text-cv-termMuted">
            {href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-cv-termLine underline-offset-2 hover:text-cv-amberText"
              >
                {source.name}
              </a>
            ) : (
              source.name
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * 비교표 맨 위 퀀트 요약 바 — 표에 실제로 선 1970년 이후 행의 D+30 변동률만 모은다.
 * 표본이 2건 미만이면 숫자를 내지 않고 「실측 표본 부족」을 그대로 적는다.
 */
function MarketQuantBar({ result, en }: { result: WarHistoryMatchResult; en: boolean }) {
  const lang = en ? "en" : "ko";
  const summary = summarizeWarHistoryD30([...result.compare.escalated, ...result.compare.deescalated]);
  const line = warHistoryQuantLine(summary, lang);
  const details =
    summary.kind === "summary"
      ? summary.samples
          .map((sample) => {
            const basis = sample.basis ? ` (${sample.basis[lang]})` : "";
            return `${sample.title[lang]} ${formatSignedPct(sample.pct)}${basis}`;
          })
          .join("\n")
      : undefined;
  return (
    <div
      data-war-history-quant
      data-war-history-quant-kind={summary.kind}
      className="border-b border-cv-termLine bg-cv-amber/10 px-3 py-2"
      title={details}
    >
      <p className="font-mono text-micro font-semibold uppercase tracking-wide text-cv-amberText">
        {en ? "QUANT · D+30 MEASURED SUMMARY" : "퀀트 · D+30 실측 요약"}
      </p>
      <p className="mt-0.5 font-mono text-micro leading-relaxed text-cv-termText" data-war-history-quant-line>
        {line}
      </p>
    </div>
  );
}

/** TRADER TABLE — D-Day 충격 vs D+30 되돌림·지속, 확전 사례와 불발·되돌림 사례를 나란히 */
function MarketComparisonTable({ result, en }: { result: WarHistoryMatchResult; en: boolean }) {
  const lang = en ? "en" : "ko";
  const groups: {
    outcome: WarHistoryOutcome;
    rows: WarHistoryMatch[];
    empty: string;
    caption: string;
  }[] = [
    {
      outcome: "escalated",
      rows: result.compare.escalated,
      empty: en ? "No escalated case matches these signals." : "이 신호에 겹치는 확전 사례는 아직 없습니다.",
      caption: en ? "Cases that went to war" : "터진 경우",
    },
    {
      outcome: "deescalated",
      rows: result.compare.deescalated,
      empty: en
        ? "No de-escalated · pullback case matches these signals."
        : "이 신호에 겹치는 불발 · 되돌림 사례는 아직 없습니다.",
      caption: en ? "Cases that pulled back without war" : "안 터지고 되돌린 경우",
    },
  ];

  return (
    <section
      data-war-history-compare
      aria-label={en ? "D-Day to D+30 market comparison" : "D-Day에서 D+30까지 시장 등락 비교"}
      className="mb-4 overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termPanel"
    >
      <div className="border-b border-cv-termLine bg-cv-termBg/60 px-3 py-2">
        <p className="font-mono text-micro font-semibold uppercase tracking-wide text-cv-amberText">
          {en ? "D-DAY → D+30 MARKET MOVE · ESCALATED VS PULLED BACK" : "D-DAY → D+30 시장 등락 비교 · 터진 경우 vs 안 터진 경우"}
        </p>
        <p className="mt-0.5 text-micro leading-snug text-cv-termMuted">
          {en
            ? "Compare cases that went to war with counter-cases that pulled back. Market data only from 1970 onward, from the cited sources."
            : "터진 경우와 안 터지고 되돌린 경우를 나란히 둡니다. 시세는 1970년 이후 사례만 출처와 함께 싣습니다."}
        </p>
      </div>
      <MarketQuantBar result={result} en={en} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[46rem] border-collapse text-left">
          <thead>
            <tr className="border-b border-cv-termLine font-mono text-micro uppercase text-cv-termMuted">
              <th className="px-2.5 py-1.5 font-semibold">{en ? "Case" : "사례"}</th>
              <th className="px-2.5 py-1.5 font-semibold">{en ? "D-Day shock" : "D-Day 충격"}</th>
              <th className="px-2.5 py-1.5 font-semibold">{en ? "D+30 pullback / hold" : "D+30 되돌림 · 지속"}</th>
              <th className="px-2.5 py-1.5 font-semibold">{en ? "Source" : "근거"}</th>
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.outcome} data-war-history-compare-group={group.outcome}>
              <tr className="border-y border-cv-termLine bg-cv-termBg/40">
                <td colSpan={4} className="px-2.5 py-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <OutcomeBadge outcome={group.outcome} en={en} />
                    <span className="font-mono text-micro text-cv-termText2">{group.caption}</span>
                  </div>
                </td>
              </tr>
              {group.rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-2.5 py-2 text-micro text-cv-termMuted">
                    {group.empty}
                  </td>
                </tr>
              ) : (
                group.rows.map((match) => {
                  const analog = match.analog;
                  const mr = analog.marketReaction;
                  const comparison = mr?.comparison;
                  return (
                    <tr
                      key={analog.id}
                      data-war-history-compare-row={analog.id}
                      className="border-b border-cv-termLine/60 align-top"
                    >
                      <td className="px-2.5 py-2">
                        <p className="text-micro font-semibold leading-snug text-cv-termText">{analog.title[lang]}</p>
                        <p className="mt-0.5 font-mono text-micro text-cv-termMuted">{analog.years[lang]}</p>
                      </td>
                      {comparison && mr ? (
                        <>
                          <td className="px-2.5 py-2">
                            <p className="font-mono text-micro text-cv-termMuted">{comparison.asset[lang]}</p>
                            <p className="mt-0.5 text-micro leading-relaxed text-cv-termText">{comparison.dDay[lang]}</p>
                          </td>
                          <td className="px-2.5 py-2">
                            <VerdictBadge verdict={comparison.verdict} en={en} />
                            <p className="mt-1 text-micro leading-relaxed text-cv-termText">{comparison.d30[lang]}</p>
                          </td>
                          <td className="px-2.5 py-2">
                            <ComparisonSourceLinks match={match} />
                          </td>
                        </>
                      ) : (
                        <td
                          colSpan={3}
                          className="px-2.5 py-2 text-micro text-cv-termMuted"
                          data-war-history-compare-no-market
                        >
                          {en ? "Before 1970 — excluded from market comparison" : "1970년 이전 — 시세 비교 제외"}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}

function AnalogCard({
  analog,
  en,
  rank,
  matchedTags = [],
}: {
  analog: WarHistoryAnalog;
  en: boolean;
  rank?: number;
  matchedTags?: WarHistorySignalTag[];
}) {
  const lang = en ? "en" : "ko";
  const mr = analog.marketReaction;
  return (
    <article
      data-war-history-card={analog.id}
      className="flex flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termPanel"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-cv-termLine bg-cv-termBg">
        <ArchiveImage src={analog.image.url} alt={analog.image.alt[lang]} label={analog.title[lang]} />
        {rank ? (
          <span
            className="absolute left-2 top-2 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
            style={{ borderColor: TERM.amber, color: TERM.amber, background: "rgba(2,4,10,0.82)" }}
          >
            TOP {rank}
          </span>
        ) : null}
      </div>

      <div className="flex grow flex-col gap-2.5 p-3">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <p className="font-mono text-micro uppercase leading-none" style={{ color: TERM.cyan }}>
              {analog.eraLabel[lang]} · {analog.years[lang]}
            </p>
            <OutcomeBadge outcome={analog.outcome} en={en} />
          </div>
          <h3 className="mt-1 text-body font-semibold leading-snug text-cv-termText">{analog.title[lang]}</h3>
          <p className="mt-0.5 font-mono text-micro text-cv-termMuted">{analog.region[lang]}</p>
        </div>

        {matchedTags.length > 0 ? (
          <div
            data-war-history-matched-tags={analog.id}
            className="rounded-[2px] border border-cv-amber/50 bg-cv-amber/10 px-2 py-1.5"
          >
            <p className="font-mono text-micro font-semibold uppercase text-cv-amberText">
              {en ? `MATCHED SIGNALS · ${matchedTags.length}` : `겹친 신호 ${matchedTags.length}개`}
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {matchedTags.map((tag) => (
                <SignalChip key={tag} tag={tag} en={en} active />
              ))}
            </div>
          </div>
        ) : null}

        <p className="text-meta leading-relaxed text-cv-termText2">{analog.lesson[lang]}</p>

        <div>
          <p className="mb-1 font-mono text-micro uppercase text-cv-termMuted">
            {en ? "SHARED WARNING SIGNS" : "닮은 전조 신호"}
          </p>
          <div className="mb-1.5 flex flex-wrap gap-1">
            {analog.tags.map((tag) => (
              <SignalChip key={tag} tag={tag} en={en} active={matchedTags.includes(tag)} />
            ))}
          </div>
          <ul className="space-y-1">
            {analog.sharedSignals.map((signal) => (
              <li key={signal.en} className="flex gap-1.5 text-micro leading-relaxed text-cv-termText">
                <span aria-hidden className="mt-[0.45rem] h-1 w-1 shrink-0" style={{ background: TERM.amber }} />
                <span>{signal[lang]}</span>
              </li>
            ))}
          </ul>
        </div>

        <ol className="space-y-1.5 border-l border-cv-termLine pl-2.5" data-war-history-phases>
          <li className="text-micro leading-relaxed text-cv-termText2">
            <span className="mr-1.5 font-mono text-cv-amberText">D-30</span>
            {analog.phases.pre[lang].replace(/^D-30\s*·\s*/, "")}
          </li>
          <li className="text-micro leading-relaxed text-cv-termText2">
            <span className="mr-1.5 font-mono" style={{ color: TERM.cyan }}>
              D-Day
            </span>
            {analog.phases.onset[lang].replace(/^D-Day\s*·\s*/, "")}
          </li>
          <li className="text-micro leading-relaxed text-cv-termText2">
            <span className="mr-1.5 font-mono text-cv-termText">D+30</span>
            {analog.phases.after[lang].replace(/^D\+30\s*·\s*/, "")}
          </li>
        </ol>

        <section
          className="border-l-2 bg-cv-termBg/70 px-2.5 py-2"
          style={{ borderColor: TERM.cyan }}
          data-war-history-counter
        >
          <p className="font-mono text-micro font-semibold uppercase" style={{ color: TERM.cyan }}>
            {en ? "WHAT DIFFERS NOW" : "지금과 다른 점 · 반례"}
          </p>
          <p className="mt-1 text-micro leading-relaxed text-cv-termText">{analog.counterThesis[lang]}</p>
        </section>

        {mr ? (
          <section className="border-t border-cv-termLine pt-2" data-war-history-market={analog.id}>
            <p className="font-mono text-micro font-semibold uppercase text-cv-amberText">
              {en ? `MARKET REACTION · ${mr.window.en}` : `당시 시장·원자재 반응 · ${mr.window.ko}`}
            </p>
            <dl className="mt-1.5 space-y-1.5">
              {mr.facts.map((fact) => (
                <div key={fact.label.en}>
                  <dt className="font-mono text-micro text-cv-termMuted">{fact.label[lang]}</dt>
                  <dd className="text-micro leading-relaxed text-cv-termText">{fact.value[lang]}</dd>
                </div>
              ))}
            </dl>
            <ul className="mt-1.5 space-y-0.5">
              {mr.sources.map((source) => {
                const href = safeHttpUrl(source.url);
                return (
                  <li key={source.url} className="text-micro leading-snug text-cv-termMuted">
                    {en ? "Source: " : "출처: "}
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline decoration-cv-termLine underline-offset-2 hover:text-cv-amberText"
                      >
                        {source.name}
                      </a>
                    ) : (
                      source.name
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : (
          <p
            className="border-t border-cv-termLine/60 pt-2 text-micro leading-relaxed text-cv-termMuted"
            data-war-history-no-market
          >
            {en
              ? "No market data for this case, since it predates 1970. Only the pattern and its counterpoint are compared."
              : "1970년 이전 사례라 시세는 넣지 않았습니다. 흐름과 반례만 비교합니다."}
          </p>
        )}

        <p className="mt-auto text-micro leading-snug text-cv-termMuted">
          {analog.image.license} ·{" "}
          <a
            href={analog.image.pageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-cv-termLine underline-offset-2 hover:text-cv-amberText"
          >
            Wikimedia Commons
          </a>{" "}
          · {analog.image.credit}
        </p>
      </div>
    </article>
  );
}

export type WarHistoryAnalogModalProps = {
  open: boolean;
  onClose: () => void;
  lang: LabelLanguage;
  /** 지금 들어오는 속보·사안 제목을 합친 글. 있으면 검색어가 비었을 때 이것으로 TOP 3를 고른다 */
  liveContext?: string | null;
  /**
   * 화약고 사전 준비 체크리스트의 「전쟁사 반례 대조」처럼 다른 화면에서 맥락을 정해 열 때.
   * 열 때 한 번만 초기값으로 쓰고, 그 뒤에는 사용자가 입력칸·신호 칩을 자유롭게 바꾼다.
   */
  presetQuery?: string | null;
  presetTags?: readonly WarHistorySignalTag[] | null;
  /** 프리셋을 그대로 쓰는 동안 근거 줄에 보여 줄 설명(예: 「대만해협 사전 준비 2/5 관측 기준」) */
  presetNote?: string | null;
};

/**
 * 인류 전쟁사 패턴 분석 창 — 화면 정중앙에 선다.
 *
 * 위에서부터 두괄식 결론 두 문장, 지금 사안으로 TOP을 고르는 입력칸과 신호 칩,
 * D-Day → D+30 시장 등락 비교표(확전 사례 vs 불발·되돌림 사례), 겹친 신호를 단 TOP 카드,
 * 전체 사례 목록 순이다.
 * 매칭 입력이 있으면 실제로 겹치는 사례만 보여 주고, 3건 미만이면 「일치 사례 N건」을 그대로 알린다.
 * 수치는 1970년 이후 사례에만 출처와 함께 싣고, 1970년 이전 사례는 비교표에서도 시세 비교에서 뺀다.
 */
export function WarHistoryAnalogModal({
  open,
  onClose,
  lang,
  liveContext,
  presetQuery = null,
  presetTags: presetTagsProp = null,
  presetNote = null,
}: WarHistoryAnalogModalProps) {
  const en = lang === "en";
  const dialogRef = useDialog<HTMLDivElement>({
    open,
    onClose,
    initialFocus: "[data-war-history-close]",
  });
  const [query, setQuery] = useState(presetQuery ?? "");
  const [presetTags, setPresetTags] = useState<WarHistorySignalTag[]>(() => [...(presetTagsProp ?? [])]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const trimmed = query.trim();
  const contextText = (liveContext ?? "").trim();

  const result = useMemo(() => {
    if (trimmed) return matchWarHistoryAnalogs({ text: trimmed, tags: presetTags });
    if (presetTags.length > 0) return matchWarHistoryAnalogs({ tags: presetTags });
    if (contextText) return matchWarHistoryAnalogs(contextText);
    return matchWarHistoryAnalogs(null);
  }, [trimmed, presetTags, contextText]);

  if (!open) return null;

  const matchedMode = result.mode === "matched";
  const hasInput = Boolean(trimmed || presetTags.length > 0 || contextText);
  const presetIntact =
    Boolean(presetNote) &&
    trimmed === (presetQuery ?? "").trim() &&
    (presetQuery ?? "").trim() !== "" &&
    presetTags.length === (presetTagsProp?.length ?? 0);
  const basis = presetIntact
    ? (presetNote as string)
    : trimmed
    ? matchedMode
      ? en
        ? "Based on what you typed"
        : "직접 입력한 사안 기준"
      : en
        ? "No clear signal in what you typed"
        : "입력한 글에서 뚜렷한 신호를 찾지 못함"
    : presetTags.length > 0
      ? en
        ? "Based on the selected signals"
        : "고른 신호 기준"
      : contextText
        ? matchedMode
          ? en
            ? "Based on the latest live flashes"
            : "지금 들어온 속보 기준"
          : en
            ? "No clear signal in the live flashes; default three"
            : "속보에서 뚜렷한 신호를 찾지 못해 대표 3건"
        : en
          ? "Default three from the archive"
          : "아카이브 기본 3건";

  const togglePreset = (tag: WarHistorySignalTag) =>
    setPresetTags((cur) => (cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag]));

  const selected = selectedId ? findWarHistoryAnalog(selectedId) : null;
  const selectedMatch = selectedId ? result.matches.find((m) => m.analog.id === selectedId) ?? null : null;
  const topIds = new Set(result.top.map((m) => m.analog.id));
  const topOne = result.top[0]?.analog ?? null;
  const topCount = result.top.length;
  const topHeading = matchedMode
    ? en
      ? topCount === 1
        ? "Closest precedent"
        : `Closest ${topCount} precedents`
      : `가장 닮은 과거 ${topCount}건`
    : en
      ? "Default three from the archive"
      : "아카이브 기본 3건";
  const matchNote = matchedMode
    ? result.matchCount < 3
      ? en
        ? `Only ${result.matchCount} matching ${result.matchCount === 1 ? "case" : "cases"}. Unrelated cases are not added to fill three.`
        : `일치 사례 ${result.matchCount}건뿐입니다. 3건을 채우려고 무관한 사례를 섞지 않았습니다.`
      : result.matchCount > topCount
        ? en
          ? `${result.matchCount} matching cases; showing the top ${topCount} by overlapping signals.`
          : `일치 사례 ${result.matchCount}건 중 신호가 많이 겹치는 ${topCount}건입니다.`
        : en
          ? `${result.matchCount} matching cases, ordered by overlapping signals.`
          : `일치 사례 ${result.matchCount}건, 신호가 많이 겹치는 순입니다.`
    : hasInput
      ? en
        ? "No clear signal in the input, so three representative cases are shown. Press a signal chip to match directly."
        : "입력에서 뚜렷한 신호를 찾지 못해 대표 3건을 보여 줍니다. 신호 칩을 누르면 바로 맞춰서 고릅니다."
      : en
        ? "No input yet, so three representative cases are shown. Type an issue above to match."
        : "아직 입력이 없어 대표 사례 3건을 보여 줍니다. 위에 지금 사안을 적으면 맞춰서 고릅니다.";

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black/75 p-2 sm:p-3 md:p-4 ${zc("gate")}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-war-history-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="war-history-modal-title"
        tabIndex={-1}
        data-war-history-modal
        className="flex max-h-[94dvh] w-full max-w-[66rem] flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_24px_64px_rgba(0,0,0,0.75)] outline-none"
      >
        {/* 머리 — 제목과 닫기 */}
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-cv-termLine bg-cv-termPanel px-4 py-3">
          <div className="min-w-0">
            <p className="font-mono text-micro uppercase tracking-wide" style={{ color: TERM.cyan }}>
              {en
                ? `HISTORICAL WAR PATTERN ANALOGS · ${WAR_HISTORY_ANALOGS.length} CASES`
                : `인류 전쟁사 패턴 분석 · ${WAR_HISTORY_ANALOGS.length}개 사례`}
            </p>
            <h2
              id="war-history-modal-title"
              className="mt-0.5 text-lg font-semibold leading-tight text-cv-termText md:text-xl"
            >
              {en ? "What past wars looked like just before they began" : "과거 전쟁은 발발 전후에 어떻게 흘렀나"}
            </h2>
            <p className="mt-1 text-micro leading-snug text-cv-termMuted">
              {en
                ? "Warning signs from past wars that echo what is happening now. For comparison only; this does not forecast the outcome."
                : "지금 사안과 닮은 과거 전쟁의 전조를 모았습니다. 참고용 비교이고, 결과를 예측하지는 않습니다."}
            </p>
          </div>
          <button
            type="button"
            data-war-history-close
            onClick={onClose}
            aria-label={en ? "Close war history analogs" : "전쟁사 패턴 분석 창 닫기"}
            className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 py-1 font-mono text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            {en ? "ESC · Close" : "ESC · 닫기"}
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* 두괄식 배너 */}
          <section
            className="border-b border-cv-termLine bg-cv-termPanel px-4 py-4"
            data-war-history-insight
            aria-label={en ? "Key point" : "핵심 요약"}
          >
            <p className="font-mono text-micro font-semibold uppercase tracking-wide text-cv-amberText">
              {en ? "KEY POINT" : "핵심 요약"}
            </p>
            <p className="mt-1.5 text-base font-semibold leading-snug text-cv-termText md:text-lg">
              {result.insight[en ? "en" : "ko"]}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-micro text-cv-termMuted">{basis}</span>
              {result.matchedTags.map((tag) => (
                <SignalChip key={tag} tag={tag} en={en} active />
              ))}
            </div>
            {topOne ? (
              <div
                className="mt-3 border-l-2 bg-cv-termBg/70 px-3 py-2"
                style={{ borderColor: TERM.cyan }}
                data-war-history-divergence
              >
                <p className="font-mono text-micro font-semibold uppercase" style={{ color: TERM.cyan }}>
                  {en ? "WHAT DIFFERS NOW" : "지금과 다른 점 · 반례"}
                </p>
                <p className="mt-1 text-meta leading-relaxed text-cv-termText">
                  <span className="font-semibold text-cv-termText">
                    {topOne.title[en ? "en" : "ko"]} ·{" "}
                  </span>
                  {topOne.counterThesis[en ? "en" : "ko"]}
                </p>
              </div>
            ) : null}
          </section>

          <div className="space-y-5 px-4 py-4">
            {/* 지금 사안 입력 + 신호 칩 */}
            <section aria-label={en ? "Match current issue" : "지금 사안으로 맞추기"}>
              <label htmlFor="war-history-query" className="font-mono text-micro uppercase text-cv-termMuted">
                {en ? "Type the current issue" : "지금 사안 한 줄로 적기"}
              </label>
              <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                <input
                  id="war-history-query"
                  data-war-history-query
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={
                    en
                      ? "e.g. Strait of Hormuz blockade, troop buildup, oil spike"
                      : "예: 호르무즈 해협 봉쇄, 국경 병력 집결, 유가 급등"
                  }
                  className="min-w-0 flex-1 rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2.5 py-1.5 text-meta text-cv-termText placeholder:text-cv-termMuted focus:border-cv-amber/70 focus:outline-none"
                />
                {(trimmed || presetTags.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setPresetTags([]);
                    }}
                    className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2.5 py-1.5 font-mono text-micro text-cv-termText2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
                  >
                    {en ? "Reset" : "초기화"}
                  </button>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {WAR_HISTORY_SIGNAL_ORDER.map((tag) => (
                  <SignalChip
                    key={tag}
                    tag={tag}
                    en={en}
                    active={presetTags.includes(tag)}
                    onPress={() => togglePreset(tag)}
                  />
                ))}
              </div>
            </section>

            {/* 비교표와 TOP 카드 */}
            <section aria-label={en ? "Closest historical analogs" : "가장 닮은 과거 사례"}>
              <MarketComparisonTable result={result} en={en} />
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <h3 className="text-body font-semibold text-cv-termText">{topHeading}</h3>
                <span className="font-mono text-micro text-cv-termMuted" data-war-history-match-count>
                  {matchNote}
                </span>
              </div>
              {result.top.length === 0 ? (
                <p
                  data-war-history-no-match
                  className="rounded-[2px] border border-cv-termLine bg-cv-termPanel px-3 py-3 text-meta text-cv-termText2"
                >
                  {en
                    ? "No case in the archive overlaps these signals. Change the signals or pick one from the full list below."
                    : "이 신호와 겹치는 과거 사례가 아카이브에 없습니다. 신호를 바꾸거나 아래 전체 목록에서 골라 보세요."}
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-3" data-war-history-top>
                  {result.top.map((match, index) => (
                    <AnalogCard
                      key={match.analog.id}
                      analog={match.analog}
                      en={en}
                      rank={index + 1}
                      matchedTags={match.matchedTags}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* 전체 전쟁사 패턴 — 눌러서 자세히 */}
            <section aria-label={en ? "All historical patterns" : "전체 전쟁사 패턴"}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="text-body font-semibold text-cv-termText">
                  {en ? `All patterns in the archive (${WAR_HISTORY_ANALOGS.length})` : `전체 전쟁사 패턴 (${WAR_HISTORY_ANALOGS.length})`}
                </h3>
                <span className="font-mono text-micro text-cv-termMuted">
                  {en ? "Select one to open its card" : "하나를 누르면 카드가 펼쳐집니다"}
                </span>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {WAR_HISTORY_ANALOGS.map((analog) => {
                  const isSelected = selectedId === analog.id;
                  return (
                    <button
                      key={analog.id}
                      type="button"
                      data-war-history-archive-item={analog.id}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedId(isSelected ? null : analog.id)}
                      className={`flex flex-col gap-0.5 rounded-[2px] border px-2.5 py-2 text-left transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
                        isSelected
                          ? "border-cv-amber bg-cv-amber/10"
                          : "border-cv-termLine bg-cv-termPanel hover:border-cv-amber/60"
                      }`}
                    >
                      <span className="flex flex-wrap items-center justify-between gap-x-2 font-mono text-micro text-cv-termMuted">
                        <span>
                          {analog.eraLabel[en ? "en" : "ko"]} · {analog.years[en ? "en" : "ko"]}
                        </span>
                        <span style={{ color: analog.outcome === "escalated" ? TERM.amber : TERM.cyan }}>
                          {WAR_HISTORY_OUTCOMES[analog.outcome][en ? "en" : "ko"]}
                        </span>
                      </span>
                      <span className="text-meta font-semibold leading-snug text-cv-termText">
                        {analog.title[en ? "en" : "ko"]}
                        {topIds.has(analog.id) ? (
                          <span className="ml-1.5 font-mono text-micro text-cv-amberText">TOP</span>
                        ) : null}
                      </span>
                      <span className="line-clamp-2 text-micro leading-snug text-cv-termText2">
                        {analog.lesson[en ? "en" : "ko"]}
                      </span>
                    </button>
                  );
                })}
              </div>
              {selected ? (
                <div className="mt-3 max-w-[26rem]" data-war-history-selected={selected.id}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <p className="font-mono text-micro uppercase text-cv-termMuted">
                      {en ? `Selected · ${selected.eraLabel.en}` : `고른 사례 · ${selected.eraLabel.ko}`}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className="rounded-[2px] border border-cv-termLine px-2 py-0.5 font-mono text-micro text-cv-termText2 hover:border-cv-amber/60 hover:text-cv-amberText"
                    >
                      {en ? "Close card" : "카드 닫기"}
                    </button>
                  </div>
                  <AnalogCard analog={selected} en={en} matchedTags={selectedMatch?.matchedTags ?? []} />
                </div>
              ) : null}
            </section>

            <p className="text-micro leading-relaxed text-cv-termMuted">
              {en
                ? `Eras: ${Object.values(WAR_HISTORY_ERAS)
                    .map((e) => e.en)
                    .join(" · ")}. Market and shipping figures appear only for cases from 1970 onward, and only from the cited sources. Escalated cases are paired with counter-cases that pulled back without war.`
                : `시대 구분: ${Object.values(WAR_HISTORY_ERAS)
                    .map((e) => e.ko)
                    .join(" · ")}. 시장·해운 수치는 1970년 이후 사례에만, 출처를 밝힌 기록만 싣습니다. 확전 사례 옆에 불발·되돌림 반례를 함께 둡니다.`}
            </p>
          </div>
        </div>

        <footer className="shrink-0 border-t border-cv-termLine bg-cv-termPanel px-4 py-2 text-micro leading-snug text-cv-termMuted">
          {en
            ? "Past cases are not a forecast. Images are public-domain files from Wikimedia Commons."
            : "과거 사례가 결과를 맞히는 것은 아닙니다. 사진은 Wikimedia Commons의 퍼블릭 도메인 파일만 씁니다."}
        </footer>
      </div>
    </div>
  );
}
